"""V3 static-only tests. No Lua/Luau input or output is ever executed."""
import json
import os
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from analysis_v3 import analyze
from cleanup import _checked_parse, validate_control_flow
import decompile
from exfuscator import Unsupported
from structure import remove_unreferenced_labels, structure_cleaned, SAFETY_BARRIER
from vm_constants import PoolRef
from vm_instructions import DecodedPrototype, Instruction, decode


def I(pc, op, a=0, b=0, c=0, s=0, k=0, target=None):
    return Instruction(pc, op, op + 1, a, b, c, s, k, target)


def P(code, flat=(), children=(), upvalues=(), constants=()):
    return DecodedPrototype((0, 1, 0, 0, 32, len(constants), len(upvalues), len(code), len(flat)),
                            upvalues, constants, children, tuple(code), tuple(flat))


def prog(*protos, pool=(), decoy_writes=()):
    return SimpleNamespace(prototypes=protos, pool=pool, decoy_writes=decoy_writes)


def block(report, pc):
    return next(b for b in report['prototypes'][0]['blocks'] if b['start'] <= pc <= b['end'])


class CFGTests(unittest.TestCase):
    def test_conditional_join_multiple_incoming_and_defs(self):
        # r1 has a different reaching definition on each arm; r2 observes it.
        p = P([I(1, 40, a=3, target=4), I(2, 4, a=1, s=10), I(3, 33, target=5),
               I(4, 4, a=1, s=20), I(5, 0, a=2, b=1), I(6, 97, a=2)])
        r = analyze(prog(p))
        self.assertEqual(block(r, 2)['reachability'], 'CONDITIONALLY_REACHABLE')
        self.assertEqual(len(block(r, 5)['incoming']), 2)
        flow = r['prototypes'][0]['dataflow']
        self.assertTrue(flow['available'])
        use = next(u for u in flow['uses'] if u['instruction'] == 5 and u['register'] == 'r1')
        self.assertEqual(use['reaching_definitions'], [2, 4])
        self.assertFalse(flow['dead_literal_candidates'])

    def test_after_return_is_reachable_when_jump_targets_it(self):
        p = P([I(1, 40, a=1, target=3), I(2, 96), I(3, 4, a=2, s=7), I(4, 97, a=2)])
        r = analyze(prog(p))
        self.assertEqual(block(r, 3)['reachability'], 'CONDITIONALLY_REACHABLE')
        self.assertEqual(block(r, 3)['incoming'][0]['instruction'], 1)

    def test_closed_graph_unreachable_does_not_prove_decoy(self):
        p = P([I(1, 96), I(2, 4, a=23, s=210), I(3, 171, a=23), I(4, 96)], flat=((99, 2),))
        r = analyze(prog(p, decoy_writes=((172, 'copy', 'a', 'b'),)))
        operation = r['unresolved_instructions'][0]
        self.assertEqual(operation['classification'], 'UNREACHABLE')
        self.assertNotIn('CONFIRMED_DECOY', r['classification_counts'])
        self.assertEqual(block(r, 2)['flat_table_states'], [99])
        self.assertEqual(operation['register_dependencies'], 'UNKNOWN: may read/write any register')
        self.assertTrue(operation['unknown_successors'])
        self.assertEqual(operation['candidate_handler_write']['kind'], 'copy')

    def test_opaque_instruction_and_dynamic_dispatch_taint_unvisited(self):
        for unknown in (I(1, 171, a=2), I(1, 63, a=2)):
            r = analyze(prog(P([unknown, I(2, 96), I(3, 96)])))
            self.assertTrue(r['prototypes'][0]['unknown_transfer_reachable'])
            self.assertEqual(block(r, 3)['reachability'], 'UNKNOWN')
            self.assertFalse(r['prototypes'][0]['dataflow']['available'])

    def test_duplicate_state_and_invalid_edges_are_unknown(self):
        for p in (P([I(1, 111, s=9), I(2, 96)], flat=((9, 2), (9, 2))),
                  P([I(1, 33, target=12), I(2, 96)])):
            r = analyze(prog(p))
            self.assertEqual(block(r, 2)['reachability'], 'UNKNOWN')
            self.assertTrue(block(r, 1)['unknown_successors'])

    def test_dead_literal_report_only_and_no_fake_branch_assumption(self):
        p = P([I(1, 4, a=1, s=1), I(2, 4, a=1, s=2), I(3, 97, a=1)])
        r = analyze(prog(p))
        self.assertEqual(r['prototypes'][0]['dataflow']['dead_literal_candidates'][0]['instruction'], 1)
        p = P([I(1, 2, a=1), I(2, 40, a=1, target=4), I(3, 96), I(4, 96)])
        r = analyze(prog(p))
        self.assertEqual(block(r, 4)['reachability'], 'CONDITIONALLY_REACHABLE')

    def test_prototype_entries_independent_and_nested_not_fabricated(self):
        r = analyze(prog(P([I(1, 96)], children=(2,)), P([I(1, 96)], upvalues=((0, 1),))))
        self.assertEqual(len(r['prototypes']), 2)
        self.assertEqual(r['prototypes'][1]['blocks'][0]['reachability'], 'REACHABLE')
        self.assertEqual(r['prototypes'][1]['entry_assumption'], 'if this prototype is invoked')

    def test_environment_operations_and_unresolved_are_distinct(self):
        p = P([I(1, 6, a=1, k=1), I(2, 7, a=1, k=1), I(3, 96)], constants=(PoolRef(1),))
        r = analyze(prog(p, pool=(b'print',)))
        self.assertEqual([e['kind'] for e in r['environment_operations']], ['global_read', 'global_write'])
        self.assertTrue(all(e['binding'] == 'UNRESOLVED' for e in r['environment_operations']))
        self.assertFalse(r['prototypes'][0]['dataflow']['available'])

    def test_straight_line_literal_copy_recovered_with_provenance(self):
        p = P([I(1, 5, a=1, k=1), I(2, 0, a=2, b=1), I(3, 97, a=2)], constants=(PoolRef(1),))
        obj = prog(p, pool=(b'hello',))
        output, count = decompile.lift(obj)
        self.assertEqual(count, 0)
        self.assertIn('r2 = "hello" -- reconstructed literal/copy; VM instructions 1, 2', output)
        self.assertNotIn('r1 = "hello"', output)
        self.assertEqual(analyze(obj)['prototypes'][0]['literal_copy_candidates'][0]['literal_pc'], 1)
        validate_control_flow(_checked_parse(output), 'lua52')

    def test_copy_reconstruction_declines_observation_effects_and_capture(self):
        cases = [P([I(1, 4, a=1, s=1), I(2, 0, a=2, b=1), I(3, 97, a=1)]),
                 P([I(1, 4, a=1, s=1), I(2, 0, a=2, b=1), I(3, 171), I(4, 96)]),
                 P([I(1, 4, a=1, s=1), I(2, 0, a=2, b=1), I(3, 97, a=2)], upvalues=((0, 1),))]
        for p in cases:
            with self.subTest(p=p):
                out, _ = decompile.lift(prog(p))
                self.assertIn('r1 = 1', out)
                self.assertIn('r2 = r1', out)
                self.assertEqual(analyze(prog(p))['prototypes'][0]['literal_copy_candidates'], [])

    def test_symbolic_unknown_does_not_fabricate_original_error(self):
        p = P([I(1, 171, a=23, b=5), I(2, 96)])
        src, count = decompile.lift(prog(p), detailed=True)
        self.assertEqual(count, 1)
        self.assertIn('UNRESOLVED_INSTRUCTION(171, 1)', src)
        self.assertNotIn('error("UNRESOLVED: DECOY_', src)
        self.assertIn('opid=172 a=23 b=5', src)
        self.assertIn(SAFETY_BARRIER, src)
        validate_control_flow(_checked_parse(src), 'lua52')


class LabelTests(unittest.TestCase):
    def test_only_unreferenced_clean_standalone_labels_removed(self):
        text = ('local prototype_0\nprototype_0 = function(a)\n  ::unused::\n'
                '  if a then goto keep end\n  ::keep::\n  return\nend\n')
        out, stats = remove_unreferenced_labels(text, _checked_parse(text))
        self.assertEqual(stats['unreferenced_labels_removed'], 1)
        self.assertNotIn('::unused::', out)
        self.assertIn('::keep::', out)
        validate_control_flow(_checked_parse(out), 'lua52')
        with self.assertRaises(Unsupported):
            structure_cleaned(text, target='luau', no_loops2=True)

    def test_unresolved_comments_nested_scope_or_label_comments_are_preserved(self):
        cases = [
            'prototype_0 = function()\n  ::unused:: -- keep\n  return\nend\n',
            'prototype_0 = function()\n  ::unused::\n  UNRESOLVED_INSTRUCTION(171, 1)\nend\n',
            'prototype_0 = function()\n  ::unused::\n  local f = function() return 1 end\nend\n',
        ]
        for text in cases:
            out, stats = remove_unreferenced_labels(text, _checked_parse(text))
            self.assertEqual(out, text)
            self.assertEqual(stats['unreferenced_labels_removed'], 0)

    def test_unused_label_removed_for_luau_but_real_jump_refused(self):
        clean = 'prototype_0 = function()\n  ::unused::\n  return\nend\n'
        out, stats = structure_cleaned(clean, target='luau', no_fold=True, no_funcs=True, no_names=True)
        self.assertNotIn('::unused::', out)
        self.assertEqual(stats['unreferenced_labels_removed'], 1)
        validate_control_flow(_checked_parse(out), 'luau')
        jump = 'prototype_0 = function()\n  goto label\n  ::label::\n  return\nend\n'
        with self.assertRaises(Unsupported):
            structure_cleaned(jump, target='luau', no_loops2=True)


class CLITests(unittest.TestCase):
    def test_report_file_and_no_overwrite(self):
        p = prog(P([I(1, 171), I(2, 96)]))
        with tempfile.TemporaryDirectory() as tmp:
            source, out, report = [Path(tmp) / x for x in ('in.lua', 'out.lua', 'analysis.json')]
            source.write_text('stub')
            with patch.object(decompile, 'decode', return_value=p):
                decompile.main([str(source), '-o', str(out), '--analysis-json', str(report)])
            self.assertEqual(json.loads(report.read_text())['unresolved_instructions'][0]['instruction'], 1)
            self.assertIn('UNRESOLVED_INSTRUCTION(171, 1)', out.read_text())
            old = report.read_text()
            with patch.object(decompile, 'decode', return_value=p), self.assertRaises(SystemExit):
                decompile.main([str(source), '-o', str(Path(tmp) / 'other.lua'), '--analysis-json', str(report)])
            self.assertEqual(report.read_text(), old)

    @unittest.skipUnless(os.environ.get('EXF_V3_SAMPLE'), 'optional public sample not supplied')
    def test_public_prototype_zero_statically(self):
        path = Path(os.environ['EXF_V3_SAMPLE'])
        r = analyze(decode(path.read_text()))
        unsupported = [op for op in r['unresolved_instructions'] if op['canonical'] >= 114]
        self.assertEqual([(op['instruction'], op['canonical']) for op in unsupported],
                         [(61, 171), (64, 182), (67, 180), (70, 190), (73, 144)])
        self.assertEqual(len(r['environment_operations']), 4)
        self.assertTrue(all(op['classification'] == 'UNREACHABLE' for op in unsupported))
        self.assertTrue(all(op['confidence'] == 'LOW' for op in unsupported))
        self.assertTrue(all(op['candidate_handler_write'] for op in unsupported))


if __name__ == '__main__':
    unittest.main()
