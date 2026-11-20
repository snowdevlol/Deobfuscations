"""Static research decoder for one observed Goofy V11 VM profile.

No Lua is evaluated. This extracts checked VM instruction records, not Lua
source. The profile fingerprint excludes the payload literal but includes the
entire wrapper, so other builds are rejected rather than misinterpreted.
"""
from dataclasses import dataclass
import hashlib

MAX_SOURCE = 1024 * 1024
MAX_DECODED = 2 * 1024 * 1024
MAX_RECORDS = 4096
PROFILE = '6bd123abad6029f594086f4ef3cfdef09e6bd15b29a9a4c8e1eb8d070b398c0d'
ALPHABET = b'iTB%}7mJ_*yZq&"wFx|Ch#HjdEGl)1:NL;a6>5n@,9]+OA.?!Kku[z<cDg(YPb/UV$Qt83pf2MS^seI=r0~4{`XRovW'
SEQUENCES = frozenset((7538, 13132, 15501, 20919, 24245, 25691, 32068, 4536))
ORDERS = ((4, 1, 3, 2), (2, 3, 1, 4), (1, 3, 4, 2),
          (3, 4, 2, 1), (2, 3, 4, 1), (1, 2, 4, 3))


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


def _split_payload(data):
    r = Reader(data)
    def pair():
        a, b = r.take(2)
        if not (65 <= a <= 80 and 80 <= b <= 95):
            raise Unsupported('invalid header')
        return (a - 65) * 16 + b - 80
    tag = pair()
    lengths = []
    for i in (1, 2):
        state, value = (128 + i * 168) % 256, 0
        for h in range(1, 5):
            n = pair() ^ ((46 + state + h * 143 + i * 168) % 256)
            value += n * 256 ** (h - 1)
            state = (state + n + 118 + h * i) % 256
        lengths.append(value)
    if tag != (68 ^ ((sum(lengths) + 128) % 256)):
        raise Unsupported('payload header check failed')
    result = tuple(r.take(length) for length in lengths)
    r.done()
    return result


def _base91(data):
    table = {b: i for i, b in enumerate(ALPHABET)}
    out = bytearray()
    value, buffer, bits = -1, 0, 0
    for byte in data:
        digit = table.get(byte)
        if digit is None:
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
        if len(out) > MAX_DECODED:
            raise Unsupported('decoded data limit')
    if value >= 0:
        out.append((buffer + (value << bits)) % 256)
    return bytes(out)


def _xor_layer(data, key):
    if not key:
        raise Unsupported('empty layer key')
    state = 173
    for i, b in enumerate(key, 1):
        state = (state * 131 + b + i) % 65536
    prev = len(key) * 13 % 256
    result = bytearray()
    for i, byte in enumerate(data, 1):
        k = key[(i - 1) % len(key)]
        result.append(byte ^ ((state + state // 256 + k + prev) % 256))
        prev = byte
        state = (state + k * 17 + i * 11 + prev * 7) % 65536
    return bytes(result)


def _decompress(data):
    if not data.startswith(b'XLgOohTJqqA'):
        return data
    r = Reader(data[11:])
    encoded, expected = r.block(), r.integer()
    r.done()
    if expected > MAX_DECODED:
        raise Unsupported('decompression limit')
    src = Reader(encoded)
    out = bytearray()
    while src.pos < len(src.data):
        marker = src.take(1)[0]
        if marker < 128:
            out.extend(src.take(marker + 1))
        else:
            count, distance = marker - 128 + 3, src.integer() + 1
            if distance > len(out) or len(out) + count > expected:
                raise Unsupported('invalid backreference')
            for _ in range(count):
                out.append(out[-distance])
        if len(out) > expected:
            raise Unsupported('decompressed length exceeded')
    if len(out) != expected:
        raise Unsupported('decompressed length mismatch')
    return bytes(out)


def _unwrap(data):
    data = _decompress(data)
    data = _base91(data)
    prefix = b'M9ytk60e6T8snF'
    if data.startswith(prefix) and len(data) > len(prefix):
        r = Reader(data[len(prefix):])
        encrypted, key = r.block(), r.block()
        r.done()
        data = _base91(_xor_layer(encrypted, key))
    return _decompress(data)


@dataclass(frozen=True)
class Instruction:
    opcode: int
    # Tuple of (field kind, value); raw binary operands remain bytes.
    fields: tuple = ()
    children: tuple = ()


def _field_hash(kind, value):
    if value is None:
        value = (1814, 0) if kind in (2, 3) else b''
    h = (1087 + kind * 389) % 65536
    if isinstance(value, tuple):
        h = (h + value[0] * 241 + value[1] * 521) % 65536
    elif isinstance(value, int):
        h = (h + value * 521) % 65536
    else:
        for i, byte in enumerate(value, 1):
            h = (h * 241 + byte + i * 389) % 65536
    return h


def _instruction(data, position=None, depth=0):
    if len(data) < 3 or depth > 12:
        raise Unsupported('invalid instruction nesting')
    width = len(data) - 3
    trailer = (width + (position or 0) + 25349) % 2 == 1
    a, b, c = data[width:] if trailer else data[:3]
    encoded = (a * 256 + b + c * 65536) ^ ((width * 36213 + (position or 0) * 57133 + 12792764) % 16777216)
    op = (encoded ^ 14388) - (((position + 25880) * 883 + 8042) % 65535 if position is not None else 0)
    r = Reader(data[:width] if trailer else data[3:])
    if op in SEQUENCES:
        count = r.integer()
        if not 1 <= count <= min(len(r.data), MAX_RECORDS):
            raise Unsupported('invalid instruction sequence')
        children = tuple(_instruction(r.block(), depth=depth + 1) for _ in range(count))
        r.done()
        return Instruction(op, children=children)
    bits = int.from_bytes(r.take(3), 'little') ^ (((position + 16894) * 371 + 240) % 256 if position is not None else 240)
    check, low = bits // 256, bits % 256
    flags, order = low % 16, (low // 16) % 6
    rolling = (58554 + op * 361 + (position or 0) * 63 + flags * 174) % 65536
    fields = {}
    for kind in ORDERS[order]:
        if not flags & {1: 1, 2: 2, 3: 4, 4: 8}[kind]:
            continue
        tag = int.from_bytes(r.take(2), 'little')
        if kind == 4:
            value = r.block()
        elif kind == 1:
            n = r.integer()
            value = (n // 2 if n % 2 == 0 else -(n + 1) // 2) - 5
        else:
            a, n = r.integer(), r.integer()
            value = (a ^ 900, (n // 2 if n % 2 == 0 else -(n + 1) // 2) - 115)
        digest = _field_hash(kind, value)
        if tag != (((rolling + digest * 305 + kind * 621) % 65536) ^ 59692):
            raise Unsupported('instruction field check failed')
        rolling = (rolling * 699 + tag + digest + kind * 174) % 65536
        fields[kind] = value
    expected = (1087 + op * 361 + fields.get(1, 0) * 521
                + _field_hash(2, fields.get(2)) * 241 + _field_hash(3, fields.get(3)) * 241
                + _field_hash(4, fields.get(4)) * 583) % 65536
    if check != expected:
        raise Unsupported('instruction check failed')
    r.done()
    return Instruction(op, tuple(sorted(fields.items())))


def _unmask(data, key, pos):
    if not key:
        raise Unsupported('empty instruction key')
    y = (pos * 831 + 12355) % 256
    offset = pos - 2 + (pos * 63 + 28699) % len(key)
    step = (pos + 71) % 4 * 2 + 17
    variant = (pos + 3316) * 85 % 3
    base = pos * 29 + 5289 + y
    out = bytearray()
    for i, value in enumerate(data, 1):
        branch = (variant + i) % 3
        if branch == 0:
            mask = base + i * step + i % 3 * y
        elif branch == 1:
            mask = base + i * (step + 2) + i % 5 * y + (i * i + pos) % 251
        else:
            mask = base + i * (step + 4) + ((i * y % 256) ^ ((pos + i) % 256))
        out.append(value ^ (mask % 256) ^ key[(offset + i) % len(key)])
    return bytes(out)


def _key(encoded, seed):
    result = bytearray()
    for i, byte in enumerate(encoded, 1):
        seed = (seed * 923 + i * 29981) % 65536
        result.append((byte - seed % 256) % 256)
    return bytes(result)


def _records(stream):
    r = Reader(stream)
    result = []
    while r.pos < len(stream):
        if len(result) >= MAX_RECORDS:
            raise Unsupported('instruction count limit')
        record = r.block()
        if not record:
            raise Unsupported('empty instruction')
        result.append(record)
    if not result:
        raise Unsupported('no instructions')
    return result


@dataclass(frozen=True)
class Program:
    instructions: tuple
    constant_data: bytes
    key: bytes
    child_index: bytes
    seed_low_byte: int | None


def _program(data, encrypted_key):
    r = Reader(_unwrap(data))
    vm, encoded_key = r.block(), r.block()
    r.integer()  # argument count: not yet lifted
    if r.integer() != 1463036513:
        raise Unsupported('unrecognized child index format')
    child_index = r.block()
    r.done()
    if not encoded_key or len(encoded_key) > 256:
        raise Unsupported('invalid instruction key')
    vmr = Reader(vm)
    constants, stream = vmr.block(), vmr.block()
    vmr.done()
    chunks = _records(stream)
    if encrypted_key and sum(map(len, chunks[:4])) * 256 > MAX_DECODED * 2:
        raise Unsupported('key search work limit')
    matches = []
    seeds = range(256) if encrypted_key else (None,)
    for seed in seeds:
        key = _key(encoded_key, seed) if seed is not None else encoded_key
        try:
            # A checksum-validated prefix keeps incorrect seeds cheap.
            prefix = tuple(_instruction(_unmask(c, key, i), i)
                           for i, c in enumerate(chunks[:4], 1))
            if len(chunks) < 4 and encrypted_key:
                raise Unsupported('insufficient evidence for key')
            rest = tuple(_instruction(_unmask(c, key, i), i)
                         for i, c in enumerate(chunks[4:], 5))
            matches.append((key, seed, prefix + rest))
        except Unsupported:
            continue
    if len(matches) != 1:
        raise Unsupported('instruction key is invalid or ambiguous')
    key, seed, instructions = matches[0]
    return Program(instructions, constants, key, child_index, seed)


def analyze(text):
    """Extract both checked instruction streams for the exact known wrapper.

    Returns research data only. It does not recover source or prove semantics.
    It deliberately rejects other profiles and does not invoke the old engine.
    """
    if not isinstance(text, str) or len(text.encode('utf8')) > MAX_SOURCE:
        raise Unsupported('source limit or invalid type')
    from lua_parse import parse
    from luaparser import astnodes as N
    try:
        tree = parse(text)
        statements = tree.body.body
        if len(statements) != 1 or not isinstance(statements[0], N.Return):
            raise Unsupported('unexpected wrapper')
        values = statements[0].values
        if len(values) != 1 or not isinstance(values[0], N.Invoke) or not isinstance(values[0].source, N.Table):
            raise Unsupported('unexpected wrapper')
        fields = [f.value for f in values[0].source.fields
                  if isinstance(f.key, N.Name) and f.key.id == 'JaSB' and isinstance(f.value, N.String)]
        if len(fields) != 1:
            raise Unsupported('missing payload')
        payload = fields[0]
        start, end = payload.first_token.start, payload.last_token.stop + 1
        fingerprint = hashlib.sha256((text[:start] + '<PAYLOAD>' + text[end:]).encode('utf8')).hexdigest()
        if fingerprint != PROFILE:
            raise Unsupported('unrecognized VM profile')
        main, control = _split_payload(payload.s)
        return _program(main, True), _program(control, False)
    except Unsupported:
        raise
    except Exception as exc:
        raise Unsupported('invalid or unsupported input') from exc


def constant_candidates(program, *, standard_libraries=False):
    """Return checksum-consistent constant possibilities, not proven runtime values.

    The inferred low-byte search assumes the four standard library functions
    tested by this profile's VM are functions. It does not infer the control
    VM's environment-dependent salt; every distinct matching value is retained.
    Unsupported record layouts remain None. Numeric type 11 remains bytes.
    """
    if not standard_libraries:
        raise Unsupported('constant analysis requires the standard-library assumption')
    if not program.key:
        raise Unsupported('empty key')
    outer = Reader(program.constant_data)
    mapping, encoded = outer.block(), outer.block()
    outer.done()
    if mapping:
        raise Unsupported('constant index mapping not supported')
    reader = Reader(encoded)
    output = []
    work = 0
    while reader.pos < len(encoded):
        if len(output) >= MAX_RECORDS:
            raise Unsupported('constant count limit')
        tag, skip, left, right, tail, flags, tuning, method, check = (reader.integer() for _ in range(9))
        base = reader.pos
        reader.take(skip + left + right + tail)
        work += left * 256
        if work > MAX_DECODED:
            raise Unsupported('constant search limit')
        flags ^= 17586
        tuning ^= 11358
        layout = (tag ^ 1210) % 6
        method = (method ^ 5046) % 6 + 1
        check ^= 11555
        # Separate encrypted segments are not yet implemented.
        if right or flags % 8 < 4:
            output.append(None)
            continue
        starts = (base + skip, base, base + right + tail + skip,
                  base + tail, base, base + right + skip)
        start = starts[layout]
        if start + left > base + skip + left + right + tail:
            raise Unsupported('constant range invalid')
        dynamic = flags % 4 >= 2 and tuning > 0
        values = set()
        index = len(output) + 1
        for salt in range(256) if dynamic else (0,):
            chain = (check + 18243 + layout * 711) % 65536
            feedback = (salt + check * 17 + 56725 + 57965) % 256
            extra = (salt + index * 535 + tuning * 941 + 57965) % 256 if dynamic and method == 6 else 0
            result = bytearray()
            for i in range(1, left + 1):
                raw = encoded[start + i - 1]
                keybyte = program.key[(i + check * 489 + 12578 + chain) % len(program.key)]
                mask = ((check + 508) * 977 + i * 1005 + layout * 19 + 23564 + chain) % 256
                value = raw ^ keybyte ^ mask
                chain = (chain * 985 + raw + i * 711 + check) % 65536
                if dynamic:
                    basic = (salt + index * 7 + check * 31 + i * 115 + feedback + 11358) % 256
                    if method == 1:
                        mask = basic
                    elif method == 2:
                        mask = basic ^ ((salt + i * 743 + check * 13 + tuning * 5 + feedback + 12502) % 256)
                    elif method == 3:
                        mask = (basic + i * 29 + check * 11 + tuning * 3 + feedback + 12502) % 256
                    elif method == 4:
                        reverse = ((left - i + 1) * 743 + tuning + 12987) % 256
                        mask = ((salt + reverse + check * 19 + feedback) % 256) ^ ((basic + i * 3) % 256)
                    elif method == 5:
                        mask = (basic + (i % 5 + 1) * 17 + tuning * 7 + check * 5 + feedback + 12502) % 256
                    else:
                        mask = ((basic + extra + i * 13 + index * 9 + tuning * 23) % 256) ^ ((salt + extra * 7 + i + check + feedback + 12502) % 256)
                    if method == 6:
                        extra = (extra * 941 + value + i * 535 + check + tuning + 5353) % 256
                    feedback = (feedback * 941 + value + i * 535 + check + tuning + 56725) % 256
                    value ^= mask
                result.append(value)
            digest = (26130 + len(result) * 523 + 47248) % 65536
            for i, byte in enumerate(result, 1):
                digest = (digest * 795 + byte + i * 541 + 47248) % 65536
            if digest == check and result:
                values.add((result[-1], bytes((byte + 119) % 256 for byte in result[:-1])))
        # No candidates, or more than one, are preserved rather than guessed.
        output.append(tuple(sorted(values)))
    return tuple(output)


@dataclass(frozen=True)
class Child:
    identifier: int
    token: int
    argument_count: int
    captures: bytes
    program: Program


def _child_hash(identifier, token):
    def mix(value):
        value ^= value // 65536
        value = (value * 575 + 8707) % 4294967296
        value ^= value // 32768
        value = (value * 229 + 30203) % 4294967296
        return value ^ (value // 65536)
    t = (identifier * 575 + 8707) % 4294967296
    return (mix(token ^ t) ^ mix((token * 229 + t) % 4294967296)) % 2147483629


def _decrypt_child_block(data, offset, length, identifier, token, nonce, key):
    if not key or offset < 1 or length < 4 or offset - 1 + length > len(data):
        raise Unsupported('invalid child block bounds')
    start = offset - 1
    size = length - 4
    state = (30203 + identifier % 65536 + token % 65536 + nonce * 32758) % 65536
    feedback = (state + identifier % 251 + token % 251) % 65536
    result = bytearray()
    for i in range(1, size + 1):
        k = key[(nonce * 729 + i - 2) % len(key)]
        b = data[start + i - 1]
        mask = (state + feedback + k + i * 841) % 256
        mask ^= (identifier + token + nonce * 17 + i * 841) % 256
        result.append(b ^ mask)
        feedback = (feedback * 387 + b + k + i * 901) % 65536
        state = (state + k + b + i * 841) % 65536
    tag = int.from_bytes(data[start + size:start + length], 'little')
    expected = (feedback * 65536 + state) ^ ((identifier * 645 + token * 541 + nonce * 823 + 10027) % 2147483629)
    if tag != expected:
        raise Unsupported('child block check failed')
    return bytes(result)


def _child_index(index, key):
    r = Reader(index)
    header, records, data = r.block(), r.block(), r.block()
    r.done()
    if not key:
        raise Unsupported('empty child index key')
    plain = bytearray()
    state = (31839 + len(header) + len(key) * 17) % 65536
    for i, b in enumerate(header, 1):
        k = key[(i * 729 + 10501) % len(key)]
        a = (state + k + i * 823) % 256
        c = (k * (i % 5 + 1) + state % 251 + i) % 256
        plain.append(b ^ a ^ c)
        state = (state * 969 + b + k + i * 77) % 65536
    def salt(i, field):
        return ((i * 147 + field * 603 + 8862) % 2147483629) ^ key[(i * 729 + field * 10501) % len(key)]
    h = Reader(bytes(plain))
    count = h.integer() ^ salt(0, 7)
    if count > min(MAX_RECORDS, len(plain) // 4):
        raise Unsupported('child index limit')
    entries = {}
    for i in range(1, count + 1):
        ident, offset, length, nonce = (h.integer() ^ salt(i, field) for field in (1, 2, 3, 4))
        if ident in entries or offset < 1 or length < 4 or offset - 1 + length > len(records) or nonce < 1:
            raise Unsupported('invalid child index entry')
        entries[ident] = (offset, length, nonce)
    h.done()
    return entries, records, data


def _unwrap_instruction(item, pos, depth=0):
    """Unwrap the five observed byte-stream wrappers, checking inner tags."""
    if depth > 12:
        raise Unsupported('instruction wrapper depth limit')
    if item.children:
        return Instruction(item.opcode, item.fields,
                           tuple(_unwrap_instruction(child, pos + i, depth + 1)
                                 for i, child in enumerate(item.children)))
    if item.opcode not in (30283, 4535, 7070, 9470, 17879):
        return item
    data = dict(item.fields).get(4)
    if not isinstance(data, bytes) or not data or pos < 1:
        raise Unsupported('invalid wrapped instruction')
    out = bytearray()
    n = len(data)
    if item.opcode == 4535:
        state = ((pos + 31433 + 29) * 505 + 9291 + 8234 + n * 17) % 65536
        extra = pos * 41 + n * 7
        for i, byte in enumerate(data, 1):
            high = state // 128
            out.append(byte ^ ((state + i * 53 + extra + high) % 256))
            state = (state + byte * 31 + i * 17 + pos * 3 + high) % 65536
    elif item.opcode == 17879:
        state = ((pos + 31433 + 17) * 505 + 9291 + 8234 + pos * 19) % 65536
        extra = pos * 23
        for i, byte in enumerate(reversed(data), 1):
            out.append(byte ^ ((state + i * 11 + extra + i % 5 * 31) % 256))
            state = (state + byte * 19 + i * 29 + pos + byte % 7 * 43) % 65536
    elif item.opcode == 9470:
        state = ((pos + 31433) * 505 + 9291 + 8234 + pos * 31) % 65536
        extra = pos * 7
        for i, byte in enumerate(data, 1):
            high = state // 256
            out.append(byte ^ ((state + i * 37 + extra + high) % 256))
            state = (state + byte * 23 + i * 13 + pos * 5 + high) % 65536
    elif item.opcode == 7070:
        state = ((pos + 31433 + 41) * 505 + 9291 + 8234 + pos * 11) % 65536
        extra = pos * 5
        for i, byte in enumerate(reversed(data), 1):
            high = state // 512
            out.append(byte ^ ((state + i * 43 + extra + i % 7 * 19 + high) % 256))
            state = (state + byte * 13 + i * 31 + pos * 7 + high) % 65536
    else:
        state = ((pos + 31433) * 505 + 9291 + 8234) % 65536
        extra = pos * 13
        for i, byte in enumerate(data, 1):
            out.append(byte ^ ((state + i * 29 + extra) % 256))
            state = (state + byte * 17 + i * 11 + pos) % 65536
    return _unwrap_instruction(_instruction(bytes(out), pos), pos, depth + 1)


def _closure_refs(instructions):
    def walk(item, pos, depth=0):
        if depth > 12:
            raise Unsupported('instruction nesting limit')
        item = _unwrap_instruction(item, pos)
        if item.children:
            for child in item.children:
                yield from walk(child, pos, depth + 1)
        elif item.opcode == 11755:
            fields = dict(item.fields)
            if 4 not in fields:
                raise Unsupported('closure descriptor missing')
            r = Reader(fields[4])
            n = r.integer()
            identifier = (n // 2 if n % 2 == 0 else -(n + 1) // 2) - 57
            captures, token = r.block(), r.integer() ^ 6398
            r.done()
            if identifier < 1 or token < 1:
                raise Unsupported('invalid closure descriptor')
            yield identifier, token, captures
    return tuple(ref for pos, item in enumerate(instructions, 1) for ref in walk(item, pos))


def children(program):
    """Statically decode explicitly referenced child records in this profile.

    References are structural, not proof of execution, reachability or source
    equivalence. Opaque instructions may contain further unexamined references.
    """
    entries, records, data = _child_index(program.child_index, program.key)
    refs = _closure_refs(program.instructions)
    if len(refs) > 256:
        raise Unsupported('child count limit')
    output = []
    work = 0
    for identifier, token, captures in refs:
        location = entries.get(_child_hash(identifier, token))
        if location is None:
            raise Unsupported('unresolved child reference')
        offset, length, nonce = location
        work += length
        if work > MAX_DECODED:
            raise Unsupported('child analysis work limit')
        record = _decrypt_child_block(records, offset, length, identifier, token, nonce, program.key)
        r = Reader(record)
        def block():
            nonlocal work
            offset, length, part_id, part_token = (r.integer() for _ in range(4))
            work += length
            if work > MAX_DECODED:
                raise Unsupported('child analysis work limit')
            return _decrypt_child_block(data, offset, length, part_id, part_token, part_id, program.key)
        variant = (identifier + token + nonce) % 3
        if variant == 0:
            vm, key, argc = block(), block(), r.integer()
        elif variant == 1:
            argc, key, vm = r.integer(), block(), block()
        else:
            key, argc, vm = block(), r.integer(), block()
        r.done()
        if not key or len(key) > 256:
            raise Unsupported('invalid child key')
        vmr = Reader(vm)
        constants, stream = vmr.block(), vmr.block()
        vmr.done()
        instructions = tuple(_instruction(_unmask(part, key, i), i) for i, part in enumerate(_records(stream), 1))
        # Descendants use the parent's lookup table and its key, not the child key;
        # keep this API one level deep rather than guessing a nested lookup.
        child_program = Program(instructions, constants, key, b'', None)
        output.append(Child(identifier, token, argc, captures, child_program))
    return tuple(output)
