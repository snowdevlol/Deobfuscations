#!/usr/bin/env python3
"""Static, bounded recovery of one observed Luraph 14.7 envelope.

The result is the VM source plus its encoded VM data, NOT the user's source.
No Lua, native archive binary, or recovered bytecode is executed.
"""
import base64
import ctypes
import hashlib
import io
import json
import lzma
import re
import sys
import zipfile
from pathlib import Path

MAX_INPUT = 4 * 1024 * 1024
MAX_PART = 4 * 1024 * 1024
MAX_OUTPUT = 8 * 1024 * 1024
HEADER = re.compile(rb'^\s*--\s*This file was protected using Luraph Obfuscator v14\.7(?:\s|\[)', re.I)
CONTAINER = re.compile(rb'\[(={0,8})\[(?:\r\n|\r|\n)?(LPH[^\r\n]*?)\]\1\]')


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
            if lib.ZSTD_isError(length) or length > len(data) or len(data) - length > 3 or any(data[length:]):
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


def extract_parts(source):
    if not source or len(source) > MAX_INPUT or not HEADER.match(source[:8192]):
        raise Unsupported('unsupported wrapper')
    try:
        source.decode('utf-8')
    except UnicodeDecodeError as error:
        raise Unsupported('non-UTF-8 wrapper') from error
    matches = list(CONTAINER.finditer(source))
    if len(matches) not in (1, 2):
        raise Unsupported('expected one or two encoded blocks')
    packed = [decode_words(m.group(2)) for m in matches]
    if len(packed) == 1:
        # Here the VM remains embedded in the original wrapper. Do not patch or
        # run the wrapper, and do not call it a separately recovered interpreter.
        if packed[0].startswith(b'\x28\xb5\x2f\xfd'):
            data = decompress(packed[0])
            mode = 'partial_embedded_vm'
        else:
            # Preserve the exact decoded outer layer, without guessing its
            # contents, compression, keys or relationship to the VM.
            data = packed[0]
            mode = 'partial_encoded_blob'
        vm = None
    else:
        decoded = [decompress(p) for p in packed]
        def vm_like(value):
            return value.startswith(b'local ') and b'return' in value and b'\0' not in value
        choices = [i for i, value in enumerate(decoded) if vm_like(value)]
        if len(choices) != 1:
            raise Unsupported('ambiguous VM image')
        vm = decoded[choices[0]]
        data = decoded[1 - choices[0]]
        try:
            vm.decode('utf-8')
        except UnicodeDecodeError as error:
            raise Unsupported('non-UTF-8 VM') from error
        mode = 'partial_vm'
    if not data:
        raise Unsupported('empty VM data')
    return vm, data, mode


def unpack(source):
    vm, data, mode = extract_parts(source)
    encoded = base64.b64encode(data)
    header = (b'-- Partial Luraph 14.7 envelope recovery: NOT original source.\n'
              b'-- Recovered data is not decompiled; behavior is unverified.\n')
    if mode == 'partial_encoded_blob':
        header += b'-- The data is the decoded outer base85 layer only; contents are unknown.\n'
    if vm is None:
        header += (b'-- VM remains inside the unchanged original wrapper below.\n'
                   if mode == 'partial_embedded_vm' else
                   b'-- The unchanged original wrapper follows the recovered data.\n')
        vm_section = b''
    else:
        vm_section = b'\n-- BEGIN EXTRACTED VM IMPLEMENTATION\n' + vm + b'\n-- END EXTRACTED VM IMPLEMENTATION\n'
    lines = b''.join(b'-- ' + encoded[i:i+120] + b'\n' for i in range(0, len(encoded), 120))
    result = (header + vm_section + b'\n-- BEGIN RECOVERED DATA BASE64\n' + lines +
              b'-- END RECOVERED DATA BASE64\n\n-- BEGIN ORIGINAL WRAPPER (UNCHANGED)\n' + source +
              b'\n-- END ORIGINAL WRAPPER\n')
    if len(result) > MAX_OUTPUT:
        raise Unsupported('output exceeds limit')
    return result, hashlib.sha256(data).hexdigest(), len(data), mode


def make_bundle(source):
    """Create separate inspection artifacts without running the input.

    Stored entries avoid attacker-controlled decompression work by consumers.
    Fixed names never derive from the uploaded filename or recovered data.
    """
    vm, data, mode = extract_parts(source)
    data_name = 'outer-layer.bin' if mode == 'partial_encoded_blob' else 'vm-data.bin'
    entries = [('original-wrapper.txt', source), (data_name, data)]
    if vm is not None:
        entries.append(('vm-implementation.txt', vm))
    notes = {
        'partial_vm': 'VM implementation and VM data are unverified; data may be a bootstrap, not the application.',
        'partial_embedded_vm': 'VM remains in the original wrapper; VM data may be a bootstrap, not the application.',
        'partial_encoded_blob': 'Only the outer base85 layer is decoded; contents and relationship to the VM are unknown. Up to three trailing padding bytes may remain.',
    }
    manifest = {
        'format': 'luraph-static-artifacts-v1', 'mode': mode,
        'warning': 'Partial static artifacts, NOT original source. Do not execute.',
        'detail': notes[mode],
        'files': {name: {'bytes': len(value), 'sha256': hashlib.sha256(value).hexdigest()}
                  for name, value in entries},
    }
    entries.insert(0, ('README.json', (json.dumps(manifest, indent=2) + '\n').encode('ascii')))
    if sum(len(value) for _, value in entries) + 4096 > MAX_OUTPUT:
        raise Unsupported('output exceeds limit')
    output = io.BytesIO()
    with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_STORED) as bundle:
        for name, value in entries:
            info = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.external_attr = 0o100600 << 16
            info.compress_type = zipfile.ZIP_STORED
            bundle.writestr(info, value)
    result = output.getvalue()
    if len(result) > MAX_OUTPUT:
        raise Unsupported('output exceeds limit')
    return result, hashlib.sha256(data).hexdigest(), len(data), mode


def main():
    if len(sys.argv) not in (3, 4) or (len(sys.argv) == 4 and sys.argv[3] != '--bundle'):
        return 2
    try:
        path = Path(sys.argv[1])
        if path.stat().st_size > MAX_INPUT:
            raise Unsupported('input exceeds limit')
        output, digest, size, mode = (make_bundle if len(sys.argv) == 4 else unpack)(path.read_bytes())
        Path(sys.argv[2]).write_bytes(output)
        print('LURAPH_MODE=' + mode)
        print('LURAPH_DATA_SHA256=' + digest)
        print('LURAPH_DATA_BYTES=' + str(size))
        return 0
    except (Unsupported, OSError, ValueError):
        print('LURAPH_MODE=unsupported')
        return 3


if __name__ == '__main__':
    sys.exit(main())
