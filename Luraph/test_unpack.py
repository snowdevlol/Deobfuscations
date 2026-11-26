import base64
import hashlib
import lzma
import unittest

from unpack_147 import Unsupported, decode_words, unpack, MAX_PART


def encode(data):
    filters = [{'id': lzma.FILTER_LZMA1, 'dict_size': 8 * 1024 * 1024, 'lc': 3, 'lp': 0, 'pb': 0}]
    compressed = lzma.compress(data, format=lzma.FORMAT_RAW, filters=filters)
    compressed += b'\0' * (-len(compressed) % 4)
    result = bytearray(b'LPH!')
    for i in range(0, len(compressed), 4):
        value = int.from_bytes(compressed[i:i+4], 'little')
        digits = bytearray(5)
        for j in range(4, -1, -1):
            digits[j] = value % 85 + 33
            value //= 85
        result.extend(digits)
    return bytes(result)


def wrapper(vm, data):
    return (b'-- This file was protected using Luraph Obfuscator v14.7 [https://lura.ph/]\n'
            b'-- Luraph decompression error:\n' + b'[==[' + encode(vm) + b']==] [=[' + encode(data) + b']=]')


class Tests(unittest.TestCase):
    def test_roundtrip(self):
        vm = b'local J=...;return J'
        data = b'\0fake VM bytes\xff'
        output, digest, size = unpack(wrapper(vm, data))
        self.assertIn(vm, output)
        self.assertIn(base64.b64encode(data), output)
        self.assertEqual(digest, hashlib.sha256(data).hexdigest())
        self.assertEqual(size, len(data))
        self.assertIn(b'NOT original source', output)

    def test_bad_data_and_version(self):
        for value in [b'', b'LPH!abc', b'LPH!~~~~~', b'LPH!uuuuu']:
            with self.assertRaises(Unsupported): decode_words(value)
        valid = wrapper(b'local x=1;return x', b'data')
        for value in [valid.replace(b'v14.7', b'v14.2'), valid.replace(b'LPH!', b'BAD!', 1), valid[:-5]]:
            with self.assertRaises(Unsupported): unpack(value)

    def test_expansion_limit(self):
        with self.assertRaises(Unsupported): unpack(wrapper(b'local x=1;return x', b'a' * (MAX_PART + 1)))


if __name__ == '__main__': unittest.main()
