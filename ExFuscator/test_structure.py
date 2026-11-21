"""Structure regressions: runtime is restricted to the two golden fixtures."""
from pathlib import Path
import re
import resource
import shutil
import subprocess
import sys
import tempfile
import unittest

from cleanup import _checked_parse, cleanup
from structure import (HEADER, SAFETY_BARRIER, fold, fold_final_copies, fold_parameter_copies, fold_adjacent_field_bases,
                       fold_single_call_comparisons, fold_local_field_call_comparisons,
                       fold_adjacent_field_multiply, remove_overwritten_literals, funcs, inline_captured_functions, simplify_goto_relays,
                       unflatten_acyclic_dispatchers, reconstruct_cyclic_dispatchers, loops2, names, simplify_boolean_returns, fold_return_comparison_copies,
                       fold_if_comparison_copies,
                       infer_local_names, remove_unused_register_locals, remove_unused_scaffolding,
                       environment_hints, report_text, structure, structure_cleaned)

ROOT = Path(__file__).resolve().parent
FIXTURES = ROOT / 'tests' / 'fixtures'


def limit_lua():
    for key, value in ((resource.RLIMIT_CPU, 5), (resource.RLIMIT_AS, 512 * 1024 ** 2),
                       (resource.RLIMIT_FSIZE, 1024 ** 2), (resource.RLIMIT_NOFILE, 32)):
        resource.setrlimit(key, (value, value))


def source(body, args='a'):
    return ('local prototype_0\nprototype_0 = function(' + args + ')\n'
            + body + '\nend\nprototype_0(...)\n')


class FoldTests(unittest.TestCase):
    def test_single_use_adjacent_local_field_read(self):
        text = source('  local r12, r13\n  r12 = a.w\n  r13 = r12 * 31\n  do return r13 end')
        output, stats = fold(text, _checked_parse(text))
        self.assertEqual(stats, {'folded': 1, 'fold_skipped': 0, 'fold_skipped_details': []})
        self.assertIn('r13 = a.w * 31', output)
        self.assertNotIn('r12 = a.w', output)
        _checked_parse(output)

    def test_reused_or_captured_local_and_intervening_comment_stay_unchanged(self):
        bodies = [
            '  local r12, r13\n  r12 = a.w\n  r13 = r12 * 31\n  do return r12, r13 end',
            '  local r12, r13\n  local x = function() return r12 end\n  r12 = a.w\n  r13 = r12 * 31\n  do return r13 end',
            '  local r12, r13\n  r12 = a.w\n  -- keep this comment\n  r13 = r12 * 31\n  do return r13 end',
            '  local r12\n  r12 = a.w\n  r13 = r12 * 31\n  do return r13 end',
        ]
        for body in bodies:
            with self.subTest(body=body):
                text = source(body)
                output, stats = fold(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['folded'], 0)
                self.assertEqual(stats['fold_skipped'], 1)

    def test_side_effect_and_second_assignment_are_not_folded(self):
        for body in ('  local r12, r13\n  r12 = a.w\n  print(1)\n  r13 = r12 * 31',
                     '  local r12, r13\n  r12 = a.w\n  r12 = a.w\n  r13 = r12 * 31'):
            text = source(body)
            output, stats = fold(text, _checked_parse(text))
            self.assertEqual(output, text)
            self.assertEqual(stats['folded'], 0)


class CallComparisonTests(unittest.TestCase):
    @staticmethod
    def sample(callee='print', argument='r7', call='r10(r11)', comparator='~=', tail='  print(r7)'):
        return source('  local r7, r10, r11\n  r7 = "hi"\n  r10 = ' + callee +
                      '\n  r11 = ' + argument + '\n  r10 = ' + call +
                      '\n  if r10 ' + comparator + ' "helo" then\n    print("A")\n'
                      '  else\n    print("B")\n  end\n' + tail)

    def test_dynamic_callee_single_result_and_branch_polarity_preserved(self):
        for operator in ('~=', '=='):
            text = self.sample(comparator=operator)
            output, stats = fold_single_call_comparisons(text, _checked_parse(text))
            self.assertEqual(stats['call_conditions_reconstructed'], 1)
            self.assertFalse(stats['call_condition_skipped_details'])
            self.assertIn('if print(r7) ' + operator + ' "helo" then', output)
            self.assertLess(output.index('print("A")'), output.index('print("B")'))
            self.assertIn('print(r7)', output)
            self.assertNotIn('r10 = print', output)
            self.assertNotIn('r11 = r7', output)
            _checked_parse(output)

    def test_shadowed_global_name_remains_a_lookup_not_assumed_standard(self):
        text = self.sample(callee='a')
        output, stats = fold_single_call_comparisons(text, _checked_parse(text))
        self.assertEqual(stats['call_conditions_reconstructed'], 1)
        self.assertIn('if a(r7) ~= "helo" then', output)
        _checked_parse(output)

    def test_liveness_capture_arity_and_layout_ambiguities_remain(self):
        cases = [self.sample(tail='  print(r10)'), self.sample(tail='  print(r11)'),
                 self.sample(argument='global_value'), self.sample(call='r10(r11, r7)'),
                 self.sample(call='r10(table.unpack(r11))'),
                 self.sample().replace('  r11 = r7', '  -- keep\n  r11 = r7'),
                 self.sample().replace('  r7 = "hi"',
                     '  local observer = function() return r10 end\n  r7 = "hi"'),
                 self.sample().replace('  r10 = r10(r11)', '  r10, r7 = r10(r11)'),
                 self.sample().replace('    print("A")', '    print(r10)')]
        for text in cases:
            with self.subTest(text=text):
                output, stats = fold_single_call_comparisons(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['call_conditions_reconstructed'], 0)


class FieldCallComparisonTests(unittest.TestCase):
    @staticmethod
    def sample(yes='    r10 = 4\n    r11 = 5', no='    r10 = 6\n    r11 = 7',
               first='  r10 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup', tail='  return r10, r11'):
        return source('  local r7, r10, r11\n  r7 = "hi"\n' + first +
                      '\n  r11 = r7\n  r10 = r10(r11)\n  if r10 ~= "helo" then\n' + yes +
                      '\n  else\n' + no + '\n  end\n' + tail)

    def test_field_lookup_is_not_assumed_global_and_comment_is_kept(self):
        text = self.sample().replace('  return r10, r11', '  ::unused::\n  return r10, r11')
        output, stats = fold_local_field_call_comparisons(text, _checked_parse(text))
        self.assertEqual(stats['field_call_conditions_reconstructed'], 1)
        self.assertIn('-- UNRESOLVED environment lookup\n  if UNRESOLVED_ENV.print(r7) ~= "helo" then', output)
        self.assertEqual(output.count('-- UNRESOLVED environment lookup'), 1)
        self.assertNotIn('r10 = r10(r11)', output)
        self.assertIn('r10 = 4', output)
        self.assertIn('r11 = 7', output)
        _checked_parse(output)

    def test_live_values_captures_jumps_and_ambiguous_layout_are_refused(self):
        cases = [self.sample(yes='    print(r10)\n    r10 = 4\n    r11 = 5'),
                 self.sample(no='    r10 = 6\n    print(r11)\n    r11 = 7'),
                 self.sample(no='    r10 = 6'),
                 self.sample(first='  r10 = a.print -- keep\n  -- between'),
                 self.sample(first='  r10 = a.print --[[ note ]]; side_effect()'),
                 self.sample().replace('  r7 = "hi"', '  local f = function() return r10 end\n  r7 = "hi"'),
                 self.sample().replace('  return r10, r11', '  goto done\n  ::done::\n  return r10, r11'),
                 self.sample().replace('  local r7, r10, r11', '  local r7, r11'),
                 self.sample().replace('  r11 = r7', '  r11 = r10')]
        for text in cases:
            with self.subTest(text=text):
                output, stats = fold_local_field_call_comparisons(text, _checked_parse(text))
                self.assertEqual(stats['field_call_conditions_reconstructed'], 0)
                self.assertEqual(output, text)


class ParameterCopyFoldTests(unittest.TestCase):
    def test_parameter_copies_replaced_through_branches(self):
        text = source('  local r1, r2, r3\n  r1 = a\n  r2 = b\n'
                      '  if r1 then r3 = r2 end\n  return r1, r3', args='a, b')
        output, stats = fold_parameter_copies(text, _checked_parse(text))
        self.assertEqual(stats['parameter_copies_folded'], 2)
        self.assertIn('local r3', output)
        self.assertIn('if a then r3 = b end', output)
        self.assertIn('return a, r3', output)
        _checked_parse(output)

    def test_refuses_mutation_prior_reads_capture_shadow_and_field_keys(self):
        cases = [
            '  local r1\n  r1 = a\n  a = 5\n  return r1',
            '  local r1, r2\n  r2 = r1\n  r1 = a\n  return r1',
            '  local r1\n  r1 = a\n  r1 = 5\n  return r1',
            '  local r1\n  r1 = a\n  local f = function() return r1 end\n  return f',
            '  local r1\n  r1 = a\n  do local a = 4; print(r1) end\n  return r1',
            '  local r1\n  r1 = a\n  return a.r1',
            '  local r1\n  r1 = a\n  return {r1 = r1}',
            '  local r1\n  r1 = a -- keep comment\n  return r1',
            '  local r1\n  r1 = a\n  ::pc_1::\n  return r1',
        ]
        for body in cases:
            with self.subTest(body=body):
                text = source(body)
                output, stats = fold_parameter_copies(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['parameter_copies_folded'], 0)

    def test_nested_functions_are_independent(self):
        text = source('  local r1\n  r1 = a\n  local f = function(b)\n'
                      '    local r2\n    r2 = b\n    return r2\n  end\n  return r1, f')
        output, stats = fold_parameter_copies(text, _checked_parse(text))
        self.assertEqual(stats['parameter_copies_folded'], 1)
        self.assertIn('r1 = a', output)
        self.assertIn('return b', output)
        _checked_parse(output)


class AdjacentFieldBaseTests(unittest.TestCase):
    def test_copy_can_be_folded_before_later_overwrite(self):
        text = source('  local r1, r2\n  r1 = a\n  r2 = r1.id\n  r1 = a\n  return r2')
        output, stats = fold_adjacent_field_bases(text, _checked_parse(text))
        self.assertEqual(stats['field_bases_folded'], 1)
        self.assertIn('r2 = a.id', output)
        _checked_parse(output)

    def test_live_read_comments_shadow_or_side_effectful_base_are_preserved(self):
        cases = [
            '  local r1, r2\n  r1 = a\n  r2 = r1.id\n  return r1',
            '  local r1, r2\n  r1 = a\n  r2 = r1.id\n  r1 = r1 + 1\n  return r2',
            '  local r1, r2\n  r1 = a\n  -- keep\n  r2 = r1.id\n  return r2',
            '  local r1, r2\n  r1 = global\n  r2 = r1.id\n  return r2',
            '  local r1, r2\n  r1 = a\n  r2 = r1.id\n  local f = function() return r1 end\n  return f',
            '  local r1, r2\n  r1 = a\n  r2 = r1.id\n  if a then r1 = 5 end\n  return r2',
        ]
        for body in cases:
            with self.subTest(body=body):
                text = source(body)
                output, stats = fold_adjacent_field_bases(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['field_bases_folded'], 0)


class AdjacentFieldMultiplyTests(unittest.TestCase):
    def test_single_use_field_into_multiply_with_later_overwrite(self):
        text = source('  local r1, r2\n  r1 = a.w\n  r2 = r1 * 31\n  r1 = a.id\n  return r2, r1')
        output, stats = fold_adjacent_field_multiply(text, _checked_parse(text))
        self.assertEqual(stats['field_multiplies_folded'], 1)
        self.assertIn('r2 = a.w * 31', output)
        self.assertIn('r1 = a.id', output)
        _checked_parse(output)

    def test_live_values_and_evaluation_order_are_preserved(self):
        cases = [
            '  local r1, r2\n  r1 = a.w\n  r2 = r1 * 31\n  return r1',
            '  local r1, r2\n  r1 = a.w\n  print(a)\n  r2 = r1 * 31\n  return r2',
            '  local r1, r2\n  r1 = a.w\n  -- keep\n  r2 = r1 * 31\n  return r2',
            '  local r1, r2\n  r1 = global.w\n  r2 = r1 * 31\n  return r2',
            '  local r1, r2\n  r1 = a.w\n  r2 = r1 * 31\n  local f = function() return r1 end\n  return f',
            '  local r1, r2\n  r1 = a.w\n  r2 = r1 * 31\n  r1 = r1 + 1\n  return r2',
            '  local r1, r2\n  r1 = a.w\n  r2 = r1 * call()\n  return r2',
        ]
        for body in cases:
            with self.subTest(body=body):
                text = source(body)
                output, stats = fold_adjacent_field_multiply(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['field_multiplies_folded'], 0)


class OverwrittenLiteralTests(unittest.TestCase):
    def test_overwritten_literals_removed_in_top_and_nested_blocks(self):
        text = source('  local r1, r2\n  r1 = 123\n  r2 = a\n  r1 = r2\n'
                      '  if a then\n    r2 = 999\n    r2 = a\n  end\n  return r1')
        output, stats = remove_overwritten_literals(text, _checked_parse(text))
        self.assertEqual(stats['overwritten_literals_removed'], 2)
        self.assertNotIn('r1 = 123', output)
        self.assertNotIn('r2 = 999', output)
        self.assertIn('r1 = r2', output)
        _checked_parse(output)

    def test_literal_dead_before_return_only_when_not_observed(self):
        text = source('  local r1, r2\n  r1 = 123\n  r2 = a\n  do return r2 < 4 end')
        kept, first = remove_overwritten_literals(text, _checked_parse(text))
        self.assertEqual(kept, text)
        self.assertEqual(first['overwritten_literals_removed'], 0)
        output, stats = remove_overwritten_literals(text, _checked_parse(text), allow_terminal=True)
        self.assertEqual(stats['overwritten_literals_removed'], 1)
        self.assertNotIn('r1 = 123', output)
        _checked_parse(output)
        for ending in ('  do return r1 end', '  print(r1)\n  return a',
                       '  if a then return r1 end\n  return a'):
            candidate = source('  local r1\n  r1 = 123\n' + ending)
            result, details = remove_overwritten_literals(candidate, _checked_parse(candidate), allow_terminal=True)
            self.assertEqual(result, candidate)
            self.assertEqual(details['overwritten_literals_removed'], 0)

    def test_observable_or_conditional_stores_not_removed(self):
        cases = [
            '  local r1\n  r1 = 3\n  r1 = r1 + 1\n  return r1',
            '  local r1\n  r1 = 3\n  if a then r1 = 5 end\n  return r1',
            '  local r1\n  r1 = 3\n  print(a)\n  r1 = a\n  return r1',
            '  local r1\n  r1 = 3 -- keep\n  r1 = a\n  return r1',
            '  local r1\n  r1 = call()\n  r1 = a\n  return r1',
            '  local r1\n  r1 = 3\n  r1 = a\n  local f = function() return r1 end\n  return f',
        ]
        for body in cases:
            with self.subTest(body=body):
                text = source(body)
                output, stats = remove_overwritten_literals(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['overwritten_literals_removed'], 0)


class FinalCopyFoldTests(unittest.TestCase):
    def test_final_copy_to_length_and_return(self):
        text = source('  local r1, r2, r3, r4\n  r1 = r2\n  r3 = #r1\n  r4 = r3\n  do return r4 end')
        output, stats = fold_final_copies(text, _checked_parse(text))
        self.assertEqual(stats['copies_folded'], 2)
        self.assertIn('r3 = #r2', output)
        self.assertIn('do return r3 end', output)
        self.assertNotIn('r1 = r2', output)
        self.assertNotIn('r4 = r3', output)
        _checked_parse(output)

    def test_live_target_and_ambiguous_scope_are_not_folded(self):
        cases = [
            '  local r1, r2, r3\n  r1 = r2\n  r3 = #r1\n  do return r1 end',
            '  local r1, r2, r3\n  r1 = r2\n  -- preserve\n  r3 = #r1\n  do return r3 end',
            '  local r1, r2, r3\n  r1 = r2\n  r3 = #r1\n  if r3 then do return r3 end end',
            '  local r1, r2, r3\n  local f = function() return r1 end\n  r1 = r2\n  r3 = #r1\n  do return r3 end',
            '  local r1, r3\n  r1 = global_value\n  r3 = #r1\n  do return r3 end',
        ]
        for body in cases:
            with self.subTest(body=body):
                text = source(body)
                output, stats = fold_final_copies(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['copies_folded'], 0)


class FunctionTests(unittest.TestCase):
    def test_unescaped_entry_is_renamed_as_a_local_function(self):
        text = source('  do return a end')
        output, stats = funcs(text, _checked_parse(text))
        self.assertEqual(stats['functions_named'], 1)
        self.assertEqual(stats['functions_skipped'], 0)
        self.assertEqual(stats['functions_skipped_details'], [])
        self.assertEqual(stats['functions_named_details'][0]['original'], 'prototype_0')
        self.assertEqual(stats['functions_named_details'][0]['proposed'], 'f1')
        self.assertIn('local function f1(a)', output)
        self.assertIn('f1(...)', output)
        self.assertNotIn('prototype_0', output)
        _checked_parse(output)

    def test_escaping_or_referenced_entry_stays_unchanged(self):
        for text in (source('  do return a end') + 'local escaped = prototype_0\n',
                     'local prototype_0\nprototype_0 = function() return prototype_0 end\nprototype_0(...)\n',
                     'local prototype_0\ngoto done\nprototype_0 = function() end\n::done::\nprototype_0(...)\n'):
            with self.subTest(text=text):
                output, stats = funcs(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['functions_named'], 0)
                self.assertGreaterEqual(stats['functions_skipped'], 1)

    def test_function_name_collision_is_rejected(self):
        text = 'local f1 = 1\n' + source('  do return a end')
        output, stats = funcs(text, _checked_parse(text))
        self.assertEqual(output, text)
        self.assertEqual(stats['functions_named'], 0)


class CaptureInliningTests(unittest.TestCase):
    @staticmethod
    def sample(parent_extra='', child_extra='', top_extra=''):
        return ('local prototype_2\nlocal function f1()\n'
                '  local __capture_cell_r8 = {7}\n'
                '  local r11\n'
                '  r11 = function(...) return prototype_2({__capture_cell_r8}, ...) end\n'
                + parent_extra + '\n  return r11\nend\n' + top_extra +
                'prototype_2 = function(__captures, arg1)\n'
                + child_extra + '  __captures[1][1] = arg1\n  return __captures[1][1]\nend\nf1(...)\n')

    def test_single_cell_is_lexically_captured_without_copying_cell(self):
        text = self.sample()
        output, stats = inline_captured_functions(text, _checked_parse(text))
        self.assertEqual(stats['closures_inlined'], 1)
        self.assertIn('r11 = function(arg1)', output)
        self.assertIn('__capture_cell_r8[1] = arg1', output)
        self.assertIn('return __capture_cell_r8[1]', output)
        self.assertNotIn('prototype_2', output)
        _checked_parse(output)

    def test_moved_child_is_indented_without_changing_multiline_literals(self):
        text = self.sample(child_extra='  local s = [=[one\n  two \n]=]\n  --[=[first\n second]=]\n')
        output, stats = inline_captured_functions(text, _checked_parse(text))
        self.assertEqual(stats['closures_inlined'], 1)
        self.assertIn('  r11 = function(arg1)\n    local s = [=[one\n  two \n]=]', output)
        self.assertIn('--[=[first\n second]=]', output)
        self.assertIn('\n    __capture_cell_r8[1] = arg1', output)
        self.assertIn('\n  end', output)
        _checked_parse(output)

    def test_unproven_capture_or_function_identity_is_not_rewritten(self):
        cases = [self.sample(parent_extra='  __capture_cell_r8 = {}'),
                 self.sample(child_extra='  __captures[1] = {}\n'),
                 self.sample(top_extra='local shadow = 1\n'),
                 self.sample(parent_extra='  r12 = prototype_2')]
        for text in cases:
            with self.subTest(text=text):
                output, stats = inline_captured_functions(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['closures_inlined'], 0)


class RelayTests(unittest.TestCase):
    def test_dead_goto_only_relays_are_threaded(self):
        text = source('  goto pc_1\n  ::pc_2::\n  goto pc_3\n  ::pc_1::\n  goto pc_2\n  ::pc_3::\n  do return a end')
        output, stats = simplify_goto_relays(text, _checked_parse(text))
        self.assertEqual(stats, {'goto_relays_removed': 2, 'goto_edges_redirected': 1})
        self.assertIn('goto pc_3', output)
        self.assertNotIn('pc_1', output)
        self.assertNotIn('pc_2', output)
        _checked_parse(output)

    def test_nested_function_has_independent_labels(self):
        text = source('  local r1\n  r1 = function() goto pc_1; ::pc_1:: do return end end\n'
                      '  goto pc_1\n  ::pc_2::\n  goto pc_3\n  ::pc_1::\n  goto pc_2\n'
                      '  ::pc_3::\n  do return a end')
        output, stats = simplify_goto_relays(text, _checked_parse(text))
        self.assertEqual(stats['goto_relays_removed'], 2)
        self.assertIn('r1 = function() goto pc_1; ::pc_1:: do return end end', output)
        self.assertIn('goto pc_3', output)
        _checked_parse(output)

    def test_local_function_declaration_in_a_nested_scope_is_blocked(self):
        text = source('  goto pc_1\n  ::pc_2::\n  goto pc_3\n  ::pc_1::\n  goto pc_2\n'
                      '  ::pc_3::\n  do local function f() return 1 end end\n  do return a end')
        output, stats = simplify_goto_relays(text, _checked_parse(text))
        self.assertEqual(output, text)
        self.assertEqual(stats['goto_relays_removed'], 0)

    def test_fallthrough_local_scopes_and_cycles_remain(self):
        bodies = ['  a = 1\n  ::pc_1::\n  goto pc_2\n  ::pc_2::\n  do return a end',
                  '  goto pc_1\n  ::pc_1::\n  goto pc_2\n  ::pc_2::\n  goto pc_1',
                  '  goto pc_1\n  ::pc_1::\n  goto pc_2\n  ::pc_2::\n  local x = 1\n  do return x end']
        for body in bodies:
            text = source(body)
            output, stats = simplify_goto_relays(text, _checked_parse(text))
            self.assertEqual(output, text)
            self.assertEqual(stats['goto_relays_removed'], 0)


class DispatcherTests(unittest.TestCase):
    @staticmethod
    def sample(first_target='200', second_target='300', branch_prefix='', suffix='  return'):
        return source('  local r1, r2, r3\n'
                      '  r1 = 100\n'
                      '  while true do\n'
                      '    if r1 == 100 then\n'
                      '      r2 = ' + first_target + '\n      r1 = r2\n'
                      '    elseif r1 == 200 then\n'
                      '      if a then\n' + branch_prefix +
                      '        r3 = ' + second_target + '\n        r1 = r3\n'
                      '      else\n        r3 = 400\n        r1 = r3\n      end\n'
                      '    elseif r1 == 300 then\n      do return r2 end\n'
                      '    elseif r1 == 400 then\n      do return r3 end\n'
                      '    else\n      do return end\n    end\n  end\n' + suffix)

    def test_acyclic_dispatcher_removes_only_unused_state_writes(self):
        text = self.sample()
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['dispatchers_unflattened'], 1)
        self.assertEqual(stats['dispatcher_skipped_details'], [])
        self.assertEqual(stats['dispatcher_cfg_details'][0]['entry'], 100)
        self.assertEqual(stats['dispatcher_cfg_details'][0]['reachable_overapprox'], [100, 200, 300, 400])
        self.assertEqual(stats['dispatcher_cfg_details'][0]['unreachable_proven'], [])
        self.assertNotIn('while true do', output)
        self.assertIn('if a then', output)
        self.assertIn('r2 = 200', output)
        self.assertNotIn('r1 = r2', output)
        self.assertGreater(stats['dispatcher_state_writes_removed'], 0)
        self.assertIn('do return r2 end', output)
        self.assertIn('do return r3 end', output)
        _checked_parse(output)

    def test_diamond_shared_successor_is_emitted_once(self):
        text = source('  local r1\n  r1 = 100\n  while true do\n'
                      '    if r1 == 100 then\n      if a then\n        r1 = 200\n'
                      '      else\n        r1 = 300\n      end\n'
                      '    elseif r1 == 200 then\n      print("A")\n      r1 = 400\n'
                      '    elseif r1 == 300 then\n      print("B")\n      r1 = 400\n'
                      '    elseif r1 == 400 then\n      print("shared")\n      do return end\n'
                      '    else\n      do return end\n    end\n  end')
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['dispatchers_unflattened'], 1)
        self.assertEqual(stats['dispatcher_diamond_joins_recovered'], 1)
        self.assertEqual(output.count('print("shared")'), 1)
        self.assertLess(output.index('print("A")'), output.index('print("shared")'))
        self.assertLess(output.index('print("B")'), output.index('print("shared")'))
        _checked_parse(output)
        immediate = source('  local r1\n  r1 = 100\n  while true do\n'
                           '    if r1 == 100 then\n      if a then\n        print("A")\n        r1 = 400\n'
                           '      else\n        print("B")\n        r1 = 400\n      end\n'
                           '    elseif r1 == 400 then\n      print("shared")\n      do return end\n'
                           '    else\n      do return end\n    end\n  end')
        output, stats = unflatten_acyclic_dispatchers(immediate, _checked_parse(immediate))
        self.assertEqual(stats['dispatcher_diamond_joins_recovered'], 1)
        self.assertEqual(output.count('print("shared")'), 1)
        self.assertIn('if a then', output)
        self.assertLess(output.index('print("A")'), output.index('print("shared")'))
        self.assertLess(output.index('print("B")'), output.index('print("shared")'))
        _checked_parse(output)

    def test_standalone_calls_preserve_order_and_dynamic_binding(self):
        text = self.sample(branch_prefix='        print(a)\n        a:notify("hit")\n')
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['dispatchers_unflattened'], 1)
        self.assertLess(output.index('print(a)'), output.index('a:notify("hit")'))
        self.assertLess(output.index('a:notify("hit")'), output.index('r3 = 300'))
        _checked_parse(output)

    def test_trailing_assignment_comments_preserved_when_states_are_moved(self):
        text = self.sample(branch_prefix='        r3 = a -- UNRESOLVED environment lookup\n')
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['dispatchers_unflattened'], 1)
        self.assertEqual(output.count('-- UNRESOLVED environment lookup'), 1)
        self.assertIn('r3 = a -- UNRESOLVED environment lookup', output)
        self.assertLess(output.index('if a then'), output.index('-- UNRESOLVED environment lookup'))
        _checked_parse(output)

    def test_comment_layout_and_unreachable_or_duplicated_comments_are_refused(self):
        standalone = self.sample(branch_prefix='        -- important metadata\n')
        block_comment = self.sample(branch_prefix='        r3 = a --[[ metadata ]]\n')
        unvisited = self.sample().replace('    else\n      do return end',
            '    elseif r1 == 500 then\n      r3 = 3 -- keep unreachable\n      do return end\n'
            '    else\n      do return end', 1)
        # A shared state reached through non-diamond arms would duplicate its
        # comment if the existing expansion tried to inline it twice.
        duplicated = source('  local r1\n  r1 = 1\n  while true do\n'
            '    if r1 == 1 then\n      if a then\n        r1 = 2\n      else\n        r1 = 3\n      end\n'
            '    elseif r1 == 2 then\n      if a then\n        r1 = 4\n      else\n        r1 = 5\n      end\n'
            '    elseif r1 == 3 then\n      r1 = 4\n'
            '    elseif r1 == 4 then\n      r1 = 0 -- keep exactly once\n      do return end\n'
            '    elseif r1 == 5 then\n      do return end\n'
            '    else\n      do return end\n    end\n  end')
        for text in (standalone, block_comment, unvisited, duplicated):
            with self.subTest(text=text):
                output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['dispatchers_unflattened'], 0)
                self.assertTrue(stats['dispatcher_skipped_details'])

    def test_unindented_lifter_while_uses_initial_assignment_indent(self):
        text = self.sample().replace('  while true do', 'while true do', 1)
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['dispatchers_unflattened'], 1)
        self.assertIn('\n  if a then\n', output)
        self.assertIn('\n    r3 = 300\n', output)
        _checked_parse(output)

    def test_string_with_dashes_is_not_a_comment(self):
        text = self.sample(branch_prefix='        r3 = "-- not a comment"\n')
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['dispatchers_unflattened'], 1)
        self.assertIn('r3 = "-- not a comment"', output)
        _checked_parse(output)

    def test_ambiguous_call_layout_is_not_reconstructed(self):
        for statement in ('        a.print(a)\n', '        print(a); print(a)\n', '        (print)(a)\n'):
            text = self.sample(branch_prefix=statement)
            output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
            self.assertEqual(output, text)
            self.assertEqual(stats['dispatchers_unflattened'], 0)
            self.assertTrue(stats['dispatcher_skipped_details'])

    def test_state_writes_remain_when_state_is_observed(self):
        text = self.sample(suffix='  return r1')
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['dispatchers_unflattened'], 1)
        self.assertEqual(stats['dispatcher_state_writes_removed'], 0)
        self.assertIn('r1 = 100', output)
        self.assertIn('r1 = r2', output)
        _checked_parse(output)

    def test_state_reads_in_branch_or_prefix_closure_preserve_writes(self):
        branch_read = self.sample().replace('if a then', 'if r1 == 200 then')
        prefix_closure = self.sample().replace('  r1 = 100',
            '  local observer = function() return r1 end\n  r1 = 100', 1)
        for text in (branch_read, prefix_closure):
            with self.subTest(text=text):
                output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
                self.assertEqual(stats['dispatchers_unflattened'], 1)
                self.assertEqual(stats['dispatcher_state_writes_removed'], 0)
                self.assertIn('r1 = r2', output)
                _checked_parse(output)

    def test_shadowed_local_and_nested_functions_are_conservative(self):
        text = self.sample().replace('  r1 = 100', '  local r1 = 3\n  r1 = 100', 1)
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['dispatcher_state_writes_removed'], 0)
        self.assertIn('r1 = r2', output)
        _checked_parse(output)
        text = self.sample().replace('  r1 = 100',
            '  local nested = function() local r1 = 3; return r1 end\n  r1 = 100', 1)
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['dispatcher_state_writes_removed'], 0)
        _checked_parse(output)

    def test_state_write_with_side_effectful_value_is_preserved(self):
        text = self.sample(branch_prefix='        r1 = f()\n')
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['dispatchers_unflattened'], 1)
        self.assertEqual(stats['dispatcher_state_writes_removed'], 0)
        self.assertIn('r1 = f()', output)
        self.assertIn('r1 = r3', output)
        _checked_parse(output)

    def test_nested_and_outer_dispatcher_edits_do_not_overlap(self):
        inner = self.sample().split('prototype_0 = function(a)\n', 1)[1].rsplit('\nend\n', 1)[0]
        text = self.sample().replace('  r1 = 100',
            '  local child = function(a)\n' + inner + '\n  end\n  r1 = 100', 1)
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['dispatchers_unflattened'], 2)
        self.assertNotIn('while true do', output)
        _checked_parse(output)

    def test_later_local_function_shadow_blocks_reconstruction(self):
        text = self.sample().replace('  r1 = 100',
            '  local function r1() end\n  r1 = 100', 1)
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(output, text)
        self.assertEqual(stats['dispatchers_unflattened'], 0)
        self.assertIn('additional local bindings', stats['dispatcher_skipped_details'][0]['reason'])

    def test_cfg_reports_unreachable_only_after_closed_graph_is_accepted(self):
        text = self.sample().replace('    else\n      do return end',
            '    elseif r1 == 500 then\n      do return 500 end\n    else\n      do return end', 1)
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['dispatcher_cfg_details'][0]['unreachable_proven'], [500])
        self.assertNotIn('return 500', output)
        _checked_parse(output)
        text = self.sample(second_target='999')
        output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(output, text)
        self.assertEqual(stats['dispatcher_cfg_details'], [])

    def test_cycle_unknown_state_and_comments_are_refused(self):
        for text in (self.sample(second_target='100'), self.sample(second_target='999'),
                     self.sample(branch_prefix='        -- retain metadata\n')):
            with self.subTest(text=text):
                output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['dispatchers_unflattened'], 0)
                self.assertTrue(stats['dispatcher_skipped_details'])

    def test_nested_local_and_dynamic_transition_are_refused(self):
        for text in (self.sample(branch_prefix='        local inside = 1\n'),
                     self.sample(first_target='a')):
            output, stats = unflatten_acyclic_dispatchers(text, _checked_parse(text))
            self.assertEqual(output, text)
            self.assertEqual(stats['dispatchers_unflattened'], 0)


class CyclicDispatcherTests(unittest.TestCase):
    @staticmethod
    def sample(condition='a(r1)', on_true='200', on_false='300', back='100',
               body='      print(r1)\n      r2 = r2 + 1\n', exit_body='      do return r1, r2 end\n', prefix=''):
        return source('  local r1, r2\n' + prefix + '  r1 = 100\n'
                      '  while true do\n    if r1 == 100 then\n'
                      '      if ' + condition + ' then\n        r1 = ' + on_true +
                      '\n      else\n        r1 = ' + on_false + '\n      end\n'
                      '    elseif r1 == 200 then\n' + body + '      r1 = ' + back + '\n'
                      '    elseif r1 == 300 then\n' + exit_body +
                      '    else\n      do return end\n    end\n  end\n  return')

    def test_closed_cycle_preserves_state_and_effect_order(self):
        text = self.sample()
        output, stats = reconstruct_cyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['cyclic_dispatchers_rebuilt'], 1)
        self.assertFalse(stats['cyclic_dispatcher_skipped_details'])
        self.assertNotIn('if r1 == 100', output)
        self.assertNotIn('elseif r1 == 200', output)
        self.assertIn('while true do\n    if a(r1) then', output)
        self.assertLess(output.index('r1 = 200'), output.index('print(r1)'))
        self.assertLess(output.index('print(r1)'), output.index('r2 = r2 + 1'))
        self.assertLess(output.index('r2 = r2 + 1'), output.rindex('r1 = 100'))
        self.assertLess(output.index('r1 = 300'), output.index('do return r1, r2 end'))
        _checked_parse(output)

    def test_unobserved_state_recovers_while_condition(self):
        text = self.sample(condition='a(r2)', body='      print(r2)\n      r2 = r2 + 1\n',
                           exit_body='      do return r2 end\n')
        output, stats = reconstruct_cyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['cyclic_dispatchers_rebuilt'], 1)
        self.assertEqual(stats['cyclic_while_conditions_recovered'], 1)
        self.assertEqual(stats['cyclic_state_writes_removed'], 4)
        self.assertIn('while a(r2) do', output)
        self.assertIn('print(r2)', output)
        self.assertIn('do return r2 end', output)
        self.assertNotIn('r1 = 100', output)
        self.assertNotIn('r1 = 200', output)
        self.assertNotIn('r1 = 300', output)
        _checked_parse(output)

    def test_read_before_loop_or_closure_prevents_state_write_removal(self):
        for prefix in ('  local observe = function() return r1 end\n', ''):
            text = self.sample(condition='a(r2)', body='      print(r2)\n',
                               exit_body='      do return r2 end\n', prefix=prefix)
            if not prefix:
                text = text.replace('  return\nend', '  return r1\nend')
            output, stats = reconstruct_cyclic_dispatchers(text, _checked_parse(text))
            self.assertEqual(stats['cyclic_dispatchers_rebuilt'], 1)
            self.assertEqual(stats['cyclic_while_conditions_recovered'], 0)
            self.assertEqual(stats['cyclic_state_writes_removed'], 0)
            self.assertIn('r1 = 200', output)
            self.assertIn('r1 = 300', output)
            _checked_parse(output)

    def test_state_captured_outside_loop_keeps_all_writes(self):
        text = self.sample(prefix='  local observe = function() return r1 end\n',
                           body='      observe()\n', exit_body='      do return observe(), r1 end\n')
        output, stats = reconstruct_cyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['cyclic_dispatchers_rebuilt'], 1)
        self.assertEqual(output.count('r1 = 100'), 2)
        self.assertIn('r1 = 200', output)
        self.assertIn('r1 = 300', output)
        self.assertIn('observe()', output)
        self.assertIn('do return observe(), r1 end', output)
        _checked_parse(output)

    def test_unproven_graphs_and_scope_are_left_unchanged(self):
        cases = [self.sample(on_true='999'), self.sample(on_false='200'),
                 self.sample(back='200'), self.sample(back='a'),
                 self.sample(body='      local inside = 1\n'),
                 self.sample(body='      print(r1); print(r2)\n'),
                 self.sample(body='      -- keep metadata\n'),
                 self.sample(exit_body='      r2 = 3\n'),
                 self.sample().replace('else\n      do return end', 'else\n      do return r1 end', 1),
                 self.sample().replace('r1 = 100\n  while', 'r1 = a\n  while', 1)]
        for text in cases:
            with self.subTest(text=text):
                output, stats = reconstruct_cyclic_dispatchers(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['cyclic_dispatchers_rebuilt'], 0)

    def test_nested_functions_do_not_cause_overlapping_edits(self):
        inner = self.sample().split('prototype_0 = function(a)\n', 1)[1].rsplit('\nend\n', 1)[0]
        text = self.sample(prefix='  local child = function(a)\n' + inner + '\n  end\n')
        output, stats = reconstruct_cyclic_dispatchers(text, _checked_parse(text))
        self.assertEqual(stats['cyclic_dispatchers_rebuilt'], 2)
        self.assertNotIn('if r1 == 100', output)
        _checked_parse(output)


class LoopTests(unittest.TestCase):
    def test_closed_conditional_backedge_becomes_while(self):
        text = source('  ::pc_1::\n  if not a then goto pc_2 end\n  a = false\n  goto pc_1\n  ::pc_2::\n  do return a end')
        output, stats = loops2(text, _checked_parse(text))
        self.assertEqual(stats['loops2_rebuilt'], 1)
        self.assertEqual(stats['loops2_skipped_details'], [])
        self.assertIn('while a do', output)
        self.assertNotIn('goto', output)
        self.assertNotIn('pc_', output)
        _checked_parse(output)

    def test_unproven_edges_and_locals_stay_unchanged(self):
        bodies = [
            '  if a then goto pc_1 end\n  ::pc_1::\n  if not a then goto pc_2 end\n  a = false\n  goto pc_1\n  ::pc_2::',
            '  ::pc_1::\n  if not a then goto pc_2 end\n  local b = a\n  a = false\n  goto pc_1\n  ::pc_2::',
            '  ::pc_1::\n  if not a then goto pc_2 end\n  -- preserve\n  a = false\n  goto pc_1\n  ::pc_2::',
        ]
        for body in bodies:
            text = source(body)
            output, stats = loops2(text, _checked_parse(text))
            self.assertEqual(output, text)
            self.assertEqual(stats['loops2_rebuilt'], 0)
            self.assertTrue(stats['loops2_skipped_details'])


class EnvironmentHintsTests(unittest.TestCase):
    def test_static_candidates_do_not_interpret_strings_comments_or_values(self):
        text = source('  local r1\n  r1 = string.format\n  print("os.execute")\n'
                      '  -- io.open\n  return r1')
        report = environment_hints(text, _checked_parse(text))
        self.assertIn('static syntax only', report)
        self.assertIn('string.format: lines=', report)
        self.assertIn('print: lines=', report)
        self.assertNotIn('os.execute', report)
        self.assertNotIn('io.open', report)

    def test_shadowed_names_and_loop_bindings_are_not_reported(self):
        text = source('  local print, string, r1\n  r1 = string.format\n'
                      '  print(a)\n  for pairs = 1, 3 do pairs() end\n  return r1')
        report = environment_hints(text, _checked_parse(text))
        self.assertNotIn('string.format:', report)
        self.assertNotIn('print:', report)
        self.assertNotIn('pairs:', report)
        self.assertIn('  none', report)


    def test_cli_env_report_does_not_change_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            input_path = directory / 'input.lua'
            input_path.write_text(source('  local r1\n  r1 = a\n  print(r1)'), encoding='utf8')
            plain, reported = directory / 'plain.readable.lua', directory / 'reported.readable.lua'
            for output, flags in ((plain, []), (reported, ['--env-report'])):
                command = [sys.executable, str(ROOT / 'structure.py'), str(input_path), '-o', str(output), *flags]
                result = subprocess.run(command, capture_output=True, timeout=30)
                self.assertEqual(result.returncode, 0, result.stderr.decode(errors='replace'))
                if flags:
                    self.assertIn(b'Environment hints (static syntax only', result.stderr)
            self.assertEqual(plain.read_bytes(), reported.read_bytes())


class InferredLocalNameTests(unittest.TestCase):
    def test_single_write_parameter_and_field_are_named_without_touching_strings(self):
        text = source('  local r1, r2\n  r1 = a\n  r2 = r1.id\n  -- r1 stays in comments\n  return r2, "r1"')
        output, stats = infer_local_names(text, _checked_parse(text))
        self.assertEqual(stats['inferred_locals'], 2)
        self.assertIn('local a_value, id_value', output)
        self.assertIn('id_value = a_value.id', output)
        self.assertIn('-- r1 stays in comments', output)
        self.assertIn('"r1"', output)
        _checked_parse(output)

    def test_literal_string_gets_a_low_confidence_descriptive_name(self):
        text = source('  local r7\n  r7 = "hi"\n  print(r7)')
        output, stats = infer_local_names(text, _checked_parse(text))
        self.assertEqual(stats['inferred_locals'], 1)
        self.assertIn('local text_value', output)
        self.assertIn('text_value = "hi"', output)
        self.assertIn('print(text_value)', output)
        self.assertEqual(stats['inferred_locals_details'][0]['original'], 'r7')
        self.assertEqual(stats['inferred_locals_details'][0]['proposed'], 'text_value')
        self.assertIn('string literal', stats['inferred_locals_details'][0]['evidence'])
        _checked_parse(output)

    def test_reuse_shadow_capture_fields_and_names_collisions_are_not_guessed(self):
        bodies = [
            '  local r1\n  r1 = a\n  r1 = 3\n  return r1',
            '  local r1\n  r1 = a\n  do local r1 = 3 end\n  return r1',
            '  local r1\n  r1 = a\n  local f = function() return r1 end\n  return f',
            '  local r1\n  r1 = a\n  return a.r1',
            '  local r1, a_value\n  r1 = a\n  return r1',
            '  local r1\n  r1 = a\n  return {r1 = r1}',
            '  local r1\n  r1 = a\n  ::pc_1::\n  return r1',
            '  local r1\n  r1 = a\n  for r1 = 1, 3 do print(r1) end\n  return r1',
        ]
        for body in bodies:
            with self.subTest(body=body):
                text = source(body)
                output, stats = infer_local_names(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['inferred_locals'], 0)

    def test_nested_functions_are_processed_independently(self):
        text = source('  local r1\n  r1 = a\n  local f = function(b)\n'
                      '    local r2\n    r2 = b\n    return r2\n  end\n  return r1, f')
        output, stats = infer_local_names(text, _checked_parse(text))
        self.assertEqual(stats['inferred_locals'], 1)
        self.assertIn('r1 = a', output)
        self.assertIn('b_value = b', output)
        _checked_parse(output)


class BooleanReturnTests(unittest.TestCase):
    def test_comparison_returns_direct_boolean(self):
        for then_value, else_value, expected in (('true', 'false', 'return a < b'),
                                                  ('false', 'true', 'return not (a < b)')):
            text = source('  local r1\n  if a < b then\n    r1 = ' + then_value +
                          '\n    do return r1 end\n  else\n    r1 = ' + else_value +
                          '\n    do return r1 end\n  end\n  return', args='a, b')
            output, stats = simplify_boolean_returns(text, _checked_parse(text))
            self.assertEqual(stats['boolean_returns_simplified'], 1)
            self.assertIn('do ' + expected + ' end', output)
            self.assertNotIn('r1 = true', output)
            self.assertNotIn('r1 = false', output)
            _checked_parse(output)

    def test_truthy_values_closures_globals_comments_and_extra_effects_are_refused(self):
        cases = [
            '  local r1\n  if a then r1 = true; return r1 else r1 = false; return r1 end',
            '  if a < 1 then r1 = true; return r1 else r1 = false; return r1 end',
            '  local r1\n  local f = function() return r1 end\n  if a < 1 then r1 = true; return r1 else r1 = false; return r1 end',
            '  local r1\n  if a < 1 then -- keep\n    r1 = true; return r1 else r1 = false; return r1 end',
            '  local r1\n  if a < 1 then print(a); r1 = true; return r1 else r1 = false; return r1 end',
            '  local r1\n  if a < 1 then r1 = true; return r1 else r1 = true; return r1 end',
            '  local r1\n  if a < 1 then local r1 = true; return r1 else r1 = false; return r1 end',
            '  local r1, r2\n  if a < 1 then r1 = true; return r1 else r2 = false; return r2 end',
        ]
        for body in cases:
            with self.subTest(body=body):
                text = source(body.replace(';', '\n'))
                output, stats = simplify_boolean_returns(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['boolean_returns_simplified'], 0)

    def test_nested_function_is_an_independent_scope(self):
        text = source('  local r1\n  local f = function(b)\n    local r2\n'
                      '    if b < 1 then r2 = true\n return r2 else r2 = false\n return r2 end\n'
                      '  end\n  return f')
        output, stats = simplify_boolean_returns(text, _checked_parse(text))
        self.assertEqual(stats['boolean_returns_simplified'], 1)
        self.assertIn('do return b < 1 end', output)
        _checked_parse(output)


class ReturnComparisonCopyTests(unittest.TestCase):
    def test_comparison_uses_locals_directly_inside_branch(self):
        text = source('  local r1, r2, r3, r4\n  if a then\n'
                      '    r1 = r3\n    r2 = r4\n    do return r1 < r2 end\n'
                      '  else\n    return false\n  end')
        output, stats = fold_return_comparison_copies(text, _checked_parse(text))
        self.assertEqual(stats['return_comparison_copies_folded'], 1)
        self.assertIn('do return r3 < r4 end', output)
        self.assertNotIn('r1 = r3', output)
        _checked_parse(output)

    def test_dependencies_comments_capture_and_nonlocals_are_refused(self):
        cases = [
            '  local r1, r2, r3\n  r1 = r3\n  r2 = r1\n  return r1 < r2',
            '  local r1, r2, r3\n  r1 = r2\n  r2 = r3\n  return r1 < r2',
            '  local r1, r2, r3\n  r1 = r3\n  r2 = a\n  -- keep\n  return r1 < r2',
            '  local r1, r2, r3\n  r1 = r3\n  r2 = a\n  do -- keep\n return r1 < r2 end',
            '  local r1, r2, r3\n  r1 = global\n  r2 = r3\n  return r1 < r2',
            '  local r1, r2, r3\n  local f = function() return r1 end\n  r1 = a\n  r2 = r3\n  return r1 < r2',
            '  local r1, r2, r3\n  r1 = a\n  r2 = r3\n  return r2 < r1',
        ]
        for body in cases:
            with self.subTest(body=body):
                text = source(body)
                output, stats = fold_return_comparison_copies(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['return_comparison_copies_folded'], 0)


class IfComparisonCopyTests(unittest.TestCase):
    def test_dead_copies_folded_when_both_branches_return(self):
        text = source('  local r1, r2, r3, r4\n  r1 = r3\n  r2 = r4\n'
                      '  if r1 ~= r2 then\n    do return r3 < r4 end\n  else\n'
                      '    r2 = a\n    do return r2 end\n  end')
        output, stats = fold_if_comparison_copies(text, _checked_parse(text))
        self.assertEqual(stats['if_comparison_copies_folded'], 1)
        self.assertIn('if r3 ~= r4 then', output)
        self.assertNotIn('r1 = r3', output)
        self.assertIn('r2 = a', output)
        _checked_parse(output)

    def test_read_before_write_fallthrough_cross_dependency_and_comments_refused(self):
        cases = [
            '  local r1, r2, r3, r4\n  r1 = r3\n  r2 = r4\n  if r1 < r2 then return r1 else return r4 end',
            '  local r1, r2, r3, r4\n  r1 = r3\n  r2 = r4\n  if r1 < r2 then r1 = r1 + 1\n return r4 else return r4 end',
            '  local r1, r2, r3, r4\n  r1 = r3\n  r2 = r4\n  if r1 < r2 then r1 = 1 else return r4 end\n  return r1',
            '  local r1, r2, r3\n  r1 = r2\n  r2 = r3\n  if r1 < r2 then return true else return false end',
            '  local r1, r2, r3, r4\n  r1 = r3\n  -- preserve\n  r2 = r4\n  if r1 < r2 then return true else return false end',
            '  local r1, r2, r3, r4\n  local f = function() return r1 end\n  r1 = r3\n  r2 = r4\n  if r1 < r2 then return true else return false end',
        ]
        for body in cases:
            with self.subTest(body=body):
                text = source(body)
                output, stats = fold_if_comparison_copies(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['if_comparison_copies_folded'], 0)


class UnusedRegisterLocalsTests(unittest.TestCase):
    def test_remove_only_uninitialized_unreferenced_registers(self):
        text = source('  local r1, r2, label\n  local r3\n  r1 = a\n  return r1, "r2" -- r3')
        output, stats = remove_unused_register_locals(text, _checked_parse(text))
        self.assertEqual(stats['unused_register_locals_removed'], 2)
        self.assertIn('local r1, label', output)
        self.assertNotIn('local r3', output)
        self.assertIn('"r2" -- r3', output)
        _checked_parse(output)

    def test_keep_initializers_closures_fields_and_metadata_comments(self):
        bodies = [
            '  local r1 = call()\n  return a',
            '  local r1\n  local f = function() return r1 end\n  return f',
            '  local r1\n  return a.r1',
            '  local r1 -- preserve comment\n  return a',
        ]
        for body in bodies:
            with self.subTest(body=body):
                text = source(body)
                output, stats = remove_unused_register_locals(text, _checked_parse(text))
                self.assertEqual(output, text)
                self.assertEqual(stats['unused_register_locals_removed'], 0)


class NamesTests(unittest.TestCase):
    def test_terminal_do_return_is_unwrapped(self):
        text = source('  do return a, a end')
        output, stats = names(text, _checked_parse(text))
        self.assertEqual(stats['names_returns_unwrapped'], 1)
        self.assertIn('  return a, a\n', output)
        _checked_parse(output)

    def test_unreachable_terminal_return_is_removed_and_previous_unwrapped(self):
        text = source('  do return a end\n  do return end')
        output, stats = names(text, _checked_parse(text))
        self.assertEqual(stats['names_dead_returns_removed'], 1)
        self.assertEqual(stats['names_returns_unwrapped'], 1)
        self.assertIn('  return a\nend', output)
        self.assertNotIn('do return end', output)
        _checked_parse(output)

    def test_return_with_label_or_intervening_comment_is_preserved(self):
        for body in ('  goto pc_1\n  do return a end\n  ::pc_1::\n  do return end',
                     '  do return a end\n  -- keep\n  do return end'):
            text = source(body)
            output, stats = names(text, _checked_parse(text))
            self.assertEqual(stats['names_dead_returns_removed'], 0)
            self.assertIn('do return a end', output)
            _checked_parse(output)

    def test_comments_and_nested_functions_are_preserved(self):
        for body in ('  do -- preserve\n  return a end',
                     '  do return function() return a end end'):
            text = source(body)
            output, stats = names(text, _checked_parse(text))
            self.assertEqual(output, text)
            self.assertEqual(stats['names_returns_unwrapped'], 0)
            self.assertTrue(stats['names_skipped_details'])


class ScaffoldingTests(unittest.TestCase):
    def test_only_unreferenced_nil_placeholders_are_removed(self):
        text = ('local UNRESOLVED_ENV, UNRESOLVED_UPVALUES = nil, nil\n'
                'local UNRESOLVED_CLOSURE = nil\n'
                'local value = UNRESOLVED_UPVALUES[1]\n'
                'local s = "UNRESOLVED_ENV"\n')
        output, stats = remove_unused_scaffolding(text, _checked_parse(text))
        self.assertEqual(stats['unused_scaffolding_removed'], 2)
        self.assertIn('local UNRESOLVED_UPVALUES = nil', output)
        self.assertIn('local value = UNRESOLVED_UPVALUES[1]', output)
        self.assertNotIn('local UNRESOLVED_CLOSURE', output)
        self.assertIn('"UNRESOLVED_ENV"', output)
        _checked_parse(output)

    def test_keep_referenced_or_nonliteral_declarations(self):
        samples = ('local UNRESOLVED_ENV = nil\nprint(UNRESOLVED_ENV)\n',
                   'local UNRESOLVED_ENV = side_effect()\n',
                   'local UNRESOLVED_ENV = nil -- important\n',
                   'local log, stats = {}, {hits = 0, misses = 0}\nprint(log)\n')
        for text in samples:
            output, stats = remove_unused_scaffolding(text, _checked_parse(text))
            self.assertEqual(output, text)
            self.assertEqual(stats['unused_scaffolding_removed'], 0)

    def test_unused_generated_stats_are_removed(self):
        text = 'local log, stats = {}, {hits = 0, misses = 0}\nprint("stats")\n'
        output, stats = remove_unused_scaffolding(text, _checked_parse(text))
        self.assertEqual(stats['unused_scaffolding_removed'], 2)
        self.assertEqual(output, 'print("stats")\n')


class ControlFlowFixtureTests(unittest.TestCase):
    def test_user_shaped_branch_fixture_reconstructed_statically(self):
        from antlr4 import InputStream
        from luaparser.parser.LuaLexer import LuaLexer
        text = (FIXTURES / 'control_flow_branch.partial.lua').read_text(encoding='utf8')
        reference = (FIXTURES / 'control_flow_branch.reference.lua').read_text(encoding='utf8')
        output, stats = structure_cleaned(text)
        tokens = lambda value: [(t.type, t.text) for t in LuaLexer(InputStream(value)).getAllTokens() if t.channel == 0]
        self.assertTrue(output.startswith(HEADER + SAFETY_BARRIER))
        self.assertEqual(tokens(output[len(HEADER + SAFETY_BARRIER):]), tokens(reference))
        self.assertEqual(stats['dispatchers_unflattened'], 1)
        self.assertEqual(stats['dispatcher_diamond_joins_recovered'], 1)
        self.assertEqual(stats['call_conditions_reconstructed'], 1)
        self.assertEqual(output.count('print(text_value)'), 2)
        self.assertEqual(output.count('\n  print(text_value)'), 1)
        self.assertIn('if print(text_value) == "helo" then', output)
        report = report_text(output, stats)
        self.assertIn('r7 -> text_value; kind=local; confidence=LOW', report)
        self.assertIn('original name unknown', report)
        self.assertIn('Dispatcher CFG: pass-input line=', report)
        self.assertIn('reachable_overapprox=', report)
        _checked_parse(output)

    def test_unresolved_environment_branch_reconstructs_without_guessing_binding(self):
        text = '''local prototype_0
prototype_0 = function()
  local r1, r7, r10, r11
  r7 = "hi"
  r1 = 100
  while true do
    if r1 == 100 then
      r10 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
      r11 = r7
      r10 = r10(r11)
      if r10 ~= "helo" then
        r1 = 200
      else
        r1 = 300
      end
    elseif r1 == 200 then
      r10 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
      r11 = "A"
      r10(r11)
      r1 = 400
    elseif r1 == 300 then
      r10 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
      r11 = "B"
      r10(r11)
      r1 = 400
    elseif r1 == 400 then
      r10 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
      r11 = r7
      r10(r11)
      do return end
    else
      do return end
    end
  end
end
'''
        output, stats = structure_cleaned(text, no_names=True)
        self.assertEqual(stats['dispatchers_unflattened'], 1)
        self.assertEqual(stats['dispatcher_diamond_joins_recovered'], 1)
        self.assertEqual(stats['field_call_conditions_reconstructed'], 1)
        self.assertIn('if UNRESOLVED_ENV.print(r7) ~= "helo" then', output)
        self.assertEqual(output.count('-- UNRESOLVED environment lookup'), 4)
        self.assertLess(output.index('r11 = "A"'), output.index('else'))
        self.assertGreater(output.index('r11 = "B"'), output.index('else'))
        self.assertGreater(output.rindex('r10(r11)'), output.index('\n  end\n'))
        self.assertNotIn('while true do', output)
        _checked_parse(output)

    def test_control_flow_and_expression_flags_disable_new_passes(self):
        text = (FIXTURES / 'control_flow_branch.partial.lua').read_text(encoding='utf8')
        output, stats = structure_cleaned(text, no_loops2=True)
        self.assertIn('while true do', output)
        self.assertEqual(stats['dispatchers_unflattened'], 0)
        self.assertEqual(stats['dispatcher_diamond_joins_recovered'], 0)
        self.assertEqual(stats['cyclic_dispatchers_rebuilt'], 0)
        output, stats = structure_cleaned(text, no_fold=True)
        self.assertEqual(stats['call_conditions_reconstructed'], 0)
        self.assertIn('r10 = r10(r11)', output)
        _checked_parse(output)


class PipelineTests(unittest.TestCase):
    def test_flags_are_independent_and_header_is_three_lines(self):
        fixture = (FIXTURES / 'raw_lift.lua').read_text(encoding='utf8')
        output, stats, _ = structure(fixture, no_fold=True, no_funcs=True, no_loops2=True, no_names=True)
        self.assertTrue(output.startswith(HEADER))
        self.assertEqual(len(HEADER.splitlines()), 3)
        self.assertTrue(output.startswith(HEADER + SAFETY_BARRIER))
        self.assertEqual(output.count(SAFETY_BARRIER), 1)
        self.assertIn('prototype_0 = function', output)
        self.assertEqual(stats['folded'], 0)
        self.assertEqual(stats['copies_folded'], 0)
        self.assertEqual(stats['parameter_copies_folded'], 0)
        self.assertEqual(stats['field_bases_folded'], 0)
        self.assertEqual(stats['field_multiplies_folded'], 0)
        self.assertEqual(stats['overwritten_literals_removed'], 0)
        self.assertEqual(stats['functions_named'], 0)
        self.assertEqual(stats['loops2_rebuilt'], 0)
        self.assertEqual(stats['names_returns_unwrapped'], 0)
        self.assertEqual(stats['boolean_returns_simplified'], 0)
        self.assertEqual(stats['return_comparison_copies_folded'], 0)
        self.assertEqual(stats['if_comparison_copies_folded'], 0)
        self.assertEqual(stats['post_return_literal_stores_removed'], 0)
        self.assertEqual(stats['unused_register_locals_removed'], 0)
        _checked_parse(output)

    def test_remaining_structures_are_reported_by_exact_output_line(self):
        fixture = (FIXTURES / 'raw_lift.lua').read_text(encoding='utf8')
        output, stats, _ = structure(fixture)
        report = report_text(output, stats)
        for name, pattern in [('register', r'\br\d+\b'), ('goto', r'\bgoto\s+\w+'),
                              ('pc', r'\bpc_\d+\b'), ('pack', r'\b(?:table\.(?:pack|unpack)|UNRESOLVED_(?:PACK|UNPACK))\b'),
                              ('captures', r'\b(?:__captures|__capture_cell_r\d+|UNRESOLVED_CLOSURE|UNRESOLVED_UPVALUES)\b')]:
            locations = [str(i) for i, line in enumerate(output.splitlines(), 1) if re.search(pattern, line)]
            self.assertTrue(locations, f'{name} absent: update this interim regression')
            self.assertIn(f"Remaining {name}: lines={','.join(locations)}; reason=", report)

    def test_reading_barrier_is_separate_and_original_text_is_preserved(self):
        banner = '-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.\n'
        marker = 'error("UNRESOLVED: runtime guards and environment have not been recovered")'
        candidate = banner + marker + '\n' + source('  do return a end')
        result, _ = structure_cleaned(candidate)
        self.assertTrue(result.startswith(HEADER + SAFETY_BARRIER))
        self.assertEqual(result.count(marker), 1)
        hidden = banner + 'local text = [[' + marker + ']]\n' + source('  do return a end')
        result, _ = structure_cleaned(hidden)
        self.assertTrue(result.startswith(HEADER + SAFETY_BARRIER))
        self.assertEqual(result.count(marker), 2)

    def test_comments_removed_after_analysis_unresolved_warnings_remain(self):
        fixture = (FIXTURES / 'raw_lift_rev12.lua').read_text(encoding='utf8')
        cleaned, stats, _ = structure(fixture, no_strip_comments=False)
        kept, _, _ = structure(fixture)
        self.assertGreater(stats['comments_removed'], 0)
        self.assertNotIn('-- Compact view:', cleaned)
        self.assertIn('-- Compact view:', kept)
        self.assertIn('UNRESOLVED', cleaned)
        self.assertTrue(cleaned.startswith(HEADER))

    def test_uploaded_comment_free_lift_is_analyzed_statically_only(self):
        fixture = (FIXTURES / 'rev12_nocomments.lua').read_text(encoding='utf8')
        cleaned, stats, _ = structure(fixture)
        self.assertIn('UNRESOLVED_CLOSURE(prototype_2)', cleaned)
        self.assertIn('Remaining captures:', report_text(cleaned, stats))
        _checked_parse(cleaned)

    def test_cli_does_not_overwrite_input_or_existing_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            input_path = directory / 'in.lua'
            input_path.write_text(source('  do return a end'), encoding='utf8')
            out = directory / 'in.readable.lua'
            out.write_text('keep', encoding='utf8')
            command = [sys.executable, str(ROOT / 'structure.py'), str(input_path), '-o', str(out)]
            result = subprocess.run(command, capture_output=True, timeout=30)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(out.read_text(encoding='utf8'), 'keep')

    @unittest.skipUnless(shutil.which('lua5.4'), 'lua5.4 is not installed')
    def test_authorized_fixtures_stdout_matches_expected_after_each_stage(self):
        expected = (FIXTURES / 'expected_output.txt').read_bytes()
        for filename in ('raw_lift.lua', 'raw_lift_rev12.lua'):
            for flags in (['--no-funcs', '--no-loops2', '--no-names', '--no-strip-comments'],
                          ['--no-loops2', '--no-names', '--no-strip-comments'],
                          ['--no-names', '--no-strip-comments'], ['--no-strip-comments'], []):
                with self.subTest(fixture=filename, flags=flags), tempfile.TemporaryDirectory() as tmp:
                    output = Path(tmp) / 'result.readable.lua'
                    # The historical golden comparison uses legacy cleanup
                    # assumptions to resolve placeholders. New default output
                    # intentionally retains those unresolved operations.
                    legacy_source = Path(tmp) / 'trusted-cleaned.lua'
                    legacy, _ = cleanup((FIXTURES / filename).read_text(encoding='utf8'))
                    legacy_source.write_text(legacy, encoding='utf8')
                    command = [sys.executable, str(ROOT / 'structure.py'), str(legacy_source),
                               '-o', str(output), '--already-cleaned', '--report', *flags]
                    result = subprocess.run(command, capture_output=True, timeout=90)
                    self.assertEqual(result.returncode, 0, result.stderr.decode(errors='replace'))
                    # Only these two authorized golden fixtures may be run.
                    # Keep the actual reading-aid barrier intact; remove it only
                    # from a temporary trusted-fixture test copy.
                    candidate = output.read_text(encoding='utf8')
                    self.assertTrue(candidate.startswith(HEADER + SAFETY_BARRIER))
                    runtime_copy = Path(tmp) / 'golden-runtime.lua'
                    runtime_copy.write_text(candidate.replace(SAFETY_BARRIER, '', 1), encoding='utf8')
                    run = subprocess.run([shutil.which('lua5.4'), '-E', str(runtime_copy)], cwd=tmp,
                                         env={'PATH':'/usr/bin:/bin', 'HOME':tmp}, capture_output=True,
                                         timeout=7, preexec_fn=limit_lua)
                    self.assertEqual(run.returncode, 0, run.stderr.decode(errors='replace'))
                    self.assertEqual(run.stdout, expected)


if __name__ == '__main__':
    unittest.main()
