"""Structure regressions: runtime is restricted to the two golden fixtures."""
from pathlib import Path
import re
import resource
import shutil
import subprocess
import sys
import tempfile
import unittest

from cleanup import _checked_parse
from structure import HEADER, fold, funcs, report_text, structure

ROOT = Path(__file__).resolve().parent
FIXTURES = ROOT / 'tests' / 'fixtures'


def limit_lua():
    for key, value in ((resource.RLIMIT_CPU, 5), (resource.RLIMIT_AS, 512 * 1024 ** 2),
                       (resource.RLIMIT_FSIZE, 1024 ** 2), (resource.RLIMIT_NOFILE, 32)):
        resource.setrlimit(key, (value, value))


def source(body, args='a'):
    return ('local prototype_0\nprototype_0 = function(' + args + ')\n'
            + body + '\nend\nprototype_0(...)\n')


class FoldTests(unittest.TestCase):
    def test_single_use_adjacent_local_field_read(self):
        text = source('  local r12, r13\n  r12 = a.w\n  r13 = r12 * 31\n  do return r13 end')
        output, stats = fold(text, _checked_parse(text))
        self.assertEqual(stats, {'folded': 1, 'fold_skipped': 0, 'fold_skipped_details': []})
        self.assertIn('r13 = a.w * 31', output)
        self.assertNotIn('r12 = a.w', output)
        _checked_parse(output)

    def test_reused_or_captured_local_and_intervening_comment_stay_unchanged(self):
        bodies = [
            '  local r12, r13\n  r12 = a.w\n  r13 = r12 * 31\n  do return r12, r13 end',
            '  local r12, r13\n  local x = function() return r12 end\n  r12 = a.w\n  r13 = r12 * 31\n  do return r13 end',
            '  local r12, r13\n  r12 = a.w\n  -- keep this comment\n  r13 = r12 * 31\n  do return r13 end',
            '  local r12\n  r12 = a.w\n  r13 = r12 * 31\n  do return r13 end',
        ]
        for body in bodies:
            with self.subTest(body=body):
                text = source(body)
                output, stats = fold(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['folded'], 0)
                self.assertEqual(stats['fold_skipped'], 1)

    def test_side_effect_and_second_assignment_are_not_folded(self):
        for body in ('  local r12, r13\n  r12 = a.w\n  print(1)\n  r13 = r12 * 31',
                     '  local r12, r13\n  r12 = a.w\n  r12 = a.w\n  r13 = r12 * 31'):
            text = source(body)
            output, stats = fold(text, _checked_parse(text))
            self.assertEqual(output, text)
            self.assertEqual(stats['folded'], 0)


class FunctionTests(unittest.TestCase):
    def test_unescaped_entry_is_renamed_as_a_local_function(self):
        text = source('  do return a end')
        output, stats = funcs(text, _checked_parse(text))
        self.assertEqual(stats, {'functions_named': 1, 'functions_skipped': 0, 'functions_skipped_details': []})
        self.assertIn('local function f1(a)', output)
        self.assertIn('f1(...)', output)
        self.assertNotIn('prototype_0', output)
        _checked_parse(output)

    def test_escaping_or_referenced_entry_stays_unchanged(self):
        for text in (source('  do return a end') + 'local escaped = prototype_0\n',
                     'local prototype_0\nprototype_0 = function() return prototype_0 end\nprototype_0(...)\n',
                     'local prototype_0\ngoto done\nprototype_0 = function() end\n::done::\nprototype_0(...)\n'):
            with self.subTest(text=text):
                output, stats = funcs(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['functions_named'], 0)
                self.assertGreaterEqual(stats['functions_skipped'], 1)

    def test_function_name_collision_is_rejected(self):
        text = 'local f1 = 1\n' + source('  do return a end')
        output, stats = funcs(text, _checked_parse(text))
        self.assertEqual(output, text)
        self.assertEqual(stats['functions_named'], 0)


class PipelineTests(unittest.TestCase):
    def test_flags_are_independent_and_header_is_three_lines(self):
        fixture = (FIXTURES / 'raw_lift.lua').read_text(encoding='utf8')
        output, stats, _ = structure(fixture, no_fold=True, no_funcs=True)
        self.assertTrue(output.startswith(HEADER))
        self.assertEqual(len(HEADER.splitlines()), 3)
        self.assertNotIn('error("UNRESOLVED: runtime guards and environment have not been recovered")', output)
        self.assertIn('prototype_0 = function', output)
        self.assertEqual(stats['folded'], 0)
        self.assertEqual(stats['functions_named'], 0)
        _checked_parse(output)

    def test_remaining_structures_are_reported_by_exact_output_line(self):
        fixture = (FIXTURES / 'raw_lift.lua').read_text(encoding='utf8')
        output, stats, _ = structure(fixture)
        report = report_text(output, stats)
        for name, pattern in [('register', r'\br\d+\b'), ('goto', r'\bgoto\s+\w+'),
                              ('pc', r'\bpc_\d+\b'), ('pack', r'\btable\.(?:pack|unpack)\b'),
                              ('captures', r'\b(?:__captures|__capture_cell_r\d+)\b')]:
            locations = [str(i) for i, line in enumerate(output.splitlines(), 1) if re.search(pattern, line)]
            self.assertTrue(locations, f'{name} absent: update this interim regression')
            self.assertIn(f"Remaining {name}: lines={','.join(locations)}; reason=", report)

    def test_cli_does_not_overwrite_input_or_existing_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            input_path = directory / 'in.lua'
            input_path.write_text(source('  do return a end'), encoding='utf8')
            out = directory / 'in.readable.lua'
            out.write_text('keep', encoding='utf8')
            command = [sys.executable, str(ROOT / 'structure.py'), str(input_path), '-o', str(out)]
            result = subprocess.run(command, capture_output=True, timeout=30)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(out.read_text(encoding='utf8'), 'keep')

    @unittest.skipUnless(shutil.which('lua5.4'), 'lua5.4 is not installed')
    def test_authorized_fixtures_stdout_matches_expected_after_each_stage(self):
        expected = (FIXTURES / 'expected_output.txt').read_bytes()
        for filename in ('raw_lift.lua', 'raw_lift_rev12.lua'):
            for flags in (['--no-funcs'], []):
                with self.subTest(fixture=filename, flags=flags), tempfile.TemporaryDirectory() as tmp:
                    output = Path(tmp) / 'result.readable.lua'
                    command = [sys.executable, str(ROOT / 'structure.py'), str(FIXTURES / filename),
                               '-o', str(output), '--report', *flags]
                    result = subprocess.run(command, capture_output=True, timeout=90)
                    self.assertEqual(result.returncode, 0, result.stderr.decode(errors='replace'))
                    run = subprocess.run([shutil.which('lua5.4'), '-E', str(output)], cwd=tmp,
                                         env={'PATH':'/usr/bin:/bin', 'HOME':tmp}, capture_output=True,
                                         timeout=7, preexec_fn=limit_lua)
                    self.assertEqual(run.returncode, 0, run.stderr.decode(errors='replace'))
                    self.assertEqual(run.stdout, expected)


if __name__ == '__main__':
    unittest.main()
