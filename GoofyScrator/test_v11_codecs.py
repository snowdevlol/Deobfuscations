"""Tests for parameterized V11 transport and checked-record codecs."""
from dataclasses import replace
import random
import unittest

from v11_codecs import (Unsupported, decode_base91, decode_instruction,
                        unmask_record)
from v11_final_static import Instruction, _INSTRUCTION, _MASK
from test_v11_variant_static import uint, signed, block


def digest(spec, kind, value):
    if value is None:
        value = (spec.default_operand_tag, 0) if kind in (2, 3) else b''
    value_hash = (spec.field_seed + kind * spec.field_kind) % 65536
    if isinstance(value, tuple):
        return (value_hash + value[0] * spec.field_type + value[1] * spec.field_value) % 65536
    if isinstance(value, int):
        return (value_hash + value * spec.field_value) % 65536
    for i, byte in enumerate(value, 1):
        value_hash = (value_hash * spec.field_type + byte + i * spec.field_kind) % 65536
    return value_hash


def encode_instruction(spec, opcode, fields, pos, order):
    flags = sum({1:1, 2:2, 3:4, 4:8}[kind] for kind in fields)
    check = (spec.field_seed + opcode * spec.opcode_checksum + fields.get(1, 0) * spec.field_value
             + digest(spec, 2, fields.get(2)) * spec.field_type
             + digest(spec, 3, fields.get(3)) * spec.field_type
             + digest(spec, 4, fields.get(4)) * spec.checksum_string_factor) % 65536
    mask = ((pos + spec.flag_position_bias) * spec.flag_multiplier + spec.flag_offset) % 256
    body = bytearray(((check * 256 + order * 16 + flags) ^ mask).to_bytes(3, 'little'))
    rolling = (spec.rolling_seed + opcode * spec.opcode_checksum + pos * spec.rolling_position + flags * spec.rolling_flag) % 65536
    for kind in spec.orders[order]:
        if kind not in fields:
            continue
        value = fields[kind]
        h = digest(spec, kind, value)
        tag = ((rolling + h * spec.tag_factor + kind * spec.tag_kind) % 65536) ^ spec.tag_xor
        body.extend(tag.to_bytes(2, 'little'))
        if kind == 4:
            body.extend(block(value))
        elif kind == 1:
            body.extend(signed(value + 5))
        else:
            body.extend(uint(value[0] ^ spec.operand_xor) + signed(value[1] + spec.operand_offset))
        rolling = (rolling * spec.rolling_factor + tag + h + kind * spec.rolling_kind) % 65536
    width = len(body)
    opcode_mask = ((pos + spec.opcode_position_bias) * spec.opcode_multiplier + spec.opcode_offset) % 65535
    encoded = ((opcode + opcode_mask) ^ spec.opcode_xor) ^ ((width * spec.header_width + pos * spec.header_position + spec.header_salt) % 16777216)
    if spec.header_weights == (256, 1, 65536):
        header = bytes([(encoded >> 8) & 255, encoded & 255, (encoded >> 16) & 255])
    else:
        header = encoded.to_bytes(3, 'big')
    return bytes(body) + header if (width + pos + spec.trailer_bias) % 2 else header + bytes(body)


class CommonCodecTests(unittest.TestCase):
    def test_checked_records_under_synthetic_parameter_variations(self):
        rng = random.Random(381)
        for case in range(32):
            spec = replace(_INSTRUCTION,
                header_weights=(256, 1, 65536) if case % 2 else (65536, 256, 1),
                header_width=rng.randrange(1, 65536), header_position=rng.randrange(1, 65536),
                header_salt=rng.randrange(1 << 24), opcode_xor=rng.randrange(65536),
                opcode_position_bias=rng.randrange(65536), opcode_multiplier=rng.randrange(1, 2000),
                opcode_offset=rng.randrange(65536), flag_position_bias=rng.randrange(65536),
                flag_multiplier=rng.randrange(1, 1000), flag_offset=rng.randrange(256),
                field_seed=rng.randrange(65536), field_kind=rng.randrange(1, 1000),
                field_type=rng.randrange(1, 1000), field_value=rng.randrange(1, 1000),
                operand_xor=rng.randrange(65536), operand_offset=rng.randrange(1000),
                rolling_seed=rng.randrange(65536), opcode_checksum=rng.randrange(1, 1000),
                rolling_position=rng.randrange(1, 1000), rolling_flag=rng.randrange(1, 1000),
                tag_factor=rng.randrange(1, 1000), tag_kind=rng.randrange(1, 1000),
                tag_xor=rng.randrange(65536), rolling_factor=rng.randrange(1, 1000),
                rolling_kind=rng.randrange(1, 1000), checksum_string_factor=rng.randrange(1, 1000))
            pos, opcode, order = case + 1, 450 + case, case % 6
            fields = {1: case, 2: (123, case + 1), 3: (456, -case), 4: b'synthetic'}
            raw = encode_instruction(spec, opcode, fields, pos, order)
            self.assertEqual(decode_instruction(raw, pos, spec, Instruction, max_records=64),
                             Instruction(opcode, tuple(sorted(fields.items()))))
            trailer = (len(raw) - 3 + pos + spec.trailer_bias) % 2 == 1
            bad = bytearray(raw); bad[(0 if trailer else 3) + 1] ^= 1
            with self.assertRaises(Unsupported):
                decode_instruction(bytes(bad), pos, spec, Instruction, max_records=64)
            mask = replace(_MASK, y_factor=case + 1, y_offset=case * 77,
                           index_factor=case + 13, variant_offset=case * 3)
            key = b'synthetic-key'
            self.assertEqual(unmask_record(unmask_record(raw, key, pos, mask), key, pos, mask), raw)

    def test_invalid_alphabet_rejected(self):
        for alphabet in (b'', b'a' * 91, bytes(range(90)), bytes(range(92))):
            with self.assertRaises(Unsupported):
                decode_base91(b'hi', alphabet, max_size=1024)


if __name__ == '__main__':
    unittest.main()
