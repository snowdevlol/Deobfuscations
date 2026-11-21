"""Tests for conservative call inlining; execute only fixed synthetic Lua."""
import os
from pathlib import Path
import shutil
import subprocess
import unittest

from cleanup import PASSES, cleanup


class CallInliningTests(unittest.TestCase):
    @staticmethod
    def transform(source, disable_format=False):
        disabled = {name for name, _ in PASSES if name != 'format'}
        if disable_format:
            disabled.add('format')
        return cleanup(source, disabled=disabled)

    def test_literal_call_replaces_single_use_temporaries(self):
        source = '''local prototype_0
prototype_0 = function()
  local r1, r2, r3
  r1 = print
  r2 = "hello"
  r3 = 42
  r1(r2, r3)
end
'''
        output, report = self.transform(source)
        self.assertIn('print("hello", 42)', output)
        self.assertNotIn('r1 = print', output)
        self.assertEqual(report['calls_inlined'], 1)
        self.assertEqual(self.transform(source, disable_format=True)[0], source)

    def test_reused_captured_and_effectful_values_are_not_inlined(self):
        cases = [
            '''local prototype_0
prototype_0 = function()
 local r1, r2
 r1 = print
 r2 = "hello"
 r1(r2)
 print(r2)
end
''',
            '''local prototype_0
prototype_0 = function()
 local r1, r2
 local function captured() return r2 end
 r1 = print
 r2 = "hello"
 r1(r2)
end
''',
            '''local prototype_0
prototype_0 = function()
 local r1, r2
 r1 = print
 r2 = effect()
 r1(r2)
end
''',
            '''local prototype_0
prototype_0 = function()
 local r1, r2
 r1 = print
 ::label::
 r2 = "hello"
 r1(r2)
end
''',
            '''local prototype_0
prototype_0 = function()
 local r1, r2
 r1 = print
 r2 = "hello"
 r1(r2 -- UNRESOLVED argument\n )
end
''',
            '''local prototype_0
prototype_0 = function()
 local r1
 local r1 = print
 r1()
end
''',
            '''local prototype_0
prototype_0 = function()
 r1 = print
 r1()
 local r1
end
''',
            '''local prototype_0
prototype_0 = function()
 local r1
 r1 = print
 r2 = "global write"
 r1(r2)
 local r2
end
''',
        ]
        for source in cases:
            with self.subTest(source=source):
                output, report = self.transform(source)
                self.assertEqual(output, source)
                self.assertEqual(report['calls_inlined'], 0)

    def test_preserves_unresolved_comment_during_inlining(self):
        source = '''local prototype_0
prototype_0 = function()
 local r1, r2
 r1 = print -- UNRESOLVED environment lookup
 r2 = "hello"
 r1(r2)
end
'''
        output, report = self.transform(source)
        self.assertIn('-- UNRESOLVED environment lookup', output)
        self.assertIn('print("hello")', output)
        self.assertEqual(report['calls_inlined'], 1)

    def test_goto_liveness_rewrites_reused_registers(self):
        source = '''local prototype_0
prototype_0 = function()
 local r1, r2
 local n = 0
 ::again::
 r1 = print -- UNRESOLVED environment lookup
 r2 = "hello"
 r1(r2)
 r1 = nil
 r2 = nil
 n = n + 1
 if n < 2 then goto again end
end
prototype_0()
'''
        output, report = self.transform(source)
        self.assertIn('print("hello")', output)
        self.assertIn('-- UNRESOLVED environment lookup', output)
        self.assertIn('goto again', output)
        self.assertEqual(report['calls_inlined'], 1)
        if shutil.which('lua5.4'):
            def run(code):
                return subprocess.run([shutil.which('lua5.4'), '-E', '-'], input=code.encode(),
                                      capture_output=True, timeout=5, env={'PATH': os.defpath})
            before, after = run(source), run(output)
            self.assertEqual(before.returncode, 0, before.stderr.decode(errors='replace'))
            self.assertEqual(after.returncode, 0, after.stderr.decode(errors='replace'))
            self.assertEqual(before.stdout, b'hello\nhello\n')
            self.assertEqual(after.stdout, before.stdout)

    def test_cfg_reads_on_any_successor_block_inlining(self):
        sources = [
            '''local prototype_0
prototype_0 = function()
 local r1, r2
 r1 = print
 r2 = "hello"
 r1(r2)
 goto later
 ::later::
 inspect(r1, r2)
end
''',
            '''local prototype_0
prototype_0 = function()
 local r1, r2
 ::again::
 inspect(r1)
 r1 = print
 r2 = "hello"
 r1(r2)
 goto again
end
''',
            '''local prototype_0
prototype_0 = function()
 local r1, r2
 r1 = print
 r2 = "hello"
 r1(r2)
 if condition then goto read end
 r1 = nil
 r2 = nil
 goto done
 ::read::
 inspect(r1, r2)
 ::done::
 return
end
''',
            '''local prototype_0
prototype_0 = function()
 local r1, r2
 local function capture() return r2 end
 r1 = print
 r2 = "hello"
 r1(r2)
 r1 = nil
 r2 = nil
end
''',
            '''local prototype_0
prototype_0 = function()
 local r1, r2
 r1 = print
 r2 = "hello"
 r1(r2)
 while condition do r1 = nil end
end
''',
        ]
        for source in sources:
            with self.subTest(source=source):
                output, report = self.transform(source)
                self.assertEqual(output, source)
                self.assertEqual(report['calls_inlined'], 0)

    def test_checked_in_lift_has_readable_calls_without_executing_it(self):
        fixture = Path(__file__).parent / 'tests' / 'fixtures' / 'raw_lift.lua'
        output, report = cleanup(fixture.read_text(encoding='utf8'))
        self.assertIn('print("branch found?? no way")', output)
        self.assertIn('print("still no branch for u :)")', output)
        self.assertIn('-- UNRESOLVED environment lookup', output)
        self.assertEqual(report['calls_inlined'], 2)

    def test_entry_does_not_shadow_existing_forward_declaration(self):
        source = '''local prototype_0
prototype_0 = function()
 local r1, r2
 r1 = print
 r2 = "hello"
 r1(r2)
end
-- UNRESOLVED entry, call bindings, guard behavior and 0 lifted operations.
'''
        output, report = cleanup(source)
        self.assertEqual(output.count('local prototype_0\n'), 1)
        self.assertIn('print("hello")', output)
        self.assertIn('prototype_0(...)', output)
        self.assertEqual(report['calls_inlined'], 1)
        self.assertEqual(report['forward_declarations_verified'], 1)

    def test_entry_declines_partially_declared_prototypes(self):
        source = '''local prototype_0
prototype_0 = function() end
prototype_1 = function() end
-- UNRESOLVED entry, call bindings, guard behavior and 0 lifted operations.
'''
        disabled = {name for name, _ in PASSES if name != 'entry'}
        output, report = cleanup(source, disabled=disabled)
        self.assertEqual(output, source)
        self.assertEqual(report['entry_blocked'], 1)
        self.assertEqual(report['entry_calls_added'], 0)

    def test_strings_and_comments_are_not_rewritten(self):
        source = '''local prototype_0
prototype_0 = function()
 local r1, r2
 r1 = print
 r2 = "r1 -- not a comment"
 r1(r2)
 -- r1(r2) is a comment
end
'''
        output, report = self.transform(source)
        self.assertIn('print("r1 -- not a comment")', output)
        self.assertIn('-- r1(r2) is a comment', output)
        self.assertEqual(report['calls_inlined'], 1)

    @unittest.skipUnless(shutil.which('lua5.4'), 'lua5.4 is not installed')
    def test_fixed_fixture_preserves_lookup_call_order_errors_and_nil(self):
        source = '''local prototype_0
local events = {}
local outer_print, outer_tostring = print, tostring
local _ENV = setmetatable({}, {__index = function(_, name)
  events[#events + 1] = "lookup:" .. name
  if name == "callee" then
    return function(a, b, c)
      events[#events + 1] = "call:" .. outer_tostring(a) .. ":" .. outer_tostring(b) .. ":" .. outer_tostring(c)
      error("synthetic error")
    end
  end
end})
prototype_0 = function()
  local r1, r2, r3, r4
  r1 = callee
  r2 = "x"
  r3 = nil
  r4 = 4
  r1(r2, r3, r4)
end
local ok, err = pcall(prototype_0)
events[#events + 1] = "caught:" .. outer_tostring(ok)
outer_print(table.concat(events, "|"))
'''
        # Use the ordinary globals for the harness, but record lookup of callee.
        source = source.replace('local _ENV = setmetatable({},',
                                'local _ENV = setmetatable({pcall=pcall, table=table, error=error},')
        output, report = self.transform(source)
        self.assertEqual(report['calls_inlined'], 1)
        lua = shutil.which('lua5.4')
        def run(code):
            return subprocess.run([lua, '-E', '-'], input=code.encode(), capture_output=True,
                                  env={'PATH': os.defpath}, timeout=5)
        before, after = run(source), run(output)
        self.assertEqual(before.returncode, 0, before.stderr.decode(errors='replace'))
        self.assertEqual(after.returncode, 0, after.stderr.decode(errors='replace'))
        self.assertEqual(before.stdout, after.stdout)
        self.assertEqual(before.stdout, b'lookup:callee|call:x:nil:4|caught:false\n')


if __name__ == '__main__':
    unittest.main()
