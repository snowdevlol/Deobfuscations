import hashlib
import json
import random
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from collections import Counter
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
TOOL = ROOT / 'Luast' / 'decompiler' / 'tool.py'
SAMPLE = ROOT / 'Decompliers' / 'Luast' / 'Samples' / 'attached_luast_sample.luau'
EXPECTED = Path(__file__).with_name('expected.luau')
EXPECTED_REPORT = Path(__file__).with_name('report.txt')
sys.path.insert(0, str(ROOT / 'Luast' / 'deobfuscator'))
sys.path.insert(0, str(ROOT / 'Luast' / 'decompiler'))
from tool import (HASH_TEMPLATE, INTEGER_HASH_TEMPLATE, hash_candidate, hash_shape,
                  integer_hash_inverse, string_hash, transform, true_loop, unflatten_block)
from luastdeob.lexer import tokenize
from luastdeob.parser import parse
from luastdeob.printer import to_source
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


def unreported_regex(output, report):
    actual = Counter((line, match.start() + 1, match.group())
                     for line, text in enumerate(output.splitlines(), 1)
                     for match in re.finditer(r'Arena[0-9]+', text))
    marker = 'Output regex occurrence locations (includes strings and substrings):\n'
    if marker not in report:
        return actual
    section = report.split(marker, 1)[1].split('Input read-before-assignment diagnostics below', 1)[0]
    reported = Counter((int(line), int(column), name) for line, column, name in
                       re.findall(r'^output line (\d+), column (\d+): (Arena[0-9]+)$', section, re.MULTILINE))
    return actual - reported


def verify_source_locations(source, output, report):
    args = SimpleNamespace(no_fold=False, no_unflatten=False, no_cleanup=False, no_rename=False)
    _, tree, _ = transform(source, args)
    if to_source(tree) != output:
        raise AssertionError('Output differs from the source-mapped transformation')
    section = report.split('Remaining Arena identifiers:\n', 1)[1].split('Unresolved global Arena references:\n', 1)[0]
    reported = {(int(line), name) for line, name in re.findall(r'^line (\d+): (Arena\d+)$', section, re.MULTILINE)}
    names = set()
    loops = Counter()
    for node in A.walk(tree):
        if true_loop(node):
            loops[node.line] += 1
        if isinstance(node, A.Name) and re.fullmatch(r'Arena\d+', node.name):
            names.add((node.line, node.name))
        if isinstance(node, (A.LocalAssign, A.GenericFor)):
            names.update((node.line, name) for name in node.names if re.fullmatch(r'Arena\d+', name))
        if isinstance(node, A.Function):
            names.update((node.line, name) for name in node.params if re.fullmatch(r'Arena\d+', name))
        if isinstance(node, A.NumericFor) and re.fullmatch(r'Arena\d+', node.var):
            names.add((node.line, node.var))
        if isinstance(node, A.MethodCall) and re.fullmatch(r'Arena\d+', node.method):
            names.add((node.line, node.method))
        if isinstance(node, A.Index) and isinstance(node.key, A.String) and re.fullmatch(rb'Arena\d+', node.key.value):
            names.add((node.key.line, node.key.value.decode('ascii')))
        if isinstance(node, A.Table):
            names.update((key.line, key.value.decode('ascii')) for key, _ in node.hash_items
                         if isinstance(key, A.String) and re.fullmatch(rb'Arena\d+', key.value))
    loop_section = report.split('Unstructured while-true loops:\n', 1)[1].split('Remaining Arena identifiers:\n', 1)[0]
    reported_loops = Counter(map(int, re.findall(r'^line (\d+)$', loop_section, re.MULTILINE)))
    return names - reported, loops - reported_loops


def run_tool(source, options=()):
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        inp, out, report = root / 'input.lua', root / 'output.lua', root / 'report.txt'
        inp.write_text(source, encoding='utf-8')
        result = subprocess.run([sys.executable, str(TOOL), str(inp), '-o', str(out), '--report', str(report), *options],
                                capture_output=True, text=True, timeout=30)
        return result, out.read_text(encoding='utf-8') if out.exists() else None, report.read_text(encoding='utf-8') if report.exists() else None


class BreakFlow(Exception):
    pass


class ContinueFlow(Exception):
    pass


class ReturnFlow(Exception):
    def __init__(self, values):
        self.values = values


class PathInterpreter:
    def __init__(self, reverse=False, limit=4):
        self.scopes = [{}]
        self.events = []
        self.count = 0
        self.limit = limit
        self.reverse = reverse
        self.steps = 0

    def truth(self, value):
        return value is not None and value is not False

    def equal(self, left, right):
        numbers = (int, float)
        if isinstance(left, numbers) and not isinstance(left, bool) and isinstance(right, numbers) and not isinstance(right, bool):
            return left == right
        return type(left) is type(right) and left == right

    def advance(self):
        self.steps += 1
        if self.steps > 10000:
            raise AssertionError('Test execution exceeded its step limit')

    def lookup(self, name):
        for scope in reversed(self.scopes):
            if name in scope:
                return scope[name]
        raise AssertionError(f'Unbound test variable: {name}')

    def store(self, name, value):
        for scope in reversed(self.scopes):
            if name in scope:
                scope[name] = value
                return
        raise AssertionError(f'Unbound test variable: {name}')

    def expression(self, node):
        if isinstance(node, A.Paren):
            return self.expression(node.inner)
        if isinstance(node, A.Number):
            return node.value
        if isinstance(node, A.String):
            return node.value
        if isinstance(node, A.TrueLit):
            return True
        if isinstance(node, A.FalseLit):
            return False
        if isinstance(node, A.Nil):
            return None
        if isinstance(node, A.Name):
            return self.lookup(node.name)
        if isinstance(node, A.UnOp):
            value = self.expression(node.operand)
            if node.op == 'not':
                return not self.truth(value)
            if node.op == '-':
                return -value
        if isinstance(node, A.BinOp):
            left = self.expression(node.left)
            if node.op == 'and':
                return self.expression(node.right) if self.truth(left) else left
            if node.op == 'or':
                return left if self.truth(left) else self.expression(node.right)
            right = self.expression(node.right)
            if node.op == '+': return left + right
            if node.op == '-': return left - right
            if node.op == '*': return left * right
            if node.op == '%': return left % right
            if node.op == '==': return self.equal(left, right)
            if node.op == '~=': return not self.equal(left, right)
            if node.op == '<': return left < right
            if node.op == '<=': return left <= right
            if node.op == '>': return left > right
            if node.op == '>=': return left >= right
        if isinstance(node, A.IfExpr):
            for condition, value in node.branches:
                if self.truth(self.expression(condition)):
                    return self.expression(value)
            return self.expression(node.orelse)
        if isinstance(node, A.Call) and isinstance(node.func, A.Name):
            args = [self.expression(arg) for arg in node.args]
            if node.func.name == 'tick':
                self.count += 1
                self.events.append(('tick', self.count))
                return self.count
            if node.func.name == 'emit':
                self.events.append(('emit', *args))
                return None
            if node.func.name == 'guard':
                self.events.append(('guard', *args))
                return args[0] >= self.limit if self.reverse else args[0] < self.limit
        raise AssertionError(f'Unsupported test expression: {type(node).__name__}')

    def block(self, node, nested=True):
        if nested:
            self.scopes.append({})
        try:
            for statement in node.stmts:
                self.statement(statement)
        finally:
            if nested:
                self.scopes.pop()

    def statement(self, node):
        self.advance()
        if isinstance(node, A.LocalAssign):
            values = [self.expression(value) for value in node.values]
            for index, name in enumerate(node.names):
                self.scopes[-1][name] = values[index] if index < len(values) else None
        elif isinstance(node, A.Assign):
            values = [self.expression(value) for value in node.values]
            for index, target in enumerate(node.targets):
                if not isinstance(target, A.Name):
                    raise AssertionError('Unsupported test assignment target')
                self.store(target.name, values[index] if index < len(values) else None)
        elif isinstance(node, A.CompoundAssign) and isinstance(node.target, A.Name):
            value = self.expression(A.BinOp(node.op, node.target, node.value))
            self.store(node.target.name, value)
        elif isinstance(node, A.CallStat):
            self.expression(node.call)
        elif isinstance(node, A.Do):
            self.block(node.body)
        elif isinstance(node, A.If):
            for condition, body in node.branches:
                if self.truth(self.expression(condition)):
                    self.block(body)
                    break
            else:
                if node.orelse is not None:
                    self.block(node.orelse)
        elif isinstance(node, A.While):
            while self.truth(self.expression(node.cond)):
                self.advance()
                try:
                    self.block(node.body)
                except ContinueFlow:
                    continue
                except BreakFlow:
                    break
        elif isinstance(node, A.Repeat):
            while True:
                self.advance()
                self.scopes.append({})
                try:
                    try:
                        self.block(node.body, False)
                    except ContinueFlow:
                        pass
                    except BreakFlow:
                        break
                    if self.truth(self.expression(node.cond)):
                        break
                finally:
                    self.scopes.pop()
        elif isinstance(node, A.NumericFor):
            start, stop = int(self.expression(node.start)), int(self.expression(node.stop))
            step = int(self.expression(node.step)) if node.step is not None else 1
            for value in range(start, stop + (1 if step > 0 else -1), step):
                self.advance()
                self.scopes.append({node.var: value})
                try:
                    try:
                        self.block(node.body, False)
                    except ContinueFlow:
                        continue
                    except BreakFlow:
                        break
                finally:
                    self.scopes.pop()
        elif isinstance(node, A.Break):
            raise BreakFlow()
        elif isinstance(node, A.Continue):
            raise ContinueFlow()
        elif isinstance(node, A.Return):
            raise ReturnFlow(tuple(self.expression(value) for value in node.values))
        else:
            raise AssertionError(f'Unsupported test statement: {type(node).__name__}')

    def run(self, source):
        try:
            self.block(parse(source), False)
        except ReturnFlow as result:
            return self.events, result.values
        return self.events, ()


class LuastToolTests(unittest.TestCase):
    def test_sample_is_deterministic_and_records_unresolved_states(self):
        self.assertEqual(hashlib.sha256(SAMPLE.read_bytes()).hexdigest(),
                         'd5aa8620b653def795dc3024d94f0bca57a4bda480c423c187b4b1798c5853e2')
        result, output, report = run_tool(SAMPLE.read_text(encoding='utf-8'))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(output, EXPECTED.read_text(encoding='utf-8'))
        self.assertEqual(report, EXPECTED_REPORT.read_text(encoding='utf-8'))
        self.assertEqual(unreported(output, report), (set(), 0))
        self.assertEqual(unreported_regex(output, report), Counter())
        self.assertEqual(verify_source_locations(SAMPLE.read_text(encoding='utf-8'), output, report), (set(), Counter()))
        self.assertIn('Input while-true loops: 28', report)
        self.assertIn('Remaining while-true loops: 0', report)
        self.assertIn('Hash predicates folded: 2; rejected by conservative type scope check: 0;', report)
        self.assertIn('line 634: before=unbounded; after=unbounded; accepted', report)
        self.assertIn('Captured forward-declaration reads (invocation order unknown):', report)
        self.assertIn('Other potential reads before definite assignment (may include infeasible paths):', report)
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

    def test_regex_report_requires_every_output_occurrence(self):
        source = 'print(Arena1, Arena1, "prefixArena3suffix")\n'
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(unreported_regex(output, report), Counter())
        occurrence = next(line for line in report.splitlines() if line.startswith('output line ') and line.endswith(': Arena1'))
        broken = report.replace(occurrence + '\n', '', 1)
        self.assertEqual(sum(unreported_regex(output, broken).values()), 1)
        self.assertIn('Arena3: 1', report)

    def test_report_check_rejects_wrong_input_lines(self):
        source = 'print(Arena1)\nwhile true do break end\n'
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(verify_source_locations(source, output, report), (set(), Counter()))
        report = report.replace('Unstructured while-true loops:\nline 2\n', 'Unstructured while-true loops:\nline 99\n')
        report = report.replace('line 1: Arena1\nUnresolved global Arena references:', 'line 98: Arena1\nUnresolved global Arena references:')
        self.assertEqual(verify_source_locations(source, output, report), ({(1, 'Arena1')}, Counter({2: 1})))

    def test_factored_constant_tracking_is_scope_and_effect_aware(self):
        sources = [
            '''local x = 1
 do x = 2; local x = 3; x = 4 end
 local condition = x == 2
 if condition then emit("yes", x) else emit("no", x) end''',
            '''local flag = true
 local mutate = function() flag = false end
 mutate()
 if flag then emit("bad") else emit("good") end''',
            '''local x = 1
 do local x = 2; x = 3 end
 if x == 1 then emit("outer", x) else emit("bad", x) end''',
            '''local flag = true
 local object = setmetatable({}, {__index = function() flag = false; return 1 end})
 local ignored = object.key
 if flag then emit("bad") else emit("property") end''',
            '''local flag = false
 local function change() flag = true end
 if choose() then change() end
 if flag then emit("true") else emit("false") end''',
            '''local x = 1
 do
   local function x() return 3 end
   x = 2
 end
 if x == 1 then emit("outer-function", x) else emit("bad", x) end''',
        ]
        pairs = []
        for source in sources:
            source = source.replace('; ', '\n')
            result, output, _ = run_tool(source, ['--factor-joins', '--no-rename'])
            self.assertEqual(result.returncode, 0, result.stderr)
            pairs.append((source, output))
        self.assertNotIn('if condition then', pairs[0][1])
        self.assertIn('if flag then', pairs[1][1])
        self.assertIn('if flag then', pairs[3][1])
        module = ROOT / 'DiscordBot' / 'node_modules' / 'luau-web' / 'src' / 'index.js'
        node = shutil.which('node')
        if not node or not module.exists():
            self.skipTest('Luau runtime not installed')
        script = '''
const {LuauState} = await import(process.argv[1]);
const cases = JSON.parse(process.argv[2]);
const state = await LuauState.createAsync();
try {
  for (const [before, after] of cases) {
    const code = `local events = {}\nlocal choice = false\nlocal function emit(...) table.insert(events, table.concat({...}, ":")) end\nlocal function choose() return choice end\nlocal function before()\n${before}\nend\nlocal function after()\n${after}\nend\nfor _, c in {false, true} do choice = c; events = {}; before(); local expected = table.concat(events, ","); events = {}; after(); assert(table.concat(events, ",") == expected) end`;
    await state.loadstring(code, '=trusted-constant-scope', true)();
  }
} finally { state.destroy(); }
'''
        checked = subprocess.run([node, '--input-type=module', '-e', script, module.as_uri(), json.dumps(pairs)],
                                 capture_output=True, text=True, timeout=30)
        self.assertEqual(checked.returncode, 0, checked.stderr)

    def test_base64_hints_never_replace_executable_strings(self):
        source = '''local data = { ["player"] = "UGxheWVycy", ["message"] = "SGVsbG8gQXJlbmE=", ["binary"] = "AAECAw==", ["bad"] = "aGk=oops", }
return data'''
        result, output, _ = run_tool(source, ['--factor-joins', '--no-rename'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('Possible Base64 text (unverified; encoded values unchanged)', output)
        self.assertIn('"player": "Players"', output)
        self.assertIn('"message": "Hello Arena"', output)
        self.assertNotIn('"binary":', output)
        original = parse(source).stmts[0].values[0]
        generated = parse(output).stmts[0].values[0]
        self.assertEqual([(k.value, v.value) for k, v in original.hash_items],
                         [(k.value, v.value) for k, v in generated.hash_items])
        result, output, _ = run_tool(source, ['--factor-joins', '--no-fold', '--no-rename'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn('Possible Base64 text', output)
        result, output, _ = run_tool('local t = { ["value"] = "SGVsbG8=" }\nreturn t', ['--factor-joins'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn('Possible Base64 text', output)

    def test_pruned_cyclic_dispatch_keeps_behavior_and_rejects_escaping_state(self):
        source = '''local count = 0
local signal = 3
while true do
 signal += 10
 if signal == 10 then
  emit("check", count)
  signal = if count < limit then 1 else 4
 elseif signal == 11 then
  count += 1
  signal = 2
 elseif signal == 12 then
  signal = if choose() then 3 else 0
 elseif signal == 13 then
  emit("step", count)
  signal = 0
 elseif signal == 14 then
  break
'''
        for unused in range(20, 45):
            source += f' elseif signal == {unused} then\n  emit("unreachable")\n  signal = 0\n'
        source += ' else\n  break\n end\nend\nreturn count\n'
        result, output, report = run_tool(source, ['--factor-joins', '--no-rename'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('Dispatcher graphs specialized; runtime loops retained:', report)
        self.assertIn('states=5; pruned', report)
        self.assertIn('while true do', output)
        self.assertNotIn('unreachable', output)
        for modified in (source + 'print(signal)\n',
                         source.replace('emit("step", count)', 'emit(signal, count)'),
                         source.replace('emit("step", count)', 'local f = function() return signal end\n  emit(f())')):
            # The first variant must not put a statement after top-level return.
            modified = modified.replace('return count\nprint(signal)\n', 'print(signal)\nreturn count\n')
            result, safe, safe_report = run_tool(modified, ['--factor-joins', '--no-rename'])
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertNotIn('Dispatcher graphs specialized;', safe_report)
            self.assertIn('unreachable', safe)
        module = ROOT / 'DiscordBot' / 'node_modules' / 'luau-web' / 'src' / 'index.js'
        node = shutil.which('node')
        if not node or not module.exists():
            self.skipTest('Luau runtime not installed')
        script = '''
const {LuauState} = await import(process.argv[1]);
const [before, after] = JSON.parse(process.argv[2]);
const state = await LuauState.createAsync();
try {
  const code = `local events = {}\nlocal limit = 0\nlocal selected = false\nlocal function emit(a,b) table.insert(events, tostring(a)..":"..tostring(b)) end\nlocal function choose() table.insert(events, "choose"); return selected end\nlocal function before()\n${before}\nend\nlocal function after()\n${after}\nend\nfor _, n in {0, 1, 4} do for _, c in {false, true} do limit = n; selected = c; events = {}; local a = before(); local expected = table.concat(events, ","); events = {}; local b = after(); assert(a == b and table.concat(events, ",") == expected) end end`;
  await state.loadstring(code, '=trusted-pruned-dispatch', true)();
} finally { state.destroy(); }
'''
        checked = subprocess.run([node, '--input-type=module', '-e', script, module.as_uri(), json.dumps([source, output])],
                                 capture_output=True, text=True, timeout=30)
        self.assertEqual(checked.returncode, 0, checked.stderr)

    def test_boolean_numeric_obfuscation_preserves_synthetic_luau(self):
        common = '''local bit, a, b, condition
bit = if choose() then 1 else 0
local inverse = 1 - bit
a = 17 * bit + 23 * inverse
b = 13 * bit + 31 * inverse
local product = a * b
condition = (a * 5 + b * 7 + product) % 1000003 == 397
if not condition then emit("no") else emit("yes") end'''
        # 17*5 + 13*7 + 17*13 = 397; the false branch differs.
        mutate_root = '''local bit, old, condition
bit = if choose() then 1 else 0
old = bit * 2
bit = 1
condition = old == 2
if condition then emit("yes") else emit("no") end'''
        mutate_effect = '''local bit, a, condition
bit = if choose() then 1 else 0
a = bit * 2
local mutate = function() bit = 1 - bit end
mutate()
condition = a == 2
if condition then emit("yes") else emit("no") end'''
        pairs = []
        for source in (common, mutate_root, mutate_effect):
            result, output, _ = run_tool(source, ['--factor-joins', '--no-rename'])
            self.assertEqual(result.returncode, 0, result.stderr)
            pairs.append((source, output))
        self.assertIn('condition = bit == 1', pairs[0][1])
        self.assertNotIn('condition = bit == 1', pairs[1][1])
        self.assertNotIn('condition = bit == 1', pairs[2][1])
        module = ROOT / 'DiscordBot' / 'node_modules' / 'luau-web' / 'src' / 'index.js'
        node = shutil.which('node')
        if not node or not module.exists():
            self.skipTest('Luau runtime not installed')
        script = '''
const {LuauState} = await import(process.argv[1]);
const cases = JSON.parse(process.argv[2]);
const state = await LuauState.createAsync();
try {
  for (const [before, after] of cases) {
    const code = `local events = {}\nlocal selected = false\nlocal function emit(x) table.insert(events, x) end\nlocal function choose() table.insert(events, "choose"); return selected end\nlocal function before()\n${before}\nend\nlocal function after()\n${after}\nend\nfor _, c in {false, true, 0, "x"} do selected = c; events = {}; before(); local expected = table.concat(events, ","); events = {}; after(); assert(table.concat(events, ",") == expected) end`;
    await state.loadstring(code, '=trusted-binary-condition', true)();
  }
} finally { state.destroy(); }
'''
        checked = subprocess.run([node, '--input-type=module', '-e', script, module.as_uri(), json.dumps(pairs)],
                                 capture_output=True, text=True, timeout=30)
        self.assertEqual(checked.returncode, 0, checked.stderr)

    def test_integer_hash_inverse_and_shape_gates(self):
        def encoded(value):
            value = (value & 0xffffffff) ^ 1540483477
            value = (value * 403 + ((value << 24) & 0xffffffff)) & 0xffffffff
            return value ^ (value >> 13)
        rng = random.Random(1337)
        values = [0, 1, -1, -2147483648, 2147483647, 16807, -987654321]
        values.extend(rng.randint(-2147483648, 2147483647) for _ in range(1000))
        for value in values:
            self.assertEqual(integer_hash_inverse(encoded(value)), value)
        function = INTEGER_HASH_TEMPLATE.removeprefix('local check = ').strip()
        source = f'return ({function})(next_value(), {encoded(0)})\n'
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('== 0', output)
        self.assertNotIn('1540483477', output)
        self.assertEqual(output.count('next_value()'), 1)
        self.assertIn('Integer hash predicates folded: 1.', report)
        for altered in (source.replace('* 403', '* 405'), source.replace('"number"', '"string"'),
                        source.replace(str(encoded(0)), '4294967296'),
                        'local type = fake\n' + source, 'bit32.bxor = fake\n' + source):
            with self.subTest(altered=altered[:40]):
                result, output, _ = run_tool(altered)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn('1540483477', output)
        result, output, _ = run_tool(source, ['--no-fold'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('1540483477', output)

    def test_integer_hash_fold_matches_luau_synthetic_values_and_effects(self):
        module = ROOT / 'DiscordBot' / 'node_modules' / 'luau-web' / 'src' / 'index.js'
        node = shutil.which('node')
        if not node or not module.exists():
            self.skipTest('Luau runtime not installed')
        def encoded(value):
            value = (value & 0xffffffff) ^ 1540483477
            value = (value * 403 + ((value << 24) & 0xffffffff)) & 0xffffffff
            return value ^ (value >> 13)
        function = INTEGER_HASH_TEMPLATE.removeprefix('local check = ').strip()
        cases = []
        for target in (0, 1, -1, -2147483648, 2147483647, 16807, -987654321):
            for argument in ('x', 'tick(x)'):
                source = f'return ({function})({argument}, {encoded(target)})\n'
                result, output, _ = run_tool(source, ['--no-rename'])
                self.assertEqual(result.returncode, 0, result.stderr)
                cases.append([source, output])
        script = '''
const {LuauState} = await import(process.argv[1]);
const cases = JSON.parse(process.argv[2]);
const state = await LuauState.createAsync();
try {
  for (const [before, after] of cases) {
    const code = `local count = 0\nlocal function tick(x) count += 1; return x, 123 end\nlocal function before(x)\n${before}\nend\nlocal function after(x)\n${after}\nend\nlocal values = {0, 1, -1, -2147483648, 2147483647, 16807, -987654321, 0.5, -0.5, 2147483648, -2147483649, math.huge, -math.huge, 0/0, true, false, "0", {}, function() end}\nfor _, x in values do count = 0; local a = before(x); local n = count; count = 0; local b = after(x); assert(a == b and n == count) end\ncount = 0; local a = before(nil); local n = count; count = 0; assert(a == after(nil) and n == count)`;
    await state.loadstring(code, '=trusted-integer-hash', true)();
  }
} finally { state.destroy(); }
'''
        checked = subprocess.run([node, '--input-type=module', '-e', script, module.as_uri(), json.dumps(cases)],
                                 capture_output=True, text=True, timeout=30)
        self.assertEqual(checked.returncode, 0, checked.stderr)

    def test_hash_shape_and_literal_validation(self):
        self.assertEqual(string_hash(b''), 5381)
        self.assertEqual(string_hash(b'table'), 248602996)
        self.assertEqual(string_hash(b'string'), 2175009567)
        function = parse(HASH_TEMPLATE).stmts[0].values[0]
        shape = hash_shape(function)
        self.assertIsNotNone(shape)
        arg = A.Call(A.Name('type'), [A.Name('x')])
        call = A.Call(A.Paren(function), [arg, A.Number(5), A.Number(248602996), A.String(b'table')])
        self.assertEqual(hash_candidate(call, shape), (True, True))
        call.args[1] = A.Number(4)
        self.assertEqual(hash_candidate(call, shape), (False, True))
        call.args[1] = A.Number(5)
        call.args[2] = A.Number(248602997)
        self.assertEqual(hash_candidate(call, shape), (False, True))
        altered = parse(HASH_TEMPLATE.replace('hash * 33', 'hash * 34')).stmts[0].values[0]
        call.func = A.Paren(altered)
        self.assertIsNone(hash_candidate(call, shape))

    def test_hash_predicate_folds_with_unshadowed_standard_globals(self):
        function = HASH_TEMPLATE.removeprefix('local check = ').strip()
        source = 'return (' + function + ')(type(x), 5, 248602996, "table")\n'
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('type(x) == "table"', output)
        self.assertNotIn('buffer.fromstring', output)
        self.assertIn('external mutation is not verified', report)
        self.assertIn('Hash predicates folded: 1; rejected by conservative type scope check: 0;', report)
        result, output, _ = run_tool(source, ['--no-fold'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('buffer.fromstring', output)
        for prefix in ('local type = replacement\n', 'type = replacement\n', '_G.type = replacement\n',
                       'local buffer = replacement\n', 'bit32.bxor = replacement\n',
                       'local alias = bit32\nalias.bxor = replacement\n'):
            result, output, _ = run_tool(prefix + source)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn('buffer.fromstring', output)
        result, output, _ = run_tool('local function use(type)\n' + source + 'end\n')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('buffer.fromstring', output)

    def test_hash_folding_runtime_when_luau_is_available(self):
        module = ROOT / 'DiscordBot' / 'node_modules' / 'luau-web' / 'src' / 'index.js'
        node = shutil.which('node')
        if not node or not module.exists():
            self.skipTest('Luau runtime not installed')
        function = HASH_TEMPLATE.removeprefix('local check = ').strip()
        cases = []
        for expected in (248602996, 248602997):
            source = 'return (' + function + f')(type(x), 5, {expected}, "table")\n'
            result, output, _ = run_tool(source)
            self.assertEqual(result.returncode, 0, result.stderr)
            cases.append([source, output])
        source = 'return (' + function + ')(type(tick()), 5, 248602997, "table")\n'
        result, output, _ = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        cases.append([source, output])
        script = '''
const {LuauState} = await import(process.argv[1]);
const cases = JSON.parse(process.argv[2]);
const state = await LuauState.createAsync();
try {
  for (const [before, after] of cases) {
    const code = `local count = 0\nlocal function tick() count += 1; return {} end\nlocal function before(x)\n${before}\nend\nlocal function after(x)\n${after}\nend\nfor _, x in { 1, true, "x", {}, function() end } do count = 0; local a = before(x); local n = count; count = 0; local b = after(x); assert(a == b and n == count) end\nassert(before(nil) == after(nil))`;
    await state.loadstring(code, '=trusted-hash', true)();
  }
} finally { state.destroy(); }
'''
        result = subprocess.run([node, '--input-type=module', '-e', script, module.as_uri(), json.dumps(cases)],
                                capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_mismatching_hash_preserves_argument_evaluation(self):
        function = HASH_TEMPLATE.removeprefix('local check = ').strip()
        source = 'return (' + function + ')(type(tick()), 5, 248602997, "table")\n'
        result, output, _ = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn('buffer.fromstring', output)
        self.assertIn('type(tick())', output)
        self.assertIn('and false', output)

    def test_hash_predicate_remains_when_builtins_are_not_proven(self):
        function = HASH_TEMPLATE.removeprefix('local check = ').strip()
        source = 'local type = function(x) return if x == 1 then "table" else "number" end\nreturn (' + function + ')(type(1), 5, 248602996, "table")\n'
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('buffer.fromstring', output)
        self.assertIn('matching length and hash; type call', report)
        self.assertIn('external mutation is not verified', report)
        self.assertIn('Hash predicates folded: 0; rejected by conservative type scope check: 1;', report)
        module = ROOT / 'DiscordBot' / 'node_modules' / 'luau-web' / 'src' / 'index.js'
        node = shutil.which('node')
        if node and module.exists():
            script = '''
const {LuauState} = await import(process.argv[1]);
const [before, after] = JSON.parse(process.argv[2]);
const state = await LuauState.createAsync();
try {
  const code = `local function before()\n${before}\nend\nlocal function after()\n${after}\nend\nlocal type = function(x) return if x == 1 then "table" else "number" end\nassert(before() == false and after() == false and (type(1) == "table") == true)`;
  await state.loadstring(code, '=trusted-shadow', true)();
} finally { state.destroy(); }
'''
            checked = subprocess.run([node, '--input-type=module', '-e', script, module.as_uri(), json.dumps([source, output])],
                                     capture_output=True, text=True, timeout=30)
            self.assertEqual(checked.returncode, 0, checked.stderr)

    def test_sample_roundtrip_ast_structure(self):
        def structure(value):
            if isinstance(value, A.Node):
                return (type(value).__name__, tuple((field, structure(getattr(value, field)))
                        for field in getattr(value, '__dataclass_fields__', {}) if field not in ('line', 'raw')))
            if isinstance(value, (list, tuple)):
                return tuple(structure(item) for item in value)
            return value

        tree = parse(SAMPLE.read_text(encoding='utf-8'))
        printed = to_source(tree)
        self.assertEqual(structure(tree), structure(parse(printed)))
        nodes = list(A.walk(tree))
        self.assertTrue(any(isinstance(node, A.CompoundAssign) and node.op == '+' for node in nodes))
        self.assertTrue(any(isinstance(node, A.Continue) for node in nodes))
        self.assertTrue(any(isinstance(node, A.IfExpr) for node in nodes))

    def test_sample_mock_players_when_luau_is_available(self):
        module = ROOT / 'DiscordBot' / 'node_modules' / 'luau-web' / 'src' / 'index.js'
        node = shutil.which('node')
        if not node or not module.exists():
            self.skipTest('Luau runtime not installed')
        source = SAMPLE.read_text(encoding='utf-8')
        result, output, _ = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        script = r'''
const {LuauState} = await import(process.argv[1]);
const inputs=[['empty',[]],['single',[['Alpha','A',101,120,'Red']]],['two',[['Alpha','A',101,120,'Red'],['Beta','B',202,400,'Blue']]],['missing-globals',[]],['bad-team',[['Alpha','A',101,120,'BAD']]],['json-failure',[]]];
const [source, output] = JSON.parse(process.argv[2]);
function generate(program, data, missing, failJson){
 const players=data.map(([name,display,id,age,team])=>`{Name=${JSON.stringify(name)},DisplayName=${JSON.stringify(display)},UserId=${id},AccountAge=${age},Team=${team === "BAD" ? "true" : "{Name=" + JSON.stringify(team) + "}"}}`).join(',');
 return `local events = {}
local function encode(v, seen)
 local kind = type(v)
 if kind == "string" then return string.format("%q",v) end
 if kind == "nil" or kind == "boolean" or kind == "number" then return tostring(v) end
 if kind ~= "table" then return "<"..kind..">" end
 seen = seen or {}
 if seen[v] then return "<cycle>" end
 seen[v]=true
 local keys = {} for k in pairs(v) do table.insert(keys,k) end
 table.sort(keys,function(a,b) return tostring(a)<tostring(b) end)
 local parts = {} for _,k in ipairs(keys) do table.insert(parts,encode(k,seen).."="..encode(v[k],seen)) end
 seen[v]=nil
 return "{"..table.concat(parts,",").."}"
end
local function record(kind,...)
 local items = {} for i=1,select("#",...) do table.insert(items, encode(select(i,...))) end
 table.insert(events,kind..":"..table.concat(items,","))
end
local print = function(...) record("print",...) end
local warn = function(...) local values=table.pack(...); for i=1,values.n do if type(values[i]) == "string" then values[i]=string.gsub(values[i],":%d+: ",":<line>: ") end end; record("warn",table.unpack(values,1,values.n)) end
local os = {time=function() return 1700000000 end,clock=function() return 10 end}
local debug = {info=function() return "mock" end}
local TweenInfo = {new=function(...) return {args={...}} end}
local Enum = {EasingStyle={Quad="Quad"},EasingDirection={Out="Out"}}
local CFrame = {}
local Arena21 = ${missing?'nil':'TweenInfo'}
local Arena27 = ${missing?'nil':'pairs'}
local Arena28 = ${missing?'nil':'Enum'}
local playerList = {${players}}
local function signal()
 return {Connect=function(_, callback) return {Connected=true,Disconnect=function(self) self.Connected=false end} end}
end
local Players = {LocalPlayer=playerList[1],PlayerAdded=signal(),PlayerRemoving=signal()}
function Players:GetPlayers() local copy={} for i,p in ipairs(playerList) do copy[i]=p end return copy end
local RunService = {}
local TweenService = {Create=function(_,...) return {Play=function() end} end}
local ReplicatedStorage = {}
local HttpService = {JSONEncode=function(_, value) ${failJson ? "error(\"mock JSON failure\",0)" : "return encode(value)"} end}
local services={Players=Players,RunService=RunService,TweenService=TweenService,ReplicatedStorage=ReplicatedStorage,HttpService=HttpService}
local game={GetService=function(_, name) return services[name] end}
local function run_script()
${program}
end
local ok, api = pcall(run_script)
if not ok then
 record("init-error",string.gsub(tostring(api),":%d+: ",":<line>: "))
else
 record("init",api)
 local function call(name,...)
  local results = table.pack(pcall(api[name],...))
  if not results[1] then results[2]=string.gsub(tostring(results[2]),":%d+: ",":<line>: ") end
  record(name,table.unpack(results,1,results.n))
 end
 call("GetPlayers")
 call("GetStatistics")
 call("GetSummary")
 call("FindPlayer","alpha")
 call("FindPlayer","missing")
 call("Refresh")
 call("Stop")
 call("Start")
 call("GenerateReport")
end
return table.concat(events,"\\n")`;
}
function instrument(program, name, expected) {
 const pattern = /return\s*\{\s*Start\s*=/g;
 let count = 0;
 const result = program.replace(pattern, match => {
  count++;
  return `local nestedOk, nestedValue = pcall(${name}, {outer={inner=7}})\nif not nestedOk then nestedValue=string.gsub(tostring(nestedValue),":%d+: ",":<line>: ") end\nrecord("nested",nestedOk,nestedValue)\nlocal savedSummary = getSummary\ngetSummary = pairs\nlocal pairsOk, pairsValue = pcall(${name}, {outer={inner=7}})\ngetSummary = savedSummary\nif not pairsOk then pairsValue=string.gsub(tostring(pairsValue),":%d+: ",":<line>: ") end\nrecord("nested-pairs-test-only",pairsOk,pairsValue)\n` + match;
 });
 if (count !== expected) throw new Error('unexpected public return shape');
 return result;
}
for(const [name,data] of inputs){const results=[];for(const [kind,program] of [['original',instrument(source,'Arena8',2)],['generated',instrument(output,'value3',1)]]){const st=await LuauState.createAsync();try{let code=generate(program,data,name==='missing-globals',name==='json-failure');let answer=await st.loadstring(code,'=sample',true)(); results.push(answer[0]);}catch(e){results.push('host-error: '+String(e))}finally{st.destroy()}}console.log(JSON.stringify({case:name,original:results[0],generated:results[1],identical:results[0]===results[1]}));}
'''
        result = subprocess.run([node, '--input-type=module', '-e', script, module.as_uri(), json.dumps([source, output])],
                                capture_output=True, text=True, timeout=45)
        self.assertEqual(result.returncode, 0, result.stderr)
        cases = [json.loads(line) for line in result.stdout.splitlines()]
        self.assertEqual(len(cases), 6)
        for case in cases:
            with self.subTest(case=case['case']):
                self.assertTrue(case['identical'], case)
                self.assertNotIn('host-error:', case['original'])
                if case['case'] == 'missing-globals':
                    self.assertIn('init-error:', case['original'])
                else:
                    self.assertIn('init:', case['original'])
                    self.assertIn('nested:false,', case['original'])
                    self.assertIn('nested-pairs-test-only:true,', case['original'])
                if case['case'] in ('bad-team', 'json-failure'):
                    self.assertIn('warn:', case['original'])

    def test_sample_public_table_keys_and_named_bindings_are_preserved(self):
        source = SAMPLE.read_text(encoding='utf-8')
        result, output, _ = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        public = {'Start', 'Stop', 'Refresh', 'GetSummary', 'GetPlayers', 'FindPlayer',
                  'GetStatistics', 'GenerateReport'}

        def exported(text):
            result = set()
            for node in A.walk(parse(text)):
                if not isinstance(node, A.Return):
                    continue
                for value in node.values:
                    if not isinstance(value, A.Table):
                        continue
                    entries = {(key.value.decode('ascii'), item.name) for key, item in value.hash_items
                               if isinstance(key, A.String) and isinstance(item, A.Name)
                               and key.value.decode('ascii', errors='ignore') in public}
                    if {name for name, _ in entries} == public:
                        result.add(frozenset(entries))
            return result

        original_exports = exported(source)
        self.assertTrue(original_exports)
        self.assertEqual(exported(output), original_exports)

    def test_cfg_path_mismatch_rejects_rewrite(self):
        tree = parse('local Arena1 = 0\nwhile true do\n if Arena1 == 0 then break else break end\nend\n')
        records = []
        with patch('tool.rewrite_dispatch', return_value=([], 2, 1)):
            unflatten_block(tree, lambda: 'fresh', cfg_records=records)
        self.assertTrue(any(isinstance(node, A.While) for node in A.walk(tree)))
        self.assertEqual(records, [(2, 2, 1, False)])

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

    def test_opt_in_join_factoring_shares_tails_and_preserves_synthetic_paths(self):
        source = '''local Arena1 = 0
while true do
  if Arena1 == 0 then
    Arena1 = if guard(tick()) then 1 else 2
  elseif Arena1 == 1 then
    emit("left")
    Arena1 = 3
  elseif Arena1 == 2 then
    emit("right")
    Arena1 = 3
  elseif Arena1 == 3 then
    Arena1 = if guard(tick()) then 4 else 5
  elseif Arena1 == 4 then
    emit("up")
    Arena1 = 6
  elseif Arena1 == 5 then
    emit("down")
    Arena1 = 6
  elseif Arena1 == 6 then
    emit("shared-tail")
    Arena1 = 7
  else
    break
  end
end
'''
        flags = ['--no-fold', '--no-rename']
        result, baseline, _ = run_tool(source, flags)
        self.assertEqual(result.returncode, 0, result.stderr)
        result, compact, report = run_tool(source, flags + ['--factor-joins'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn('while true', compact)
        self.assertEqual(compact.count('emit("shared-tail")'), 1)
        self.assertGreater(baseline.count('emit("shared-tail")'), 1)
        self.assertIn('runtime equivalence is not established', report)
        for reverse in (False, True):
            for limit in (0, 1, 2, 3, 4):
                with self.subTest(reverse=reverse, limit=limit):
                    expected = PathInterpreter(reverse, limit).run(source)
                    self.assertEqual(expected, PathInterpreter(reverse, limit).run(baseline))
                    self.assertEqual(expected, PathInterpreter(reverse, limit).run(compact))

    def test_join_factoring_keeps_many_rejoined_branches_bounded(self):
        def program(count):
            branches = []
            for index in range(count):
                state = index * 3
                keyword = 'if' if index == 0 else 'elseif'
                branches.extend([
                    f'{keyword} Arena1 == {state} then\n  Arena1 = if guard({index}) then {state + 1} else {state + 2}',
                    f'elseif Arena1 == {state + 1} then\n  emit({index})\n  Arena1 = {state + 3}',
                    f'elseif Arena1 == {state + 2} then\n  emit({index + 10})\n  Arena1 = {state + 3}',
                ])
            return 'local Arena1 = 0\nwhile true do\n' + '\n'.join(branches) + '\nelse\n  emit(99)\n  break\nend\nend\n'
        flags = ['--no-fold', '--no-rename', '--factor-joins']
        result, output, _ = run_tool(program(9), flags)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn('while true', output)
        self.assertEqual(output.count('emit(99)'), 1)
        self.assertLess(len(output), 10000)
        result, output, report = run_tool(program(13), flags)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('while true', output)
        self.assertIn('Remaining while-true loops: 1', report)

    def test_join_factoring_luau_runtime_all_synthetic_diamond_paths(self):
        module = ROOT / 'DiscordBot' / 'node_modules' / 'luau-web' / 'src' / 'index.js'
        node = shutil.which('node')
        if not node or not module.exists():
            self.skipTest('Luau runtime not installed')
        branches = []
        for index in range(4):
            state = index * 3
            keyword = 'if' if index == 0 else 'elseif'
            branches.extend([
                f'{keyword} Arena1 == {state} then\n  Arena1 = if guard({index}) then {state + 1} else {state + 2}',
                f'elseif Arena1 == {state + 1} then\n  local shadow = {index}\n  emit(shadow)\n  Arena1 = {state + 3}',
                f'elseif Arena1 == {state + 2} then\n  local shadow = {index + 10}\n  emit(shadow)\n  Arena1 = {state + 3}',
            ])
        source = 'local Arena1 = 0\nwhile true do\n' + '\n'.join(branches) + '''
else
  emit(99)
  break
end
end
return 42, "finished"
'''
        result, baseline, _ = run_tool(source, ['--no-fold', '--no-rename'])
        self.assertEqual(result.returncode, 0, result.stderr)
        result, compact, _ = run_tool(source, ['--no-fold', '--no-rename', '--factor-joins'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(compact.count('emit(99)'), 1)
        self.assertGreater(baseline.count('emit(99)'), 1)
        script = '''
const {LuauState} = await import(process.argv[1]);
const [before, after] = JSON.parse(process.argv[2]);
const state = await LuauState.createAsync();
try {
  const code = `local events = {}\nlocal mask = 0\nlocal function guard(n) table.insert(events, "g" .. n); return bit32.band(mask, 2 ^ n) ~= 0 end\nlocal function emit(n) table.insert(events, "e" .. n) end\nlocal function before()\n${before}\nend\nlocal function after()\n${after}\nend\nfor i = 0, 15 do mask = i; events = {}; local a,b = before(); local old = table.concat(events, ","); events = {}; local c,d = after(); assert(a == c and b == d and old == table.concat(events, ",")) end`;
  await state.loadstring(code, '=synthetic-diamonds', true)();
} finally { state.destroy(); }
'''
        checked = subprocess.run([node, '--input-type=module', '-e', script, module.as_uri(),
                                  json.dumps([source, compact])], capture_output=True, text=True, timeout=30)
        self.assertEqual(checked.returncode, 0, checked.stderr)

    def test_factored_candidate_tidying_preserves_effects_and_do_scope(self):
        source = '''local x = 9
do
  local x = 3
  emit(x)
end
if guard(tick()) then
else
  emit(x)
end
do
  return x
end
emit(99)
'''
        result, output, _ = run_tool(source, ['--factor-joins', '--no-fold', '--no-rename'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('if not guard(tick()) then', output)
        self.assertIn('local x = 3', output)
        parse(output, strict=True)
        for reverse in (False, True):
            for limit in (0, 2):
                self.assertEqual(PathInterpreter(reverse, limit).run(source),
                                 PathInterpreter(reverse, limit).run(output))

    def test_join_factoring_never_moves_a_branch_local_out_of_scope(self):
        from luastdeob.level1_dispatch import _factor_suffix
        left = parse('local x = 1\nemit(x)\n').stmts
        right = parse('local x = 2\nemit(x)\n').stmts
        left_result, right_result, suffix = _factor_suffix(left, right, set())
        self.assertFalse(suffix)
        self.assertEqual(left_result, left)
        self.assertEqual(right_result, right)

    def test_xor_dispatch_requires_unshadowed_bit32(self):
        source = '''local Arena1 = 0
while true do
  Arena1 = bit32.bxor(Arena1, 1924)
  if Arena1 == 1924 then
    emit(7)
    Arena1 = 1
  elseif Arena1 == 1925 then
    break
  else
    break
  end
end
'''
        result, output, report = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn('while true do', output)
        self.assertIn('emit(7)', output)
        self.assertIn('Remaining while-true loops: 0', report)
        for prefix in ('local bit32 = replacement\n', 'bit32.bxor = replacement\n', 'type = replacement\n'):
            result, output, report = run_tool(prefix + source)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn('while true do', output)
            self.assertIn('Remaining while-true loops: 1', report)
            self.assertIn('observed literal values: [0, 1]', report)
            self.assertIn('reason: state update pattern unsupported or builtins not proven', report)
        result, output, _ = run_tool(source, ['--no-unflatten'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('while true do', output)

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

    def test_stdlib_path_interpreter_compares_synthetic_execution(self):
        for reverse in (False, True):
            yes, no = ('3', '2') if reverse else ('2', '3')
            source = f'''local total = 0
local Arena1 = 0
while true do
  Arena1 += 10
  if Arena1 == 10 then
    local x = tick()
    total += x
    for i = 1, 3 do
      if i == 2 then continue end
      emit(i)
    end
    Arena1 = 1
  elseif Arena1 == 11 then
    local x = tick()
    total += x
    Arena1 = if guard(x) then {yes} else {no}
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
            for limit in range(1, 13):
                with self.subTest(reverse=reverse, limit=limit):
                    before = PathInterpreter(reverse, limit).run(source)
                    after = PathInterpreter(reverse, limit).run(output)
                    self.assertEqual(after, before)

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
        source = '''local total = 0
local Arena1 = 0
while true do
  Arena1 = bit32.bxor(Arena1, 1924)
  if Arena1 == 1924 then
    total += tick()
    emit(total)
    Arena1 = 1
  elseif Arena1 == 1925 then
    break
  else
    break
  end
end
return total
'''
        result, output, _ = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        programs.append([source, output, False])
        source = '''local value = {first = tick(), tick(), ["key"] = tick(), tick(), [5] = tick()}
emit(value["key"])
emit(value.first)
emit(value[1])
emit(value[2])
emit(value[5])
return value["key"]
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

    def test_later_assignments_inform_local_names(self):
        source = '''local Arena1, Arena2, Arena3, Arena4
Arena1 = getThing()
Arena2 = object.Field
Arena3 = {}
Arena4 = 42
return Arena1, Arena2, Arena3, Arena4
'''
        result, output, _ = run_tool(source, ['--no-fold', '--no-unflatten', '--no-cleanup'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('local getThingResult, field, data, number', output)
        self.assertIn('getThingResult = getThing()', output)
        result, output, report = run_tool(source, ['--no-fold', '--no-unflatten', '--no-cleanup', '--no-rename'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('line 1: Arena1; initial value: <implicit nil or additional return>', report)
        self.assertIn('assignment line 2: getThing()', report)
        self.assertIn('assignment line 3: object.Field', report)
        self.assertIn('assignment line 4: {}', report)
        self.assertIn('assignment line 5: 42', report)
        self.assertEqual(unreported_regex(output, report), Counter())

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
        section = report.split('Other potential reads before definite assignment (may include infeasible paths):\n', 1)[1].split('Unresolved global Arena reads in input', 1)[0]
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
        section = report.split('Other potential reads before definite assignment (may include infeasible paths):\n', 1)[1].split('Unresolved global Arena reads in input', 1)[0]
        self.assertIn('line 3: Arena1 (declared line 1)', section)
        self.assertNotIn('line 5: Arena2 (declared line 4)', section)
        self.assertIn('Captured forward-declaration reads (invocation order unknown): 1', report)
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

    def test_bracket_index_and_table_field_order_roundtrip(self):
        source = '''local input = {first = mark(1), mark(2), ["key"] = mark(3), mark(4), [5] = mark(5)}
return input["key"], input.first, input[1], input[2], input[5]
'''
        result, output, _ = run_tool(source, ['--no-fold', '--no-unflatten', '--no-cleanup', '--no-rename'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('input["key"]', output)
        self.assertIn('["key"] = mark(3)', output)
        self.assertLess(output.index('first = mark(1)'), output.index('mark(2)'))
        self.assertLess(output.index('mark(2)'), output.index('["key"] = mark(3)'))
        self.assertLess(output.index('["key"] = mark(3)'), output.index('mark(4)'))
        before = [(token.kind, token.value) for token in tokenize(source)]
        after = [(token.kind, token.value) for token in tokenize(output)]
        self.assertEqual(before, after)

    def test_unsupported_type_and_interpolated_syntax_fails_closed(self):
        cases = [('type T = number\n', 'type declaration'),
                 ('export type T = number\n', 'type declaration'),
                 ('local x: number = 1\n', 'type annotation'),
                 ('local x = 1 :: number\n', 'type cast'),
                 ('local function f<T>(x) return x end\n', 'generic type parameters'),
                 ('local x = `hello {1}`\n', 'interpolated string')]
        for source, message in cases:
            with self.subTest(source=source):
                result, output, _ = run_tool(source)
                self.assertNotEqual(result.returncode, 0)
                self.assertIsNone(output)
                self.assertIn(message, result.stderr)
                self.assertIn('line 1', result.stderr)

    def test_compound_subtract_roundtrips(self):
        source = 'local value = 4\nvalue -= 2\nreturn if value == 2 then value else 0\n'
        result, output, _ = run_tool(source, ['--no-fold', '--no-unflatten', '--no-cleanup', '--no-rename'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('value -= 2', output)
        self.assertEqual(PathInterpreter().run(source), PathInterpreter().run(output))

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

    def test_constant_do_assignments_fold_following_branch(self):
        source = '''local a, b, c, choice
 do
  c = if 1948 * 127608907 + 5 + 3 <= 1948 * 127608907 + 5 + 3 + 6 then 1 else 0
  local temporary = 1 - c
  a = 492 * c + 102 * temporary
  temporary = 1 - c
  b = 55 * c + 1460 * temporary
  temporary = 16777213
  local product = a * b
  choice = (a * 3565 + b * 245 + product) % temporary == 1794515
 end
 if choice then return 42 else return 19 end
'''
        result, output, _ = run_tool(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('return 42', output)
        self.assertNotIn('return 19', output)
        self.assertEqual(PathInterpreter().run(source), PathInterpreter().run(output))
        result, output, _ = run_tool(source, ['--no-fold'])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('return 19', output)

    def test_constant_do_rejects_shadowing_globals_and_effects(self):
        sources = [
            'local c\ndo local c = true end\nif c then print("then") else print("else") end\n',
            'local c\ndo c = unknown end\nif c then print("then") else print("else") end\n',
            'local c\ndo c = true\n external = 1 end\nif c then print("then") else print("else") end\n',
            'local c\ndo c = true\n effect() end\nif c then print("then") else print("else") end\n',
        ]
        for source in sources:
            with self.subTest(source=source):
                result, output, _ = run_tool(source)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn('print("then")', output)
                self.assertIn('print("else")', output)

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
    missing_names, missing_loops = verify_source_locations(SAMPLE.read_text(encoding='utf-8'), output, report)
    missing_occurrences = unreported_regex(output, report)
    if identifiers or loops or missing_names or missing_loops or missing_occurrences:
        print(f'Acceptance failed: unreported identifiers {sorted(identifiers)}; unreported loops {loops}; '
              f'missing source identifiers {sorted(missing_names)}; missing source loops {missing_loops}; '
              f'missing output regex occurrences {missing_occurrences}.', file=sys.stderr)
        return 1
    args = SimpleNamespace(no_fold=False, no_unflatten=False, no_cleanup=False, no_rename=False)
    _, transformed, _ = transform(SAMPLE.read_text(encoding='utf-8'), args)
    remaining = Counter(re.findall(r'Arena[0-9]+', output))
    folded_loops = [line for line, _, _, accepted in transformed.cfg_records if accepted]
    folded_loops += transformed.hash_stats['hash_loop_lines']
    if remaining or folded_loops:
        print(f'Acceptance failed: unresolved output occurrences {dict(remaining)}; '
              f'folded loops without independent per-branch behavioral verification {sorted(folded_loops)}.',
              file=sys.stderr)
        return 1
    print('Output parsed; no unresolved Arena occurrences or unverified folded loops.')
    return 0


if __name__ == '__main__':
    if '--strict' in sys.argv:
        raise SystemExit(strict_check())
    unittest.main()
