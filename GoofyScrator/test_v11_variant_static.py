"""Synthetic and optional private static tests; never execute Lua."""
import os
from pathlib import Path
import unittest

from v11_final_static import Reader, Unsupported
from v11_variant_static import (ALPHABET, COMPRESSED, MAX_RECORDS, Instruction,
                                Prototype, analyze, base91, decode_instructions,
                                decompress, instruction, prototype, split_payload,
                                unmask_instruction, unwrap, XOR_PREFIX)


def uint(n):
    output = bytearray()
    while n >= 128:
        output.append(n % 128 + 128)
        n //= 128
    return bytes(output + bytes([n]))


def signed(n):
    return uint(n * 2 if n >= 0 else -2 * n - 1)


def block(data):
    return uint(len(data)) + data


def make_payload(first, second):
    values = [158 ^ ((len(first) + len(second) + 52) % 256)]
    for index, number in enumerate((len(first), len(second)), 1):
        state = (52 + index * 58) % 256
        for digit in range(1, 5):
            byte = number % 256
            number //= 256
            values.append(byte ^ ((94 + state + digit * 254 + index * 58) % 256))
            state = (state + byte + 151 + digit * index) % 256
    return b''.join(bytes([65 + n // 16, 80 + n % 16]) for n in values) + first + second


def encode91(data):
    out, value, bits = bytearray(), 0, 0
    for byte in data:
        value |= byte << bits
        bits += 8
        if bits > 13:
            part = value & 8191
            if part > 88:
                value >>= 13
                bits -= 13
            else:
                part = value & 16383
                value >>= 14
                bits -= 14
            out.extend((ALPHABET[part % 91], ALPHABET[part // 91]))
    if bits:
        out.append(ALPHABET[value % 91])
        if bits > 7 or value > 90:
            out.append(ALPHABET[value // 91])
    return bytes(out)


def field_hash(kind, value):
    if value is None:
        value = (2952, 0) if kind in (2, 3) else b''
    h = (28386 + kind * 411) % 65536
    if isinstance(value, tuple):
        return (h + value[0] * 257 + value[1] * 851) % 65536
    if isinstance(value, int):
        return (h + value * 851) % 65536
    for i, byte in enumerate(value, 1):
        h = (h * 257 + byte + i * 411) % 65536
    return h


def make_instruction(opcode, fields, pos):
    at = pos or 0
    flags = sum({1: 1, 2: 2, 3: 4, 4: 8}[k] for k in fields)
    check = (28386 + opcode * 273 + fields.get(1, 0) * 851
             + field_hash(2, fields.get(2)) * 257 + field_hash(3, fields.get(3)) * 257
             + field_hash(4, fields.get(4)) * 203) % 65536
    packed = ((check * 256 + flags) ^ (((pos + 20849) * 55 + 51) % 256 if pos is not None else 51))
    body = bytearray(packed.to_bytes(3, 'little'))
    state = (5759 + opcode * 273 + at * 496 + flags * 147) % 65536
    for kind in (3, 1, 2, 4):
        if kind not in fields:
            continue
        value = fields[kind]
        digest = field_hash(kind, value)
        tag = ((state + digest * 727 + kind * 951) % 65536) ^ 26765
        body.extend(tag.to_bytes(2, 'little'))
        if kind == 4:
            body.extend(block(value))
        elif kind == 1:
            body.extend(signed(value + 5))
        else:
            body.extend(uint(value[0] ^ 380) + signed(value[1] + 99))
        state = (state * 169 + tag + digest + kind * 147) % 65536
    width = len(body)
    offset = ((pos + 12984) * 385 + 1839) % 65535 if pos is not None else 0
    header = ((opcode + offset) ^ 8939) ^ ((width * 1295 + at * 35551 + 11123307) % 16777216)
    header = header.to_bytes(3, 'big')
    return bytes(body) + header if (width + at + 25741) % 2 else header + bytes(body)


def make_sequence(opcode, children, pos):
    body = uint(len(children)) + b''.join(block(child) for child in children)
    at = pos or 0
    offset = ((pos + 12984) * 385 + 1839) % 65535 if pos is not None else 0
    width = len(body)
    raw = ((opcode + offset) ^ 8939) ^ ((width * 1295 + at * 35551 + 11123307) % 16777216)
    header = raw.to_bytes(3, 'big')
    return body + header if (width + at + 25741) % 2 else header + body


def xor_encode(data, key):
    state = 173
    for i, byte in enumerate(key, 1):
        state = (state * 131 + byte + i) % 65536
    previous = len(key) * 13 % 256
    out = bytearray()
    for i, byte in enumerate(data, 1):
        k = key[(i - 1) % len(key)]
        cipher = byte ^ ((state + state // 256 + k + previous) % 256)
        out.append(cipher)
        previous = cipher
        state = (state + k * 17 + i * 11 + cipher * 7) % 65536
    return bytes(out)


class VariantTests(unittest.TestCase):
    def test_header_split_and_reject_truncation_or_changes(self):
        data = make_payload(b'first section', b'second')
        self.assertEqual(split_payload(data), (b'first section', b'second'))
        for bad in (b'Q', data[:-1], data + b'!', b'QQ' + data[2:], data[:2] + b'QQ' + data[4:]):
            with self.subTest(bad=bad), self.assertRaises(Unsupported):
                split_payload(bad)

    def test_base91_synthetic_roundtrip(self):
        for value in (b'', b'x', bytes(range(256)), b'hello synthetic world' * 100):
            self.assertEqual(base91(encode91(value)), value)
        with self.assertRaises(Unsupported):
            base91(b'\xff')

    def test_lz_synthetic_overlap_and_fail_closed(self):
        packed = b'\x02abc\x80\x02'
        self.assertEqual(decompress(COMPRESSED + block(packed) + uint(6)), b'abcabc')
        for payload in (COMPRESSED + block(packed) + uint(5), COMPRESSED + block(b'\x80\x00') + uint(3),
                        COMPRESSED + block(packed) + uint(6) + b'extra'):
            with self.assertRaises(Unsupported):
                decompress(payload)

    def test_base91_xor_layer_with_synthetic_bytes(self):
        plain, key = b'synthetic layered data', b'test-key'
        cipher = xor_encode(encode91(plain), key)
        wrapped = encode91(XOR_PREFIX + block(cipher) + block(key))
        self.assertEqual(unwrap(wrapped), plain)
        with self.assertRaises(Unsupported):
            unwrap(encode91(XOR_PREFIX + block(b'abc') + block(b'')))

    def test_nested_instruction_records(self):
        children = [make_instruction(888 + i, {1:i, 3:(3710,i + 3)}, None) for i in range(2)]
        record = make_sequence(29478, children, 9)
        result = instruction(record, 9)
        self.assertEqual(result.opcode, 29478)
        self.assertEqual(result.children, tuple(instruction(c) for c in children))
        corrupted = record[:-1]
        with self.assertRaises(Unsupported):
            instruction(corrupted, 9)

    def test_prototype_records_limits(self):
        vm = block(b'constant data') + block(block(b'one') + block(b'two'))
        raw = block(vm) + block(b'key') + uint(1) + uint(1518519582) + block(b'index')
        result = prototype(raw)
        self.assertEqual(result, Prototype(b'key', 1, b'constant data', (b'one', b'two'), b'index'))
        for bad in (raw[:-1], raw + b'!', block(vm) + block(b'') + uint(1) + uint(1518519582) + block(b'')):
            with self.assertRaises(Unsupported):
                prototype(bad)
        too_many = block(b'') + block(block(b'x') * (MAX_RECORDS + 1))
        with self.assertRaises(Unsupported):
            prototype(block(too_many) + block(b'k') + uint(0) + uint(1518519582) + block(b''))

    def test_checked_instruction_and_key_search(self):
        key = b'fixture-key'
        records = []
        expected = []
        for pos in range(1, 8):
            fields = {1: pos, 2: (12233, 3), 3: (3710, 42), 4: b'synthetic'}
            raw = make_instruction(7616 + pos, fields, pos)
            item = instruction(raw, pos)
            self.assertEqual(item, Instruction(7616 + pos, tuple(sorted(fields.items()))))
            corrupt = bytearray(raw); corrupt[len(corrupt) // 2] ^= 1
            with self.assertRaises(Unsupported):
                instruction(bytes(corrupt), pos)
            records.append(unmask_instruction(raw, key, pos))
            expected.append(item)
        proto = Prototype(key, 0, b'', tuple(records), b'')
        self.assertEqual(decode_instructions(proto, encrypted_key=False)[2], tuple(expected))
        seed = 71
        state, encoded = seed, bytearray()
        for i, byte in enumerate(key, 1):
            state = (state * 253 + i * 515) % 65536
            encoded.append((byte + state % 256) % 256)
        proto = Prototype(bytes(encoded), 0, b'', tuple(records), b'')
        recovered_seed, recovered_key, decoded = decode_instructions(proto, encrypted_key=True)
        self.assertEqual((recovered_seed, recovered_key, decoded), (seed, key, tuple(expected)))
        altered = bytearray(records[4]); altered[-1] ^= 1
        proto = Prototype(key, 0, b'', tuple(records[:4]) + (bytes(altered),) + tuple(records[5:]), b'')
        with self.assertRaises(Unsupported):
            decode_instructions(proto, encrypted_key=False)

    @unittest.skipUnless(os.environ.get('GOOFY_NEW_PROFILE_SAMPLE'), 'private sample not supplied')
    def test_private_sample_structure_without_lua_execution(self):
        text = Path(os.environ['GOOFY_NEW_PROFILE_SAMPLE']).read_text('utf8')
        main, control = analyze(text)
        raw_text = Path(os.environ['GOOFY_NEW_PROFILE_SAMPLE']).read_bytes().decode('utf8')
        self.assertEqual(analyze(raw_text), (main, control))
        self.assertEqual((len(main.instructions), len(control.instructions)), (5869, 72))
        self.assertEqual((len(main.constants), len(control.constants)), (48467, 834))
        main_seed, main_key, main_ops = decode_instructions(main, encrypted_key=True)
        _, control_key, control_ops = decode_instructions(control, encrypted_key=False)
        self.assertEqual((main_seed, len(main_key), len(control_key)), (56, 7, 9))
        self.assertEqual((len(main_ops), len(control_ops)), (5869, 72))
        with self.assertRaises(Unsupported):
            analyze(text.replace('goofyscator.lua.cz', 'different.example', 1))


if __name__ == '__main__':
    unittest.main()
