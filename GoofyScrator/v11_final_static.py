"""Static research decoder for one observed Goofy V11 VM profile.

No Lua is evaluated. This extracts checked VM instruction records, not Lua
source. The profile fingerprint excludes the payload literal but includes the
entire wrapper, so other builds are rejected rather than misinterpreted.
"""
from dataclasses import dataclass
import hashlib
from v11_codecs import (Unsupported, Reader, EnvelopeSpec, InstructionSpec, MaskSpec,
                        split_envelope, decode_base91, decompress_lz,
                        decode_instruction, unmask_record, field_hash)

MAX_SOURCE = 1024 * 1024
MAX_DECODED = 2 * 1024 * 1024
MAX_RECORDS = 4096
PROFILE = '6bd123abad6029f594086f4ef3cfdef09e6bd15b29a9a4c8e1eb8d070b398c0d'
ALPHABET = b'iTB%}7mJ_*yZq&"wFx|Ch#HjdEGl)1:NL;a6>5n@,9]+OA.?!Kku[z<cDg(YPb/UV$Qt83pf2MS^seI=r0~4{`XRovW'
SEQUENCES = frozenset((7538, 13132, 15501, 20919, 24245, 25691, 32068, 4536))
ORDERS = ((4, 1, 3, 2), (2, 3, 1, 4), (1, 3, 4, 2),
          (3, 4, 2, 1), (2, 3, 4, 1), (1, 2, 4, 3))


_ENVELOPE = EnvelopeSpec(base=128, step=168, mask_base=46, mask_step=143,
                         feedback=118, tag=68)


def _split_payload(data):
    return split_envelope(data, _ENVELOPE, max_input=MAX_SOURCE, max_section=MAX_DECODED)


def _base91(data):
    # The observed VM ignores characters not present in the alphabet.
    return decode_base91(data, ALPHABET, max_size=MAX_DECODED, strict=False)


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
    return decompress_lz(data, b'XLgOohTJqqA', max_size=MAX_DECODED)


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


_INSTRUCTION = InstructionSpec(
    sequences=SEQUENCES, orders=ORDERS, header_weights=(256, 1, 65536),
    trailer_bias=25349, header_width=36213, header_position=57133,
    header_salt=12792764, opcode_xor=14388, opcode_position_bias=25880,
    opcode_multiplier=883, opcode_offset=8042, flag_position_bias=16894,
    flag_multiplier=371, flag_offset=240, default_operand_tag=1814,
    field_seed=1087, field_kind=389, field_type=241, field_value=521,
    operand_xor=900, operand_offset=115, rolling_seed=58554,
    opcode_checksum=361, rolling_position=63, rolling_flag=174,
    tag_factor=305, tag_kind=621, tag_xor=59692, rolling_factor=699,
    rolling_kind=174, checksum_string_factor=583)
_MASK = MaskSpec(y_factor=831, y_offset=12355, index_factor=63, index_offset=28699,
                 step_offset=71, variant_offset=3316, variant_factor=85, base_offset=5289)


def _field_hash(kind, value):
    return field_hash(_INSTRUCTION, kind, value)


def _instruction(data, position=None, depth=0):
    return decode_instruction(data, position, _INSTRUCTION, Instruction,
                              max_records=MAX_RECORDS, depth=depth)


def _unmask(data, key, pos):
    return unmask_record(data, key, pos, _MASK)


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
