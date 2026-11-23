#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Format and algorithms studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
"""Static, bounded extraction of one Eatfuscator outer envelope profile.

The returned bytes are an untrusted executable loader, NOT the original source.
Nothing in this module executes the input or the extracted loader.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import zlib

MAX_INPUT = 4 * 1024 * 1024
MAX_LOADER = 8 * 1024 * 1024
MAX_LITERALS = 10000
IDENT = rb'[A-Za-z_][A-Za-z0-9_]*'
OPEN = re.compile(rb'local\s+' + IDENT + rb'\s*=\s*\[(={0,16})\[')
SIZE = re.compile(rb'\s*local\s+' + IDENT + rb'\s*=\s*(\d{1,9})\b')
KEY = re.compile(rb'\(' + IDENT + rb'\*(\d{1,3})\+(\d{1,3})\)%256\)%256\)')
ALPHABET = frozenset(set(range(33, 127)) - {34, 37, 92})


class InvalidEnvelope(ValueError):
    pass


def extract(data: bytes):
    if not isinstance(data, bytes) or len(data) > MAX_INPUT:
        raise InvalidEnvelope('input exceeds the size limit')
    # Enumerate long-string local assignments linearly, skipping each literal.
    # This is a format extractor, not a Lua parser or authenticity check.
    literals, pos = [], 0
    while True:
        match = OPEN.search(data, pos)
        if not match:
            break
        close = b']' + match.group(1) + b']'
        end = data.find(close, match.end())
        if end < 0:
            raise InvalidEnvelope('unterminated long string')
        literals.append((match.start(), match.end(), end, end + len(close)))
        if len(literals) > MAX_LITERALS:
            raise InvalidEnvelope('too many long strings')
        pos = end + len(close)
    payloads = [x for x in literals if data[x[1]:x[1]+4] == b'EAT-']
    if len(payloads) != 1:
        raise InvalidEnvelope('expected exactly one EAT- payload')
    payload = payloads[0]
    alphabets = [data[a:b] for start, a, b, _ in literals
                 if start < payload[0] and b - a == 91 and frozenset(data[a:b]) == ALPHABET]
    if len(alphabets) != 1:
        raise InvalidEnvelope('expected exactly one valid outer alphabet')
    alphabet = alphabets[0]
    tail = data[payload[3]:]
    size_match = SIZE.match(tail)
    keys = list(KEY.finditer(tail))
    if not size_match or len(keys) != 1:
        raise InvalidEnvelope('outer size or byte transform not found unambiguously')
    size, k1, k2 = int(size_match.group(1)), int(keys[0].group(1)), int(keys[0].group(2))
    if not (1 <= k1 <= 253 and k1 % 2 and 0 <= k2 <= 255):
        raise InvalidEnvelope('invalid byte transform')
    symbols = data[payload[1]+4:payload[2]]
    if not size or len(symbols) != ((size + 3) // 4) * 5:
        raise InvalidEnvelope('inconsistent packed length')
    digits = {ch: i for i, ch in enumerate(alphabet)}
    raw = bytearray()
    for offset in range(0, len(symbols), 5):
        value = 0
        for ch in symbols[offset:offset+5]:
            digit = digits.get(ch)
            if digit is None:
                raise InvalidEnvelope('invalid packed symbol')
            value = value * 91 + digit
        if value > 0xffffffff:
            raise InvalidEnvelope('packed word overflow')
        word = value.to_bytes(4, 'big')
        for byte in word:
            if len(raw) < size:
                i = len(raw)
                raw.append((byte - (i * k1 + k2)) & 255)
            elif byte != 0:
                raise InvalidEnvelope('invalid packed padding')
    try:
        dec = zlib.decompressobj(-15)
        loader = dec.decompress(raw, MAX_LOADER + 1)
    except zlib.error as e:
        raise InvalidEnvelope('invalid raw DEFLATE stream') from e
    if len(loader) > MAX_LOADER or dec.unconsumed_tail:
        raise InvalidEnvelope('expanded loader exceeds the size limit')
    if not dec.eof or dec.unused_data:
        raise InvalidEnvelope('incomplete or trailing DEFLATE data')
    info = {
        'format': 'eatfuscator-outer-envelope',
        'profile': 'upstream-0.40.0-06e542b4',
        'compressed_bytes': size,
        'loader_bytes': len(loader),
        'input_sha256': hashlib.sha256(data).hexdigest(),
        'loader_sha256': hashlib.sha256(loader).hexdigest(),
        'classification': 'unverified-extracted-loader',
        'warning': 'Executable untrusted loader; not original source or decoded VM bytecode. Do not run it.',
    }
    return loader, info


def atomic_write(path, content):
    dest = Path(path)
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(dir=dest.parent, prefix='.eat-', delete=False) as out:
            tmp = out.name
            out.write(content)
        os.replace(tmp, dest)
        tmp = None
    finally:
        if tmp is not None:
            os.unlink(tmp)


def main(argv=None):
    parser = argparse.ArgumentParser(description='Statically extract the untrusted Eatfuscator outer loader (not original source).')
    parser.add_argument('input', help='outer artifact')
    parser.add_argument('-o', '--output', help='write untrusted loader bytes (never execute the output)')
    args = parser.parse_args(argv)
    try:
        source = Path(args.input)
        if args.output and source.resolve() == Path(args.output).resolve():
            raise InvalidEnvelope('input and output must differ')
        with source.open('rb') as f:
            data = f.read(MAX_INPUT + 1)
        loader, info = extract(data)
        if args.output:
            atomic_write(args.output, loader)
        print(json.dumps(info, indent=2))
        return 0
    except (OSError, InvalidEnvelope) as e:
        print(f'Eatfuscator inspection failed: {e}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
