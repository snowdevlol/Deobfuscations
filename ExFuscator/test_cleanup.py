"""Cleanup tests: only fixed synthetic Lua fixtures are ever executed."""
import difflib
import os
import re
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from cleanup import PASSES, QUARANTINE_CANDIDATES, cleanup, report_text
from exfuscator import _parse, Unsupported


class CleanupTests(unittest.TestCase):
    def test_unknowns_and_barrier_are_preserved(self):
        source = '''-- UNRESOLVED: guards
error("UNRESOLVED: runtime guards and environment have not been recovered")
local UNRESOLVED_ENV, UNRESOLVED_PACK, UNRESOLVED_CLOSURE = nil, nil, nil
local r43, r44, r1
r44 = r43
error("UNRESOLVED: DECOY_114 at instruction 4")
r1 = UNRESOLVED_ENV["print"]
r1 = UNRESOLVED_PACK(r1("x"))
r1 = UNRESOLVED_CLOSURE(r1)
'''
        result, report = cleanup(source, quarantine=QUARANTINE_CANDIDATES)
        self.assertIn('runtime guards and environment have not been recovered', result)
        self.assertIn('UNRESOLVED: DECOY_114 at instruction 4', result)
        self.assertIn('r44 = r43', result)
        self.assertIn('UNRESOLVED_ENV.print', result)
        self.assertIn('UNRESOLVED_PACK(', result)
        self.assertIn('UNRESOLVED_CLOSURE', result)
        self.assertEqual(report['decoys_removed'], 0)
        self.assertEqual(report['barrier_removed'], 0)
        self.assertIn('upvalues', report['quarantined_passes'])
        _parse(result)
        kept, kept_report = cleanup(source, disabled={'barrier'})
        self.assertIn('runtime guards and environment have not been recovered', kept)
        self.assertEqual(kept_report['barrier_removed'], 0)

    def test_opaque_conditions_and_disabled_flags(self):
        source = '''local r1
if 4 < 5 then goto pc_1 end
if false then goto pc_2 end
if r1 == 5 then goto pc_2 end
if 9007199254740993 == 9007199254740992 then goto pc_2 end
if true then -- UNRESOLVED may be relevant
  goto pc_2
end
::pc_1::
::pc_2::
'''
        result, report = cleanup(source, disabled=('unflatten',))
        self.assertEqual(report['opaque_predicates_removed'], 2)
        self.assertIn('goto pc_1', result)
        self.assertIn('do end', result)
        self.assertIn('if r1 == 5', result)
        self.assertIn('if 9007199254740993', result)
        self.assertIn('-- UNRESOLVED may be relevant', result)
        untouched, stats = cleanup(source, disabled=('opaque', 'unflatten', 'expressions'))
        self.assertEqual(untouched, source)
        self.assertEqual(stats['opaque_predicates_removed'], 0)
        _parse(result)

    def test_opaque_values_do_not_cross_gotos_or_labels(self):
        source = '''local r1=0
goto pc_1
r1 = 4
::pc_1::
if r1 == 4 then goto pc_2 end
do return "correct" end
::pc_2::
return "wrong"
'''
        disabled = {name for name, _ in PASSES if name != 'opaque'}
        result, report = cleanup(source, disabled=disabled)
        self.assertEqual(report['opaque_predicates_removed'], 0)
        self.assertEqual(result, source)
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        runtime = LuaRuntime(unpack_returned_tuples=True)
        self.assertEqual(runtime.execute(source), 'correct')
        self.assertEqual(runtime.execute(result), 'correct')

    def test_dot_keys_are_lexical_not_regex(self):
        source = '''local t={}
t["valid"] = 1
t['also_valid'] = 2
t["end"] = 3
t["bad-key"] = 4
local s = 'do not change t["valid"]'
-- t["valid"] is a comment
'''
        result, report = cleanup(source)
        self.assertIn('t.valid = 1', result)
        self.assertIn('t.also_valid = 2', result)
        self.assertIn('t["end"]', result)
        self.assertIn('t["bad-key"]', result)
        self.assertIn("'do not change t[\"valid\"]'", result)
        self.assertIn('-- t["valid"] is a comment', result)
        self.assertEqual(report['dot_fields'], 2)
        self.assertEqual(cleanup(source, disabled=('expressions',))[0], source)
        _parse(result)

    def test_dot_fields_do_not_merge_with_adjacent_lua_token(self):
        source = 'function f() local q9 = {} q9["assert"] = q9["assert"]end\n'
        result, report = cleanup(source, disabled={name for name, _ in PASSES if name != 'expressions'})
        self.assertIn('q9.assert = q9["assert"]end', result)
        self.assertEqual(report['dot_fields'], 1)
        _parse(result)

    def test_only_immediate_same_block_goto_is_eliminated(self):
        source = '''local t={}
goto pc_1
::pc_1::
t["x"] = 1
goto pc_3
t["x"] = 2
::pc_3::
return t
'''
        result, report = cleanup(source, disabled=('expressions',))
        self.assertEqual(report['fallthrough_gotos_removed'], 1)
        self.assertIn('::pc_1::', result)
        self.assertNotIn('goto pc_1', result)
        self.assertIn('goto pc_3', result)
        self.assertEqual(cleanup(source, disabled=('unflatten', 'linear', 'expressions'))[0], source)
        _parse(result)

    def test_structured_branch_preserves_comparison_and_effect_order(self):
        # Fixed synthetic fixture only; no sample, recovered input, or lifted
        # output from a user is executed in these tests.
        source = '''local function run(x, y, events)
if x < y then goto pc_1 end
events[#events+1] = "false"
goto pc_2
::pc_1::
events[#events+1] = "true"
::pc_2::
return table.concat(events, ",")
end
return run
'''
        disabled = {name for name, _ in PASSES if name != 'branches'}
        result, report = cleanup(source, disabled=disabled)
        self.assertEqual(report['structured_branches_rebuilt'], 1)
        self.assertIn('if x < y then', result)
        self.assertIn('else', result)
        self.assertNotIn('goto pc_1', result)
        self.assertNotIn('goto pc_2', result)
        _parse(result)
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        runtime = LuaRuntime(unpack_returned_tuples=True)
        original = runtime.execute(source)
        candidate = runtime.execute(result)
        for x, y in ((1, 2), (2, 1), (4, 4)):
            with self.subTest(x=x, y=y):
                self.assertEqual(original(x, y, runtime.table()), candidate(x, y, runtime.table()))
        # Verify the comparison metamethod is called exactly once in both.
        harness = '''
return function(run)
  local log={}
  local mt={__lt=function() log[#log+1]='compare'; return true end}
  local x=setmetatable({}, mt)
  return run(x, x, log)
end
'''
        compare = runtime.execute(harness)
        self.assertEqual(compare(original), 'compare,true')
        self.assertEqual(compare(candidate), 'compare,true')

    def test_structured_branch_rejects_other_entries_and_scope_changes(self):
        base = '''local a=0
if a == 0 then goto pc_1 end
a=1
goto pc_2
::pc_1::
a=2
::pc_2::
return a
'''
        only_branches = {name for name, _ in PASSES if name != 'branches'}
        cases = [
            base.replace('local a=0', 'local a=0\nif a then goto pc_1 end'),
            base.replace('a=2', '::extra::\na=2'),
            base.replace('a=2', 'a=2 -- keep this comment'),
            base.replace('a=2', 'if a then return a end'),
        ]
        for source in cases:
            with self.subTest(source=source):
                result, report = cleanup(source, disabled=only_branches)
                self.assertEqual(report['structured_branches_rebuilt'], 0)
                self.assertEqual(result, source)
        # This jumps into b's local scope: validation must reject it, not
        # return a syntactically invalid candidate.
        with self.assertRaises(Unsupported):
            cleanup(base.replace('a=1', 'local b=1'), disabled=only_branches)
        unchanged, report = cleanup(base, disabled={'branches', 'opaque', 'unflatten', 'expressions'})
        self.assertEqual(unchanged, base)
        self.assertEqual(report['structured_branches_rebuilt'], 0)

    def test_per_pass_trusted_runtime_comparison(self):
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        # Fixed, intentionally benign fixture only. Never execute CLI input,
        # user samples, or output lifted from external programs.
        original = '''local events={}
local t=setmetatable({}, {__index=function(_,k) events[#events+1]=k; return 42 end})
local x=t["ok"]
if 5 < 7 then goto pc_1 end
events[#events+1]="bad"
::pc_1::
goto pc_2
::pc_2::
return x,table.concat(events,",")
'''
        runtime = LuaRuntime(unpack_returned_tuples=True)
        expected = runtime.execute(original)
        current = original
        names = {name for name, _ in PASSES}
        for name, _ in PASSES:
            transformed, _ = cleanup(current, disabled=names - {name})
            actual = runtime.execute(transformed)
            diff = '\n'.join(difflib.unified_diff(current.splitlines(), transformed.splitlines(),
                                                   fromfile='before', tofile=name, lineterm=''))
            self.assertEqual(actual, expected, f'Pass {name} broke the trusted fixture:\n{diff}')
            current = transformed
        self.assertEqual(expected, (42, 'ok'))

    def test_numeric_loop_rebuild_remains_quarantined(self):
        source = '''prototype_1 = function()
local r1, r2, r3, r4
r2 = 3
r1 = 1
r1 = r1 - 1; goto pc_1
::pc_1::
r1 = r1 + 1; if r1 <= r2 then r3 = r1; goto pc_2 end
::pc_2::
r4 = r3
goto pc_1
end
'''
        disabled = {name for name, _ in PASSES if name != 'numeric-loops'}
        result, report = cleanup(source, disabled=disabled, quarantine={'numeric-loops'})
        self.assertEqual(report['numeric_loops_rebuilt'], 0)
        self.assertEqual(result, source)
        self.assertIn('numeric-loops', report['quarantined_passes'])
        _parse(result)

    @unittest.skipUnless(shutil.which('lua5.4'), 'lua5.4 is not installed')
    def test_nested_block_gotos_remain_visible_to_lua54_after_each_pass(self):
        source = '''prototype_0 = function()
  local r1
  r1 = 0
  do
    ::inner::
    r1 = r1 + 1
    if r1 < 2 then goto inner end
  end
  goto done
  ::done::
  return r1
end
'''
        pass_names = {name for name, _ in PASSES}
        for name, _ in PASSES:
            with self.subTest(pass_name=name):
                transformed, _ = cleanup(source, disabled=pass_names - {name})
                with tempfile.NamedTemporaryFile('w', suffix='.lua') as fixture:
                    fixture.write(transformed)
                    fixture.flush()
                    result = subprocess.run(
                        ['lua5.4', '-e',
                         'assert(loadfile(arg[0]))', fixture.name],
                        capture_output=True, text=True, timeout=20)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertNotIn('no visible label', result.stderr.lower())

    def test_cli_report_and_does_not_overwrite(self):
        cli = Path(__file__).with_name('cleanup.py')
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            inp, out = folder / 'input.lua', folder / 'output.lua'
            inp.write_text('local prototype_0\nprototype_0 = function()\nlocal t = {}\nt["x"] = 1\nend\n')
            result = subprocess.run([sys.executable, str(cli), str(inp), '-o', str(out), '--report'],
                                    capture_output=True, text=True, env=os.environ.copy(), timeout=20)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn('decoys removed=0', result.stderr)
            self.assertIn('dot fields=1', result.stderr)
            self.assertIn('not run', result.stderr)
            self.assertIn('t.x = 1', out.read_text())
            result = subprocess.run([sys.executable, str(cli), str(inp), '-o', str(out)],
                                    capture_output=True, text=True, env=os.environ.copy(), timeout=20)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('t.x = 1', out.read_text())
            result = subprocess.run([sys.executable, str(cli), str(inp), '-o', str(inp)],
                                    capture_output=True, text=True, env=os.environ.copy(), timeout=20)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('t["x"]', inp.read_text())

    @unittest.skipUnless(os.getenv('EXF_SAMPLE_DIR'), 'external samples not supplied')
    def test_reference_partial_lift_static_only(self):
        from decompile import lift
        from vm_instructions import decode
        for file in ('out.lua', 'examples/user_sample_v52_obfuscated.lua'):
            with self.subTest(file=file):
                path = Path(os.environ['EXF_SAMPLE_DIR']) / file
                raw, _ = lift(decode(path.read_text(encoding='utf8')))
                cleaned, report = cleanup(raw, quarantine=QUARANTINE_CANDIDATES)
                unknown = r'error\("UNRESOLVED: [^"\n]+"\)'
                self.assertCountEqual(re.findall(unknown, raw), re.findall(unknown, cleaned))
                self.assertEqual(report['decoys_removed'], 0)
                self.assertIn('error("UNRESOLVED: runtime guards', cleaned)
                _parse(cleaned)

    def test_unknown_flag_and_report(self):
        with self.assertRaises(ValueError): cleanup('return 1', disabled=('misspelled',))
        _, stats = cleanup('return 1')
        self.assertIn('flattened blocks removed=0', report_text(stats))


class DeadCodeTests(unittest.TestCase):
    JUNK = '''prototype_0 = function(...)
  local r1, r2, r40, r41, r42, r44, r43
  r1 = 5
  r40 = 432
  r41 = 432
  r41 = -r41
  r42 = 0
  if r41 < r40 then goto L1 end
  r41 = r40 * r41
  r42 = r41 .. r40
  ::L1::
  r44 = r43
  print(r1)
end
'''

    def run_pass(self, source):
        from cleanup import remove_dead_code
        report = dict(dead_stores_removed=0, dead_labels_removed=0,
                      unreachable_statements_removed=0, opaque_conditions_folded=0,
                      linear_gotos_removed=0)
        return remove_dead_code(source, None, report), report

    def test_known_condition_is_folded_and_junk_removed(self):
        result, report = self.run_pass(self.JUNK)
        self.assertIn('r1 = 5', result)
        self.assertIn('print(r1)', result)
        for junk in ('r40', 'r41', 'r42', 'r44', 'goto', '::L1::'):
            self.assertNotIn(junk, result.split('local')[1].split('\n', 1)[1])
        self.assertEqual(report['opaque_conditions_folded'], 1)
        _parse(result)

    def test_loop_back_edge_is_never_folded(self):
        source = '''prototype_0 = function(...)
  local r1, r2
  r1 = 0
  ::top::
  r1 = r1 + 1
  if r1 < 3 then goto top end
  print(r1)
end
'''
        result, report = self.run_pass(source)
        self.assertIn('if r1 < 3 then goto top end', result)
        self.assertIn('::top::', result)
        self.assertEqual(report['opaque_conditions_folded'], 0)

    def test_stores_that_are_read_are_kept(self):
        source = '''prototype_0 = function(...)
  local r1, r2
  r1 = 7
  r2 = r1 + 1
  print(r2)
end
'''
        result, report = self.run_pass(source)
        self.assertIn('r1 = 7', result)
        self.assertIn('r2 = r1 + 1', result)
        self.assertEqual(report['dead_stores_removed'], 0)

    def test_calls_and_field_reads_are_never_removed_even_if_unused(self):
        source = '''prototype_0 = function(...)
  local r1, r2
  r1 = f(1)
  r2 = t.x
end
'''
        result, report = self.run_pass(source)
        self.assertIn('r1 = f(1)', result)
        self.assertIn('r2 = t.x', result)

    def test_whole_prototype_is_analysed_when_a_nested_end_is_at_column_zero(self):
        source = '''prototype_0 = function(...)
  local r1, r2
  r1 = 5
  r2 = 1
  while true do
    if r2 == 1 then
    r2 = 2
    else
    break
    end
end
  print(r1)
end
'''
        result, report = self.run_pass(source)
        self.assertIn('r1 = 5', result)
        self.assertIn('print(r1)', result)

    def test_local_declaration_with_register_read_keeps_the_store(self):
        source = '''prototype_4 = function(__captures, arg1)
  local r7, r8, r9
  r7 = arg1
  r8 = r7
  local __capture_cell_r8 = {r8}
  r9 = function(...) return prototype_5({__capture_cell_r8}, ...) end
  do return r9 end
end
'''
        result, report = self.run_pass(source)
        self.assertIn('r7 = arg1', result)
        self.assertIn('r8 = r7', result)
        self.assertEqual(report['dead_stores_removed'], 0)

    def test_unproven_deadcode_pass_is_quarantined(self):
        with_pass, report = cleanup(self.JUNK, quarantine={'deadcode'})
        without, _ = cleanup(self.JUNK, disabled={'deadcode'})
        self.assertEqual(with_pass, without)
        self.assertIn('r44 = r43', with_pass)
        self.assertIn('deadcode', report['quarantined_passes'])


if __name__ == '__main__':
    unittest.main()
