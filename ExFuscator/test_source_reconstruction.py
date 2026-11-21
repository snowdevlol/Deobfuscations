"""Static-only decoded instruction reconstruction regressions; never execute Lua."""
import json
import os
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest

from cleanup import _checked_parse, validate_control_flow
from decompiler import main, reconstruct
from source_reconstruction import Branch, Call, Local, _join, reconstruct_program
from vm_constants import PoolRef
from vm_instructions import DecodedPrototype, Instruction, decode


def I(pc, op, a=0, b=0, c=0, s=0, k=0, target=None):
    return Instruction(pc, op, op + 1, a, b, c, s, k, target)


def P(code, constants=(), flat=(), params=0, children=(), upvalues=(), regbase=0):
    return DecodedPrototype((params, 1, regbase, 0, 32, len(constants), len(upvalues), len(code), len(flat)),
                            upvalues, constants, children, tuple(code), tuple(flat))


def program(code, constants=(), pool=(), flat=(), **kwargs):
    return SimpleNamespace(prototypes=(P(code, constants, flat, **kwargs),), pool=tuple(pool), decoy_writes=())


def multi_program(prototypes, pool=()):
    return SimpleNamespace(prototypes=tuple(prototypes), pool=tuple(pool), decoy_writes=())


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
        expected = '''return function(environment)
    local text_value = "hi"
    local call_result = environment.print(text_value)
    if call_result ~= "helo" then
        environment.print("hello did u got the branchss")
    else
        environment.print("hhmmhmhm")
    end
    environment.print(text_value)
end
'''
        for target in ('lua51', 'lua52', 'lua53', 'lua54', 'luau'):
            with self.subTest(target=target):
                output, report = reconstruct_program(branch_program(), target)
                self.assertEqual(output, expected)
                self.assertEqual(report['status'], 'partial_model_reconstructed')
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
                 [I(1, 6, a=1, k=1), I(2, 0, a=2, b=1), I(3, 96)],
                 [I(1, 6, a=1, k=1), I(2, 4, a=2, s=1), I(3, 97, a=2)])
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

    def test_cyclic_repeated_declaration_is_not_miscompiled(self):
        code = [I(1, 5, a=1, k=1), I(2, 0, a=2, b=1), I(3, 6, a=3, k=2),
                I(4, 0, a=4, b=2), I(5, 93, a=3, b=2), I(6, 33, target=3)]
        out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'hi', b'print')))
        self.assertIsNone(out)
        self.assertEqual(report['status'], 'unavailable')
        self.assertIn('cyclic', report['failure']['reason'])

    def test_parameters_and_captures_refused_not_invented(self):
        for options in ({'params': 1}, {'upvalues': ((0, 1),)}):
            out, report = reconstruct_program(program([I(1, 96)], **options))
            self.assertIsNone(out)
            self.assertIn('not yet supported', report['failure']['reason'])

    def test_capture_free_leaf_closure_is_rendered_from_child_metadata(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        child = P([I(1, 5, a=1, k=1), I(2, 97, a=1)], constants=(PoolRef(1),), params=1)
        out, report = reconstruct_program(multi_program((parent, child), (b'child-result',)), 'lua52')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('function(arg1) return "child-result" end', out)
        self.assertIn('leaf closure', ' '.join(report['decisions']))
        validate_control_flow(_checked_parse(out), 'lua52')

    def test_leaf_parameters_and_concat_preserve_order_and_closure_identity(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 0, a=2, b=1), I(3, 97, a=2)], children=(2,))
        child = P([I(1, 5, a=6, k=1), I(2, 0, a=7, b=4),
                   I(3, 17, a=5, b=6, c=7), I(4, 106, a=5, b=5, k=2),
                   I(5, 97, a=5), I(6, 171)], constants=(PoolRef(1), PoolRef(2)),
                  params=1, regbase=3)
        out, report = reconstruct_program(multi_program((parent, child), (b'Hello, ', b'!')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local closure_1 = function(arg1)', out)
        self.assertIn('local concat_3 = ("Hello, " .. arg1); local concat_4 = (concat_3 .. "!"); return concat_4', out)
        self.assertEqual(out.count('function(arg1)'), 1)
        self.assertIn('return closure_1', out)
        self.assertNotIn({'prototype': 1, 'pc': 3}, report['excluded_instructions'])
        self.assertIn({'prototype': 1, 'pc': 6}, report['excluded_instructions'])
        validate_control_flow(_checked_parse(out), 'luau')

    def test_leaf_concat_not_elided_when_result_overwritten(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        child = P([I(1, 104, a=2, b=1, c=1), I(2, 0, a=2, b=1), I(3, 97, a=2)], params=1)
        out, report = reconstruct_program(multi_program((parent, child)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local concat_1 = (arg1 .. arg1); return arg1', out)
        validate_control_flow(_checked_parse(out), 'lua52')

    def test_leaf_unknown_register_and_bad_layout_remain_unavailable(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        for child in (P([I(1, 0, a=2, b=5), I(2, 97, a=2)], params=1, regbase=3),
                      P([I(1, 97, a=1)], params=1, regbase=255),
                      P([I(1, 104, a=1, b=1, c=2), I(2, 97, a=1)], params=1)):
            out, report = reconstruct_program(multi_program((parent, child)))
            self.assertIsNone(out)
            self.assertEqual(report['status'], 'unavailable')
            self.assertIn('closure', report['failure']['reason'])

    def test_known_leaf_packed_results_and_callm_are_emitted_in_order(self):
        # Under the decoded model the environment lookup precedes the closure
        # call, whose concat may itself throw or run a metamethod.
        for terminator, expected in ((I(2, 97, a=1), 'environment_value_4(packed_result_4)'),
                                     (I(2, 96), 'environment_value_4()')):
            parent = P([I(1, 58, a=1, k=1), I(2, 6, a=3, k=1),
                        I(3, 5, a=2, k=2), I(4, 93, a=1, b=0),
                        I(5, 0, a=4, b=1), I(6, 51, a=3, b=0, c=1), I(7, 96)],
                       constants=(PoolRef(1), PoolRef(2)), children=(2,))
            child = P([I(1, 104, a=1, b=1, c=1), terminator], params=1)
            out, report = reconstruct_program(multi_program((parent, child), (b'print', b'x')))
            self.assertEqual(report['status'], 'partial_model_reconstructed')
            self.assertLess(out.index('local environment_value_4 = environment.print'), out.index('closure_1("x")'))
            self.assertIn(expected, out)
            self.assertEqual(out.count('closure_1("x")'), 1)
            validate_control_flow(_checked_parse(out), 'lua52')

    def test_packed_nil_keeps_arity_and_fixed_arguments(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 6, a=4, k=1),
                    I(3, 1, a=2), I(4, 93, a=1, b=0),
                    I(5, 5, a=5, k=2), I(6, 0, a=6, b=1),
                    I(7, 51, a=4, b=1, c=1), I(8, 96)],
                   constants=(PoolRef(1), PoolRef(2)), children=(2,))
        child = P([I(1, 97, a=1)], params=1)
        out, report = reconstruct_program(multi_program((parent, child), (b'print', b'fixed')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local packed_result_4 = closure_1(nil)', out)
        self.assertIn('environment_value_4("fixed", packed_result_4)', out)
        validate_control_flow(_checked_parse(out), 'lua52')

    def test_unknown_arity_and_invalid_packed_use_stay_unavailable(self):
        cases = [
            program([I(1, 6, a=1, k=1), I(2, 5, a=2, k=2), I(3, 93, a=1, b=0), I(4, 96)],
                    (PoolRef(1), PoolRef(2)), (b'print', b'x')),
            multi_program((P([I(1, 58, a=1, k=1), I(2, 1, a=2), I(3, 93, a=1, b=0), I(4, 97, a=1)], children=(2,)),
                           P([I(1, 97, a=1)], params=1))),
            multi_program((P([I(1, 58, a=1, k=1), I(2, 1, a=2), I(3, 93, a=1, b=0),
                              I(4, 41, a=1, target=6), I(5, 96), I(6, 96)], children=(2,)),
                           P([I(1, 97, a=1)], params=1))),
        ]
        for case in cases:
            out, report = reconstruct_program(case)
            self.assertIsNone(out)
            self.assertEqual(report['status'], 'unavailable')
            self.assertRegex(report['failure']['reason'], 'packed|arity')

    def test_division_and_comparison_specialize_only_exact_integer_operands(self):
        code = [I(1, 4, a=1, s=200), I(2, 4, a=2, s=200), I(3, 21, a=2, b=2, c=1),
                I(4, 38, a=2, b=1, target=6), I(5, 96), I(6, 171)]
        out, report = reconstruct_program(program(code))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local division_3 = 200 / 200', out)
        self.assertIn(6, report['excluded_instructions'])
        validate_control_flow(_checked_parse(out), 'lua52')
        for denominator in (0, 3):
            bad = [I(1, 4, a=1, s=denominator), I(2, 4, a=2, s=200), I(3, 21, a=2, b=2, c=1), I(4, 96)]
            result, details = reconstruct_program(program(bad))
            self.assertIsNone(result)
            self.assertIn('division', details['failure']['reason'])

    def test_child_failure_reports_child_pc_and_prototype(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 96)], children=(2,))
        child = P([I(1, 151), I(2, 96)])
        source, report = reconstruct_program(multi_program((parent, child)))
        self.assertIsNone(source)
        self.assertEqual(report['reconstruction_failure'], {'stage': 'RECONSTRUCTION', 'prototype': 1, 'instruction': 1})

    def test_closure_with_capture_is_rejected_without_guessing_cells(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        child = P([I(1, 97, a=1)], upvalues=((0, 1),))
        out, report = reconstruct_program(multi_program((parent, child)))
        self.assertIsNone(out)
        self.assertIn('captures/upvalues', report['failure']['reason'])

    def test_attached_multi_prototype_sample_is_static_and_remains_unavailable(self):
        fixture = Path(__file__).parent / 'tests' / 'fixtures' / 'exfuscator_multi_closure.vm.lua'
        output, diagnostic, report = reconstruct(fixture.read_text(encoding='utf8'), target='lua52', input_kind='vm')
        self.assertEqual(report['status'], 'unavailable')
        self.assertEqual(len(report['prototypes']), 2)
        self.assertEqual(report['prototypes'][0]['children'], [2, 3])
        unresolved = report['decoded_cfg']['unresolved_instructions']
        entry = next(x for x in unresolved if x['prototype'] == 0 and x['instruction'] == 15)
        self.assertEqual((entry['canonical'], entry['opid']), (151, 162))
        observation = entry['guarded_handler_observation']
        self.assertEqual((observation['guard_left'], observation['guard_right']), (55762904, 37428343))
        self.assertFalse(observation['guard_taken'])
        self.assertEqual((observation['copy_destination'], observation['copy_source']), (14, 14))
        self.assertIn('remains unresolved', observation['caveat'])
        self.assertTrue(entry['unknown_successors'])
        self.assertEqual(report['failure'], {'reason': 'unsupported reachable operation 151', 'instruction': 15})
        self.assertEqual(report['reconstruction_failure'], {'stage': 'RECONSTRUCTION', 'prototype': 0, 'instruction': 15})
        chain = report['decoded_cfg']['guarded_handler_dispatch_chain']
        self.assertEqual((chain['status'], chain['precondition'], chain['same_key_fill_loop_count']), ('UNRESOLVED', 3, 2))
        self.assertTrue(chain['decoder_slot8_from_fill_table'])
        self.assertTrue(chain['slot8_called_with_instruction'])
        self.assertIn(6, report['reached_instructions'])
        self.assertIn(15, report['reached_instructions'])
        self.assertIn('CALL1 packed arity derived', ' '.join(report['decisions']))
        self.assertIn('rendered capture-free leaf closure', ' '.join(report['decisions']))
        self.assertIn('UNRESOLVED_INSTRUCTION(151, 15)', diagnostic)
        self.assertIn('Source reconstruction unavailable', output)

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

    @unittest.skipUnless(os.environ.get('EXF_DECOMPILER_SAMPLE'), 'optional public sample not supplied')
    def test_actual_public_sample_statically(self):
        text = Path(os.environ['EXF_DECOMPILER_SAMPLE']).read_text()
        output, diag, report = reconstruct(text, target='luau', input_kind='vm')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local text_value = "hi"', output)
        self.assertIn('local call_result = environment.print(text_value)', output)
        self.assertIn('if call_result ~= "helo" then', output)
        self.assertLess(output.index('"hello did u got the branchss"'), output.index('else'))
        self.assertGreater(output.index('"hhmmhmhm"'), output.index('else'))
        self.assertEqual(output.count('environment.print(text_value)'), 2)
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
