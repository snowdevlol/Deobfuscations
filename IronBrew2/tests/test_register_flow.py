# SPDX-License-Identifier: AGPL-3.0-only
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import image
import register_flow


class RegisterFlowTests(unittest.TestCase):
    def analyze(self, source, regs=('r0', 'r1', 'r2')):
        return register_flow.analyze(image.parse_source(source.encode()), set(regs))

    def test_loop_fixed_point_and_break_preserve_live_registers(self):
        report = self.analyze('local r0, r1, r2\nr0 = 1\nwhile r0 do '
                              'if r1 then r0 = r2 else break end end\nreturn r0\n')
        self.assertEqual(report['status'], 'conservative-structured-may-liveness')
        self.assertEqual(report['loop_headers'][0]['may_live'], ['r0', 'r1', 'r2'])
        self.assertEqual(report['entry_may_live'], [])
        self.assertEqual(report['semantic_equivalence_status'], 'not verified')

    def test_branches_join_and_assignments_kill_definitions(self):
        report = self.analyze('if r0 then r1 = r2 else r1 = r0 end\nreturn r1\n')
        self.assertEqual(report['entry_may_live'], ['r0', 'r2'])

    def test_unknown_statement_marks_incomplete_and_never_guesses(self):
        report = self.analyze('repeat r0 = r1 until r2\nreturn r0\n')
        self.assertEqual(report['status'], 'conservative-incomplete')
        self.assertEqual(report['entry_may_live'], ['r0', 'r1', 'r2'])

    def test_captured_registers_disable_complete_flow_and_internal_points_are_private(self):
        tree = image.parse_source(b'local r0; local f = function() return r0 end; return f()')
        report = register_flow.analyze(tree, {'r0'}, include_statements=True)
        self.assertEqual(report['status'], 'conservative-incomplete')
        self.assertEqual(report['captured_registers'], ['r0'])
        self.assertIn('_live_after', report)
        public = register_flow.analyze(tree, {'r0'})
        self.assertNotIn('_live_after', public)

    def test_budget_exhaustion_is_reported(self):
        with patch.object(register_flow, 'MAX_TRANSFERS', 1):
            report = self.analyze('r0 = r1\nreturn r0\n')
        self.assertEqual(report['status'], 'budget-exceeded')
        self.assertEqual(report['semantic_equivalence_status'], 'not verified')


if __name__ == '__main__':
    unittest.main()
