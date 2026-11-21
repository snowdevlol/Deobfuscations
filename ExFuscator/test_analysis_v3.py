"""V3 static-only tests. No Lua/Luau input or output is ever executed."""
import json
import os
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from analysis_v3 import analyze, _local_dataflow, _prototype_relationships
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
                  P([I(1, 111, s=9), I(2, 96)], flat=((9, True),)),
                  P([I(1, 111, s=9), I(2, 96)], flat=((9, 'bad'),)),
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

    def test_closure_descriptors_and_block_local_cell_operations(self):
        parent = P([I(1, 4, a=2, s=5), I(2, 58, a=4, k=1), I(3, 96)],
                   children=(2,), upvalues=((0, 6),))
        child = P([I(1, 8, a=1, b=1), I(2, 9, a=1, b=2), I(3, 96)],
                  children=(3,), upvalues=((0, 2), (1, 1)))
        grandchild = P([I(1, 96)], upvalues=((1, 2),))
        r = analyze(prog(parent, child, grandchild))
        links = r['prototype_relationships']
        self.assertEqual([(x['parent'], x['child'], x['closure_sites']) for x in links],
                         [(0, 1, [2]), (1, 2, [])])
        self.assertEqual(links[0]['captures'][0]['source'], 'parent_register_cell')
        self.assertEqual(links[0]['captures'][0]['index'], 2)
        self.assertEqual(links[0]['captures'][1]['source'], 'parent_upvalue_cell')
        self.assertTrue(all(x['descriptor_valid'] for x in links[0]['captures']))
        event = r['prototypes'][0]['block_local_dataflow']['blocks'][0]['events'][1]
        self.assertEqual(event['kind'], 'closure_creation')
        self.assertEqual(event['reads'][0], {'register': 2, 'local_definition': 1})
        events = r['prototypes'][1]['block_local_dataflow']['blocks'][0]['events']
        self.assertEqual([e['kind'] for e in events[:2]], ['upvalue_read', 'upvalue_write'])
        self.assertEqual(events[1]['reads'][0]['local_definition'], 1)
        self.assertFalse(r['prototypes'][1]['block_local_dataflow']['cross_closure'])
        self.assertFalse(r['prototypes'][1]['dataflow']['available'])

    def test_local_call_arity_and_barriers_do_not_fabricate_dataflow(self):
        p = P([I(1, 4, a=3, s=8), I(2, 93, a=4, b=3), I(3, 0, a=9, b=3),
               I(4, 51, a=4, b=2, c=3), I(5, 171), I(6, 97, a=4)])
        r = analyze(prog(p))
        blocks = r['prototypes'][0]['block_local_dataflow']['blocks']
        events = [event for block in blocks for event in block['events']]
        self.assertEqual(events[1]['fixed_arguments'], 1)
        self.assertEqual(events[1]['results'], 2)
        self.assertEqual(events[1]['writes'], [4, 5])
        self.assertEqual(events[2]['reads'][0]['local_definition'], 'unknown_at_block_entry_or_barrier')
        self.assertEqual(events[3]['kind'], 'call_with_packed_arguments')
        self.assertEqual([x['register'] for x in events[3]['reads']], [4, 5, 6, 7])
        self.assertEqual(events[3]['results'], 2)
        self.assertEqual(events[4]['kind'], 'unknown_effect_barrier')
        self.assertEqual(events[5]['reads'][0]['local_definition'], 'unknown_at_block_entry_or_barrier')
        self.assertTrue(r['prototypes'][0]['unknown_transfer_reachable'])

    def test_concat_is_a_metamethod_sensitive_barrier_with_register_operands(self):
        p = P([I(1, 4, a=1, s=5), I(2, 4, a=2, s=6), I(3, 104, a=3, b=1, c=2),
               I(4, 0, a=4, b=1), I(5, 106, a=5, b=3, k=1), I(6, 97, a=5)],
              constants=(PoolRef(1),))
        events = analyze(prog(p, pool=(b'!',)))['prototypes'][0]['block_local_dataflow']['blocks'][0]['events']
        self.assertEqual(events[2]['kind'], 'concatenation')
        self.assertEqual([x['register'] for x in events[2]['reads']], [1, 2])
        self.assertEqual(events[2]['writes'], [3])
        self.assertIn('may raise', events[2]['effects'])
        self.assertEqual(events[3]['reads'][0]['local_definition'], 'unknown_at_block_entry_or_barrier')
        self.assertEqual(events[4]['constant_index'], 1)

    def test_arithmetic_is_an_effect_barrier(self):
        p = P([I(1, 4, a=1, s=200), I(2, 4, a=2, s=200), I(3, 21, a=2, b=2, c=1),
               I(4, 0, a=3, b=1), I(5, 97, a=3)])
        events = analyze(prog(p))['prototypes'][0]['block_local_dataflow']['blocks'][0]['events']
        self.assertEqual(events[2]['kind'], 'arithmetic')
        self.assertIn('may raise', events[2]['effects'])
        self.assertEqual(events[3]['reads'][0]['local_definition'], 'unknown_at_block_entry_or_barrier')

    def test_local_value_origin_propagates_only_before_a_barrier(self):
        p = P([I(1, 4, a=1, s=5), I(2, 0, a=2, b=1), I(3, 93, a=3, b=1),
               I(4, 0, a=4, b=2), I(5, 97, a=4)])
        events = analyze(prog(p))['prototypes'][0]['block_local_dataflow']['blocks'][0]['events']
        self.assertEqual(events[1]['copied_value_origin'], {'kind': 'decoded_literal', 'instruction': 1,
                                                             'opcode': 'LOADINT', 'operand': 5})
        self.assertNotIn('copied_value_origin', events[3])
        self.assertEqual(events[4]['kind'], 'return')
        self.assertEqual(events[4]['results'], 1)

    def test_listed_opcode_numbers_do_not_prove_handler_semantics(self):
        pairs = [(151, 162), (184, 132), (211, 64), (198, 202), (119, 157)]
        code = [Instruction(i + 1, canonical, opid, 1, 2, 3, 0, 0, None)
                for i, (canonical, opid) in enumerate(pairs)] + [I(6, 96)]
        r = analyze(prog(P(code)))
        self.assertEqual([(x['canonical'], x['opid']) for x in r['unresolved_instructions']], pairs)
        self.assertTrue(all(x['register_dependencies'] == 'UNKNOWN: may read/write any register'
                            for x in r['unresolved_instructions']))
        self.assertTrue(r['prototypes'][0]['unknown_transfer_reachable'])
        self.assertEqual(block(r, 6)['reachability'], 'UNKNOWN')

    def test_partial_analysis_limits_are_explicit(self):
        p = P([I(1, 4, a=1, s=3), I(2, 0, a=2, b=1), I(3, 96)], children=(1,) * 4097)
        obj = prog(p)
        links, truncated = _prototype_relationships(obj)
        self.assertTrue(truncated)
        self.assertEqual(len(links), 4096)
        flow = _local_dataflow(obj, p, [{'start':1, 'end':3, 'reachability':'REACHABLE'}], [1])
        self.assertTrue(flow['truncated'])
        self.assertEqual([x['instruction'] for x in flow['blocks'][0]['events']], [1])
        self.assertFalse(flow['cross_closure'])

    def test_invalid_capture_and_child_are_not_claimed_resolved(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 96)], children=(2, 99))
        child = P([I(1, 96)], upvalues=((1, 3),))
        r = analyze(prog(parent, child))
        self.assertFalse(r['prototype_relationships'][0]['captures'][0]['descriptor_valid'])
        self.assertFalse(r['prototype_relationships'][1]['valid_child'])
        event = r['prototypes'][0]['block_local_dataflow']['blocks'][0]['events'][0]
        self.assertEqual(event['kind'], 'unknown_effect_barrier')

    def test_environment_operations_and_unresolved_are_distinct(self):
        p = P([I(1, 6, a=1, k=1), I(2, 7, a=1, k=1), I(3, 96)], constants=(PoolRef(1),))
        r = analyze(prog(p, pool=(b'print',)))
        self.assertEqual([e['kind'] for e in r['environment_operations']], ['global_read', 'global_write'])
        self.assertTrue(all(e['binding'] == 'UNRESOLVED' for e in r['environment_operations']))
        self.assertEqual(r['environment_operations'][0]['decoded_key_literal'], '"print"')
        self.assertIn('conditional on decoder model', r['environment_operations'][0]['key_evidence'])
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
