#!/usr/bin/env python3
"""Bounded, static inspection of one recognized Goofyscator v13.3 decoder.

This is NOT a deobfuscator. It does not run Lua, the decoded VM, or emit its
contents. Unknown decoder ASTs are rejected, rather than guessed.
"""
from __future__ import annotations

import argparse
import contextlib
import hashlib
import io
import json
import signal
import sys
from collections import Counter
from pathlib import Path

MAX_INPUT = 1024 * 1024
MAX_DECODED = 1024 * 1024
MAX_AST_NODES = 120_000
MAX_VALUES = 100_000
MAX_DEPTH = 64
MAX_ARRAY = 100_000
MEMORY_LIMIT = 512 * 1024 * 1024
TIME_LIMIT = 20


class Unsupported(Exception):
    pass


def resource_limits():
    # Fail closed when process-wide limits cannot be applied.
    try:
        import resource
        for kind, cap in ((resource.RLIMIT_AS, MEMORY_LIMIT), (resource.RLIMIT_CPU, TIME_LIMIT)):
            soft, hard = resource.getrlimit(kind)
            bounded_hard = cap if hard == resource.RLIM_INFINITY else min(cap, hard)
            bounded_soft = min(cap, bounded_hard) if soft == resource.RLIM_INFINITY else min(soft, cap, bounded_hard)
            resource.setrlimit(kind, (bounded_soft, bounded_hard))
        def timeout(_signum, _frame):
            raise Unsupported('inspection time limit exceeded')
        signal.signal(signal.SIGALRM, timeout)
        signal.alarm(TIME_LIMIT)
    except (ImportError, OSError, ValueError, AttributeError):
        raise Unsupported('required OS resource limits are unavailable') from None


def decode_transport(encoded, alphabet, length, start):
    """Decode the recognized W transport as bytes; never interpret them as code."""
    if len(alphabet) != 85 or len(set(alphabet)) != 85:
        raise Unsupported('decoder alphabet is unsupported')
    if not all(isinstance(n, int) and not isinstance(n, bool) for n in (length, start)):
        raise Unsupported('decoder arguments must be integer literals')
    if not (0 < length <= MAX_INPUT and 1 <= start and start - 1 + length <= len(encoded)):
        raise Unsupported('decoder range is outside the supported bounds')
    lookup = {value: ((index - 6) * 6) % 85 for index, value in enumerate(alphabet)}
    p = bits = 0
    result = bytearray()
    end = start + length - 1
    for position in range(start, end, 2):
        try:
            a = (lookup[encoded[position - 1]] - (position - start) * 33) % 85
            b = (lookup[encoded[position]] - (position + 1 - start) * 33) % 85
        except KeyError:
            raise Unsupported('encoded data contains a character outside the decoder alphabet') from None
        value = b + a * 85
        p += value << bits
        bits += 12 if value % 4096 > 3128 else 13
        while bits >= 8:
            result.append(p % 256)
            p //= 256
            bits -= 8
        if len(result) > MAX_DECODED:
            raise Unsupported('decoded data limit exceeded')
    if length % 2:
        try:
            value = lookup[encoded[end - 1]]
        except KeyError:
            raise Unsupported('encoded data contains a character outside the decoder alphabet') from None
        result.append((p + ((value - (end - start) * 33) % 85) * (1 << bits)) % 256)
    if not result or len(result) > MAX_DECODED:
        raise Unsupported('decoded data size is unsupported')
    return bytes(result)


def decode_typed_layer(encoded, alphabet, byte_map, seed, length, start):
    """Decode the recognized W/q transform to a type byte and raw value."""
    if len(byte_map) != 256:
        raise Unsupported('decoder byte table is unsupported')
    # Keep all intermediate arithmetic exact even in Lua runtimes using doubles.
    if not isinstance(seed, int) or isinstance(seed, bool) or not 0 <= seed < 65521:
        raise Unsupported('decoder seed is outside the supported bounds')
    result = bytearray(decode_transport(encoded, alphabet, length, start))
    for index, value in enumerate(result, 1):
        seed = (seed * 173 + seed // 25 + 104 + index * 18) % 65521
        result[index - 1] = byte_map[(((seed + seed // 256) % 256 - value) * 217) % 256]
    middle = (len(result) - 1) // 2
    tag = result[middle]
    del result[middle]
    return tag, bytes(result)


def decode_layer(encoded, alphabet, byte_map, seed, length, start):
    tag, value = decode_typed_layer(encoded, alphabet, byte_map, seed, length, start)
    if tag != 53:
        raise Unsupported('first-layer value is not the supported string type')
    return value


class DataReader:
    """Recognized K serialization, interpreted as data (never as Lua code)."""
    def __init__(self, data):
        if len(data) > MAX_DECODED:
            raise Unsupported('serialized data limit exceeded')
        self.data = data
        self.pos = self.total = 0
        self.tags = Counter()

    def byte(self):
        if self.pos >= len(self.data):
            raise Unsupported('truncated serialized data')
        val = self.data[self.pos]
        self.pos += 1
        return val

    def uint(self):
        value = 0
        for _ in range(9):
            b = self.byte()
            if b >= 128:
                raise Unsupported('invalid serialized integer')
            value = value * 64 + ((b % 64 - 53) * 31) % 64
            if value > 2**53 - 1:
                raise Unsupported('serialized integer exceeds Lua safe integer range')
            if b >= 64:
                return value
        raise Unsupported('serialized integer is too long')

    def size(self):
        value = self.uint()
        if value > MAX_ARRAY or value > len(self.data) - self.pos:
            raise Unsupported('serialized collection size exceeds bounds')
        return value

    def value(self, depth=0):
        if depth > MAX_DEPTH:
            raise Unsupported('serialized nesting limit exceeded')
        self.total += 1
        if self.total > MAX_VALUES:
            raise Unsupported('serialized value limit exceeded')
        tag = self.byte()
        self.tags[tag] += 1
        if tag == 186:
            return True
        if tag == 226:
            return False
        if tag == 232:
            return self.uint()
        if tag == 138:
            length = self.uint()
            if length > len(self.data) - self.pos:
                raise Unsupported('truncated serialized string')
            start = self.pos
            self.pos += length
            return self.data[start:self.pos]
        if tag == 143:
            return list(reversed([self.uint() for _ in range(self.size())]))
        if tag == 223:
            return list(reversed([self.value(depth + 1) for _ in range(self.size())]))
        if tag in (227, 182):
            result = {}
            for _ in range(self.size()):
                value = self.value(depth + 1)
                key = self.uint() if tag == 227 else self.value(depth + 1)
                # Python's bool/int keys alias as in Lua they do not. Reject any
                # unsupported/duplicate keys rather than silently corrupt data.
                if isinstance(key, (bool, list, dict)) or not isinstance(key, (bytes, int)):
                    raise Unsupported('serialized map key type is unsupported')
                if key in result:
                    raise Unsupported('duplicate serialized map key is unsupported')
                result[key] = value
            return result
        raise Unsupported('unsupported serialized value tag')

    def read(self):
        result = self.value()
        if self.pos != len(self.data):
            raise Unsupported('trailing serialized data')
        return result


def decode_descriptor(ciphertext, slot, byte_map, prefix):
    """Decode a verified Q descriptor with no dynamic VM context.

    Q's context-dependent form is deliberately not supported here. This is a
    fixed integer transformation, not evaluation of input-supplied functions.
    """
    if not isinstance(slot, int) or isinstance(slot, bool) or not 1 <= slot <= MAX_VALUES:
        raise Unsupported('unsupported constant slot index')
    if len(ciphertext) > 8192 or len(byte_map) != 256 or len(prefix) > 8:
        raise Unsupported('constant descriptor size is unsupported')
    state = [(base + slot * factor) % 65521 for base, factor in
             zip((2231, 29146, 31199, 46381), (141, 142, 143, 144))]
    result = bytearray(prefix)
    for index, value in enumerate(ciphertext, 1):
        current = index % 4
        key = (state[current] + state[(current + 1) % 4] * 23) % 65521
        key = (key * 331 + 145 + (index % 251) * (index % 251 + 3)) % 65521
        state[current] = key
        result.append(byte_map[((key % 256 - value) * 217) % 256])
    metadata = DataReader(bytes(result)).read()
    if (not isinstance(metadata, list) or len(metadata) != 5
            or not all(isinstance(x, int) and not isinstance(x, bool) for x in metadata)
            or not (0 <= metadata[0] < 65521 and 0 < metadata[1] <= MAX_INPUT
                    and 1 <= metadata[2] <= MAX_INPUT and 0 <= metadata[3] < 16381)
            or metadata[4] != 0
            or metadata[3] != (metadata[2] + metadata[1] * 17 + metadata[0] * 31 + slot) % 16381):
        raise Unsupported('constant descriptor validation failed')
    return metadata[:3]


def decode_bootstrap_constants(root, encoded, alphabet, byte_map, prefix):
    """Decode descriptor candidates in memory; callers must not log values.

    Lazy values and numeric bytes are hypotheses, not proved runtime values.
    In particular, Lua's tonumber and dynamic lazy context are not evaluated.
    """
    if not isinstance(root, dict) or not isinstance(root.get(b'B'), list):
        raise Unsupported('unsupported bootstrap constant layout')
    context = root.get(b'L')
    if context is not None and context is not False:
        raise Unsupported('context-dependent bootstrap constants are unsupported')
    slot = work = 0
    types = Counter()
    constants = {}
    for item in root[b'B']:
        if isinstance(item, list):
            slot += len(item)
            if slot > MAX_VALUES:
                raise Unsupported('bootstrap constant slot limit exceeded')
            continue
        slot += 1
        if slot > MAX_VALUES:
            raise Unsupported('bootstrap constant slot limit exceeded')
        if not isinstance(item, bytes):
            continue
        if not item:
            raise Unsupported('empty bootstrap constant descriptor')
        marker = item[0]
        if marker == 3:
            types['literal_string'] += 1
            constants[slot] = ('string', item[1:])
            continue
        if marker not in (1, 2):
            raise Unsupported('unsupported bootstrap constant descriptor marker')
        seed, length, start = decode_descriptor(item[1:], slot, byte_map, prefix)
        work += length + len(item)
        if work > 2_000_000:
            raise Unsupported('bootstrap constant decoding work limit exceeded')
        tag, value = decode_typed_layer(encoded, alphabet, byte_map, seed, length, start)
        # Number text stays unresolved; never call the environment's tonumber.
        kind = {53: 'string', 25: 'number_unresolved', 239: 'boolean'}.get(tag, 'nil')
        types[('lazy_' if marker == 1 else 'eager_') + kind] += 1
        model_kind = 'number' if kind == 'number_unresolved' else kind
        constants[slot] = (model_kind, None if kind == 'nil' else value)
    return dict(sorted(types.items())), constants


def inspect_constants(root, encoded, alphabet, byte_map, prefix):
    """Report only counts, without publishing decoded values."""
    return decode_bootstrap_constants(root, encoded, alphabet, byte_map, prefix)[0]


def inspect_vm_graph(root):
    """Validate the recognized bootstrap VM's encoded control-flow graph.

    This is structural analysis only: operands are references, not necessarily
    executable instructions. Neither VM instructions nor functions are run.
    """
    def integer(value):
        return isinstance(value, int) and not isinstance(value, bool)

    if not isinstance(root, dict):
        raise Unsupported('unsupported first-layer VM data structure')
    program, operands, targets = root.get(b'B'), root.get(b'M'), root.get(b'h')
    protos, entry = root.get(b's'), root.get(b'v')
    if not isinstance(program, list) or not isinstance(operands, dict) or not isinstance(targets, dict) or not isinstance(protos, dict):
        raise Unsupported('unsupported bootstrap VM layout')
    if not integer(entry) or entry not in protos or not protos or len(protos) > MAX_VALUES:
        raise Unsupported('invalid bootstrap entry prototype')
    slots = []
    for element in program:
        # The recognized VM expands nested integer arrays and uses a special
        # constant slot for encoded byte strings. Preserve only their types.
        if isinstance(element, list):
            if not all(integer(value) for value in element):
                raise Unsupported('unsupported bootstrap opcode array')
            slots.extend(element)
        elif isinstance(element, bytes) or integer(element):
            slots.append(element)
        else:
            raise Unsupported('unsupported bootstrap opcode value')
        if len(slots) > MAX_VALUES:
            raise Unsupported('bootstrap slot limit exceeded')

    block_count = edge_count = unreachable_count = 0
    roots = set()
    for prototype_id, prototype in protos.items():
        if not integer(prototype_id) or not isinstance(prototype, dict):
            raise Unsupported('unsupported bootstrap prototype')
        native = prototype.get(b'H')
        if native is not None and native is not False:
            raise Unsupported('native bootstrap prototype is unsupported')
        blocks = prototype.get(b'G')
        start = prototype.get(b'n')
        if not isinstance(blocks, dict) or not integer(start) or start not in blocks:
            raise Unsupported('invalid bootstrap control-flow entry')
        block_count += len(blocks)
        if block_count > MAX_VALUES:
            raise Unsupported('bootstrap block limit exceeded')
        graph = {}
        for label, block in blocks.items():
            if not integer(label) or not isinstance(block, list) or len(block) != 4 or not all(integer(x) for x in block):
                raise Unsupported('unsupported bootstrap block encoding')
            node, kind, direct, _ = block
            if not 1 <= node <= len(slots):
                raise Unsupported('bootstrap instruction reference out of bounds')
            roots.add(node)
            if kind == 27:
                successors = [direct]
            elif kind == 189:
                successors = targets.get(node)
                if not isinstance(successors, list) or len(successors) > 2 or not all(integer(x) for x in successors):
                    raise Unsupported('unsupported bootstrap branch target list')
            else:
                raise Unsupported('unsupported bootstrap block kind')
            successors = [target for target in successors if target != 0]
            if any(target not in blocks for target in successors):
                raise Unsupported('bootstrap branch target not found')
            graph[label] = successors
            edge_count += len(successors)
        visited = set()
        pending = [start]
        while pending:
            label = pending.pop()
            if label in visited:
                continue
            visited.add(label)
            pending.extend(graph[label])
        unreachable_count += len(blocks) - len(visited)

    # M is a reference table, containing expression nodes as well as other
    # operand metadata. Count reachable slots but never infer their semantics.
    pending = list(roots)
    seen = set()
    while pending:
        node = pending.pop()
        if node in seen:
            continue
        if not integer(node) or not 1 <= node <= len(slots):
            raise Unsupported('bootstrap operand reference out of bounds')
        seen.add(node)
        children = operands.get(node, [])
        if not isinstance(children, list) or not all(integer(child) for child in children):
            raise Unsupported('unsupported bootstrap operand list')
        if len(pending) + len(children) > MAX_VALUES * 4:
            raise Unsupported('bootstrap reference limit exceeded')
        pending.extend(children)
    return {'prototypes': len(protos), 'blocks': block_count, 'edges': edge_count,
            'unreachable_blocks': unreachable_count, 'slots': len(slots),
            'referenced_slots': len(seen)}


# Exact AST fingerprints for this decoder implementation, not file/sample hashes.
# The whitelist intentionally supports only this spelling and constants; other
# v13.3 builds are rejected until their transformations are independently audited.
SIGNATURES = {
    11: '9d80b17c291c188ac707ef0d5092851b069897d4c67b3cc9ba07c9e885d76d2a',
    12: '97d5179acfb7eaa3dc026881ec6ad8b1c7b86863a4ae891347652b714780101b',
    14: 'be5dff0908da064039e57e1fb9b7fc1c3cca08c919373a3d9d11db430d63ce47',
    15: '5f73cc38ac89b95872a39109fc865fa5730275b8af7fcce4e759de2201bf4d2c',
    16: '1f7173f3f5f4d884706c1b85e648f567280748688a6d26dcddc4bd2c04cb490c',
    17: '7557ffa809de23f69aed9f1ffe0d1048634483a667992edbd19e072a383ffe50',
    19: 'b03ab69beb5738c790e32034cdf0e643a6180a4692a5d01656d8e5df6a99ed72',
    20: 'b76d602f4dd6a95fb0b8244b3a10f96e33fc4b8b499dae4efb93396a7f12cbe2',
    21: '0413b5886be9c6fbc753e126161860fc9e51b33dff2cc8ab7a07cb1d880c5835',
    23: '3851198dbf30bbfbc49718db92053b9518b94dc9956b7d7c01c1fc098ef7c7ef',
    25: '4345ee3c3468049c69434035dc74d9582f8072d69247f56d1ad0c4a0a9b945cc',
    167: '4240602f0ee865f0ff216e77cb9973384def38a46f0806272d4aa2583783c83c',
}


def inspect(text):
    if len(text) > MAX_INPUT or not text.isascii():
        raise Unsupported('source must be ASCII and within the input limit')
    # Import only after the CLI resource limits are active. Never emit parser
    # diagnostics: they can contain snippets from a private input file.
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from lua_parse import parse
    from luaparser import ast, astnodes as N
    try:
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            tree = parse(text)
    except Exception:
        raise Unsupported('source is not supported Lua syntax') from None
    nodes = []
    for node in ast.walk(tree):
        nodes.append(node)
        if len(nodes) > MAX_AST_NODES:
            raise Unsupported('AST node limit exceeded')
    calls = [node for node in nodes if isinstance(node, N.Invoke)
             and getattr(node.func, 'id', None) == 'gsub'
             and len(node.args) == 2 and isinstance(node.args[1], N.AnonymousFunction)]
    if len(calls) != 1:
        raise Unsupported('expected exactly one gsub function wrapper')
    body = calls[0].args[1].body.body
    if len(body) <= max(SIGNATURES):
        raise Unsupported('wrapper decoder layout is unsupported')
    for index, expected in SIGNATURES.items():
        digest = hashlib.sha256(ast.to_lua_source(body[index]).encode()).hexdigest()
        if digest != expected:
            raise Unsupported('unrecognized decoder AST at stage ' + str(index))
    # The graph schema below is specific to this audited compiler. Reject
    # altered VM semantics rather than treating a similar-looking table as it.
    if len(body) <= 215:
        raise Unsupported('bootstrap VM compiler is missing')
    for indices, expected in (
        (range(108, 165), '478a45e258977447793568f9f3963cfcbbb1a8dafe507507c81336323bde8700'),
        (range(182, 199), 'e4bc3fbe8f9312c29cabb6bb8fd629345d9fc5c9c3771cd8caff78abda4213f6'),
        ((200,), '14839bbf3cd66523238271446d4bf7d3112ae37d84bb0450b060ca192455bc59'),
        ((211,), 'a054e35e9a0537f8cd5b9eced514499031943fba98de633be555da6346d80ee6'),
        ((215,), 'b92b21590e5b7ac7da5ebb0e90252c8337a4a405563c20e8ae305488963163bb'),
    ):
        representation = '\n'.join(ast.to_lua_source(body[index]) for index in indices)
        if hashlib.sha256(representation.encode()).hexdigest() != expected:
            raise Unsupported('unrecognized bootstrap VM compiler AST')

    def literal_bytes(node):
        token = node.first_token.text
        if not token or token[0] not in ('"', "'") or not isinstance(node.raw, str):
            raise Unsupported('decoder strings must use quoted Lua literals')
        raw = node.raw
        output = bytearray()
        escapes = {'a': 7, 'b': 8, 'f': 12, 'n': 10, 'r': 13, 't': 9,
                   'v': 11, '\\': 92, '"': 34, "'": 39}
        index = 0
        while index < len(raw):
            char = raw[index]
            index += 1
            if char != '\\':
                if ord(char) > 127:
                    raise Unsupported('non-ASCII literal character')
                output.append(ord(char))
            elif index < len(raw) and '0' <= raw[index] <= '9':
                end = index
                while end < len(raw) and end - index < 3 and '0' <= raw[end] <= '9':
                    end += 1
                value = int(raw[index:end])
                if value > 255:
                    raise Unsupported('invalid decimal string escape')
                output.append(value)
                index = end
            elif index < len(raw) and raw[index] in escapes:
                output.append(escapes[raw[index]])
                index += 1
            else:
                raise Unsupported('unsupported Lua string escape')
        return bytes(output)

    def literal_concat(index, name):
        statement = body[index]
        if (not isinstance(statement, N.LocalAssign) or len(statement.targets) != 1
                or getattr(statement.targets[0], 'id', None) != name or len(statement.values) != 1):
            raise Unsupported('unsupported decoder literal binding')
        pending = [statement.values[0]]
        output = bytearray()
        while pending:
            value = pending.pop()
            if isinstance(value, N.Concat):
                pending.extend((value.right, value.left))
            elif isinstance(value, N.String):
                output.extend(literal_bytes(value))
                if len(output) > MAX_INPUT:
                    raise Unsupported('decoder literal limit exceeded')
            else:
                raise Unsupported('decoder data must consist only of string literals and concatenation')
        return bytes(output)

    encoded = literal_concat(1, 'V')
    byte_map = literal_concat(13, 'c')
    alphabet = literal_concat(18, 'c')
    stmt = body[166]
    if (not isinstance(stmt, N.LocalAssign) or len(stmt.targets) != 1
            or getattr(stmt.targets[0], 'id', None) != 'oJ' or len(stmt.values) != 1
            or not isinstance(stmt.values[0], N.Call)
            or getattr(stmt.values[0].func, 'id', None) != 'q'
            or len(stmt.values[0].args) != 3
            or not all(isinstance(arg, N.Number) for arg in stmt.values[0].args)):
        raise Unsupported('unsupported first-layer decoder call')
    values = [arg.n for arg in stmt.values[0].args]
    decoded = decode_layer(encoded, alphabet, byte_map, values[0], values[1], values[2])
    # The next encoded blob is referenced by W(start, length) in the verified
    # bootstrap function. Decode just the transport, not its unknown VM codec.
    stage_calls = [node for node in ast.walk(body[215]) if isinstance(node, N.Call)
                   and getattr(node.func, 'id', None) == 'W']
    if len(stage_calls) != 1 or len(stage_calls[0].args) != 2 or not all(isinstance(arg, N.Number) for arg in stage_calls[0].args):
        raise Unsupported('unsupported second-stage transport call')
    stage_start, stage_length = (arg.n for arg in stage_calls[0].args)
    stage_transport = decode_transport(encoded, alphabet, stage_length, stage_start)
    reader = DataReader(decoded)
    root = reader.read()
    if not isinstance(root, dict):
        raise Unsupported('unsupported first-layer VM data structure')
    # No string values, sample content, serialized data or partially reconstructed
    # source are returned, printed or written to disk.
    vm = inspect_vm_graph(root)
    prefix_literals = [node for node in ast.walk(body[211]) if isinstance(node, N.String)]
    if len(prefix_literals) != 1:
        raise Unsupported('unsupported constant descriptor prefix')
    constant_types = inspect_constants(root, encoded, alphabet, byte_map, literal_bytes(prefix_literals[0]))
    return {'status': 'inspection_only_not_deobfuscated', 'decoded_bytes': len(decoded),
            'second_stage_transport_bytes': len(stage_transport),
            'serialized_values': reader.total, 'root_fields': len(root), 'bootstrap_vm': vm,
            'constant_types': constant_types,
            'tag_counts': {str(k): v for k, v in sorted(reader.tags.items())}}


def main(argv=None):
    parser = argparse.ArgumentParser(description='Static v13.3 first-layer inspector; does not deobfuscate.')
    parser.add_argument('input', type=Path)
    args = parser.parse_args(argv)
    try:
        resource_limits()
        with args.input.open('rb') as f:
            raw = f.read(MAX_INPUT + 1)
        if len(raw) > MAX_INPUT:
            raise Unsupported('input size limit exceeded')
        try:
            text = raw.decode('ascii')
        except UnicodeDecodeError:
            raise Unsupported('non-ASCII source encoding is unsupported') from None
        result = inspect(text)
        print(json.dumps(result, sort_keys=True))
        return 0
    except Exception as exc:
        # Third-party parser exceptions can embed source text. Only our own
        # deliberately static error messages are safe to print.
        message = str(exc) if isinstance(exc, Unsupported) else 'input, resource, or internal limit reached'
        print('Inspection failed: ' + message, file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
