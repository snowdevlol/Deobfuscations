"""Static-only V1.7 wire-candidate tests; no submitted Lua is executed."""
import hashlib
import json
import os
from pathlib import Path
import random
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules.v17_inspect import wrapper_spans, decode_wire, extract_wire, inspect, literal_bytes, MAX_INPUT
from test_reconstruction import abc, chunk_bytes


def lua_literal(data):
    return b''.join(('\\%03d' % x).encode('ascii') for x in data)


def encode_wire(data, alphabet):
    base = len(alphabet)
    def number(n):
        output = []
        while True:
            output.append(alphabet[n % base]); n //= base
            if not n: return bytes(reversed(output))
    return b'\n'.join(number(n) for n in data)


class WirePrimitivesTests(unittest.TestCase):
    def test_decimal_escapes(self):
        self.assertEqual(literal_bytes(b'abc\\0\\255\\0019'), b'abc\x00\xff\x019')
        for value in (b'\\', b'\\x41', b'\\256', b'\\n'):
            with self.subTest(value=value), self.assertRaises(ValueError): literal_bytes(value)

    def test_randomized_alphabets_are_decoded_without_opcode_guessing(self):
        value = bytes(range(256))
        for seed in range(40):
            alphabet = list(range(64))
            alphabet.remove(10); alphabet.append(120)
            random.Random(seed).shuffle(alphabet)
            alphabet = bytes(alphabet)
            self.assertEqual(decode_wire(encode_wire(value, alphabet), alphabet), value)
        for encoded, alphabet in ((b'1', b'11'), (b'2', b'01'), (b'1', b'\n1'),
                                  (b'111111111', b'01'), (b'111111111', b'0'), (b'', b'01')):
            with self.subTest(encoded=encoded, alphabet=alphabet), self.assertRaises(ValueError): decode_wire(encoded, alphabet)
        self.assertRaises(ValueError, decode_wire, b'111111111', b'01')
        self.assertRaises(ValueError, decode_wire, b'100000000', b'01')

    @unittest.skipUnless(hasattr(os, 'mkfifo') and hasattr(os, 'O_NONBLOCK'), 'named pipes are not available')
    def test_cli_rejects_fifo_without_blocking(self):
        cli = Path(__file__).resolve().parents[1] / 'tools/inspect_v17.py'
        with tempfile.TemporaryDirectory() as temp:
            fifo = Path(temp) / 'input.fifo'
            os.mkfifo(fifo)
            result = subprocess.run([sys.executable, str(cli), str(fifo)], capture_output=True, timeout=5)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(result.stdout, b'')

    def test_rejects_unknown_or_oversized_wrapper(self):
        for data in (b'', b'return 1', b'A' * (MAX_INPUT + 1), b"vmCreate(decoder('0','01'), getfenv and getfenv(0) or _ENV)()"):
            with self.subTest(size=len(data)), self.assertRaises(ValueError): extract_wire(data)


@unittest.skipUnless(os.environ.get('HERCULES_V17_SAMPLE'), 'optional pinned sanitized sample not configured')
class SampleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sample = Path(os.environ['HERCULES_V17_SAMPLE']).read_bytes()
        if hashlib.sha256(cls.sample).hexdigest() != '26b7e32ebf3c0c506dc6544ff33ac9f30d829389356f9790e1ead39ddbdf128a':
            raise AssertionError('input does not match the pinned sample')

    def test_matches_independent_wire_and_preserves_numeric_opcodes(self):
        report = inspect(self.sample)
        self.assertEqual(report['wire_sha256'], 'bb0b467b39071549e89be80fcc4595e567d05f64ddbeff9b45f7d5572791db96')
        self.assertEqual(report['wire_bytes'], 246)
        p = report['prototypes'][0]
        self.assertEqual(len(report['prototypes']), 1)
        self.assertEqual([i['opcode_number'] for i in p['instructions']], [5,6,1,28,6,23,22,30,5,1,28,30])
        self.assertEqual([c.get('base64') for c in p['constants']], ['ZGVidWc=', 'Z2V0aW5mbw==', None, 'Y3VycmVudGxpbmU=', 'cHJpbnQ=', 'Yg=='])
        self.assertEqual(p['constants'][2], {'type':'number','value':1.0})
        self.assertNotIn('opcode_name', json.dumps(report))
        self.assertIn('original source are not established', report['notice'])

    def test_payloads_and_shuffled_alphabets_do_not_change_wrapper_identity(self):
        a,b,c,d = wrapper_spans(self.sample)
        original_alphabet = literal_bytes(self.sample[c:d])
        # Only hand-built wire records, not external programs, are encoded.
        wire = chunk_bytes([abc('LOADBOOL', a=0, b=1), abc('RETURN', a=0, b=2)], stack=1)
        for seed in range(12):
            alphabet = list(original_alphabet); random.Random(seed).shuffle(alphabet); alphabet = bytes(alphabet)
            encoded = lua_literal(encode_wire(wire, alphabet))
            variant = self.sample[:a] + encoded + self.sample[b:c] + lua_literal(alphabet) + self.sample[d:]
            self.assertEqual(extract_wire(variant), wire)
            self.assertEqual(len(inspect(variant)['prototypes'][0]['instructions']), 2)

    def test_unknown_opcode_is_not_remapped_or_called_valid_source(self):
        a,b,c,d = wrapper_spans(self.sample)
        alphabet = literal_bytes(self.sample[c:d])
        wire = bytearray(chunk_bytes([abc('LOADBOOL', a=0, b=1), abc('RETURN', a=0, b=2)], stack=1))
        wire[11] = 200
        variant = self.sample[:a] + lua_literal(encode_wire(wire, alphabet)) + self.sample[b:]
        report = inspect(variant)
        self.assertEqual(report['prototypes'][0]['instructions'][0]['opcode_number'], 200)
        self.assertNotIn('opcode_name', json.dumps(report))
        self.assertEqual(report['format'], 'hercules-v17-sanitized-wire-candidate')

    def test_truncated_wire_is_not_reported(self):
        a,b,c,d = wrapper_spans(self.sample)
        alphabet = literal_bytes(self.sample[c:d])
        wire = chunk_bytes([abc('RETURN', a=0, b=1)], stack=1)
        for data in (wire[:-1], wire + b'\0'):
            variant = self.sample[:a] + lua_literal(encode_wire(data, alphabet)) + self.sample[b:]
            with self.assertRaises(ValueError): inspect(variant)

    def test_changed_vm_and_trailing_executable_code_are_not_interpreted(self):
        # The opcode dispatch must not be classified using a fixed mapping when
        # the input changes it, including a hypothetical randomized VM.
        for data in (self.sample.replace(b'opcode == 1 then', b'opcode == 2 then', 1),
                     self.sample + b'\nprint("extra")\n', self.sample.replace(b'charsetLen + charMap', b'charsetLen - charMap', 1)):
            self.assertNotEqual(data, self.sample)
            with self.assertRaises(ValueError): inspect(data)
        cli = Path(__file__).resolve().parents[1] / 'tools/inspect_v17.py'
        with tempfile.TemporaryDirectory() as temp:
            bad = Path(temp) / 'bad.lua'; bad.write_bytes(self.sample.replace(b'opcode == 1 then', b'opcode == 2 then', 1))
            result = subprocess.run([sys.executable, str(cli), str(bad)], capture_output=True, timeout=5)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(result.stdout, b'')
            self.assertNotIn(b'print', result.stderr)

if __name__ == '__main__': unittest.main()
