"""Regression tests for closure recovery and unstructured CFG preservation."""
import unittest

from cfg import Block, build_function, pair_semantic_paths
from decompile import _contains_goto, _find_lost_iterator_state, _find_nested_error, _find_nil_callee, _find_nil_dereference, _find_primitive_dereference, _state_machine_body, decompile_function
from flow import Var
from ir import Unsupported
from lift import Ctx, Func, Namer, Printer, collect_globals, pass_declare, pass_strip_prelude
from luai import Interp, LuaError, _unpack
from vmsem import _looks_like_rbx_packed_bytecode, closure_info, vm_roles


class PackedBytecodeDetectionTests(unittest.TestCase):
    def test_detects_rbx_lol_rbxo_container(self):
        source = r'''local blob = "RBXE\001"
        if u16() ~= 2 then error() end
        if u8() ~= 82 or u8() ~= 66 or u8() ~= 88 or u8() ~= 79 then error() end
        return { S = S, fo = fo, disp = disp }'''
        self.assertTrue(_looks_like_rbx_packed_bytecode(source))

    def test_does_not_classify_regular_vm_source(self):
        self.assertFalse(_looks_like_rbx_packed_bytecode('local V = {}'))

    def test_keeps_short_but_useful_print(self):
        body = [('s', ('expr', ('call', ('g', 'print'), [('k', '77')])))]
        self.assertEqual(pass_strip_prelude(body), body)

    def test_all_failed_instructions_report_first_symbolic_error(self):
        result = {0: {
            'proto': {'np': 0, 'va': False},
            'sem': [None, None],
            'errors': {0: "AttributeError: 'NoneType' object has no attribute 'length'"},
        }}
        fn = decompile_function(result, 0, [])
        self.assertIn('all VM instructions failed symbolic analysis', fn.error)
        self.assertIn('first failure at pc 0', fn.error)
        self.assertEqual(fn.body, [])

    def test_unpack_nil_is_a_lua_runtime_error(self):
        with self.assertRaisesRegex(LuaError, 'table expected, got nil'):
            _unpack(None)

    def test_detects_nil_function_call_in_lifted_output(self):
        nil_call = ('call', ('k', None), [('k', 166)])
        body = [('s', ('expr', nil_call))]
        self.assertEqual(_find_nil_callee(body), nil_call)
        self.assertIsNone(_find_nil_callee([('s', ('expr', ('call', ('g', 'print'), [])))]))

    def test_detects_nil_property_and_method_receivers(self):
        nil_property = ('idx', ('k', None), ('k', 'Name'))
        nil_method = ('mcall', ('k', None), 'Destroy', [])
        self.assertEqual(_find_nil_dereference([('s', ('expr', nil_property))]), nil_property)
        self.assertEqual(_find_nil_dereference([('s', ('expr', nil_method))]), nil_method)

    def test_detects_invalid_primitive_index_and_method_receivers(self):
        false_index = ('idx', ('k', False), ('g', 'key'))
        numeric_method = ('mcall', ('k', 7), 'Destroy', [])
        self.assertEqual(_find_primitive_dereference([('s', ('expr', false_index))]), false_index)
        self.assertEqual(_find_primitive_dereference([('s', ('expr', numeric_method))]), numeric_method)
        self.assertIsNone(_find_primitive_dereference([('s', ('expr', ('idx', ('var', Var(('r', 0, 0))), ('g', 'key'))))]))

    def test_detects_pairs_iterator_called_without_its_recovered_table_state(self):
        iterator = Var(('r', 0, 0))
        table = Var(('r', 0, 1))
        broken = [
            ('s', ('asg', [('var', iterator)], ('call', ('g', 'pairs'), [('var', table)]))),
            ('s', ('expr', ('call', ('var', iterator), [('k', None), ('k', None)]))),
        ]
        valid = [
            ('s', ('asg', [('var', iterator)], ('call', ('g', 'pairs'), [('var', table)]))),
            ('s', ('expr', ('call', ('var', iterator), [('var', table), ('k', None)]))),
        ]
        self.assertIsNotNone(_find_lost_iterator_state(broken))
        self.assertIsNone(_find_lost_iterator_state(valid))

    def test_vm_roles_keep_register_banks_when_dispatch_table_is_declared_later(self):
        empty = ('table', [])
        prologue = [
            ('local', ['B0', 'B1', 'B2', 'B3'], [empty, empty, empty, empty]),
            ('local', ['VA', 'VAn'], [empty, ('num', 0)]),
            ('local', ['pr'], [('call', ('name', 'load'), [])]),
            ('local', ['C', 'K'], [
                ('index', ('name', 'pr'), ('str', 'C')),
                ('index', ('name', 'pr'), ('str', 'K')),
            ]),
            ('local', ['dispatch'], [empty]),
        ]
        roles = vm_roles(prologue, [], {'code': 'C', 'pc': 'pc'})
        self.assertEqual(roles['banks'], ['B0', 'B1', 'B2', 'B3'])


class SemanticPathPairingTests(unittest.TestCase):
    @staticmethod
    def leaf(pc=1, exit='jump', conds=None, effects=None):
        return {
            'effects': [] if effects is None else effects,
            'conds': [] if conds is None else conds,
            'exit': exit,
            'pc': pc,
            'rv': None,
            'top': None,
        }

    def test_pairs_arity_dependent_effects_when_control_trace_matches(self):
        one_result = self.leaf(effects=[('w', 0, 0, ('k', 1))])
        two_results = self.leaf(effects=[('w', 0, 0, ('k', 1)), ('w', 0, 1, ('k', 2))])
        paired = pair_semantic_paths(4, [one_result], [two_results])
        self.assertIs(paired[id(one_result)], two_results)

    def test_builder_rejects_mismatched_successors_instead_of_ignoring_ms2(self):
        ms1 = self.leaf(pc=3)
        ms2 = self.leaf(pc=4)
        result = {'sem': [[ms1]], 'sem2': [[ms2]], 'params': {}}
        with self.assertRaisesRegex(Unsupported, 'ms=1/ms=2 control-flow mismatch at pc 0 path 0'):
            build_function(result)

    def test_rejects_path_count_and_predicate_mismatches(self):
        branch = ('cmp', '==', ('k', 1), ('k', 1))
        primary = [self.leaf(conds=[(branch, True)])]
        with self.assertRaisesRegex(Unsupported, 'ms=1/ms=2 path-count mismatch at pc 8'):
            pair_semantic_paths(8, primary, [])
        with self.assertRaisesRegex(Unsupported, 'ms=1/ms=2 control-flow mismatch at pc 9 path 0'):
            pair_semantic_paths(9, primary, [self.leaf(conds=[(('k', True), True)])])


class ClosureRecoveryTests(unittest.TestCase):
    def analyze_closure(self, source):
        interp = Interp()
        frame, proto = interp.run_top(source)
        fn = frame[proto.names['f'][-1]]
        return closure_info(fn)

    def test_classic_constructor_pattern(self):
        got = self.analyze_closure('''
            local V = {}
            local c = 3
            local proto = 7
            local up = {[0] = "captured", [1] = 11}
            local f = function(...) return V[c](proto, up, ...) end
        ''')
        self.assertEqual(got, (7, 3, ['captured', 11]))

    def test_parentheses_local_aliases_and_do_block(self):
        got = self.analyze_closure('''
            local V = {}
            local c = 3
            local proto = 7
            local up = {[0] = "captured"}
            local f = function(...)
                local cc = c
                local pp = proto
                local uu = up
                do return (V[(cc)])((pp), (uu), ...) end
            end
        ''')
        self.assertEqual(got, (7, 3, ['captured']))

    def test_local_alias_of_constructor(self):
        got = self.analyze_closure('''
            local V = {}
            local c = 5
            local proto = 12
            local up = {[0] = "y"}
            local f = function(...)
                local ctor = V[c]
                return ctor(proto, up, ...)
            end
        ''')
        self.assertEqual(got, (12, 5, ['y']))

    def test_return_inside_condition(self):
        got = self.analyze_closure('''
            local V = {}
            local c = 4
            local proto = 9
            local up = {[0] = "x"}
            local f = function(...)
                if true then return V[c](proto, up, ...) end
                return nil
            end
        ''')
        self.assertEqual(got, (9, 4, ['x']))


class NestedPrototypeValidationTests(unittest.TestCase):
    def test_nested_function_failure_propagates_to_main_result(self):
        main = Func(0)
        child = Func(1)
        child.error = 'failed to recover iterator state'
        main.body = [('local', [Var(('r', 0, 0))], [('func', child, [])])]
        self.assertEqual(_find_nested_error(main), 'failed to recover iterator state')


class DispatcherTests(unittest.TestCase):
    def test_irreducible_control_flow_preserves_edges_and_cross_block_values(self):
        value = Var(('r', 0, 0))
        b0, b1, b2, b3 = (Block(i, [i]) for i in range(4))
        b0.stmts = [('asg', [('var', value)], ('k', 5))]
        b0.term = ('goto', 1)
        b1.term = ('cond', ('cmp', '==', ('var', value), ('k', 5)), 2, 3)
        b2.stmts = [('expr', ('call', ('g', 'print'), [('k', 'ok')]))]
        b2.term = ('ret', [])
        b3.stmts = [('expr', ('call', ('g', 'print'), [('k', 'bad')]))]
        b3.term = ('ret', [])

        body = _state_machine_body({0: b0, 1: b1, 2: b2, 3: b3})
        self.assertFalse(_contains_goto(body))
        fn = Func(0)
        fn.body = body
        pass_declare(fn)
        globals_ = set()
        collect_globals(fn, globals_)
        Namer(globals_).name_func(fn, set())
        output = Printer().block(fn.body, Ctx(fn, 0))

        self.assertLess(output.index('local num'), output.index('while true do'))
        self.assertIn('num = 5', output)
        self.assertIn('if num == 5 then', output)
        self.assertIn('print("ok")', output)
        self.assertIn('print("bad")', output)
        self.assertIn('else\n        break', output)


if __name__ == '__main__':
    unittest.main(verbosity=2)
