"""Tests for conservative, non-executing bootstrap entry analysis."""
import unittest
from bootstrap_entry import find_return_candidates
from inspect_v13 import Unsupported
from vm_model import ExpressionModel


def example(with_effect=False):
    names = {'sk': 2, 'ij': 21, 'LF': 3, 't': 20, 'ng': 8, 'nm': 22, 'aL': 23}
    slots = [2, 21, 99, 99, 3, 20, 99, 8, 22, 23, 99]
    operands = {3: [1], 4: [2], 5: [3, 4], 7: [6], 8: [7], 9: [10], 10: [6, 11], 11: []}
    metadata = {1: [7, 0], 2: [100], 6: [7, 0]}
    blocks = {10: [5, 27, 20, 0], 20: [8, 189, 0, 0]}
    if with_effect:
        blocks = {10: [5, 27, 15, 0], 15: [9, 27, 20, 0], 20: [8, 189, 0, 0]}
    root = {b'v': 99, b's': {99: {b'X': [], b'n': 10, b'G': blocks}, 100: {}}, b'h': {8: []}}
    return root, ExpressionModel(slots, operands, metadata, names, {})


class BootstrapEntryTests(unittest.TestCase):
    def test_straight_line_candidate(self):
        root, model = example()
        self.assertEqual(find_return_candidates(root, model), (100,))

    def test_unknown_call_invalidates_candidates(self):
        root, model = example(with_effect=True)
        self.assertEqual(find_return_candidates(root, model), (None,))

    def test_isolated_registers_is_explicit_and_conditional(self):
        root, model = example(with_effect=True)
        self.assertEqual(find_return_candidates(root, model), (None,))
        self.assertEqual(find_return_candidates(root, model, isolated_registers=True), (100,))
        with self.assertRaises(Unsupported):
            find_return_candidates(root, model, isolated_registers=1)

    def test_effectful_return_expression_invalidates_later_register(self):
        root, model = example()
        # Return a call first and a captured register second.
        model.operands[7] = [10, 6]
        self.assertEqual(find_return_candidates(root, model), (None, None))

    def test_missing_closure_and_loop_fail_closed(self):
        root, model = example()
        del root[b's'][100]
        with self.assertRaises(Unsupported): find_return_candidates(root, model)
        root, model = example()
        root[b's'][99][b'G'][10][2] = 10
        with self.assertRaises(Unsupported): find_return_candidates(root, model)


if __name__ == '__main__':
    unittest.main()
