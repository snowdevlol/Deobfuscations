"""Static capture regressions; never execute an external partial lift."""
import sys
import unittest
from pathlib import Path

EXFUSCATOR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(EXFUSCATOR))
from cleanup import QUARANTINE_CANDIDATES, cleanup  # noqa: E402


class SharedUpvalueCellTests(unittest.TestCase):
    def test_capture_metadata_is_not_mistaken_for_bound_cells(self):
        # Fixed synthetic partial lift: descriptors alone cannot prove parent
        # register lifetime, sharing, closure identity, or CLOSE behavior.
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
-- UNRESOLVED entry, call bindings, guard behavior and 2 lifted operations.
'''
        result, report = cleanup(source, quarantine=QUARANTINE_CANDIDATES)
        self.assertIn('UNRESOLVED_UPVALUES[1]', result)
        self.assertIn('UNRESOLVED_CLOSURE(prototype_1)', result)
        self.assertIn('-- UNRESOLVED entry,', result)
        self.assertNotIn('local log, stats', result)
        self.assertEqual(report['upvalues_bound'], 0)
        self.assertEqual(report['entry_calls_added'], 0)


if __name__ == '__main__':
    unittest.main()
