"""Static tests only: no sample Lua or output is evaluated."""
import os
from pathlib import Path
import unittest
from v11_final_static import (Instruction, Program, Unsupported, _decompress,
                              _instruction, _split_payload, _unmask, _child_hash, _unwrap_instruction,
                              _decrypt_child_block, analyze, children, constant_candidates)


def varint(n):
    out = bytearray()
    while n >= 128:
        out.append(n % 128 + 128)
        n //= 128
    out.append(n)
    return bytes(out)


def block(b):
    return varint(len(b)) + b


def payload(a, b):
    raw = [68 ^ ((len(a) + len(b) + 128) % 256)]
    for i, n in enumerate((len(a), len(b)), 1):
        state = (128 + i * 168) % 256
        for h in range(1, 5):
            byte = n % 256
            n //= 256
            raw.append(byte ^ ((46 + state + h * 143 + i * 168) % 256))
            state = (state + byte + 118 + h * i) % 256
    return b''.join(bytes((65 + x // 16, 80 + x % 16)) for x in raw) + a + b


def hash_field(kind, value):
    v = (1087 + kind * 389) % 65536
    if value is None:
        value = (1814, 0) if kind in (2, 3) else b''
    if isinstance(value, tuple):
        return (v + value[0] * 241 + value[1] * 521) % 65536
    if isinstance(value, int):
        return (v + value * 521) % 65536
    for index, byte in enumerate(value, 1):
        v = (v * 241 + byte + index * 389) % 65536
    return v


def signed(n):
    return varint(n * 2 if n >= 0 else -n * 2 - 1)


def instruction(op, fields, pos):
    flags = sum({1: 1, 2: 2, 3: 4, 4: 8}[k] for k in fields)
    csum = (1087 + op * 361 + fields.get(1, 0) * 521
            + hash_field(2, fields.get(2)) * 241 + hash_field(3, fields.get(3)) * 241
            + hash_field(4, fields.get(4)) * 583) % 65536
    body = bytearray(((csum * 256 + flags) ^ ((pos + 16894) * 371 + 240) % 256).to_bytes(3, 'little'))
    state = (58554 + op * 361 + pos * 63 + flags * 174) % 65536
    for kind in (4, 1, 3, 2):
        if kind not in fields:
            continue
        value = fields[kind]
        digest = hash_field(kind, value)
        tag = ((state + digest * 305 + kind * 621) % 65536) ^ 59692
        body.extend(tag.to_bytes(2, 'little'))
        if kind == 4:
            body.extend(block(value))
        elif kind == 1:
            body.extend(signed(value + 5))
        else:
            body.extend(varint(value[0] ^ 900) + signed(value[1] + 115))
        state = (state * 699 + tag + digest + kind * 174) % 65536
    width = len(body)
    raw = ((op + ((pos + 25880) * 883 + 8042) % 65535) ^ 14388) ^ ((width * 36213 + pos * 57133 + 12792764) % 16777216)
    header = bytes(((raw // 256) % 256, raw % 256, raw // 65536))
    return bytes(body) + header if (width + pos + 25349) % 2 else header + bytes(body)


def constant_record(value, key):
    plain = bytes((b - 119) % 256 for b in value) + b'\x04'
    check = (26130 + len(plain) * 523 + 47248) % 65536
    for i, b in enumerate(plain, 1):
        check = (check * 795 + b + i * 541 + 47248) % 65536
    chain = (check + 18243) % 65536
    encrypted = bytearray()
    for i, byte in enumerate(plain, 1):
        keybyte = key[(i + check * 489 + 12578 + chain) % len(key)]
        mask = ((check + 508) * 977 + i * 1005 + 23564 + chain) % 256
        raw = byte ^ keybyte ^ mask
        encrypted.append(raw)
        chain = (chain * 985 + raw + i * 711 + check) % 65536
    header = (1210, 0, len(plain), 0, 0, 17590, 11358, 5046, check ^ 11555)
    return b''.join(varint(n) for n in header) + encrypted


class FinalStaticTests(unittest.TestCase):
    def test_payload_split_and_integrity(self):
        data = payload(b'first', b'second section')
        self.assertEqual(_split_payload(data), (b'first', b'second section'))
        for bad in (b'!', data[:-1], data + b'!', b'QQ' + data[2:]):
            with self.subTest(bad=bad), self.assertRaises(Unsupported):
                _split_payload(bad)

    def test_lz_literals_backreference_and_limits(self):
        encoded = b'\x02abc\x80\x02'
        self.assertEqual(_decompress(b'XLgOohTJqqA' + block(encoded) + varint(6)), b'abcabc')
        with self.assertRaises(Unsupported):
            _decompress(b'XLgOohTJqqA' + block(b'\x80\x00') + varint(3))
        with self.assertRaises(Unsupported):
            _decompress(b'XLgOohTJqqA' + block(encoded) + varint(5))

    def test_instruction_checksum_and_position(self):
        fields = {1: -8, 2: (12176, 3), 3: (17563, 42), 4: b'synthetic'}
        for pos in (1, 2, 11, 42):
            source = instruction(7616, fields, pos)
            self.assertEqual(_instruction(source, pos), Instruction(7616, tuple(sorted(fields.items()))))
            corrupted = bytearray(source); corrupted[len(corrupted) // 2] ^= 1
            with self.assertRaises(Unsupported):
                _instruction(bytes(corrupted), pos)

    def test_instruction_mask_is_symmetric(self):
        key = b'private test key'
        self.assertEqual(_unmask(_unmask(b'\x00\x01\x02abc', key, 27), key, 27), b'\x00\x01\x02abc')
        with self.assertRaises(Unsupported):
            _unmask(b'input', b'', 1)

    def test_constant_candidates_checked_and_assumption_explicit(self):
        key = b'k3y'
        record = constant_record(b'synthetic constant', key)
        program = Program((), block(b'') + block(record), key, b'', None)
        with self.assertRaises(Unsupported):
            constant_candidates(program)
        self.assertEqual(constant_candidates(program, standard_libraries=True), (((4, b'synthetic constant'),),))
        bad = bytearray(record); bad[-1] ^= 1
        altered = Program((), block(b'') + block(bad), key, b'', None)
        self.assertEqual(constant_candidates(altered, standard_libraries=True), ((),))

    def test_wrapped_instructions_are_checked_and_position_sensitive(self):
        def wrap(data, pos, code):
            out = bytearray()
            size = len(data)
            if code == 4535:
                state = ((pos + 31433 + 29) * 505 + 9291 + 8234 + size * 17) % 65536
            elif code == 17879:
                state = ((pos + 31433 + 17) * 505 + 9291 + 8234 + pos * 19) % 65536
            elif code == 9470:
                state = ((pos + 31433) * 505 + 9291 + 8234 + pos * 31) % 65536
            elif code == 7070:
                state = ((pos + 31433 + 41) * 505 + 9291 + 8234 + pos * 11) % 65536
            else:
                state = ((pos + 31433) * 505 + 9291 + 8234) % 65536
            for i, value in enumerate(data, 1):
                if code == 4535:
                    high = state // 128
                    mask = (state + i * 53 + pos * 41 + size * 7 + high) % 256
                elif code == 17879:
                    mask = (state + i * 11 + pos * 23 + i % 5 * 31) % 256
                elif code == 9470:
                    high = state // 256
                    mask = (state + i * 37 + pos * 7 + high) % 256
                elif code == 7070:
                    high = state // 512
                    mask = (state + i * 43 + pos * 5 + i % 7 * 19 + high) % 256
                else:
                    mask = (state + i * 29 + pos * 13) % 256
                byte = value ^ mask
                out.append(byte)
                if code == 4535:
                    state = (state + byte * 31 + i * 17 + pos * 3 + high) % 65536
                elif code == 17879:
                    state = (state + byte * 19 + i * 29 + pos + byte % 7 * 43) % 65536
                elif code == 9470:
                    state = (state + byte * 23 + i * 13 + pos * 5 + high) % 65536
                elif code == 7070:
                    state = (state + byte * 13 + i * 31 + pos * 7 + high) % 65536
                else:
                    state = (state + byte * 17 + i * 11 + pos) % 65536
            return bytes(reversed(out)) if code in (17879, 7070) else bytes(out)
        pos = 17
        fields = {1: 3, 3: (17563, 29)}
        raw = instruction(7616, fields, pos)
        for code in (30283, 4535, 7070, 9470, 17879):
            with self.subTest(wrapper=code):
                encoded = wrap(raw, pos, code)
                wrapped = Instruction(code, ((4, encoded),))
                self.assertEqual(_unwrap_instruction(wrapped, pos), Instruction(7616, tuple(sorted(fields.items()))))
                damaged = bytearray(encoded); damaged[len(damaged) // 2] ^= 1
                with self.assertRaises(Unsupported):
                    _unwrap_instruction(Instruction(code, ((4, bytes(damaged)),)), pos)
        second_raw = instruction(7616, fields, pos + 1)
        sequence = Instruction(7538, children=(Instruction(10581), Instruction(30283, ((4, wrap(second_raw, pos + 1, 30283)),))))
        self.assertEqual(_unwrap_instruction(sequence, pos).children[1], Instruction(7616, tuple(sorted(fields.items()))))

    def test_child_block_integrity_with_synthetic_data(self):
        key, identifier, token, nonce, data = b'fixture-key', 71, 23, 3, b'synthetic child bytes'
        state = (30203 + identifier % 65536 + token % 65536 + nonce * 32758) % 65536
        feedback = (state + identifier % 251 + token % 251) % 65536
        encrypted = bytearray()
        for i, value in enumerate(data, 1):
            k = key[(nonce * 729 + i - 2) % len(key)]
            mask = (state + feedback + k + i * 841) % 256
            mask ^= (identifier + token + nonce * 17 + i * 841) % 256
            byte = value ^ mask
            encrypted.append(byte)
            feedback = (feedback * 387 + byte + k + i * 901) % 65536
            state = (state + k + byte + i * 841) % 65536
        tag = (feedback * 65536 + state) ^ ((identifier * 645 + token * 541 + nonce * 823 + 10027) % 2147483629)
        encrypted.extend(tag.to_bytes(4, 'little'))
        self.assertEqual(_decrypt_child_block(encrypted, 1, len(encrypted), identifier, token, nonce, key), data)
        encrypted[3] ^= 1
        with self.assertRaises(Unsupported):
            _decrypt_child_block(encrypted, 1, len(encrypted), identifier, token, nonce, key)
        self.assertNotEqual(_child_hash(identifier, token), _child_hash(identifier, token + 1))

    def test_other_wrapper_is_rejected_without_evaluation(self):
        text = 'return ({JaSB="abc", x=(function() error("NEVER EXECUTE") end)()}):x()'
        with self.assertRaises(Unsupported):
            analyze(text)

    @unittest.skipUnless(os.environ.get('GOOFY_FINAL_SAMPLE'), 'private V11 sample not supplied')
    def test_private_sample_is_analyzed_statically_only(self):
        text = Path(os.environ['GOOFY_FINAL_SAMPLE']).read_text('utf8')
        main, control = analyze(text)
        self.assertEqual((len(main.instructions), len(control.instructions)), (55, 80))
        self.assertEqual(main.seed_low_byte, 199)
        self.assertEqual(main.instructions[0].opcode, 7538)
        nested = children(main)
        self.assertEqual([(x.argument_count, len(x.program.instructions)) for x in nested], [(0, 20), (1, 44), (3, 92), (2, 9)])
        self.assertEqual(constant_candidates(nested[2].program, standard_libraries=True)[:2],
                         (((4, b'string'),), ((4, b'byte'),)))
        candidates = constant_candidates(main, standard_libraries=True)
        self.assertEqual(candidates[0], ((4, b'pcall'),))
        self.assertFalse(any(b'hello, world' in value for group in candidates if group for _, value in group))
        with self.assertRaises(Unsupported):
            analyze(text + '\n-- a different wrapper profile')


if __name__ == '__main__':
    unittest.main()
