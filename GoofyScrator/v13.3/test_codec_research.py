"""Synthetic round-trip tests for experimental data codecs; no sample data."""
import unittest

from codec_research import (decode_bootstrap_stream, decode_constant_bytes, derive_contexts,
                            decode_descriptor, decode_lazy_bytes, decode_stage_transport)
from inspect_v13 import Unsupported
from test_inspect_v13 import number


IDENTITY = bytes(range(256))
ALPHABET = bytes(range(33, 118))


def encode_transport(data, alphabet=ALPHABET):
    inverse = {((i - 72) * 29) % 85: b for i, b in enumerate(alphabet)}
    output = bytearray()
    for offset in range(0, len(data), 4):
        group = data[offset:offset + 4]
        value = sum(byte * 256 ** i for i, byte in enumerate(group))
        digits = [0] * (len(group) + 1)
        for i in range(len(digits) - 1, -1, -1):
            digits[i] = value % 85
            value //= 85
        for digit in digits:
            output.append(inverse[(digit + len(output) * 25) % 85])
    return bytes(output)


def encode_constant(data, seed, codec):
    output = bytearray()
    for i, byte in enumerate(data, 1):
        if codec == 1:
            seed = (seed * 277 + 142 + (i % 251) * ((i % 251) + 13)) % 65521
            value = (byte % 16) * 16 + byte // 16
            value += (seed + seed // 16 * 13 + 142) % 256
        elif codec == 2:
            seed = ((seed + i) * 463 + 149) % 65521
            value = byte + seed % 256
        else:
            seed = (seed * 211 + 25 + (i % 251) * ((i % 251) + 9)) % 65521
            rotated = (byte % 4) * 64 + byte // 4
            value = rotated * pow(179, -1, 256) + seed % 256
        output.append(value % 256)
    return bytes(output)


def encode_descriptor(values, slot, context, seed_words):
    state = [(seed_words[j] + slot * (180 + j) + context * factor) % 65521
             for j, factor in enumerate((45, 117, 235, 226))]
    encoded = bytearray()
    # Serialized array is stored in reverse order by the Lua decoder.
    for i, target in enumerate(b''.join(number(v) for v in reversed(values)), 1):
        index = i % 4
        key = (state[index] + state[(index + 1) % 4] * 20) % 65521
        key = (key * 173 + 192 + (i % 251) * ((i % 251) + 13)) % 65521
        state[index] = key
        unrotated = (target % 2) * 128 + target // 2
        encoded.append((unrotated * pow(25, -1, 256) + key % 256) % 256)
    return bytes(encoded)


class CodecResearchTests(unittest.TestCase):
    def test_transport_round_trips_and_rejects_bad_ranges(self):
        for size in range(1, 32):
            data = bytes((i * 53 + 17) % 256 for i in range(size))
            encoded = encode_transport(data)
            self.assertEqual(decode_stage_transport(encoded, ALPHABET, 1, len(encoded)), data)
        for encoded, length in ((b'!', 1), (b'\xff\xff', 2)):
            with self.assertRaises(Unsupported):
                decode_stage_transport(encoded, ALPHABET, 1, length)

    def test_reference_contexts_and_invalid_graphs(self):
        slots, refs = [7, 3, 7], {2: [1, 3], 3: [1]}
        found = derive_contexts(slots, refs, {7})
        self.assertEqual(found[1], (1*17 + 7*31 + 2*131 + 3*17 + 7 + 2*13 + 3*131 + 7*17 + 7 + 13) % 65521)
        self.assertEqual(found[3], (3*17 + 7*31 + 2*131 + 3*17 + 2*7 + 2*13) % 65521)
        self.assertEqual(found, derive_contexts(slots, {3: [1], 2: [1, 3]}, {7}))
        with self.assertRaises(Unsupported):
            derive_contexts(slots, {2: [4]}, {7})

    def test_context_bound_descriptor_and_checksum(self):
        slot, context, words = 17, 91, [10, 20, 30, 40]
        start, seed, length, flag = 7, 64, 4, 5
        raw_seed = (seed - context * 197) % 65521
        check = (start + length * 17 + seed * 31 + slot + flag * 43 + context * 13) % 16381
        values = [start, raw_seed, length, check, flag]
        ciphertext = encode_descriptor(values, slot, context, words)
        prefix = bytes([143]) + number(5)
        self.assertEqual(decode_descriptor(ciphertext, slot, context, words, IDENTITY, prefix),
                         {'start': start, 'seed': seed, 'length': length, 'mode': 1, 'codec': 2})
        with self.assertRaises(Unsupported):
            decode_descriptor(ciphertext, slot, context + 1, words, IDENTITY, prefix)

    def test_three_constant_codecs(self):
        data = bytes((i * 73 + 4) % 256 for i in range(101))
        for codec in (1, 2, 3):
            with self.subTest(codec=codec):
                encrypted = encode_constant(data, 456, codec)
                self.assertEqual(decode_constant_bytes(encrypted, IDENTITY, 456, codec), data)
        with self.assertRaises(Unsupported):
            decode_constant_bytes(data, IDENTITY, 0, 4)

    def test_bootstrap_transform_round_trip(self):
        data = bytes((i * 17) % 256 for i in range(100))
        state, encoded = 99, bytearray()
        for i, byte in enumerate(data, 1):
            state = (state * 331 + 212 + (i % 251) * ((i % 251) + 22)) % 65521
            encoded.append((byte + (state + state // 256) % 256) % 256)
        result, final_state = decode_bootstrap_stream(bytes(encoded), IDENTITY, 99)
        self.assertEqual(result, data)
        self.assertEqual(final_state, state)

    def test_lazy_codec_round_trip(self):
        data, seed, keys = bytes((i * 19) % 256 for i in range(100)), 200, [1, 2, 3, 4]
        state = [(keys[j] + seed * (19 + j)) % 65521 for j in range(4)]
        encoded = bytearray()
        for i, byte in enumerate(data, 1):
            index = i % 4
            key = (state[index] + state[(index + 1) % 4] * 6) % 65521
            key = (key * 419 + 45 + i * 21) % 65521
            state[index] = key
            unrotated = (byte % 64) * 4 + byte // 64
            encoded.append((unrotated * pow(21, -1, 256) + (key + key // 16 * 21 + 45) % 256) % 256)
        self.assertEqual(decode_lazy_bytes(bytes(encoded), IDENTITY, seed, keys), data)


if __name__ == '__main__':
    unittest.main()
