from pathlib import Path
import unittest
from lift2src import convert

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT.parent / 'tests' / 'fixtures' / 'hello_lift.lua'
EXPECTED = '''-- reading aid, equivalence not proven
-- assumptions: A1 A2 A3 A5

local function f1(a)
    return "Hello, " .. a .. "!"
end

print(f1("Lua"))
'''

class Stage1Tests(unittest.TestCase):
    def test_hello_is_exact(self):
        result, report = convert(FIXTURE.read_text(encoding='utf8'))
        self.assertEqual(result, EXPECTED)
        self.assertTrue(report['idempotent'])

    def test_readable_output_is_idempotent(self):
        result, _ = convert(FIXTURE.read_text(encoding='utf8'))
        again, report = convert(result)
        self.assertEqual(again, result)
        self.assertTrue(report['idempotent'])

    def test_raw_fixtures_are_only_parsed(self):
        for name in ('raw_lift.lua', 'raw_lift_rev12.lua'):
            source = (ROOT / 'tests' / 'fixtures' / name).read_text(encoding='utf8')
            result, report = convert(source)
            self.assertIn('-- reading aid, equivalence not proven', result)
            self.assertIn('stages', report)

    def test_from_raw_runs_the_existing_cleanup_profile_first(self):
        source = (ROOT / 'tests' / 'fixtures' / 'raw_lift.lua').read_text(encoding='utf8')
        result, report = convert(source, from_raw=True)
        self.assertIn('cleanup', report)
        self.assertEqual(report['stages'][0], 'cleanup')
        self.assertIn('-- reading aid, equivalence not proven', result)

if __name__ == '__main__':
    unittest.main()
