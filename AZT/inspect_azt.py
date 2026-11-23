#!/usr/bin/env python3
"""Static inspection of one pinned AZT generator profile; never executes Luau."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import stat
import struct
import sys
import tempfile

MAX_INPUT = 1024 * 1024
MAX_DECODED = 768 * 1024
MAX_OUTPUT = 4 * 1024 * 1024
MAX_NODES = 20000
MAX_DEPTH = 80
PROFILE = '024e441b0505cc1ae8d41dbc9c5098aea8001b8a044f04bc3c453535aaebec60'
DICTIONARY = {'}': 'P`p<4', '~': 'G7r<t', '%': 'gD\\dU', '!': 't90h_',
              '#': 'f-VO4', '{': '(B9,u', '|': 'VZRg?', ' ': ']LTn5',
              '"': 'V2dp4', '$': 'N)\\W^'}


class InspectError(ValueError):
    pass


def extract_wrapper(data: bytes):
    if len(data) > MAX_INPUT:
        raise InspectError('input exceeds size limit')
    start_marker, end_marker = b'N3=[==[', b']==]'
    if data.count(start_marker) != 1:
        raise InspectError('unsupported wrapper: payload marker')
    start = data.index(start_marker) + len(start_marker)
    end = data.find(end_marker, start)
    if end < 0:
        raise InspectError('unterminated payload')
    words = list(re.finditer(rb'(?<![A-Za-z0-9_])t=\{([0-9,]{1,180})\}', data))
    if len(words) != 1 or words[0].start(1) <= end:
        raise InspectError('unsupported wrapper: checksum marker')
    match = words[0]
    values = match.group(1).split(b',')
    if len(values) != 16 or any(not x or len(x) > 10 for x in values):
        raise InspectError('invalid checksum words')
    words32 = [int(x) for x in values]
    if any(x > 0xffffffff for x in words32):
        raise InspectError('invalid checksum words')
    masked = data[:start] + b'<PAYLOAD>' + data[end:match.start(1)] + b'<WORDS>' + data[match.end(1):]
    if hashlib.sha256(masked).hexdigest() != PROFILE:
        raise InspectError('unsupported or modified wrapper profile')
    try:
        payload = data[start:end].decode('ascii')
    except UnicodeError as exc:
        raise InspectError('non-ASCII payload') from exc
    return payload, words32


def decode_lph(payload):
    if not payload.startswith('LPH&'):
        raise InspectError('missing LPH marker')
    pieces = []
    count = 0
    for c in payload[4:]:
        piece = DICTIONARY.get(c, c)
        count += len(piece)
        if count > (MAX_DECODED + 3) // 4 * 5:
            raise InspectError('decoded payload exceeds size limit')
        pieces.append(piece)
    data = ''.join(pieces)
    if len(data) % 5:
        raise InspectError('invalid base85 length')
    out = bytearray()
    for offset in range(0, len(data), 5):
        number = 0
        for c in data[offset:offset + 5]:
            digit = ord(c) - 38
            if not 0 <= digit < 85:
                raise InspectError('invalid base85 character')
            number = number * 85 + digit
        if number > 0xffffffff:
            raise InspectError('base85 block overflow')
        out.extend(struct.pack('<I', number))
    return bytes(out)


def rc4(data, key):
    state = list(range(256))
    j = 0
    for i in range(256):
        j = (j + state[i] + key[i % len(key)]) & 255
        state[i], state[j] = state[j], state[i]
    out = bytearray(len(data))
    i = j = 0
    for n, byte in enumerate(data):
        i = (i + 1) & 255
        j = (j + state[i]) & 255
        state[i], state[j] = state[j], state[i]
        out[n] = byte ^ state[(state[i] + state[j]) & 255]
    return bytes(out)


def rotl(n, s):
    return ((n << s) | (n >> (32 - s))) & 0xffffffff


def rotr(n, s):
    return ((n >> s) | (n << (32 - s))) & 0xffffffff


class Reader:
    def __init__(self, data):
        self.data, self.pos = data, 0

    def take(self, size):
        if size < 0 or size > len(self.data) - self.pos:
            raise InspectError('truncated data')
        result = self.data[self.pos:self.pos + size]
        self.pos += size
        return result

    def u8(self):
        return self.take(1)[0]

    def u32(self):
        return struct.unpack('<I', self.take(4))[0]

    def done(self):
        if self.pos != len(self.data):
            raise InspectError('unexpected trailing data')


def read_pool(data, words):
    r = Reader(data)
    count = r.u32()
    if count > MAX_NODES or count > (len(data) - 4) // 7:
        raise InspectError('invalid constant count')
    result = []
    for index in range(1, count + 1):
        kind, shift, wi, size = r.u8(), r.u8(), r.u8(), r.u32()
        expected_shift = (index * 7 + 3) % 13 + 1
        if kind not in (1, 2) or shift != expected_shift or wi != (index - 1) % 16 + 1:
            raise InspectError('invalid constant metadata')
        if kind == 2 and size != 8:
            raise InspectError('invalid numeric constant')
        encrypted = r.take(size)
        key = rotl(words[wi - 1], shift) ^ rotr((index * 93901) & 0xffffffff, shift % 7 + 1)
        state = key % 268435456
        plain = bytearray(size)
        for i, byte in enumerate(encrypted):
            state = (829307 * state + 160273017) % 268435456
            rot_byte = (rotl(key, i % 7 + 1) >> ((i & 3) * 8)) & 255
            plain[i] = byte ^ ((state >> 12) & 255) ^ rot_byte ^ ((i * 41) & 255)
        entry = {'index': index, 'type': 'string' if kind == 1 else 'number', 'raw_hex': plain.hex()}
        if kind == 1:
            entry['byte_text_latin1'] = plain.decode('latin-1')
        else:
            value = struct.unpack('<d', plain)[0]
            entry['value'] = value if math.isfinite(value) else ('NaN' if math.isnan(value) else ('Infinity' if value > 0 else '-Infinity'))
        result.append(entry)
    r.done()
    if not result or result[0]['raw_hex'] != b'RC4KeyLazydecode'.hex():
        raise InspectError('constant pool sentinel mismatch')
    return result


class AstReader(Reader):
    def __init__(self, data, pool):
        super().__init__(data)
        self.pool, self.nodes = pool, 0

    def node(self, depth):
        self.nodes += 1
        if self.nodes > MAX_NODES or depth > MAX_DEPTH:
            raise InspectError('AST complexity limit exceeded')

    def ref(self, string=False):
        index = self.u32()
        if not 1 <= index <= len(self.pool) or (string and self.pool[index - 1]['type'] != 'string'):
            raise InspectError('invalid constant reference')
        return index

    def flag(self):
        value = self.u8()
        if value not in (0, 1):
            raise InspectError('invalid flag')
        return bool(value)

    def many(self, count, func):
        if count > MAX_NODES or count > len(self.data) - self.pos:
            raise InspectError('invalid AST count')
        return [func() for _ in range(count)]

    def refs(self):
        return self.many(self.u8(), lambda: self.ref(True))

    def exprs(self, depth):
        return self.many(self.u8(), lambda: self.expr(depth + 1))

    def block(self, depth):
        self.node(depth)
        return self.many(self.u32(), lambda: self.stmt(depth + 1))

    def target(self, depth):
        self.node(depth)
        tag = self.u8()
        if tag == 1: return {'kind': 'identifier', 'name': self.ref(True)}
        if tag == 2: return {'kind': 'member', 'base': self.expr(depth + 1), 'name': self.ref(True)}
        if tag == 3: return {'kind': 'index', 'base': self.expr(depth + 1), 'index': self.expr(depth + 1)}
        raise InspectError('unknown assignment target')

    def stmt(self, d):
        self.node(d)
        tag = self.u8()
        if tag == 1: return {'kind': 'local', 'names': self.refs(), 'values': self.exprs(d)}
        if tag == 2: return {'kind': 'assign', 'targets': self.many(self.u8(), lambda: self.target(d + 1)), 'values': self.exprs(d)}
        if tag == 3:
            op = self.u8()
            if not 1 <= op <= 8: raise InspectError('unknown compound operator')
            return {'kind': 'compound_assign', 'operator_code': op, 'target': self.target(d + 1), 'value': self.expr(d + 1)}
        if tag == 4:
            mode = self.u8()
            if mode not in (0, 1, 2): raise InspectError('invalid function mode')
            name = self.ref(True) if mode == 1 else self.target(d + 1)
            return {'kind': 'function_declaration', 'mode': mode, 'name': name, 'parameters': self.refs(), 'vararg': self.flag(), 'body': self.block(d + 1)}
        if tag == 5:
            clauses = self.many(self.u8(), lambda: {'condition': self.expr(d + 1), 'body': self.block(d + 1)})
            return {'kind': 'if', 'clauses': clauses, 'else': self.block(d + 1) if self.flag() else None}
        if tag == 6: return {'kind': 'while', 'condition': self.expr(d + 1), 'body': self.block(d + 1)}
        if tag == 7: return {'kind': 'repeat', 'body': self.block(d + 1), 'condition': self.expr(d + 1)}
        if tag == 8:
            name, start, end = self.ref(True), self.expr(d + 1), self.expr(d + 1)
            step = self.expr(d + 1) if self.flag() else None
            return {'kind': 'numeric_for', 'name': name, 'start': start, 'end': end, 'step': step, 'body': self.block(d + 1)}
        if tag == 9: return {'kind': 'generic_for', 'names': self.refs(), 'iterators': self.exprs(d), 'body': self.block(d + 1)}
        if tag == 10: return {'kind': 'return', 'values': self.exprs(d)}
        if tag == 11: return {'kind': 'break'}
        if tag == 12: return {'kind': 'continue'}
        if tag == 13: return {'kind': 'do', 'body': self.block(d + 1)}
        if tag == 14: return {'kind': 'call_statement', 'expression': self.expr(d + 1)}
        if tag == 15: return {'kind': 'runtime_guard', 'constant': self.ref(True)}
        raise InspectError('unknown statement tag')

    def expr(self, d):
        self.node(d)
        tag = self.u8()
        if tag == 20: return {'kind': 'nil'}
        if tag == 21: return {'kind': 'boolean', 'value': self.flag()}
        if tag == 22: return {'kind': 'vararg'}
        if tag == 23: return {'kind': 'constant', 'index': self.ref()}
        if tag == 24: return {'kind': 'identifier', 'name': self.ref(True)}
        if tag == 25:
            op = self.u8()
            if not 1 <= op <= 3: raise InspectError('unknown unary operator')
            return {'kind': 'unary', 'operator_code': op, 'argument': self.expr(d + 1)}
        if tag == 26:
            op = self.u8()
            if not 1 <= op <= 16: raise InspectError('unknown binary operator')
            return {'kind': 'binary', 'operator_code': op, 'left': self.expr(d + 1), 'right': self.expr(d + 1)}
        if tag == 27:
            branches = self.many(self.u8(), lambda: {'condition': self.expr(d + 1), 'value': self.expr(d + 1)})
            return {'kind': 'if_expression', 'branches': branches, 'else': self.expr(d + 1)}
        if tag == 28: return {'kind': 'function', 'parameters': self.refs(), 'vararg': self.flag(), 'body': self.block(d + 1)}
        if tag == 29:
            def field():
                kind = self.u8()
                if kind == 1: return {'kind': 'list', 'value': self.expr(d + 1)}
                if kind == 2: return {'kind': 'name', 'name': self.ref(True), 'value': self.expr(d + 1)}
                if kind == 3: return {'kind': 'index', 'key': self.expr(d + 1), 'value': self.expr(d + 1)}
                raise InspectError('unknown table field')
            return {'kind': 'table', 'fields': self.many(self.u32(), field)}
        if tag == 30: return {'kind': 'member', 'base': self.expr(d + 1), 'name': self.ref(True)}
        if tag == 31: return {'kind': 'index', 'base': self.expr(d + 1), 'index': self.expr(d + 1)}
        if tag == 32: return {'kind': 'call', 'base': self.expr(d + 1), 'arguments': self.exprs(d)}
        if tag == 33: return {'kind': 'method_call', 'base': self.expr(d + 1), 'method': self.ref(True), 'arguments': self.exprs(d)}
        if tag == 34: return {'kind': 'group', 'expression': self.expr(d + 1)}
        raise InspectError('unknown expression tag')


def inspect(data):
    payload, words = extract_wrapper(data)
    wire = decode_lph(payload)
    r = Reader(wire)
    tag, nonce, pool_size, ast_size, ir_size = (r.u32() for _ in range(5))
    if tag != words[0] ^ words[1]:
        raise InspectError('container checksum tag mismatch')
    size = pool_size + ast_size + ir_size
    if size > MAX_DECODED or size > len(wire) - 20:
        raise InspectError('invalid container lengths')
    encrypted = r.take(size)
    padding = r.take(len(wire) - r.pos)
    if len(padding) > 3 or any(padding):
        raise InspectError('invalid container padding')
    key = bytes((words[m] ^ (nonce >> ((m % 4) * 8))) & 255 for m in range(16))
    plain = rc4(encrypted, key)
    pool = read_pool(plain[:pool_size], words)
    ast_key = bytes((words[m] >> ((m % 4) * 8)) & 255 for m in range(16))
    ast_bytes = rc4(plain[pool_size:pool_size + ast_size], ast_key)
    ast = AstReader(ast_bytes, pool)
    tree = ast.block(0)
    ast.done()
    ir = Reader(plain[pool_size + ast_size:])
    ir_count = ir.u32()
    if ir_count > 256:
        raise InspectError('invalid IR count')
    records = [list(ir.take(4)) for _ in range(ir_count)]
    trailer = ir.take(len(ir.data) - ir.pos)
    watermark = b'-- This File Obfuscator by AZT [ https://discord.gg/ADNSUAFDcx ]'
    expected = bytes(value ^ ((i * 0x5d + 0x33) & 255) for i, value in enumerate(watermark))
    if trailer != expected:
        raise InspectError('IR trailer mismatch')
    return {'format': 'azt-static-inspection-v1', 'status': 'unverified_analysis',
            'warning': 'Inspection only: not original source or verified program; runtime behavior and IR opcode mappings are not established.',
            'wrapper_profile_sha256': PROFILE, 'container_tag': 'matched (not authentication)',
            'container_lengths': {'pool': pool_size, 'ast': ast_size, 'ir': ir_size},
            'ast_sha256': hashlib.sha256(ast_bytes).hexdigest(), 'constants': pool,
            'ast': tree, 'ir_records_raw': records, 'ir_trailer_hex': trailer.hex()}


def read_input(path):
    # Nonblocking open and fstat also cover a FIFO swapped in during open.
    fd = os.open(path, os.O_RDONLY | getattr(os, 'O_NONBLOCK', 0))
    with os.fdopen(fd, 'rb') as stream:
        if not stat.S_ISREG(os.fstat(stream.fileno()).st_mode):
            raise InspectError('input must be a regular file')
        return stream.read(MAX_INPUT + 1)


def write_result(input_path, output_path, text):
    """Write only a completed result; reject output aliases of the input."""
    if output_path is None:
        sys.stdout.write(text)
        return
    input_real, output_real = os.path.realpath(input_path), os.path.realpath(output_path)
    if input_real == output_real:
        raise InspectError('output path must differ from input')
    try:
        if os.path.samefile(input_path, output_path):
            raise InspectError('output path must differ from input')
    except FileNotFoundError:
        pass
    try:
        mode = os.lstat(output_path).st_mode
    except FileNotFoundError:
        pass
    else:
        if not stat.S_ISREG(mode):
            raise InspectError('output must be a regular file or a new path')
    directory = os.path.dirname(os.path.abspath(output_path))
    fd, temporary = tempfile.mkstemp(prefix='.azt-', dir=directory)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8', newline='\n') as stream:
            stream.write(text)
        os.replace(temporary, output_path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', help='file generated by the pinned AZT wrapper')
    parser.add_argument('-o', '--output', help='write atomically to a separate file instead of stdout')
    args = parser.parse_args(argv)
    try:
        data = read_input(args.input)
        result = inspect(data)
        output = json.dumps(result, ensure_ascii=True, indent=2, allow_nan=False) + '\n'
        if len(output.encode()) > MAX_OUTPUT:
            raise InspectError('report exceeds size limit')
        write_result(args.input, args.output, output)
        return 0
    except (OSError, InspectError, RecursionError) as exc:
        print('AZT inspection failed: ' + str(exc), file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
