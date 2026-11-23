"""Static wire inspection for one hash-pinned, sanitized V1.7 wrapper.

No Lua is run. Opcode numbers are reported as numbers, not mapped to behavior.
The pinned wrapper is an edited public sample; this is not a general Hercules
v1.7 decoder or a proof that its runtime matches the wire model.
"""
from __future__ import annotations
import base64
import hashlib
import math

from .deserializer import deserialize

MAX_INPUT = 512 * 1024
MAX_PAYLOAD = 256 * 1024
MAX_REPORT = 4 * 1024 * 1024
WRAPPER_HASH = '854c2335d29dea28fff9be66e4941c49deb97c25a1dd4a468459d5561ac5808b'


def literal_bytes(raw: bytes) -> bytes:
    """Interpret only decimal byte escapes and raw bytes, never Lua code."""
    out = bytearray()
    index = 0
    while index < len(raw):
        value = raw[index]
        if value == 92:
            end = index + 1
            while end < len(raw) and end <= index + 3 and 48 <= raw[end] <= 57:
                end += 1
            if end == index + 1: raise ValueError('unsupported Lua string escape')
            value = int(raw[index + 1:end])
            if value > 255: raise ValueError('decimal escape outside byte range')
            index = end
        else:
            index += 1
        out.append(value)
    return bytes(out)


def decode_wire(encoded: bytes, charset: bytes) -> bytes:
    if not 2 <= len(charset) <= 255 or len(set(charset)) != len(charset) or 10 in charset:
        raise ValueError('invalid alphabet')
    if not encoded or len(encoded) > MAX_PAYLOAD:
        raise ValueError('invalid encoded payload size')
    lookup = {c:i for i,c in enumerate(charset)}
    result = bytearray()
    for group in encoded.split(b'\n'):
        if not group: continue  # matches the observed gmatch([^newline]+)
        if len(group) > 8: raise ValueError('encoded byte too long')
        value = 0
        for c in group:
            if c not in lookup: raise ValueError('character outside alphabet')
            value = value * len(charset) + lookup[c]
            if value > 255: raise ValueError('encoded byte outside range')
        result.append(value)
    if not result or len(result) > MAX_PAYLOAD:
        raise ValueError('invalid decoded size')
    return bytes(result)


def wrapper_spans(source: bytes):
    """Locate the final two short literals with a bounded linear scan."""
    anchor = b"vmCreate(decoder('"
    at = source.rfind(anchor)
    if at < 0: raise ValueError('unsupported wrapper')
    start = at + len(anchor)
    def end_literal(pos):
        start_pos = pos
        while pos < len(source):
            c = source[pos]
            if c == 39: return start_pos, pos
            if c in (10, 13): raise ValueError('newline in literal')
            if c == 92:
                pos += 1
                first = pos
                while pos < len(source) and pos - first < 3 and 48 <= source[pos] <= 57:
                    pos += 1
                if pos == first: raise ValueError('unsupported string escape')
            else:
                pos += 1
        raise ValueError('unterminated literal')
    a,b = end_literal(start)
    pos = b + 1
    if source[pos:pos+1] != b',': raise ValueError('missing separator')
    pos += 1
    while pos < len(source) and source[pos] in b' \t\r\n': pos += 1
    if source[pos:pos+1] != b"'": raise ValueError('missing alphabet')
    c,d = end_literal(pos + 1)
    suffix = b"'), getfenv and getfenv(0) or _ENV)()"
    if not source[d:].startswith(suffix) or source[d+len(suffix):].strip(b' \t\r\n'):
        raise ValueError('unexpected wrapper tail')
    return a,b,c,d


def extract_wire(source: bytes) -> bytes:
    if not isinstance(source, bytes) or not source or len(source) > MAX_INPUT:
        raise ValueError('invalid input size')
    a,b,c,d = wrapper_spans(source)
    canonical = source[:a] + b'<PAYLOAD>' + source[b:c] + b'<ALPHABET>' + source[d:]
    if hashlib.sha256(canonical).hexdigest() != WRAPPER_HASH:
        raise ValueError('unsupported or changed wrapper')
    return decode_wire(literal_bytes(source[a:b]), literal_bytes(source[c:d]))


def inspect(source: bytes) -> dict:
    raw = extract_wire(source)
    # Strict parsing rejects inferred missing constants, unresolved references,
    # and trailing data. This wire grammar is an interpretation, not proof of
    # runtime behavior for the edited wrapper or a changed/random VM.
    root = deserialize(raw, strict=True)
    entries = []
    todo = [('0', root)]
    while todo:
        name, proto = todo.pop()
        constants = []
        for value in proto.Constants:
            if isinstance(value, bool): constants.append({'type':'boolean', 'value':value})
            elif isinstance(value, (int, float)):
                constants.append({'type':'number', 'value':value if math.isfinite(value) else str(value)})
            elif isinstance(value, str):
                constants.append({'type':'bytes', 'base64':base64.b64encode(value.encode('latin1')).decode('ascii')})
            else: raise ValueError('unknown wire constant')
        instructions = [{'pc':i, 'opcode_number':op.S, 'wire_type':op.wire_type,
                         'A':op.A, 'B':op.B, 'C':op.C, 'Bx':op.Bx, 'sBx':op.sBx,
                         'mode_b':op.mode_b, 'mode_c':op.mode_c}
                        for i, op in enumerate(proto.Instructions)]
        entries.append({'path':name, 'parameters':proto.Parameters, 'upvalues':proto.Upvals,
                        'max_stack':proto.MaxStack, 'constants':constants,
                        'instructions':instructions, 'children':len(proto.Protos)})
        todo.extend((f'{name}.{i}', p) for i,p in reversed(list(enumerate(proto.Protos))))
    return {'format':'hercules-v17-sanitized-wire-candidate', 'wrapper_fingerprint':WRAPPER_HASH,
            'wire_sha256':hashlib.sha256(raw).hexdigest(), 'wire_bytes':len(raw), 'prototypes':entries,
            'notice':'Inspection only. Opcode names, runtime behavior and original source are not established; do not execute unknown input.'}
