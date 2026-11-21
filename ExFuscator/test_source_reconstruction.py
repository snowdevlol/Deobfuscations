"""Static-only decoded instruction reconstruction regressions; never execute Lua."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
from types import SimpleNamespace
import unittest

from luaparser import astnodes as N
from cleanup import _checked_parse, validate_control_flow
from decompiler import main, reconstruct
from source_reconstruction import Branch, Call, Local, LocalFunction, _join, reconstruct_program
from vm_constants import PoolRef
from vm_instructions import DecodedPrototype, Instruction, decode


def I(pc, op, a=0, b=0, c=0, s=0, k=0, target=None):
    return Instruction(pc, op, op + 1, a, b, c, s, k, target)


def P(code, constants=(), flat=(), params=0, children=(), upvalues=()):
    return DecodedPrototype((params, 1, 0, 0, 32, len(constants), len(upvalues), len(code), len(flat)),
                            upvalues, constants, children, tuple(code), tuple(flat))


def program(code, constants=(), pool=(), flat=(), **kwargs):
    return SimpleNamespace(prototypes=(P(code, constants, flat, **kwargs),), pool=tuple(pool), decoy_writes=())


def branch_program():
    # Explicitly model a side-effectful environment lookup and call before
    # branching on its first result. Neither unknown call is evaluated here.
    return program([I(1, 5, a=1, k=1), I(2, 0, a=2, b=1),
                    I(3, 6, a=3, k=2), I(4, 0, a=4, b=2),
                    I(5, 93, a=3, b=2), I(6, 43, a=3, k=3, target=11),
                    I(7, 6, a=3, k=2), I(8, 5, a=4, k=5), I(9, 93, a=3, b=1),
                    I(10, 33, target=14), I(11, 6, a=3, k=2), I(12, 5, a=4, k=4),
                    I(13, 93, a=3, b=1), I(14, 6, a=3, k=2),
                    I(15, 0, a=4, b=2), I(16, 93, a=3, b=1), I(17, 96),
                    I(18, 171), I(19, 96)],
                   constants=tuple(PoolRef(i) for i in range(1, 6)),
                   pool=(b'hi', b'print', b'helo', b'hello did u got the branchss', b'hhmmhmhm'))


class SourceReconstructionTests(unittest.TestCase):
    def test_decoded_branch_and_call_effect_order(self):
        expected = '''local text_value = "hi"
if print(text_value) == "helo" then
    print("hhmmhmhm")
else
    print("hello did u got the branchss")
end
print(text_value)
'''
        for target in ('lua51', 'lua52', 'lua53', 'lua54', 'luau'):
            with self.subTest(target=target):
                output, report = reconstruct_program(branch_program(), target)
                self.assertIsNone(output)
                self.assertEqual(report['status'], 'unavailable')
                self.assertIn('wrapper entry and environment binding', report['failure']['reason'])
                output = report['hypothetical_fragment']
                self.assertEqual(output, expected)
                self.assertIn(18, report['excluded_instructions'])
                unknown = report['decoded_cfg']['unresolved_instructions']
                self.assertTrue(any(x['instruction'] == 18 and x['classification'] == 'UNREACHABLE' for x in unknown))
                self.assertNotIn('r1', output)
                self.assertNotIn('prototype_', output)
                self.assertNotIn('UNRESOLVED', output)
                self.assertNotIn('goto', output)
                validate_control_flow(_checked_parse(output), target)

    def test_reachable_unknown_and_open_control_never_silently_disappear(self):
        for code in ([I(1, 171), I(2, 96)], [I(1, 111, s=1), I(2, 96)],
                     [I(1, 4, a=1, s=7, target=2), I(2, 97, a=1)],
                     [I(1, 33, target=1)], [I(1, 97, a=0)]):
            with self.subTest(code=code):
                out, report = reconstruct_program(program(code))
                self.assertIsNone(out)
                self.assertEqual(report['status'], 'unavailable')
                self.assertIsNotNone(report['failure'])

    def test_lookup_cannot_be_dropped_or_reordered_across_effects(self):
        cases = ([I(1, 6, a=1, k=1), I(2, 4, a=1, s=2), I(3, 96)],
                 [I(1, 6, a=1, k=1), I(2, 6, a=2, k=1), I(3, 96)],
                 [I(1, 6, a=1, k=1), I(2, 33, target=3), I(3, 96)],
                 [I(1, 6, a=1, k=1), I(2, 0, a=2, b=1), I(3, 96)])
        for code in cases:
            with self.subTest(code=code):
                out, report = reconstruct_program(program(code, (PoolRef(1),), (b'print',)))
                self.assertIsNone(out)
                self.assertIn('lookup', report['failure']['reason'])

    def test_dont_hoist_across_branch_local_scope(self):
        yes = [Local('value', '1'), Call('consume(value)')]
        no = [Local('value', '2'), Call('consume(value)')]
        joined = _join('condition', yes, no)
        self.assertEqual(len(joined), 1)
        self.assertIsInstance(joined[0], Branch)
        self.assertEqual(len(joined[0].yes), 2)
        self.assertEqual(len(joined[0].no), 2)

    def test_dont_hoist_suffix_out_of_branch_declaring_function(self):
        yes = [LocalFunction('f', (), ()), Call('f()')]
        no = [LocalFunction('f', (), ()), Call('f()')]
        joined = _join('condition', yes, no)
        self.assertEqual(len(joined), 1)
        self.assertIsInstance(joined[0], Branch)
        self.assertEqual(len(joined[0].yes), 2)
        self.assertEqual(len(joined[0].no), 2)

    def test_call_result_is_not_inlined_when_a_later_path_reads_it(self):
        p = program([I(1, 5, a=1, k=1), I(2, 0, a=2, b=1), I(3, 6, a=3, k=2),
                     I(4, 0, a=4, b=2), I(5, 93, a=3, b=2), I(6, 43, a=3, k=3, target=8),
                     I(7, 97, a=3), I(8, 97, a=3)],
                    constants=tuple(PoolRef(i) for i in range(1, 4)), pool=(b'hi', b'print', b'helo'))
        out, report = reconstruct_program(p)
        self.assertIsNone(out)
        self.assertEqual(report['status'], 'unavailable')
        out = report['hypothetical_fragment']
        self.assertIn('local call_result = print(text_value)', out)
        self.assertIn('if call_result == "helo" then', out)
        self.assertIn('return call_result', out)
        self.assertEqual(out.count('print(text_value)'), 1)
        self.assertNotIn('if print(text_value)', out)

    def test_independent_concat_frame_preserves_each_effectful_step(self):
        # A synthetic decoded shape reflecting the supplied lift, not a claim
        # about its exact canonical opcodes, which are absent from the report.
        child_code = [I(1, 5, a=6, k=1), I(2, 0, a=7, b=4),
                      I(3, 17, a=5, b=6, c=7), I(4, 106, a=5, b=5, k=2), I(5, 97, a=5)]
        child = DecodedPrototype((1, 0, 3, 0, 32, 2, 0, 5, 0), (), (PoolRef(1), PoolRef(2)), (), tuple(child_code), ())
        parent = P([I(1, 171)], children=(2, 3))
        obj = SimpleNamespace(prototypes=(parent, child), pool=(b'Hello, ', b'!'), decoy_writes=())
        output, report = reconstruct_program(obj)
        self.assertIsNone(output)
        region = report['prototype_regions'][1]
        self.assertEqual(region['status'], 'body_hypothesis')
        self.assertEqual(region['hypothetical_fragment'],
                         'local concat_value = ("Hello, " .. argument_1)\n'
                         'local concat_value_2 = (concat_value .. "!")\nreturn concat_value_2\n')
        self.assertEqual(report['prototype_regions'][0]['status'], 'unsupported')
        self.assertFalse(report['decoded_cfg']['prototype_relationships'][1]['valid_child'])
        validate_control_flow(_checked_parse(region['hypothetical_fragment']), 'luau')

    def test_concat_declines_unrepresented_or_multiple_operands(self):
        for code in ([I(1, 6, a=1, k=1), I(2, 104, a=2, b=1, c=3)],
                     [I(1, 17, a=1, b=2, c=4)]):
            out, report = reconstruct_program(program(code, constants=(PoolRef(1),), pool=(b'print',)))
            self.assertIsNone(out)
            self.assertNotIn('hypothetical_fragment', report)
            self.assertEqual(report['status'], 'unavailable')

    def test_register_comparison_retains_both_branches_and_direction(self):
        p = program([I(1, 4, a=1, s=1), I(2, 4, a=2, s=200), I(3, 38, a=1, b=2, target=6),
                     I(4, 4, a=3, s=2), I(5, 97, a=3), I(6, 4, a=3, s=3), I(7, 97, a=3)])
        output, report = reconstruct_program(p)
        self.assertIsNone(output)
        self.assertEqual(report['hypothetical_fragment'],
                         'if (1) > (200) then\n    return 3\nelse\n    return 2\nend\n')
        self.assertEqual(report['reached_instructions'], [1, 2, 3, 4, 5, 6, 7])
        validate_control_flow(_checked_parse(report['hypothetical_fragment']), 'luau')

    def test_arithmetic_materialized_before_next_effect_without_folding(self):
        p = program([I(1, 4, a=1, s=200), I(2, 4, a=2, s=200),
                     I(3, 21, a=2, b=2, c=1), I(4, 20, a=2, b=2, c=1), I(5, 97, a=2)])
        output, report = reconstruct_program(p)
        self.assertIsNone(output)
        self.assertEqual(report['hypothetical_fragment'],
                         'local computed_value = (200) / (200)\n'
                         'local computed_value_2 = (computed_value) * (200)\nreturn computed_value_2\n')
        validate_control_flow(_checked_parse(report['hypothetical_fragment']), 'lua51')
        p = program([I(1, 4, a=1, s=5), I(2, 27, a=2, b=1, k=1), I(3, 97, a=2)],
                    constants=(0,))
        output, report = reconstruct_program(p)
        self.assertIsNone(output)
        self.assertIn('(5) / (0)', report['hypothetical_fragment'])

    def test_tables_keep_identity_read_order_and_writes_in_hypothesis(self):
        p = program([I(1, 14, a=1), I(2, 0, a=2, b=1), I(3, 4, a=3, s=7),
                     I(4, 13, a=3, b=2, k=1), I(5, 11, a=4, b=1, k=1),
                     I(6, 97, a=4)], constants=(PoolRef(1),), pool=(b'key',))
        output, report = reconstruct_program(p)
        self.assertIsNone(output)
        fragment = report['hypothetical_fragment']
        self.assertEqual(fragment, 'local table_value = {}\ntable_value["key"] = 7\n'
                         'local field_value = table_value["key"]\nreturn field_value\n')
        validate_control_flow(_checked_parse(fragment), 'luau')

    def test_table_effect_cannot_cross_unemitted_global_lookup(self):
        p = program([I(1, 6, a=1, k=1), I(2, 14, a=2), I(3, 96)],
                    constants=(PoolRef(1),), pool=(b'print',))
        output, report = reconstruct_program(p)
        self.assertIsNone(output)
        self.assertIn('lookup', report['failure']['reason'])
        self.assertNotIn('hypothetical_fragment', report)

    def test_fixed_multiple_call_results_keep_arity_and_are_evaluated_once(self):
        p = program([I(1, 6, a=2, k=1), I(2, 4, a=3, s=7), I(3, 93, a=2, b=3),
                     I(4, 53, a=2, b=3)], constants=(PoolRef(1),), pool=(b'lookup',))
        output, report = reconstruct_program(p)
        self.assertIsNone(output)
        fragment = report['hypothetical_fragment']
        self.assertEqual(fragment, 'local call_result_1, call_result_2 = lookup(7)\n'
                         'return call_result_1, call_result_2\n')
        self.assertEqual(fragment.count('lookup(7)'), 1)
        self.assertEqual(report['status'], 'unavailable')
        validate_control_flow(_checked_parse(fragment), 'luau')
        packed = program([I(1, 6, a=2, k=1), I(2, 4, a=3, s=7), I(3, 93, a=2, b=0), I(4, 96)],
                         constants=(PoolRef(1),), pool=(b'lookup',))
        output, report = reconstruct_program(packed)
        self.assertIsNone(output)
        self.assertIn('packed call result arity is not established', report['failure']['reason'])

    def test_inferred_local_does_not_shadow_decoded_global(self):
        p = program([I(1, 5, a=1, k=1), I(2, 0, a=2, b=1), I(3, 6, a=3, k=2),
                     I(4, 0, a=4, b=2), I(5, 93, a=3, b=1), I(6, 96)],
                    constants=(PoolRef(1), PoolRef(2)), pool=(b'hi', b'text_value'))
        out, report = reconstruct_program(p)
        self.assertIsNone(out)
        self.assertEqual(report['status'], 'unavailable')
        out = report['hypothetical_fragment']
        self.assertIn('local text_value_2 = "hi"', out)
        self.assertIn('text_value(text_value_2)', out)
        self.assertNotIn('local text_value = ', out)

    def test_unrepresentable_global_key_is_not_fabricated(self):
        for key in (b'not-an-identifier', b'end', b'\xff'):
            with self.subTest(key=key):
                p = program([I(1, 6, a=1, k=1), I(2, 96)], (PoolRef(1),), (key,))
                out, report = reconstruct_program(p)
                self.assertIsNone(out)
                self.assertIn('free identifier', report['failure']['reason'])
                self.assertEqual(report['failure']['instruction'], 1)

    def test_returns_preserve_nil_and_multiple_values(self):
        p = program([I(1, 1, a=0), I(2, 4, a=1, s=7), I(3, 53, a=0, b=3)])
        out, report = reconstruct_program(p)
        self.assertIsNone(out)
        self.assertEqual(report['hypothetical_fragment'], 'return nil, 7\n')
        self.assertEqual(report['status'], 'unavailable')
        out, report = reconstruct_program(program([I(1, 1, a=0), I(2, 97, a=0)]))
        self.assertIsNone(out)
        self.assertEqual(report['hypothetical_fragment'], 'return nil\n')
        out, report = reconstruct_program(program([I(1, 53, a=0, b=0)]))
        self.assertIsNone(out)
        self.assertIn('packed', report['failure']['reason'])

    def test_cyclic_repeated_declaration_is_not_miscompiled(self):
        code = [I(1, 5, a=1, k=1), I(2, 0, a=2, b=1), I(3, 6, a=3, k=2),
                I(4, 0, a=4, b=2), I(5, 93, a=3, b=2), I(6, 33, target=3)]
        out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'hi', b'print')))
        self.assertIsNone(out)
        self.assertEqual(report['status'], 'unavailable')
        self.assertIn('cyclic', report['failure']['reason'])

    def test_decoded_vault_entry_is_recorded_without_proving_wrapper_invocation(self):
        p = SimpleNamespace(prototypes=(P([I(1, 171)]), P([I(1, 4, a=1, s=5), I(2, 97, a=1)])),
                            pool=(), decoy_writes=(), vault=SimpleNamespace(entry=1))
        output, report = reconstruct_program(p)
        self.assertIsNone(output)
        self.assertEqual(report['decoded_entry_prototype'], 1)
        self.assertIn('invocation unverified', report['decoded_entry_evidence'])
        self.assertEqual(report['hypothetical_fragment'], 'return 5\n')
        self.assertEqual(report['prototype_regions'][0]['status'], 'unsupported')
        self.assertEqual(report['prototype_regions'][1]['status'], 'body_hypothesis')

    def test_parameters_are_report_only_and_captures_not_fabricated(self):
        out, report = reconstruct_program(program([I(1, 97, a=1)], params=1))
        self.assertIsNone(out)
        self.assertEqual(report['hypothetical_fragment'], 'return argument_1\n')
        self.assertEqual(report['names'][0]['register'], 1)
        self.assertIn('original name unknown', report['names'][0]['reason'])
        out, report = reconstruct_program(program([I(1, 96)], upvalues=((0, 1),)))
        self.assertIsNone(out)
        self.assertIn('captured bindings not yet supported', report['failure']['reason'])

    def test_returned_capture_free_closure_retains_parameter(self):
        parent = P([I(1, 58, a=3, k=1), I(2, 97, a=3)], children=(2,))
        child = P([I(1, 97, a=1)], params=1)
        p = SimpleNamespace(prototypes=(parent, child), pool=(), decoy_writes=())
        output, report = reconstruct_program(p)
        self.assertIsNone(output)
        self.assertEqual(report['hypothetical_fragment'], 'return function(parameter_1, ...)\n'
                         '    return parameter_1\nend\n')
        self.assertIn('no captures', ' '.join(report['decisions']))
        validate_control_flow(_checked_parse(report['hypothetical_fragment']), 'luau')

    def test_returned_closure_with_concat_retains_instruction_order(self):
        parent = P([I(1, 58, a=3, k=1), I(2, 97, a=3)], children=(2,))
        child = P([I(1, 5, a=6, k=1), I(2, 0, a=7, b=1), I(3, 104, a=5, b=6, c=7),
                   I(4, 106, a=5, b=5, k=2), I(5, 97, a=5)],
                  params=1, constants=(PoolRef(1), PoolRef(2)))
        obj = SimpleNamespace(prototypes=(parent, child), pool=(b'Hello, ', b'!'), decoy_writes=())
        output, report = reconstruct_program(obj)
        self.assertIsNone(output)
        fragment = report['hypothetical_fragment']
        self.assertIn('return function(parameter_1, ...)', fragment)
        self.assertIn('local concat_value = ("Hello, " .. parameter_1)', fragment)
        self.assertIn('local concat_value_2 = (concat_value .. "!")', fragment)
        self.assertIn('return concat_value_2', fragment)
        validate_control_flow(_checked_parse(fragment), 'luau')

    def test_single_returned_closure_with_mutable_capture_and_parameter(self):
        # Reference shape: local x = 7; return function(v) local old = x;
        # x = v; return old, x end. The decoded fixtures are not executed.
        parent = P([I(1, 4, a=2, s=7), I(2, 58, a=3, k=1), I(3, 97, a=3)], children=(2,))
        child = P([I(1, 8, a=2, b=1), I(2, 9, a=1, b=1), I(3, 8, a=3, b=1),
                   I(4, 53, a=2, b=3)], params=1, upvalues=((0, 2),))
        p = SimpleNamespace(prototypes=(parent, child), pool=(), decoy_writes=())
        output, report = reconstruct_program(p)
        self.assertIsNone(output)
        self.assertEqual(report['status'], 'unavailable')
        fragment = report['prototype_regions'][0]['hypothetical_fragment']
        self.assertEqual(fragment, 'local captured_value = 7\nreturn function(parameter_1, ...)\n'
                         '    local captured_snapshot = captured_value\n'
                         '    captured_value = parameter_1\n'
                         '    local captured_snapshot_2 = captured_value\n'
                         '    return captured_snapshot, captured_snapshot_2\nend\n')
        self.assertIn('child 1 has one parent-register cell', ' '.join(report['decisions']))
        self.assertEqual(report['decoded_cfg']['prototype_relationships'][0]['captures'][0]['index'], 2)
        for target in ('lua51', 'luau'):
            validate_control_flow(_checked_parse(fragment), target)

    def test_returned_closure_refuses_unknown_effects_and_recursive_capture(self):
        for childcode, capture in [([I(1, 171), I(2, 96)], 2), ([I(1, 96)], 3),
                                   ([I(1, 8, a=1, b=2), I(2, 96)], 2)]:
            parent = P([I(1, 4, a=2, s=7), I(2, 58, a=3, k=1), I(3, 97, a=3)], children=(2,))
            child = P(childcode, upvalues=((0, capture),))
            p = SimpleNamespace(prototypes=(parent, child), pool=(), decoy_writes=())
            output, report = reconstruct_program(p)
            self.assertIsNone(output)
            self.assertNotIn('hypothetical_fragment', report)
            self.assertEqual(report['failure']['instruction'], 2)

    def test_capture_free_closure_and_single_packed_result_are_report_only(self):
        parent = P([I(1, 58, a=4, k=1), I(2, 6, a=5, k=1), I(3, 0, a=6, b=4),
                    I(4, 5, a=7, k=2), I(5, 93, a=6, b=0), I(6, 51, a=5, b=0, c=1), I(7, 96)],
                   constants=(PoolRef(1), PoolRef(2)), children=(2,))
        child = P([I(1, 5, a=6, k=1), I(2, 0, a=7, b=1), I(3, 104, a=5, b=6, c=7),
                   I(4, 106, a=5, b=5, k=2), I(5, 97, a=5)],
                  params=1, constants=(PoolRef(3), PoolRef(4)))
        obj = SimpleNamespace(prototypes=(parent, child), pool=(b'print', b'Lua', b'Hello, ', b'!'), decoy_writes=())
        output, report = reconstruct_program(obj)
        self.assertIsNone(output)
        self.assertEqual(report['status'], 'unavailable')
        fragment = report['hypothetical_fragment']
        self.assertLess(fragment.index('local environment_value = print'), fragment.index('closure_value("Lua")'))
        self.assertIn('local packed_value = closure_value("Lua")', fragment)
        self.assertIn('environment_value(packed_value)', fragment)
        validate_control_flow(_checked_parse(fragment), 'lua51')
        validate_control_flow(_checked_parse(fragment), 'luau')

    def test_fixed_packed_arity_preserves_nil_and_zero_results(self):
        # `print(42, closure("Lua"))`: the last expression expands every
        # result; the callee's return count is proven only in this model.
        parent = P([I(1, 58, a=4, k=1), I(2, 6, a=5, k=1), I(3, 4, a=6, s=42),
                    I(4, 0, a=7, b=4), I(5, 5, a=8, k=2), I(6, 93, a=7, b=0),
                    I(7, 51, a=5, b=1, c=1), I(8, 96)],
                   constants=(PoolRef(1), PoolRef(2)), children=(2,))
        for child, expected in (
            (P([I(1, 96)], params=1), 'closure_value("Lua")\nenvironment_value(42)\n'),
            (P([I(1, 1, a=2), I(2, 4, a=3, s=7), I(3, 53, a=2, b=3)], params=1),
             'local packed_value_1, packed_value_2 = closure_value("Lua")\nenvironment_value(42, packed_value_1, packed_value_2)\n'),
        ):
            with self.subTest(child=child):
                obj = SimpleNamespace(prototypes=(parent, child), pool=(b'print', b'Lua'), decoy_writes=())
                output, report = reconstruct_program(obj)
                self.assertIsNone(output)
                self.assertEqual(report['status'], 'unavailable')
                fragment = report['hypothetical_fragment']
                self.assertIn(expected, fragment)
                validate_control_flow(_checked_parse(fragment), 'lua51')
                validate_control_flow(_checked_parse(fragment), 'luau')

    def test_non_returned_closure_refuses_captures_and_unknown_return_arity(self):
        parent = P([I(1, 58, a=4, k=1), I(2, 96)], children=(2,))
        for child in (P([I(1, 97, a=1)], params=1, upvalues=((0, 1),)),
                      P([I(1, 53, a=1, b=0)]), P([I(1, 171), I(2, 97, a=1)])):
            with self.subTest(child=child):
                obj = SimpleNamespace(prototypes=(parent, child), pool=(), decoy_writes=())
                output, report = reconstruct_program(obj)
                self.assertIsNone(output)
                self.assertEqual(report['failure']['instruction'], 1)
                self.assertNotIn('hypothetical_fragment', report)

    def test_independent_prototypes_and_unsupported_prefix(self):
        parent = P([I(1, 5, a=1, k=1), I(2, 0, a=2, b=1), I(3, 6, a=3, k=2),
                    I(4, 0, a=4, b=2), I(5, 93, a=3, b=1), I(6, 58, a=4, k=2), I(7, 96)],
                   constants=(PoolRef(1), PoolRef(2)), children=(2, 3))
        independent = P([I(1, 4, a=1, s=7), I(2, 97, a=1)])
        captured = P([I(1, 8, a=1, b=1), I(2, 97, a=1)], upvalues=((0, 2),))
        p = SimpleNamespace(prototypes=(parent, independent, captured), pool=(b'hi', b'print'), decoy_writes=())
        out, report = reconstruct_program(p)
        self.assertIsNone(out)
        regions = report['prototype_regions']
        self.assertEqual([r['status'] for r in regions], ['unsupported', 'body_hypothesis', 'unsupported'])
        self.assertEqual(regions[1]['hypothetical_fragment'], 'return 7\n')
        self.assertEqual(regions[0]['failure']['instruction'], 6)
        prefix = regions[0]['hypothetical_prefix']
        self.assertIn('print(text_value)', prefix['source'])
        self.assertEqual(prefix['stopped_at'], 6)
        self.assertIn('not a program', prefix['caveat'])
        self.assertIn('captured bindings', regions[2]['failure']['reason'])
        self.assertEqual(report['decoded_cfg']['prototype_relationships'][1]['closure_sites'], [6])

    def test_partial_input_source_mode_never_pretends_lift_is_source(self):
        text = 'prototype_0 = function() return 1 end\n'
        out, diag, report = reconstruct(text, target='luau', input_kind='partial')
        self.assertEqual(report['status'], 'unavailable')
        self.assertIn('unavailable', out)
        self.assertIn('prototype_0', diag)
        self.assertNotIn('prototype_0', out)

    def test_cli_default_report_and_optional_diagnostic(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            inp, out = root / 'input.lua', root / 'output.lua'
            inp.write_text('prototype_0 = function() return 1 end\n')
            main([str(inp), '-o', str(out)])
            report = json.loads(Path(str(out) + '.analysis.json').read_text())
            self.assertEqual(report['mode'], 'source')
            self.assertEqual(report['status'], 'unavailable')
            with self.assertRaises(SystemExit):
                main([str(inp), '-o', str(out)])
            legacy = root / 'legacy.lua'
            with self.assertRaises(SystemExit):
                main([str(inp), '-o', str(legacy), '--mode', 'readable'])
            self.assertFalse(legacy.exists())

    @unittest.skipUnless(os.environ.get('EXF_COMPILER'), 'independent ExFuscator compiler not supplied')
    def test_fixed_packed_arity_against_upstream_compiler_ir_statically(self):
        # The compiler reads only this fixed trusted fixture. Neither the
        # generated VM nor the reconstructed fragment is executed.
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            input_path, output_path = root / 'input.lua', root / 'protected.lua'
            input_path.write_text('local function f(x) return nil,x end\nprint(42,f("Lua"))\n')
            result = subprocess.run([os.environ['EXF_COMPILER'], str(input_path), '--seed', '87312',
                '--preset', 'light', '--no-flatten', '--no-opaque', '--no-deadcode', '--no-proxies',
                '--no-strings', '--no-numbers', '--no-dfm', '-o', str(output_path), '-q'],
                cwd=root, env=dict(os.environ, EXF_DUMP_IR2='1'), capture_output=True,
                text=True, timeout=30, check=True)
            self.assertIn('CALL1 a=7 b=0', result.stderr)
            self.assertIn('CALLM a=5 b=1 c=1', result.stderr)
            self.assertIn('RET a=4 b=3', result.stderr)
            _, _, report = reconstruct(output_path.read_text(), input_kind='vm')
            self.assertEqual(report['status'], 'unavailable')
            fragment = report['hypothetical_fragment']
            self.assertIn('return nil, parameter_1', fragment)
            self.assertIn('local packed_value_1, packed_value_2 = closure_value("Lua")', fragment)
            self.assertIn('environment_value(42, packed_value_1, packed_value_2)', fragment)
            validate_control_flow(_checked_parse(fragment), 'lua51')
            validate_control_flow(_checked_parse(fragment), 'luau')

    @unittest.skipUnless(os.environ.get('EXF_USER_SAMPLE'), 'optional user sample not supplied')
    def test_user_sample_reaches_unknown_guard_without_emitting_source(self):
        text = Path(os.environ['EXF_USER_SAMPLE']).read_text()
        output, _, report = reconstruct(text, target='luau', input_kind='vm')
        self.assertEqual(report['status'], 'unavailable')
        self.assertIn('unavailable', output)
        self.assertEqual(report['failure']['instruction'], 15)
        self.assertIn('unsupported reachable operation 151', report['failure']['reason'])
        prefix = report['hypothetical_prefix']['source']
        self.assertIn('local closure_value = function(parameter_1)', prefix)
        self.assertIn('local environment_value = print', prefix)
        self.assertIn('local packed_value = closure_value("Lua")', prefix)
        self.assertLess(prefix.index('local environment_value = print'), prefix.index('closure_value("Lua")'))
        self.assertIn(15, report['reached_instructions'])
        route = report['wrapper_evidence']['lexical_entry_route']
        self.assertEqual((route['loader'], route['factory'], route['runner']), ('cs', 'ct', 'cv'))
        self.assertFalse(route['outer_call_returns_result'])
        self.assertEqual(report['wrapper_evidence']['candidate_counts']['resolver'], 1)
        self.assertEqual(report['wrapper_evidence']['resolver_candidates'][0]['pin_table'], 'ep')
        self.assertEqual(report['wrapper_evidence']['print_pin_candidates'][0]['environment'], 'as')
        self.assertEqual(report['wrapper_evidence']['print_pin_candidates'][0]['pin_table'], 'ep')
        observations = report['guarded_handler_evidence']['observations']
        guard = next(x for x in observations if x['prototype'] == 0 and x['instruction'] == 15)
        self.assertEqual((guard['guard_left'], guard['guard_right']), (55762904, 37428343))
        self.assertFalse(guard['guard_taken'])
        self.assertEqual((guard['copy_destination'], guard['copy_source']), (14, 14))
        self.assertIn('remains unresolved', guard['caveat'])
        self.assertNotIn('hypothetical_fragment', report)
        validate_control_flow(_checked_parse(prefix), 'luau')

    @unittest.skipUnless(os.environ.get('EXF_DECOMPILER_SAMPLE'), 'optional public sample not supplied')
    def test_actual_public_sample_statically(self):
        text = Path(os.environ['EXF_DECOMPILER_SAMPLE']).read_text()
        output, diag, report = reconstruct(text, target='luau', input_kind='vm')
        self.assertEqual(report['status'], 'unavailable')
        self.assertIn('unavailable', output)
        self.assertIn('wrapper entry and environment binding', report['failure']['reason'])
        output = report['hypothetical_fragment']
        # Compare shape and literal bytes against the upstream input.lua kept
        # beside out.lua at the pinned revision. Pairing and equivalence are
        # not established merely by this structural comparison.
        reference = Path(__file__).parent / 'tests/fixtures/exfuscator_out_original.lua'
        def shape(source):
            statements = _checked_parse(source).body.body
            self.assertEqual(len(statements), 3)
            init, branch, final = statements
            self.assertIsInstance(init, N.LocalAssign)
            self.assertIsInstance(branch, N.If)
            self.assertIsInstance(branch.test, N.EqToOp)
            variable = init.targets[0].id
            condition = branch.test.left
            self.assertIsInstance(condition, N.Call)
            self.assertEqual(condition.args[0].id, variable)
            self.assertEqual(final.args[0].id, variable)
            return (init.values[0].s, condition.func.id, branch.test.right.s,
                    branch.body.body[0].func.id, branch.body.body[0].args[0].s,
                    branch.orelse.body[0].func.id, branch.orelse.body[0].args[0].s,
                    final.func.id)
        self.assertEqual(shape(reference.read_text()), shape(output))
        self.assertIn('local text_value = "hi"', output)
        self.assertIn('if print(text_value) == "helo" then', output)
        self.assertGreater(output.index('"hello did u got the branchss"'), output.index('else'))
        self.assertLess(output.index('"hhmmhmhm"'), output.index('else'))
        self.assertEqual(output.count('print(text_value)'), 2)
        self.assertNotIn('function(environment)', output)
        self.assertIn('binding identity unverified', report['environment'])
        self.assertTrue(any(x['name'] == 'print' and x['instruction'] == 24 for x in report['global_references']))
        self.assertNotIn('UNRESOLVED', output)
        self.assertNotIn('prototype_', output)
        self.assertNotIn('goto', output)
        self.assertNotIn('::', output)
        self.assertEqual([x['instruction'] for x in report['decoded_cfg']['unresolved_instructions'] if x['canonical'] >= 114],
                         [61, 64, 67, 70, 73])
        self.assertIn('UNRESOLVED_INSTRUCTION(171, 61)', diag)
        validate_control_flow(_checked_parse(output), 'luau')


if __name__ == '__main__':
    unittest.main()
