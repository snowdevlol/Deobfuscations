"""Synthetic tests for conditional string lifting; no Lua is run."""
import os
from pathlib import Path
import unittest
from unittest import mock

from inspect_v13 import Unsupported
from vm_model import Expr
from string_unwrap_v13 import (CandidateStringDecoder, MAX_WORK, _decoder_reference,
                               _int_constant, decode_candidate, make_candidate_decoder)


def synthetic_encrypt(plain, key, seed, permutation):
    # Inverse written independently of the decryption loop, solely for test data.
    inverse = {value: i for i, value in enumerate(permutation)}
    n, k = len(key), seed % 256
    state = (4465 + seed % 65521 * 121 + n * 17) % 65521
    for i, byte in enumerate(key, 1):
        state = (state * 137 + byte * (i % 7 + 1) + k + i) % 65521
    previous_value = (n + 3 * k + 2) % 256
    previous_cipher = (k + n * 7 + 3) % 256
    backwards = []
    for i, byte in enumerate(plain, 1):
        key_byte = key[(5 * i + k) % n]
        state = ((state + key_byte + previous_cipher) * 213 + k + i * 7 + previous_value * 23) % 65521
        mask = (state + state // 256 + 11 * key_byte + previous_value + previous_cipher * i % 256) % 256
        value = inverse[byte]
        lo, hi = value // 16, value % 16
        raw_lo = (lo + hi * (key_byte % 16) + mask % 16) % 16
        raw_hi = (hi + raw_lo * (key_byte // 16 + 1) + mask // 16) % 16
        raw = 16 * raw_hi + raw_lo
        backwards.append(raw)
        previous_value, previous_cipher = value, raw
    return bytes(reversed(backwards))


def string(value):
    return Expr('constant-string', value)


def number(n):
    return Expr('constant-number', str(n).encode())


class CandidateStringTests(unittest.TestCase):
    def test_decoder_roundtrip_binary_and_empty(self):
        perm = bytes((i * 17 + 31) % 256 for i in range(256))
        for message in (b'', b'synthetic', bytes(range(256))):
            data = synthetic_encrypt(message, b'testkey', 1234, perm)
            self.assertEqual(decode_candidate(data, b'testkey', 1234, perm), message)
        self.assertEqual(decode_candidate(b'abc', b'', 9, perm), b'')
        with self.assertRaises(Unsupported):
            decode_candidate(b'abc', b'k', -1, perm)
        with self.assertRaises(Unsupported):
            decode_candidate(b'abc', b'k', 1, bytes(256))

    def test_only_exact_decoder_calls_are_lifted(self):
        perm = bytes(range(256))
        cipher = synthetic_encrypt(b'hello', b'key', 30, perm)
        decoder = CandidateStringDecoder(perm, {7})
        ref = Expr('cell', 293)
        args = (string(cipher), string(b'key'), Expr('binary', '+', (number(10), number(20))))
        self.assertEqual(decoder.candidate(Expr('call', children=(ref, *args))), b'hello')
        self.assertEqual(decoder.candidate(Expr('call', children=(Expr('closure', 7), ref, *args))), b'hello')
        self.assertIsNone(decoder.candidate(Expr('call', children=(Expr('cell', 294), *args))))
        self.assertIsNone(decoder.candidate(Expr('call', children=(Expr('closure', 8), ref, *args))))
        self.assertIsNone(decoder.candidate(Expr('call', children=(ref, *args[:2], Expr('register', 1)))))
        self.assertIsNone(decoder.candidate(Expr('call', children=(ref, *args, number(1)))))
        decoder.work = MAX_WORK
        self.assertIsNone(decoder.candidate(Expr('call', children=(ref, *args))))

    def test_nested_reference_and_integer_validation(self):
        ref = Expr('cell', 293)
        table = Expr('table', children=(Expr('array-field', children=(ref,)),))
        self.assertTrue(_decoder_reference(Expr('index', children=(table, number(1)))))
        self.assertFalse(_decoder_reference(Expr('index', children=(table, number(2)))))
        self.assertFalse(_decoder_reference(Expr('index', children=(Expr('register', 1), number(1)))))
        self.assertEqual(_int_constant(Expr('binary', '*', (number(3), number(4)))), 12)
        for expr in (Expr('binary', '-', (number(1), number(2))), Expr('register', 1), number(2**53)):
            with self.assertRaises(Unsupported):
                _int_constant(expr)

    def test_fails_closed_for_changed_graph_or_missing_lut(self):
        with mock.patch('string_unwrap_v13.fingerprint_decoder', return_value='changed'):
            self.assertIsNone(make_candidate_decoder({}, None, {}))
        with mock.patch('string_unwrap_v13.fingerprint_decoder', return_value='e9bfad1b05349d3f012aa12517ac2ba0b8107a02be6d4bc7bb4a8d0a0ef3f599'), \
             mock.patch('string_unwrap_v13._unique_decoder_binding', return_value=True):
            self.assertIsNone(make_candidate_decoder({}, None, {}))
            self.assertIsNone(make_candidate_decoder({}, None, {'descriptors': {2692: {'descriptor': {'mode': 0}}}}))

    @unittest.skipUnless(os.environ.get('GOOFY_V13_SAMPLE'), 'private sample not supplied')
    def test_private_sample_conditionally_lifts_and_passes_parse(self):
        from candidate_listing import extract_candidate_data
        from readable_v13 import ConservativeExpressionModel, render_candidate
        from test_readable_v13 import parse
        root, model, records, details = extract_candidate_data(Path(os.environ['GOOFY_V13_SAMPLE']).read_text('ascii'), include_details=True)
        decoder = make_candidate_decoder(root, ConservativeExpressionModel(model, records), details)
        self.assertIsNotNone(decoder)
        self.assertGreater(len(decoder.wrappers), 0)
        output, done, missing = render_candidate(root, model, records, details)
        parse(output)
        self.assertEqual(done + missing, len(root[b's']))
        self.assertLess(output.count('factories['), 300)
        self.assertNotIn('local pc', output)
        self.assertNotIn('factories[12825]', output)
        self.assertIn('unresolved("constant slot 533")', output)
        self.assertIn('unverified candidate lookup table', output)
