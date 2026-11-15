"""Regression tests for closure recovery and unstructured CFG preservation."""
import unittest

from cfg import Block, effects_to_stmts, resolve_multi, _resolve_return_refs
from decompile import _contains_goto, _find_invalid_math_call, _find_lost_iterator_state, _find_nested_error, _find_nil_callee, _find_nil_dereference, _find_nil_var_callee, _find_primitive_dereference, _find_unresolved_multi, _repair_recursive_nil_captures, _state_machine_body, decompile_function
from flow import Var
from ir import conv
from lift import Ctx, Func, Namer, Printer, collect_globals, pass_declare, pass_strip_prelude
from luai import Interp, LuaError, MATH_LIB, Sym, _unpack, call
from structure import Structurer, _single_natural_loop_order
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


class LuauCompoundAssignmentTests(unittest.TestCase):
    def test_indexed_compound_assignment_evaluates_target_and_rhs_once_in_order(self):
        source = '''
            local order = ""
            local target = {value = 4}
            local function getTable() order ..= "T"; return target end
            local function getKey() order ..= "K"; return "value" end
            local function getDelta() order ..= "R"; return 5 end
            getTable()[getKey()] += getDelta()
            return target.value, order
        '''
        result = call(Interp().run(source), [])
        self.assertEqual(result, [9, 'TKR'])

    def test_luau_compound_operator_family(self):
        source = '''
            local value = 2
            value += 3
            value -= 1
            value *= 2
            value /= 4
            value //= 2
            value %= 1
            value ^= 3
            value ..= "Luau"
            return value
        '''
        self.assertEqual(call(Interp().run(source), []), ['0Luau'])

class Luau0746SyntaxTests(unittest.TestCase):
    def test_while_local_rebinds_each_iteration_and_exits_on_nil(self):
        interp = Interp()
        values = iter((2, 3, None))
        interp.G.rawset('nextValue', lambda: [next(values)])
        fn = interp.run('''
            local total = 0
            while local value = nextValue() do
                total = total + value
            end
            return total
        ''')
        self.assertEqual(fn.invoke([]), [5])

    def test_while_local_does_not_bind_when_condition_is_false(self):
        interp = Interp()
        interp.G.rawset('nextValue', lambda: [False])
        fn = interp.run('''
            while local value = nextValue() do
                return value
            end
            return "finished"
        ''')
        self.assertEqual(fn.invoke([]), ['finished'])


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


class SemanticNamingTests(unittest.TestCase):
    def test_infers_parameter_and_local_names_from_property_usage(self):
        player = Var(('r', 0, 0)); player.param = 0
        option = Var(('r', 0, 1))
        fn = Func(0)
        fn.params = [player]
        fn.body = [
            ('local', [option], [('g', 'unknownValue')]),
            ('return', [
                ('idx', ('var', option), ('k', 'Value')),
                ('idx', ('var', player), ('k', 'UserId')),
            ]),
        ]

        Namer(set()).name_func(fn, set())
        output = Printer().block(fn.body, Ctx(fn, 0))
        self.assertEqual(player.name, 'player')
        self.assertEqual(option.name, 'option')
        self.assertIn('local option = unknownValue', output)
        self.assertIn('return option.Value, player.UserId', output)

    def test_uses_readable_fallbacks_when_no_semantic_clue_exists(self):
        argument = Var(('r', 0, 0)); argument.param = 0
        argument2 = Var(('r', 0, 2)); argument2.param = 1
        local = Var(('r', 0, 1))
        local2 = Var(('r', 0, 3))
        fn = Func(0)
        fn.params = [argument, argument2]
        fn.body = [('local', [local, local2], None), ('return', [('var', argument), ('var', argument2), ('var', local), ('var', local2)])]

        Namer(set()).name_func(fn, set())
        self.assertEqual(argument.name, 'argument')
        self.assertEqual(argument2.name, 'argument2')
        self.assertEqual(local.name, 'variable')
        self.assertEqual(local2.name, 'variable2')

    def test_uses_nested_closure_property_clues_for_captured_parameters(self):
        player = Var(('r', 0, 0)); player.param = 0
        callback = Var(('r', 0, 1))
        child = Func(1)
        child.upvars = [player]
        child.body = [('return', [('idx', ('var', player), ('k', 'UserId'))])]
        fn = Func(0)
        fn.params = [player]
        fn.body = [
            ('local', [callback], [('func', child, [('var', player)])]),
            ('return', [('var', callback)]),
        ]

        Namer(set()).name_func(fn, set())
        self.assertEqual(player.name, 'player')
        self.assertEqual(callback.name, 'callback')
        output = Printer().func(fn, Ctx(fn, 0))
        self.assertIn('function(player)', output)
        self.assertIn('return player.UserId', output)


class MultipleReturnTests(unittest.TestCase):
    def test_call_result_in_loop_condition_uses_its_register(self):
        condition = ('cmp', '~=', ('ret', 7, 0), ('k', None))
        targets = {(7, 0): ('reg', 1, 4)}
        self.assertEqual(
            _resolve_return_refs(condition, targets),
            ('cmp', '~=', ('reg', 1, 4), ('k', None)),
        )

    def test_second_symbolic_return_preserves_pairs_state(self):
        table = Var(('r', 0, 0))
        call = ('call', 1, ('g', 'pairs'), [('var', table)])
        first = {
            'top': None,
            'effects': [call],
            '_all_effects': [
                call,
                ('w', 0, 0, ('ret', 1, 0)),
                ('w', 0, 1, ('k', None)),
            ],
        }
        second = {
            'effects': [call],
            '_all_effects': [
                call,
                ('w', 0, 0, ('ret', 1, 0)),
                ('w', 0, 1, ('ret', 1, 1)),
            ],
        }

        statements = effects_to_stmts(first, second, None, 0)
        self.assertEqual(statements, [
            ('asg', [('reg', 0, 0), ('reg', 0, 1)], ('call', ('g', 'pairs'), [('var', table)])),
        ])

    def test_later_nil_write_is_not_suppressed_as_a_call_result(self):
        call = ('call', 1, ('g', 'iterator'), [])
        first = {
            'top': None,
            'effects': [call, ('w', 0, 0, ('ret', 1, 0)), ('w', 0, 1, ('k', None))],
        }
        second = {
            'effects': [call],
            '_all_effects': [
                call,
                ('w', 0, 0, ('ret', 1, 0)),
                ('w', 0, 1, ('ret', 1, 1)),
                ('w', 0, 1, ('k', None)),
            ],
        }

        self.assertEqual(effects_to_stmts(first, second, None, 0), [
            ('asg', [('reg', 0, 0), ('reg', 0, 1)], ('call', ('g', 'iterator'), [])),
            ('asg', [('reg', 0, 1)], ('k', None)),
        ])

    def test_nested_multi_producer_keeps_inner_math_call_argument(self):
        minimum = ('call', ('g', 'math.min'), [('reg', 0, 6), ('reg', 0, 7)])
        maximum = ('call', ('g', 'math.max'), [('multi', ('reg', 0, 4))])
        block = Block(0, [])
        block.stmts = [
            ('asg', [('multi', 0, 5)], minimum),
            ('asg', [('multi', 0, 3)], maximum),
        ]
        block.term = ('ret', [('multi', ('reg', 0, 3))])

        resolve_multi({0: block})

        self.assertEqual(block.stmts, [])
        self.assertEqual(block.term, ('ret', [
            ('call', ('g', 'math.max'), [('reg', 0, 4), minimum]),
        ]))


class SymbolicMathTests(unittest.TestCase):
    def test_math_clamp_preserves_symbolic_arguments_as_a_call(self):
        value, lower, upper = (Sym('reg', 0, i) for i in range(3))
        result = call(MATH_LIB.rawget('clamp'), [value, lower, upper])
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0].k, 'call')
        self.assertEqual(result[0].a, ('math.clamp', value, lower, upper))
        self.assertEqual(
            conv(result[0], {'cells': None, 'pc': 0}),
            ('call', ('idx', ('g', 'math'), ('k', 'clamp')),
             [('reg', 0, 0), ('reg', 0, 1), ('reg', 0, 2)]),
        )

    def test_math_min_and_max_do_not_choose_arbitrary_symbolic_registers(self):
        first, second = Sym('reg', 0, 0), Sym('reg', 0, 1)
        for name in ('min', 'max'):
            with self.subTest(name=name):
                result = call(MATH_LIB.rawget(name), [first, second])
                self.assertEqual(len(result), 1)
                self.assertEqual(result[0].k, 'call')
                self.assertEqual(result[0].a, ('math.' + name, first, second))

    def test_concrete_clamp_still_applies_both_bounds(self):
        clamp = MATH_LIB.rawget('clamp')
        self.assertEqual(call(clamp, [150, 0, 100]), [100])
        self.assertEqual(call(clamp, [-10, 0, 100]), [0])


class MathCallSafetyTests(unittest.TestCase):
    def test_rejects_math_max_with_a_lost_nil_argument(self):
        bad_call = ('call', ('idx', ('g', 'math'), ('k', 'max')), [('k', None)])
        body = [('s', ('expr', bad_call))]
        self.assertEqual(_find_invalid_math_call(body), bad_call)

    def test_accepts_complete_math_clamp_call(self):
        args = [('var', Var(('r', 0, i))) for i in range(3)]
        clamp = ('call', ('idx', ('g', 'math'), ('k', 'clamp')), args)
        self.assertIsNone(_find_invalid_math_call([('s', ('expr', clamp))]))

    def test_detects_unresolved_multi_marker_that_would_print_as_nil(self):
        marker = ('multi', ('reg', 0, 4))
        self.assertEqual(_find_unresolved_multi([('s', ('expr', marker))]), marker)


class CapturedNilCallTests(unittest.TestCase):
    def test_detects_call_through_nil_local_captured_by_child(self):
        callback = Var(('r', 0, 0))
        captured = Var(('r', 0, 1))
        child = Func(1)
        child.upvars = [captured]
        child.body = [('return', [('call', ('var', captured), [])])]
        main = Func(0)
        main.body = [
            ('local', [captured], [('k', None)]),
            ('local', [callback], [('func', child, [('var', captured)])]),
        ]

        self.assertIsNotNone(_find_nil_var_callee(main))

    def test_allows_captured_local_assigned_before_its_call(self):
        callback = Var(('r', 0, 0))
        captured = Var(('r', 0, 1))
        child = Func(1)
        child.upvars = [captured]
        child.body = [('return', [('call', ('var', captured), [])])]
        main = Func(0)
        main.body = [
            ('local', [captured], [('k', None)]),
            ('local', [callback], [('func', child, [('var', captured)])]),
            ('s', ('asg', [('var', captured)], ('g', 'makeCallback'))),
        ]

        self.assertIsNone(_find_nil_var_callee(main))

    def test_detects_call_through_nil_upvalue(self):
        captured = Var(('c', ('site', 1)))
        target = Var(('c', ('site', 2)))
        child = Func(1)
        child.upvars = [captured]
        child.body = [('return', [('call', ('up', 0), [('k', 1)])])]
        main = Func(0)
        main.body = [
            ('local', [captured], [('k', None)]),
            ('local', [target], [('func', child, [('var', captured)])]),
        ]

        self.assertIsNotNone(_find_nil_var_callee(main))

    def test_repairs_self_recursive_upvalue_when_cell_matches_function_local(self):
        cell = ('c', ('site', 1))
        captured = Var(cell)
        target = Var(cell)
        child = Func(1)
        child.upvars = [captured]
        child.body = [('return', [('call', ('up', 0), [('k', 1)])])]
        main = Func(0)
        main.body = [
            ('local', [captured], [('k', None)]),
            ('local', [target], [('func', child, [('var', captured)])]),
        ]

        self.assertEqual(_repair_recursive_nil_captures(main), 1)
        self.assertEqual(main.body[0], ('local', [captured], None))
        self.assertEqual(main.body[-1], ('s', ('asg', [('var', captured)], ('var', target))))
        self.assertIsNone(_find_nil_var_callee(main))


class DispatcherTests(unittest.TestCase):
    def test_structures_loop_after_both_branch_predecessors_of_a_join(self):
        blocks = {i: Block(i, []) for i in (0, 3, 4, 5, 6, 9)}
        blocks[0].term = ('cond', ('var', 'condition'), 4, 3)
        blocks[0].succ = [4, 3]
        blocks[3].term = ('goto', 4)
        blocks[3].succ = [4]
        blocks[4].term = ('goto', 6)
        blocks[4].succ = [6]
        blocks[6].term = ('cond', ('var', 'keepGoing'), 5, 9)
        blocks[6].succ = [5, 9]
        blocks[5].term = ('goto', 6)
        blocks[5].succ = [6]
        blocks[9].term = ('ret', [])

        self.assertEqual(_single_natural_loop_order(blocks), [0, 3, 4, 6, 5, 9])
        self.assertFalse(_contains_goto(Structurer(blocks).run()))

    def test_structures_loop_with_multiple_conditional_back_edges(self):
        ids = (0, 3, 4, 7, 8, 9, 12, 15, 18, 21, 24)
        blocks = {i: Block(i, []) for i in ids}
        blocks[0].term = ('cond', ('var', 'start'), 4, 3)
        blocks[0].succ = [4, 3]
        blocks[3].term = ('goto', 4)
        blocks[3].succ = [4]
        blocks[4].term = ('cond', ('var', 'ready'), 8, 7)
        blocks[4].succ = [8, 7]
        blocks[7].term = ('ret', [])
        blocks[8].term = ('goto', 21)
        blocks[8].succ = [21]
        blocks[21].term = ('cond', ('var', 'hasNext'), 9, 24)
        blocks[21].succ = [9, 24]
        blocks[9].term = ('cond', ('var', 'skip'), 21, 12)
        blocks[9].succ = [21, 12]
        blocks[12].term = ('cond', ('var', 'valid'), 21, 15)
        blocks[12].succ = [21, 15]
        blocks[15].term = ('cond', ('var', 'inRange'), 21, 18)
        blocks[15].succ = [21, 18]
        blocks[18].term = ('goto', 21)
        blocks[18].succ = [21]
        blocks[24].term = ('ret', [])

        order = _single_natural_loop_order(blocks)
        self.assertIsNotNone(order)
        self.assertEqual(order[order.index(21):order.index(21) + 5], [21, 9, 12, 15, 18])
        self.assertFalse(_contains_goto(Structurer(blocks).run()))

    def test_structures_single_natural_iterator_loop_with_misordered_block_ids(self):
        # The iterator/header is block 4, although the CFG IDs place it after
        # the body blocks. Dominator-based layout should put it before them.
        blocks = {i: Block(i, []) for i in range(6)}
        blocks[0].term = ('goto', 4)
        blocks[0].succ = [4]
        blocks[4].term = ('cond', ('cmp', '~=', ('var', 'key'), ('k', None)), 1, 5)
        blocks[4].succ = [1, 5]
        blocks[1].term = ('cond', ('cmp', '==', ('var', 'kind'), ('k', 'table')), 2, 3)
        blocks[1].succ = [2, 3]
        blocks[2].stmts = [('asg', [('var', Var(('r', 0, 1)))], ('call', ('var', Var(('r', 0, 2))), []))]
        blocks[2].term = ('goto', 4)
        blocks[2].succ = [4]
        blocks[3].stmts = [('asg', [('var', Var(('r', 0, 3)))], ('var', Var(('r', 0, 4))))]
        blocks[3].term = ('goto', 4)
        blocks[3].succ = [4]
        blocks[5].term = ('ret', [('var', Var(('r', 0, 0)))])

        body = Structurer(blocks).run()
        self.assertFalse(_contains_goto(body))
        self.assertTrue(any(node[0] == 'while' for node in body))

    def test_irreducible_multi_entry_cycle_stays_on_dispatcher_fallback(self):
        blocks = {i: Block(i, []) for i in range(4)}
        blocks[0].term = ('cond', ('var', Var(('r', 0, 0))), 1, 2)
        blocks[0].succ = [1, 2]
        blocks[1].term = ('goto', 3)
        blocks[1].succ = [3]
        blocks[2].term = ('goto', 3)
        blocks[2].succ = [3]
        blocks[3].term = ('cond', ('var', Var(('r', 0, 1))), 1, 2)
        blocks[3].succ = [1, 2]

        structured = Structurer(blocks).run()
        self.assertTrue(_contains_goto(structured))
        fallback = _state_machine_body(blocks)
        self.assertFalse(_contains_goto(fallback))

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
