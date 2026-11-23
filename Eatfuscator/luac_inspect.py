#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Bounded static inspection of stock Lua 5.1 chunks and optional luac syntax checking.

Binary chunks are parsed in Python, never passed to a Lua interpreter or luac.
The optional source check uses a separately configured trusted luac in parse-only
mode and does not run the submitted source. Neither path decompiles the chunk.
"""
import argparse
import base64
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile

import inspect_eat as outer

MAX_INPUT = 4 * 1024 * 1024
MAX_INSTRUCTIONS = 40000
MAX_CONSTANTS = 50000
MAX_PROTOS = 512
MAX_DEPTH = 80
MAX_DEBUG_ITEMS = 100000
MAX_STRING = 1024 * 1024
OPNAMES = ('MOVE', 'LOADK', 'LOADBOOL', 'LOADNIL', 'GETUPVAL', 'GETGLOBAL',
           'GETTABLE', 'SETGLOBAL', 'SETUPVAL', 'SETTABLE', 'NEWTABLE', 'SELF',
           'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW', 'UNM', 'NOT', 'LEN',
           'CONCAT', 'JMP', 'EQ', 'LT', 'LE', 'TEST', 'TESTSET', 'CALL',
           'TAILCALL', 'RETURN', 'FORLOOP', 'FORPREP', 'TFORLOOP', 'SETLIST',
           'CLOSE', 'CLOSURE', 'VARARG')


class InvalidChunk(outer.InvalidEnvelope):
    pass


def _bytes_record(data):
    return {'bytes': len(data), 'base64': base64.b64encode(data).decode('ascii')}


class Reader:
    def __init__(self, data):
        if not isinstance(data, bytes) or not 12 <= len(data) <= MAX_INPUT:
            raise InvalidChunk('invalid or oversized Lua chunk')
        self.data, self.pos = data, 0
        self.protos, self.total_code, self.total_constants, self.total_debug = [], 0, 0, 0
        head = self.read(12)
        if head[:4] != b'\x1bLua':
            raise InvalidChunk('not a standard Lua binary chunk')
        if head[4] != 0x51 or head[5] != 0:
            raise InvalidChunk('only standard Lua 5.1 format 0 is supported')
        if head[6] not in (0, 1) or head[7] != 4 or head[8] not in (4, 8) or head[9:] != bytes((4, 8, 0)):
            raise InvalidChunk('unsupported Lua 5.1 numeric or ABI layout')
        self.endian = 'little' if head[6] else 'big'
        self.endian_format = '<' if head[6] else '>'
        self.size_t = head[8]

    def read(self, length):
        if length < 0 or length > len(self.data) - self.pos:
            raise InvalidChunk('truncated Lua chunk')
        start = self.pos
        self.pos += length
        return self.data[start:self.pos]

    def integer(self, n=4):
        return int.from_bytes(self.read(n), self.endian)

    def count(self, category, width=1):
        n = self.integer()
        if n > 0x7fffffff or n > (len(self.data)-self.pos)//width:
            raise InvalidChunk('invalid or truncated ' + category + ' count')
        if category == 'instructions':
            self.total_code += n
            if self.total_code > MAX_INSTRUCTIONS:
                raise InvalidChunk('instruction limit exceeded')
        elif category == 'constants':
            self.total_constants += n
            if self.total_constants > MAX_CONSTANTS:
                raise InvalidChunk('constant limit exceeded')
        elif category == 'children':
            if n > MAX_PROTOS - len(self.protos):
                raise InvalidChunk('prototype limit exceeded')
        else:
            self.total_debug += n
            if self.total_debug > MAX_DEBUG_ITEMS:
                raise InvalidChunk('debug metadata limit exceeded')
        return n

    def string(self):
        length = self.integer(self.size_t)
        if length == 0:
            return None
        if length > MAX_STRING:
            raise InvalidChunk('Lua string exceeds limit')
        raw = self.read(length)
        if raw[-1] != 0:
            raise InvalidChunk('unterminated Lua string')
        return raw[:-1]

    def prototype(self, depth=0):
        if depth >= MAX_DEPTH or len(self.protos) >= MAX_PROTOS:
            raise InvalidChunk('prototype nesting or count limit exceeded')
        index = len(self.protos)
        row = {'index': index}
        self.protos.append(row)
        source = self.string()
        row['source_base64'] = None if source is None else base64.b64encode(source).decode('ascii')
        row['line_defined'], row['last_line_defined'] = self.integer(), self.integer()
        if row['line_defined'] > 0x7fffffff or row['last_line_defined'] > 0x7fffffff:
            raise InvalidChunk('invalid line numbers')
        row['upvalue_count'], row['parameters'], row['vararg_flags'], row['max_stack'] = self.read(4)
        count = self.count('instructions', 4)
        words = [self.integer() for _ in range(count)]
        constants = []
        for _ in range(self.count('constants')):
            tag = self.integer(1)
            if tag == 0:
                item = {'kind': 'nil'}
            elif tag == 1:
                b = self.integer(1)
                if b not in (0, 1):
                    raise InvalidChunk('invalid boolean constant')
                item = {'kind': 'boolean', 'value': bool(b)}
            elif tag == 3:
                raw = self.read(8)
                num = struct.unpack(self.endian_format + 'd', raw)[0]
                item = {'kind': 'number', 'bytes_hex': raw.hex(), 'value': repr(num) if math.isfinite(num) else str(num)}
            elif tag == 4:
                raw = self.string()
                if raw is None:
                    raise InvalidChunk('null string constant')
                item = {'kind': 'string', **_bytes_record(raw)}
            else:
                raise InvalidChunk('unsupported Lua constant tag')
            constants.append(item)
        row['constants'] = constants
        row['children'] = [self.prototype(depth+1) for _ in range(self.count('children'))]
        lines = self.count('line_info', 4)
        self.read(lines*4)
        local_count = self.count('locals')
        for _ in range(local_count):
            self.string()
            start, end = self.integer(), self.integer()
            if start > 0x7fffffff or end > 0x7fffffff:
                raise InvalidChunk('invalid local scope')
        names_count = self.count('upvalue_names')
        for _ in range(names_count):
            self.string()
        row['debug_counts'] = {'lines': lines, 'locals': local_count, 'upvalue_names': names_count}
        row['instructions'] = self.decode(words, row['children'])
        return index

    def decode(self, words, children):
        result, data_next, capture_remaining = [], False, 0
        for index, word in enumerate(words):
            row = {'position': index+1, 'word_hex': f'{word:08x}'}
            if data_next:
                row.update(role='setlist-extra-word', raw_value=word)
                data_next = False
            else:
                opcode = word & 63
                a, c, b = (word >> 6) & 255, (word >> 14) & 511, (word >> 23) & 511
                name = OPNAMES[opcode] if opcode < len(OPNAMES) else None
                bx = (word >> 14) & 0x3ffff
                row.update(role='closure-capture-word' if capture_remaining else 'instruction', opcode=opcode, name=name,
                           a=a, b=b, c=c, bx=bx, sbx=bx-131071)
                if capture_remaining:
                    capture_remaining -= 1
                elif name == 'SETLIST' and c == 0:
                    data_next = True
                elif name == 'CLOSURE':
                    if bx < len(children):
                        capture_remaining = self.protos[children[bx]]['upvalue_count']
                    else:
                        row['warning'] = 'closure child index out of range'
            result.append(row)
        if (data_next or capture_remaining) and result:
            result[-1]['warning'] = 'truncated instruction-associated words'
        return result


def inspect(data):
    r = Reader(data)
    root = r.prototype()
    if r.pos != len(data):
        raise InvalidChunk('trailing bytes after Lua chunk')
    return {'classification': 'unverified-lua51-binary-structure', 'format': 'Lua 5.1 standard binary chunk',
            'endianness': r.endian, 'size_t_bytes': r.size_t, 'input_sha256': hashlib.sha256(data).hexdigest(),
            'bytes': len(data), 'root': root, 'prototype_count': len(r.protos),
            'instruction_count': r.total_code, 'prototypes': r.protos,
            'warning': 'Static structural inspection only, not original Lua source, verified bytecode, or proven behavior. No chunk is executed. Custom Lua versions and Luau are unsupported.'}


def _limits():
    # Resource controls are defense in depth, not a process sandbox.
    try:
        import resource
        for kind, limit in ((resource.RLIMIT_CPU, 5), (resource.RLIMIT_AS, 512*1024*1024),
                            (resource.RLIMIT_FSIZE, 65536), (resource.RLIMIT_CORE, 0)):
            resource.setrlimit(kind, (limit, limit))
    except (ImportError, OSError, ValueError):
        pass


def check_source(data, luac):
    if not isinstance(data, bytes) or len(data) > MAX_INPUT:
        raise InvalidChunk('source exceeds size limit')
    # Never send a binary chunk, including a chunk behind a shebang, to luac.
    if b'\x1bLua' in data or data.startswith(b'\x1b'):
        raise InvalidChunk('binary chunks are not accepted by source syntax check')
    exe = shutil.which(luac)
    if not exe:
        raise InvalidChunk('trusted luac executable not found')
    try:
        with tempfile.TemporaryFile() as errors:
            completed = subprocess.run([exe, '-p', '-'], input=data, stdout=subprocess.DEVNULL,
                stderr=errors, timeout=8, check=False, env={'PATH': os.defpath, 'LANG': 'C'},
                preexec_fn=_limits if os.name == 'posix' else None)
            errors.seek(0)
            diagnostics = errors.read(8193)
    except subprocess.TimeoutExpired as e:
        raise InvalidChunk('luac syntax check timed out') from e
    if len(diagnostics) > 8192:
        diagnostics = diagnostics[:8192] + b'\n[diagnostic truncated]'
    if completed.returncode < 0:
        raise InvalidChunk('luac syntax check terminated by signal or resource limit')
    return {'classification': 'unverified-luac-syntax-check', 'syntax_valid': completed.returncode == 0,
            'exit_code': completed.returncode, 'diagnostic': diagnostics.decode('utf-8', 'replace'),
            'input_sha256': hashlib.sha256(data).hexdigest(),
            'warning': 'Syntax check only, not execution, decompilation, verification, or a sandbox. The luac executable must be trusted.'}


def main(argv=None):
    parser = argparse.ArgumentParser(description='Static Lua 5.1 chunk inspection or trusted luac source syntax check; never executes input Lua.')
    parser.add_argument('input')
    parser.add_argument('-o', '--output', help='write report or pseudocode atomically')
    parser.add_argument('--pseudo', action='store_true', help='render unverified non-executable Lua-like pseudocode instead of JSON')
    parser.add_argument('--clean', action='store_true', help='with --pseudo, remove comments and unreferenced labels; warnings go to stderr')
    parser.add_argument('--check-source', action='store_true', help='check Lua source syntax with a trusted luac -p, never execute it')
    parser.add_argument('--luac', default='luac', help='trusted luac executable for --check-source (default: luac)')
    args = parser.parse_args(argv)
    try:
        if args.clean and not args.pseudo:
            raise InvalidChunk('--clean requires --pseudo')
        if args.pseudo and args.check_source:
            raise InvalidChunk('--pseudo and --check-source are mutually exclusive')
        source = Path(args.input)
        if args.output and source.resolve() == Path(args.output).resolve():
            raise InvalidChunk('input and output must differ')
        with source.open('rb') as f:
            data = f.read(MAX_INPUT+1)
        result = check_source(data, args.luac) if args.check_source else inspect(data)
        if args.pseudo:
            from luac_pseudo import render
            payload = render(result, clean=args.clean).encode('utf-8')
            if args.clean:
                print('Warning: unverified, non-executable pseudocode; not original source. Bytecode and control flow are not verified.', file=sys.stderr)
        else:
            payload = (json.dumps(result, indent=2, ensure_ascii=True) + '\n').encode('utf-8')
        if args.check_source and not result['syntax_valid']:
            sys.stdout.buffer.write(payload)
            return 1
        if args.output:
            outer.atomic_write(args.output, payload)
        else:
            sys.stdout.buffer.write(payload)
        return 0
    except (OSError, outer.InvalidEnvelope) as e:
        print(f'Lua inspection failed: {e}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
