#!/usr/bin/env python3
"""Narrow, static reading candidate for one observed Goofy V11 VM profile.

This is NOT a complete devirtualizer. It recognizes certain call blocks and a
checksum-decoded string function with an exact instruction fingerprint.
Nothing in the input or output is executed. Branches, environment and guards
are not recovered; never treat the candidate as equivalent to the program.
"""
import argparse
import hashlib
from pathlib import Path

from v11_final_lift import lift_block
from v11_final_static import (Unsupported, _closure_refs,
                              _unwrap_instruction, analyze, children,
                              constant_candidates)

DECODER = '32530412a21904e7ccdcd0fb950e6d2b00f9565efd645048735e6d287e8b8038'


def _decode_string(data, key, seed):
    """Pure byte arithmetic transcribed from the verified decoder instruction set."""
    if not key or len(key) > 4096 or len(data) > 65536 or not 0 <= seed <= 255:
        raise Unsupported('unsupported decoder inputs')
    state = (seed * 193 + 911 + len(key) * 17) % 65536
    for i, byte in enumerate(key, 1):
        state = (state * 109 + byte * 3 + i * 29 + seed) % 65536
    previous = (seed + len(key) * 31) % 256
    output = bytearray()
    for i, byte in enumerate(data, 1):
        key_byte = key[(i - 1) % len(key)]
        mask = (state + state // 128 + key_byte * 5 + i * 7 + seed) % 256
        output.append((byte - mask - previous) % 256)
        previous = byte
        state = (state * 3 + byte * 13 + key_byte * 11 + i + seed * 5) % 65536
    return bytes(output)


def _find_calls(instructions, candidates, verified):
    """Find candidate calls in supported straight-line blocks.

    A visible closure write only motivates an entry-state assumption; unknown
    instructions, captured cells and branches may invalidate it. Multiple
    symbolic results for the same call site, or multiple sites, are rejected.
    """
    visible = {}
    found = {}
    if len(instructions) > 512:
        raise Unsupported('instruction count limit')
    cache = {}
    decoded_bytes = 0
    exhausted = False

    def decode_cached(data, key, seed):
        nonlocal decoded_bytes, exhausted
        args = (data, key, seed)
        if args not in cache:
            decoded_bytes += len(data) + len(key)
            if decoded_bytes > 4 * 1024 * 1024 or len(cache) >= 256:
                exhausted = True
                raise Unsupported('decoder work limit')
            cache[args] = _decode_string(*args)
        return cache[args]

    for start, ins in enumerate(instructions):
        # These are deliberately not treated as control-flow/data-flow proof.
        # Restrict the search budget and decoder assumptions to a small number.
        registers = [reg for reg, item in visible.items() if item is not None]
        if len(registers) > 4:
            raise Unsupported('decoder register search limit')
        for reg in registers:
            try:
                end, value = lift_block(instructions, start, reg, candidates,
                                        decode_cached, with_end=True)
            except Unsupported:
                continue
            found.setdefault(end, set()).add(value)
            if len(found) > 16 or len(found[end]) > 16:
                raise Unsupported('candidate search limit')
        # Only direct operations and generic dispatcher children can be closure
        # instructions. Other fused handlers interpret their children differently.
        items = ins.children if ins.opcode == 7538 else (ins,)
        for item in items:
            fields = dict(item.fields)
            dest = fields.get(1, 0)
            if not isinstance(dest, int) or not 0 <= dest <= 255:
                continue
            if dest in visible:
                visible[dest] = None
            if item.opcode == 11755 and not item.children:
                try:
                    refs = _closure_refs((item,))
                    if len(refs) == 1 and (refs[0][0], refs[0][1]) in verified:
                        visible[dest] = item
                except Unsupported:
                    pass
    if exhausted:
        raise Unsupported('decoder work limit')
    if len(found) != 1:
        raise Unsupported('no unique supported call site')
    values = next(iter(found.values()))
    if len(values) != 1:
        raise Unsupported('ambiguous supported call candidate')
    return next(iter(values))


def recover_call(text):
    """Return (lookup bytes, argument bytes), or reject; not full source."""
    main, _ = analyze(text)
    decoded_children = children(main)
    verified = {(c.identifier, c.token) for c in decoded_children
                if c.argument_count == 3 and hashlib.sha256(repr(c.program.instructions).encode()).hexdigest() == DECODER}
    if not verified:
        raise Unsupported('unrecognized string decoder')
    candidates = constant_candidates(main, standard_libraries=True)
    instructions = tuple(_unwrap_instruction(op, pos) for pos, op in enumerate(main.instructions, 1))
    return _find_calls(instructions, candidates, verified)


def _lua_bytes(data):
    # Lua decimal escapes have exactly three digits, so following digits cannot
    # accidentally extend an escape. Keep readable ASCII where safe.
    result = []
    for byte in data:
        if byte == 34:
            result.append('\\"')
        elif byte == 92:
            result.append('\\\\')
        elif 32 <= byte <= 126:
            result.append(chr(byte))
        else:
            result.append('\\%03d' % byte)
    return '"' + ''.join(result) + '"'


def render_candidate(name, argument):
    return ('-- UNVERIFIED PARTIAL CANDIDATE; NOT THE ORIGINAL PROGRAM.\n'
            '-- UNRESOLVED: control flow, guards, environment, decoder binding, and other side effects.\n'
            '-- Assumes the standard string, math and environment functions. Do not run as the original.\n'
            'local environment = ... -- UNRESOLVED: original environment\n'
            f'environment[{_lua_bytes(name)}]({_lua_bytes(argument)})\n')


def main():
    parser = argparse.ArgumentParser(description='Extract a narrowly supported, unverified V11 reading candidate (no Lua execution).')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True)
    args = parser.parse_args()
    try:
        if args.input.resolve() == args.output.resolve():
            raise Unsupported('input and output must differ')
        if args.input.stat().st_size > 1024 * 1024:
            raise Unsupported('input size limit')
        text = args.input.read_text(encoding='utf8')
        name, argument = recover_call(text)
        # Do not overwrite a user file, even if the candidate is incomplete.
        with args.output.open('x', encoding='utf8', newline='\n') as output:
            output.write(render_candidate(name, argument))
    except (OSError, UnicodeError, Unsupported) as exc:
        parser.exit(1, f'No supported partial candidate: {exc}\n')
    print('Unverified partial candidate written; guards and behavior remain unresolved.')


if __name__ == '__main__':
    main()
