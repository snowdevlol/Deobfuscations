import base64
import ctypes
import hashlib
import lzma
import unittest
from pathlib import Path

from unpack_147 import Unsupported, decode_words, extract_parts, lph_literals, unpack, MAX_PART
from inline_vm_147 import inline_vm, literal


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
        vm_like = b'local q=...;return({run=function() return 1 end})'
        out = ctypes.create_string_buffer(lib.ZSTD_compressBound(len(vm_like)))
        n = lib.ZSTD_compress(out, len(out), vm_like, len(vm_like), 1)
        source = b'-- This file was protected using Luraph Obfuscator v14.7 [https://lura.ph/]\n[=[' + pack(out.raw[:n]) + b']=]'
        _, digest, size, mode = unpack(source)
        self.assertEqual(mode, 'partial_source_blob')
        self.assertEqual(digest, hashlib.sha256(vm_like).hexdigest())
        self.assertEqual(size, len(vm_like))


    def test_synthetic_before_after_comparisons(self):
        root = Path(__file__).with_name('Samples')
        for name in ('greeting', 'external-call'):
            directory = root / name
            vm, data, mode = extract_parts((directory / 'synthetic-envelope.luau').read_bytes())
            self.assertEqual(mode, 'partial_vm')
            self.assertEqual(vm, b'local payload=...;return payload')
            self.assertEqual(data, (directory / 'original.luau').read_bytes())
            self.assertEqual(data, (directory / 'expected-recovered-data.luau').read_bytes())
        self.assertIn(b'https://example.org/library.lua',
                      (root / 'external-call' / 'expected-recovered-data.luau').read_bytes())

    def test_scanner_skips_phantom_openers_inside_payload(self):
        source = b'[==[LPH!a[=[LPHfake]=]abc]==] [=[LPH!valid]=]'
        self.assertEqual(lph_literals(source), [b'LPH!a[=[LPHfake]=]abc', b'LPH!valid'])
        with self.assertRaisesRegex(Unsupported, 'unterminated LPH block'):
            lph_literals(b'[=[LPH!valid]=] [==[LPH!truncated')

    def test_truncated_second_stream_is_not_a_single_stream(self):
        source = wrapper(b'local x=1;return x', b'data')
        # A real public sample ends midway through a second LPH long string.
        # Never mistake the preceding complete stream for the whole container.
        with self.assertRaisesRegex(Unsupported, 'unterminated LPH block'):
            unpack(source[:-4])

    def test_inline_vm_preserves_payload_and_only_replaces_matched_call(self):
        vm = b'local x=...;return x -- ]=]'
        a, b = encode(vm), encode(b'application-bytecode')
        source = (b'-- This file was protected using Luraph Obfuscator v14.7 [https://lura.ph/]\n'
                  b'local W=decode([==[' + a + b']==]);local s=decode([=[' + b + b']=]);'
                  b'local x=uncompress(W);W=uncompress(s);return loadstring(x)(W)')
        out = inline_vm(source)
        self.assertEqual(out, source.replace(b'uncompress(W)', literal(vm), 1))
        self.assertIn(b'uncompress(s)', out)
        self.assertIn(b, out)
        with self.assertRaises(Unsupported):
            inline_vm(source.replace(b'W=uncompress(s)', b'W=other(s)'))
        with self.assertRaises(Unsupported):
            inline_vm(source + b';local y=uncompress(W);W=uncompress(s);')
        for bad in (b'\nhello', b'\rhello', b'hello\rworld', b'abc\0'):
            with self.assertRaises(Unsupported): literal(bad)

    def test_inline_two_stream_zstd_and_parallel_bindings(self):
        try:
            lib = ctypes.CDLL('libzstd.so.1')
        except OSError:
            self.skipTest('zstd library unavailable')
        lib.ZSTD_compressBound.argtypes = [ctypes.c_size_t]
        lib.ZSTD_compressBound.restype = ctypes.c_size_t
        lib.ZSTD_compress.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_int]
        lib.ZSTD_compress.restype = ctypes.c_size_t
        def encode_zstd(value):
            out = ctypes.create_string_buffer(lib.ZSTD_compressBound(len(value)))
            size = lib.ZSTD_compress(out, len(out), value, len(value), 1)
            return pack(out.raw[:size])
        vm = b'local vm=...;return vm'
        source = (b'-- This file was protected using Luraph Obfuscator v14.7 [https://lura.ph/]\n'
                  b'local a,b=decode([=[' + encode_zstd(vm) + b']=]),decode([=[' + encode_zstd(b'bytecode') + b']=]);'
                  b'local v=service:DecompressBuffer(buffer.fromstring(a),alg);'
                  b'a=service:DecompressBuffer(buffer.fromstring(b),alg);v=buffer.tostring(v);return loadstring(v)(a)')
        out = inline_vm(source)
        self.assertEqual(out, source.replace(b'service:DecompressBuffer(buffer.fromstring(a),alg)',
                                             b'buffer.fromstring(' + literal(vm) + b')', 1))
        for old, new in ((b'local a,b=', b'local b,a='),
                         (b'buffer.fromstring(b),alg', b'buffer.fromstring(b),other'),
                         (b'v=buffer.tostring(v)', b'x=buffer.tostring(v)')):
            with self.assertRaises(Unsupported):
                inline_vm(source.replace(old, new))

    def test_expansion_limit(self):
        with self.assertRaises(Unsupported): unpack(wrapper(b'local x=1;return x', b'a' * (MAX_PART + 1)))


if __name__ == '__main__': unittest.main()
