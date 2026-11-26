"""Compare the real worker's static output with a separate Python byte oracle.

Set XHIDER_TEST_EXECUTABLE to a built executable. Never runs Lua input/output.
"""
import base64
import hashlib
import os
from pathlib import Path
import random
import re
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


def expected_report(image):
    cursor = 0
    def read(n):
        nonlocal cursor
        data = image[cursor:cursor+n]
        if len(data) != n:
            raise ValueError('truncated')
        cursor += n
        return int.from_bytes(data, 'little')
    entries = [read(3) for _ in range(read(3))]
    offsets = [read(4) for _ in range(read(3))]
    count = read(3)
    instructions = image[cursor:cursor+count*4]
    assert len(instructions) == count*4
    constant_base = cursor+count*4
    constants = []
    for offset in offsets:
        cursor = constant_base+offset
        kind = read(1)
        if kind == 0:
            length = read(4)
            constants.append('string base64='+base64.b64encode(image[cursor:cursor+length]).decode())
        else:
            length = 8 if kind == 3 else 4
            constants.append(f'type={kind} raw='+image[cursor:cursor+length].hex().upper())
    return entries, instructions, constants


@unittest.skipUnless(os.getenv('XHIDER_TEST_EXECUTABLE'), 'requires a built worker')
class DirectImageTests(unittest.TestCase):
    def check_image(self, source, image):
        with tempfile.TemporaryDirectory() as tmp:
            inp, out = Path(tmp)/'in.lua', Path(tmp)/'out.txt'
            inp.write_bytes(source)
            result = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(b'XHIDER_PARTIAL_IMAGE=1', result.stdout)
            text = out.read_text()
            entries, instructions, constants = expected_report(image)
            self.assertIn('-- Function entry candidates: '+', '.join(map(str, entries)), text)
            for index, constant in enumerate(constants, 1):
                self.assertIn(f'-- constant[{index}] {constant}\n', text)
            rows = re.findall(r'^-- \d{5} ([A-F0-9]{2}) ([A-F0-9]{6})$', text, re.M)
            emitted = bytes.fromhex(''.join(a+b for a,b in rows))
            self.assertEqual(hashlib.sha256(emitted).digest(), hashlib.sha256(instructions).digest())
            self.assertTrue(all(not line or line.startswith('-- ') for line in text.splitlines()))

    def test_public_direct_samples(self):
        for name in ('direct_basic_1.lua','direct_basic_b1.lua'):
            with self.subTest(name=name):
                source = (ROOT/'tests/fixtures'/name).read_bytes()
                match = re.search(rb'\[(=*)\[XHD:(.*?)\]\1\]', source, re.S)
                self.assertIsNotNone(match)
                image = base64.a85decode(match.group(2), ignorechars=b'')
                self.check_image(source, image)

    def test_generated_direct_images(self):
        rng = random.Random(1487)
        for length in range(0, 15):
            # One function, one string, one instruction. Includes zero groups
            # and all ASCII85 trailing group lengths.
            value = bytes(rng.randrange(256) for _ in range(length))
            image = (bytes.fromhex('010000 010000 010000 00000000 010000 00000000 00')
                     + length.to_bytes(4,'little') + value)
            source = b'return [=[XHD:'+base64.a85encode(image)+b']=]'
            with self.subTest(length=length):
                self.check_image(source, image)


if __name__ == '__main__':
    unittest.main()
