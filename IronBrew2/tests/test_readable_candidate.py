# SPDX-License-Identifier: AGPL-3.0-only
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import image
import profile_inference
import readable_candidate
import source_candidate
from luastdeob import ast_nodes as A

FIXTURES = ROOT / 'tests' / 'fixtures'


def recover(name):
    source = (FIXTURES / (name + '.obfuscated.lua')).read_bytes()
    profile = profile_inference.infer_profile(source)
    return source_candidate.recover(source, profile, image.decode_image(image.extract_candidate(source), profile))


class ReadableTests(unittest.TestCase):
    def test_levels_and_loop_role_are_conservative(self):
        raw = recover('loop_nested_break')
        rendered, report = readable_candidate.render(raw, 'reconstructed')
        self.assertEqual(readable_candidate.render(raw, 'raw')[0], raw)
        self.assertIn('ib_loop_index_3', rendered)
        self.assertIn('ib_loop_index_7', rendered)
        self.assertIn('for ib_for_0 =', rendered)
        self.assertEqual(report['optimizations']['fixed_numeric_for_loops_reconstructed'], 1)
        self.assertIn('_env["print"]', rendered)
        self.assertIn('_unpack(', rendered)
        self.assertEqual(report['semantic_equivalence_status'], 'not verified')
        self.assertEqual(report['register_analysis'], 'conservative per-block def-use links; no CFG liveness or lifetime splitting')
        image.parse_source(rendered.encode())

    def test_published_readable_examples_match_current_output(self):
        raw = recover('loop_nested_break')
        for level in ('reconstructed', 'optimized'):
            with self.subTest(level=level):
                expected = (ROOT / 'examples' / ('nested_break.' + level + '.lua')).read_text()
                self.assertEqual(readable_candidate.render(raw, level)[0], expected)

    def test_natural_for_requires_fixed_integer_bounds_and_dead_control_register(self):
        raw = recover('loop_nested_break')
        variants = {
            'zero step': raw.replace('r2 = 1.0', 'r2 = 0.0', 1),
            'negative step': raw.replace('r2 = 1.0', 'r2 = -1.0', 1),
            'large bound': raw.replace('r1 = 3.0', 'r1 = 10001.0', 1),
            'dynamic step': raw.replace('r2 = 1.0', 'r2 = getstep()', 1),
            'control read after loop': raw.replace('end\nr0 = _env["print"]', 'end\nr0 = r0 + 1\nr0 = _env["print"]', 1),
            'control write in body': raw.replace('r3 = _index', 'r3 = _index\n    r1 = 9', 1),
            'index temporary escapes': raw.replace('r3 = _index', 'r3 = _index\n    r4 = _index', 1),
            'nested initializer reads outer index': raw.replace('local _index = r4 + _step', 'local _index = r4 + _index', 1),
        }
        for label, source in variants.items():
            with self.subTest(label=label):
                self.assertNotEqual(raw, source)
                out, report = readable_candidate.render(source, 'reconstructed')
                self.assertEqual(report['optimizations']['fixed_numeric_for_loops_reconstructed'], 0)
                self.assertNotIn('for ib_for_0 =', out)

    def test_literal_overwrite_only_with_no_intervening_operation(self):
        text = 'local r0, r1\nr0 = 1\nr0 = 2\nr1 = r0\nr1 = f()\nr1 = 3\nreturn r1\n'
        out, report = readable_candidate.render(text, 'optimized')
        self.assertEqual(report['optimizations']['adjacent_overwritten_literal_writes_removed'], 1)
        self.assertNotIn('ib_slot_0 = 1', out)
        self.assertIn('ib_slot_0 = 2', out)
        self.assertIn('f()', out)
        self.assertIn('ib_slot_1 = ib_slot_0', out)

    def test_no_optimization_crosses_call_branch_or_metamethod(self):
        text = 'local r0\nr0 = 1\nf()\nr0 = 2\nif r0 then r0 = obj.x end\nr0 = 3\nreturn r0\n'
        out, report = readable_candidate.render(text, 'optimized')
        self.assertEqual(report['optimizations']['adjacent_overwritten_literal_writes_removed'], 0)
        self.assertIn('f()', out)
        self.assertIn('obj.x', out)

    def test_straight_line_flow_stops_at_control_flow_and_calls(self):
        text = ('local r0, r1\nr0 = 1\nr1 = r0\nf()\nr1 = r0\n'
                'if r0 then r1 = r0 end\nreturn r1\n')
        _, report = readable_candidate.render(text, 'reconstructed')
        by_reg = {item['register']: item for item in report['inferred_variables']}
        flow = by_reg['r0']['straight_line_flow']
        self.assertEqual(flow['definitions'], 1)
        self.assertEqual(flow['linked_reads'], 1)
        self.assertEqual(flow['unresolved_reads'], 2)
        self.assertEqual(flow['longest_statement_span'], 1)
        self.assertEqual(by_reg['r0']['lifetime'], 'not-inferred-across-control-flow')

    def test_role_is_not_assumed_if_register_is_reused(self):
        text = 'local r3\nr3 = _index\nr3 = 1\nreturn r3\n'
        _, report = readable_candidate.render(text, 'reconstructed')
        self.assertEqual(report['inferred_variables'][0]['role'], 'vm-register-slot')

    def test_name_collision_rejected(self):
        with self.assertRaisesRegex(image.InvalidImage, 'collision'):
            readable_candidate.render('local r0\nlocal ib_slot_0\nr0 = 1\nreturn r0\n', 'reconstructed')

    def test_report_on_success_and_refusal_without_overwriting_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            out, report = Path(tmp) / 'candidate.lua', Path(tmp) / 'report.json'
            command = [sys.executable, str(ROOT / 'image.py'), str(FIXTURES / 'loop_nested_break.obfuscated.lua'),
                       '--infer-profile', '--source', str(out), '--source-level', 'optimized', '--recovery-report', str(report)]
            p = subprocess.run(command, capture_output=True, check=False, timeout=15)
            self.assertEqual(p.returncode, 0, p.stderr)
            self.assertEqual(json.loads(report.read_text())['status'], 'candidate')
            self.assertIn('ib_loop_index', out.read_text())
            out.write_text('preserve')
            command[2] = str(FIXTURES / 'partial.obfuscated.lua')
            p = subprocess.run(command, capture_output=True, check=False, timeout=15)
            self.assertNotEqual(p.returncode, 0)
            self.assertEqual(out.read_text(), 'preserve')
            refused = json.loads(report.read_text())
            self.assertEqual(refused['status'], 'refused')
            self.assertIn('reason', refused)
            self.assertEqual(refused['semantic_equivalence_status'], 'not verified')

    def test_report_collision_does_not_modify_input(self):
        with tempfile.TemporaryDirectory() as tmp:
            inp = Path(tmp) / 'input.lua'
            inp.write_bytes((FIXTURES / 'simple.obfuscated.lua').read_bytes())
            before = inp.read_bytes()
            p = subprocess.run([sys.executable, str(ROOT / 'image.py'), str(inp), '--infer-profile',
                                '--source', str(Path(tmp) / 'out.lua'), '--recovery-report', str(inp)],
                               capture_output=True, check=False, timeout=15)
            self.assertNotEqual(p.returncode, 0)
            self.assertEqual(inp.read_bytes(), before)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted synthetic samples')
    def test_loop_levels_preserve_empty_negative_and_nested_behavior(self):
        lua = os.environ['LUA51']
        harness = ROOT / 'tests' / 'loop_harness.lua'
        with tempfile.TemporaryDirectory() as tmp:
            for sample, case in (('loop_empty', 'positive'), ('loop_negative', 'negative'),
                                 ('loop_nested_break', 'break_later'), ('loop_dynamic', 'badstep')):
                raw = recover(sample)
                expected = subprocess.run([lua, str(harness), str(FIXTURES / (sample + '.obfuscated.lua')), case],
                                          capture_output=True, check=True, timeout=5).stdout
                for level in ('raw', 'reconstructed', 'optimized'):
                    with self.subTest(sample=sample, level=level):
                        path = Path(tmp) / 'candidate.lua'
                        path.write_text(readable_candidate.render(raw, level)[0])
                        actual = subprocess.run([lua, str(harness), str(path), case],
                                                capture_output=True, check=True, timeout=5).stdout
                        self.assertEqual(actual, expected)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted synthetic samples')
    def test_zero_step_still_does_not_terminate_in_any_level(self):
        lua = os.environ['LUA51']
        harness = ROOT / 'tests' / 'loop_harness.lua'
        raw = recover('loop_dynamic')
        with tempfile.TemporaryDirectory() as tmp:
            for level in ('raw', 'reconstructed', 'optimized'):
                with self.subTest(level=level):
                    path = Path(tmp) / (level + '.lua')
                    path.write_text(readable_candidate.render(raw, level)[0])
                    with self.assertRaises(subprocess.TimeoutExpired):
                        subprocess.run([lua, str(harness), str(path), 'zero_spin'],
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=0.4)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted synthetic samples')
    def test_metamethods_and_custom_unpack_are_preserved(self):
        lua = os.environ['LUA51']
        with tempfile.TemporaryDirectory() as tmp:
            for sample in ('math', 'metatable', 'results_args', 'loop_dynamic', 'comparisons'):
                raw = recover(sample)
                harness = ROOT / 'tests' / ('loop_harness.lua' if sample == 'loop_dynamic' else
                                             'branch_harness.lua' if sample == 'comparisons' else 'harness.lua')
                for case in (('meta_step',) if sample == 'loop_dynamic' else
                             ('objects_true',) if sample == 'comparisons' else ('custom-unpack',)):
                    expected = subprocess.run([lua, str(harness), str(FIXTURES / (sample + '.obfuscated.lua')), case],
                                              capture_output=True, check=True, timeout=5).stdout
                    for level in ('raw', 'reconstructed', 'optimized'):
                        with self.subTest(sample=sample, case=case, level=level):
                            path = Path(tmp) / 'candidate.lua'
                            path.write_text(readable_candidate.render(raw, level)[0])
                            actual = subprocess.run([lua, str(harness), str(path), case],
                                                    capture_output=True, check=True, timeout=5).stdout
                            self.assertEqual(actual, expected)


if __name__ == '__main__':
    unittest.main()
