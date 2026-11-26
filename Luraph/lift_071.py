#!/usr/bin/env python3
"""Produce a non-executable, candidate instruction listing for pinned sample 071.

Static evidence only. Recovered fragments refer to VM state; listing every PC
in file order does not establish reachability or recover application behavior.
"""
import argparse
import base64
import json
import subprocess
from pathlib import Path

from read_071 import decode_program
from unpack_147 import extract_parts, Unsupported

BRIDGE = Path(__file__).with_name('lift_071_batch.js')
MAX_INPUT = 4 * 1024 * 1024


def lift_sample(data, prototype_index):
    if len(data) > MAX_INPUT:
        raise Unsupported('input too large')
    vm, payload, _ = extract_parts(data)
    program = decode_program(vm, payload)  # validates both hashes
    if not 1 <= prototype_index <= len(program.prototypes):
        raise Unsupported('prototype index out of range')
    prototype = program.prototypes[prototype_index - 1]
    instructions = []
    for ins in prototype.instructions:
        fields = {}
        for field, value in ins.candidate_fields:
            if isinstance(value, bytes):
                try:
                    value = value.decode('utf-8')
                except UnicodeDecodeError:
                    continue
            # The JS bridge deliberately supports exact integers, booleans and
            # strings only; other values remain unresolved, never guessed.
            if isinstance(value, (bool, str)) or (type(value) is int and abs(value) <= 2**53 - 1):
                fields[str(field)] = value
        instructions.append({'opcode': ins.opcode, 'fields': fields})
    request = {'vm': base64.b64encode(vm).decode('ascii'), 'instructions': instructions}
    result = subprocess.run(['node', str(BRIDGE)], input=json.dumps(request), text=True,
                            capture_output=True, timeout=180, check=True)
    lifted = json.loads(result.stdout)
    if len(lifted) != len(instructions):
        raise Unsupported('incomplete bridge result')
    lines = [
        '-- Static candidate instruction listing for 071ece4a4f154e4a',
        '-- NOT recovered source; NOT executable; no control flow or equivalence established.',
        '-- Fragments use VM register and state names and may be bootstrap or unreachable.',
        '-- Prototype %d of %d; candidate root %d.' % (prototype_index, len(program.prototypes), program.root_index),
    ]
    for ins, item in zip(prototype.instructions, lifted):
        detail = item.get('code') or ('unresolved: ' + item.get('error', 'unknown'))
        # Prefix every line: input data must never escape the Lua comment.
        lines.append('-- PC %d opcode %d' % (ins.pc, ins.opcode))
        lines.extend('-- ' + line for line in detail.splitlines())
    return '\n'.join(lines) + '\n', sum('code' in item for item in lifted), len(lifted)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--prototype', type=int, default=1)
    args = parser.parse_args()
    listing, lifted, total = lift_sample(args.input.read_bytes(), args.prototype)
    with args.output.open('x', encoding='utf-8', newline='\n') as out:
        out.write(listing)
    print('candidate fragments:', lifted, '/', total, '(not executable)')


if __name__ == '__main__':
    main()
