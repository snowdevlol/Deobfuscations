"""Pure data operations observed in one Goofyscator V13 sample.

Research primitives only: these do not identify source code, execute Lua,
interpret a VM, or reconstruct Lua. A caller must independently establish that
an input uses these exact operations and parameters; a version comment alone is
not a fingerprint. Unknown variants must not be passed to these functions.
"""
from __future__ import annotations

MAX_BYTES = 1024 * 1024
MAX_VALUES = 100_000
MAX_DEPTH = 64
MAX_INTEGER = 2**53 - 1


class Unsupported(ValueError):
    """Malformed or unsupported data, not a claim about the original program."""


def _integer(value, low, high):
    if type(value) is not int or not low <= value <= high:
        raise Unsupported('integer outside supported range')
    return value


def decode_transport(encoded: bytes, alphabet: bytes, start: int, length: int) -> bytes:
    """Decode the observed 81-symbol transport; start is Lua-style one-based."""
    if not isinstance(encoded, bytes) or not 0 < len(encoded) <= MAX_BYTES:
        raise Unsupported('invalid encoded data')
    if not isinstance(alphabet, bytes) or len(alphabet) != 81 or len(set(alphabet)) != 81:
        raise Unsupported('invalid alphabet')
    _integer(start, 1, len(encoded))
    _integer(length, 1, MAX_BYTES)
    if start - 1 + length > len(encoded):
        raise Unsupported('transport range outside input')
    lookup = {char: digit for digit, char in enumerate(alphabet)}
    data = encoded[start - 1:start - 1 + length]
    out = bytearray()
    acc = bits = 0
    try:
        for position in range(0, len(data) - 1, 2):
            value = lookup[data[position + 1]] + 81 * lookup[data[position]]
            acc += value << bits
            bits += 12 if value % 4096 > 2464 else 13
            while bits >= 8:
                out.append(acc % 256)
                acc //= 256
                bits -= 8
        if length % 2:
            out.append((acc + (lookup[data[-1]] << bits)) % 256)
    except KeyError:
        raise Unsupported('invalid transport character') from None
    if len(out) > MAX_BYTES:
        raise Unsupported('transport output too large')
    return bytes(out)


def decode_typed(encoded: bytes, alphabet: bytes, seed: int, start: int, length: int) -> tuple[int, bytes]:
    """Return the observed type byte and remaining bytes, without interpreting it."""
    _integer(seed, 0, 65520)
    result = bytearray(decode_transport(encoded, alphabet, start, length))
    if not result:
        raise Unsupported('empty decoded value')
    for index, value in enumerate(result, 1):
        seed = (seed * 277 + 178 + index) % 65521
        result[index - 1] = (value - seed % 256) % 256
    return result[0], bytes(result[1:])


class _Reader:
    def __init__(self, data: bytes):
        if not isinstance(data, bytes) or not 0 < len(data) <= MAX_BYTES:
            raise Unsupported('invalid serialized data')
        self.data, self.pos, self.values = data, 0, 0

    def byte(self):
        if self.pos >= len(self.data):
            raise Unsupported('truncated data')
        value = self.data[self.pos]
        self.pos += 1
        return value

    def uint(self):
        value = 0
        for index in range(8):
            byte = self.byte()
            value += (byte % 128) << (7 * index)
            if value > MAX_INTEGER:
                raise Unsupported('integer outside supported range')
            if byte < 128:
                return value
        raise Unsupported('integer too long')

    def size(self, entries=1):
        size = self.uint()
        if size > MAX_VALUES or size * entries > MAX_VALUES - self.values:
            raise Unsupported('collection too large')
        if size > len(self.data) - self.pos:
            raise Unsupported('truncated collection')
        return size

    def value(self, depth=0):
        if depth > MAX_DEPTH or self.values >= MAX_VALUES:
            raise Unsupported('value limit exceeded')
        self.values += 1
        tag = self.byte()
        if tag == 210:
            return self.uint()
        if tag == 154:
            return True
        if tag == 38:
            return False
        if tag == 7:
            size = self.uint()
            if size > len(self.data) - self.pos:
                raise Unsupported('truncated string')
            value = self.data[self.pos:self.pos + size]
            self.pos += size
            return value
        if tag == 175:
            return [self.value(depth + 1) for _ in range(self.size())]
        if tag == 87:
            size = self.size()
            self.values += size
            return [self.uint() for _ in range(size)]
        if tag in (26, 117):
            result = {}
            for _ in range(self.size(2 if tag == 117 else 1)):
                value = self.value(depth + 1)
                key = self.uint() if tag == 26 else self.value(depth + 1)
                # Avoid Python/Lua equality differences and ambiguous overwrites.
                if type(key) not in (int, bytes) or key in result:
                    raise Unsupported('unsupported or duplicate map key')
                result[key] = value
            return result
        raise Unsupported('unknown value tag')


def read_serialized(data: bytes):
    """Read the observed tagged-data format, requiring complete consumption."""
    reader = _Reader(data)
    result = reader.value()
    if reader.pos != len(data):
        raise Unsupported('trailing data')
    return result
