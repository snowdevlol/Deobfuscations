"""Synthetic must-dataflow tests for cached VM assignments."""
import unittest

from inspect_v13 import Unsupported
from test_vm_statements import sample_model
from vm_cache import resolve_caches


class CacheAnalysisTests(unittest.TestCase):
    def test_cache_setup_dominates_assignment(self):
        model = sample_model(True).expressions
        root = {b's': {1: {b'n': 10, b'G': {10: [14, 27, 20, 0],
                                             20: [13, 27, 30, 0],
                                             30: [11, 189, 0, 0]}}}, b'h': {11: []}}
        resolved, unresolved = resolve_caches(root, model, verified_fused=True)
        self.assertEqual(len(resolved), 1)
        self.assertFalse(unresolved)
        self.assertEqual(resolved[(1, 20)].kind, 'cached-assignment')
        self.assertEqual(resolved[(1, 20)].value, (0, 7))

    def test_branch_bypassing_setup_is_unresolved(self):
        model = sample_model(True).expressions
        model.slots.append(12)
        model.names[12] = 'dU'
        root = {b's': {1: {b'n': 10, b'G': {
            10: [10, 189, 0, 0], 20: [14, 27, 40, 0],
            30: [15, 27, 40, 0], 40: [13, 27, 50, 0],
            50: [11, 189, 0, 0]}}}, b'h': {10: [20, 30], 11: []}}
        resolved, unresolved = resolve_caches(root, model, verified_fused=True)
        self.assertFalse(resolved)
        self.assertEqual(unresolved, {(1, 40)})

    def test_bad_setup_rejects_non_cache_target(self):
        model = sample_model(True).expressions
        model.operands[14] = [1, 1]
        root = {b's': {1: {b'n': 10, b'G': {10: [14, 27, 20, 0],
                                             20: [11, 189, 0, 0]}}}, b'h': {11: []}}
        with self.assertRaises(Unsupported):
            resolve_caches(root, model, verified_fused=True)


if __name__ == '__main__':
    unittest.main()
