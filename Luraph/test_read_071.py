import math
import struct
from dataclasses import replace
import unittest
from pathlib import Path

from read_071 import Reader, ProtoRef, ArrayRef, constant, decode_prefix, decode_first_instruction, decode_first_prototype, decode_program, follow_unconditional_jumps, trace_root_prefix, _decode_instruction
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
        proto = decode_first_prototype(vm, data)
        self.assertEqual((proto.instruction_count, len(proto.instructions), proto.trailing_value, proto.end_offset), (51, 51, 0, 7442))
        # Header is followed by the four varints of the first instruction.
        self.assertEqual(data[7148:7158].hex(), '001ac816af01018d0301')
        self.assertEqual((proto.instructions[1].opcode, proto.instructions[1].candidate_fields),
                         (112, ((4, 1021), (5, 15), (7, 0), (8, 109))))
        self.assertEqual((proto.instructions[6].opcode, proto.instructions[6].candidate_fields[-1]), (112, (8, b'\x06')))
        self.assertEqual((proto.instructions[8].opcode, proto.instructions[8].candidate_fields),
                         (25, ((4, 15), (5, 45), (7, 15))))
        ins = decode_first_instruction(vm, data)
        self.assertEqual((ins.prototype_field_3, ins.prototype_field_1, ins.instruction_count), (0, 26, 51))
        self.assertEqual((ins.opcode, ins.encoded_operands, ins.candidate_fields, ins.end_offset),
                         (175, ((0, 1), (49, 5), (0, 1)), ((4, 50), (5, 0), (7, 0)), 7158))
        program = decode_program(vm, data)
        self.assertEqual((len(program.prototypes), sum(p.instruction_count for p in program.prototypes),
                          program.root_index, program.remaining_offset, program.remaining_bytes),
                         (173, 15496, 149, 97466, 5329))
        refs = [(i + 1, instruction.pc, value.index)
                for i, proto in enumerate(program.prototypes) for instruction in proto.instructions
                for _, value in instruction.candidate_fields if isinstance(value, ProtoRef)]
        self.assertEqual(len(refs), 172)
        self.assertEqual(refs[0], (8, 41, 158))
        self.assertEqual(program.prototypes[5].descriptors, ((0, 2), (3, 1), (1, 1)))
        root = program.prototypes[program.root_index - 1]
        self.assertEqual(root.instruction_count, 684)
        self.assertEqual((root.instructions[0].opcode, dict(root.instructions[0].candidate_fields)[4]), (175, 473))
        self.assertEqual((root.instructions[473].opcode, dict(root.instructions[473].candidate_fields)[4]), (175, 216))
        self.assertEqual(root.instructions[216].opcode, 32)
        trace = trace_root_prefix(program)
        self.assertEqual([step.pc for step in trace.steps], [1, 474, 217, 218, 219])
        self.assertEqual((trace.stopped_at, trace.reason), (220, 'unmodeled opcode'))
        self.assertEqual(dict(trace.registers), {18:ArrayRef(10), 23:ArrayRef(4), 24:ArrayRef(5)})
        self.assertEqual((trace_root_prefix(program, 2).stopped_at, trace_root_prefix(program, 2).reason), (217, 'limit'))
        with self.assertRaises(Unsupported): trace_root_prefix(program, 0)
        self.assertEqual(follow_unconditional_jumps(program), ((1, 474, 217), 'non-jump opcode'))
        self.assertEqual(follow_unconditional_jumps(program, 1), ((1,), 'limit'))
        root_cycle = replace(root, instructions=(replace(root.instructions[0], candidate_fields=((4, 0),)),) + root.instructions[1:])
        forest = list(program.prototypes); forest[program.root_index - 1] = root_cycle
        self.assertEqual(follow_unconditional_jumps(replace(program, prototypes=tuple(forest))), ((1,), 'cycle'))
        self.assertEqual(trace_root_prefix(replace(program, prototypes=tuple(forest))).reason, 'revisited pc')
        root_bad = replace(root, instructions=(replace(root.instructions[0], candidate_fields=((4, 9999),)),) + root.instructions[1:])
        forest[program.root_index - 1] = root_bad
        self.assertEqual(follow_unconditional_jumps(replace(program, prototypes=tuple(forest))), ((1,), 'outside prototype'))
        self.assertEqual(trace_root_prefix(replace(program, prototypes=tuple(forest))).reason, 'outside prototype')
        with self.assertRaises(Unsupported): follow_unconditional_jumps(program, 0)
        with self.assertRaises(Unsupported): decode_prefix(vm + b' ', data)
        with self.assertRaises(Unsupported): decode_prefix(vm, data[:-1])

    def test_instruction_tags(self):
        def encode(value):
            out = bytearray()
            while value >= 128:
                out.append((value & 127) | 128)
                value >>= 7
            return bytes(out + bytes([value]))
        def instruction(first, second, third):
            return _decode_instruction(Reader(b''.join(map(encode, (25, first, second, third)))), 10, (42, b'abc'))
        # Each tag applies to a different sample-local proto slot.
        self.assertEqual(dict(instruction(3 * 8, 4 * 8 + 5, 2 * 8 + 3).candidate_fields), {4:14, 5:7, 7:2})
        self.assertEqual(dict(instruction(1 * 8 + 4, 2 * 8 + 4, 1 * 8 + 4).candidate_fields),
                         {4:2, 5:1, 7:1, 8:b'abc', 9:42, 11:42})
        with self.assertRaisesRegex(Unsupported, 'deferred'):
            instruction(6, 1, 1)
        reference = _decode_instruction(Reader(b''.join(map(encode, (25, 1, 2 * 8 + 6, 1)))), 10, (42,), 3)
        self.assertEqual(dict(reference.candidate_fields)[4], ProtoRef(2))
        with self.assertRaisesRegex(Unsupported, 'prototype operand index'):
            _decode_instruction(Reader(b''.join(map(encode, (25, 1, 4 * 8 + 6, 1)))), 10, (42,), 3)
        with self.assertRaisesRegex(Unsupported, 'constant operand index'):
            instruction(4, 1, 1)
        with self.assertRaisesRegex(Unsupported, 'truncated'):
            _decode_instruction(Reader(b'\x19\x01'), 1, ())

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
