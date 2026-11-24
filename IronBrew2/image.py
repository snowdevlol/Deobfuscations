#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Experimental static IronBrew 2.7 image inspection, not source recovery."""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import tempfile
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'Luast' / 'deobfuscator'))
from luastdeob import ast_nodes as A
from luastdeob.lexer import LuaSyntaxError, Lexer
from luastdeob.parser import Parser

MAX_SOURCE = 4 * 1024 * 1024
MAX_IMAGE = 4 * 1024 * 1024
MAX_DICT_BYTES = 16 * 1024 * 1024
MAX_ITEMS = 100_000
MAX_DEPTH = 80
MAX_TOKENS = 200_000
ALPHABET = b'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'


class InvalidImage(ValueError):
    pass


def decompress(data: bytes) -> bytes:
    """Decode the generator's base36 LZW stream, with explicit resource limits."""
    if not data or len(data) > MAX_SOURCE:
        raise InvalidImage('empty or oversized compressed stream')
    pos = 0

    def read_code():
        nonlocal pos
        if pos >= len(data) or data[pos] not in ALPHABET:
            raise InvalidImage('invalid code length')
        length = ALPHABET.index(data[pos])
        pos += 1
        if not 1 <= length <= 6 or pos + length > len(data):
            raise InvalidImage('invalid or truncated code')
        digits = data[pos:pos + length]
        pos += length
        if any(c not in ALPHABET for c in digits) or (len(digits) > 1 and digits[0] == 48):
            raise InvalidImage('invalid base36 code')
        return int(digits, 36)

    code = read_code()
    if code >= 256:
        raise InvalidImage('invalid first LZW code')
    dictionary = [bytes((i,)) for i in range(256)]
    previous = dictionary[code]
    result = bytearray(previous)
    allocated = 256
    while pos < len(data):
        code = read_code()
        if code < len(dictionary):
            item = dictionary[code]
        elif code == len(dictionary):
            item = previous + previous[:1]
        else:
            raise InvalidImage('invalid LZW dictionary reference')
        if len(result) + len(item) > MAX_IMAGE:
            raise InvalidImage('decompressed image exceeds limit')
        entry = previous + item[:1]
        allocated += len(entry)
        if allocated > MAX_DICT_BYTES or len(dictionary) >= MAX_ITEMS:
            raise InvalidImage('LZW dictionary exceeds limit')
        dictionary.append(entry)
        result.extend(item)
        previous = item
    return bytes(result)


class BoundedTokens(list):
    def append(self, token):
        if len(self) >= MAX_TOKENS:
            raise InvalidImage('Lua token limit exceeded')
        super().append(token)


def parse_source(source: bytes):
    if len(source) > MAX_SOURCE:
        raise InvalidImage('source exceeds limit')
    try:
        lexer = Lexer(source.decode('latin1'))
        lexer.tokens = BoundedTokens()
        tokens = lexer.tokenize()
        # Reuse Luast's parser without tokenizing a second time.
        parser = Parser.__new__(Parser)
        parser.toks, parser.i, parser.strict = tokens, 0, True
        return parser.parse_chunk()
    except InvalidImage:
        raise
    except (LuaSyntaxError, RecursionError, ValueError) as exc:
        raise InvalidImage('unsupported Lua syntax') from exc


def candidate_literal(block):
    """Locate a candidate by AST shape; this is not proof of loader semantics."""
    candidates = []
    for fn, assignment in zip(block.stmts, block.stmts[1:]):
        if not (isinstance(fn, A.FunctionStat) and fn.is_local and isinstance(fn.target, A.Name)
                and len(fn.func.params) == 1 and isinstance(assignment, A.LocalAssign)
                and len(assignment.names) == len(assignment.values) == 1):
            continue
        call = assignment.values[0]
        if not (isinstance(call, A.Call) and isinstance(call.func, A.Name) and call.func.name == fn.target.name
                and len(call.args) == 1 and isinstance(call.args[0], A.String)):
            continue
        nodes = list(A.walk(fn.func.body))
        numbers = {n.value for n in nodes if isinstance(n, A.Number)}
        if 256 in numbers and 36 in numbers and any(isinstance(n, A.While) for n in nodes) and any(isinstance(n, A.NumericFor) for n in nodes):
            candidates.append((assignment.names[0], call.args[0].value))
    if len(candidates) != 1:
        raise InvalidImage('expected exactly one compressed image candidate')
    return candidates[0]


def extract_candidate(source: bytes) -> bytes:
    return decompress(candidate_literal(parse_source(source))[1])


class Reader:
    def __init__(self, image: bytes, profile: dict):
        if not isinstance(image, bytes) or len(image) > MAX_IMAGE:
            raise InvalidImage('invalid or oversized image')
        if not isinstance(profile, dict):
            raise InvalidImage('invalid profile')
        self.image = image
        self.pos = 0
        self.items = 0
        required = {'ParameterCount', 'StringTable', 'Instructions', 'Constants', 'Functions', 'LineInfo'}
        steps = profile.get('chunk_steps')
        mapping = profile.get('constant_mapping')
        keys = [profile.get(k) for k in ('primary_xor_key', 'instruction_xor_key1', 'instruction_xor_key2')]
        if not isinstance(steps, list) or len(steps) != 6 or any(not isinstance(x, str) for x in steps) or set(steps) != required:
            raise InvalidImage('invalid chunk step permutation')
        if not isinstance(mapping, list) or len(mapping) != 4 or any(type(x) is not int for x in mapping) or sorted(mapping) != list(range(4)):
            raise InvalidImage('invalid constant mapping')
        if any(type(x) is not int or not 0 <= x <= 255 for x in keys) or type(profile.get('preserve_line_info')) is not bool:
            raise InvalidImage('invalid keys or line-info setting')
        self.steps, self.mapping = steps, mapping
        self.key, self.ikey1, self.ikey2 = keys
        self.line_info = profile['preserve_line_info']

    def read(self, size):
        if size < 0 or size > len(self.image) - self.pos:
            raise InvalidImage('truncated image')
        result = bytes(x ^ self.key for x in self.image[self.pos:self.pos + size])
        self.pos += size
        return result

    def u8(self):
        return self.read(1)[0]

    def u32(self):
        return int.from_bytes(self.read(4), 'little')

    def count(self):
        value = self.u32()
        self.items += value
        if self.items > MAX_ITEMS:
            raise InvalidImage('item limit exceeded')
        return value

    def chunk(self, depth=0):
        if depth > MAX_DEPTH:
            raise InvalidImage('prototype nesting limit exceeded')
        chunk = {'parameters': None, 'constants': [], 'instructions': [], 'functions': []}
        for step in self.steps:
            if step == 'ParameterCount':
                chunk['parameters'] = self.u8()
            elif step == 'Constants':
                for _ in range(self.count()):
                    tag = self.u8()
                    if tag == self.mapping[1]:
                        value = {'kind': 'boolean', 'value': self.u8() != 0}
                    elif tag == self.mapping[2]:
                        bits = self.read(8)
                        value = {'kind': 'number', 'little_endian_hex': bits.hex()}
                    elif tag == self.mapping[3]:
                        string = self.read(self.u32())
                        value = {'kind': 'string', 'base64': base64.b64encode(string).decode('ascii')}
                    else:
                        raise InvalidImage('unsupported constant tag')
                    chunk['constants'].append(value)
            elif step == 'Instructions':
                for _ in range(self.count()):
                    d1, d2 = self.u32() ^ self.ikey1, self.u32() ^ self.ikey2
                    typ, a, opcode = d1 & 3, (d1 >> 2) & 511, d2 & 2047
                    b = (d1 >> 11) & 511 if typ == 0 else d2 >> 11
                    c = (d1 >> 20) & 511 if typ in (0, 3) else None
                    if typ in (2, 3):
                        b -= 1048575
                    chunk['instructions'].append({'type': typ, 'virtual_opcode': opcode, 'a': a, 'b': b, 'c': c, 'data2': d2})
            elif step == 'Functions':
                chunk['functions'] = [self.chunk(depth + 1) for _ in range(self.count())]
            elif step == 'LineInfo' and self.line_info:
                chunk['lines'] = [self.u32() for _ in range(self.count())]
        return chunk


def decode_image(image: bytes, profile: dict):
    if isinstance(profile, dict) and 'format' in profile:
        if profile['format'] != 'descriptor-v1-inspection':
            raise InvalidImage('unknown image profile format')
        from descriptor_inspection import decode_descriptor
        return decode_descriptor(image, profile)
    reader = Reader(image, profile)
    chunk = reader.chunk()
    if reader.pos != len(image):
        raise InvalidImage('trailing image data or wrong profile')
    return chunk


def atomic_write(path: Path, data: bytes):
    """Do not truncate an existing destination if writing the new data fails."""
    fd, tmp = tempfile.mkstemp(prefix='.ironbrew-', dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as out:
            out.write(data)
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except FileNotFoundError:
            pass
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path)
    profiles = parser.add_mutually_exclusive_group()
    profiles.add_argument('--profile', type=Path, help='experimental external serializer profile JSON')
    profiles.add_argument('--infer-profile', action='store_true', help='heuristically infer an unverified profile from the AST')
    parser.add_argument('--image', type=Path, help='write extracted, still-XOR-masked candidate image')
    parser.add_argument('--handlers', action='store_true', help='include candidate handler ASTs (requires a profile)')
    parser.add_argument('--source', type=Path, help='write a narrow, unverified Lua source candidate (requires a profile)')
    parser.add_argument('--source-level', choices=('raw', 'reconstructed', 'optimized'), default='raw',
                        help='candidate presentation level (default: raw)')
    parser.add_argument('--recovery-report', type=Path, help='write a JSON recovery report, including refusals')
    args = parser.parse_args()
    safe_report = None
    recovery_report = {'status': 'refused', 'semantic_equivalence_status': 'not verified',
                       'unresolved_instructions': 'unknown', 'control_flow_confidence': 'unknown',
                       'inferred_variables': [], 'successfully_recovered_features': {}}
    try:
        inputs = [args.input] + ([args.profile] if args.profile else [])
        outputs = [p for p in (args.image, args.source, args.recovery_report) if p is not None]
        if len({p.resolve() for p in outputs}) != len(outputs) or any(out.resolve() == item.resolve() for out in outputs for item in inputs):
            raise InvalidImage('outputs must not overwrite inputs or each other')
        safe_report = args.recovery_report
        if args.source_level != 'raw' and not args.source:
            raise InvalidImage('--source-level requires --source')
        if args.recovery_report and not args.source:
            raise InvalidImage('--recovery-report requires --source')
        with args.input.open('rb') as file:
            source = file.read(MAX_SOURCE + 1)
        image = extract_candidate(source)
        report = {'classification': 'unverified-compressed-vm-image-candidate', 'bytes': len(image), 'sha256': hashlib.sha256(image).hexdigest(), 'source_recovered': False}
        if args.infer_profile:
            from profile_inference import infer_profile
            candidate_profile = infer_profile(source)
            report['profile_candidate'] = candidate_profile
            report['prototype'] = decode_image(image, candidate_profile)
        if args.profile:
            with args.profile.open('rb') as file:
                raw = file.read(65537)
            if len(raw) > 65536:
                raise InvalidImage('profile exceeds limit')
            profile = json.loads(raw)
            report['prototype'] = decode_image(image, profile)
        if args.handlers:
            if 'prototype' not in report:
                raise InvalidImage('--handlers requires --profile or --infer-profile')
            from dispatch import handler_candidates, prototype_opcodes
            report['handler_ast_candidates'] = handler_candidates(source, prototype_opcodes(report['prototype']))
        source_candidate = None
        if args.source:
            if 'prototype' not in report:
                raise InvalidImage('--source requires --profile or --infer-profile')
            from source_candidate import recover
            source_candidate = recover(source, candidate_profile if args.infer_profile else profile, report['prototype'])
            from readable_candidate import render
            source_candidate, recovery_report = render(source_candidate, args.source_level)
            recovery_report['status'] = 'candidate'
            report['recovery_report'] = recovery_report
            report['source_candidate_written'] = True
            report['source_classification'] = 'unverified-narrow-lua-source-candidate'
        if args.image:
            atomic_write(args.image, image)
        if args.source:
            atomic_write(args.source, source_candidate.encode('utf-8'))
        if safe_report:
            atomic_write(safe_report, (json.dumps(recovery_report, indent=2) + '\n').encode())
        print(json.dumps(report, indent=2))
    except (OSError, ValueError, RecursionError) as exc:
        if safe_report:
            recovery_report = {'status': 'refused', 'semantic_equivalence_status': 'not verified',
                               'unresolved_instructions': 'unknown; inspect candidate handler ASTs with --handlers',
                               'control_flow_confidence': 'unknown', 'inferred_variables': [],
                               'successfully_recovered_features': {}, 'reason': str(exc)}
            try:
                atomic_write(safe_report, (json.dumps(recovery_report, indent=2) + '\n').encode())
            except OSError as report_exc:
                print(f'report error: {report_exc}', file=sys.stderr)
        print(f'error: {exc}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
