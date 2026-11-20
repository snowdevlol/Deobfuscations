"""Bounded transport primitives for ExFuscator-style data; no Lua execution.

The caller must independently obtain and verify the alphabet, framing, keys,
and their relation to an input. These primitives do not recognize ExVM or
recover source. Adapted from inspection of the public format, independently
implemented; no external repository source is included here.
"""


class InvalidData(ValueError):
    pass


def decode_base93(data: bytes, alphabet: bytes, *, max_size=2 * 1024 * 1024) -> bytes:
    """Decode little-endian five-digit/four-byte groups with partial tails."""
    if (not isinstance(data, bytes) or not isinstance(alphabet, bytes)
            or len(alphabet) != 93 or len(set(alphabet)) != 93):
        raise InvalidData('invalid data or alphabet')
    if not isinstance(max_size, int) or isinstance(max_size, bool) or not 0 <= max_size <= 16 * 1024 * 1024:
        raise InvalidData('invalid size limit')
    if len(data) % 5 == 1 or len(data) > (max_size * 5 // 4 + 5):
        raise InvalidData('invalid base93 length')
    digits = {b: i for i, b in enumerate(alphabet)}
    output = bytearray()
    for pos in range(0, len(data), 5):
        chunk = data[pos:pos + 5]
        value = 0
        for power, byte in enumerate(chunk):
            digit = digits.get(byte)
            if digit is None:
                raise InvalidData('unknown base93 digit')
            value += digit * 93 ** power
        count = 4 if len(chunk) == 5 else len(chunk) - 1
        if value >= 256 ** count:
            raise InvalidData('base93 value overflow')
        if len(output) + count > max_size:
            raise InvalidData('decoded size limit')
        output.extend(value.to_bytes(count, 'little'))
    return bytes(output)


def unpack(data: bytes, *, max_size=2 * 1024 * 1024) -> bytes:
    """Unpack a length-delimited raw or LZ-style literal/backreference stream."""
    if (not isinstance(data, bytes) or not isinstance(max_size, int) or isinstance(max_size, bool)
            or not 0 <= max_size <= 16 * 1024 * 1024 or len(data) < 5
            or len(data) > 16 * 1024 * 1024):
        raise InvalidData('invalid packed input')
    mode, expected = data[0], int.from_bytes(data[1:5], 'big')
    if expected > max_size:
        raise InvalidData('unpacked size limit')
    if mode == 0:
        if len(data) != expected + 5:
            raise InvalidData('raw length mismatch')
        return data[5:]
    if mode != 1 or len(data) < 9:
        raise InvalidData('unsupported packing mode')
    body_size = int.from_bytes(data[5:9], 'big')
    if body_size != len(data) - 9 or expected > len(data) * 256 + 4096:
        raise InvalidData('compressed length mismatch')
    pos, out = 9, bytearray()
    def extended(base):
        nonlocal pos
        if base != 15:
            return base
        while True:
            if pos >= len(data):
                raise InvalidData('truncated length')
            byte = data[pos]
            pos += 1
            base += byte
            if base > expected:
                raise InvalidData('length exceeds output')
            if byte != 255:
                return base
    while pos < len(data):
        token = data[pos]
        pos += 1
        literal_size = extended(token >> 4)
        if literal_size > len(data) - pos or len(out) + literal_size > expected:
            raise InvalidData('truncated or oversized literals')
        out.extend(data[pos:pos + literal_size])
        pos += literal_size
        match = token & 15
        if match:
            if pos + 2 > len(data):
                raise InvalidData('truncated backreference')
            distance = data[pos] + data[pos + 1] * 256
            pos += 2
            count = extended(match) + 3
            if distance == 0 or distance > len(out) or len(out) + count > expected:
                raise InvalidData('invalid backreference')
            for _ in range(count):
                out.append(out[-distance])
    if len(out) != expected:
        raise InvalidData('unpacked length mismatch')
    return bytes(out)
