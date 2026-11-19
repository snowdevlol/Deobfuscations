"""Synthetic Lua-subset lowering tests. Generated Lua is parsed, not run."""
import unittest
from luaparser import ast, astnodes as N
from inspect_v13 import Unsupported
from lua_subset import lower_subset
from vm_model import ExpressionModel


def fixture():
    names = {'t': 1, 'sk': 2, 'J': 3, 'zE': 4, 'op': 5, 'ng': 6, 'dU': 7}
    # Operand-list container slots are intentionally not opcodes.
    slots = [1, 2, 3, 99, 99, 4, 5, 99, 6, 7]
    operands = {4: [3], 5: [2], 6: [5, 4], 7: [1], 8: [1], 9: [8]}
    model = ExpressionModel(slots, operands, {1: [1, 0], 2: [1, 0]}, names,
                            {3: ('string', b'example\x00\"\\')})
    root = {b's': {9: {b'n': 10, b'X': [1], b'p': [], b'J': [], b'j': 0,
                       b'G': {10: [7, 189, 0, 0], 20: [6, 27, 40, 0],
                              30: [10, 189, 0, 0], 40: [9, 189, 0, 0]}}},
            b'h': {7: [20, 30], 10: [40], 9: []}}
    return root, model


class LuaSubsetTests(unittest.TestCase):
    def lower(self, root, model):
        return lower_subset(root, 9, model, verified_compiler=True, verified_literals=True, verified_runtime=True)

    def test_escapes_literals_and_preserves_branch(self):
        root, model = fixture()
        output = self.lower(root, model)
        tree = ast.parse(output)
        self.assertTrue(any(isinstance(n, N.If) for n in ast.walk(tree)))
        self.assertEqual(sum(isinstance(n, N.Return) for n in ast.walk(tree)), 3)
        self.assertIn('if registers[1] then', output)
        self.assertIn('\\000\\034\\092', output)
        self.assertNotIn('loadstring', output)
        self.assertNotIn('goto', output)

    def test_provenance_and_captures_fail_closed(self):
        root, model = fixture()
        with self.assertRaises(Unsupported): lower_subset(root, 9, model)
        with self.assertRaises(Unsupported): lower_subset(root, 9, model, verified_compiler=True)
        with self.assertRaises(Unsupported): lower_subset(root, 9, model, verified_compiler=True, verified_literals=True)
        with self.assertRaises(Unsupported): lower_subset(root, 9, model, verified_compiler=1, verified_literals=True, verified_runtime=True)
        root[b's'][9][b'p'] = [1]
        with self.assertRaises(Unsupported): self.lower(root, model)
        root, model = fixture()
        root[b's'][9][b'J'] = [1]
        with self.assertRaises(Unsupported): self.lower(root, model)

    def test_unsupported_expression_and_bad_number(self):
        root, model = fixture()
        model.constants[3] = ('number', b'1e100')
        with self.assertRaises(Unsupported): self.lower(root, model)
        root, model = fixture()
        model.constants[3] = ('number', b'9007199254740992')
        with self.assertRaises(Unsupported): self.lower(root, model)
        root, model = fixture()
        # An operator potentially invokes metamethods; unsupported for now.
        model.slots[2] = 8
        model.names[8] = 'e'
        model.operands[3] = [1, 1]
        with self.assertRaises(Unsupported): self.lower(root, model)

    def test_bad_targets_and_control_flow_rejected(self):
        root, model = fixture()
        model.metadata[2] = [1, 2]
        with self.assertRaises(Unsupported): self.lower(root, model)
        root, model = fixture()
        root[b'h'][10] = [10]
        with self.assertRaises(Unsupported): self.lower(root, model)
        root, model = fixture()
        root[b's'][9][b'j'] = 2
        with self.assertRaises(Unsupported): self.lower(root, model)

    def test_calls_varargs_and_extra_rhs_are_preserved(self):
        root, model = fixture()
        # Slot 11 is varargs; slot 12 calls the parameter with one plain arg.
        model.slots.extend([8, 9, 99])
        model.names.update({8: 'bw', 9: 'aL'})
        model.operands[12] = [1, 13]
        model.operands[13] = [3]
        model.operands[4] = [3, 12]  # extra RHS must still be evaluated
        model.operands[8] = [1, 11]
        root[b's'][9][b'j'] = 1
        output = self.lower(root, model)
        ast.parse(output)
        self.assertIn('return function(arg_1, ...)', output)
        self.assertIn('return registers[1], ...', output)
        self.assertIn('(registers[1])(', output)
        # Non-last call arguments need sequencing which this subset cannot prove.
        model.memo.clear()
        model.operands[13] = [12]
        with self.assertRaises(Unsupported): self.lower(root, model)

    def test_local_cells_initialization_and_sequential_writes(self):
        root, model = fixture()
        root[b's'][9][b'J'] = {1: True}
        model.metadata[1] = [1, 1]
        model.metadata[2] = [1, 1]
        model.operands[5] = [2, 2]
        model.operands[4] = [3, 1]
        output = self.lower(root, model)
        ast.parse(output)
        self.assertIn('cells[1] = {arg_1}', output)
        self.assertIn('if cells[1][1] then', output)
        self.assertIn('local value_1, value_2 = ', output)
        self.assertLess(output.index('cells[1][1] = value_1'), output.index('cells[1][1] = value_2'))
        # Initialization replaces the cell object, rather than writing into it.
        model.memo.clear()
        model.slots[5] = 10
        model.names[10] = 'LF'
        output = self.lower(root, model)
        ast.parse(output)
        self.assertIn('cells[1] = {value_1}', output)
        self.assertIn('cells[1] = {value_2}', output)

    def test_index_targets_capture_object_and_key_before_rhs(self):
        root, model = fixture()
        model.slots[1] = 8
        model.names[8] = 'Ro'
        model.operands[2] = [1, 3]
        model.operands[5] = [2, 2]
        output = self.lower(root, model)
        ast.parse(output)
        object1 = output.index('local target_object_1 = registers[1]')
        key1 = output.index('local target_key_1 = ', object1)
        object2 = output.index('local target_object_2 = ', key1)
        key2 = output.index('local target_key_2 = ', object2)
        rhs = output.index('local value_1, value_2 = ', key2)
        self.assertLess(object1, key1)
        self.assertLess(key1, object2)
        self.assertLess(object2, key2)
        self.assertLess(key2, rhs)
        self.assertIn('target_object_1[target_key_1] = value_1', output)
        self.assertIn('target_object_2[target_key_2] = value_2', output)
        # Index targets under initialization are not represented as writes.
        model.memo.clear()
        model.slots[5] = 9
        model.names[9] = 'LF'
        with self.assertRaises(Unsupported):
            self.lower(root, model)
        # Calls in the object or key need explicit sequencing and are rejected.
        model.memo.clear()
        model.slots[5] = 4
        model.slots.extend([10, 99])
        model.names[10] = 'aL'
        model.operands[11] = [1, 12]
        model.operands[12] = []
        model.operands[2] = [11, 3]
        with self.assertRaises(Unsupported):
            self.lower(root, model)

    def test_cache_lowering_requires_opt_in_and_a_dominating_definition(self):
        from test_vm_statements import sample_model
        model = sample_model(True).expressions
        root = {b's': {9: {b'n': 10, b'X': [], b'p': [], b'J': [], b'j': 0,
                           b'G': {10: [14, 27, 20, 0], 20: [13, 27, 30, 0],
                                  30: [11, 189, 0, 0]}}}, b'h': {11: []}}
        with self.assertRaises(Unsupported):
            self.lower(root, model)
        for mode, target in ((0, 'registers[7] = value_1'),
                             (1, 'cells[7][1] = value_1'),
                             (2, 'cells[7] = {value_1}')):
            model.metadata[14][2] = mode
            for flow in ('acyclic', 'dispatcher'):
                output = lower_subset(root, 9, model, verified_compiler=True,
                                      verified_literals=True, verified_runtime=True,
                                      verified_cache=True, control_flow=flow)
                ast.parse(output)
                self.assertIn(target, output)
                self.assertLess(output.index('local value_1 = '), output.index(target))
                self.assertNotIn('local target_cell =', output)
        # A control-flow path bypassing the setup must fail closed.
        model.slots.append(12)
        model.names[12] = 'dU'
        root[b's'][9][b'G'] = {10: [10, 189, 0, 0], 20: [14, 27, 40, 0],
                               30: [15, 189, 0, 0], 40: [13, 27, 50, 0],
                               50: [11, 189, 0, 0]}
        root[b'h'] = {10: [20, 30], 15: [40], 11: []}
        with self.assertRaises(Unsupported):
            lower_subset(root, 9, model, verified_compiler=True,
                         verified_literals=True, verified_runtime=True,
                         verified_cache=True, control_flow='dispatcher')

    def test_single_cell_assignment_captures_target_before_rhs(self):
        root, model = fixture()
        model.metadata[2] = [1, 1]  # target cell
        model.slots.extend([8, 99])
        model.names[8] = 'aL'
        model.operands[11] = [1, 12]
        model.operands[12] = []
        model.operands[4] = [11]
        output = self.lower(root, model)
        ast.parse(output)
        self.assertLess(output.index('local target_cell = cells[1]'),
                        output.index('local value_1 = (registers[1])()'))
        self.assertIn('target_cell[1] = value_1', output)
        # The general multi-target VM path performs cell writes after the RHS.
        model.memo.clear()
        model.operands[5] = [2, 2]
        output = self.lower(root, model)
        ast.parse(output)
        self.assertNotIn('local target_cell =', output)
        self.assertEqual(output.count('cells[1][1] = value_'), 2)

    def test_fused_cell_write_captures_target_before_rhs(self):
        from test_vm_statements import sample_model
        model = sample_model(True).expressions
        model.metadata[8] = [9896]  # cell-write then register
        model.slots.extend([13, 99])
        model.names[13] = 'aL'
        model.operands[15] = [1, 16]
        model.operands[16] = []
        model.operands[3] = [15]
        root = {b's': {9: {b'n': 10, b'X': [], b'p': [], b'J': [], b'j': 0,
                           b'G': {10: [8, 27, 20, 0], 20: [11, 189, 0, 0]}}},
                b'h': {11: []}}
        output = self.lower(root, model)
        ast.parse(output)
        self.assertLess(output.index('local target_cell = cells[7]'),
                        output.index('local value_1 = ('))
        self.assertIn('target_cell[1] = value_1', output)

    def test_tail_return_preserves_all_call_results(self):
        root, model = fixture()
        model.slots.extend([8, 9, 99])
        model.names.update({8: 'aL', 9: 'ST'})
        model.operands[11] = [1, 13]
        model.operands[13] = []
        model.operands[12] = [11]
        root[b's'][9][b'G'][40][0] = 12
        root[b'h'][12] = []
        for flow in ('acyclic', 'dispatcher'):
            output = lower_subset(root, 9, model, verified_compiler=True,
                                  verified_literals=True, verified_runtime=True,
                                  control_flow=flow)
            ast.parse(output)
            self.assertIn('return (registers[1])()', output)

    def test_verified_fused_writes_are_lowered_sequentially(self):
        from test_vm_statements import sample_model
        model = sample_model(True).expressions
        root = {b's': {9: {b'n': 10, b'X': [], b'p': [], b'J': [], b'j': 0,
                           b'G': {10: [8, 27, 20, 0], 20: [11, 189, 0, 0]}}},
                b'h': {11: []}}
        output = self.lower(root, model)
        ast.parse(output)
        self.assertEqual(output.count('registers[7] = value_1'), 2)
        self.assertEqual(output.count('local value_1 = '), 2)
        self.assertLess(output.index('registers[7] = value_1'),
                        output.rindex('local value_1 = '))

    def test_opt_in_dispatcher_preserves_cycle_and_ordered_edges(self):
        root, model = fixture()
        # Branch true assigns then loops; false exits via jump and return.
        root[b's'][9][b'G'][20][2] = 10
        with self.assertRaises(Unsupported):
            self.lower(root, model)
        output = lower_subset(root, 9, model, verified_compiler=True,
                              verified_literals=True, verified_runtime=True,
                              control_flow='dispatcher')
        ast.parse(output)
        self.assertIn('local pc = 10', output)
        self.assertIn('while true do', output)
        self.assertEqual(output.count('pc = 10'), 2)
        self.assertIn('pc = 20', output)
        self.assertIn('pc = 30', output)
        self.assertIn('pc = 40', output)
        self.assertNotIn('goto', output)
        self.assertNotIn('loadstring', output)
        with self.assertRaises(Unsupported):
            lower_subset(root, 9, model, verified_compiler=True,
                         verified_literals=True, verified_runtime=True,
                         control_flow='unknown')
        model.slots[5] = 123456  # Unsupported node: never emit a partial program.
        with self.assertRaises(Unsupported):
            lower_subset(root, 9, model, verified_compiler=True,
                         verified_literals=True, verified_runtime=True,
                         control_flow='dispatcher')

    def test_effect_call_statement_and_reject_multiple_effectful_values(self):
        root, model = fixture()
        model.slots.extend([8, 9, 99])
        model.names.update({8: 'aL', 9: 'nm'})
        model.operands[11] = [1, 13]
        model.operands[13] = []
        model.operands[12] = [11]
        root[b's'][9][b'G'][20][0] = 12
        output = self.lower(root, model)
        ast.parse(output)
        self.assertIn('(registers[1])()', output)
        root, model = fixture()
        model.slots.extend([8, 99])
        model.names[8] = 'aL'
        model.operands[11] = [1, 12]
        model.operands[12] = []
        model.operands[4] = [11, 3]
        with self.assertRaises(Unsupported): self.lower(root, model)


if __name__ == '__main__': unittest.main()
