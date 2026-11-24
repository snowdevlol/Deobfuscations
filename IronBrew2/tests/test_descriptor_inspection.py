# SPDX-License-Identifier: AGPL-3.0-only
"""Static descriptor-family regressions; no untrusted Lua is executed."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'IronBrew2'))
import image
import profile_inference
import dispatch
from descriptor_inspection import FORMAT, decode_descriptor
from source_candidate import recover

FIXTURES = Path(__file__).parent / 'fixtures' / 'descriptor'


class DescriptorInspectionTests(unittest.TestCase):
    def test_generated_fixture_matches_generator_serializer_oracle(self):
        source = (FIXTURES / 'trusted.obfuscated.lua').read_bytes()
        profile = profile_inference.infer_profile(source)
        self.assertEqual(profile['format'], FORMAT)
        chunk = image.decode_image(image.extract_candidate(source), profile)
        oracle = json.loads((FIXTURES / 'instructions.json').read_text())
        self.assertEqual(len(chunk['instructions']), len(oracle))
        for ins, (opcode, a, b, c, typ, mask) in zip(chunk['instructions'], oracle):
            self.assertEqual((ins['virtual_opcode'], ins['a'], ins['b'], ins['type'], ins['constant_mask']),
                             (opcode, a, b, typ, mask))
            if typ in (0, 3): self.assertEqual(ins['c'], c)
            else: self.assertIsNone(ins['c'])
        self.assertEqual(chunk['parameters'], 0)
        self.assertEqual(chunk['functions'], [])
        ops = dispatch.prototype_opcodes(chunk)
        self.assertTrue(ops)
        self.assertEqual(set(dispatch.handler_candidates(source, ops)), {str(op) for op in ops})
        with self.assertRaisesRegex(image.InvalidImage, 'source reconstruction is not supported'):
            recover(source, profile, chunk)

    def test_synthetic_descriptor_types_constants_functions_and_data(self):
        # Independently constructed wire bytes. Constants always precede the
        # profile's randomized steps, even for nested prototypes.
        u32 = lambda n: int(n).to_bytes(4, 'little')
        u16 = lambda n: int(n).to_bytes(2, 'little')
        profile = {'format': FORMAT, 'primary_xor_key': 37,
                   'constant_mapping': [0, 1, 2, 3], 'preserve_line_info': False,
                   'chunk_steps': ['Instructions', 'Functions', 'ParameterCount']}
        constant = u32(2) + b'\x01\x01' + b'\x03' + u32(2) + b'hi'
        instructions = (u32(5) + bytes([1])
                        + bytes([0]) + u16(3) + u16(2) + u16(7) + u16(8)
                        + bytes([2 | (2 << 3)]) + u16(4) + u16(1) + u32(17)
                        + bytes([4]) + u16(5) + u16(3) + u32(65535)
                        + bytes([6 | (4 << 3)]) + u16(6) + u16(4) + u32(65538) + u16(9))
        child = u32(0) + u32(0) + u32(0) + bytes([2])
        plain = constant + instructions + u32(1) + child + bytes([0])
        encrypted = bytes(x ^ 37 for x in plain)
        chunk = decode_descriptor(encrypted, profile)
        self.assertEqual(chunk['constants'][0], {'kind': 'boolean', 'value': True})
        self.assertEqual(chunk['constants'][1]['base64'], 'aGk=')
        ins = chunk['instructions']
        self.assertEqual(ins[0], {'data': True, 'descriptor': 1})
        self.assertEqual((ins[1]['a'], ins[1]['b'], ins[1]['c']), (2, 7, 8))
        self.assertEqual((ins[2]['b'], ins[2]['c'], ins[2]['constant_mask']), (17, None, 2))
        self.assertEqual(ins[3]['b'], -1)
        self.assertEqual((ins[4]['b'], ins[4]['c'], ins[4]['constant_mask']), (2, 9, 4))
        self.assertEqual(chunk['functions'][0]['parameters'], 2)
        self.assertEqual(dispatch.prototype_opcodes(chunk), {3, 4, 5, 6})
        for malformed in (encrypted[:-1], encrypted + b'\x00'):
            with self.assertRaises(image.InvalidImage): decode_descriptor(malformed, profile)
        for malformed in ({**profile, 'chunk_steps': [[]]}, {**profile, 'primary_xor_key': True},
                          {**profile, 'constant_mapping': [0, 1, 2, 2]},
                          {**profile, 'preserve_line_info': True}):
            with self.assertRaises(image.InvalidImage): decode_descriptor(encrypted, malformed)

    def test_refuses_changed_instruction_skeleton_for_legacy_recovery(self):
        source = (FIXTURES / 'trusted.obfuscated.lua').read_bytes()
        profile = profile_inference.infer_profile(source)
        chunk = image.decode_image(image.extract_candidate(source), profile)
        with self.assertRaisesRegex(image.InvalidImage, 'source reconstruction is not supported'):
            recover(source, profile, chunk)
        with self.assertRaises(image.InvalidImage):
            image.decode_image(b'', {'format': 'unknown'})
        unminified = (FIXTURES / 'trusted.unminified.lua').read_bytes()
        original = b'Inst[3] = gBits16();'
        self.assertEqual(unminified.count(original), 1)
        modified = unminified.replace(original, b'Inst[3] = gBits32();', 1)
        with self.assertRaisesRegex(image.InvalidImage, 'instruction shape'):
            profile_inference.infer_profile(modified)

    @unittest.skipUnless(os.environ.get('IB2_PUBLIC_0391'), 'public sample is not redistributed')
    def test_pinned_real_sample_is_inspected_statically_not_executed(self):
        source = Path(os.environ['IB2_PUBLIC_0391']).read_bytes()
        self.assertEqual(hashlib.sha256(source).hexdigest(),
                         '0391ee1b4c92e0fbe8680212a003bb66781980567f62e2e7f5aab24bf671cc78')
        profile = profile_inference.infer_profile(source)
        self.assertEqual(profile['format'], FORMAT)
        chunk = image.decode_image(image.extract_candidate(source), profile)
        self.assertEqual(len(chunk['instructions']), 564)
        self.assertEqual(len(chunk['functions']), 103)
        with self.assertRaisesRegex(image.InvalidImage, 'source reconstruction is not supported'):
            recover(source, profile, chunk)

    @unittest.skipUnless(os.environ.get('IB2_PUBLIC_CORPUS_DIR'), 'public corpus is not redistributed')
    def test_pinned_public_corpus_is_inspected_statically(self):
        samples = {
            '004b0fc2847ecaca': ('004b0fc2847ecaca8cb6e9cb7ecf8df830d3aea9cf79784c9f919bb7a595b793', 25),
            '00917ac838264567': ('00917ac838264567821b07c74868b1e9f7bf2514e568e0480ec75d7db1b4aba5', 9),
            '018d419ed140eef5': ('018d419ed140eef57d6db4ddbb0affff76a33482bdb9dc0516a5f0ae55f6c7c9', 102),
            '02bd0d1e5640c371': ('02bd0d1e5640c37148f6a75ad59fac34723383cb3bb6ac1b882a9f6b25e0dc26', 101),
        }
        directory = Path(os.environ['IB2_PUBLIC_CORPUS_DIR'])
        for name, (expected_hash, count) in samples.items():
            with self.subTest(sample=name):
                source = (directory / (name + '.lua')).read_bytes()
                self.assertEqual(hashlib.sha256(source).hexdigest(), expected_hash)
                profile = profile_inference.infer_profile(source)
                self.assertEqual(profile['format'], FORMAT)
                chunk = image.decode_image(image.extract_candidate(source), profile)
                self.assertEqual(len(chunk['instructions']), count)
                with self.assertRaisesRegex(image.InvalidImage, 'source reconstruction is not supported'):
                    recover(source, profile, chunk)


if __name__ == '__main__': unittest.main()
