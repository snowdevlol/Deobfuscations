#!/usr/bin/env python3
"""Experimental static VM inlining for one two-stream Luraph loader layout.

This removes one runtime decompression call, NOT the application VM. The result
is still protected and must never be mistaken for recovered application source.
We do not execute input or output; runtime equivalence has not been established.
"""
import re
import sys
from pathlib import Path

from unpack_147 import CONTAINER, MAX_INPUT, MAX_OUTPUT, Unsupported, decode_words, decompress, extract_parts

ID = rb'[A-Za-z_][A-Za-z_0-9]*'
FIRST_BINDING = re.compile(rb'(?:\blocal\s+)?(' + ID + rb')\s*=\s*(' + ID + rb')\s*\(\s*$')
# The VM source is first unpacked to a local, and the same decompressor is
# subsequently called on a distinct data variable. Match only this layout.
TAIL = re.compile(rb'\blocal\s+(?P<result>' + ID + rb')\s*=\s*(?P<dec>' + ID + rb')\s*\(\s*(?P<first>' + ID + rb')\s*\)\s*;\s*(?P=first)\s*=\s*(?P=dec)\s*\(\s*(?P<second>' + ID + rb')\s*\)\s*;')


def literal(data):
    # Long literals normalize CR and drop an initial newline in Lua. Fail
    # closed where that would alter the exact source passed to loadstring.
    if not data or data.startswith((b'\n', b'\r')) or b'\r' in data or b'\0' in data:
        raise Unsupported('VM cannot be represented by an exact long literal')
    for n in range(32):
        equals = b'=' * n
        close = b']' + equals + b']'
        if close not in data:
            return b'[' + equals + b'[' + data + close
    raise Unsupported('VM long literal delimiter unavailable')


def inline_vm(source):
    vm, data, mode = extract_parts(source)
    if mode != 'partial_vm':
        raise Unsupported('not a two-stream VM')
    blocks = list(CONTAINER.finditer(source))
    if len(blocks) != 2 or decompress(decode_words(blocks[0].group(2))) != vm:
        raise Unsupported('VM is not the first encoded block')
    binding = FIRST_BINDING.search(source[max(0, blocks[0].start()-256):blocks[0].start()])
    if binding is None:
        raise Unsupported('first block binding is ambiguous')
    first = binding.group(1)
    # Tail must occur after both literals; a unique match is required.
    candidates = [m for m in TAIL.finditer(source, blocks[1].end())
                  if m.group('first') == first and m.group('first') != m.group('second')]
    if len(candidates) != 1:
        raise Unsupported('loader decompression site is ambiguous')
    match = candidates[0]
    start = match.start('dec')
    # Replace only the first invocation; leave the second/data and all other
    # bytes intact. The original encoded VM stays in the file for inspection.
    end = source.index(b')', match.end('first')) + 1
    result = source[:start] + literal(vm) + source[end:]
    if len(result) > MAX_OUTPUT:
        raise Unsupported('output exceeds limit')
    return result


def main():
    if len(sys.argv) != 3:
        raise SystemExit('usage: python3 inline_vm_147.py input.lua output.lua')
    try:
        source = Path(sys.argv[1])
        if source.stat().st_size > MAX_INPUT:
            raise Unsupported('input exceeds limit')
        result = inline_vm(source.read_bytes())
        # Do not silently overwrite existing files or the input.
        with Path(sys.argv[2]).open('xb') as output:
            output.write(result)
        print('Experimental VM inlining only; application remains protected. Runtime behavior is unverified.')
    except (Unsupported, OSError, ValueError) as error:
        print('Unsupported: ' + str(error), file=sys.stderr)
        raise SystemExit(1)


if __name__ == '__main__':
    main()
