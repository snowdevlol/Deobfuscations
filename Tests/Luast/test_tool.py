import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOOL = ROOT / 'Luast' / 'decompiler' / 'tool.py'
SAMPLE = ROOT / 'Decompliers' / 'Luast' / 'Samples' / 'attached_luast_sample.luau'
EXPECTED = Path(__file__).with_name('expected.luau')
EXPECTED_REPORT = Path(__file__).with_name('report.txt')
sys.path.insert(0, str(ROOT / 'Luast' / 'deobfuscator'))
from luastdeob.lexer import tokenize
from luastdeob.parser import parse
from luastdeob import ast_nodes as A


def unreported(output, report):
    tree = parse(output)
    section = report.split('Remaining Arena identifiers:\n', 1)[1].split('Unresolved global Arena references:\n', 1)[0]
    reported = set(re.findall(r'line \d+: (Arena\d+)\b', section))
    identifiers = {token.value for token in tokenize(output)
                   if token.kind == 'name' and re.fullmatch(r'Arena\d+', token.value)}
    loop_section = report.split('Unstructured while-true loops:\n', 1)[1].split('Remaining Arena identifiers:\n', 1)[0]
    loops_reported = len(re.findall(r'^line \d+$', loop_section, re.MULTILINE))
    loops = sum(isinstance(node, A.While) and isinstance(node.cond, A.TrueLit) for node in A.walk(tree))
    return identifiers - reported, max(0, loops - loops_reported)


def run_tool(source, options=()):
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        inp, out, report = root / 'input.lua', root / 'output.lua', root / 'report.txt'
        inp.write_text(source, encoding='utf-8')
        result = subprocess.run([sys.executable, str(TOOL), str(inp), '-o', str(out), '--report', str(report), *options],
                                capture_output=True, text=True, timeout=30)
        return result, out.read_text(encoding='utf-8') if out.exists() else None, report.read_text(encoding='utf-8') if report.exists() else None


class LuastToolTests(unittest.TestCase):
    def test_sample_is_deterministic_and_records_unresolved_states(self):
        result, output, report = run_tool(SAMPLE.read_text(encoding='utf-8'))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(output, EXPECTED.read_text(encoding='utf-8'))
        self.assertEqual(report, EXPECTED_REPORT.read_text(encoding='utf-8'))
        self.assertEqual(unreported(output, report), (set(), 0))
        self.assertIn('Input while-true loops: 28', report)
        self.assertIn('Remaining while-true loops: 11', report)
        self.assertIn('Use-before-define: not analyzed', report)
        self.assertIn('Unresolved inline function predicates:', report)
        self.assertIn('Remaining Arena identifiers:', report)
        self.assertTrue(re.search(r'\bArena\d+\b', output))

    def test_report_check_rejects_unreported_identifiers_and_loops(self):
        report = ('Unstructured while-true loops:\n'
                  'Remaining Arena identifiers:\n'
                  'Unresolved global Arena references:\n')
        self.assertEqual(unreported('print(Arena1)\nwhile true do break end\n', report), ({'Arena1'}, 1))
        report = ('Unstructured while-true loops:\nline 2\n'
                  'Remaining Arena identifiers:\nline 1: Arena1\n'
                  'Unresolved global Arena references:\n')
        self.assertEqual(unreported('print(Arena1)\nwhile true do break end\n', report), (set(), 0))

    def test_bounded_dispatch_preserves_scope_and_condition(self):
        source = '''local x = "outer"
local Arena1 = 0
while true do
  Arena1 += 10
  if Arena1 == 10 then
    local x = 12
    emit(x)
    Arena1 = if guard(x) then 1 else 2
  elseif Arena1 == 11 then
    emit(x)
    Arena1 = 3
  elseif Arena1 == 12 then
    emit("other")
    Arena1 = 3
  else
    break
  end
end
'''
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn('while true do', output)
        self.assertNotIn('Arena1', output)
        self.assertIn('guard(x)', output)
        self.assertIn('emit(x)', output)
        self.assertIn('Remaining while-true loops: 0', report)
        result, unchanged, _ = run_tool(source, ['--no-unflatten'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('while true do', unchanged)

    def test_proven_state_condition_does_not_trace_unreachable_cycle(self):
        source = '''local Arena1 = 0
while true do
  Arena1 += 10
  if Arena1 == 10 then
    Arena1 = if Arena1 == 10 then 1 else 0
  elseif Arena1 == 11 then
    print("done")
    break
  else
    break
  end
end
'''
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn('while true do', output)
        self.assertNotIn('Arena1', output)
        self.assertIn('print("done")', output)
        self.assertIn('Remaining while-true loops: 0', report)

    def test_cycle_is_not_guessed(self):
        source = '''local Arena1 = 0
while true do
  Arena1 += 10
  if Arena1 == 10 then
    Arena1 = 0
  else
    break
  end
end
'''
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('while true do', output)
        self.assertIn('line 2', report)

    def test_renaming_respects_lexical_shadowing_and_global_initializers(self):
        source = '''print(Arena1)
local Arena1 = Arena1
local function Arena2(Arena1)
  local Arena3 = Arena1
  return Arena3
end
do
  local Arena1 = Arena1
  print(Arena2(Arena1))
end
print(Arena1)
'''
        result, output, report = run_tool(source, ['--no-fold', '--no-unflatten', '--no-cleanup'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(len(re.findall(r'\bArena1\b', output)), 2)
        self.assertNotIn('Arena2', output)
        self.assertNotIn('Arena3', output)
        self.assertIn('Unresolved global Arena references:', report)
        self.assertIn('line 1: Arena1', report)
        self.assertIn('line 2: Arena1', report)
        result, unchanged, _ = run_tool(source, ['--no-fold', '--no-unflatten', '--no-cleanup', '--no-rename'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('local Arena1 = Arena1', unchanged)

    def test_error_reports_line_and_does_not_write_output(self):
        result, output, _ = run_tool('local x = 1\nif then\nend\n')
        self.assertNotEqual(result.returncode, 0)
        self.assertIsNone(output)
        self.assertIn('line 2', result.stderr)

    def test_flags_disable_folding_and_nil_cleanup(self):
        source = 'local x = nil\nif 3 * 4 == 12 then\n print(x)\nelse\n print(1)\nend\n'
        result, output, _ = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('local x\n', output)
        self.assertNotIn('3 * 4 == 12', output)
        result, output, _ = run_tool(source, ['--no-fold', '--no-cleanup'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('local x = nil', output)
        self.assertIn('3 * 4 == 12', output)

    def test_modulo_with_negative_operands_uses_lua_sign_rules(self):
        source = 'if -5 % 3 == 1 and false then print("bad") end\nif -5 % 3 == 1 then print("ok") else print("bad") end\nif 5 % -3 == -1 then print("ok2") else print("bad2") end\n'
        result, output, _ = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('print("ok")', output)
        self.assertIn('print("ok2")', output)
        self.assertNotIn('print("bad2")', output)

    def test_returned_public_keys_survive_dispatch_recovery(self):
        source = 'local Arena1 = 0\nwhile true do\n Arena1 += 10\n if Arena1 == 10 then\n return {Start = start, Stop = stop}\n else\n break\n end\nend\n'
        result, output, _ = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('Start = start', output)
        self.assertIn('Stop = stop', output)


def strict_check():
    result, output, report = run_tool(SAMPLE.read_text(encoding='utf-8'))
    if result.returncode:
        print(result.stderr, file=sys.stderr)
        return 1
    identifiers, loops = unreported(output, report)
    if identifiers or loops:
        print(f'Acceptance failed: unreported identifiers {sorted(identifiers)}; unreported loops {loops}.', file=sys.stderr)
        return 1
    print('Output parsed; remaining identifiers and while-true loops are recorded in the report.')
    return 0


if __name__ == '__main__':
    if '--strict' in sys.argv:
        raise SystemExit(strict_check())
    unittest.main()
