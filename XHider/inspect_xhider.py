# SPDX-License-Identifier: MIT
# Container and VM format studied from memcpython/lua-deobfuscators,
# commit d14f8520a8191a71f0049ea6af82da252d8a7c08; see LICENSE-MEMCPYTHON.txt.
"""Experimental, bounded XHD static inspection. Never executes Lua.

This is not a decompiler: wrapper/offset matches and decoded image are
unverified, can be forged or wrong, and do not prove runtime behavior.
"""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import sys

MAX_INPUT = 2 * 1024 * 1024
MAX_ENTRIES = 4096
MAX_IMAGE = 2 * 1024 * 1024
MAX_INSTRUCTIONS = 100000
MAX_CONSTANTS = 10000
ID = rb'[A-Za-z_][A-Za-z0-9_]{0,63}'
PAYLOAD = re.compile(rb'\[(={0,8})\[XHD:(.*?)\]\1\]', re.S)
TABLE = re.compile(rb'\blocal\s+' + ID + rb'\s*=\s*\{([^{}]{1,512})\}')
KEY = re.compile(rb'\s*0[xX]([0-9a-fA-F]{1,2})\s*(?:[,;]\s*0[xX]([0-9a-fA-F]{1,2})\s*){3}')
HEX = re.compile(rb'0[xX]([0-9a-fA-F]{1,2})')
TRIM = re.compile(rb'string\.sub\(\s*' + ID + rb'\s*,\s*0x5\s*\)\s*,\s*0x([0-9a-fA-F]{1,2})', re.I)
DECODER = re.compile(rb'\bfunction\s+(' + ID + rb')\s*\(\s*' + ID + rb'\s*\)')


class Unsupported(ValueError):
    pass


def base85(encoded, trim):
    if not encoded or len(encoded) > MAX_IMAGE * 2 or any(c < 33 or c > 117 for c in encoded):
        raise Unsupported('invalid or oversized base85 payload')
    out = bytearray()
    for start in range(0, len(encoded), 5):
        group = encoded[start:start+5]
        value = 0
        for c in group:
            value = value * 85 + c - 33
        for _ in range(5-len(group)):
            value = value * 85 + 84
        if value > 0xffffffff:
            raise Unsupported('base85 group overflow')
        out.extend(value.to_bytes(4, 'big'))
        if len(out) > MAX_IMAGE:
            raise Unsupported('decoded container exceeds limit')
    if trim < 0 or trim > len(out):
        raise Unsupported('invalid container trim')
    return bytes(out[:len(out)-trim] if trim else out)


def parse_image(data):
    if len(data) > MAX_IMAGE:
        raise Unsupported('image too large')
    cursor = 0
    def read(width):
        nonlocal cursor
        if cursor + width > len(data):
            raise Unsupported('truncated image')
        result = int.from_bytes(data[cursor:cursor+width], 'little')
        cursor += width
        return result
    count = read(3)
    if not 0 < count < 1024:
        raise Unsupported('invalid function count')
    functions = [read(3) for _ in range(count)]
    count = read(3)
    if count > MAX_CONSTANTS:
        raise Unsupported('too many constants')
    offsets = [read(4) for _ in range(count)]
    count = read(3)
    if count > MAX_INSTRUCTIONS or cursor + count*4 > len(data):
        raise Unsupported('invalid instruction stream')
    instructions = data[cursor:cursor+count*4]
    const_base = cursor + count*4
    constants = []
    string_bytes = 0
    for offset in offsets:
        pos = const_base + offset
        if pos >= len(data):
            raise Unsupported('invalid constant offset')
        kind = data[pos]
        if kind == 0:
            if pos+5 > len(data):
                raise Unsupported('truncated string length')
            size = int.from_bytes(data[pos+1:pos+5], 'little')
            if size > MAX_IMAGE or pos+5+size > len(data):
                raise Unsupported('truncated string')
            string_bytes += size
            if string_bytes > MAX_IMAGE:
                raise Unsupported('constant output exceeds limit')
            constants.append({'type': 'string', 'base64': base64.b64encode(data[pos+5:pos+5+size]).decode()})
        elif kind in (1, 2, 3):
            width = 8 if kind == 3 else 4
            if pos+1+width > len(data):
                raise Unsupported('truncated number')
            constants.append({'type': {1:'positive_integer', 2:'negative_integer', 3:'encoded_double'}[kind],
                              'bytes_hex': data[pos+1:pos+1+width].hex()})
        else:
            raise Unsupported('unsupported constant type')
    return {'function_entries': functions, 'constant_candidates': constants,
            'instruction_count': count, 'instruction_bytes_sha256': hashlib.sha256(instructions).hexdigest(),
            'opcode_bytes': sorted(set(instructions[::4]))}


def inspect(data):
    if not isinstance(data, bytes) or not data or len(data) > MAX_INPUT or b'\x00' in data:
        raise Unsupported('empty, binary or oversized input')
    if data.count(b'XHD:') != 1:
        raise Unsupported('expected exactly one XHD marker')
    matches = list(PAYLOAD.finditer(data))
    if len(matches) != 1:
        raise Unsupported('expected exactly one XHD container')
    match = matches[0]
    tables = [m.group(1) for m in TABLE.finditer(data[:match.start()]) if KEY.fullmatch(m.group(1))]
    if len(tables) != 1:
        raise Unsupported('ambiguous or missing key table')
    key = bytes(int(x, 16) for x in HEX.findall(tables[0]))
    suffix = data[match.end():match.end()+700]
    trims = list(TRIM.finditer(suffix))
    decoders = list(DECODER.finditer(suffix))
    if len(trims) != 1 or len(decoders) != 1:
        raise Unsupported('ambiguous or unsupported container metadata')
    container = base85(match.group(2), int(trims[0].group(1), 16))
    name = re.escape(decoders[0].group(1))
    calls = re.compile(rb'\b' + name + rb'\s*\(\s*0[xX]([0-9a-fA-F]{1,8})\s*\)')
    offsets = set()
    for m in calls.finditer(data):
        offsets.add(int(m.group(1), 16))
        if len(offsets) > MAX_ENTRIES:
            raise Unsupported('too many referenced entries')
    entries = []
    total_entry_bytes = 0
    for offset in sorted(offsets):
        if offset+4 > len(container):
            continue
        size = int.from_bytes(bytes(container[offset+i] ^ key[i] for i in range(4)), 'little')
        if size > MAX_IMAGE or offset+4+size > len(container):
            continue
        total_entry_bytes += size
        if total_entry_bytes > MAX_IMAGE * 2:
            raise Unsupported('referenced entries exceed limit')
        value = bytes(x ^ key[i % 4] for i, x in enumerate(container[offset+4:offset+4+size]))
        entries.append((offset, value))
    candidates = []
    candidate_size = 0
    for offset, value in entries:
        try:
            image = parse_image(value)
        except Unsupported:
            continue
        candidate_size += len(json.dumps(image))
        if len(candidates) >= 32 or candidate_size > MAX_IMAGE * 2:
            raise Unsupported('image candidate report exceeds limit')
        candidates.append({'container_offset': offset, 'image_sha256': hashlib.sha256(value).hexdigest(), **image})
    return {'classification': 'unverified-xhider-static-inspection',
            'warning': 'Heuristic wrapper, decoded bytes and VM image candidates only; may be forged, incomplete or incorrect. Not source recovery; opcode meanings and behavior are not verified.',
            'input_sha256': hashlib.sha256(data).hexdigest(), 'container_bytes': len(container),
            'referenced_entries': len(entries), 'image_candidates': candidates}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input')
    args = parser.parse_args()
    try:
        with Path(args.input).open('rb') as file:
            result = inspect(file.read(MAX_INPUT+1))
        print(json.dumps(result, indent=2))
    except (Unsupported, OSError) as error:
        print('XHider inspection failed: ' + str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
