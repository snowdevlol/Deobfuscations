"""Synthetic statement and fused-handler tests; no sample data or execution."""
import unittest

from inspect_v13 import Unsupported
from vm_model import Expr, ExpressionModel
from vm_statements import StatementModel


def sample_model(verified=False):
    opcodes = {'J': 1, 'sk': 2, 'LF': 3, 'zE': 4, 'nm': 5, 'cm': 6,
               'op': 7, 'ng': 8, 'IA': 9, 'QU': 10, 'aC': 11}
    slots = [1, 2, 99, 99, 3, 4, 5, 6, 6, 7, 8, 9, 10, 11]
    operands = {3: [1], 4: [2], 5: [4, 3], 6: [4, 3], 7: [1],
                8: [5, 6], 9: [5, 7], 10: [1], 11: [3], 12: [1, 1, 1], 14: [13, 1]}
    metadata = {2: [7, 0], 8: [4445], 9: [4445], 12: [11], 14: [120, 113, 0]}
    expressions = ExpressionModel(slots, operands, metadata, opcodes, {1: ('string', b'synthetic')})
    return StatementModel(expressions, verified_fused=verified)


class StatementModelTests(unittest.TestCase):
    def test_assign_return_and_loop_remain_symbolic(self):
        model = sample_model()
        assign = model.statement(5)
        self.assertEqual(assign.kind, 'assign-initialize')
        self.assertEqual(assign.value, 1)
        self.assertEqual(assign.expressions[0], Expr('target-register', 7))
        self.assertEqual(model.statement(11).kind, 'return')
        self.assertEqual(model.statement(12).kind, 'numeric-loop-init')
        self.assertEqual(model.statement(12).value, 11)

    def test_fused_schema_is_opt_in_and_strict(self):
        self.assertEqual(sample_model().statement(8).kind, 'unresolved-fused-handler')
        fused = sample_model(True).statement(8)
        self.assertEqual(fused.kind, 'fused')
        self.assertEqual([child.value for child in fused.children], [('register', 7), ('register', 7)])
        with self.assertRaises(Unsupported): sample_model(True).statement(9)
        model = sample_model(True)
        model.expressions.metadata[8] = [99999]
        with self.assertRaises(Unsupported): model.statement(8)

    def test_cache_is_preserved_as_unresolved(self):
        model = sample_model(True)
        self.assertEqual(model.statement(13).kind, 'unresolved-cached-assignment')
        self.assertEqual(model.statement(14).kind, 'unresolved-cache-setup')
        model.expressions.metadata[14] = [1]
        with self.assertRaises(Unsupported): model.statement(14)

    def test_invalid_target_is_rejected(self):
        model = sample_model()
        model.expressions.operands[4] = [1]
        with self.assertRaises(Unsupported): model.statement(5)


if __name__ == '__main__':
    unittest.main()
