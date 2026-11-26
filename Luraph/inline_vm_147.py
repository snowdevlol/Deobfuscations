#!/usr/bin/env python3
"""Experimental static VM inlining for selected two-stream Luraph loaders.

This removes one runtime decompression call, NOT the application VM. The result
is still protected and must never be mistaken for recovered application source.
We do not execute input or output; runtime equivalence has not been established.
"""
import re
import sys
from pathlib import Path

from unpack_147 import CONTAINER, MAX_INPUT, MAX_OUTPUT, Unsupported, decode_words, decompress, extract_parts

ID = rb'[A-Za-z_][A-Za-z_0-9]*'
FIRST_BINDING = re.compile(rb'(?:\blocal\s+)?(?P<first>' + ID + rb')\s*=\s*(?P<decoder>' + ID + rb')\s*\(\s*$')
PARALLEL_BINDING = re.compile(rb'\blocal\s+(?P<first>' + ID + rb')\s*,\s*(?P<second>' + ID + rb')\s*=\s*(?P<decoder>' + ID + rb')\s*\(\s*$')
SEPARATE_SECOND = re.compile(rb'^\s*\)\s*;\s*(?:local\s+)?(?P<second>' + ID + rb')(?:\s*,\s*' + ID + rb')*\s*=\s*(?P<decoder>' + ID + rb')\s*\(\s*$')
PARALLEL_SECOND = re.compile(rb'^\s*\)\s*,\s*(?P<decoder>' + ID + rb')\s*\(\s*$')
# The VM source is first unpacked to a local, and the same decompressor is
# subsequently called on a distinct data variable. Match only this layout.
TAIL = re.compile(rb'\blocal\s+(?P<result>' + ID + rb')\s*=\s*(?P<dec>' + ID + rb')\s*\(\s*(?P<first>' + ID + rb')\s*\)\s*;\s*(?P=first)\s*=\s*(?P=dec)\s*\(\s*(?P<second>' + ID + rb')\s*\)\s*;')
ZSTD_FIRST = re.compile(rb'\blocal\s+(?P<result>' + ID + rb')\s*=\s*(?P<service>' + ID + rb')\s*:\s*DecompressBuffer\s*\(\s*buffer\.fromstring\s*\(\s*(?P<first>' + ID + rb')\s*\)\s*,\s*(?P<algorithm>' + ID + rb')\s*\)\s*;')
ZSTD_SECOND = re.compile(rb'(?:\blocal\s+)?(?P<result>' + ID + rb')\s*=\s*(?P<service>' + ID + rb')\s*:\s*DecompressBuffer\s*\(\s*buffer\.fromstring\s*\(\s*(?P<second>' + ID + rb')\s*\)\s*,\s*(?P<algorithm>' + ID + rb')\s*\)\s*;')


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
    prefix = source[max(0, blocks[0].start()-256):blocks[0].start()]
    between = source[blocks[0].end():blocks[1].start()]
    binding = PARALLEL_BINDING.search(prefix)
    if binding:
        second_binding = PARALLEL_SECOND.fullmatch(between)
        second = binding.group('second')
    else:
        binding = FIRST_BINDING.search(prefix)
        second_binding = SEPARATE_SECOND.fullmatch(between)
        second = second_binding.group('second') if second_binding else None
    if not binding or not second_binding or binding.group('decoder') != second_binding.group('decoder'):
        raise Unsupported('block bindings are ambiguous')
    first = binding.group('first')
    if first == second:
        raise Unsupported('block variables overlap')
    # Tail must occur after both literals; a unique match is required.
    candidates = [m for m in TAIL.finditer(source, blocks[1].end())
                  if m.group('first') == first and m.group('second') == second]
    zstd = [m for m in ZSTD_FIRST.finditer(source, blocks[1].end()) if m.group('first') == first]
    # Zstd requires a matching data decompression followed by a buffer.tostring
    # of the VM result. This is still lexical evidence, not an AST proof.
    zstd_sites = []
    for m in zstd:
        rest = source[m.end():]
        second_sites = [n for n in ZSTD_SECOND.finditer(rest)
                        if n.group('second') == second and n.group('service') == m.group('service')
                        and n.group('algorithm') == m.group('algorithm')]
        if len(second_sites) != 1:
            continue
        n = second_sites[0]
        result_name = re.escape(m.group('result'))
        conversion = re.compile(rb'\b' + result_name + rb'\s*=\s*buffer\.tostring\s*\(\s*' + result_name + rb'\s*\)')
        if conversion.search(rest, n.end()):
            zstd_sites.append(m)
    if len(candidates) + len(zstd_sites) != 1:
        raise Unsupported('loader decompression site is ambiguous')
    if candidates:
        match = candidates[0]
        start = match.start('dec')
        end = source.index(b')', match.end('first')) + 1
        replacement = literal(vm)
    else:
        match = zstd_sites[0]
        start = match.start('service')
        end = match.end() - 1  # preserve the terminating semicolon
        replacement = b'buffer.fromstring(' + literal(vm) + b')'
    # Replace only the first invocation; keep the second stream and all other
    # bytes intact. The original encoded VM stays in the file for inspection.
    result = source[:start] + replacement + source[end:]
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
