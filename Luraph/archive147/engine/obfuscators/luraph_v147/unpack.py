"""Decode v14.7's little-endian ASCII85/raw LZMA envelope without executing it."""
import ctypes
import lzma
import re
import struct

MAX_DECODED = 32 * 1024 * 1024
LONG_STRING = re.compile(r"\[(=*)\[(LPH[^\n]*?)\]\1\]", re.DOTALL)


def ascii85(value):
    if not isinstance(value, str) or not value.startswith("LPH") or len(value) < 5:
        raise ValueError("invalid v14.7 envelope marker")
    encoded = value[4:].replace("z", "!!!!!")
    if not encoded or len(encoded) % 5:
        raise ValueError("incomplete v14.7 ASCII85 group")
    packed = bytearray()
    for offset in range(0, len(encoded) - 4, 5):
        number = 0
        for char in encoded[offset:offset + 5]:
            digit = ord(char) - 33
            if not 0 <= digit < 85:
                raise ValueError("invalid v14.7 ASCII85 digit")
            number = number * 85 + digit
        if number > 0xffffffff:
            raise ValueError("v14.7 ASCII85 group overflow")
        packed.extend(struct.pack("<I", number))
    return bytes(packed)


def decode_zstd_frame(packed):
    """Decode exactly one padded Zstandard frame with bounded output.

    Returns (decoded, frame length). ASCII85 word padding can add up to three
    zero bytes, but arbitrary trailing data and incomplete frames are rejected.
    This uses the system libzstd already required by the deployed image; it
    never allocates a buffer based on an untrusted advertised content size.
    """
    try:
        lib = ctypes.CDLL("libzstd.so.1")
    except OSError as error:
        raise ValueError("v14.7 Zstandard library unavailable") from error
    lib.ZSTD_findFrameCompressedSize.argtypes = [ctypes.c_void_p, ctypes.c_size_t]
    lib.ZSTD_findFrameCompressedSize.restype = ctypes.c_size_t
    lib.ZSTD_getFrameContentSize.argtypes = [ctypes.c_void_p, ctypes.c_size_t]
    lib.ZSTD_getFrameContentSize.restype = ctypes.c_ulonglong
    lib.ZSTD_decompress.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t]
    lib.ZSTD_decompress.restype = ctypes.c_size_t
    lib.ZSTD_isError.argtypes = [ctypes.c_size_t]
    lib.ZSTD_isError.restype = ctypes.c_uint
    src = ctypes.create_string_buffer(packed)
    size = lib.ZSTD_findFrameCompressedSize(src, len(packed))
    if lib.ZSTD_isError(size) or size > len(packed) or len(packed) - size > 3 or any(packed[size:]):
        raise ValueError("invalid v14.7 Zstandard frame or padding")
    content_size = lib.ZSTD_getFrameContentSize(src, size)
    # ZSTD_CONTENTSIZE_UNKNOWN and ZSTD_CONTENTSIZE_ERROR are the top two
    # unsigned 64-bit values. Unknown length uses a fixed bounded destination.
    if content_size == 0xfffffffffffffffe:
        raise ValueError("invalid v14.7 Zstandard frame header")
    if content_size == 0xffffffffffffffff:
        capacity = MAX_DECODED + 1
    elif content_size > MAX_DECODED:
        raise ValueError("v14.7 decoded payload exceeds safety limit")
    else:
        capacity = max(1, content_size)
    dst = ctypes.create_string_buffer(capacity)
    written = lib.ZSTD_decompress(dst, capacity, src, size)
    if lib.ZSTD_isError(written) or written > MAX_DECODED:
        raise ValueError("invalid or oversized v14.7 Zstandard data")
    return dst.raw[:written], size


def decode_blob(value):
    packed = ascii85(value)
    if packed.startswith(b"\x28\xb5\x2f\xfd"):
        return decode_zstd_frame(packed)[0]
    decoder = lzma.LZMADecompressor(format=lzma.FORMAT_RAW, filters=[{
        "id": lzma.FILTER_LZMA1, "dict_size": 8 * 1024 * 1024,
        "lc": 3, "lp": 0, "pb": 0,
    }])
    result = decoder.decompress(packed, max_length=MAX_DECODED + 1)
    if len(result) > MAX_DECODED:
        raise ValueError("v14.7 decoded payload exceeds safety limit")
    # The Lua decoder permits streams without an end marker (padded to words).
    if not result:
        raise ValueError("empty v14.7 compressed payload")
    return result


def unpack(source, root=None):
    if root is not None:
        from obfuscators.luraph_v15 import vmmap
        strings = []
        vmmap.walk(root, lambda node: strings.append(node) if node.get("type") == "AstExprConstantString"
                   and node.get("value", "").startswith("LPH") else None)
        strings.sort(key=lambda node: vmmap.loc(node)[:2])
        values = [decode_blob(node["value"]) for node in strings]
    else:
        values = [decode_blob(match.group(2)) for match in LONG_STRING.finditer(source)]
    if len(values) != 2:
        raise ValueError("expected two v14.7 compressed payloads, found %d" % len(values))
    # Two-stream variants need not place the VM first. Only choose when the
    # decoded streams give one unambiguous VM candidate; do not guess when
    # both or neither have the expected source structure.
    candidates = [i for i, value in enumerate(values)
                  if value.startswith(b"local ") and b"return" in value and b"\0" not in value]
    if len(candidates) != 1:
        raise ValueError("ambiguous or missing v14.7 VM source")
    vm = values[candidates[0]]
    bytecode = values[1 - candidates[0]]
    if not bytecode:
        raise ValueError("empty v14.7 bytecode stream")
    return vm.decode("latin-1"), bytecode
