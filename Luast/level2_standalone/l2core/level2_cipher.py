"""Known-key decoder for a Luast 1.1.3 Level 2 lazy-string cipher.

The inputs are *not* recovered by this module. The surrounding obfuscator
computes them from VM and environment state; without independently established
values this primitive cannot recover the original string or program. It never
executes the Lua/Luau being analyzed.
"""
from __future__ import annotations

import struct
from collections.abc import Sequence

MASK32 = 0xFFFFFFFF
MAX_BUFFER_BYTES = 4 * 1024 * 1024


def _u32(value: int) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= MASK32:
        raise ValueError("expected an unsigned 32-bit integer")
    return value


def _rotl32(value: int, bits: int) -> int:
    return ((value << bits) | (value >> (32 - bits))) & MASK32


def decode_key_word(left_key: int, right_key: int, encrypted_word: int) -> int:
    """Decode one 32-bit key word with the wrapper's known 64-bit key."""
    left_key, right_key, encrypted_word = map(_u32, (left_key, right_key, encrypted_word))
    mask = 0xFFFF
    keys = [left_key & mask]
    other = [left_key >> 16, right_key & mask, right_key >> 16]
    for i in range(21):
        rotated = ((other[i] >> 7) ^ (other[i] << 9)) & mask
        other.append(((rotated + keys[i]) & mask) ^ i)
        rotated_key = ((keys[i] << 2) ^ (keys[i] >> 14)) & mask
        keys.append(rotated_key ^ other[i + 3])
    high, low = encrypted_word >> 16, encrypted_word & mask
    for key in keys:
        rotated = ((high >> 7) ^ (high << 9)) & mask
        high = ((rotated + low) & mask) ^ key
        low = (((low << 2) ^ (low >> 14)) & mask) ^ high
    return (high << 16) ^ low


def derive_seed_word(left: int, right: int, state: int) -> int:
    """Derive the wrapper's seed input from three already known words."""
    left, right, state = map(_u32, (left, right, state))
    value = ((state ^ left) + right) & MASK32
    value ^= value >> 15
    multiplier = ((value ^ left) & 0xFFFFF) | 1
    value = (value * multiplier) & MASK32
    value ^= _rotl32(value, 13)
    return (value ^ (value >> 16)) & MASK32


def expand_round_keys(key_words: Sequence[int]) -> tuple[int, ...]:
    """Expand four proven 32-bit words into the wrapper's 27 round keys."""
    if not isinstance(key_words, Sequence) or len(key_words) != 4:
        raise ValueError("expected exactly four key words")
    words = [_u32(word) for word in key_words]
    keys = [words[0]]
    other = words[1:]
    for i in range(26):
        other.append(((keys[i] + _rotl32(other[i], 24)) & MASK32) ^ i)
        keys.append(_rotl32(keys[i], 3) ^ other[i + 3])
    return tuple(keys)


def decrypt_lazy_string(ciphertext: bytes, key_words: Sequence[int], seed_mix: int,
                        trailer_skip: int = 0) -> bytes:
    """Decode a lazy string with externally proven key and mix values.

    Mirrors the recognized buffer layout and 27-round XOR keystream, including
    the encrypted little-endian u16 length at offset 8. Reject malformed or
    out-of-bounds data instead of guessing a length or plaintext. This is not
    key recovery or source decompilation.
    """
    if not isinstance(ciphertext, bytes) or not 10 <= len(ciphertext) <= MAX_BUFFER_BYTES:
        raise ValueError("invalid ciphertext size or type")
    if (isinstance(trailer_skip, bool) or not isinstance(trailer_skip, int)
            or not 0 <= trailer_skip <= len(ciphertext) - 8):
        raise ValueError("invalid trailer skip")
    keys = expand_round_keys(key_words)
    seed_mix = _u32(seed_mix)
    data = bytearray(ciphertext)
    counter = struct.unpack_from("<I", data, 0)[0] ^ seed_mix
    nonce = struct.unpack_from("<I", data, 4)[0]
    stop = len(data) - trailer_skip - 8
    for offset in range(8, stop + 1, 8):
        if offset + 8 > len(data):
            raise ValueError("encrypted block is out of bounds")
        x, y = nonce, counter
        counter = (counter + 1) & MASK32
        for key in keys:
            x = ((_rotl32(x, 24) + y) & MASK32) ^ key
            y = _rotl32(y, 3) ^ x
        left, right = struct.unpack_from("<II", data, offset)
        struct.pack_into("<II", data, offset, left ^ x, right ^ y)
    length = struct.unpack_from("<H", data, 8)[0]
    if 10 + length > len(data):
        raise ValueError("decoded string exceeds buffer bounds")
    return bytes(data[10:10 + length])
