"""Static-only tests for the supplied lift and bounded block analysis."""
from pathlib import Path
import unittest

from cleanup import PASS_NAMES, cleanup, conditional_safety_quarantine

FIXTURE = Path(__file__).resolve().parent.parent / 'tests' / 'fixtures' / 'hello_lift.lua'
TARGET = 'local function f1(a)\n    return "Hello, " .. a .. "!"\nend\n\nprint(f1("Lua"))\n'


class HelloLiftTests(unittest.TestCase):
    def test_attached_lift_is_not_claimed_as_target(self):
        source = FIXTURE.read_text(encoding='utf8')
        protected = conditional_safety_quarantine(source)
        self.assertEqual(protected, {'barrier', 'decoy', 'resolve', 'upvalues', 'entry', 'deadcode'})
        # Exercise just the new pass, byte-for-byte. Unknown operations and
        # calls keep this whole prototype outside its proven subset.
        output, report = cleanup(source, disabled=PASS_NAMES - {'block-constants'}, quarantine=protected)
        self.assertEqual(output, source)
        self.assertEqual(report['block_conditions_folded'], 0)
        self.assertIn('UNRESOLVED_INSTRUCTION(151, 15)', output)
        self.assertNotEqual(output, TARGET)

    def test_closed_cross_block_integer_conditions(self):
        source = '''local prototype_0
prototype_0 = function()
  local r1, r2
  r1 = 200
  goto pc_2
  ::pc_2::
  r2 = r1 / r1
  if r2 > r1 then goto pc_3 end
  do return end
  ::pc_3::
  do return end
end
'''
        expected = source.replace('  if r2 > r1 then goto pc_3 end\n', '  \n')
        output, report = cleanup(source, disabled=PASS_NAMES - {'block-constants'})
        self.assertEqual(output, expected)
        self.assertEqual(report['block_conditions_folded'], 1)
        unchanged, disabled_report = cleanup(source, disabled=PASS_NAMES)
        self.assertEqual(unchanged, source)
        self.assertEqual(disabled_report['block_conditions_folded'], 0)

    def test_unknown_effects_and_merge_ambiguity_refuse_folding(self):
        source = '''local prototype_0
prototype_0 = function()
  local r1, r2
  r1 = 200
  goto pc_2
  ::pc_2::
  UNRESOLVED_INSTRUCTION(151, 15)
  r2 = r1 / r1
  if r2 > r1 then goto pc_3 end
  do return end
  ::pc_3::
  do return end
end
'''
        output, report = cleanup(source, disabled=PASS_NAMES - {'block-constants'})
        self.assertEqual(output, source)
        self.assertEqual(report['block_conditions_folded'], 0)
    def test_join_and_unknown_or_nonlocal_values_never_fold(self):
        cases = (
            '''local prototype_0
prototype_0 = function()
  local r1, r2
  if r1 > 0 then goto pc_2 end
  r2 = 1
  goto pc_3
  ::pc_2::
  r2 = 2
  ::pc_3::
  if r2 == 1 then goto pc_4 end
  ::pc_4::
  do return end
end
''',
            '''local prototype_0
prototype_0 = function()
  r1 = 200
  if r1 > 2 then goto pc_1 end
  ::pc_1::
  do return end
end
''',
            '''local prototype_0
prototype_0 = function()
  local r1
  if 9007199254740993 > 9007199254740992 then goto pc_1 end
  ::pc_1::
  do return end
end
''',
        )
        for source in cases:
            with self.subTest(source=source):
                output, report = cleanup(source, disabled=PASS_NAMES - {'block-constants'})
                self.assertEqual(output, source)
                self.assertEqual(report['block_conditions_folded'], 0)


if __name__ == '__main__':
    unittest.main()
