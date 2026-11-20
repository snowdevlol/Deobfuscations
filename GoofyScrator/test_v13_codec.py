"""Synthetic tests for data-only V13 research; no Lua is executed."""
import unittest

from v13_codec import Unsupported, decode_transport, decode_typed, read_serialized

ALPHABET = bytes(range(33, 114))


class TransportTests(unittest.TestCase):
    def test_pairs_and_odd_digit(self):
        self.assertEqual(decode_transport(ALPHABET[:2], ALPHABET, 1, 2), b'\x01')
        self.assertEqual(decode_transport(ALPHABET[:1], ALPHABET, 1, 1), b'\x00')
        self.assertEqual(decode_transport(b'zz' + ALPHABET[:2], ALPHABET, 3, 2), b'\x01')
        # First pair uses 12 bits (2511 > 2464); second uses 13 bits.
        self.assertEqual(decode_transport(bytes([ALPHABET[31], ALPHABET[0], ALPHABET[0], ALPHABET[1]]), ALPHABET, 1, 4), bytes([207, 25, 0]))

    def test_typed_transform(self):
        self.assertEqual(decode_typed(ALPHABET[:2], ALPHABET, 0, 1, 2), (78, b''))

    def test_invalid_ranges_and_alphabet(self):
        for args in ((b'!', ALPHABET, 0, 1), (b'!', ALPHABET, 1, 2),
                     (b'!', b'a' * 81, 1, 1), (b'~', ALPHABET, 1, 1)):
            with self.subTest(args=args), self.assertRaises(Unsupported):
                decode_transport(*args)
        with self.assertRaises(Unsupported):
            decode_typed(b'!', ALPHABET, True, 1, 1)


class SerializedTests(unittest.TestCase):
    def test_scalars_arrays_and_maps(self):
        self.assertEqual(read_serialized(bytes([175, 3, 210, 42, 154, 7, 2]) + b'hi'), [42, True, b'hi'])
        self.assertEqual(read_serialized(bytes([87, 3, 0, 127, 128, 1])), [0, 127, 128])
        self.assertEqual(read_serialized(bytes([26, 1, 38, 3])), {3: False})
        self.assertEqual(read_serialized(bytes([117, 1, 210, 5, 7, 1]) + b'k'), {b'k': 5})

    def test_rejects_invalid_inputs(self):
        cases = [b'', bytes([1]), bytes([154, 0]), bytes([7, 3, 97]),
                 bytes([210]) + b'\x80' * 8, bytes([175, 2, 154]),
                 bytes([117, 1, 154, 38]), bytes([26, 2, 154, 1, 38, 1]),
                 bytes([175, 1]) * 66 + bytes([154])]
        for data in cases:
            with self.subTest(data=data[:12]), self.assertRaises(Unsupported):
                read_serialized(data)


if __name__ == '__main__':
    unittest.main()
