"""Synthetic expression-model tests; no untrusted input is evaluated."""
import unittest

from inspect_v13 import Unsupported
from vm_model import Expr, ExpressionModel


class ExpressionModelTests(unittest.TestCase):
    def example(self):
        opcodes = {'J': 1, 't': 2, 'e': 3, 'aL': 4, 'xh': 5, 'PZ': 6, 'Pz': 7, 'w': 8}
        slots = [1, 2, 3, 99, 4, 5, 6, 7, 1, 99, 8]
        operands = {3: [1, 2], 4: [1, 2], 5: [3, 4], 6: [5],
                    7: [8, 10], 8: [1, 2], 10: [9], 11: [2, 1, 4]}
        return ExpressionModel(slots, operands, {2: [4, 0]}, opcodes,
                               {1: ('number', b'42'), 9: ('string', b'example')})

    def test_models_arithmetic_calls_and_single_value(self):
        model = self.example()
        expr = model.model(6)
        self.assertEqual(expr.kind, 'single-value')
        call = expr.children[0]
        self.assertEqual(call.kind, 'call')
        self.assertEqual(call.children[0].kind, 'binary')
        self.assertEqual(call.children[0].value, '+')
        self.assertEqual(call.children[1], Expr('constant-number', b'42'))
        self.assertEqual(call.children[2], Expr('register', 4))

    def test_models_keyed_and_array_fields_and_method_receiver(self):
        model = self.example()
        table = model.model(7)
        self.assertEqual([field.kind for field in table.children], ['keyed-field', 'array-field'])
        method = model.model(11)
        self.assertEqual(method.kind, 'method-call')
        self.assertEqual(method.children[0], Expr('register', 4))
        self.assertEqual(len(method.children), 4)

    def test_unknown_invalid_and_cyclic_nodes_fail_closed(self):
        model = self.example()
        with self.assertRaises(Unsupported): model.model(4)
        with self.assertRaises(Unsupported): model.model(100)
        model.operands[3] = [3, 2]
        with self.assertRaises(Unsupported): model.model(3)
        model = self.example()
        del model.constants[1]
        with self.assertRaises(Unsupported): model.model(1)
        model = self.example()
        model.metadata[2] = [4, 7]
        with self.assertRaises(Unsupported): model.model(2)

    def test_rejects_ambiguous_mapping_and_bad_data(self):
        with self.assertRaises(Unsupported): ExpressionModel([1], {}, {}, {'a': 1, 'b': 1}, {})
        with self.assertRaises(Unsupported): ExpressionModel([[]], {}, {}, {}, {})
        with self.assertRaises(Unsupported): ExpressionModel([1], {}, {}, {'t': 1}, {}).model(1)


if __name__ == '__main__':
    unittest.main()
