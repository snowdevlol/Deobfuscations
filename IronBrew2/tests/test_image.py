# SPDX-License-Identifier: AGPL-3.0-only
import base64
import itertools
import json
from pathlib import Path
import random
import struct
import subprocess
import tempfile
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import image

FIXTURES = ROOT / 'tests' / 'fixtures'


def pack_lzw(data):
    alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    def code(n):
        s = ''
        while n:
            s = alphabet[n % 36] + s
            n //= 36
        s = s or '0'
        return alphabet[len(s)] + s
    dictionary = {bytes([i]): i for i in range(256)}
    current = b''
    codes = []
    for b in data:
        nxt = current + bytes([b])
        if nxt in dictionary:
            current = nxt
        else:
            codes.append(dictionary[current])
            dictionary[nxt] = len(dictionary)
            current = bytes([b])
    if current:
        codes.append(dictionary[current])
    return ''.join(map(code, codes)).encode()


def synthetic(profile):
    """Independent small serializer, including a child and line records."""
    def u32(n): return struct.pack('<I', n)
    def chunk(child=False):
        result = b''
        for step in profile['chunk_steps']:
            if step == 'ParameterCount':
                result += bytes([1 if child else 0])
            elif step == 'Constants':
                if child:
                    result += u32(0)
                else:
                    result += u32(3) + bytes([profile['constant_mapping'][1], 1])
                    result += bytes([profile['constant_mapping'][2]]) + struct.pack('<d', -2.5)
                    result += bytes([profile['constant_mapping'][3]]) + u32(3) + b'\x00\xffA'
            elif step == 'Instructions':
                # ABC and AsBxC, the latter with B = -7.
                words = [] if child else [(0 | 7 << 2 | 258 << 11 | 12 << 20, 13 | 258 << 11),
                                          (3 | 5 << 2 | 9 << 20, 44 | (1048575 - 7) << 11)]
                result += u32(len(words))
                for d1, d2 in words:
                    result += u32(d1 ^ profile['instruction_xor_key1']) + u32(d2 ^ profile['instruction_xor_key2'])
            elif step == 'Functions':
                result += u32(0 if child else 1) + (b'' if child else chunk(True))
            elif step == 'LineInfo' and profile['preserve_line_info']:
                result += u32(0 if child else 2) + (b'' if child else u32(5) + u32(6))
        return result
    return bytes(x ^ profile['primary_xor_key'] for x in chunk())


class ImageTests(unittest.TestCase):
    def test_real_default_upstream_images_match_instrumented_serializer(self):
        for name in ('simple', 'nested', 'control'):
            with self.subTest(name=name):
                source = (FIXTURES / f'{name}.obfuscated.lua').read_bytes()
                blob = image.extract_candidate(source)
                self.assertEqual(blob, (FIXTURES / f'{name}.bin').read_bytes())
                profile = json.loads((FIXTURES / f'{name}.profile.json').read_text())
                result = image.decode_image(blob, profile)
                self.assertEqual(result['parameters'], 0)
                self.assertTrue(result['instructions'])
                self.assertEqual(len(result['functions']), 1 if name == 'nested' else 0)
        result = image.decode_image((FIXTURES / 'simple.bin').read_bytes(), json.loads((FIXTURES / 'simple.profile.json').read_text()))
        self.assertEqual([x['base64'] for x in result['constants'] if x['kind'] == 'string'], ['cHJpbnQ=', 'aGVsbG8='])
        self.assertEqual(result['constants'][0]['little_endian_hex'], struct.pack('<d', 7).hex())

    def test_all_chunk_orders_and_line_info(self):
        steps = ['ParameterCount', 'StringTable', 'Instructions', 'Constants', 'Functions', 'LineInfo']
        for order in itertools.permutations(steps):
            for line_info in (True, False):
                p = dict(primary_xor_key=231, instruction_xor_key1=32, instruction_xor_key2=199,
                         chunk_steps=list(order), constant_mapping=[2, 3, 0, 1], preserve_line_info=line_info)
                chunk = image.decode_image(synthetic(p), p)
                self.assertEqual(chunk['functions'][0]['parameters'], 1)
                self.assertEqual(chunk['constants'][0]['value'], True)
                self.assertEqual(chunk['constants'][1]['little_endian_hex'], struct.pack('<d', -2.5).hex())
                self.assertEqual(base64.b64decode(chunk['constants'][2]['base64']), b'\x00\xffA')
                self.assertEqual((chunk['instructions'][0]['b'], chunk['instructions'][0]['c']), (258, 12))
                self.assertEqual((chunk['instructions'][1]['b'], chunk['instructions'][1]['c']), (-7, 9))
                if line_info:
                    self.assertEqual(chunk['lines'], [5, 6])

    def test_lua_token_limit(self):
        with patch.object(image, 'MAX_TOKENS', 16):
            with self.assertRaisesRegex(image.InvalidImage, 'token limit'):
                image.parse_source(b';' * 20)

    def test_lzw_roundtrip(self):
        r = random.Random(808)
        for data in (b'A', b'ABABABA' * 100, bytes(range(256)) * 3, r.randbytes(4000)):
            self.assertEqual(image.decompress(pack_lzw(data)), data)

    def test_invalid_lzw(self):
        for data in (b'', b'0', b'2Z', b'1!', b'17173', b'200', b'1A2ZZ'):
            with self.subTest(data=data), self.assertRaises(image.InvalidImage):
                image.decompress(data)

    def test_truncated_extra_or_invalid_profiles_fail(self):
        p = json.loads((FIXTURES / 'simple.profile.json').read_text())
        blob = (FIXTURES / 'simple.bin').read_bytes()
        for bad in (blob[:-1], blob + b'\x00'):
            with self.assertRaises(image.InvalidImage): image.decode_image(bad, p)
        for key, value in [('chunk_steps', []), ('constant_mapping', [0, 0, 1, 2]), ('primary_xor_key', True), ('preserve_line_info', 1)]:
            q = dict(p, **{key: value})
            with self.subTest(key=key), self.assertRaises(image.InvalidImage): image.decode_image(blob, q)

    def test_cli_does_not_overwrite_inputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'source.lua'
            original = (FIXTURES / 'simple.obfuscated.lua').read_bytes()
            path.write_bytes(original)
            proc = subprocess.run([sys.executable, str(ROOT / 'image.py'), str(path), '--image', str(path)],
                                  capture_output=True, check=False)
            self.assertNotEqual(proc.returncode, 0)
            self.assertEqual(path.read_bytes(), original)

    def test_extract_rejects_ambiguous_and_wrong_shape(self):
        fn = b'local function d(x) local n=256; for i=1,36 do n=n+1 end; while false do n=n+1 end; return x end; local x=d("17")\n'
        for src in (b'print("hello")', fn + fn):
            with self.subTest(src=src), self.assertRaises(image.InvalidImage): image.extract_candidate(src)
        # Shape is a heuristic only, not proof of the function's semantics.
        self.assertEqual(image.extract_candidate(fn), bytes([7]))


if __name__ == '__main__':
    unittest.main()
