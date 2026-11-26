import base64
import ctypes
import hashlib
import lzma
import io
import json
import zipfile
import unittest

from unpack_147 import Unsupported, decode_words, unpack, make_bundle, MAX_PART


def encode(data):
    filters = [{'id': lzma.FILTER_LZMA1, 'dict_size': 8 * 1024 * 1024, 'lc': 3, 'lp': 0, 'pb': 0}]
    compressed = lzma.compress(data, format=lzma.FORMAT_RAW, filters=filters)
    return pack(compressed)


def pack(compressed):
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
        source = wrapper(vm, data)
        output, digest, size, mode = unpack(source)
        self.assertIn(vm, output)
        self.assertIn(base64.b64encode(data), output)
        self.assertEqual(digest, hashlib.sha256(data).hexdigest())
        self.assertEqual(size, len(data))
        self.assertEqual(mode, 'partial_vm')
        self.assertIn(source, output)
        self.assertIn(b'NOT original source', output)

    def test_bundle_files_and_hashes(self):
        vm = b'local J=...;return J'
        data = b'vm bytes with a link: https://example.com/'
        source = wrapper(vm, data)
        result, digest, length, mode = make_bundle(source)
        self.assertEqual(mode, 'partial_vm')
        with zipfile.ZipFile(io.BytesIO(result)) as bundle:
            self.assertEqual(bundle.testzip(), None)
            self.assertEqual(set(bundle.namelist()), {'README.json', 'original-wrapper.txt', 'vm-implementation.txt', 'vm-data.bin'})
            self.assertEqual(bundle.read('original-wrapper.txt'), source)
            self.assertEqual(bundle.read('vm-implementation.txt'), vm)
            self.assertEqual(bundle.read('vm-data.bin'), data)
            manifest = json.loads(bundle.read('README.json'))
            self.assertEqual(manifest['mode'], mode)
            self.assertIn('NOT original source', manifest['warning'])
            self.assertEqual(manifest['files']['vm-data.bin'], {'bytes': length, 'sha256': digest})
            self.assertTrue(all(item.compress_type == zipfile.ZIP_STORED for item in bundle.infolist()))
        self.assertEqual(make_bundle(source)[0], result)

    def test_long_literal_initial_newline(self):
        source = wrapper(b'local j=1;return j', b'payload')
        for newline in (b'\n', b'\r', b'\r\n'):
            variant = source.replace(b'[==[LPH', b'[==[' + newline + b'LPH')
            self.assertEqual(unpack(variant)[3], 'partial_vm')

    def test_bad_data_and_version(self):
        for value in [b'', b'LPH!abc', b'LPH!~~~~~', b'LPH!uuuuu']:
            with self.assertRaises(Unsupported): decode_words(value)
        valid = wrapper(b'local x=1;return x', b'data')
        with self.assertRaises(Unsupported): unpack(valid.replace(b'v14.7', b'v14.2'))
        for value in [valid.replace(b'LPH!', b'BAD!', 1), valid[:-5]]:
            try:
                _, _, _, mode = unpack(value)
                self.assertNotEqual(mode, 'partial_vm')
            except Unsupported:
                pass

    def test_single_outer_layer(self):
        data = b'unknown-encoded-data'
        source = b'-- This file was protected using Luraph Obfuscator v14.7 [https://lura.ph/]\n[=[' + pack(data) + b']=]'
        output, digest, size, mode = unpack(source)
        self.assertEqual(mode, 'partial_encoded_blob')
        self.assertEqual(digest, hashlib.sha256(data).hexdigest())
        self.assertEqual(size, len(data))
        self.assertIn(source, output)
        self.assertIn(b'contents are unknown', output)
        archive, _, _, mode = make_bundle(source)
        with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
            self.assertEqual(bundle.read('outer-layer.bin'), data)
            self.assertNotIn('vm-data.bin', bundle.namelist())
            self.assertEqual(bundle.read('original-wrapper.txt'), source)

    def test_single_zstd(self):
        try:
            lib = ctypes.CDLL('libzstd.so.1')
        except OSError:
            self.skipTest('zstd library unavailable')
        lib.ZSTD_compressBound.argtypes = [ctypes.c_size_t]
        lib.ZSTD_compressBound.restype = ctypes.c_size_t
        lib.ZSTD_compress.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_int]
        lib.ZSTD_compress.restype = ctypes.c_size_t
        data = b'fake binary payload' * 12
        out = ctypes.create_string_buffer(lib.ZSTD_compressBound(len(data)))
        n = lib.ZSTD_compress(out, len(out), data, len(data), 1)
        source = b'-- This file was protected using Luraph Obfuscator v14.7 [https://lura.ph/]\n-- https://example.com/dependency\n[=[' + pack(out.raw[:n]) + b']=]'
        result, digest, size, mode = unpack(source)
        self.assertEqual(mode, 'partial_embedded_vm')
        self.assertEqual(digest, hashlib.sha256(data).hexdigest())
        self.assertEqual(size, len(data))
        self.assertIn(source, result)
        self.assertIn(base64.b64encode(data)[:40], result)
        archive, _, _, _ = make_bundle(source)
        with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
            self.assertEqual(bundle.read('vm-data.bin'), data)
            self.assertNotIn('vm-implementation.txt', bundle.namelist())

    def test_expansion_limit(self):
        with self.assertRaises(Unsupported): unpack(wrapper(b'local x=1;return x', b'a' * (MAX_PART + 1)))


if __name__ == '__main__': unittest.main()
