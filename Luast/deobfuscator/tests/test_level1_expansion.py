"""Synthetic tests for conservative Level 1 dispatcher coverage.

Only these deliberately authored programs are executed in a local Lua runtime.
User samples and third-party samples are never executed.
"""
import random
import sys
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
