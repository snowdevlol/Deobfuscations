# SPDX-License-Identifier: AGPL-3.0-only
"""Trusted, synthetic AST and Lua 5.1 differential tests; never run user input."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import candidate_validation
import image
import readable_candidate


class RecoveryOptimizationTests(unittest.TestCase):
    def render(self, text):
        return readable_candidate.render(text, 'optimized')

    def test_literal_table_exact_wrapper_with_holes_and_range(self):
        source = ('local _unpack = function(t, first, last) return t[1], t[2], t[4] end\n'
                  'return _env.print(_unpack({"one", nil, "three"}, 1, 4))\n')
        out, report = self.render(source)
        self.assertEqual(report['optimizations']['proven_unpack_wrappers_inlined'], 1)
        self.assertIn('_env.print("one", nil, nil)', out)
        self.assertEqual(report['semantic_equivalence_status'], 'not verified')
        self.assertEqual(report['structural_validation']['status'], 'partially-verified-structure')

    def test_function_alias_reassignment_or_shadowing_is_not_inlined(self):
        declaration = 'local u = function(t, a, b) return t[1], t[2] end\n'
        for extra in ('u = other\n', 'do local u = other; f(u({1,2}, 1, 2)) end\n',
                      'local g = function(u) return u end\n'):
            with self.subTest(extra=extra):
                out, report = self.render(declaration + extra + 'f(u({1,2}, 1, 2))\n')
                self.assertEqual(report['optimizations']['proven_unpack_wrappers_inlined'], 0)
                self.assertIn('u({', out)

    def test_duplicate_parameters_do_not_authorize_inlining(self):
        source = 'local u = function(t, t, x) return t[1] end\nf(u({1}, 1, 1))\n'
        _, report = self.render(source)
        self.assertEqual(report['optimizations']['proven_unpack_wrappers_inlined'], 0)

    def test_builtin_or_table_unpack_binding_is_not_assumed_standard(self):
        for alias in ('unpack', 'table.unpack', 'custom'):
            with self.subTest(alias=alias):
                out, report = self.render(f'local _unpack = {alias}\n_env.print(_unpack({{1, nil}}, 1, 2))\n')
                self.assertEqual(report['optimizations']['proven_unpack_wrappers_inlined'], 0)
                self.assertIn('_unpack(', out)

    def test_effectful_table_and_dynamic_ranges_are_never_removed(self):
        prefix = 'local u = function(t, a, b) return t[1], t[2] end\n'
        for call in ('f(u({side(), 2}, 1, 2))', 'f(u({1, 2}, first(), 2))',
                     'f(u({[1] = 1, 2}, 1, 2))', 'f(u({1, 2}, 1, 2), 3)'):
            with self.subTest(call=call):
                out, report = self.render(prefix + call + '\n')
                self.assertEqual(report['optimizations']['proven_unpack_wrappers_inlined'], 0)
                self.assertIn('u(', out)

    def test_prior_global_lookup_is_not_rebound_to_later_local(self):
        source = ('f(u({1}, 1, 1))\nlocal u = function(t, a, b) return t[1] end\n'
                  'f(u({2}, 1, 1))\n')
        out, report = self.render(source)
        self.assertEqual(report['optimizations']['proven_unpack_wrappers_inlined'], 1)
        self.assertIn('u({ 1 }, 1, 1)', out)
        self.assertIn('f(2)', out)

    def test_dead_literal_writes_but_not_effectful_values_are_removed(self):
        source = ('local r0, r1\nr0 = 7\nf()\nr0 = 8\nr1 = effect()\n'
                  'r1 = 5\nreturn r0, r1\n')
        out, report = self.render(source)
        self.assertEqual(report['optimizations']['dead_literal_register_writes_removed'], 1)
        self.assertNotIn('ib_slot_0 = 7', out)
        self.assertIn('effect()', out)
        self.assertIn('f()', out)

    def test_loop_backedge_and_break_keep_live_definitions(self):
        source = ('local r0\nr0 = 1\nwhile flag do\nprint(r0)\nr0 = 2\n'
                  'if done then break end\nend\nreturn r0\n')
        out, _ = self.render(source)
        self.assertIn('ib_slot_0 = 1', out)
        self.assertIn('ib_slot_0 = 2', out)

    def test_captured_register_prevents_dead_assignment_elimination(self):
        source = 'local r0\nr0 = 2\nlocal f = function() return r0 end\nreturn f()\n'
        out, report = self.render(source)
        self.assertEqual(out, source)
        self.assertEqual(report['presentation_fallback'], 'raw: incomplete register flow')

    def test_break_validation_resets_depth_in_nested_functions(self):
        for invalid in ('break', 'while true do local f = function() break end end'):
            with self.subTest(source=invalid):
                with self.assertRaisesRegex(image.InvalidImage, 'break outside'):
                    candidate_validation.validate_source_structure(invalid)
        result = candidate_validation.validate_source_structure('while true do for i=1,3 do break end; break end')
        self.assertEqual(result['loops'], 2)
        self.assertEqual(result['breaks'], 2)
        self.assertEqual(result['status'], 'partially-verified-structure')

    def test_break_validation_respects_node_budget(self):
        from unittest.mock import patch
        with patch.object(candidate_validation, 'MAX_NODES', 2):
            with self.assertRaisesRegex(image.InvalidImage, 'node limit'):
                candidate_validation.validate_source_structure('return 1')

    def test_environment_access_is_not_assumed_to_be_global(self):
        for setup in ('local _env = custom', 'local _env = getfenv(0)',
                      'local _env = (getfenv or function() return _ENV end)()'):
            with self.subTest(setup=setup):
                out, _ = self.render(setup + '\n_env.print(_env.flag)\n')
                self.assertIn('_env.print(_env.flag)', out)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic fixtures only')
    def test_wrapper_inlining_preserves_nested_call_order_and_nil_arity(self):
        source = ("local events = {}\n"
                  "local u = function(t, first, last) return t[2], t[1], t[3], t[4] end\n"
                  "local outer = function(...) events[#events+1] = 'outer:' .. select('#', ...) .. ':' .. tostring(select(2, ...)); return 'x', 'y' end\n"
                  "local inner = function(...) events[#events+1] = 'inner:' .. select('#', ...) .. ':' .. tostring(select(2, ...)); end\n"
                  "inner(outer('first', u({'A', nil, 'C'}, 1, 4)))\n"
                  "print(table.concat(events, '|'))\n")
        out, report = self.render(source)
        self.assertEqual(report['optimizations']['proven_unpack_wrappers_inlined'], 1)
        with tempfile.TemporaryDirectory() as tmp:
            traces = []
            for i, text in enumerate((source, out)):
                path = Path(tmp) / f'{i}.lua'
                path.write_text(text)
                traces.append(subprocess.run([os.environ['LUA51'], str(path)], capture_output=True, check=True, timeout=5).stdout)
        self.assertEqual(traces[0], traces[1])
        self.assertIn(b'outer:5:nil|inner:2:y', traces[0])


if __name__ == '__main__':
    unittest.main()
