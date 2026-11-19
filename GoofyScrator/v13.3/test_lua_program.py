"""Synthetic closure-linking tests. Generated Lua is only parsed, never run."""
import unittest
from luaparser import ast
from inspect_v13 import Unsupported
from lua_program import lower_program
from vm_model import ExpressionModel


def fixture():
    # Entry creates a local cell, creates a closure that captures it, and
    # returns the closure. The child reads the captured cell.
    slots = [2, 3, 99, 99, 4, 1, 2, 99, 99, 5, 6, 99, 7, 6, 99, 7]
    names = {'ij': 1, 'sk': 2, 'J': 3, 'LF': 4, 'zE': 5, 't': 6, 'ng': 7}
    operands = {3: [2], 4: [1], 5: [4, 3], 8: [7], 9: [6], 10: [8, 9],
                12: [11], 13: [12], 15: [14], 16: [15]}
    metadata = {1: [1, 1], 6: [2], 7: [2, 0], 11: [2, 0], 14: [1, 1]}
    model = ExpressionModel(slots, operands, metadata, names, {2: ('string', b'synthetic')})
    root = {b'v': 1, b's': {
        1: {b'X': [], b'p': [], b'J': [], b'j': 0, b'n': 10,
            b'G': {10: [5, 27, 20, 0], 20: [10, 27, 30, 0], 30: [13, 189, 0, 0]}},
        2: {b'X': [], b'p': [1], b'J': [], b'j': 0, b'n': 40,
            b'G': {40: [16, 189, 0, 0]}}},
        b'h': {13: [], 16: []}}
    return root, model


def lower(root, model):
    return lower_program(root, model, verified_compiler=True, verified_literals=True, verified_runtime=True)


class LinkedClosureTests(unittest.TestCase):
    def test_copies_cell_references_before_invocation(self):
        root, model = fixture()
        output = lower(root, model)
        ast.parse(output)
        self.assertIn('factories[1] = function(parent_cells)', output)
        self.assertIn('factories[2] = function(parent_cells)', output)
        self.assertIn('captured_cells[1] = parent_cells[1]', output)
        self.assertIn('cells[1] = captured_cells[1]', output)
        self.assertIn('cells[1] = {value_1}', output)
        self.assertIn('factories[2](cells)', output)
        self.assertTrue(output.endswith('return factories[1]({})\n'))

    def test_recursive_links_are_finite(self):
        root, model = fixture()
        model.operands[15] = [6]
        output = lower(root, model)
        ast.parse(output)
        self.assertEqual(output.count('factories[2] = function(parent_cells)'), 1)

    def test_environment_requires_explicit_cell_binding(self):
        root, model = fixture()
        # Entry assigns an environment key; child reads that key.
        model.slots[6] = 8
        model.names[8] = 'KX'
        model.operands[7] = [2]
        model.slots[13] = 9
        model.names[9] = 'wC'
        model.operands[14] = [2]
        with self.assertRaises(Unsupported):
            lower(root, model)
        output = lower_program(root, model, verified_compiler=True,
                               verified_literals=True, verified_runtime=True,
                               external_environment=True)
        ast.parse(output)
        self.assertTrue(output.startswith('return function(initial_environment)\n'))
        self.assertIn('local target_env_key = ', output)
        self.assertIn('local target_env_object = environment_cell[1]', output)
        self.assertIn('target_env_object[target_env_key] = value_1', output)
        self.assertIn('environment_cell[1][', output)
        self.assertIn('local environment_cell = {inherited_environment}', output)
        self.assertIn('factories[2](cells, environment_cell[1])', output)
        self.assertNotIn('getfenv', output)
        self.assertNotIn('_G', output)
        self.assertNotIn('_ENV', output)
        self.assertLess(output.index('local target_env_key ='),
                        output.index('local target_env_object ='))
        self.assertLess(output.index('local target_env_object ='),
                        output.index('local value_1 = factories[2](cells, environment_cell[1])'))

    def test_new_closure_can_be_a_call_target(self):
        root, model = fixture()
        model.slots.extend([8, 9, 99])
        model.names.update({8: 'aL', 9: 'xh'})
        model.operands[17] = [18, 19]
        model.operands[18] = [6]
        model.operands[19] = []
        model.operands[9] = [17]
        output = lower(root, model)
        ast.parse(output)
        self.assertIn('factories[2](cells)', output)
        self.assertIn('factories[2] = function(parent_cells)', output)

    def test_dispatcher_mode_links_a_cyclic_child(self):
        root, model = fixture()
        model.slots.append(8)
        model.names[8] = 'dU'
        root[b's'][2][b'G'][40] = [17, 189, 0, 0]
        root[b'h'][17] = [40]
        with self.assertRaises(Unsupported):
            lower(root, model)
        output = lower_program(root, model, verified_compiler=True,
                               verified_literals=True, verified_runtime=True,
                               control_flow='dispatcher')
        ast.parse(output)
        self.assertIn('factories[2] = function(parent_cells)', output)
        self.assertIn('pc = 40', output)
        self.assertEqual(output.count('while true do'), 2)

    def test_refuses_unproven_or_incomplete_program(self):
        root, model = fixture()
        with self.assertRaises(Unsupported): lower_program(root, model)
        root[b's'][2][b'p'] = [True]
        with self.assertRaises(Unsupported): lower(root, model)
        root, model = fixture()
        del root[b's'][2]
        with self.assertRaises(Unsupported): lower(root, model)
        root, model = fixture()
        root[b's'][1][b'p'] = [1]
        with self.assertRaises(Unsupported): lower(root, model)


if __name__ == '__main__': unittest.main()
