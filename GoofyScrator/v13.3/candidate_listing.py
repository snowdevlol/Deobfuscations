#!/usr/bin/env python3
"""Opt-in, static, SAMPLE-SPECIFIC diagnostic listing, not a deobfuscator.

This command uses unproved sample-specific transformations and leaves unknown
operations in a deliberately non-executable Lua-syntax listing. It does not
run input code or output code. It must never be marketed as a recovered Lua
program; see README.md and RESEARCH.md for the assumptions and limitations.
"""
import argparse
import contextlib
import io
import os
from pathlib import Path
import sys

from codec_research import (decode_bootstrap_stream, decode_constant_bytes, decode_descriptor, decode_lazy_bytes,
                            decode_stage_transport, derive_contexts)
from diagnostic_lua import render_listing
from inspect_v13 import (DataReader, MAX_INPUT, Unsupported, decode_bootstrap_constants,
                         decode_descriptor as bootstrap_descriptor, decode_layer, decode_transport,
                         inspect, inspect_vm_graph, resource_limits)
from stream_recognizer import recognize_stream
from vm_model import ExpressionModel


def extract_candidate_data(text, *, include_details=False):
    """Return a diagnostic listing for the researched schema, with hypotheses.

    Caller must apply process resource limits and suppress parser diagnostics.
    Returned text can contain private candidate strings. Never log it in CI.
    """
    inspect(text)  # verifies the supported decoder/compiler AST signatures
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from lua_parse import parse
    from luaparser import ast, astnodes as N
    with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
        tree = parse(text)
    wrappers = [x for x in ast.walk(tree) if isinstance(x, N.Invoke)
                and getattr(x.func, 'id', None) == 'gsub' and len(x.args) == 2
                and isinstance(x.args[1], N.AnonymousFunction)]
    if len(wrappers) != 1:
        raise Unsupported('candidate wrapper is unsupported')
    body = wrappers[0].args[1].body.body

    def literal(node):
        pending, out = [node], bytearray()
        while pending:
            v = pending.pop()
            if isinstance(v, N.Concat):
                pending.extend((v.right, v.left))
            elif isinstance(v, N.String):
                try:
                    out.extend(v.s.decode('utf-8').encode('latin1'))
                except (UnicodeError, AttributeError):
                    raise Unsupported('candidate literal is unsupported') from None
                if len(out) > MAX_INPUT:
                    raise Unsupported('candidate literal limit exceeded')
            else:
                raise Unsupported('candidate literal is unsupported')
        return bytes(out)

    encoded, byte_map, alphabet = [literal(body[i].values[0]) for i in (1, 13, 18)]
    prefix_nodes = [x for x in ast.walk(body[211]) if isinstance(x, N.String)]
    if len(prefix_nodes) != 1:
        raise Unsupported('candidate descriptor prefix is unsupported')
    prefix = literal(prefix_nodes[0])
    seed, length, start = [x.n for x in body[166].values[0].args]
    first_bytes = decode_layer(encoded, alphabet, byte_map, seed, length, start)
    first = DataReader(first_bytes).read()
    inspect_vm_graph(first)
    opcodes = {s.targets[0].id: s.values[0].n for s in body[108:165]
               if isinstance(s, N.LocalAssign) and len(s.targets) == 1 and len(s.values) == 1
               and isinstance(s.targets[0], N.Name) and isinstance(s.values[0], N.Number)}

    def flatten(root):
        slots, strings = [], {}
        if not isinstance(root.get(b'B'), list):
            raise Unsupported('candidate VM slots are unsupported')
        for item in root[b'B']:
            if isinstance(item, list):
                slots.extend(item)
            elif isinstance(item, bytes):
                slots.append(opcodes['J'])
                strings[len(slots)] = item
            else:
                slots.append(item)
        return slots, strings

    slots, first_strings = flatten(first)
    _, first_constants = decode_bootstrap_constants(first, encoded, alphabet, byte_map, prefix)
    first_model = ExpressionModel(slots, first[b'M'], first[b'w'], opcodes, first_constants)
    # The returned function's binding and the behavior of environment calls are
    # NOT proved. This candidate is deliberately restricted to the observed ID.
    transform = recognize_stream(first, 13147, first_model, verified_fused=True)
    if (transform.seed, transform.multiplier, transform.increment, transform.period,
            transform.offset, transform.modulus, transform.byte_modulus, transform.floor_divisor) != (6774, 331, 212, 251, 22, 65521, 256, 256):
        raise Unsupported('candidate stream transform is unsupported')

    def bootstrap_constant(slot):
        item = first_strings.get(slot)
        if not item or item[0] not in (1, 2):
            raise Unsupported('candidate bootstrap slot is unsupported')
        seed, length, start = bootstrap_descriptor(item[1:], slot, byte_map, prefix)
        return decode_layer(encoded, alphabet, byte_map, seed, length, start)

    prefix2, alphabet2 = bootstrap_constant(1532), bootstrap_constant(1363)
    calls = [x for x in ast.walk(body[215]) if isinstance(x, N.Call) and getattr(x.func, 'id', None) == 'W']
    if len(calls) != 1 or len(calls[0].args) != 2 or not all(isinstance(x, N.Number) for x in calls[0].args):
        raise Unsupported('candidate transport call is unsupported')
    stage_start, stage_length = [arg.n for arg in calls[0].args]
    transport = decode_transport(encoded, alphabet, stage_length, stage_start)
    stream, state = decode_bootstrap_stream(transport, byte_map, transform.seed)
    roots = DataReader(stream).read()
    if not isinstance(roots, list) or len(roots) != 2:
        raise Unsupported('candidate root layout is unsupported')
    root = roots[0]
    inspect_vm_graph(root)
    words = [(state * mul + add) % transform.modulus for mul, add in transform.state_coefficients]
    vm_slots, encoded_constants = flatten(root)
    contexts = derive_contexts(vm_slots, root[b'M'], {opcodes['J'], opcodes['h'], opcodes['z']})
    constants, records, descriptors, work = {}, {}, {}, 0
    for slot, item in encoded_constants.items():
        if not item or item[0] not in (1, 2) or slot not in contexts:
            raise Unsupported('candidate constant is unsupported')
        desc = decode_descriptor(item[1:], slot, contexts[slot], words, byte_map, prefix2)
        work += desc['length'] + len(item)
        if work > 2_000_000:
            raise Unsupported('candidate decoding work limit exceeded')
        if desc['mode'] == 1:
            constants[slot] = ('lazy-bytes', b'')  # deliberately unresolved
            records[slot] = ('unresolved-lazy', None, b'')
            if include_details:
                value = decode_stage_transport(encoded, alphabet2, desc['start'], desc['length'])
                # The key words are observations, not proven runtime bindings.
                candidate = decode_lazy_bytes(value, byte_map, desc['seed'], [59010, 38580, 46771, 7734])
                descriptors[slot] = {'descriptor': desc, 'context': contexts[slot], 'marker': item[0],
                                     'descriptor_ciphertext': item[1:], 'transport_bytes': value,
                                     'candidate_lazy_bytes': candidate}
            continue
        if desc['mode'] != 0:
            raise Unsupported('candidate constant mode is unsupported')
        value = decode_stage_transport(encoded, alphabet2, desc['start'], desc['length'])
        plain = decode_constant_bytes(value, byte_map, desc['seed'], desc['codec'])
        if include_details:
            descriptors[slot] = {'descriptor': desc, 'context': contexts[slot], 'marker': item[0],
                                 'descriptor_ciphertext': item[1:], 'transport_bytes': value,
                                 'candidate_plain_tagged_bytes': plain}
        if not plain:
            raise Unsupported('candidate constant is empty')
        tag = plain[-1]
        kind = {69: 'string', 119: 'number', 133: 'boolean'}.get(tag, 'nil')
        records[slot] = (kind if kind != 'nil' else 'unknown-tag', tag, plain[:-1])
        constants[slot] = (kind, plain[:-1] if kind != 'nil' else None)
    model = ExpressionModel(vm_slots, root[b'M'], root[b'w'], opcodes, constants)
    if include_details:
        return root, model, records, {'bootstrap_root': first, 'bootstrap_bytes': first_bytes,
            'bootstrap_model': first_model, 'stage_roots': roots, 'stage_bytes': stream,
            'encoded': encoded, 'byte_map': byte_map, 'alphabet1': alphabet,
            'alphabet2': alphabet2, 'prefix1': prefix, 'prefix2': prefix2,
            'bootstrap_arguments': {'seed': seed, 'length': length, 'start': start},
            'stage_transport': {'start': stage_start, 'length': stage_length, 'decoded': transport},
            'transform': transform, 'final_state': state, 'seed_words': words,
            'contexts': contexts, 'descriptors': descriptors, 'opcode_mapping': opcodes,
            'bootstrap_constants': first_constants}
    return root, model, records


def listing_for_candidate(text):
    """Return the disabled diagnostic listing, never a recovered program."""
    from luaparser import ast
    root, model, _ = extract_candidate_data(text)
    result = render_listing(root, model, verified_compiler=True)
    try:
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            ast.parse(result)
    except Exception:
        raise Unsupported('candidate listing did not pass Lua syntax validation') from None
    return result


def main(argv=None):
    parser = argparse.ArgumentParser(description='Static, non-executable and unverified diagnostic listing; NOT a deobfuscator.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True)
    parser.add_argument('--accept-unverified-candidates', action='store_true', required=True,
                        help='acknowledge that sample-specific hypotheses may not match runtime')
    args = parser.parse_args(argv)
    try:
        resource_limits()
        with args.input.open('rb') as source:
            raw = source.read(MAX_INPUT + 1)
        if len(raw) > MAX_INPUT:
            raise Unsupported('input size limit exceeded')
        try:
            text = raw.decode('ascii')
        except UnicodeDecodeError:
            raise Unsupported('non-ASCII source encoding is unsupported') from None
        listing = listing_for_candidate(text)
        # Never overwrite an existing file, including the input. Restrictive
        # permissions and exclusive creation also avoid following symlinks.
        fd = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        try:
            with os.fdopen(fd, 'w', encoding='utf-8', newline='\n') as output:
                output.write(listing)
        except BaseException:
            try:
                args.output.unlink()
            except OSError:
                pass
            raise
        print('Wrote non-executable, unverified diagnostic listing; NOT deobfuscated Lua.')
        return 0
    except Exception as exc:
        message = str(exc) if isinstance(exc, Unsupported) else 'input, resource, or internal limit reached'
        print('Diagnostic listing failed: ' + message, file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
