"""Static regression checks for the checked-in partial lift.

The fixture represents a non-synthetic sample. Never execute it or its output;
its neighboring reference is not proof of original semantics or reachability.
"""
from pathlib import Path
import re
import unittest

from cleanup import cleanup
from exfuscator import _parse

FIXTURES = Path(__file__).parent / 'tests' / 'fixtures'


class PartialLiftRegressionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw = (FIXTURES / 'raw_lift.lua').read_text(encoding='utf8')
        cls.cleaned, cls.report = cleanup(cls.raw, quarantine={
            'decoy', 'resolve', 'states', 'upvalues', 'loops', 'numeric-loops',
            'linear', 'deadcode', 'barrier', 'entry'})

    def test_preserves_all_unresolved_errors_and_execution_barrier(self):
        pattern = r'error\("UNRESOLVED: [^"\n]+"\)'
        self.assertCountEqual(re.findall(pattern, self.raw), re.findall(pattern, self.cleaned))
        self.assertIn('error("UNRESOLVED: runtime guards', self.cleaned)
        self.assertIn('-- UNRESOLVED entry,', self.cleaned)
        self.assertEqual(self.report['decoys_removed'], 0)
        self.assertEqual(self.report['barrier_removed'], 0)
        _parse(self.cleaned)

    def test_unproven_state_upvalue_and_entry_passes_are_quarantined(self):
        self.assertEqual(self.report['state_machines_unflattened'], 0)
        self.assertEqual(self.report['upvalues_bound'], 0)
        self.assertEqual(self.report['entry_calls_added'], 0)
        for name in ('states', 'upvalues', 'entry'):
            self.assertIn(name, self.report['quarantined_passes'])


if __name__ == '__main__':
    unittest.main()
