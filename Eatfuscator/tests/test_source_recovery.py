# SPDX-License-Identifier: AGPL-3.0-only
import base64
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import inner_image
import source_recovery as recover
import luac_inspect


def ins(pos, name, a=0, b=0, c=0, d=0):
    return {'position': pos, 'candidate_name': name, 'a': a, 'b': b, 'c': c,
            'combined_signed_d': d, 'opcode': 1, 'word': '00000000'}


def string(value):
    return {'kind': 'string', 'candidate_base64': base64.b64encode(value).decode('ascii')}


def number(value):
    return {'kind': 'number', 'candidate_base64': base64.b64encode(str(value).encode()).decode('ascii')}


def root(code, constants):
    return [{'index': 0, 'constants': constants, 'instruction_candidates': code}]


class ClosureOperationTests(unittest.TestCase):
    """Operations a child closure performs that were previously root-only."""

    def _child(self, code, constants=()):
        top = {'index': 0, 'children': [1], 'constants': (),
               'instruction_candidates': [ins(1, 'CLOSURE', a=1), ins(2, 'RETURN', a=1, b=2)]}
        child = {'index': 1, 'parameters': 2, 'vararg': False, 'upvalues': [],
                 'children': [], 'constants': list(constants), 'instruction_candidates': code}
        return [top, child]

    def test_child_table_read_is_kept_as_an_ordered_statement(self):
        out = recover.render(self._child(
            [ins(1, 'NEWTABLE', a=3), ins(2, 'GETTABLEC', a=4, b=3, c=0),
             ins(3, 'RETURN', a=4, b=2)], [string(b'k')]))
        # The read can raise on a nil base or run __index, so it must not be
        # folded into the return expression.
        lines = [line.strip() for line in out.splitlines()]
        reads = [line for line in lines if ')["k"]' in line]
        self.assertEqual(len(reads), 1, out)
        # The read is bound to its own local, then returned: not folded.
        self.assertTrue(reads[0].startswith('local '), out)
        target = reads[0].split(' = ')[0].replace('local ', '').strip()
        self.assertIn('return ' + target, out)

    def test_child_table_write_and_global_lookup(self):
        out = recover.render(self._child(
            [ins(1, 'NEWTABLE', a=3), ins(2, 'LOADK', a=4, b=0),
             ins(3, 'SETTABLEC', a=3, b=4, c=1), ins(4, 'GETGLOBAL', a=5, d=2),
             ins(5, 'RETURN', a=5, b=2)], [string(b'v'), string(b'k'), string(b'print')]))
        self.assertIn('(v1)["k"] = "v"', out)
        # The global lookup is rendered as the plain stock-Lua name.
        self.assertIn('return print', out)

    def test_child_method_lookup_reads_the_receiver_before_overwriting_it(self):
        out = recover.render(self._child(
            [ins(1, 'SELF', a=3, b=1, c=2), ins(2, 'RETURN', a=3, b=2)], []))
        # SELF writes the receiver to a+1 and the method to a; the lookup must
        # be emitted before either register is rewritten.
        self.assertIn('local v1 = (arg1)', out)
        self.assertIn('return v1', out)

    def test_child_open_result_list_is_packed_without_dropping_nil(self):
        out = recover.render(self._child(
            [ins(1, 'CALL', a=1, b=2, c=0), ins(2, 'RETURN', b=1)], []))
        # An open result list cannot become a single variable: the count is
        # captured explicitly so a returned nil is preserved.
        self.assertIn('.n = #r', out)
        self.assertIn('for i = 1, #r do', out)

    def test_child_still_refuses_unknown_result_arity(self):
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(self._child(
                [ins(1, 'CALL', a=1, b=2, c=3), ins(2, 'RETURN', b=1)], []))


class CorpusOutputValidityTests(unittest.TestCase):
    """Whatever the strict path does emit must be syntactically valid Lua.

    A recovered candidate that does not parse is worse than a refusal: it looks
    like a result. This checks every sample that currently produces output.
    """

    def test_every_recovered_sample_parses_as_lua(self):
        try:
            from lupa import lua52
        except ImportError:
            self.skipTest('lupa is not installed')
        runtime = lua52.LuaRuntime()
        manifest = json.loads((ROOT / 'samples' / 'manifest.json').read_text(encoding='utf8'))
        checked = 0
        for sample in manifest['samples']:
            path = ROOT / 'samples' / sample['file']
            if not path.exists():
                self.skipTest('shipped samples are absent in this checkout')
            result = subprocess.run(
                [sys.executable, str(ROOT / 'inner_image.py'), str(path), '--source',
                 '--seed', str(sample['seed']),
                 '--layout', ','.join(map(str, sample['oracle_field_layout']))],
                capture_output=True, text=True, timeout=600)
            if result.returncode != 0:
                continue
            checked += 1
            with self.subTest(sample=sample['file']):
                try:
                    self.assertIsNotNone(runtime.compile(result.stdout))
                except Exception as error:  # lupa raises its own LuaError
                    self.fail('%s produced source that does not parse: %s\n%s'
                              % (sample['file'], error, result.stdout[:800]))
        self.assertGreater(checked, 0, 'expected at least one recovered sample')


class CorpusRecoveryRateTests(unittest.TestCase):
    """Pins the measured recovery rate on the shipped ground-truth corpus.

    This is a regression guard, not a claim of coverage. It fails when the
    number changes so that any change is a deliberate, reviewed one.
    """

    MEASURED = 1  # recovered samples out of the corpus, on 2026-11

    def test_ground_truth_corpus_recovery_rate_is_pinned(self):
        manifest = json.loads((ROOT / 'samples' / 'manifest.json').read_text(encoding='utf8'))
        recovered, refused = [], []
        for sample in manifest['samples']:
            path = ROOT / 'samples' / sample['file']
            if not path.exists():
                self.skipTest('shipped samples are absent in this checkout')
            result = subprocess.run(
                [sys.executable, str(ROOT / 'inner_image.py'), str(path), '--source',
                 '--seed', str(sample['seed']),
                 '--layout', ','.join(map(str, sample['oracle_field_layout']))],
                capture_output=True, text=True, timeout=600)
            (recovered if result.returncode == 0 else refused).append(sample['file'])
        self.assertEqual(len(recovered), self.MEASURED,
                         'recovery rate changed: recovered=%r refused=%r' % (recovered, refused))

    def test_refusals_are_located_at_a_known_opcode(self):
        # Every refusal must name a prototype and a candidate position, so a
        # refusal can be acted on rather than reported as a bare failure.
        manifest = json.loads((ROOT / 'samples' / 'manifest.json').read_text(encoding='utf8'))
        checked = 0
        for sample in manifest['samples']:
            path = ROOT / 'samples' / sample['file']
            if not path.exists():
                self.skipTest('shipped samples are absent in this checkout')
            result = subprocess.run(
                [sys.executable, str(ROOT / 'inner_image.py'), str(path), '--source',
                 '--seed', str(sample['seed']),
                 '--layout', ','.join(map(str, sample['oracle_field_layout']))],
                capture_output=True, text=True, timeout=600)
            if result.returncode == 0:
                continue
            checked += 1
            self.assertRegex(result.stderr.strip(), r'prototype \d+|unsupported or variadic',
                             'refusal without a location: %s' % sample['file'])
        self.assertGreater(checked, 0, 'expected at least one refusal in the corpus')


class RefusalLocationTests(unittest.TestCase):
    """A refusal must stay a refusal while reporting where it stopped."""

    def test_root_unknown_branch_reports_position(self):
        # The second operand register is never written, so the symbolic branch
        # cannot be resolved without guessing.
        code = [ins(1, 'LOADK', a=1, d=0), ins(2, 'EQ', a=0, b=1, c=2), ins(3, 'RETURN', a=1, b=2)]
        with self.assertRaises(inner_image.InvalidImage) as caught:
            recover.render(root(code, [number(1)]))
        self.assertEqual(caught.exception.position, 2)
        self.assertEqual(caught.exception.prototype, 0)
        self.assertIn('refuses unknown instructions or branches', str(caught.exception))

    def test_closure_refusal_reports_child_prototype_and_position(self):
        child_code = [ins(1, 'LOADK', a=1, d=0), ins(2, 'SETGLOBAL', a=1, d=0), ins(3, 'RETURN', b=1)]
        parent = {'index': 0, 'constants': [string(b'x')], 'children': [1],
                  'instruction_candidates': [ins(1, 'CLOSURE', a=1, d=0), ins(2, 'RETURN', a=1, b=2)]}
        child = {'index': 1, 'constants': [string(b'x')], 'children': [], 'upvalues': [], 'parameters': 0,
                 'vararg': False, 'instruction_candidates': child_code}
        with self.assertRaises(inner_image.InvalidImage) as caught:
            recover.render([parent, child])
        self.assertEqual(caught.exception.prototype, 1)
        self.assertEqual(caught.exception.position, 2)
        self.assertIn('refuses nontrivial closure', str(caught.exception))

    def test_refusal_location_is_never_a_partial_result(self):
        # render() still raises; nothing is returned that could be mistaken for
        # a recovered candidate.
        code = [ins(1, 'ADD', a=1, b=1, c=1)]
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(code, []))


class SourceRecoveryTests(unittest.TestCase):
    def test_real_escapes_candidate_is_clean_and_root_only(self):
        report = json.loads((ROOT/'samples/analysis/sample_escapes.analysis.json').read_text())
        result = recover.render(report['structure']['prototypes'])
        expected = (ROOT/'samples/analysis/sample_escapes.source-candidate.txt').read_text()
        self.assertEqual(result, expected)
        self.assertIn('local value_1 = "abcd"\nprint(#value_1, value_1)', result)
        self.assertIn('global_4(#value_3, method_5(value_3, value_6, #value_3))', result)
        self.assertIn('print(("a" .. "b"), "xy")', result)
        self.assertNotIn('function prototype_', result)
        self.assertNotIn('UNLIFTED', result)
        self.assertNotIn('r[', result)
        self.assertFalse(any(line.lstrip().startswith('--') for line in result.splitlines()))

    def test_lua_global_lookup_order_and_shadow_avoidance(self):
        constants = [string(b'value_1'), string(b'a'), string(b'print')]
        code = [ins(1, 'LOADK', a=1, d=1), ins(2, 'MOVE', a=2, b=1), ins(3, 'MOVE', a=3, b=1),
                ins(4, 'GETGLOBAL', a=4, d=0), ins(5, 'GETGLOBAL', a=5, d=2),
                ins(6, 'CALL', a=5, b=1, c=1), ins(7, 'RETURN', b=1)]
        out = recover.render(root(code, constants))
        self.assertNotIn('local value_1 =', out)
        self.assertIn('local value_2 = "a"', out)
        self.assertIn('local global_3 = value_1', out)
        self.assertIn('print()', out)
        self.assertLess(out.index('= value_1'), out.index('print()'))

    def test_global_lookup_used_as_function_and_argument_is_evaluated_once(self):
        constants = [string(b'print')]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'MOVE', a=2, b=1),
                ins(3, 'CALL', a=1, b=2, c=1), ins(4, 'RETURN', b=1)]
        result = recover.render(root(code, constants))
        self.assertEqual(result, 'local global_1 = print\nglobal_1(global_1)\nreturn\n')

    def test_global_lookup_is_not_lost_when_overwritten(self):
        constants = [string(b'print'), string(b'abc')]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'LOADK', a=1, d=1), ins(3, 'RETURN', b=1)]
        result = recover.render(root(code, constants))
        self.assertIn('= print', result)
        self.assertLess(result.index('= print'), result.index('return'))

    def test_rejects_unknown_control_registers_and_globals(self):
        constants = [string(b'a.b'), string(b'goto')]
        bad_programs = [
            [ins(1, None)], [ins(1, 'EQ'), ins(2, 'RETURN', b=1)],
            [ins(1, 'JMP', d=-1)], [ins(1, 'JMP', d=5)],
            [ins(1, 'MOVE', a=1, b=2), ins(2, 'RETURN', b=1)],
            [ins(1, 'GETGLOBAL', d=0), ins(2, 'RETURN', b=1)],
            [ins(1, 'GETGLOBAL', d=1), ins(2, 'RETURN', b=1)],
            [ins(1, 'CLOSURE'), ins(2, 'RETURN', b=1)],
            [ins(1, 'RETURN', b=0)],
        ]
        for code in bad_programs:
            with self.subTest(code=code), self.assertRaises(inner_image.InvalidImage):
                recover.render(root(code, constants))

    def test_constant_comparisons_choose_correct_successor(self):
        constants = [number(2), number(3), string(b'skip'), string(b'fallthrough')]
        for name, comparison in [('EQ', False), ('NE', True), ('LT', True),
                                 ('LE', True), ('GT', False), ('GE', False)]:
            for flag in (0, 1):
                code = [ins(1, 'LOADK', a=0, d=0), ins(2, 'LOADK', a=1, d=1),
                        ins(3, name, a=flag, b=0, c=1), ins(4, 'JMP', d=2),
                        ins(5, 'LOADK', a=2, d=2), ins(6, 'RETURN', a=2, b=2),
                        ins(7, 'LOADK', a=2, d=3), ins(8, 'RETURN', a=2, b=2)]
                with self.subTest(name=name, flag=flag):
                    result = recover.render(root(code, constants))
                    self.assertIn('return "skip"' if int(comparison) != flag else 'return "fallthrough"', result)
        # A global lookup overwriting the register invalidates its value.
        code = [ins(1, 'LOADK', a=1, d=0), ins(2, 'GETGLOBAL', a=1, d=2),
                ins(3, 'TEST', a=1), ins(4, 'RETURN', b=1), ins(5, 'RETURN', b=1)]
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(code, constants))

    def test_constant_test_uses_lua_truthiness(self):
        for name, falsey in [('nil', True), ('false', True), ('true', False), ('zero', False)]:
            for flag in (0, 1):
                constants = [number(0), string(b'skip'), string(b'fallthrough')]
                load = (ins(1, 'LOADNIL', a=0) if name == 'nil' else
                        ins(1, 'LOADK', a=0, d=0) if name == 'zero' else
                        ins(1, 'LOADBOOL', a=0, b=int(name == 'true')))
                code = [load, ins(2, 'TEST', a=0, c=flag), ins(3, 'JMP', d=2),
                        ins(4, 'LOADK', a=1, d=1), ins(5, 'RETURN', a=1, b=2),
                        ins(6, 'LOADK', a=1, d=2), ins(7, 'RETURN', a=1, b=2)]
                with self.subTest(name=name, flag=flag):
                    self.assertIn('return "skip"' if int(falsey) == flag else 'return "fallthrough"',
                                  recover.render(root(code, constants)))

    def test_pure_closures_preserve_parameters_returns_and_identity(self):
        top = {'index': 0, 'children': [1], 'constants': [], 'instruction_candidates': [
            ins(1, 'CLOSURE', a=1, d=0), ins(2, 'CLOSURE', a=2, d=0),
            ins(3, 'RETURN', a=1, b=3)]}
        child = {'index': 1, 'parameters': 2, 'vararg': False, 'upvalues': [], 'children': [],
                 'constants': [], 'instruction_candidates': [ins(1, 'RETURN', a=1, b=3)]}
        text = recover.render([top, child])
        self.assertEqual(text, 'local closure_1 = function(arg1, arg2)\n  return arg1, arg2\nend\n'
                         'local closure_2 = function(arg1, arg2)\n  return arg1, arg2\nend\n'
                         'return closure_1, closure_2\n')
        for change in ({'upvalues': [[1, 0]]}, {'vararg': True}, {'parameters': 17},
                       {'instruction_candidates': [ins(1, 'GETGLOBAL', d=0), ins(2, 'RETURN', b=1)]},
                       {'instruction_candidates': [ins(1, 'RETURN', a=3, b=2)]}):
            with self.subTest(change=change), self.assertRaises(inner_image.InvalidImage):
                recover.render([top, {**child, **change}])
        for invalid in (-1, 1, 2):
            broken = {**top, 'instruction_candidates': [ins(1, 'CLOSURE', a=1, d=invalid), ins(2, 'RETURN', b=1)]}
            with self.subTest(child=invalid), self.assertRaises(inner_image.InvalidImage):
                recover.render([broken, child])

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic closure test')
    def test_synthetic_pure_closure_runtime(self):
        top = {'index': 0, 'children': [1], 'constants': [], 'instruction_candidates': [
            ins(1, 'CLOSURE', a=1, d=0), ins(2, 'CLOSURE', a=2, d=0), ins(3, 'RETURN', a=1, b=3)]}
        child = {'index': 1, 'parameters': 2, 'vararg': False, 'upvalues': [], 'children': [],
                 'constants': [], 'instruction_candidates': [ins(1, 'RETURN', a=1, b=3)]}
        candidate = recover.render([top, child])
        wrapper = '''local function build()\n%s\nend
local a, b = build()
local function report(...) print(select('#', ...), ...) end
print(a ~= b)
report(a(7))
report(a(7, nil))
report(a(7, false, 42))
'''
        expected = 'return function(x,y) return x,y end, function(x,y) return x,y end'
        def run(body):
            return subprocess.run([os.environ['LUA51'], '-'], input=wrapper % body,
                                  text=True, capture_output=True, check=True, timeout=10).stdout
        self.assertEqual(run(expected), run(candidate))

    def test_snapshot_capture_validation_and_register_barrier(self):
        top = {'index': 0, 'children': [1], 'constants': [number(7), number(9)],
               'instruction_candidates': [ins(1, 'LOADK', a=1, d=0),
                   ins(2, 'CLOSURE', a=2, d=0), ins(3, 'LOADK', a=1, d=1),
                   ins(4, 'RETURN', a=1, b=3)]}
        child = {'index': 1, 'parameters': 0, 'vararg': False, 'upvalues': [[3, 1]],
                 'children': [], 'constants': [], 'instruction_candidates': [
                     ins(1, 'GETUPVALV', a=1, b=0), ins(2, 'RETURN', a=1, b=2)]}
        text = recover.render([top, child])
        self.assertIn('local capture_', text)
        self.assertIn('function()\n  return capture_', text)
        self.assertIsNone(recover._access(ins(1, 'CLOSURE', a=2)))
        self.assertFalse(recover._safe_after_dynamic(top['instruction_candidates'], 1, 1))
        for change in ({'upvalues': [[1, 1]]}, {'upvalues': [[2, 1]]}, {'upvalues': [[4, 1]]},
                       {'upvalues': [[3, 255]]}, {'upvalues': [[3, 1]] * 61}, {'upvalues': [[3, 1]] * 65},
                       {'instruction_candidates': [ins(1, 'GETUPVALV', a=1, b=1), ins(2, 'RETURN', a=1, b=2)]},
                       {'instruction_candidates': [ins(1, 'GETUPVAL', a=1), ins(2, 'RETURN', a=1, b=2)]},
                       {'instruction_candidates': [ins(1, 'SETUPVAL', a=1), ins(2, 'RETURN', b=1)]}):
            with self.subTest(change=change), self.assertRaises(inner_image.InvalidImage):
                recover.render([top, {**child, **change}])

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic closure test')
    def test_snapshot_capture_survives_register_reuse(self):
        top = {'index': 0, 'children': [1], 'constants': [number(7), number(9)],
               'instruction_candidates': [ins(1, 'LOADK', a=1, d=0),
                   ins(2, 'CLOSURE', a=2, d=0), ins(3, 'LOADK', a=1, d=1),
                   ins(4, 'RETURN', a=1, b=3)]}
        child = {'index': 1, 'parameters': 0, 'vararg': False, 'upvalues': [[3, 1]],
                 'children': [], 'constants': [], 'instruction_candidates': [
                     ins(1, 'GETUPVALV', a=1, b=0), ins(2, 'RETURN', a=1, b=2)]}
        wrapper = 'local function build()\n%s\nend\nlocal x, f = build()\nprint(x, f())\n'
        result = subprocess.run([os.environ['LUA51'], '-'], input=wrapper % recover.render([top, child]),
                                text=True, capture_output=True, check=True, timeout=10)
        self.assertEqual(result.stdout, '9\t7\n')

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic cell test')
    def test_shared_cell_capture_reads_current_value_and_prevents_escape(self):
        top = {'index': 0, 'children': [1], 'constants': [number(7), number(9)],
               'instruction_candidates': [ins(1, 'LOADK', a=1, d=0), ins(2, 'BOX', a=1),
                   ins(3, 'MOVE', a=4, b=1), ins(4, 'CLOSURE', a=2, d=0),
                   ins(5, 'CLOSURE', a=3, d=0), ins(6, 'LOADK', a=5, d=1),
                   ins(7, 'BOXSET', a=4, b=5), ins(8, 'BOXGET', a=1, b=4),
                   ins(9, 'RETURN', a=1, b=4)]}
        child = {'index': 1, 'parameters': 0, 'vararg': False, 'upvalues': [[1, 1]],
                 'children': [], 'constants': [], 'instruction_candidates': [
                     ins(1, 'GETUPVAL', a=1, b=0), ins(2, 'RETURN', a=1, b=2)]}
        wrapper = 'local function build()\n%s\nend\nlocal x, f, g = build()\nprint(x, f(), g(), f ~= g)\n'
        result = subprocess.run([os.environ['LUA51'], '-'], input=wrapper % recover.render([top, child]),
                                text=True, capture_output=True, check=True, timeout=10)
        self.assertEqual(result.stdout, '9\t9\t9\ttrue\n')
        for code in ([ins(1, 'LOADK', a=1), ins(2, 'BOX', a=1), ins(3, 'RETURN', a=1, b=2)],
                     [ins(1, 'LOADK', a=1), ins(2, 'BOX', a=1), ins(3, 'MOVE', a=2, b=1),
                      ins(4, 'BOXSET', a=1, b=2), ins(5, 'RETURN', b=1)],
                     [ins(1, 'LOADK', a=1), ins(2, 'BOXGET', a=2, b=1), ins(3, 'RETURN', b=1)]):
            with self.subTest(code=code), self.assertRaises(inner_image.InvalidImage):
                recover.render([{**top, 'instruction_candidates': code}, child])
        for name in ('SETUPVAL', 'GETUPVALV'):
            code = [ins(1, name, a=1, b=0), ins(2, 'RETURN', a=1, b=2)]
            with self.subTest(opcode=name), self.assertRaises(inner_image.InvalidImage):
                recover.render([top, {**child, 'instruction_candidates': code}])

    def test_child_cell_writes_validate_capture_and_temporary_limit(self):
        top = {'index': 0, 'children': [1], 'constants': [number(7)],
               'instruction_candidates': [ins(1, 'LOADK', a=1), ins(2, 'BOX', a=1),
                   ins(3, 'CLOSURE', a=2), ins(4, 'RETURN', a=2, b=2)]}
        child = {'index': 1, 'parameters': 1, 'vararg': False, 'upvalues': [[1, 1]],
                 'children': [], 'constants': [], 'instruction_candidates': [
                     ins(1, 'SETUPVAL', a=1, b=0), ins(2, 'GETUPVAL', a=2, b=0),
                     ins(3, 'RETURN', a=2, b=2)]}
        self.assertIn('[1] = arg1', recover.render([top, child]))
        for code in ([ins(1, 'SETUPVAL', a=1, b=1), ins(2, 'RETURN', b=1)],
                     [ins(i+1, 'GETUPVAL', a=2, b=0) for i in range(121)] + [ins(122, 'RETURN', b=1)],
                     [ins(1, 'GETUPVAL', a=2, b=0), ins(2, 'CALL', a=2, b=0, c=1), ins(3, 'RETURN', b=1)]):
            with self.subTest(code_length=len(code)), self.assertRaises(inner_image.InvalidImage):
                recover.render([top, {**child, 'instruction_candidates': code}])

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic cell test')
    def test_child_reads_snapshot_before_writes(self):
        top = {'index': 0, 'children': [1], 'constants': [number(7)],
               'instruction_candidates': [ins(1, 'LOADK', a=1), ins(2, 'BOX', a=1),
                   ins(3, 'CLOSURE', a=2), ins(4, 'RETURN', a=2, b=2)]}
        child = {'index': 1, 'parameters': 0, 'vararg': False, 'upvalues': [[1, 1]],
                 'children': [], 'constants': [number(9)], 'instruction_candidates': [
                     ins(1, 'GETUPVAL', a=1, b=0), ins(2, 'LOADK', a=2),
                     ins(3, 'SETUPVAL', a=2, b=0), ins(4, 'GETUPVAL', a=2, b=0),
                     ins(5, 'RETURN', a=1, b=3)]}
        wrapper = 'local function build()\n%s\nend\nlocal f = build()\nprint(f())\nprint(f())\n'
        result = subprocess.run([os.environ['LUA51'], '-'], input=wrapper % recover.render([top, child]),
                                text=True, capture_output=True, check=True, timeout=10)
        self.assertEqual(result.stdout, '7\t9\n9\t9\n')

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic metamethod test')
    def test_child_arithmetic_occurs_before_later_cell_read(self):
        top = {'index': 0, 'children': [1, 2], 'constants': [string(b'thing')],
               'instruction_candidates': [ins(1, 'GETGLOBAL', a=1), ins(2, 'BOX', a=1),
                   ins(3, 'CLOSURE', a=2, d=0), ins(4, 'CLOSURE', a=3, d=1),
                   ins(5, 'RETURN', a=2, b=3)]}
        common = {'parameters': 0, 'vararg': False, 'upvalues': [[1, 1]], 'children': []}
        calc = {**common, 'index': 1, 'constants': [number(1)], 'instruction_candidates': [
            ins(1, 'GETUPVAL', a=1, b=0), ins(2, 'ADDK', a=2, b=1, c=0),
            ins(3, 'GETUPVAL', a=3, b=0), ins(4, 'RETURN', a=2, b=3)]}
        setter = {**common, 'index': 2, 'parameters': 1, 'constants': [], 'instruction_candidates': [
            ins(1, 'SETUPVAL', a=1, b=0), ins(2, 'RETURN', b=1)]}
        wrapper = '''local setter
thing = setmetatable({}, {__add = function() setter(17); return 55 end})
local function build()
%s
end
local f
f, setter = build()
print(f())
'''
        result = subprocess.run([os.environ['LUA51'], '-'], input=wrapper % recover.render([top, calc, setter]),
                                text=True, capture_output=True, check=True, timeout=10)
        self.assertEqual(result.stdout, '55\t17\n')

    def test_child_box_escape_and_dynamic_calls_are_refused(self):
        top = {'index': 0, 'children': [1], 'constants': [],
               'instruction_candidates': [ins(1, 'CLOSURE', a=1), ins(2, 'RETURN', a=1, b=2)]}
        child = {'index': 1, 'parameters': 2, 'vararg': False, 'upvalues': [], 'children': [],
                 'constants': [], 'instruction_candidates': []}
        bad_paths = [
            [ins(1, 'BOX', a=1), ins(2, 'RETURN', a=1, b=2)],
            [ins(1, 'BOX', a=2), ins(2, 'CALL', a=1, b=2, c=1), ins(3, 'RETURN', b=1)],
            [ins(1, 'BOXGET', a=1, b=2), ins(2, 'RETURN', b=1)],
            [ins(1, 'BOX', a=1), ins(2, 'MOVE', a=2, b=1), ins(3, 'BOXSET', a=1, b=2), ins(4, 'RETURN', b=1)],
            [ins(1, 'CALL', a=1, b=0, c=1), ins(2, 'RETURN', b=1)],
            [ins(1, 'CALL', a=1, b=2, c=3), ins(2, 'RETURN', b=1)],
        ]
        for code in bad_paths:
            with self.subTest(code=code), self.assertRaises(inner_image.InvalidImage):
                recover.render([top, {**child, 'instruction_candidates': code}])

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic callback test')
    def test_child_fixed_call_preserves_cell_snapshots_and_one_result(self):
        top = {'index': 0, 'children': [1, 2], 'constants': [number(7)],
               'instruction_candidates': [ins(1, 'LOADK', a=1), ins(2, 'BOX', a=1),
                   ins(3, 'CLOSURE', a=2, d=0), ins(4, 'CLOSURE', a=3, d=1),
                   ins(5, 'RETURN', a=2, b=3)]}
        common = {'parameters': 1, 'vararg': False, 'upvalues': [[1, 1]], 'children': [], 'constants': []}
        caller = {**common, 'index': 1, 'instruction_candidates': [
            ins(1, 'GETUPVAL', a=2), ins(2, 'MOVE', a=3, b=1), ins(3, 'CALL', a=3, b=1, c=2),
            ins(4, 'GETUPVAL', a=4), ins(5, 'RETURN', a=2, b=4)]}
        setter = {**common, 'index': 2, 'instruction_candidates': [ins(1, 'SETUPVAL', a=1), ins(2, 'RETURN', b=1)]}
        wrapper = '''local function build()
%s
end
local f, setter = build()
local function callback() setter(9); return nil, "ignored" end
local a,b,c = f(callback)
print(a,b,c)
'''
        result = subprocess.run([os.environ['LUA51'], '-'], input=wrapper % recover.render([top, caller, setter]),
                                text=True, capture_output=True, check=True, timeout=10)
        self.assertEqual(result.stdout, '7\tnil\t9\n')

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic callback test')
    def test_formatted_child_calls_do_not_chain_across_lines(self):
        top = {'index': 0, 'children': [1], 'constants': [],
               'instruction_candidates': [ins(1, 'CLOSURE', a=1), ins(2, 'RETURN', a=1, b=2)]}
        child = {'index': 1, 'parameters': 1, 'vararg': False, 'upvalues': [], 'children': [],
                 'constants': [], 'instruction_candidates': [ins(1, 'CALL', a=1, b=1, c=1),
                     ins(2, 'CALL', a=1, b=1, c=1), ins(3, 'RETURN', b=1)]}
        candidate = recover.render([top, child])
        self.assertIn('(arg1)();\n  (arg1)()', candidate)
        wrapper = '''local function build()
%s
end
local f=build()
local n=0
f(function() n=n+1 end)
print(n)
'''
        result = subprocess.run([os.environ['LUA51'], '-'], input=wrapper % candidate,
                                text=True, capture_output=True, check=True, timeout=10)
        self.assertEqual(result.stdout, '2\n')

    def test_nested_closure_rejects_cycles_invalid_captures_and_limits(self):
        top = {'index': 0, 'children': [1], 'constants': [], 'instruction_candidates': [
            ins(1, 'CLOSURE', a=1), ins(2, 'RETURN', a=1, b=2)]}
        parent = {'index': 1, 'parameters': 1, 'vararg': False, 'upvalues': [], 'children': [2],
                  'constants': [], 'instruction_candidates': [ins(1, 'CLOSURE', a=2), ins(2, 'RETURN', a=2, b=2)]}
        nested = {'index': 2, 'parameters': 0, 'vararg': False, 'upvalues': [[3, 1]], 'children': [],
                  'constants': [], 'instruction_candidates': [ins(1, 'GETUPVALV', a=1), ins(2, 'RETURN', a=1, b=2)]}
        text = recover.render([top, parent, nested])
        self.assertIn('function(arg1)', text)
        self.assertIn('local v1 = arg1', text)
        self.assertIn('local v2 = function()', text)
        for bad in ({**nested, 'upvalues': [[2, 0]]}, {**nested, 'upvalues': [[4, 0]]},
                    {**nested, 'upvalues': [[1, 1]]}):
            with self.subTest(bad=bad['upvalues']), self.assertRaises(inner_image.InvalidImage):
                recover.render([top, parent, bad])
        cycle = {**parent, 'children': [1]}
        with self.assertRaises(inner_image.InvalidImage):
            recover.render([top, cycle, nested])
        long = [{**top, 'children': [1]}]
        for i in range(1, 6):
            long.append({'index': i, 'parameters': 0, 'vararg': False, 'upvalues': [],
                         'children': [i+1] if i < 5 else [], 'constants': [],
                         'instruction_candidates': ([ins(1, 'CLOSURE', a=1), ins(2, 'RETURN', a=1, b=2)]
                                                    if i < 5 else [ins(1, 'RETURN', b=1)])})
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(long)
        many = {**top, 'instruction_candidates': [ins(i+1, 'CLOSURE', a=1) for i in range(65)] + [ins(66, 'RETURN', b=1)]}
        leaf = {**parent, 'children': [], 'instruction_candidates': [ins(1, 'RETURN', b=1)]}
        with self.assertRaises(inner_image.InvalidImage):
            recover.render([many, leaf])

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic nested closure test')
    def test_nested_closures_keep_independent_mutable_cells(self):
        top = {'index': 0, 'children': [1], 'constants': [], 'instruction_candidates': [
            ins(1, 'CLOSURE', a=1), ins(2, 'RETURN', a=1, b=2)]}
        parent = {'index': 1, 'parameters': 1, 'vararg': False, 'upvalues': [], 'children': [2],
                  'constants': [], 'instruction_candidates': [ins(1, 'BOX', a=1),
                      ins(2, 'CLOSURE', a=2), ins(3, 'RETURN', a=2, b=2)]}
        child = {'index': 2, 'parameters': 0, 'vararg': False, 'upvalues': [[1, 1]], 'children': [],
                 'constants': [number(1)], 'instruction_candidates': [ins(1, 'GETUPVAL', a=1),
                     ins(2, 'ADDK', a=1, b=1, c=0), ins(3, 'SETUPVAL', a=1), ins(4, 'RETURN', a=1, b=2)]}
        wrapper = '''local function build()
%s
end
local outer=build()
local a,b=outer(10),outer(20)
print(a(),a(),b(),a())
'''
        result = subprocess.run([os.environ['LUA51'], '-'], input=wrapper % recover.render([top, parent, child]),
                                text=True, capture_output=True, check=True, timeout=10)
        self.assertEqual(result.stdout, '11\t12\t21\t13\n')

    def test_bounded_numeric_loops_and_refusals(self):
        def program(start, stop, step):
            constants = [number(start), number(stop), number(step), string(b'print')]
            code = [ins(1, 'LOADK', a=0, d=0), ins(2, 'LOADK', a=1, d=1),
                    ins(3, 'LOADK', a=2, d=2), ins(4, 'FORPREP', a=0, d=3),
                    ins(5, 'GETGLOBAL', a=4, d=3), ins(6, 'MOVE', a=5, b=3),
                    ins(7, 'CALL', a=4, b=2, c=1), ins(8, 'FORLOOP', a=0, d=-4),
                    ins(9, 'RETURN', b=1)]
            return root(code, constants)
        for start, stop, step, expected in [(1, 3, 1, [1, 2, 3]),
                                             (3, 1, -1, [3, 2, 1]),
                                             (2, 1, 1, []), (1, 1, 1, [1])]:
            with self.subTest(start=start, stop=stop, step=step):
                result = recover.render(program(start, stop, step))
                calls = [line for line in result.splitlines() if line.startswith('print(')]
                self.assertEqual(calls, [f'print({value})' for value in expected])
        for start, stop, step in [(1, 3, 0), (1, 10000, 1), (2**53, 2**53, 1)]:
            with self.subTest(start=start, stop=stop, step=step), self.assertRaises(inner_image.InvalidImage):
                recover.render(program(start, stop, step))
        invalid = program(1, 3, 1)
        invalid[0]['instruction_candidates'][5] = ins(6, 'GETGLOBAL', a=1, d=3)
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(invalid)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic loop test')
    def test_synthetic_numeric_loop_runtime(self):
        constants = [number(3), number(1), number(-1), string(b'print')]
        code = [ins(1, 'LOADK', a=0, d=0), ins(2, 'LOADK', a=1, d=1),
                ins(3, 'LOADK', a=2, d=2), ins(4, 'FORPREP', a=0, d=3),
                ins(5, 'GETGLOBAL', a=4, d=3), ins(6, 'MOVE', a=5, b=3),
                ins(7, 'CALL', a=4, b=2, c=1), ins(8, 'FORLOOP', a=0, d=-4),
                ins(9, 'RETURN', b=1)]
        candidate = recover.render(root(code, constants))
        def run(body):
            return subprocess.run([os.environ['LUA51'], '-'], input=body, text=True,
                                  capture_output=True, check=True, timeout=10).stdout
        self.assertEqual(run('for i=3,1,-1 do print(i) end'), run(candidate))

    def test_fixed_return_values_and_rejections(self):
        constants = [string(b'print'), number(7)]
        code = [ins(1, 'GETGLOBAL', a=2, d=0), ins(2, 'LOADK', a=3, d=1),
                ins(3, 'LOADNIL', a=4, d=0), ins(4, 'RETURN', a=2, b=4)]
        self.assertEqual(recover.render(root(code, constants)),
                         'local global_1 = print\nreturn global_1, 7, nil\n')
        self.assertEqual(recover.render(root([ins(1, 'LOADBOOL', a=255, b=1),
                                              ins(2, 'RETURN', a=255, b=2)], [])),
                         'return true\n')
        for bad in ([ins(1, 'RETURN', a=255, b=3)],
                    [ins(1, 'RETURN', a=0, b=0)],
                    [ins(1, 'RETURN', a=0, b=2)]):
            with self.subTest(bad=bad), self.assertRaises(inner_image.InvalidImage):
                recover.render(root(bad, []))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic return test')
    def test_synthetic_fixed_return_runtime(self):
        # Only a handwritten synthetic instruction sequence is rendered here.
        constants = [number(7)]
        code = [ins(1, 'LOADK', a=0, d=0), ins(2, 'LOADNIL', a=1, d=0),
                ins(3, 'LOADBOOL', a=2, b=0), ins(4, 'RETURN', a=0, b=4)]
        candidate = recover.render(root(code, constants))
        wrapper = '''local function run()\n%s\nend
local function report(...) print(select('#', ...), ...) end
report(run())
'''
        def run(body):
            return subprocess.run([os.environ['LUA51'], '-'], input=wrapper % body,
                                  text=True, capture_output=True, check=True, timeout=10).stdout
        self.assertEqual(run('return 7, nil, false'), run(candidate))

    def test_dynamic_result_inline_is_only_used_when_later_reads_are_safe(self):
        constants = [string(b'print'), string(b'method')]
        # print(method()) with an unknown number of returned values.
        prefix = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'GETGLOBAL', a=2, d=1),
                  ins(3, 'CALL', a=2, b=1, c=0), ins(4, 'CALL', a=1, b=0, c=1)]
        safe = prefix + [ins(5, 'LOADK', a=2, d=1), ins(6, 'RETURN', b=1)]
        text = recover.render(root(safe, constants))
        self.assertIn('local global_2 = method', text)
        self.assertIn('global_1(global_2())', text)
        unsafe = prefix + [ins(5, 'MOVE', a=0, b=2), ins(6, 'RETURN', b=1)]
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(unsafe, constants))
        unknown_top = prefix + [ins(5, 'CALL', a=1, b=0, c=1), ins(6, 'RETURN', b=1)]
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(unknown_top, constants))

    def test_later_dynamic_pairs_require_definite_register_overwrites(self):
        safe = [ins(1, 'LOADK', a=2), ins(2, 'LOADK', a=3), ins(3, 'CALL', a=3, b=1, c=0),
                ins(4, 'JMP'), ins(5, 'CALL', a=2, b=0, c=1), ins(6, 'RETURN', b=1)]
        self.assertTrue(recover._safe_after_dynamic(safe, 0, 2))
        self.assertFalse(recover._safe_after_dynamic(safe[1:], 0, 2))
        self.assertFalse(recover._safe_after_dynamic(safe[:1] + safe[2:], 0, 2))
        self.assertFalse(recover._safe_after_dynamic(safe[:-1] + [ins(6, 'MOVE', a=1, b=3)], 0, 2))
        for bad in (ins(5, 'CALL', a=2, b=0, c=2), ins(5, 'CALL', a=3, b=0, c=1),
                    ins(5, 'CALL', a=2, b=1, c=1), ins(5, 'CLOSURE', a=2)):
            with self.subTest(bad=bad):
                self.assertFalse(recover._safe_after_dynamic(safe[:4] + [bad], 0, 2))
        self.assertFalse(recover._safe_after_dynamic([ins(1, 'CALL', a=3, b=1, c=0)], 0, 2))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic dynamic-call test')
    def test_consecutive_dynamic_results_preserve_nils_and_order(self):
        constants = [string(b'print'), string(b'first'), string(b'second')]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'GETGLOBAL', a=2, d=1),
                ins(3, 'CALL', a=2, b=1, c=0), ins(4, 'CALL', a=1, b=0, c=1),
                ins(5, 'GETGLOBAL', a=1, d=0), ins(6, 'GETGLOBAL', a=2, d=2),
                ins(7, 'CALL', a=2, b=1, c=0), ins(8, 'CALL', a=1, b=0, c=1),
                ins(9, 'RETURN', b=1)]
        candidate = recover.render(root(code, constants))
        wrapper = '''local count = 0
function first() count=count+1; print("first",count); return 1,nil,3 end
function second() count=count+1; print("second",count); return false,nil end
%s
'''
        def run(body):
            return subprocess.run([os.environ['LUA51'], '-'], input=wrapper % body,
                                  text=True, capture_output=True, check=True, timeout=10).stdout
        self.assertEqual(run('print(first()); print(second())'), run(candidate))

    def test_dynamic_results_across_relocated_unconditional_jump(self):
        constants = [string(b'print'), string(b'method')]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'GETGLOBAL', a=2, d=1),
                ins(3, 'CALL', a=2, b=1, c=0), ins(4, 'JMP', d=1),
                ins(5, None), ins(6, 'CALL', a=1, b=0, c=1), ins(7, 'RETURN', b=1)]
        text = recover.render(root(code, constants))
        self.assertIn('global_1(global_2())', text)
        unsafe = code[:-1] + [ins(7, 'MOVE', a=0, b=2), ins(8, 'RETURN', b=1)]
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(unsafe, constants))
        branching = code.copy()
        branching[3] = ins(4, 'TEST', a=0)
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(branching, constants))

    def test_boolean_nil_and_unary_realistic_root_path(self):
        constants = [string(b'print'), number(19)]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'LOADK', a=2, d=1),
                ins(3, 'UNM', a=2, b=2), ins(4, 'LOADBOOL', a=3, b=1, c=1),
                ins(5, None), ins(6, 'LOADBOOL', a=4, b=0), ins(7, 'LOADNIL', a=5, d=1),
                ins(8, 'CALL', a=1, b=6, c=1), ins(9, 'RETURN', b=1)]
        self.assertEqual(recover.render(root(code, constants)), 'print(-(19), true, false, nil, nil)\nreturn\n')
        code[6] = ins(7, 'LOADNIL', a=255, d=1)
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(code, constants))

    def test_arithmetic_and_table_preserve_effectful_operations(self):
        constants = [string(b'object'), number(2), string(b'print'), string(b'key')]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'ADDK', a=2, b=1, c=1),
                ins(3, 'UNM', a=3, b=1), ins(4, 'NEWTABLE', a=4),
                ins(5, 'SETTABLEC', a=4, b=2, c=3), ins(6, 'GETTABLEC', a=5, b=4, c=3),
                ins(7, 'GETGLOBAL', a=6, d=2), ins(8, 'MOVE', a=7, b=5),
                ins(9, 'CALL', a=6, b=2, c=1), ins(10, 'RETURN', b=1)]
        out = recover.render(root(code, constants))
        self.assertIn('local global_1 = object', out)
        self.assertIn('local value_2 = (global_1 + 2)', out)
        self.assertIn('local value_3 = -(global_1)', out)  # unused, may call __unm
        self.assertIn('(table_4)["key"] = value_2', out)
        self.assertIn('local value_5 = (table_4)["key"]', out)
        self.assertLess(out.index(' = -(global_1)'), out.index(' = {}'))

    def test_division_modulo_power_preserve_evaluation_and_operands(self):
        constants = [string(b'object'), number(2)]
        for name, symbol in (('DIV', '/'), ('MOD', '%'), ('POW', '^'), ('DIVK', '/'), ('MODK', '%')):
            code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'LOADK', a=2, d=1),
                    ins(3, name, a=3, b=1, c=1 if name.endswith('K') else 2),
                    ins(4, 'LOADK', a=3, d=1), ins(5, 'RETURN', b=1)]
            output = recover.render(root(code, constants))
            self.assertIn(symbol, output)
            self.assertIn('local value_', output)
            self.assertLess(output.index('object'), output.index(symbol))
        # Numeric modulo still needs an eager local: Lua 5.3+ may throw on zero.
        code = [ins(1, 'LOADK', a=1, d=0), ins(2, 'LOADK', a=2, d=1),
                ins(3, 'MOD', a=3, b=1, c=2), ins(4, 'LOADK', a=3, d=0), ins(5, 'RETURN', b=1)]
        self.assertIn(' = (2 % 0)', recover.render(root(code, [number(2), number(0)])))
        # Exponentiation must parenthesize negative bases.
        code[2] = ins(3, 'POW', a=3, b=1, c=2)
        self.assertIn('((-2) ^ (2))', recover.render(root(code, [number(-2), number(2)])))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set trusted Lua 5.1 for fixed synthetic fixture')
    def test_div_mod_pow_metamethods_are_eager(self):
        constants = [string(b'object'), number(2)]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'LOADK', a=2, d=1),
                ins(3, 'DIV', a=3, b=1, c=2), ins(4, 'MODK', a=3, b=1, c=1),
                ins(5, 'POW', a=3, b=1, c=2), ins(6, 'RETURN', b=1)]
        out = recover.render(root(code, constants))
        script = """local events={}
object=setmetatable({}, {__div=function(a,b) events[#events+1]='div'; return 0 end,
  __mod=function(a,b) events[#events+1]='mod'; return 0 end,
  __pow=function(a,b) events[#events+1]='pow'; return 0 end});
(function() %s end)()
assert(table.concat(events, ',')=='div,mod,pow')
""" % out
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/'synthetic.lua'; path.write_text(script)
            result = subprocess.run([os.environ['LUA51'], str(path)], capture_output=True, timeout=5)
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_setlist_and_uninitialized_register_rejection(self):
        constants = [string(b'a'), string(b'b')]
        code = [ins(1, 'NEWTABLE', a=1), ins(2, 'LOADK', a=2, d=0),
                ins(3, 'LOADK', a=3, d=1), ins(4, 'SETLIST', a=1, b=2, c=2),
                ins(5, 'RETURN', b=1)]
        out = recover.render(root(code, constants))
        self.assertIn('(table_1)[3] = "a"', out)
        self.assertIn('(table_1)[4] = "b"', out)
        code[3] = ins(4, 'SETLIST', a=1, b=0, c=2)
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(code, constants))

    @unittest.skipUnless(any(os.environ.get(k) for k in ('LUA51', 'LUA54', 'LUAU')),
                         'set a trusted interpreter for controlled synthetic fixtures')
    def test_synthetic_vm_lift_preserves_metamethod_effect_order(self):
        # Fixed handwritten VM instructions and prelude only; never run an
        # obfuscated input, extracted loader or user-supplied script.
        from readable_source import readable
        constants = [string(b'object'), number(2), string(b'print'), string(b'key')]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'ADDK', a=2, b=1, c=1),
                ins(3, 'UNM', a=3, b=1), ins(4, 'NEWTABLE', a=4),
                ins(5, 'SETTABLEC', a=4, b=2, c=3), ins(6, 'GETTABLEC', a=5, b=4, c=3),
                ins(7, 'GETGLOBAL', a=6, d=2), ins(8, 'MOVE', a=7, b=5),
                ins(9, 'CALL', a=6, b=2, c=1), ins(10, 'RETURN', b=1)]
        candidate, reason = readable(recover.render(root(code, constants)))
        self.assertIsNone(reason)
        expected = 'local val = object + 2\nlocal unused = -object\nlocal tab = {}\ntab.key = val\nlocal got = tab.key\nprint(got)\n'
        prefix = '''
local finish = print
local events = {}
object = setmetatable({}, {
  __add = function(x,y) events[#events+1] = 'add'; return 7 end,
  __unm = function(x) events[#events+1] = 'unm'; return 9 end,
})
print = function(x) events[#events+1] = 'print:' .. tostring(x) end
'''
        suffix = '\nfinish(table.concat(events, "|"))\n'
        for version in ('LUA51', 'LUA54', 'LUAU'):
            if not os.environ.get(version):
                continue
            with self.subTest(version=version), tempfile.TemporaryDirectory() as tmp:
                def run(body):
                    path = Path(tmp)/'synthetic.lua'
                    path.write_text(prefix + body + suffix)
                    return subprocess.run([os.environ[version], str(path)], capture_output=True,
                                          text=True, check=True, timeout=10).stdout
                self.assertEqual(run(expected), run(candidate))

    @unittest.skipUnless(any(os.environ.get(k) for k in ('LUA51', 'LUA54', 'LUAU')),
                         'set a trusted interpreter for controlled synthetic fixtures')
    def test_synthetic_table_metamethods_are_not_removed(self):
        from readable_source import readable
        constants = [string(b'holder'), string(b'item'), string(b'key'), string(b'print')]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'LOADK', a=2, d=1),
                ins(3, 'SETTABLEC', a=1, b=2, c=2), ins(4, 'GETTABLEC', a=3, b=1, c=2),
                ins(5, 'GETGLOBAL', a=4, d=3), ins(6, 'MOVE', a=5, b=3),
                ins(7, 'CALL', a=4, b=2, c=1), ins(8, 'RETURN', b=1)]
        from semantic_reconstruction import optimize
        source = recover.render(root(code, constants))
        candidate, reason = readable(source)
        self.assertIsNone(reason)
        optimized, reason = optimize(source)
        self.assertIsNone(reason)
        expected = 'local snapshot = holder\nsnapshot.key = "item"\nlocal got = snapshot.key\nprint(got)\n'
        prefix = '''
local finish = print
local events = {}
holder = setmetatable({}, {
  __newindex = function(t,k,v) events[#events+1] = 'set:' .. k .. ':' .. v end,
  __index = function(t,k) events[#events+1] = 'get:' .. k; return 'loaded' end,
})
print = function(x) events[#events+1] = 'print:' .. tostring(x) end
'''
        suffix = '\nfinish(table.concat(events, "|"))\n'
        for version in ('LUA51', 'LUA54', 'LUAU'):
            if not os.environ.get(version):
                continue
            with self.subTest(version=version), tempfile.TemporaryDirectory() as tmp:
                def run(body):
                    path = Path(tmp)/'synthetic.lua'
                    path.write_text(prefix + body + suffix)
                    return subprocess.run([os.environ[version], str(path)], capture_output=True,
                                          text=True, check=True, timeout=10).stdout
                self.assertEqual(run(expected), run(candidate))
                self.assertEqual(run(expected), run(optimized))

    def test_bounded_lookahead_is_conservative(self):
        trace = [ins(i+1, 'JMP') for i in range(recover.MAX_LOOKAHEAD + 1)]
        self.assertGreaterEqual(recover._uses(trace, 0, 7), 2)
        too_many = [ins(i+1, 'MOVE', a=0, b=0) for i in range(recover.MAX_STEPS+1)]
        too_many.append(ins(len(too_many)+1, 'RETURN', b=1))
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(too_many, []))

    def test_cli_exact_sample_and_errors_do_not_write(self):
        sample = ROOT/'samples/sample_escapes.lua'
        base = [sys.executable, str(ROOT/'inner_image.py'), str(sample)]
        expected = (ROOT/'samples/analysis/sample_escapes.source-candidate.txt').read_bytes()
        result = subprocess.run(base + ['--source', '--seed', '2363405184', '--layout', '1,2,3,0'], capture_output=True, check=True)
        self.assertEqual(result.stdout, expected)
        self.assertIn(b'not the original or proven equivalent', result.stderr)
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp)/'existing.bin'; output.write_bytes(b'keep')
            for args in (['--source'], ['--source', '--seed', '2363405184'],
                         ['--source', '--pseudo', '--seed', '2363405184', '--layout', '1,2,3,0'],
                         ['--source', '--seed', '1', '--layout', '1,2,3,0']):
                p = subprocess.run(base + args + ['-o', str(output)], capture_output=True)
                self.assertNotEqual(p.returncode, 0)
                self.assertEqual(output.read_bytes(), b'keep')
                self.assertEqual(p.stdout, b'')

    @unittest.skipUnless(os.environ.get('LUAC51'), 'set LUAC51 to a trusted Lua 5.1 compiler')
    def test_synthetic_source_candidate_parses_but_is_not_executed(self):
        data = (ROOT/'samples/analysis/sample_escapes.source-candidate.txt').read_bytes()
        self.assertTrue(luac_inspect.check_source(data, os.environ['LUAC51'])['syntax_valid'])


if __name__ == '__main__':
    unittest.main()
