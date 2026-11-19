"""Synthetic tests; optional external sample is never copied or logged."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from inspect_v13 import (DataReader, MAX_INPUT, Unsupported, decode_descriptor, decode_layer,
                         decode_transport, inspect, inspect_constants, inspect_vm_graph)


def number(value):
    # Independent encoding of the K unsigned integer format, for test fixtures.
    digits = []
    while True:
        digits.append(value % 64)
        value //= 64
        if not value:
            break
    digits.reverse()
    out = bytearray()
    for i, digit in enumerate(digits):
        digit = (digit * pow(31, -1, 64) + 53) % 64
        out.append(digit + (64 if i == len(digits) - 1 else 0))
    return bytes(out)


def synthetic_descriptor(values, slot):
    # Encode independently with an identity byte map; no sample data involved.
    state = [(base + slot * factor) % 65521 for base, factor in
             zip((2231, 29146, 31199, 46381), (141, 142, 143, 144))]
    payload = b''.join(number(v) for v in reversed(values))
    out = bytearray()
    for index, value in enumerate(payload, 1):
        current = index % 4
        key = (state[current] + state[(current + 1) % 4] * 23) % 65521
        key = (key * 331 + 145 + (index % 251) * (index % 251 + 3)) % 65521
        state[current] = key
        out.append((key % 256 - value * pow(217, -1, 256)) % 256)
    return bytes(out)


class StaticDecoderTests(unittest.TestCase):
    def test_serialized_values_and_bounds(self):
        # A synthetic map whose byte-string key has an integer array value.
        data = bytes([182]) + number(1) + bytes([143]) + number(2) + number(2) + number(1) + bytes([138]) + number(1) + b'k'
        reader = DataReader(data)
        self.assertEqual(reader.read(), {b'k': [1, 2]})
        self.assertEqual(reader.total, 3)
        for data in (b'', b'\xe8', b'\x8a' + number(3) + b'a', b'\xff', bytes([143]) + number(100001)):
            with self.subTest(size=len(data)):
                with self.assertRaises(Unsupported):
                    DataReader(data).read()
        with self.assertRaises(Unsupported):
            DataReader(bytes([186, 186])).read()

    def test_one_byte_decoder_and_invalid_alphabet(self):
        alphabet = bytes(range(33, 118))
        lookup = {((i - 6) * 6) % 85: byte for i, byte in enumerate(alphabet)}
        # Choose a seed whose encoded value fits in a one-byte W input. The
        # decoded byte is the string tag; deleting it yields an empty string.
        for seed in range(100):
            updated = (seed * 173 + seed // 25 + 104 + 18) % 65521
            raw = (updated + updated // 256 - 53 * pow(217, -1, 256)) % 256
            if raw in lookup:
                break
        else:
            self.fail('synthetic seed not found')
        self.assertEqual(decode_layer(bytes([lookup[raw]]), alphabet, bytes(range(256)), seed, 1, 1), b'')
        with self.assertRaises(Unsupported):
            decode_layer(b'?', b'x' * 85, bytes(range(256)), 0, 1, 1)
        with self.assertRaises(Unsupported):
            decode_layer(b'?', alphabet, bytes(range(256)), 2**53 - 1, 1, 1)
        with self.assertRaises(Unsupported):
            decode_layer(b'?', alphabet, bytes(range(256)), 0, 2, 1)

    def test_transport_is_bounded_and_validates_its_alphabet(self):
        alphabet = bytes(range(33, 118))
        self.assertEqual(len(decode_transport(alphabet[:3], alphabet, 3, 1)), 2)
        for encoded, length, start in ((b'?', 2, 1), (b'\xff', 1, 1), (b'?', 1, 0), (b'?', -1, 1)):
            with self.assertRaises(Unsupported):
                decode_transport(encoded, alphabet, length, start)

    def test_descriptor_and_static_constant_types(self):
        alphabet = bytes(range(33, 118))
        lookup = {((i - 6) * 6) % 85: byte for i, byte in enumerate(alphabet)}
        for seed in range(100):
            updated = (seed * 173 + seed // 25 + 104 + 18) % 65521
            raw = (updated + updated // 256 - 53 * pow(217, -1, 256)) % 256
            if raw in lookup:
                break
        checksum = (1 + 17 + seed * 31 + 1) % 16381
        values = [seed, 1, 1, checksum, 0]
        prefix = bytes([143]) + number(5)
        encrypted = synthetic_descriptor(values, 1)
        byte_map = bytes(range(256))
        self.assertEqual(decode_descriptor(encrypted, 1, byte_map, prefix), values[:3])
        self.assertEqual(inspect_constants({b'B': [b'\x01' + encrypted]},
                                           bytes([lookup[raw]]), alphabet, byte_map, prefix),
                         {'lazy_string': 1})
        with self.assertRaises(Unsupported):
            decode_descriptor(encrypted, 2, byte_map, prefix)
        with self.assertRaises(Unsupported):
            inspect_constants({b'B': [], b'L': 0}, b'', alphabet, byte_map, prefix)
        with self.assertRaises(Unsupported):
            inspect_constants({b'B': [b'\x04']}, b'', alphabet, byte_map, prefix)

    def test_bootstrap_graph_and_invalid_references(self):
        def example():
            return {b'B': [42, 99, b'x'], b'M': {1: [2], 2: [3], 3: []},
                    b'h': {2: [10], 3: []}, b'v': 7,
                    b's': {7: {b'n': 10, b'G': {
                        10: [1, 27, 20, 0], 20: [2, 189, 0, 0], 30: [3, 189, 0, 0]}}}}
        stats = inspect_vm_graph(example())
        self.assertEqual(stats, {'prototypes': 1, 'blocks': 3, 'edges': 2,
                                 'unreachable_blocks': 1, 'slots': 3, 'referenced_slots': 3})
        root = example()
        root[b's'][7][b'G'][10][2] = 999
        with self.assertRaises(Unsupported):
            inspect_vm_graph(root)
        root = example()
        root[b'M'][2] = [4]
        with self.assertRaises(Unsupported):
            inspect_vm_graph(root)
        root = example()
        root[b's'][7][b'H'] = 0  # truthy in Lua, so this is a native prototype
        with self.assertRaises(Unsupported):
            inspect_vm_graph(root)
        root = example()
        root[b's'][7][b'G'][10][1] = 42
        with self.assertRaises(Unsupported):
            inspect_vm_graph(root)

    def test_unknown_wrappers_fail_closed(self):
        for text in ('return 1', 'return(function() return 1 end)()', 'return ("x"):gsub("x", function() return "x" end)'):
            with self.assertRaises(Unsupported):
                inspect(text)

    def test_cli_never_echoes_untrusted_input_and_writes_no_output(self):
        script = Path(__file__).with_name('inspect_v13.py')
        with tempfile.TemporaryDirectory() as folder:
            sample = Path(folder) / 'input.lua'
            secret = 'PRIVATE_INPUT_SENTINEL_973182'
            sample.write_text('return "' + secret, encoding='ascii')
            result = subprocess.run([sys.executable, str(script), str(sample)], capture_output=True, text=True, timeout=25)
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn(secret, result.stdout + result.stderr)
            self.assertEqual([p.name for p in Path(folder).iterdir()], ['input.lua'])
            sample.write_bytes(b'x' * (MAX_INPUT + 1))
            result = subprocess.run([sys.executable, str(script), str(sample)], capture_output=True, text=True, timeout=25)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('size limit', result.stderr)

    @unittest.skipUnless(os.environ.get('GOOFY_V13_SAMPLE'), 'external sample not provided')
    def test_external_sample_and_decoder_mutation(self):
        source = Path(os.environ['GOOFY_V13_SAMPLE']).read_text(encoding='ascii')
        result = inspect(source)
        self.assertEqual(result['status'], 'inspection_only_not_deobfuscated')
        self.assertGreater(result['decoded_bytes'], 0)
        self.assertGreater(result['serialized_values'], 0)
        self.assertGreater(result['second_stage_transport_bytes'], 0)
        self.assertGreater(result['bootstrap_vm']['prototypes'], 0)
        self.assertGreater(result['bootstrap_vm']['blocks'], 0)
        self.assertGreater(result['constant_types'].get('lazy_string', 0), 0)
        changed_vm = source.replace('X==896110 then c=K(u)', 'X==896111 then c=K(u)', 1)
        self.assertTrue(source != changed_vm, 'bootstrap test expression not found')
        with self.assertRaises(Unsupported):
            inspect(changed_vm)
        changed = source.replace('X*173+g(X/25)', 'X*174+g(X/25)', 1)
        self.assertTrue(source != changed, 'decoder test expression not found')
        with self.assertRaises(Unsupported):
            inspect(changed)


if __name__ == '__main__':
    unittest.main()
