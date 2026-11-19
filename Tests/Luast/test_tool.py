import json
import re
import shutil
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
sys.path.insert(0, str(ROOT / 'Luast' / 'decompiler'))
from tool import true_loop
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
    loops = sum(true_loop(node) for node in A.walk(tree))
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
        self.assertIn('Remaining while-true loops: 7', report)
        self.assertIn('Potential reads of locals declared without a value or with nil before a later assignment:', report)
        self.assertIn('Assignment analysis is conservative', report)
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

    def test_parenthesized_and_truthy_constant_loops_are_reported(self):
        for condition in ('(true)', 'not false', '0', '"text"'):
            source = f'while {condition} do\n  print("still here")\nend\n'
            result, output, report = run_tool(source)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn('Remaining while-true loops: 1', report)
            self.assertIn('line 1', report.split('Remaining Arena identifiers:', 1)[0])
            self.assertEqual(unreported(output, report), (set(), 0))

    def test_nested_loop_control_does_not_escape_dispatcher(self):
        source = '''local Arena1 = 0
while true do
  if Arena1 == 0 then
    for i = 1, 4 do
      if i == 2 then continue end
      if i == 3 then break end
      emit(i)
    end
    Arena1 = 1
  else
    break
  end
end
'''
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn('while true do', output)
        self.assertIn('continue', output)
        self.assertIn('break', output)
        self.assertIn('Remaining while-true loops: 0', report)
        source = source.replace('    Arena1 = 1', '    if flag then break end\n    Arena1 = 1')
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('while true do', output)
        self.assertIn('line 2', report)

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
    Arena1 = if first() then 1 else 2
  elseif Arena1 == 11 then
    Arena1 = if second() then 0 else 3
  elseif Arena1 == 12 then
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

    def test_self_loop_is_structured_with_scoped_condition(self):
        for transition in ('if guard(localValue) then 0 else 1', 'if guard(localValue) then 1 else 0'):
            source = f'''local Arena1 = 0
while true do
  Arena1 += 10
  if Arena1 == 10 then
    local localValue = nextValue()
    emit(localValue)
    Arena1 = {transition}
  elseif Arena1 == 11 then
    emit("exit")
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
            self.assertIn('repeat\n', output)
            self.assertIn('guard(localValue)', output)
            self.assertIn('Remaining while-true loops: 0', report)

    def test_linear_multi_state_cycle_is_structured(self):
        source = '''local Arena1 = 0
while true do
  Arena1 += 10
  if Arena1 == 10 then
    local x = beginIteration()
    emit(x)
    Arena1 = 1
  elseif Arena1 == 11 then
    local x = nextValue()
    Arena1 = if guard(x) then 2 else 3
  elseif Arena1 == 12 then
    emit("continue")
    Arena1 = 0
  else
    emit("exit")
    break
  end
end
'''
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn('while true do', output)
        self.assertNotIn('Arena1', output)
        self.assertIn('repeat\n', output)
        self.assertIn('guard(x)', output)
        self.assertIn('Remaining while-true loops: 0', report)

    def test_self_loop_runtime_when_luau_is_available(self):
        module = ROOT / 'DiscordBot' / 'node_modules' / 'luau-web' / 'src' / 'index.js'
        node = shutil.which('node')
        if not node or not module.exists():
            self.skipTest('Luau runtime not installed')
        programs = []
        for reverse in (False, True):
            yes, no = ('1', '0') if reverse else ('0', '1')
            source = f'''local total = 0
local Arena1 = 0
while true do
  Arena1 += 10
  if Arena1 == 10 then
    local localValue = tick()
    total += localValue
    Arena1 = if guard(localValue) then {yes} else {no}
  elseif Arena1 == 11 then
    emit(total)
    break
  else
    break
  end
end
return total
'''
            result, output, _ = run_tool(source)
            self.assertEqual(result.returncode, 0, result.stderr)
            programs.append([source, output, reverse])
        for reverse in (False, True):
            yes, no = ('3', '2') if reverse else ('2', '3')
            source = f'''local total = 0
local Arena1 = 0
while true do
  Arena1 += 10
  if Arena1 == 10 then
    local localValue = tick()
    emit(localValue)
    total += localValue
    Arena1 = 1
  elseif Arena1 == 11 then
    local localValue = tick()
    total += localValue
    Arena1 = if guard(localValue) then {yes} else {no}
  elseif Arena1 == 12 then
    emit(total)
    Arena1 = 0
  else
    emit(total)
    break
  end
end
return total
'''
            result, output, _ = run_tool(source)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertNotIn('while true do', output)
            programs.append([source, output, reverse])
        source = '''local total = 0
local Arena1 = 0
while true do
  if Arena1 == 0 then
    for i = 1, 5 do
      if i == 2 then continue end
      if i == 4 then break end
      total += i
      emit(i)
    end
    Arena1 = 1
  else
    break
  end
end
return total
'''
        result, output, _ = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        programs.append([source, output, False])
        source = '''local function values() return 1, 2 end
local a, b = if 1 + 1 == 2 then values() else 0
assert(a == 1 and b == nil)
emit(a)
return a
'''
        result, output, _ = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        programs.append([source, output, False])
        script = '''
const {LuauState} = await import(process.argv[1]);
const programs = JSON.parse(process.argv[2]);
const state = await LuauState.createAsync();
try {
  for (const [before, after, reverse] of programs) {
    const guard = reverse ? 'value >= 4' : 'value < 4';
    const code = `local count = 0\nlocal log = {}\nlocal function tick() count += 1; table.insert(log, "tick:" .. count); return count end\nlocal function guard(value) table.insert(log, "guard:" .. value); return ${guard} end\nlocal function emit(value) table.insert(log, "emit:" .. value) end\nlocal function before()\n${before}\nend\nlocal function after()\n${after}\nend\ncount = 0; table.clear(log); local a = before(); local expected = table.concat(log, "|")\ncount = 0; table.clear(log); local b = after(); assert(a == b and expected == table.concat(log, "|"))`;
    await state.loadstring(code, '=trusted-test', true)();
  }
} finally { state.destroy(); }
'''
        result = subprocess.run([node, '--input-type=module', '-e', script, module.as_uri(), json.dumps(programs)],
                                capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)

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

    def test_assignment_analysis_tracks_scopes_and_branch_paths(self):
        source = '''local Arena1
print(Arena1)
Arena1 = 4
print(Arena1)
do
  local Arena1 = nil
  print(Arena1)
end
local Arena2
if flag then
  Arena2 = 1
else
  Arena2 = 2
end
print(Arena2)
local Arena3
if flag then Arena3 = 1 end
print(Arena3)
print(Arena4)
local Arena4 = 7
'''
        result, _, report = run_tool(source, ['--no-fold', '--no-unflatten', '--no-cleanup'])
        self.assertEqual(result.returncode, 0, result.stderr)
        section = report.split('Potential reads of locals declared without a value or with nil before a later assignment:\n', 1)[1].split('Unresolved global Arena reads in input', 1)[0]
        self.assertIn('line 2: Arena1 (declared line 1)', section)
        self.assertIn('line 7: Arena1 (declared line 6)', section)
        self.assertIn('line 18: Arena3 (declared line 16)', section)
        self.assertNotIn('line 4: Arena1', section)
        self.assertNotIn('line 15: Arena2', section)
        self.assertIn('line 19: Arena4', report.split('Unresolved global Arena reads in input', 1)[1])

    def test_assignment_analysis_reports_loop_and_closure_uncertainty(self):
        source = '''local Arena1
while flag do Arena1 = 1 end
print(Arena1)
local Arena2 = nil
local function f() return Arena2 end
Arena2 = 3
local Arena3 = 0
Arena3 += 1
print(Arena3)
'''
        result, _, report = run_tool(source, ['--no-fold', '--no-unflatten', '--no-cleanup'])
        self.assertEqual(result.returncode, 0, result.stderr)
        section = report.split('Potential reads of locals declared without a value or with nil before a later assignment:\n', 1)[1].split('Unresolved global Arena reads in input', 1)[0]
        self.assertIn('line 3: Arena1 (declared line 1)', section)
        self.assertIn('line 5: Arena2 (declared line 4)', section)
        self.assertNotIn('Arena3', section)

    def test_method_definitions_keep_colon_and_implicit_self(self):
        source = '''local Arena1 = {}
function Arena1.inner:method(Arena2)
  return self, Arena2
end
return Arena1
'''
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('function data.inner:method(argument)', output)
        self.assertIn('return self, argument', output)
        self.assertEqual(unreported(output, report), (set(), 0))

    def test_public_arena_fields_are_preserved_and_reported(self):
        source = 'local object = {Arena1 = 1}\nobject:Arena2()\nreturn object.Arena1\n'
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('Arena1 = 1', output)
        self.assertIn(':Arena2()', output)
        self.assertEqual(unreported(output, report), (set(), 0))
        self.assertIn('line 1: Arena1', report)
        self.assertIn('line 2: Arena2', report)
        self.assertIn('line 3: Arena1', report)

    def test_continue_line_is_the_input_token_line(self):
        tree = parse('while true do\n  continue\nend\n')
        continuations = [node for node in A.walk(tree) if isinstance(node, A.Continue)]
        self.assertEqual([node.line for node in continuations], [2])

    def test_error_reports_line_and_does_not_write_output(self):
        result, output, _ = run_tool('local x = 1\nif then\nend\n')
        self.assertNotEqual(result.returncode, 0)
        self.assertIsNone(output)
        self.assertIn('line 2', result.stderr)
        result, output, _ = run_tool('local x = 1\nlocal y: number = 2\n')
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

    def test_constant_if_expressions_preserve_single_value_context(self):
        source = '''local function f() return 1, 2 end
local a, b = if 1 + 1 == 2 then f() else 0
local c = if false then 9 elseif flag then 3 elseif 4 > 2 then 5 else 6
return a, b, c
'''
        result, output, _ = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('local a, b = (f())', output)
        self.assertIn('if flag then 3 else 5', output)
        result, output, _ = run_tool(source, ['--no-fold'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('if 1 + 1 == 2 then f() else 0', output)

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
