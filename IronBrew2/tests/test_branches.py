# SPDX-License-Identifier: AGPL-3.0-only
import os
import copy
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import image
import profile_inference
import source_candidate
from luastdeob import ast_nodes as A

FIXTURES = ROOT / 'tests' / 'fixtures'


def recover(name):
    source = (FIXTURES / (name + '.obfuscated.lua')).read_bytes()
    profile = profile_inference.infer_profile(source)
    chunk = image.decode_image(image.extract_candidate(source), profile)
    return source_candidate.recover(source, profile, chunk)


class BranchTests(unittest.TestCase):
    def test_outputs_structured_ast_while_unsupported_path_fails(self):
        for sample in ('choice', 'compare', 'branch_nested', 'comparisons'):
            with self.subTest(sample=sample):
                text = recover(sample)
                tree = image.parse_source(text.encode())
                self.assertTrue(any(isinstance(n, A.If) for n in A.walk(tree)))
        self.assertEqual(recover('choice').count('\"done\"'), 1)
        with self.assertRaises(image.InvalidImage):
            recover('partial')

    def test_branch_profile_and_bytes_oracle(self):
        import json
        for sample in ('choice', 'compare', 'branch_nested', 'comparisons', 'partial'):
            with self.subTest(sample=sample):
                source = (FIXTURES / (sample + '.obfuscated.lua')).read_bytes()
                profile = profile_inference.infer_profile(source)
                oracle = json.loads((FIXTURES / (sample + '.profile.json')).read_text())
                blob = image.extract_candidate(source)
                self.assertEqual(blob, (FIXTURES / (sample + '.bin')).read_bytes())
                self.assertEqual(image.decode_image(blob, profile), image.decode_image(blob, oracle))

    def test_invalid_branch_targets_fail_closed(self):
        source = (FIXTURES / 'choice.obfuscated.lua').read_bytes()
        profile = profile_inference.infer_profile(source)
        chunk = image.decode_image(image.extract_candidate(source), profile)
        for offset in (10000, -10000, -2):
            with self.subTest(offset=offset):
                bad = copy.deepcopy(chunk)
                bad['instructions'][1]['b'] = offset
                # Isolate reconstruction checks from the separate image-integrity check.
                with patch.object(image, 'decode_image', return_value=bad), self.assertRaises(image.InvalidImage) as err:
                    source_candidate.recover(source, profile, bad)
                self.assertNotIn('prototype does not match', str(err.exception))

    def test_output_limit_and_branch_depth_fail_closed(self):
        from unittest.mock import patch
        with patch.object(source_candidate, 'MAX_BRANCH_DEPTH', 0), self.assertRaises(image.InvalidImage):
            recover('choice')
        with patch.object(source_candidate, 'MAX_COMPILED_STEPS', 3), self.assertRaises(image.InvalidImage):
            recover('choice')
        with patch.object(source_candidate, 'MAX_OUTPUT', 100), self.assertRaises(image.InvalidImage):
            recover('comparisons')

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic differential tests')
    def test_both_branches_and_metamethod_order(self):
        lua = os.environ['LUA51']
        harness = ROOT / 'tests' / 'branch_harness.lua'
        scenarios = {
            'choice': ('true', 'false', 'zero', 'nil'),
            'branch_nested': ('false', 'true', 'both'),
            'compare': ('true', 'false', 'objects_true', 'objects_false'),
            'comparisons': ('true', 'false', 'objects_true', 'objects_false'),
        }
        with tempfile.TemporaryDirectory() as tmp:
            for sample, cases in scenarios.items():
                out = Path(tmp) / (sample + '.lua')
                out.write_text(recover(sample))
                for case in cases:
                    with self.subTest(sample=sample, case=case):
                        paths = [FIXTURES / (sample + '.lua'), FIXTURES / (sample + '.obfuscated.lua'), out]
                        traces = [subprocess.run([lua, str(harness), str(p), case], capture_output=True, check=True).stdout for p in paths]
                        # The obfuscator can itself alter metamethod behavior;
                        # compare with original for primitive scenarios only.
                        if not case.startswith('objects_'):
                            self.assertEqual(traces[0], traces[1])
                        if sample == 'comparisons' and case.startswith('objects_'):
                            self.assertNotEqual(traces[0], traces[1])
                        self.assertEqual(traces[1], traces[2])
                        altered = [subprocess.run([lua, str(harness), str(p), case, 'custom-unpack'], capture_output=True, check=True).stdout for p in paths[1:]]
                        self.assertEqual(altered[0], altered[1])


if __name__ == '__main__':
    unittest.main()
