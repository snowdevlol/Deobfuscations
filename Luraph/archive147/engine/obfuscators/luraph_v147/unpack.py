"""Decode v14.7's little-endian ASCII85/raw LZMA envelope without executing it."""
import lzma
import re
import struct

MAX_DECODED = 32 * 1024 * 1024
LONG_STRING = re.compile(r"\[(=*)\[(LPH[^\n]*?)\]\1\]", re.DOTALL)


def ascii85(value):
    encoded = value[4:].replace("z", "!!!!!")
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


def decode_blob(value):
    packed = ascii85(value)
    if packed.startswith(b"\x28\xb5\x2f\xfd"):
        try:
            from compression import zstd
        except ImportError:
            import zstandard as zstd
            result = zstd.ZstdDecompressor().decompress(packed, max_output_size=MAX_DECODED)
        else:
            decoder = zstd.ZstdDecompressor()
            result = decoder.decompress(packed, max_length=MAX_DECODED + 1)
        if len(result) > MAX_DECODED:
            raise ValueError("v14.7 decoded payload exceeds safety limit")
        return result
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
    vm, bytecode = values
    if not vm.startswith(b"local ") or b"return" not in vm:
        raise ValueError("v14.7 first payload is not a VM source")
    return vm.decode("latin-1"), bytecode
