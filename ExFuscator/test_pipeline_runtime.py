"""Regression tests for explicit quarantine and the authorized golden fixture.

Only the checked-in raw_lift.lua fixture may be run here. Never execute arbitrary
input or cleaned user submissions to verify semantics.
"""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from cleanup import cleanup, strip_lifter_noise, _checked_parse

ROOT = Path(__file__).parent
FIXTURES = ROOT / 'tests' / 'fixtures'


class PipelineRuntimeTests(unittest.TestCase):
    def test_consecutive_decoy_markers_do_not_swallow_indentation(self):
        source = ('  error("UNRESOLVED: DECOY_207 at instruction 19")\n'
                  '  error("UNRESOLVED: DECOY_205 at instruction 20")\n'
                  '  r19 = 1\n')
        report = {'decoys_removed': 0, 'close_markers_removed': 0}
        self.assertEqual(strip_lifter_noise(source, _checked_parse(source), report), '  r19 = 1\n')
        self.assertEqual(report['decoys_removed'], 2)

    def test_quarantine_is_opt_in_and_reported(self):
        source = 'error("UNRESOLVED: DECOY_1 at instruction 1")\n'
        active, report = cleanup(source)
        kept, quarantined = cleanup(source, quarantine={'decoy'})
        self.assertNotIn('DECOY_1', active)
        self.assertEqual(report['quarantined_passes'], [])
        self.assertIn('DECOY_1', kept)
        self.assertEqual(quarantined['quarantined_passes'], ['decoy'])
        with self.assertRaises(ValueError):
            cleanup(source, quarantine={'not-a-pass'})

    def test_unannotated_captured_closure_stays_unresolved(self):
        source = '''local UNRESOLVED_UPVALUES, UNRESOLVED_CLOSURE
local prototype_0, prototype_1
-- Recovered prototype 0; reachability and guards UNRESOLVED
prototype_0 = function()
  local r1
  r1 = UNRESOLVED_CLOSURE(prototype_1)
  do return r1 end
end
-- Recovered prototype 1; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 7; binding/lifetime UNRESOLVED
prototype_1 = function()
  local r1
  r1 = UNRESOLVED_UPVALUES[1]
  do return r1 end
end
'''
        result, report = cleanup(source)
        self.assertIn('UNRESOLVED_CLOSURE(prototype_1)', result)
        self.assertIn('UNRESOLVED_UPVALUES[1]', result)
        self.assertIn('prototype_1 = function()', result)
        self.assertEqual(report['upvalues_bound'], 0)

    def test_cli_rejects_non_lift(self):
        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory)
            source, output = directory / 'input.lua', directory / 'output.lua'
            for content in ('return "EXF1"', '-- prototype_0 = function() end\nreturn 1',
                            'local s = "prototype_1 = function() end"\nreturn s'):
                source.write_text(content)
                result = subprocess.run([sys.executable, str(ROOT / 'cleanup.py'), str(source),
                                         '-o', str(output)], capture_output=True, text=True, timeout=30)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('unsupported format', result.stderr)
                self.assertFalse(output.exists())

    def test_cli_quarantine_and_invalid_name(self):
        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory)
            source = directory / 'input.lua'
            output = directory / 'output.lua'
            source.write_text('prototype_0 = function()\nerror("UNRESOLVED: DECOY_1 at instruction 1")\nend\n')
            command = [sys.executable, str(ROOT / 'cleanup.py'), str(source), '-o', str(output)]
            result = subprocess.run(command + ['--quarantine=decoy', '--report'],
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn('DECOY_1', output.read_text())
            self.assertIn('Quarantined (not run): barrier, deadcode, decoy, entry, resolve, upvalues', result.stderr)
            result = subprocess.run(command + ['--quarantine=unknown'],
                                    capture_output=True, text=True, timeout=30)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('quarantine must be', result.stderr)

    def test_cli_only_forces_barrier_when_no_unresolved_code_is_present(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'input.lua'
            output = Path(directory) / 'output.lua'
            source.write_text('local prototype_0\nprototype_0 = function()\n  do return end\nend\n', encoding='utf8')
            result = subprocess.run([sys.executable, str(ROOT / 'cleanup.py'), str(source),
                                     '-o', str(output), '--quarantine=', '--report'],
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn('Quarantined (not run): barrier\n', result.stderr)
            self.assertIn('UNRESOLVED: runtime guards and environment have not been recovered', output.read_text(encoding='utf8'))
            self.assertIn('prototype_0(...)', output.read_text(encoding='utf8'))
            disabled = Path(directory) / 'disabled.lua'
            result = subprocess.run([sys.executable, str(ROOT / 'cleanup.py'), str(source),
                                     '-o', str(disabled), '--no-entry'],
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertNotIn('prototype_0(...)', disabled.read_text(encoding='utf8'))

    def test_conditional_policy_rejects_marker_free_nontrivial_shape(self):
        from cleanup import conditional_safety_quarantine
        for source in ('prototype_0 = function() print("unproved") end\n',
                       'prototype_0 = function() local r1 = 1 end\n',
                       'local prototype_0, prototype_1\nprototype_0 = function() do return end end\n'
                       'prototype_1 = function() external() end\n'):
            with self.subTest(source=source):
                self.assertEqual(conditional_safety_quarantine(source),
                                 {'barrier', 'decoy', 'resolve', 'upvalues', 'entry', 'deadcode'})

    def test_cli_forces_safety_even_with_empty_quarantine(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'input.lua'
            output = Path(directory) / 'output.lua'
            source.write_text('prototype_0 = function()\nerror("UNRESOLVED: DECOY_1 at instruction 1")\nend\n', encoding='utf8')
            result = subprocess.run([sys.executable, str(ROOT / 'cleanup.py'), str(source),
                                     '-o', str(output), '--quarantine=', '--report'],
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn('UNRESOLVED: runtime guards and environment have not been recovered', output.read_text(encoding='utf8'))
            self.assertIn('UNRESOLVED: DECOY_1', output.read_text(encoding='utf8'))
            self.assertIn('Quarantined (not run): barrier, deadcode, decoy, entry, resolve, upvalues', result.stderr)

    @unittest.skipUnless(shutil.which('lua5.4'), 'lua5.4 is not installed')
    def test_authorized_golden_fixture_stdout_byte_for_byte(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'output.lua'
            source = (FIXTURES / 'raw_lift.lua').read_text(encoding='utf8')
            cleaned, report = cleanup(source, disabled=(), quarantine=frozenset())
            self.assertEqual(report['quarantined_passes'], [])
            output.write_text(cleaned, encoding='utf8')
            result = subprocess.run([shutil.which('lua5.4'), '-E', str(output)], cwd=directory,
                                    env={'PATH': os.defpath}, capture_output=True, timeout=10)
            self.assertEqual(result.returncode, 0, result.stderr.decode(errors='replace'))
            self.assertEqual(result.stdout, (FIXTURES / 'expected_output.txt').read_bytes())


if __name__ == '__main__':
    unittest.main()
