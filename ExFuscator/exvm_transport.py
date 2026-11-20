"""Inverse of the inspected ExVM transport and section framing.

The numeric parameters must be independently established from the wrapper.
Nothing here evaluates Lua or claims the supplied parameters match runtime.
A 32-bit checksum detects corruption, not authenticity or program equivalence.
"""
from dataclasses import dataclass

from transport import InvalidData, decode_base93

MOD31 = 2147483647
MASK32 = 0xffffffff
MAX_SECTIONS = 4096
MAX_DATA = 4 * 1024 * 1024


@dataclass(frozen=True)
class BuildParameters:
    multiplier: int
    increment: int
    mix_multiplier: int
    mix_increment: int

    def __post_init__(self):
        for value in (self.multiplier, self.increment, self.mix_multiplier, self.mix_increment):
            if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value <= MASK32:
                raise InvalidData('invalid build parameters')
        if not self.multiplier:
            raise InvalidData('zero generator multiplier')

    def step(self, state):
        value = (state * self.multiplier) % MOD31
        value ^= value >> 7
        value = (value + self.increment) % MOD31
        return value if value else MOD31 - 1

    def mix(self, key, index):
        value = (key + index * self.mix_multiplier) & MASK32
        value ^= value >> 24
        value ^= value >> 13
        value = (value + self.mix_increment) % MOD31
        return value if value else MOD31 - 1


@dataclass(frozen=True)
class CheckParameters:
    section_multiplier: int
    weight_period: int
    weight_offset: int
    factor1: int
    add1: int
    factor2: int
    add2: int

    def __post_init__(self):
        for value in (self.section_multiplier, self.weight_period, self.weight_offset,
                      self.factor1, self.add1, self.factor2, self.add2):
            if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value <= MASK32:
                raise InvalidData('invalid checksum parameters')
        if not self.weight_period:
            raise InvalidData('zero checksum period')


def alphabet_for_seed(seed, build):
    if not isinstance(seed, int) or isinstance(seed, bool) or not 1 <= seed < MOD31 or not isinstance(build, BuildParameters):
        raise InvalidData('invalid build seed')
    pool = [i for i in range(32, 127) if i not in (34, 92)]
    state = build.mix(seed, 404)
    for index in range(92, 0, -1):
        state = build.step(state)
        other = state % (index + 1)
        pool[index], pool[other] = pool[other], pool[index]
    return bytes(pool)


def decode_blob(encoded, seed, build):
    return decode_base93(encoded, alphabet_for_seed(seed, build), max_size=MAX_DATA)


@dataclass(frozen=True)
class Section:
    encoded_checksum: int
    payload: bytes


def split_sections(blob, salt, build):
    """Remove the per-build header masks and split section payloads."""
    if (not isinstance(blob, bytes) or len(blob) > MAX_DATA or not blob
            or not isinstance(salt, int) or isinstance(salt, bool) or not 0 <= salt <= MASK32
            or not isinstance(build, BuildParameters)):
        raise InvalidData('invalid section input')
    state, pos, sections = build.mix(salt, 4444), 0, []
    while pos < len(blob):
        if len(blob) - pos < 8 or len(sections) >= MAX_SECTIONS:
            raise InvalidData('truncated header or section limit')
        header = bytearray()
        for byte in blob[pos:pos + 8]:
            state = build.step(state)
            header.append(byte ^ (state & 255))
        pos += 8
        length = int.from_bytes(header[:4], 'big')
        check = int.from_bytes(header[4:], 'big')
        if not length or length > len(blob) - pos:
            raise InvalidData('invalid section size')
        sections.append(Section(check, blob[pos:pos + length]))
        pos += length
    if not sections:
        raise InvalidData('missing sections')
    return tuple(sections)


def checksum(data, salt, params):
    if not isinstance(data, bytes) or len(data) > MAX_DATA or not isinstance(params, CheckParameters):
        raise InvalidData('invalid checksum input')
    if not isinstance(salt, int) or isinstance(salt, bool) or not 0 <= salt <= MASK32:
        raise InvalidData('invalid checksum salt')
    value = salt
    for index, byte in enumerate(data, 1):
        value = (value + byte * (index % params.weight_period + params.weight_offset) + index) & MASK32
        if index % 16 == 0:
            value ^= (value >> 16) + index
            value &= MASK32
    value ^= value >> 15
    value = (value * params.factor1 + params.add1) & MASK32
    value ^= value >> 13
    value = (value * params.factor2 + params.add2) & MASK32
    value ^= value >> 16
    return value & MASK32


def verify_sections(sections, salt, params):
    """Check the full chained 32-bit checksums, with no claim of authenticity."""
    if (not isinstance(sections, (list, tuple)) or not 1 <= len(sections) <= MAX_SECTIONS
            or not isinstance(params, CheckParameters)
            or not isinstance(salt, int) or isinstance(salt, bool) or not 0 <= salt <= MASK32):
        raise InvalidData('invalid sections')
    if any(not isinstance(x, Section) or not isinstance(x.payload, bytes)
           or not isinstance(x.encoded_checksum, int) or not 0 <= x.encoded_checksum <= MASK32
           for x in sections) or sum(len(x.payload) for x in sections) > MAX_DATA:
        raise InvalidData('invalid section')
    expected, chain = [0] * len(sections), salt
    for i in range(len(sections) - 1, -1, -1):
        chain ^= sections[i].encoded_checksum
        expected[i] = chain
    for i, (section, value) in enumerate(zip(sections, expected), 1):
        section_salt = (salt + i * params.section_multiplier) & MASK32
        if checksum(section.payload, section_salt, params) != value:
            raise InvalidData('section checksum mismatch')
    return tuple(expected)


@dataclass(frozen=True)
class OpcodeEntry:
    canonical: int
    randomized_id: int
    layout: int
    slots: tuple[int, ...]


@dataclass(frozen=True)
class OpcodeTable:
    entries: tuple[OpcodeEntry, ...]
    jumps: tuple[int, ...]
    decoys: tuple[int, ...]
    spot: tuple[int, ...]
    order: tuple[int, ...]


def decode_opcode_table(encoded, seed, salt, build):
    """Invert the version's base93 and stream mask to recover its opcode table.

    This only decodes a supplied table literal. The caller must establish its
    relationship to a wrapper and verify integrity independently.
    """
    if not isinstance(salt, int) or isinstance(salt, bool) or not 0 <= salt <= MASK32:
        raise InvalidData('invalid blob salt')
    data = decode_blob(encoded, seed, build)
    if len(data) > 65536:
        raise InvalidData('opcode table size limit')
    state = build.mix((salt + seed) % MOD31, 60)
    plain = bytearray()
    for byte in data:
        state = build.step(state)
        plain.append(byte ^ (state & 255))
    position = 0
    def take(n):
        nonlocal position
        if n < 0 or position + n > len(plain):
            raise InvalidData('truncated opcode table')
        result = plain[position:position + n]
        position += n
        return result
    def uint16():
        return int.from_bytes(take(2), 'big')
    count = uint16()
    if count != 214:
        raise InvalidData('unsupported opcode inventory size')
    entries = []
    ids = set()
    for canonical in range(count):
        opcode, layout, *slots = take(8)
        # IDs are encoded as big-endian uint16; the next byte is the layout.
        opcode = (opcode << 8) | layout
        layout, slots = slots[0], tuple(slots[1:])
        if opcode in ids or not 1 <= opcode <= count or layout > 16 or sorted(slots) != [2, 3, 4, 5, 6]:
            raise InvalidData('invalid opcode metadata')
        ids.add(opcode)
        entries.append(OpcodeEntry(canonical, opcode, layout, slots))
    def sequence():
        n = uint16()
        if n > count:
            raise InvalidData('opcode sequence limit')
        values = tuple(uint16() for _ in range(n))
        if len(set(values)) != n or any(value not in ids for value in values):
            raise InvalidData('invalid opcode sequence')
        return values
    jumps, decoys, spot, order = sequence(), sequence(), sequence(), sequence()
    if (position != len(plain) or len(jumps) != 7 or len(decoys) != 100
            or set(decoys) != {entry.randomized_id for entry in entries[114:]}
            or set(spot) != {entry.randomized_id for entry in entries[:114]}
            or set(order) != ids):
        raise InvalidData('inconsistent opcode inventory')
    return OpcodeTable(tuple(entries), jumps, decoys, spot, order)


def decrypt_section(payload, stream_key, vault_key, build):
    """Invert sboxApply(encryptStream(...)) for caller-established keys.

    Not every section uses the vault key as its stream key; section discovery,
    authenticity, decompression and interpretation are the caller's job.
    """
    if (not isinstance(payload, bytes) or len(payload) > MAX_DATA
            or not isinstance(build, BuildParameters)
            or any(not isinstance(x, int) or isinstance(x, bool) or not 1 <= x < MOD31
                   for x in (stream_key, vault_key))):
        raise InvalidData('invalid section key or data')
    inverse = inverse_sbox(vault_key, build)
    states = [stream_key, build.mix(stream_key, 707)]
    out = bytearray()
    for i, byte in enumerate(payload):
        which = i & 1
        states[which] = build.step(states[which])
        out.append(inverse[byte] ^ (states[which] & 255))
    return bytes(out)


def inverse_sbox(vault_key, build):
    if (not isinstance(build, BuildParameters) or not isinstance(vault_key, int)
            or isinstance(vault_key, bool) or not 1 <= vault_key < MOD31):
        raise InvalidData('invalid vault key')
    sbox = list(range(256))
    for state in (vault_key, build.mix(vault_key, 555)):
        for i in range(255, 0, -1):
            state = build.step(state)
            j = state % (i + 1)
            sbox[i], sbox[j] = sbox[j], sbox[i]
    inverse = bytearray(256)
    for i, v in enumerate(sbox):
        inverse[v] = i
    return bytes(inverse)
