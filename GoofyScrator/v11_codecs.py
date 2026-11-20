"""Parameterized, bounded byte codecs shared by supported V11 profiles.

A codec configuration is NOT detection: callers must independently verify that
its operations and constants match the input wrapper. Unknown operations are
never executed or guessed. Checksums provide error detection, not proof of
source semantics, runtime values, reachability, or authenticity.
"""
from dataclasses import dataclass


class Unsupported(ValueError):
    """Unrecognized, truncated, inconsistent, or out-of-budget input."""


class Reader:
    def __init__(self, data):
        self.data = data
        self.pos = 0

    def take(self, n):
        if n < 0 or n > len(self.data) - self.pos:
            raise Unsupported('truncated data')
        start = self.pos
        self.pos += n
        return self.data[start:self.pos]

    def integer(self):
        value = 0
        for i in range(9):
            b = self.take(1)[0]
            value |= (b & 127) << (7 * i)
            if b < 128:
                return value
        raise Unsupported('oversized integer')

    def block(self):
        return self.take(self.integer())

    def done(self):
        if self.pos != len(self.data):
            raise Unsupported('unexpected trailing data')


@dataclass(frozen=True)
class EnvelopeSpec:
    base: int
    step: int
    mask_base: int
    mask_step: int
    feedback: int
    tag: int


def split_envelope(data, spec, *, max_input, max_section):
    if not isinstance(data, bytes) or len(data) > max_input:
        raise Unsupported('invalid payload size')
    r = Reader(data)
    def pair():
        a, b = r.take(2)
        if not 65 <= a <= 80 or not 80 <= b <= 95:
            raise Unsupported('invalid header')
        return (a - 65) * 16 + b - 80
    tag = pair()
    lengths = []
    for i in (1, 2):
        state, n = (spec.base + i * spec.step) % 256, 0
        for h in range(1, 5):
            byte = pair() ^ ((spec.mask_base + state + h * spec.mask_step + i * spec.step) % 256)
            n += byte * 256 ** (h - 1)
            state = (state + byte + spec.feedback + h * i) % 256
        if n > max_section:
            raise Unsupported('section size limit')
        lengths.append(n)
    if tag != (spec.tag ^ ((sum(lengths) + spec.base) % 256)):
        raise Unsupported('payload header check failed')
    sections = tuple(r.take(n) for n in lengths)
    r.done()
    return sections


def decode_base91(data, alphabet, *, max_size, strict=True):
    if not isinstance(data, bytes) or len(data) > max_size:
        raise Unsupported('encoded data limit')
    if not isinstance(alphabet, bytes) or len(alphabet) != 91 or len(set(alphabet)) != 91:
        raise Unsupported('invalid base91 alphabet')
    table = {b: i for i, b in enumerate(alphabet)}
    out = bytearray()
    value, buffer, bits = -1, 0, 0
    for byte in data:
        digit = table.get(byte)
        if digit is None:
            if strict:
                raise Unsupported('unexpected base91 character')
            continue
        if value < 0:
            value = digit
        else:
            value += digit * 91
            buffer += value << bits
            bits += 13 if value % 8192 > 88 else 14
            while bits >= 8:
                out.append(buffer % 256)
                buffer //= 256
                bits -= 8
            value = -1
    if value >= 0:
        out.append((buffer + (value << bits)) % 256)
    if len(out) > max_size:
        raise Unsupported('decoded data limit')
    return bytes(out)


def decompress_lz(data, prefix, *, max_size):
    if len(data) > max_size:
        raise Unsupported('compressed data limit')
    if not prefix or not data.startswith(prefix):
        return data
    r = Reader(data[len(prefix):])
    encoded, expected = r.block(), r.integer()
    r.done()
    if expected > max_size:
        raise Unsupported('decompression limit')
    src = Reader(encoded)
    out = bytearray()
    while src.pos < len(src.data):
        marker = src.take(1)[0]
        if marker < 128:
            count = marker + 1
            if len(out) + count > expected:
                raise Unsupported('decompressed length exceeded')
            out.extend(src.take(count))
        else:
            count, distance = marker - 128 + 3, src.integer() + 1
            if distance > len(out) or len(out) + count > expected:
                raise Unsupported('invalid backreference')
            for _ in range(count):
                out.append(out[-distance])
    if len(out) != expected:
        raise Unsupported('decompressed length mismatch')
    return bytes(out)


@dataclass(frozen=True)
class InstructionSpec:
    sequences: frozenset
    orders: tuple
    header_weights: tuple
    trailer_bias: int
    header_width: int
    header_position: int
    header_salt: int
    opcode_xor: int
    opcode_position_bias: int
    opcode_multiplier: int
    opcode_offset: int
    flag_position_bias: int
    flag_multiplier: int
    flag_offset: int
    default_operand_tag: int
    field_seed: int
    field_kind: int
    field_type: int
    field_value: int
    operand_xor: int
    operand_offset: int
    rolling_seed: int
    opcode_checksum: int
    rolling_position: int
    rolling_flag: int
    tag_factor: int
    tag_kind: int
    tag_xor: int
    rolling_factor: int
    rolling_kind: int
    checksum_string_factor: int


def field_hash(spec, kind, value):
    if value is None:
        value = (spec.default_operand_tag, 0) if kind in (2, 3) else b''
    h = (spec.field_seed + kind * spec.field_kind) % 65536
    if isinstance(value, tuple):
        return (h + value[0] * spec.field_type + value[1] * spec.field_value) % 65536
    if isinstance(value, int):
        return (h + value * spec.field_value) % 65536
    for i, byte in enumerate(value, 1):
        h = (h * spec.field_type + byte + i * spec.field_kind) % 65536
    return h


def decode_instruction(data, position, spec, instruction_type, *, max_records, depth=0):
    if len(data) < 3 or depth > 12:
        raise Unsupported('invalid instruction nesting')
    width = len(data) - 3
    trailer = (width + (position or 0) + spec.trailer_bias) % 2 == 1
    header = data[width:] if trailer else data[:3]
    encoded = sum(v * w for v, w in zip(header, spec.header_weights)) ^ ((width * spec.header_width + (position or 0) * spec.header_position + spec.header_salt) % 16777216)
    op = (encoded ^ spec.opcode_xor) - (((position + spec.opcode_position_bias) * spec.opcode_multiplier + spec.opcode_offset) % 65535 if position is not None else 0)
    r = Reader(data[:width] if trailer else data[3:])
    if op in spec.sequences:
        count = r.integer()
        if not 1 <= count <= min(len(r.data), max_records):
            raise Unsupported('invalid instruction sequence')
        children = tuple(decode_instruction(r.block(), None, spec, instruction_type, max_records=max_records, depth=depth + 1) for _ in range(count))
        r.done()
        return instruction_type(op, children=children)
    bits = int.from_bytes(r.take(3), 'little') ^ (((position + spec.flag_position_bias) * spec.flag_multiplier + spec.flag_offset) % 256 if position is not None else spec.flag_offset)
    check, low = bits // 256, bits % 256
    flags, order = low % 16, (low // 16) % 6
    rolling = (spec.rolling_seed + op * spec.opcode_checksum + (position or 0) * spec.rolling_position + flags * spec.rolling_flag) % 65536
    fields = {}
    def signed():
        n = r.integer()
        return n // 2 if n % 2 == 0 else -(n + 1) // 2
    for kind in spec.orders[order]:
        if not flags & {1: 1, 2: 2, 3: 4, 4: 8}[kind]:
            continue
        tag = int.from_bytes(r.take(2), 'little')
        if kind == 4:
            value = r.block()
        elif kind == 1:
            value = signed() - 5
        else:
            value = (r.integer() ^ spec.operand_xor, signed() - spec.operand_offset)
        digest = field_hash(spec, kind, value)
        if tag != (((rolling + digest * spec.tag_factor + kind * spec.tag_kind) % 65536) ^ spec.tag_xor):
            raise Unsupported('instruction field check failed')
        rolling = (rolling * spec.rolling_factor + tag + digest + kind * spec.rolling_kind) % 65536
        fields[kind] = value
    expected = (spec.field_seed + op * spec.opcode_checksum + fields.get(1, 0) * spec.field_value
                + field_hash(spec, 2, fields.get(2)) * spec.field_type
                + field_hash(spec, 3, fields.get(3)) * spec.field_type
                + field_hash(spec, 4, fields.get(4)) * spec.checksum_string_factor) % 65536
    if check != expected:
        raise Unsupported('instruction check failed')
    r.done()
    return instruction_type(op, tuple(sorted(fields.items())))


@dataclass(frozen=True)
class MaskSpec:
    y_factor: int
    y_offset: int
    index_factor: int
    index_offset: int
    step_offset: int
    variant_offset: int
    variant_factor: int
    base_offset: int


def unmask_record(data, key, position, spec):
    if not key:
        raise Unsupported('empty instruction key')
    y = (position * spec.y_factor + spec.y_offset) % 256
    offset = position - 2 + (position * spec.index_factor + spec.index_offset) % len(key)
    step = (position + spec.step_offset) % 4 * 2 + 17
    variant = (position + spec.variant_offset) * spec.variant_factor % 3
    base = position * 29 + spec.base_offset + y
    out = bytearray()
    for i, value in enumerate(data, 1):
        branch = (variant + i) % 3
        if branch == 0:
            mask = base + i * step + i % 3 * y
        elif branch == 1:
            mask = base + i * (step + 2) + i % 5 * y + (i * i + position) % 251
        else:
            mask = base + i * (step + 4) + ((i * y % 256) ^ ((position + i) % 256))
        out.append(value ^ (mask % 256) ^ key[(offset + i) % len(key)])
    return bytes(out)
