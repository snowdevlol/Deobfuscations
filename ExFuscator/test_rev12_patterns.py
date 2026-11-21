"""Focused regressions for rev-12 placeholder spellings and adjacent markers."""
import unittest

from cleanup import PASS_NAMES, cleanup


class Rev12PatternTests(unittest.TestCase):
    def test_environment_and_global_lookup_dot_and_bracket_forms(self):
        source = '''local env_dot = UNRESOLVED_ENV.print
local env_bracket = UNRESOLVED_ENV["print"]
local global_dot = UNRESOLVED_GETGLOBAL("table").concat
local global_bracket = UNRESOLVED_GETGLOBAL("table")["concat"]
return env_dot, env_bracket, global_dot, global_bracket
'''
        result, report = cleanup(source, disabled=PASS_NAMES - {'resolve'})
        self.assertIn('local env_dot = print', result)
        self.assertIn('local env_bracket = print', result)
        self.assertIn('local global_dot = table.concat', result)
        self.assertIn('local global_bracket = table.concat', result)
        self.assertNotIn('UNRESOLVED_GETGLOBAL', result)
        self.assertGreaterEqual(report['placeholders_resolved'], 4)

    def test_adjacent_decoy_marker_statements_are_all_removed(self):
        source = '''local function f()
  error("UNRESOLVED: DECOY_1 at instruction 1")
  error("UNRESOLVED: DECOY_2 at instruction 2")
  error("UNRESOLVED: DECOY_3 at instruction 3")
end
return f
'''
        result, report = cleanup(source, disabled=PASS_NAMES - {'decoy'})
        self.assertNotIn('UNRESOLVED: DECOY_', result)
        self.assertEqual(report['decoys_removed'], 3)


if __name__ == '__main__':
    unittest.main()
