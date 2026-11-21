"""Integrated decompiler static regressions. No Lua/Luau is executed."""
import json
import os
from pathlib import Path
import tempfile
import unittest

from cleanup import _checked_parse, validate_control_flow
from decompiler import main, reconstruct
from reading_ast import exclude_labeled_unknown_suffixes, portable_view, remove_adjacent_gotos, simplify_literal_prefix
from structure import SAFETY_BARRIER

FIXTURES = Path(__file__).parent / 'tests' / 'fixtures'


def source(body):
    return 'local prototype_0\nprototype_0 = function(...)\n  local r7, r10, r11, r12, r23\n' + body + '\nend\n'


def sample():
    chunks = ['  ::pc_2::\n  r7 = nil\n  r10 = "hi"\n  r7 = r10\n  r10 = 1348264\n'
              '  if UNRESOLVED_ENV.print(r7) ~= "helo" then\n'
              '    r10 = UNRESOLVED_ENV.print\n    r11 = "A"\n    r10(r11)\n'
              '  else\n    r10 = UNRESOLVED_ENV.print\n    r11 = "B"\n    r10(r11)\n  end\n'
              '  r11 = UNRESOLVED_ENV.print\n  r12 = r7\n  r11(r12)\n  do return end']
    for label, op, pc in [(60,171,61), (63,182,64), (66,180,67), (69,190,70), (72,144,73)]:
        chunks.append('  ::pc_%d::\n  r23 = 5\n  UNRESOLVED_INSTRUCTION(%d, %d) -- UNRESOLVED opcode\n  do return end' % (label, op, pc))
    return 'local UNRESOLVED_ENV = nil\nlocal UNRESOLVED_INSTRUCTION = nil\n' + source('\n'.join(chunks))


class ReconstructionTests(unittest.TestCase):
    def test_user_shaped_sample_preserves_unresolved_diagnostic_and_inferred_name(self):
        text = sample()
        out, diag, report = reconstruct(text, target='luau', mode='readable', input_kind='partial')
        self.assertTrue(out.startswith('-- PARTIAL DECOMPILER VIEW'))
        self.assertIn(SAFETY_BARRIER, out)
        self.assertIn('text_value = "hi"', out)
        self.assertIn('if UNRESOLVED_ENV.print(text_value) ~= "helo" then', out)
        self.assertIn('r11(r12)', out)
        self.assertNotIn('::pc_', out)
        self.assertNotIn('UNRESOLVED_INSTRUCTION(171, 61)', out)
        self.assertNotIn('local text_value, r10, r11, r12, r23', out)
        self.assertEqual(len([x for x in report['omitted_regions'] if x['kind'] == 'labeled_region']), 5)
        for label, op, pc in [(60,171,61), (63,182,64), (66,180,67), (69,190,70), (72,144,73)]:
            self.assertIn('region pc_%d (opcode %d at instruction %d)' % (label, op, pc), out)
            self.assertIn('UNRESOLVED_INSTRUCTION(%d, %d)' % (op, pc), diag)
        name = next(n for n in report['inferred_names'] if n['original'] == 'r7')
        self.assertEqual(name['proposed'], 'text_value')
        self.assertIn('original identifier unknown', name['reason'])
        self.assertIsNone(report['decoded_cfg'])
        validate_control_flow(_checked_parse(out), 'luau')

    def test_literal_idiom_rejects_effects_capture_shadow_and_comments(self):
        good = source('  r7 = nil\n  r10 = "hi"\n  r7 = r10\n  r10 = 2\n  return r7')
        transformed, records = simplify_literal_prefix(good)
        self.assertEqual(len(records), 1)
        self.assertIn('r7 = "hi"', transformed)
        for text in [good.replace('  r7 = r10', '  print(r10)\n  r7 = r10'),
                     good.replace('  r10 = 2', '  r10 = f()'),
                     good.replace('  r7 = r10', '  -- metadata\n  r7 = r10'),
                     good.replace('  return r7', '  local f = function() return r10 end\n  return r7'),
                     good.replace('  r7 = nil', '  do local r7 end\n  r7 = nil'),
                     good.replace('  r7 = r10', '  r7 = (r10)'),
                     good.replace('  r10 = 2', '  ::entry::\n  r10 = 2')]:
            with self.subTest(text=text):
                out, records = simplify_literal_prefix(text)
                self.assertEqual(out, text)
                self.assertEqual(records, [])

    def test_proven_adjacent_goto_keeps_destination_and_rejects_comments(self):
        text = source('  goto dest\n  ::dest::\n  return r7')
        out, records = remove_adjacent_gotos(text)
        self.assertNotIn('goto dest', out)
        self.assertIn('::dest::', out)
        self.assertEqual(records[0]['target'], 'dest')
        annotated = text.replace('  ::dest::', '  -- metadata\n  ::dest::')
        out, records = remove_adjacent_gotos(annotated)
        self.assertEqual(out, annotated)
        self.assertEqual(records, [])

    def test_nontrivial_goto_omits_function_only_and_keeps_original_artifact(self):
        text = ('local prototype_0, prototype_1\nprototype_0 = function(a)\n'
                '  if a then goto later end\n  print("side effect")\n  ::later::\n  return a\nend\n'
                'prototype_1 = function(x) return x, nil end\n')
        out, diag, report = reconstruct(text, target='luau', mode='conservative', input_kind='partial')
        self.assertIn('UNRESOLVED function body omitted', out)
        self.assertIn('prototype_1 = function(x) return x, nil end', out)
        self.assertNotIn('goto later', out)
        self.assertIn('goto later', diag)
        self.assertIn('print("side effect")', diag)
        self.assertTrue(any(o['kind'] == 'function_body' for o in report['omitted_regions']))
        validate_control_flow(_checked_parse(out), 'luau')

    def test_top_level_goto_falls_back_to_explicit_whole_chunk(self):
        text = ('local prototype_0\nprototype_0 = function() return 1 end\n'
                'goto done\nprint(1)\n::done::\n')
        out, diag, report = reconstruct(text, target='luau', mode='conservative', input_kind='partial')
        self.assertIn('entire candidate omitted', out)
        self.assertIn('goto done', diag)
        self.assertTrue(any(o['kind'] == 'whole_chunk' for o in report['omitted_regions']))
        validate_control_flow(_checked_parse(out), 'luau')

    def test_symbols_in_expressions_and_ambiguous_label_do_not_get_dropped(self):
        for body in ('  r7 = UNRESOLVED_INSTRUCTION(f(), 1)\n  return r7',
                     '  ::label:: r7 = 1\n  return r7'):
            text = source(body)
            out, diag, report = reconstruct(text, target='luau', mode='conservative', input_kind='partial')
            self.assertIn('function body omitted', out)
            self.assertIn(body.strip().splitlines()[0], diag)
            self.assertTrue(any(o['kind'] == 'function_body' for o in report['omitted_regions']))

    def test_real_gotos_or_side_effects_prevent_region_exclusion(self):
        text = sample().replace('  ::pc_60::', '  ::pc_60::\n  print("effect")')
        out, omissions = exclude_labeled_unknown_suffixes(text)
        self.assertIn('print("effect")', out)
        self.assertIn('UNRESOLVED_INSTRUCTION(171, 61)', out)
        self.assertFalse(any(x['label'] == 'pc_60' for x in omissions))
        text = sample().replace('  do return end\n  ::pc_60::', '  goto pc_60\n  ::pc_60::')
        out, omissions = exclude_labeled_unknown_suffixes(text)
        self.assertEqual(out, text)
        self.assertFalse(omissions)

    def test_conservative_lua_keeps_goto_and_symbolic_operation(self):
        text = source('  goto target\n  ::other::\n  UNRESOLVED_INSTRUCTION(171, 61)\n  ::target::\n  return')
        out, diag, report = reconstruct(text, target='lua52', mode='conservative', input_kind='partial')
        self.assertIn('goto target', out)
        self.assertIn('UNRESOLVED_INSTRUCTION(171, 61)', out)
        self.assertIn('goto target', diag)
        self.assertFalse(report['omitted_regions'])
        validate_control_flow(_checked_parse(out), 'lua52')

    def test_partial_barrier_is_not_duplicated_on_reprocessing(self):
        text = source('  return nil')
        candidate, diagnostic, _ = reconstruct(text, target='luau', mode='conservative', input_kind='partial')
        self.assertEqual(candidate.count(SAFETY_BARRIER), 1)
        for previous in (candidate, diagnostic):
            candidate, diagnostic, _ = reconstruct(previous, target='luau', mode='conservative', input_kind='partial')
            self.assertEqual(candidate.count(SAFETY_BARRIER), 1)
            self.assertEqual(diagnostic.count(SAFETY_BARRIER), 1)

    def test_comments_strings_and_nested_control_are_not_mistaken_for_code(self):
        text = source('  local f = function() return "goto x ::x:: UNRESOLVED_INSTRUCTION(1, 1)" end\n'
                      '  -- goto label ::label::\n  return f')
        out, diag, report = reconstruct(text, target='luau', mode='conservative', input_kind='partial')
        self.assertIn('return "goto x ::x:: UNRESOLVED_INSTRUCTION(1, 1)"', out)
        self.assertFalse(report['omitted_regions'])
        nested = source('  local f = function() goto dest ::dest:: return nil end\n  return f')
        out, diag, report = reconstruct(nested, target='luau', mode='conservative', input_kind='partial')
        self.assertIn('function body omitted', out)
        self.assertIn('goto dest', diag)

    def test_closure_varargs_tables_and_multiple_returns_are_not_fabricated(self):
        body = ('  local f = function(x, ...)\n    return x, ...\n  end\n'
                '  return f({x = 1}, ...)')
        text = source(body)
        out, diag, report = reconstruct(text, target='luau', mode='conservative', input_kind='partial')
        self.assertIn('return x, ...', out)
        self.assertIn('return f({x = 1}, ...)', out)
        self.assertFalse(report['omitted_regions'])
        self.assertIn(body, diag)

    def test_named_fixture_semantic_observations_are_preserved_statically(self):
        text = (FIXTURES / 'semantic_source.lua').read_text()
        wrapped = 'local prototype_0\nprototype_0 = function(...)\n' + text + '\nend\n'
        out, _, report = reconstruct(wrapped, target='lua52', mode='conservative', input_kind='partial')
        self.assertIn('local function rankItems(items)', out)
        names = {f['name'] for f in report['semantic']['functions']}
        self.assertTrue({'rankItems', 'makeAcc', 'matMul', 'matShow', 'uniq', 'stamp', 'scrub'} <= names)
        self.assertTrue(any(c['parent'] == 'makeAcc' and c['name'] == 'total' for c in report['semantic']['captures']))


class CLITests(unittest.TestCase):
    def test_three_artifacts_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            inp, out, diag, report = [root / name for name in ('input.lua', 'result.luau', 'diagnostic.lua', 'report.json')]
            inp.write_text(sample())
            main([str(inp), '-o', str(out), '--diagnostic', str(diag), '--report', str(report), '--target', 'luau'])
            self.assertEqual(json.loads(report.read_text())['target'], 'luau')
            before = out.read_text()
            with self.assertRaises(SystemExit):
                main([str(inp), '-o', str(out), '--diagnostic', str(root / 'other.lua'), '--report', str(root / 'other.json'), '--target', 'luau'])
            self.assertEqual(out.read_text(), before)
            self.assertFalse((root / 'other.lua').exists())

    @unittest.skipUnless(os.environ.get('EXF_DECOMPILER_SAMPLE'), 'optional public VM sample not supplied')
    def test_public_sample_decoded_and_reports_individual_operations(self):
        text = Path(os.environ['EXF_DECOMPILER_SAMPLE']).read_text()
        out, diag, report = reconstruct(text, target='luau', mode='readable', input_kind='vm')
        self.assertIn('text_value = "hi"', out)
        self.assertIn('UNRESOLVED_ENV.print(text_value)', out)
        self.assertEqual(len([o for o in report['omitted_regions'] if o['kind'] == 'labeled_region']), 5)
        operations = report['decoded_cfg']['unresolved_instructions']
        self.assertEqual([o['instruction'] for o in operations if o['canonical'] >= 114], [61, 64, 67, 70, 73])
        self.assertIn('UNRESOLVED_INSTRUCTION(171, 61)', diag)
        validate_control_flow(_checked_parse(out), 'luau')


if __name__ == '__main__':
    unittest.main()
