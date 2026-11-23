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


class LoopTests(unittest.TestCase):
    def test_supported_numeric_loop_ast(self):
        for name in ('loop_positive', 'loop_negative', 'loop_empty', 'loop_dynamic', 'loop_inner', 'loop_early_break', 'loop_nested_break', 'loop_break_suffix', 'control'):
            with self.subTest(name=name):
                tree = image.parse_source(recover(name).encode())
                self.assertTrue(any(isinstance(n, A.While) for n in A.walk(tree)))
        self.assertTrue(any(isinstance(n, A.Break) for n in A.walk(image.parse_source(recover('loop_early_break').encode()))))
        with self.assertRaises(image.InvalidImage):
            recover('infinite')

    def test_published_example_matches_recovery(self):
        example = ROOT / 'examples' / 'nested_break.recovered.lua'
        self.assertEqual(example.read_text(), recover('loop_nested_break'))

    def test_malformed_loop_structure_fails_closed(self):
        source = (FIXTURES / 'loop_positive.obfuscated.lua').read_bytes()
        profile = profile_inference.infer_profile(source)
        chunk = image.decode_image(image.extract_candidate(source), profile)
        # Corrupt the target, the backedge, the register and the loop body.
        for index, field, value in ((3, 'b', 10000), (7, 'b', -3),
                                    (7, 'a', 1), (3, 'a', 253)):
            with self.subTest(index=index, field=field, value=value):
                bad = copy.deepcopy(chunk)
                bad['instructions'][index][field] = value
                # Isolate reconstruction checks from the separate image-integrity check.
                with patch.object(image, 'decode_image', return_value=bad), self.assertRaises(image.InvalidImage) as err:
                    source_candidate.recover(source, profile, bad)
                self.assertNotIn('prototype does not match', str(err.exception))

    def test_nested_exit_to_outer_loop_fails_closed(self):
        source = (FIXTURES / 'loop_nested_break.obfuscated.lua').read_bytes()
        profile = profile_inference.infer_profile(source)
        bad = image.decode_image(image.extract_candidate(source), profile)
        # Redirect the inner break past the outer loop, not merely past the inner one.
        bad['instructions'][15]['b'] = 11
        with patch.object(image, 'decode_image', return_value=bad), self.assertRaisesRegex(
                image.InvalidImage, 'loop body exits its supported region'):
            source_candidate.recover(source, profile, bad)

    def test_profile_and_image_oracle(self):
        import json
        for name in ('loop_positive', 'loop_negative', 'loop_empty', 'loop_dynamic', 'loop_inner', 'loop_early_break', 'loop_nested_break', 'loop_break_suffix'):
            with self.subTest(name=name):
                source = (FIXTURES / (name + '.obfuscated.lua')).read_bytes()
                blob = image.extract_candidate(source)
                profile = profile_inference.infer_profile(source)
                oracle = json.loads((FIXTURES / (name + '.profile.json')).read_text())
                self.assertEqual(blob, (FIXTURES / (name + '.bin')).read_bytes())
                self.assertEqual(image.decode_image(blob, profile), image.decode_image(blob, oracle))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted synthetic samples')
    def test_numeric_loop_effects_and_directions(self):
        lua = os.environ['LUA51']
        harness = ROOT / 'tests' / 'loop_harness.lua'
        cases = {
            'loop_positive': ('positive',), 'loop_negative': ('negative',),
            'loop_empty': ('empty',), 'loop_inner': ('positive',),
            'control': ('positive',), 'loop_early_break': ('break', 'positive', 'break_later'),
            'loop_nested_break': ('break', 'positive', 'break_later'),
            'loop_break_suffix': ('break', 'positive', 'break_later'), 'loop_dynamic': ('positive', 'negative', 'empty', 'meta', 'meta_step', 'badstep'),
        }
        with tempfile.TemporaryDirectory() as tmp:
            for name, scenarios in cases.items():
                out = Path(tmp) / (name + '.lua')
                out.write_text(recover(name))
                for case in scenarios:
                    with self.subTest(name=name, case=case):
                        paths = [FIXTURES / (name + '.lua'), FIXTURES / (name + '.obfuscated.lua'), out]
                        traces = [subprocess.run([lua, str(harness), str(p), case], capture_output=True, check=True, timeout=5).stdout for p in paths]
                        if case not in ('meta', 'meta_step', 'badstep'):
                            self.assertEqual(traces[0], traces[1])
                        if case in ('meta', 'meta_step'):
                            self.assertNotEqual(traces[0], traces[1])
                        self.assertEqual(traces[1], traces[2])
                        altered = [subprocess.run([lua, str(harness), str(p), case, 'custom-unpack'], capture_output=True, check=True, timeout=5).stdout for p in paths[1:]]
                        self.assertEqual(altered[0], altered[1])

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted synthetic samples')
    def test_zero_step_keeps_vm_nontermination(self):
        lua = os.environ['LUA51']
        harness = ROOT / 'tests' / 'loop_harness.lua'
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'zero.lua'
            out.write_text(recover('loop_dynamic'))
            for path in (FIXTURES / 'loop_dynamic.obfuscated.lua', out):
                with self.subTest(path=path), self.assertRaises(subprocess.TimeoutExpired):
                    subprocess.run([lua, str(harness), str(path), 'zero_spin'],
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=0.4, check=False)


if __name__ == '__main__':
    unittest.main()
