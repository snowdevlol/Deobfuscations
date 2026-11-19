"""Synthetic tests for conservative Level 1 dispatcher coverage.

Only these deliberately authored programs are executed in a local Lua runtime.
User samples and third-party samples are never executed.
"""
import random
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from luastdeob.pipeline import deobfuscate, UnsupportedLuastVersion
from luastdeob.parser import parse

FIXTURE = ROOT / 'tests' / 'fixtures' / 'level1_dispatch_synthetic.lua'


def run_synthetic(source, **globals_):
    import lupa
    lua = lupa.LuaRuntime(unpack_returned_tuples=True)
    events = []
    lua.globals().print = lambda *args: events.append(tuple(args))
    for name, value in globals_.items():
        lua.globals()[name] = value
    lua.execute(source)
    return events


class DispatchExpansionTest(unittest.TestCase):
    def setUp(self):
        self.source = FIXTURE.read_text()

    def lift(self, source):
        result, report = deobfuscate(source)
        self.assertEqual(report.static_recovery, 'v1.1.3-level1-dispatch-unrolled')
        parse(result)
        return result

    def assert_same(self, original, output, **globals_):
        try:
            import lupa  # noqa: F401
        except ImportError:
            self.skipTest('lupa not installed')
        self.assertEqual(run_synthetic(original, **globals_), run_synthetic(output, **globals_))

    def test_negative_pool_literals_preserve_behavior_and_dispatch(self):
        for value in (-1, -3, -17, -1024):
            with self.subTest(value=value):
                original = self.source.replace('"hello", 1, 3', f'"hello", 1, {value}')
                original = original.replace('e[1](e[4])', 'e[1](e[2])')
                output = self.lift(original)
                self.assert_same(original, output)
                self.assertEqual(run_synthetic(output), [(value,)])
        # A negative literal can also control a statically selected transition.
        original = self.source.replace('"hello", 1, 3', '"hello", 1, -1')
        original = original.replace('s = 1\n    elseif s == 9', 's = e[2]\n    elseif s == 11')
        output = self.lift(original)
        self.assert_same(original, output)

    def test_effectful_unary_pool_expression_is_not_folded(self):
        original = self.source.replace('"hello", 1, 3', '"hello", 1, -get_number()')
        with self.assertRaises(UnsupportedLuastVersion):
            deobfuscate(original)

    def test_older_version_dispatch_shape_and_adapter(self):
        for version in ('1.0.0', '1.0.1', '1.1.2'):
            with self.subTest(version=version), tempfile.TemporaryDirectory() as directory:
                original = self.source.replace('v1.1.3', 'v' + version)
                result, report = deobfuscate(original, source_only=True)
                self.assertEqual(report.static_recovery, f'v{version}-level1-dispatch-unrolled')
                self.assert_same(original, result)
                input_path = Path(directory) / 'input.lua'
                output_path = Path(directory) / 'output.lua'
                input_path.write_text(original)
                proc = subprocess.run([sys.executable, str(ROOT / 'bot_adapter.py'), str(input_path), str(output_path)],
                                      capture_output=True, text=True, timeout=30)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                self.assertIn(f'STATIC=v{version}-level1-dispatch-unrolled', proc.stdout)
                self.assert_same(original, output_path.read_text())

    def test_old_version_dispatcher_remains_fail_closed(self):
        original = self.source.replace('v1.1.3', 'v1.1.2').replace('e[1](e[4])', 'e[2] = 42')
        with self.assertRaises(UnsupportedLuastVersion):
            deobfuscate(original, source_only=True)

    def test_inline_pool_and_entry_initialization(self):
        original = self.source.replace('local d\nd = {', 'local d = {').replace('local s = nil\ns = 0', 'local s = 0')
        output = self.lift(original)
        self.assertNotIn('while true', output)
        self.assertNotIn('{', output)
        self.assert_same(original, output)

    def test_compound_dispatch_remap(self):
        for operator, offset in (('+', 10), ('-', -10)):
            with self.subTest(operator=operator):
                original = self.source.replace('s = 10 - s', f's {operator}= 10')
                for old, value in ((10, offset), (9, offset + 1), (8, offset + 2)):
                    original = original.replace(f's == {old}', f's == {value}')
                output = self.lift(original)
                self.assertNotIn('while true', output)
                self.assertIn('printRef("hello")', output)
                lua_source = original.replace(f's {operator}= 10', f's = s {operator} 10')
                self.assert_same(lua_source, output)

    def test_compound_dispatch_remap_rejects_runtime_value(self):
        original = self.source.replace('s = 10 - s', 's += offset')
        with self.assertRaises(UnsupportedLuastVersion):
            deobfuscate(original)

    def test_dispatch_search_wrapped_in_do_scope(self):
        original = self.source.replace('    if s == 10 then', '    do\n    if s == 10 then')
        original = original.replace('    end\nend\n', '    end\n    end\nend\n')
        output = self.lift(original)
        self.assertNotIn('while true', output)
        self.assert_same(original, output)

    def test_runtime_if_and_branch_scope(self):
        payload = '''if enabled then
            local x = "inside"
            e[1](x, e[4])
        else
            e[1]("disabled")
        end
        e[1](x)'''
        original = self.source.replace('e[1](e[4])', payload)
        output = self.lift(original)
        self.assertIn('if enabled then', output)
        for enabled in (False, True):
            self.assert_same(original, output, enabled=enabled)

    def test_runtime_while_numeric_for_generic_for_and_break(self):
        payload = '''local k = 0
        while k < 3 do
            k = k + 1
            if k == 2 then e[1](e[4], k) end
        end
        for i = 1, 3 do
            if i == 2 then break end
            e[1]("numeric", i)
        end
        for i, v in pairs(values) do
            e[1](i, v)
        end'''
        original = self.source.replace('e[1](e[4])', payload)
        output = self.lift(original)
        self.assertIn('while ', output)
        self.assertIn('for ', output)
        # Use a Lua table in both fresh runtimes, not a shared Python object.
        prefix = 'values = {"a"}\n'
        self.assert_same(prefix + original, prefix + output)

    def test_user_owned_tables_are_not_constant_pool_dumps(self):
        payload = '''local t = {entry = e[4], [1] = 7}
        e[1](t.entry, t[1])'''
        original = self.source.replace('e[1](e[4])', payload)
        output = self.lift(original)
        self.assertIn('entry = "hello"', output)
        self.assertNotIn('e[', output)
        self.assert_same(original, output)

    def test_luau_if_expression_is_preserved_and_renamed(self):
        payload = '''local selected = if enabled then e[4] else "off"
        e[1](selected)'''
        output = self.lift(self.source.replace('e[1](e[4])', payload))
        self.assertIn('if enabled then "hello" else "off"', output)
        self.assertNotIn('e[', output)

    def test_explicit_self_call_is_not_unsafely_resugared(self):
        payload = '''local o
        local mut = function() o = replacement end
        o = setmetatable({}, {__index = function()
            mut()
            return function(self) e[1](self == replacement) end
        end})
        o.foo(o)'''
        original = self.source.replace('e[1](e[4])', payload)
        output = self.lift(original)
        self.assertNotIn(':foo(', output)
        prefix = 'replacement = {}\n'
        self.assert_same(prefix + original, prefix + output)
        self.assertEqual(run_synthetic(prefix + output), [(True,)])

    def test_bot_adapter_preserves_effectful_method_lookup(self):
        payload = '''local o
        local mut = function() o = replacement end
        o = setmetatable({}, {__index = function()
            mut()
            return function(self) e[1](self == replacement) end
        end})
        o.foo(o)'''
        original = self.source.replace('e[1](e[4])', payload)
        with tempfile.TemporaryDirectory() as directory:
            input_path = Path(directory) / 'input.lua'
            output_path = Path(directory) / 'output.lua'
            input_path.write_text(original)
            result = subprocess.run([sys.executable, str(ROOT / 'bot_adapter.py'), str(input_path), str(output_path)],
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stderr)
            output = output_path.read_text()
        self.assertNotIn(':foo(', output)
        self.assert_same('replacement = {}\n' + original, 'replacement = {}\n' + output)
        self.assertEqual(run_synthetic('replacement = {}\n' + output), [(True,)])

    def test_return_from_dispatcher_preserves_multiple_values(self):
        original = self.source.replace('        e[1](e[4])\n        s = 2',
                                       '        return e[4], 42')
        output = self.lift(original)
        try:
            import lupa
        except ImportError:
            self.skipTest('lupa not installed')
        before = lupa.LuaRuntime(unpack_returned_tuples=True).execute(original)
        after = lupa.LuaRuntime(unpack_returned_tuples=True).execute(output)
        self.assertEqual(before, ('hello', 42))
        self.assertEqual(before, after)

    def test_closure_capture_and_parameter_shadowing(self):
        payload = '''local item = "outer"
        local cb = function(item, number)
            if number > 0 then
                e[1](e[4], item, number)
                return item
            end
            return "none"
        end
        e[1](cb("inner", 4), item)'''
        original = self.source.replace('e[1](e[4])', payload)
        output = self.lift(original)
        self.assertIn('function(', output)
        self.assertNotIn('e[', output)
        self.assert_same(original, output)

    def test_varargs_and_multiple_returns_are_preserved(self):
        payload = '''local f = function(...) return ... end
        e[1](f("first", 17, "last"))'''
        original = self.source.replace('e[1](e[4])', payload)
        output = self.lift(original)
        self.assertIn('...', output)
        self.assert_same(original, output)

    def test_closure_cannot_observe_later_pool_shuffle_or_escape(self):
        for payload in (
            'local f = function() return e end; f()',
            'local f = function() e[1](e[index]) end; f()',
            'local f = function() e[2] = "changed" end; f()',
            'local f = function(e) return e end; f()',
            'local f = function() return ... end; f()',
            'local f = function() e[1](e[4]) end; e[2], e[4] = e[4], e[2]; f()',
        ):
            with self.subTest(payload=payload):
                with self.assertRaises(UnsupportedLuastVersion):
                    deobfuscate(self.source.replace('e[1](e[4])', payload))

    def test_nested_pool_mutation_or_dispatcher_break_is_rejected(self):
        for payload in (
            'if enabled then e[2] = "bad" end',
            'local t = {e}; e[1](t)',
            'e[2] += 1',
            'e[2], x = e[4], nil',
            'x, e[2] = nil, e[4]',
            's += 1',
            'if enabled then s = 1 end',
            'if enabled then break end',
            'while enabled do e[1](e) break end',
            'if enabled then local e = other; e[1]("bad") end',
            'if enabled then e[1](e[index]) end',
            'repeat e[1]("x") until enabled',
        ):
            with self.subTest(payload=payload):
                with self.assertRaises(UnsupportedLuastVersion):
                    deobfuscate(self.source.replace('e[1](e[4])', payload))

    def test_source_only_pool_functions_capture_later_entries(self):
        original = '''-- generated by luast v1.1.3
local p
p = {function() return p[2]() end, function() return "ok" end, print}
local s = 0
while true do
 s = 10 - s
 if s == 10 then
  p[3](p[1]())
  s = 1
 elseif s == 9 then
  break
 else
  break
 end
end
'''
        output, report = deobfuscate(original, source_only=True)
        self.assertEqual(report.static_recovery, 'v1.1.3-level1-dispatch-unrolled')
        self.assertNotIn('p[', output)
        self.assert_same(original, output)
        self.assertEqual(run_synthetic(output), [('ok',)])

    def test_source_only_pool_functions_capture_post_shuffle_values(self):
        original = '''-- generated by luast v1.1.3
local p
p = {function() return p[1]() end, function() return "ok" end, print}
local s = 0
while true do
 s = 10 - s
 if s == 10 then
  p[1], p[2] = p[2], p[1]
  s = 1
 elseif s == 9 then
  p[3](p[2]())
  s = 2
 elseif s == 8 then
  break
 else
  break
 end
end
'''
        output, report = deobfuscate(original, source_only=True)
        self.assertEqual(report.static_recovery, 'v1.1.3-level1-dispatch-unrolled')
        self.assert_same(original, output)
        self.assertEqual(run_synthetic(output), [('ok',)])

    def test_source_only_pool_functions_reject_escaped_or_mutated_pool(self):
        for body in ('return p', 'p[2] = 7', 'local a = p\n a[2] = 7',
                     'local a = p\n return a[index]', 'local p = {}\n return p[1]',
                     'local f = function(x) p[2] = x end; return f',
                     'local f = function(x) return p end; return f'):
            source = '''-- generated by luast v1.1.3
local p
p = {function() BODY end, print}
local s = 0
while true do
 s = 10 - s
 if s == 10 then
  p[2](p[1]())
  s = 1
 elseif s == 9 then
  break
 else
  break
 end
end
'''.replace('BODY', body)
            with self.subTest(body=body):
                with self.assertRaises(UnsupportedLuastVersion):
                    deobfuscate(source, source_only=True)

    def test_source_only_pool_parameter_shadowing_is_scoped(self):
        for version in ('1.0.0', '1.1.2', '1.1.3'):
            source = '''-- generated by luast vVERSION
local p
p = {function(p) p[1] = p[1] + 1; return p[1] end,
     function() return function(p) return p[1] end end, print}
local s = 0
while true do
 s = 10 - s
 if s == 10 then
  local t = {4}
  p[3](p[1](t), p[2]()(t))
  s = 1
 elseif s == 9 then break else break end
end
'''.replace('VERSION', version)
            with self.subTest(version=version):
                output, report = deobfuscate(source, source_only=True)
                self.assertEqual(report.static_recovery, f'v{version}-level1-dispatch-unrolled')
                self.assert_same(source, output)
                self.assertEqual(run_synthetic(output), [(5, 5)])

    def test_source_only_state_shadowing_and_initializer_scope(self):
        template = '''-- generated by luast v1.1.3
local s = 0
local p
p = {function(PARAM) BODY end, print}
while true do
 s = 10 - s
 if s == 10 then
  p[2](p[1](7))
  s = 1
 elseif s == 9 then break else break end
end
'''
        for params, body, expected in (('s', 'return s', 7),
                                      ('x', 'local s = x; return s', 7),
                                      ('x', 'local y = x; local s = y + 1; return s', 8)):
            with self.subTest(body=body):
                source = template.replace('PARAM', params).replace('BODY', body)
                output, _ = deobfuscate(source, source_only=True)
                self.assert_same(source, output)
                self.assertEqual(run_synthetic(output), [(expected,)])
        for body in ('local s = s; return s', 'local x = function() return s end; local s = 1; return x()',
                     'if true then local s = 1 end; return s'):
            with self.subTest(body=body), self.assertRaises(UnsupportedLuastVersion):
                deobfuscate(template.replace('PARAM', '').replace('BODY', body), source_only=True)

    def test_source_only_runtime_function_local_state_shadowing(self):
        template = '''-- generated by luast v1.1.3
local p
p = {function() return "unused" end, print}
local s = 0
while true do
 s = 10 - s
 if s == 10 then
  local f = function(x)
   local y = x + 1
   local s = INIT
   return s + y
  end
  p[2](f(7))
  s = 1
 elseif s == 9 then break else break end
end
'''
        source = template.replace('INIT', '3')
        output, report = deobfuscate(source, source_only=True)
        self.assertEqual(report.static_recovery, 'v1.1.3-level1-dispatch-unrolled')
        self.assert_same(source, output)
        self.assertEqual(run_synthetic(output), [(11,)])
        for init in ('s', '(function() return s end)()'):
            with self.subTest(init=init), self.assertRaises(UnsupportedLuastVersion):
                deobfuscate(template.replace('INIT', init), source_only=True)

    def test_source_only_rejects_pool_function_capturing_dispatch_state(self):
        original = '''-- generated by luast v1.1.3
local s = 0
local p
p = {function() return s end, print}
while true do
 s = 10 - s
 if s == 10 then
  p[2](p[1]())
  s = 1
 elseif s == 9 then
  break
 else
  break
 end
end
'''
        with self.assertRaises(UnsupportedLuastVersion):
            deobfuscate(original, source_only=True)

    def test_source_only_pool_functions_reject_late_or_conditional_shuffle(self):
        prelude = '''-- generated by luast v1.1.3
local p
p = {function() return p[2] end, print}
local s = 0
while true do
 s = 10 - s
 if s == 10 then
  FIRST
 elseif s == 9 then
  p[1], p[2] = p[2], p[1]
  s = 2
 elseif s == 8 then
  break
 else
  break
 end
end
'''
        variants = ('p[2]("effect")\n s = 1', 's = if enabled then 1 else 2')
        for first in variants:
            with self.subTest(first=first):
                with self.assertRaises(UnsupportedLuastVersion):
                    deobfuscate(prelude.replace('FIRST', first), source_only=True)

    def test_constant_transition_evaluates_local_arithmetic(self):
        original = self.source.replace('        s = 1\n',
            '        local calc = 3\n        local result = calc * 4 + 1\n        s = if result == 13 then 1 else 2\n')
        output = self.lift(original)
        self.assertIn('printRef("hello")', output)
        self.assertNotIn('if result == 13', output)
        lua = original.replace('s = if result == 13 then 1 else 2', 's = (result == 13) and 1 or 2')
        self.assert_same(lua, output)

    def test_call_invalidates_known_transition_values(self):
        original = self.source.replace('        s = 1\n',
            '        local flag = 0\n        local mutate = function() flag = 1 end\n        mutate()\n        s = if flag == 0 then 1 else 2\n')
        output = self.lift(original)
        self.assertIn('function()', output)
        lua = original.replace('s = if flag == 0 then 1 else 2', 's = (flag == 0) and 1 or 2')
        self.assert_same(lua, output)
        self.assertEqual(run_synthetic(output), [])

    def test_branch_factoring_keeps_branch_local_bindings(self):
        from luastdeob import ast_nodes as A
        from luastdeob.level1_dispatch import _factor_suffix
        left = [A.LocalAssign(['x'], [A.Number(1)]), A.CallStat(A.Call(A.Name('print'), [A.Name('x')]))]
        right = [A.LocalAssign(['x'], [A.Number(2)]), A.CallStat(A.Call(A.Name('print'), [A.Name('x')]))]
        self.assertEqual(_factor_suffix(left, right, set()), (left, right, []))
        left = [A.CallStat(A.MethodCall(A.Name('obj'), 'Arena1', []))]
        right = [A.CallStat(A.MethodCall(A.Name('obj'), 'Arena2', []))]
        self.assertEqual(_factor_suffix(left, right, {'Arena1', 'Arena2'}), (left, right, []))

    def test_branch_joins_do_not_duplicate_common_tail(self):
        lines = ['-- generated by luast v1.1.3', 'local p = {print}',
                 'local s = 0', 'while true do', 's = 1000 - s']
        for i in range(8):
            n = i * 3
            lines.extend([('if' if i == 0 else 'elseif') + f' s == {1000 - n} then',
                          f's = if flags[{i + 1}] then {n + 1} else {n + 2}',
                          f'elseif s == {999 - n} then', f'p[1]("left", {i})', f's = {n + 3}',
                          f'elseif s == {998 - n} then', f'p[1]("right", {i})', f's = {n + 3}'])
        lines.extend(['elseif s == 976 then', 'break', 'else', 'break', 'end', 'end'])
        original = '\n'.join(lines)
        output = self.lift(original)
        self.assertLess(len(output), 20000)
        lua = original
        for i in range(8):
            n = i * 3
            lua = lua.replace(f's = if flags[{i + 1}] then {n + 1} else {n + 2}',
                              f's = flags[{i + 1}] and {n + 1} or {n + 2}')
        for flag_values in ('true,true,true,true,true,true,true,true',
                            'false,true,false,true,false,true,false,true'):
            prefix = 'flags = {' + flag_values + '}\n'
            self.assert_same(prefix + lua, prefix + output)

    def test_runtime_transition_emits_both_branches_without_guessing(self):
        original = self.source.replace('        s = 1\n',
            '        local q = e[4]\n        s = if guard(q) then 1 else 2\n')
        output = self.lift(original)
        self.assertIn('guard(', output)
        self.assertIn('if ', output)
        self.assertIn('printRef("hello")', output)
        self.assertNotIn('e[', output)

    def test_runtime_transition_cycles_and_unknown_targets_are_rejected(self):
        for transition in (
            's = if enabled then 0 else 1',
            's = if enabled then unknown else 1',
            's = if e then 1 else 2',
        ):
            with self.subTest(transition=transition):
                with self.assertRaises(UnsupportedLuastVersion):
                    deobfuscate(self.source.replace('        s = 1', '        ' + transition))

    def test_seeded_synthetic_dispatchers_preserve_observations(self):
        # Generated locally from trusted templates; input samples are not run.
        try:
            import lupa  # noqa: F401
        except ImportError:
            self.skipTest('lupa not installed')
        rng = random.Random(1357911)
        for case in range(80):
            size = rng.randint(4, 9)
            offsets = list(range(1, size + 1))
            sources = list(offsets)
            rng.shuffle(sources)
            print_idx = sources.index(1) + 1
            text_idx = sources.index(2) + 1
            fallback_idx = sources.index(3) + 1
            pool_items = ['print', f'"case-{case}"', '"fallback"'] + [str(i) for i in range(size - 3)]
            offset = rng.randint(20, 900)
            count = rng.randint(1, 4)
            left = ', '.join(f'a[{i}]' for i in offsets)
            right = ', '.join(f'a[{i}]' for i in sources)
            original = f'''-- generated by luast v1.1.3
local p = {{{', '.join(pool_items)}}}
local s = 0
while true do
  s = {offset} - s
  if s == {offset} then
    local a = p
    {left} = {right}
    s = 1
  elseif s == {offset - 1} then
    local a = p
    local callback = function(...) a[{print_idx}](...) end
    if enabled then
      for i = 1, {count} do callback(a[{text_idx}], i) end
    else
      callback(a[{fallback_idx}])
    end
    s = 2
  elseif s == {offset - 2} then
    break
  else
    break
  end
end
'''
            with self.subTest(case=case):
                output = self.lift(original)
                for flag in (False, True):
                    self.assert_same(original, output, enabled=flag)

    def test_deep_runtime_branch_expansion_is_bounded(self):
        # True path requires over 64 nested dynamic branches; reject it rather
        # than exhaust recursion or produce an incomplete script.
        lines = ['-- generated by luast v1.1.3', 'local d = {print}',
                 'local s = 0', 'while true do', 's = 500 - s']
        for i in range(70):
            lines.append(('if' if i == 0 else 'elseif') + f' s == {500 - i} then')
            lines.append(f's = if enabled then {i + 1} else 80')
        lines.extend(['elseif s == 430 then', 's = 80', 'elseif s == 420 then',
                      'break', 'else', 'break', 'end', 'end'])
        with self.assertRaises(UnsupportedLuastVersion):
            deobfuscate('\n'.join(lines))

    def test_initial_state_self_reference_is_not_assumed_zero(self):
        for replacement in ('local s = s', 'local s = nil\ns = s', 'local s = s + 1'):
            with self.subTest(replacement=replacement):
                original = self.source.replace('local s = nil\ns = 0', replacement)
                with self.assertRaises(UnsupportedLuastVersion):
                    deobfuscate(original)

    def test_inline_pool_self_reference_is_not_misbound(self):
        original = self.source.replace('local d\nd = {print, "hello", 1, 3}',
                                       'local d = {d, "hello", 1, 3}')
        with self.assertRaises(UnsupportedLuastVersion):
            deobfuscate(original)


if __name__ == '__main__':
    unittest.main()
