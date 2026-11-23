# SPDX-License-Identifier: AGPL-3.0-only
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import image
import register_flow
import readable_candidate


class CleanupTests(unittest.TestCase):
    def test_adjacent_call_setup_is_shortened_but_lookup_and_unpack_remain(self):
        text = ('local r0, r1, r2, r3\n'
                'r0 = _env["print"]\nr1 = "hello"\nr2 = r3\n'
                'r0(_unpack({r1,r2},1,2))\n'
                'r0 = 1\nr1 = 2\nr2 = 3\nreturn\n')
        output, report = readable_candidate.render(text, 'optimized')
        self.assertEqual(report['optimizations']['global_call_setups_inlined'], 1)
        self.assertIn('_env.print(_unpack({ "hello", ib_slot_3 }, 1, 2))', output)
        self.assertNotIn('ib_slot_1 = "hello"', output)
        image.parse_source(output.encode())

    def test_no_inline_when_setup_or_lifetime_is_ambiguous(self):
        prefix = ('local r0, r1, r2, r3\nr0 = _env["print"]\n'
                  'r1 = "hello"\nr2 = r3\nr0(_unpack({r1,r2},1,2))\n')
        cases = {
            'read after call': prefix + 'print(r1)\nreturn\n',
            'argument source overwritten': prefix.replace('r2 = r3', 'r2 = r1') + 'return\n',
            'effectful argument setup': prefix.replace('r2 = r3', 'r2 = f()') + 'return\n',
            'unpack count mismatch': prefix.replace('},1,2)', '},1,1)') + 'return\n',
            'duplicate argument register': prefix.replace('{r1,r2}', '{r1,r1}') + 'return\n',
            'intervening call': prefix.replace('r2 = r3\n', 'r2 = r3\nf()\n') + 'return\n',
        }
        for label, source in cases.items():
            with self.subTest(label=label):
                output, report = readable_candidate.render(source, 'optimized')
                self.assertEqual(report['optimizations']['global_call_setups_inlined'], 0)
                self.assertIn('_unpack(', output)

    def test_global_register_like_names_are_not_eliminated(self):
        source = 'r9 = 1\nr9 = 2\nreturn\n'
        out, report = readable_candidate.render(source, 'optimized')
        self.assertEqual(report['optimizations']['adjacent_overwritten_literal_writes_removed'], 0)
        self.assertIn('r9 = 1', out)
        self.assertIn('r9 = 2', out)

    def test_long_distance_read_keeps_register_live(self):
        prefix = ('local r0, r1\nr0 = _env["print"]\nr1 = "hello"\n'
                  'r0(_unpack({r1},1,1))\n')
        source = prefix + ('r2 = 0\n' * 80) + 'return r1\n'
        _, report = readable_candidate.render(source, 'optimized')
        self.assertEqual(report['optimizations']['global_call_setups_inlined'], 0)

    def test_nested_loop_requires_unconditional_overwrite(self):
        source = ('local r0, r1\nwhile true do\n'
                  'r0 = _env["print"]\nr1 = "hello"\nr0(_unpack({r1},1,1))\n'
                  'if flag then break end\nr0 = 1\nr1 = 2\nend\nreturn r1\n')
        _, report = readable_candidate.render(source, 'optimized')
        self.assertEqual(report['optimizations']['global_call_setups_inlined'], 0)

    def test_loop_backedge_prevents_removing_a_live_temporary(self):
        source = ('local r0, r1\nwhile flag do\n'
                  'if r1 then _env.print(r1) end\n'
                  'r0 = _env["print"]\nr1 = "hello"\nr0(_unpack({r1},1,1))\nend\nreturn\n')
        _, report = readable_candidate.render(source, 'optimized')
        self.assertEqual(report['optimizations']['global_call_setups_inlined'], 0)

    def test_closure_captures_and_shadowed_parameters_force_raw_fallback(self):
        samples = (
            'local r0\nlocal f = function() return r0 end\nreturn f()\n',
            'local r0\nlocal f = function(r0) return r0 end\nreturn f(r0)\n',
        )
        for source in samples:
            with self.subTest(source=source):
                out, report = readable_candidate.render(source, 'optimized')
                self.assertEqual(out, source)
                self.assertEqual(report['presentation_fallback'], 'raw: incomplete register flow')
                self.assertEqual(report['structured_liveness']['captured_registers'], ['r0'])

    def test_nested_register_shadowing_forces_raw_fallback(self):
        sources = (
            'local r0\nr0 = 7\ndo local r0 = 2; print(r0) end\nreturn r0\n',
            'local r0\nr0 = 7\nfor r0 = 1, 2 do print(r0) end\nreturn r0\n',
        )
        for source in sources:
            out, report = readable_candidate.render(source, 'optimized')
            self.assertEqual(out, source)
            self.assertEqual(report['structured_liveness']['shadowed_registers'], ['r0'])

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic fixtures only')
    def test_effect_order_nil_arity_and_dynamic_lookup_preserved(self):
        source = ("local r0, r1, r2, r3\n"
                  "local log = {}\n"
                  "local _env = setmetatable({}, {__index = function(_, k)\n"
                  " log[#log+1] = 'lookup:' .. k; if k == 'flag' then return true end\n"
                  " return function(...) log[#log+1] = 'call:' .. select('#', ...) .. ':' .. tostring(({...})[2]) end\n"
                  "end})\n"
                  "local _unpack = function(t, i, j) log[#log+1] = 'unpack'; return t[1], nil, 'extra' end\n"
                  "r0 = _env['print']\nr1 = 17\nr2 = nil\nr0(_unpack({r1, r2}, 1, 2))\n"
                  "r3 = _env['flag']\nif r3 then _env.print('yes') else _env.print('no') end\n"
                  "print(table.concat(log, '|'))\n")
        out, report = readable_candidate.render(source, 'optimized')
        self.assertEqual(report['optimizations']['global_call_setups_inlined'], 1)
        self.assertEqual(report['optimizations']['environment_tests_inlined'], 1)
        with tempfile.TemporaryDirectory() as tmp:
            paths = [Path(tmp) / 'raw.lua', Path(tmp) / 'optimized.lua']
            paths[0].write_text(source); paths[1].write_text(out)
            traces = [subprocess.run([os.environ['LUA51'], str(p)], capture_output=True, check=True, timeout=5).stdout for p in paths]
            self.assertEqual(*traces)
            self.assertIn(b'lookup:print|unpack|call:3:nil|lookup:flag|lookup:print|call:1:nil', traces[0])

    def test_flow_budget_failure_keeps_the_raw_candidate(self):
        source = 'local r0\nr0 = 1.0\nreturn r0\n'
        with patch.object(register_flow, 'MAX_TRANSFERS', 1):
            out, report = readable_candidate.render(source, 'optimized')
        self.assertEqual(out, source)
        self.assertEqual(report['structured_liveness']['status'], 'budget-exceeded')
        self.assertEqual(report['presentation_fallback'], 'raw: incomplete register flow')

    def test_integral_decimal_normalization_preserves_edge_literals(self):
        source = ('local r0, r1, r2, r3, r4, r5\nr0 = 1.0\nr1 = 2.00\n'
                  'r2 = 0.0\nr3 = -0.0\nr4 = 9007199254740993.0\nr5 = 1.5\n'
                  'return r0, r1, r2, r3, r4, r5\n')
        out, report = readable_candidate.render(source, 'optimized')
        self.assertEqual(report['optimizations']['lua51_integral_decimals_normalized'], 2)
        self.assertIn('ib_slot_0 = 1\n', out)
        self.assertIn('ib_slot_1 = 2\n', out)
        self.assertIn('ib_slot_2 = 0.0', out)
        self.assertIn('ib_slot_3 = -0.0', out)
        self.assertIn('9007199254740993.0', out)
        self.assertIn('1.5', out)

    def test_environment_condition_is_not_inlined_if_used_inside_branch(self):
        source = ('local r0\nr0 = _env["flag"]\nif r0 then _env.print(r0) end\nreturn\n')
        _, report = readable_candidate.render(source, 'optimized')
        self.assertEqual(report['optimizations']['environment_tests_inlined'], 0)

    def test_terminal_else_with_local_declaration_is_not_flattened(self):
        source = ('while flag do if cond then break else local x = 1; _env.print(x) end end\nreturn\n')
        _, report = readable_candidate.render(source, 'optimized')
        self.assertEqual(report['optimizations']['terminal_else_blocks_flattened'], 0)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic fixtures only')
    def test_numeric_normalization_preserves_lua51_negative_zero(self):
        source = ('local r0, r1, r2, r3\nr0 = 1.0\nr1 = -2.0\n'
                  'r2 = 0.0\nr3 = -0.0\nprint(r0, r1, 1 / r2, 1 / r3)\n')
        out, report = readable_candidate.render(source, 'optimized')
        self.assertEqual(report['optimizations']['lua51_integral_decimals_normalized'], 2)
        with tempfile.TemporaryDirectory() as tmp:
            paths = [Path(tmp) / 'raw.lua', Path(tmp) / 'optimized.lua']
            paths[0].write_text(source)
            paths[1].write_text(out)
            traces = [subprocess.run([os.environ['LUA51'], str(p)], capture_output=True, check=True, timeout=5).stdout for p in paths]
            self.assertEqual(*traces)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic fixtures only')
    def test_optimized_example_matches_vm_effects_and_custom_unpack(self):
        lua = os.environ['LUA51']
        harness = ROOT / 'tests' / 'loop_harness.lua'
        vm = ROOT / 'tests' / 'fixtures' / 'loop_nested_break.obfuscated.lua'
        optimized = ROOT / 'examples' / 'nested_break.optimized.lua'
        unluac = ROOT / 'examples' / 'nested_break.unluac.lua'
        for case in ('positive', 'break', 'break_later'):
            for mode in (None, 'custom-unpack', 'custom-unpack-nil'):
                with self.subTest(case=case, mode=mode):
                    def trace(path):
                        command = [lua, str(harness), str(path), case]
                        if mode:
                            command.append(mode)
                        return subprocess.run(command, capture_output=True, check=True, timeout=5).stdout
                    self.assertEqual(trace(vm), trace(optimized))
                    self.assertEqual(trace(vm), trace(unluac))
            default_trace = subprocess.run([lua, str(harness), str(vm), case], capture_output=True, check=True, timeout=5).stdout
            changed_trace = subprocess.run([lua, str(harness), str(vm), case, 'custom-unpack-nil'], capture_output=True, check=True, timeout=5).stdout
            self.assertNotEqual(default_trace, changed_trace)


if __name__ == '__main__':
    unittest.main()
