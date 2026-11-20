"""Synthetic, static-only tests for the conservative symbolic call block."""
import unittest

from test_v11_final_candidate import encode_fixture, fixture_window, op
from v11_final_candidate import _decode_string, _find_calls
from v11_final_lift import lift_block
from v11_final_static import Unsupported


def constants_for(*values):
    return tuple(((4, v),) for v in values)


def constant(index):
    return (1646, (index + 11275) ^ 23564)


def varint(value):
    out = bytearray()
    while value >= 128:
        out.append((value & 127) | 128)
        value >>= 7
    out.append(value)
    return bytes(out)


def closure(register, identifier=100, token=900):
    descriptor = varint((identifier + 57) * 2) + b'\x00' + varint(token ^ 6398)
    return op(11755, {1: register, 4: descriptor})


def alternate_block():
    # Unlike the original sample, use different registers, one decoder call,
    # and a plaintext argument.
    key = b'a synthetic key'
    values = constants_for(encode_fixture(b'emit', key, 17), key, b'synthetic')
    nop = op(10581)
    operations = [
        op(13889, {1: 12, 3: (12176, 9)}),
        op(13889, {1: 13, 3: (12176, 2)}),
        op(30719, {1: 14, 2: constant(2), 3: constant(1), 4: b'\xe8\xdd\x01'}),
        op(25691, children=(op(7636, {1: 15, 3: constant(2)}),
                           op(7616, {1: 16, 3: (17563, 17)}))),
        nop,
        op(11829, {1: 13, 2: (17563, 1), 3: (17563, 3), 4: b'\x01\x07'}),
        op(2527, {1: 12, 3: (12176, 13)}),
        op(13889, {1: 13, 3: constant(3)}),
        op(11829, {1: 12, 2: (17563, 0), 3: (17563, 1), 4: b'\x00\x02'}),
    ]
    return operations, values


class LiftTests(unittest.TestCase):
    def test_original_shape_with_synthetic_strings(self):
        values = [b''] * 15
        values[11] = encode_fixture(b'notify', b'key1', 9)
        values[12] = b'key1'
        values[13] = encode_fixture(b'different argument', b'key2', 42)
        values[14] = b'key2'
        self.assertEqual(lift_block(fixture_window(), 0, 1, constants_for(*values), _decode_string),
                         (b'notify', b'different argument'))

    def test_different_registers_and_fused_sequence(self):
        operations, values = alternate_block()
        self.assertEqual(lift_block(operations, 0, 2, values, _decode_string), (b'emit', b'synthetic'))
        for index, replacement in [(2, op(999)), (3, op(25691)),
                                   (5, op(11829, {1: 13, 2: (17563, 1), 3: (17563, -1), 4: b'\x00\x07'})),
                                   (8, op(11829, {1: 12, 2: (17563, 1), 3: (17563, 1), 4: b'\x00\x02'}))]:
            altered = operations.copy()
            altered[index] = replacement
            with self.subTest(index=index), self.assertRaises(Unsupported):
                lift_block(altered, 0, 2, values, _decode_string)

    def test_scanner_accepts_different_supported_block_and_fails_closed(self):
        operations, values = alternate_block()
        verified = {(100, 900)}
        program = [closure(2)] + operations
        self.assertEqual(_find_calls(program, values, verified), (b'emit', b'synthetic'))
        # Another closure identity is not enough, nor is an overwritten register.
        with self.assertRaises(Unsupported):
            _find_calls(program, values, {(101, 900)})
        with self.assertRaises(Unsupported):
            _find_calls([closure(2), op(13889, {1: 2, 3: (17563, 7)})] + operations, values, verified)
        with self.assertRaises(Unsupported):
            _find_calls(program + [closure(2)] + operations, values, verified)
        broken = program.copy()
        broken[3] = op(999)
        with self.assertRaises(Unsupported):
            _find_calls(broken, values, verified)
        with self.assertRaises(Unsupported):
            _find_calls(program + [op(10581)] * 513, values, verified)

    def test_no_decoder_call_is_not_a_candidate(self):
        operations = [op(2527, {1: 4, 3: constant(1)}),
                      op(13889, {1: 5, 3: constant(2)}),
                      op(11829, {1: 4, 2: (17563, 0), 3: (17563, 1), 4: b'\x00\x02'})]
        with self.assertRaises(Unsupported):
            lift_block(operations, 0, 1, constants_for(b'name', b'value'), _decode_string)

    def test_fused_selector_and_ambiguous_values_reject(self):
        window = fixture_window()
        values = [b''] * 15
        values[11] = encode_fixture(b'a', b'k', 9)
        values[12] = b'k'
        values[13] = encode_fixture(b'b', b'q', 42)
        values[14] = b'q'
        candidates = list(constants_for(*values))
        candidates[11] = ((4, values[11]), (4, b'other'))
        with self.assertRaises(Unsupported):
            lift_block(window, 0, 1, candidates, _decode_string)
        altered = window.copy()
        altered[2] = op(25691, children=(op(7636, {1: 7, 3: constant(12)}),))
        with self.assertRaises(Unsupported):
            lift_block(altered, 0, 1, constants_for(*values), _decode_string)


if __name__ == '__main__':
    unittest.main()
