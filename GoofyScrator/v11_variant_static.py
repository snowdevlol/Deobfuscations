"""Bounded envelope/prototype reader for a second observed V11 wrapper.

This is research infrastructure, NOT a Lua decompiler. It never evaluates Lua.
Only the exact inspected wrapper, excluding its data literal, is recognized.
The embedded instruction stream, keys, environment and behavior are unresolved.
"""
from dataclasses import dataclass
import hashlib

from v11_final_static import _xor_layer
from v11_codecs import (Reader, Unsupported, EnvelopeSpec, InstructionSpec, MaskSpec,
                        split_envelope, decode_base91, decompress_lz,
                        decode_instruction, unmask_record)

MAX_SOURCE = 1024 * 1024
MAX_SECTION = 2 * 1024 * 1024
MAX_RECORDS = 8192
PROFILES = frozenset((
    'c03072a11f60d4115bf89358bcb0ad912349eab7975f3c83385444dae55ce339',  # LF
    '1f78b186fdb427b0fb75b2183a66c56a99c1f2f68502c31083d78e4575a50545',  # CRLF
))
ALPHABET = b'5]QhpxtkLi$"<d;mFz{Y9)#1?JC/DX3Vw:7T0OURlanu+_>HZfcoP,@&}%g*~NvGe6Eq8s.A=rMB^b[I4WjS(yK|!2`'
COMPRESSED = b'giboT3Y9nv'
XOR_PREFIX = b't9dXPFf4KNthnZ'


@dataclass(frozen=True)
class Prototype:
    # Keys can be encoded and are not asserted to be the runtime values.
    encoded_key: bytes
    argument_count: int
    constants: bytes
    instructions: tuple[bytes, ...]
    child_index: bytes


_ENVELOPE = EnvelopeSpec(base=52, step=58, mask_base=94, mask_step=254,
                         feedback=151, tag=158)


def split_payload(data):
    return split_envelope(data, _ENVELOPE, max_input=MAX_SOURCE, max_section=MAX_SECTION)


def base91(data):
    return decode_base91(data, ALPHABET, max_size=MAX_SECTION, strict=True)


def decompress(data):
    return decompress_lz(data, COMPRESSED, max_size=MAX_SECTION)


def unwrap(data):
    """Translate this wrapper's byte transforms; no embedded code is run."""
    data = base91(decompress(data))
    if data.startswith(XOR_PREFIX):
        r = Reader(data[len(XOR_PREFIX):])
        encrypted, key = r.block(), r.block()
        r.done()
        if not key or len(key) > 256:
            raise Unsupported('invalid XOR key')
        data = base91(_xor_layer(encrypted, key))
    return decompress(data)


def prototype(data):
    """Parse raw records only; their opcode and behavior are not established."""
    if len(data) > MAX_SECTION:
        raise Unsupported('prototype size limit')
    r = Reader(data)
    vm, key = r.block(), r.block()
    argc, marker, child_index = r.integer(), r.integer(), r.block()
    r.done()
    if not key or len(key) > 256 or argc > 255 or marker != 1518519582:
        raise Unsupported('unsupported prototype')
    r = Reader(vm)
    constants, stream = r.block(), r.block()
    r.done()
    records = []
    r = Reader(stream)
    while r.pos < len(stream):
        if len(records) >= MAX_RECORDS:
            raise Unsupported('record limit')
        record = r.block()
        if not record:
            raise Unsupported('empty record')
        records.append(record)
    if not records:
        raise Unsupported('missing records')
    return Prototype(key, argc, constants, tuple(records), child_index)


def analyze(text):
    """Read two data prototypes for the exact observed wrapper profile only."""
    if not isinstance(text, str) or len(text.encode('utf8')) > MAX_SOURCE:
        raise Unsupported('source limit')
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
                  if isinstance(f.key, N.Name) and f.key.id == 'bi' and isinstance(f.value, N.String)]
        if len(fields) != 1:
            raise Unsupported('missing payload')
        payload = fields[0]
        start, end = payload.first_token.start, payload.last_token.stop + 1
        digest = hashlib.sha256((text[:start] + '<PAYLOAD>' + text[end:]).encode('utf8')).hexdigest()
        if digest not in PROFILES:
            raise Unsupported('unrecognized VM profile')
        return tuple(prototype(unwrap(section)) for section in split_payload(payload.s))
    except Unsupported:
        raise
    except Exception as exc:
        raise Unsupported('invalid or unsupported input') from exc


@dataclass(frozen=True)
class Instruction:
    opcode: int
    fields: tuple = ()
    children: tuple = ()


SEQUENCES = frozenset((29478, 1107, 12528, 12741, 16600, 18406, 18989,
                       20530, 21013, 24396, 7510))
ORDERS = ((3, 1, 2, 4), (4, 2, 3, 1), (3, 1, 4, 2),
          (2, 4, 3, 1), (2, 3, 4, 1), (4, 2, 1, 3))


_INSTRUCTION = InstructionSpec(
    sequences=SEQUENCES, orders=ORDERS, header_weights=(65536, 256, 1),
    trailer_bias=25741, header_width=1295, header_position=35551,
    header_salt=11123307, opcode_xor=8939, opcode_position_bias=12984,
    opcode_multiplier=385, opcode_offset=1839, flag_position_bias=20849,
    flag_multiplier=55, flag_offset=51, default_operand_tag=2952,
    field_seed=28386, field_kind=411, field_type=257, field_value=851,
    operand_xor=380, operand_offset=99, rolling_seed=5759,
    opcode_checksum=273, rolling_position=496, rolling_flag=147,
    tag_factor=727, tag_kind=951, tag_xor=26765, rolling_factor=169,
    rolling_kind=147, checksum_string_factor=203)
_MASK = MaskSpec(y_factor=671, y_offset=19149, index_factor=339, index_offset=10809,
                 step_offset=40, variant_offset=29832, variant_factor=1391, base_offset=1929)


def unmask_instruction(data, key, pos):
    if not key or len(key) > 256 or not 1 <= pos <= MAX_RECORDS:
        raise Unsupported('invalid key or position')
    return unmask_record(data, key, pos, _MASK)


def instruction(data, pos=None, depth=0):
    return decode_instruction(data, pos, _INSTRUCTION, Instruction,
                              max_records=MAX_RECORDS, depth=depth)


def decode_instructions(proto, *, encrypted_key):
    """Recover unique checked stream under the key-schedule assumption.

    16-bit record checks are non-cryptographic and do not establish reachability,
    semantics, runtime key state, or source equivalence.
    """
    records = proto.instructions
    if not records or not proto.encoded_key:
        raise Unsupported('empty stream or key')
    if sum(map(len, records[:4])) * 256 > 2 * MAX_SECTION:
        raise Unsupported('key search work limit')
    matches = []
    work = 0
    for seed in range(256) if encrypted_key else (None,):
        state = seed
        key = bytearray()
        if seed is None:
            key = proto.encoded_key
        else:
            for i, byte in enumerate(proto.encoded_key, 1):
                state = (state * 253 + i * 515) % 65536
                key.append((byte - state % 256) % 256)
            key = bytes(key)
        decoded = []
        failed = False
        for i, record in enumerate(records, 1):
            work += len(record)
            if work > 8 * MAX_SECTION:
                raise Unsupported('instruction search work limit')
            try:
                decoded.append(instruction(unmask_instruction(record, key, i), i))
            except Unsupported:
                failed = True
                break
        if not failed and (not encrypted_key or len(decoded) >= 4):
            matches.append((seed, bytes(key), tuple(decoded)))
    if len(matches) != 1:
        raise Unsupported('invalid or ambiguous instruction key')
    return matches[0]
