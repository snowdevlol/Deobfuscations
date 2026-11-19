"""Experimental pure byte transformations for the observed bootstrap VM.

These functions do not discover, validate, or execute Lua code. The caller
must independently prove that the VM uses these exact operations and provide
its parameters. They do not constitute a working deobfuscator and are not
wired into the CLI or used to write reconstructed or partial files.
"""
from __future__ import annotations

from inspect_v13 import DataReader, MAX_DECODED, MAX_INPUT, MAX_VALUES, Unsupported


def _bytes(value, name, maximum=MAX_INPUT):
    if not isinstance(value, bytes) or len(value) > maximum:
        raise Unsupported('invalid ' + name)
    return value


def _integer(value, lower, upper, name):
    if not isinstance(value, int) or isinstance(value, bool) or not lower <= value <= upper:
        raise Unsupported('invalid ' + name)
    return value


def _byte_map(value):
    if len(_bytes(value, 'byte table', 256)) != 256:
        raise Unsupported('invalid byte table')
    return value


def decode_stage_transport(encoded, alphabet, start, length):
    """Five base-85 digits carry up to four little-endian bytes."""
    _bytes(encoded, 'encoded data')
    if len(_bytes(alphabet, 'alphabet', 85)) != 85 or len(set(alphabet)) != 85:
        raise Unsupported('invalid alphabet')
    _integer(start, 1, len(encoded) + 1, 'transport start')
    _integer(length, 1, MAX_INPUT, 'transport length')
    if start - 1 + length > len(encoded) or length % 5 == 1:
        raise Unsupported('invalid transport range')
    lookup = {ch: ((index - 72) * 29) % 85 for index, ch in enumerate(alphabet)}
    end = start - 1 + length
    result = bytearray()
    for offset in range(start - 1, end, 5):
        count = min(5, end - offset)
        value = 0
        for i in range(count):
            try:
                digit = lookup[encoded[offset + i]]
            except KeyError:
                raise Unsupported('invalid transport alphabet character') from None
            value = value * 85 + (digit - (offset + i - (start - 1)) * 25) % 85
        count -= 1
        if value >= 256 ** count:
            raise Unsupported('invalid transport block value')
        for _ in range(count):
            result.append(value % 256)
            value //= 256
        if len(result) > MAX_DECODED:
            raise Unsupported('transport output limit exceeded')
    return bytes(result)


def decode_bootstrap_stream(encoded, byte_map, state):
    """Observed first transform. Caller must verify its VM implementation."""
    _bytes(encoded, 'bootstrap stream', MAX_DECODED)
    _byte_map(byte_map)
    _integer(state, 0, 65520, 'bootstrap state')
    result = bytearray()
    for i, byte in enumerate(encoded, 1):
        state = (state * 331 + 212 + (i % 251) * ((i % 251) + 22)) % 65521
        result.append(byte_map[(byte - (state + state // 256) % 256) % 256])
    return bytes(result), state


def derive_contexts(slots, operands, protected_opcodes):
    """Observed reference-context accumulator; input is data, not code.

    Slots are a flattened list of numeric opcodes; operands map numeric slot
    indices to lists of 1-based references. Only selected opcodes receive a
    context. Reject out-of-range metadata instead of guessing.
    """
    if not isinstance(slots, list) or len(slots) > MAX_VALUES or not isinstance(operands, dict):
        raise Unsupported('invalid context graph')
    if not isinstance(protected_opcodes, (set, frozenset)) or not protected_opcodes:
        raise Unsupported('invalid context opcodes')
    for opcode in protected_opcodes:
        _integer(opcode, 0, 65520, 'context opcode')
    for value in slots:
        _integer(value, 0, 65520, 'context slot')
    contexts = {i: (i * 17 + value * 31) % 65521 for i, value in enumerate(slots, 1)
                if value in protected_opcodes}
    work = 0
    for index, references in operands.items():
        _integer(index, 1, len(slots), 'context parent')
        if not isinstance(references, list) or len(references) > MAX_VALUES:
            raise Unsupported('invalid context references')
        work += len(references)
        if work > MAX_VALUES * 4:
            raise Unsupported('context work limit exceeded')
        for position, child in enumerate(references, 1):
            _integer(child, 1, len(slots), 'context reference')
            if child in contexts:
                contexts[child] = (contexts[child] + index * 131 + slots[index - 1] * 17
                                   + position * 7 + len(references) * 13) % 65521
    return contexts


def decode_descriptor(ciphertext, slot, context, seed_words, byte_map, prefix):
    """Observed context-bound descriptor; rejects a failed format/checksum."""
    _bytes(ciphertext, 'descriptor', 8192)
    _bytes(prefix, 'descriptor prefix', 8)
    _byte_map(byte_map)
    _integer(slot, 1, MAX_VALUES, 'slot')
    _integer(context, 0, 65520, 'context')
    if not isinstance(seed_words, (tuple, list)) or len(seed_words) != 4:
        raise Unsupported('invalid descriptor seed words')
    for value in seed_words:
        _integer(value, 0, 65520, 'descriptor seed word')
    words = [(seed_words[j] + slot * (180 + j) + context * factor) % 65521
             for j, factor in enumerate((45, 117, 235, 226))]
    result = bytearray(prefix)
    for i, byte in enumerate(ciphertext, 1):
        index = i % 4
        key = (words[index] + words[(index + 1) % 4] * 20) % 65521
        key = (key * 173 + 192 + (i % 251) * ((i % 251) + 13)) % 65521
        words[index] = key
        value = ((byte - key % 256) * 25) % 256
        result.append(byte_map[value // 128 + (value % 128) * 2])
    data = DataReader(bytes(result)).read()
    if (not isinstance(data, list) or len(data) != 5 or
            not all(isinstance(x, int) and not isinstance(x, bool) for x in data)):
        raise Unsupported('invalid descriptor structure')
    data[1] = (data[1] + context * 197) % 65521
    if (data[0] < 1 or data[0] > MAX_INPUT or data[2] < 1 or data[2] > MAX_INPUT
            or data[3] >= 16381 or data[4] > 11):
        raise Unsupported('descriptor fields outside supported bounds')
    mode = data[4] % 4
    codec = data[4] // 4 + 1
    check = (data[0] + data[2] * 17 + data[1] * 31 + slot + data[4] * 43 + context * 13) % 16381
    if mode == 3 or data[3] != check:
        raise Unsupported('descriptor mode or checksum unsupported')
    return {'start': data[0], 'seed': data[1], 'length': data[2], 'mode': mode, 'codec': codec}


def decode_constant_bytes(encoded, byte_map, state, codec):
    """Observed byte codecs, without Lua tonumber or environment emulation."""
    _bytes(encoded, 'constant transport', MAX_DECODED)
    _byte_map(byte_map)
    _integer(state, 0, 65520, 'constant state')
    _integer(codec, 1, 3, 'constant codec')
    result = bytearray()
    for i, byte in enumerate(encoded, 1):
        if codec == 1:
            state = (state * 277 + 142 + (i % 251) * ((i % 251) + 13)) % 65521
            value = (byte - (state + state // 16 * 13 + 142) % 256) % 256
            value = (value % 16) * 16 + value // 16
        elif codec == 2:
            state = ((state + i) * 463 + 149) % 65521
            value = (byte - state % 256) % 256
        else:
            state = (state * 211 + 25 + (i % 251) * ((i % 251) + 9)) % 65521
            value = ((byte - state % 256) * 179) % 256
            value = value // 64 + (value % 64) * 4
        result.append(byte_map[value])
    return bytes(result)


def decode_lazy_bytes(encoded, byte_map, seed, key_words):
    """Observed lazy byte codec, with no input-defined callbacks."""
    _bytes(encoded, 'lazy transport', MAX_DECODED)
    _byte_map(byte_map)
    _integer(seed, 0, 65520, 'lazy seed')
    if not isinstance(key_words, (list, tuple)) or len(key_words) != 4:
        raise Unsupported('invalid lazy key words')
    for word in key_words:
        _integer(word, 0, 65520, 'lazy key word')
    state = [(key_words[j] + seed * (19 + j)) % 65521 for j in range(4)]
    result = bytearray()
    for i, byte in enumerate(encoded, 1):
        index = i % 4
        key = (state[index] + state[(index + 1) % 4] * 6) % 65521
        key = (key * 419 + 45 + i * 21) % 65521
        state[index] = key
        value = ((byte - (key + key // 16 * 21 + 45) % 256) * 21) % 256
        result.append(byte_map[value // 4 + (value % 4) * 64])
    return bytes(result)
