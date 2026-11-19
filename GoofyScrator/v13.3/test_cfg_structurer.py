"""Synthetic, non-executing tests of acyclic VM control-flow structuring."""
import unittest
from inspect_v13 import Unsupported
from test_vm_statements import sample_model
from cfg_structurer import build_graph, structure_acyclic


def fixture():
    # A branch whose two arms converge on the same return.
    expressions = sample_model(True).expressions
    expressions.slots.append(12)
    expressions.names[12] = 'dU'
    root = {b's': {1: {b'n': 10, b'G': {
        10: [10, 189, 0, 0], 20: [5, 27, 40, 0],
        30: [15, 189, 0, 0], 40: [11, 189, 0, 0]}}},
        b'h': {10: [20, 30], 15: [40], 11: []}}
    return root, expressions


class CfgStructurerTests(unittest.TestCase):
    def test_branch_order_and_shared_tail(self):
        root, expressions = fixture()
        graph = structure_acyclic(root, 1, expressions, verified_compiler=True)
        self.assertEqual(graph.statement.kind, 'branch')
        yes, no = graph.successors
        self.assertEqual(yes.statement.kind, 'assign-initialize')
        self.assertEqual(no.statement.kind, 'jump')
        self.assertIs(yes.successors[0], no.successors[0])
        self.assertEqual(no.successors[0].statement.kind, 'return')

    def test_refuses_unverified_loops_and_dangling_edges(self):
        root, expressions = fixture()
        with self.assertRaises(Unsupported): structure_acyclic(root, 1, expressions)
        root[b'h'][15] = [10]
        with self.assertRaises(Unsupported): structure_acyclic(root, 1, expressions, verified_compiler=True)
        root, expressions = fixture()
        root[b'h'][10] = [20, 0]
        with self.assertRaises(Unsupported): structure_acyclic(root, 1, expressions, verified_compiler=True)

    def test_refuses_cache_and_invalid_branch_shapes(self):
        root, expressions = fixture()
        root[b's'][1][b'G'][20][0] = 14
        with self.assertRaises(Unsupported): structure_acyclic(root, 1, expressions, verified_compiler=True)
        root, expressions = fixture()
        root[b'h'][10] = [20]
        with self.assertRaises(Unsupported): structure_acyclic(root, 1, expressions, verified_compiler=True)
        root, expressions = fixture()
        root[b's'][1][b'G'][40][1] = 27
        with self.assertRaises(Unsupported): structure_acyclic(root, 1, expressions, verified_compiler=True)
        root, expressions = fixture()
        root[b's'][1][b'H'] = 0  # zero is truthy in Lua
        with self.assertRaises(Unsupported): structure_acyclic(root, 1, expressions, verified_compiler=True)

    def test_flat_graph_accepts_back_edges_but_validates_every_edge(self):
        root, expressions = fixture()
        root[b'h'][15] = [10]
        entry, graph = build_graph(root, 1, expressions, verified_compiler=True)
        self.assertEqual(entry, 10)
        self.assertEqual(graph[10].successors, (20, 30))
        self.assertEqual(graph[30].successors, (10,))
        self.assertEqual(graph[20].successors, (40,))
        root[b'h'][15] = [0]
        with self.assertRaises(Unsupported):
            build_graph(root, 1, expressions, verified_compiler=True)
        root[b'h'][15] = [True]
        with self.assertRaises(Unsupported):
            build_graph(root, 1, expressions, verified_compiler=True)
        with self.assertRaises(Unsupported):
            build_graph(root, 1, expressions, verified_compiler=1)

    def test_bounded_depth(self):
        root, expressions = fixture()
        root[b's'][1][b'n'] = 1
        root[b's'][1][b'G'] = {n: [5, 27, n+1, 0] for n in range(1, 131)}
        root[b's'][1][b'G'][131] = [11, 189, 0, 0]
        with self.assertRaises(Unsupported): structure_acyclic(root, 1, expressions, verified_compiler=True)


if __name__ == '__main__': unittest.main()
