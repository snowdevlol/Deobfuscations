"""Static transport and opcode inventory tests; never execute sample Lua."""
import os
from pathlib import Path
import unittest

from discover import discover_transport
from exfuscator import Unsupported
from exvm_transport import (BuildParameters, CheckParameters, Section, alphabet_for_seed,
                            checksum, split_sections, verify_sections, decode_opcode_table, decrypt_section)
from transport import InvalidData

BUILD = BuildParameters(2210514, 608761, 166109771, 1978561)
CHECK = CheckParameters(1889757, 4355, 29503, 45103, 44469, 27971, 33671)
SEED = 1036999549
SALT = 3155974103


class InverseTests(unittest.TestCase):
    def test_cpp_reference_values(self):
        # Produced by a separate C++ implementation of the inspected formulas.
        self.assertEqual(alphabet_for_seed(SEED, BUILD).hex(),
            '44762a3e2c31494e7c46475d5a7765597b51662d433027643361287936733d5f6e626c6f26565b2e3f3c7267782054756b57585e7d374234217a4f6a32396d35714d4b4152682b3a2440234c6355537025483b7e60504a453874292f69')
        self.assertEqual(BUILD.step(SEED), 670670943)
        self.assertEqual(BUILD.mix(SALT, 4444), 467643455)
        self.assertEqual(checksum(b'independent reference vector', SALT, CHECK), 1149841216)

    def test_section_decryption_cpp_reference(self):
        encrypted = bytes.fromhex('2aea2e0ab6937ac318db7579a2b77be91c1d9f4eb54a5299bcaf48caefedc9428f7f215594353a65')
        self.assertEqual(decrypt_section(encrypted, 723982, 9328723, BUILD),
                         b'synthetic section, independent reference')
        for key in (0, 2147483647, -1, True):
            with self.subTest(key=key), self.assertRaises(InvalidData):
                decrypt_section(encrypted, key, 9328723, BUILD)

    def test_framing_chain_and_corruption(self):
        payloads = [b'a' * 20, b'hello', bytes(range(32))]
        checks = [checksum(p, (SALT + (i + 1) * CHECK.section_multiplier) & 0xffffffff, CHECK)
                  for i, p in enumerate(payloads)]
        encoded = [checks[i] ^ (checks[i + 1] if i + 1 < len(checks) else SALT)
                   for i in range(len(checks))]
        state = BUILD.mix(SALT, 4444)
        data = bytearray()
        for payload, check in zip(payloads, encoded):
            header = len(payload).to_bytes(4, 'big') + check.to_bytes(4, 'big')
            for byte in header:
                state = BUILD.step(state)
                data.append(byte ^ (state & 255))
            data.extend(payload)
        sections = split_sections(bytes(data), SALT, BUILD)
        self.assertEqual([s.payload for s in sections], payloads)
        self.assertEqual(verify_sections(sections, SALT, CHECK), tuple(checks))
        corrupted = list(sections)
        corrupted[1] = Section(corrupted[1].encoded_checksum, b'xello')
        with self.assertRaises(InvalidData):
            verify_sections(corrupted, SALT, CHECK)
        with self.assertRaises(InvalidData):
            split_sections(bytes(data[:-1]), SALT, BUILD)

    def test_reject_bad_opcode_inputs(self):
        for payload in (b'', b'?', b'~' * 500):
            with self.subTest(payload=payload), self.assertRaises(InvalidData):
                decode_opcode_table(payload, SEED, SALT, BUILD)

    def test_unsupported_wrapper(self):
        with self.assertRaises(Unsupported):
            discover_transport('local mark="EXF1"; return 1')

    @unittest.skipUnless(os.environ.get('EXF_SAMPLE_DIR'), 'public samples not supplied')
    def test_public_samples_static_framing_and_opcode_inventory(self):
        root = Path(os.environ['EXF_SAMPLE_DIR'])
        for file, expected_seed, expected_salt, sizes in [
            ('out.lua', 1036999549, 3155974103, (2184, 13)),
            ('examples/user_sample_v52_obfuscated.lua', 1794489506, 1886057619, (11253, 24)),
        ]:
            with self.subTest(file=file):
                candidate = discover_transport((root / file).read_text(encoding='utf8'))
                self.assertEqual((candidate.build_seed, candidate.blob_salt), (expected_seed, expected_salt))
                self.assertEqual((len(candidate.blob), len(candidate.sections)), sizes)
                self.assertEqual(len(candidate.opcodes.entries), 214)
                self.assertEqual(len(candidate.opcodes.decoys), 100)
                self.assertEqual(len(candidate.opcodes.spot), 114)
                self.assertEqual(len(candidate.opcodes.jumps), 7)
                damaged = list(candidate.sections)
                first = damaged[0]
                damaged[0] = Section(first.encoded_checksum, bytes([first.payload[0] ^ 1]) + first.payload[1:])
                with self.assertRaises(InvalidData):
                    verify_sections(damaged, candidate.blob_salt, candidate.check)


if __name__ == '__main__':
    unittest.main()
