# SPDX-License-Identifier: AGPL-3.0-only
"""Regression tests use trusted synthetic sources; input is never executed by the bot."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import readable_candidate


class BotNameScopeTests(unittest.TestCase):
    def transform(self, raw):
        optimized, report = readable_candidate.render(raw, 'optimized')
        if report['presentation_fallback'] is not None:
            return readable_candidate.strip_bot_candidate_header(optimized), report
        return readable_candidate.render_bot_clean(optimized, report['inferred_variables']), report

    def test_usage_roles_and_loop_local_without_example_names(self):
        source = ('local r0,r1\nr0=0\nfor n=1,4 do\n'
                  'do local a,b=n,9; r1=a*b end\n'
                  'do local a,b=r0,r1; r0=a+b end\n'
                  'observe(r1)\nend\nreturn r0\n')
        out, _ = self.transform(source)
        self.assertIn('local total = 0', out)
        self.assertIn('    local value = n * 9', out)
        self.assertIn('    total = total + value', out)
        self.assertIn('    observe(value)', out)
        self.assertIn('return total', out)
        self.assertNotIn('ib_slot_', out)
        self.assertNotIn('ib_value_', out)

    def test_collisions_with_existing_locals_and_globals_are_avoided(self):
        source = ('local r0,r1\nlocal total=21\nr0=0\nfor n=1,2 do\n'
                  'do local a,b=n,5; r1=a*b end\n'
                  'do local a,b=r0,r1; r0=a+b end\n'
                  'print(total,value,r1)\nend\nreturn r0,total\n')
        out, _ = self.transform(source)
        self.assertIn('local total2\n', out)
        self.assertIn('total2 = 0', out)
        self.assertIn('local value2 = n * 5', out)
        self.assertIn('print(total, value, value2)', out)
        self.assertIn('return total2, total', out)

    def test_read_before_loop_write_prevents_localization(self):
        raw = ('local r1\nfor n=1,2 do\nprint(r1)\n'
               'do local a,b=n,2; r1=a*b end\nend\n')
        out, _ = self.transform(raw)
        self.assertIn('local value\n', out)
        self.assertIn('    print(value)', out)
        self.assertIn('    value = n * 2', out)
        self.assertNotIn('    local value =', out)

    def test_read_after_loop_prevents_localization(self):
        raw = ('local r1\nfor n=1,2 do\n'
               'do local a,b=n,2; r1=a*b end\nend\nreturn r1\n')
        out, _ = self.transform(raw)
        self.assertIn('local value\n', out)
        self.assertIn('    value = n * 2', out)
        self.assertIn('return value', out)
        self.assertNotIn('    local value =', out)

    def test_reassignment_and_reuse_prevent_scope_shrinking(self):
        raw = ('local r1\nfor n=1,2 do\n'
               'do local a,b=n,2; r1=a*b end\n'
               'print(r1)\nr1=n\nend\nreturn r1\n')
        out, _ = self.transform(raw)
        self.assertIn('local temp\n', out)
        self.assertIn('    temp = n * 2', out)
        self.assertIn('    temp = n', out)
        self.assertIn('return temp', out)
        self.assertNotIn('    local temp =', out)

    def test_function_parameters_reserve_names_without_capturing_registers(self):
        source = ('local r0,r1\nlocal f=function(total,value) return total+value end\n'
                  'r0=0\nfor n=1,2 do\n'
                  'do local a,b=n,2; r1=a*b end\n'
                  'do local a,b=r0,r1; r0=a+b end\nend\nreturn r0,f(1,2)\n')
        out, report = self.transform(source)
        self.assertIsNone(report['presentation_fallback'])
        self.assertIn('total2 = total2 + value2', out)
        self.assertIn('local value2 = n * 2', out)
        self.assertIn('function(total, value)', out)

    def test_scope_scan_budget_fails_closed(self):
        from unittest.mock import patch
        source = ('local r1\nfor n=1,2 do\n'
                  'do local a,b=n,2; r1=a*b end\nprint(r1)\nend\n')
        with patch.object(readable_candidate, 'MAX_SCOPE_SCAN_NODES', 2):
            out, _ = self.transform(source)
        self.assertIn('local value\n', out)
        self.assertNotIn('    local value =', out)

    def test_closure_capture_and_register_shadowing_fall_back(self):
        cases = ('local r0\nlocal f=function() return r0 end\n'
                 'for n=1,2 do do local a,b=n,2; r0=a*b end end\nreturn f()\n',
                 'local r0\ndo local r0=1; print(r0) end\nreturn r0\n')
        for raw in cases:
            with self.subTest(raw=raw):
                out, report = self.transform(raw)
                self.assertEqual(report['presentation_fallback'], 'raw: incomplete register flow')
                self.assertEqual(out, raw)

    def test_loop_carried_value_in_nested_loop_stays_outside_inner_loop(self):
        raw = ('local r1\nr1=3\nfor i=1,2 do for j=1,2 do\n'
               'do local a,b=r1,j; r1=a+b end\nprint(r1)\nend end\nreturn r1\n')
        out, _ = self.transform(raw)
        self.assertNotIn('local value =', out)
        self.assertNotIn('local temp =', out.split('for j', 1)[1])

    @unittest.skipUnless(os.environ.get('LUA51'), 'trusted synthetic Lua 5.1 only')
    def test_differential_nested_loops_reassignment_and_effects(self):
        sources = [
            ('local r0,r1\nr0=0\nfor i=1,3 do for j=1,2 do\n'
             'do local a,b=i,j; r1=a*b end\n'
             'do local a,b=r0,r1; r0=a+b end\nprint(r1)\nend end\nprint(r0)\n'),
            ('local r1\nfor i=1,3 do\nprint(r1)\n'
             'do local a,b=i,2; r1=a*b end\nend\nprint(r1)\n'),
            ('local r0,r1\nlocal total=77\nr0=0\nfor n=1,3 do\n'
             'do local a,b=n,2; r1=a*b end\n'
             'do local a,b=r0,r1; r0=a+b end\nend\nprint(total,r0)\n'),
            ('local r0\nlocal log={}\n'
             'local obj=setmetatable({}, {__mul=function(a,b) log[#log+1]=b; return b*3 end})\n'
             'for i=1,3 do\ndo local a,b=obj,i; r0=a*b end\nprint(r0)\nend\n'
             'print(table.concat(log,","))\n')]
        with tempfile.TemporaryDirectory() as tmp:
            for index, raw in enumerate(sources):
                with self.subTest(index=index):
                    out, _ = self.transform(raw)
                    traces = []
                    for suffix, text in (('raw', raw), ('bot', out)):
                        file = Path(tmp) / f'{index}-{suffix}.lua'
                        file.write_text(text)
                        traces.append(subprocess.run([os.environ['LUA51'], str(file)], check=True,
                                                     capture_output=True, timeout=5).stdout)
                    self.assertEqual(traces[0], traces[1])


if __name__ == '__main__':
    unittest.main()
