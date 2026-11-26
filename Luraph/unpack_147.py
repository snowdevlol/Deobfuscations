#!/usr/bin/env python3
"""Static, bounded recovery of one observed Luraph 14.7 envelope.

The result is the VM source plus its encoded VM data, NOT the user's source.
No Lua, native archive binary, or recovered bytecode is executed.
"""
import base64
import ctypes
import hashlib
import lzma
import re
import sys
from pathlib import Path

MAX_INPUT = 4 * 1024 * 1024
MAX_PART = 4 * 1024 * 1024
MAX_OUTPUT = 8 * 1024 * 1024
HEADER = re.compile(rb'^\s*--\s*This file was protected using Luraph Obfuscator v14\.7(?:\s|\[)', re.I)
CONTAINER = re.compile(rb'\[(={0,8})\[(LPH[^\r\n]*?)\]\1\]')


class Unsupported(ValueError):
    pass


def decode_words(payload):
    if len(payload) < 9 or not payload.startswith(b'LPH'):
        raise Unsupported('invalid marker')
    digits = payload[4:].replace(b'z', b'!!!!!')
    if not digits or len(digits) % 5 or len(digits) > MAX_INPUT * 5:
        raise Unsupported('invalid encoded length')
    decoded = bytearray()
    for i in range(0, len(digits), 5):
        value = 0
        for digit in digits[i:i+5]:
            if digit < 33 or digit > 117:
                raise Unsupported('invalid base85 digit')
            value = value * 85 + digit - 33
        if value > 0xffffffff:
            raise Unsupported('base85 overflow')
        decoded.extend(value.to_bytes(4, 'little'))
    return bytes(decoded)


def decompress(data):
    if data.startswith(b'\x28\xb5\x2f\xfd'):
        try:
            lib = ctypes.CDLL('libzstd.so.1')
            lib.ZSTD_findFrameCompressedSize.argtypes = [ctypes.c_void_p, ctypes.c_size_t]
            lib.ZSTD_findFrameCompressedSize.restype = ctypes.c_size_t
            lib.ZSTD_decompress.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t]
            lib.ZSTD_decompress.restype = ctypes.c_size_t
            lib.ZSTD_isError.argtypes = [ctypes.c_size_t]
            lib.ZSTD_isError.restype = ctypes.c_uint
            source = ctypes.create_string_buffer(data)
            length = lib.ZSTD_findFrameCompressedSize(source, len(data))
            if lib.ZSTD_isError(length) or length > len(data) or any(data[length:]):
                raise Unsupported('invalid zstd frame or padding')
            dest = ctypes.create_string_buffer(MAX_PART + 1)
            size = lib.ZSTD_decompress(dest, MAX_PART + 1, source, length)
            if lib.ZSTD_isError(size) or size > MAX_PART:
                raise Unsupported('invalid or oversized zstd data')
            return dest.raw[:size]
        except OSError as error:
            raise Unsupported('zstd library unavailable') from error
    try:
        decoder = lzma.LZMADecompressor(format=lzma.FORMAT_RAW, filters=[
            {'id': lzma.FILTER_LZMA1, 'dict_size': 8 * 1024 * 1024, 'lc': 3, 'lp': 0, 'pb': 0}])
        result = decoder.decompress(data, max_length=MAX_PART + 1)
    except lzma.LZMAError as error:
        raise Unsupported('invalid LZMA data') from error
    if not result or len(result) > MAX_PART or not decoder.needs_input and not decoder.eof:
        raise Unsupported('empty or oversized LZMA data')
    return result


def unpack(source):
    if not source or len(source) > MAX_INPUT or not HEADER.match(source[:8192]):
        raise Unsupported('unsupported wrapper')
    if b'Luraph decompression error:' not in source:
        raise Unsupported('unsupported envelope')
    matches = list(CONTAINER.finditer(source))
    if len(matches) != 2:
        raise Unsupported('expected two encoded blocks')
    vm, data = [decompress(decode_words(m.group(2))) for m in matches]
    if not vm.startswith(b'local ') or b'return' not in vm or b'\0' in vm or not data:
        raise Unsupported('unexpected VM image')
    try:
        vm.decode('utf-8')
    except UnicodeDecodeError as error:
        raise Unsupported('non-UTF-8 VM') from error
    encoded = base64.b64encode(data)
    header = b'-- Partial Luraph 14.7 envelope recovery: VM implementation, NOT original source.\n-- Encoded VM data below is not decompiled; behavior is unverified.\n\n'
    lines = b''.join(b'-- '+encoded[i:i+120]+b'\n' for i in range(0, len(encoded), 120))
    result = header + vm + b'\n\n-- BEGIN VM DATA BASE64\n' + lines + b'-- END VM DATA BASE64\n'
    if len(result) > MAX_OUTPUT:
        raise Unsupported('output exceeds limit')
    return result, hashlib.sha256(data).hexdigest(), len(data)


def main():
    if len(sys.argv) != 3:
        return 2
    try:
        path = Path(sys.argv[1])
        if path.stat().st_size > MAX_INPUT:
            raise Unsupported('input exceeds limit')
        output, digest, size = unpack(path.read_bytes())
        Path(sys.argv[2]).write_bytes(output)
        print('LURAPH_MODE=partial_vm')
        print('LURAPH_DATA_SHA256=' + digest)
        print('LURAPH_DATA_BYTES=' + str(size))
        return 0
    except (Unsupported, OSError, ValueError):
        print('LURAPH_MODE=unsupported')
        return 3


if __name__ == '__main__':
    sys.exit(main())
