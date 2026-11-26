import math
import struct
import unittest
from pathlib import Path

from read_071 import Reader, constant, decode_prefix, decode_first_instruction
from unpack_147 import Unsupported, extract_parts


class PrefixTests(unittest.TestCase):
    def test_real_sample_pool_and_first_instruction(self):
        sample = Path(__file__).with_name('attachments') / 'protected.lua'
        vm, data, mode = extract_parts(sample.read_bytes())
        self.assertEqual(mode, 'partial_vm')
        prefix = decode_prefix(vm, data)
        self.assertEqual((len(prefix.constants), prefix.pool_end, prefix.candidate_proto_count,
                          prefix.prototype_data_offset), (1238, 7145, 173, 7148))
        self.assertEqual(prefix.constants[:5], (10, 79, 44, 22, 87))
        self.assertEqual(prefix.constants[170], b'unpack')
        self.assertEqual(prefix.constants[549], b'loadstring')
        self.assertEqual(prefix.constants[1142], b'setfenv')
        ins = decode_first_instruction(vm, data)
        self.assertEqual((ins.prototype_field_3, ins.prototype_field_1, ins.instruction_count), (0, 26, 51))
        self.assertEqual((ins.opcode, ins.encoded_operands, ins.candidate_fields, ins.end_offset),
                         (175, ((0, 1), (49, 5), (0, 1)), ((4, 1), (5, 0), (7, 0)), 7158))
        with self.assertRaises(Unsupported): decode_prefix(vm + b' ', data)
        with self.assertRaises(Unsupported): decode_prefix(vm, data[:-1])

    def test_varint_limits_and_truncation(self):
        self.assertEqual(Reader(b'\xc4\x89\x02').varint(), 33988)
        for data in (b'', b'\x80', b'\xff' * 8, b'\xff' * 7 + b'\x7f'):
            with self.assertRaises(Unsupported): Reader(data).varint()
        with self.assertRaises(Unsupported): Reader(b'\x02x').string()

    def test_constant_tag_boundaries(self):
        cases = [
            (32, struct.pack('<f', 1.5), 1.5),
            (33, struct.pack('<h', -120), -120),
            (60, struct.pack('<h', 24), 24),
            (61, b'', True),
            (62, struct.pack('<I', 0xFEDCBA98), 0xFEDCBA98),
            (63, b'\x07', -7),
            (82, b'\x03abc', b'abc'),
            (106, b'\x07', -7),
            (107, b'\x07', 7),
            (120, b'', False),
            (121, struct.pack('<Ii', 7, -1), -4294967289.0),
            (134, struct.pack('<i', -1234), -1234),
            (156, struct.pack('<H', 65530), 65530),
            (255, struct.pack('<d', 1.25), 1.25),
        ]
        for tag, raw, expected in cases:
            with self.subTest(tag=tag):
                reader = Reader(raw)
                self.assertEqual(constant(reader, tag), expected)
                self.assertEqual(reader.offset, len(raw))
        self.assertTrue(math.copysign(1, constant(Reader(b'\x00'), 63)) < 0)
        with self.assertRaises(Unsupported): constant(Reader(b''), 256)
        with self.assertRaises(Unsupported): constant(Reader(b'\x01'), 82)


if __name__ == '__main__':
    unittest.main()
