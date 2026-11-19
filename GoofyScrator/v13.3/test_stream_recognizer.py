"""Synthetic IR and CFG tests; no input-defined code is run."""
import copy
import unittest
from unittest.mock import patch

from inspect_v13 import Unsupported
from vm_model import Expr, ExpressionModel
from vm_statements import Stmt
from stream_recognizer import recognize_stream


def reg(n): return Expr('register', n)
def cell(n): return Expr('cell', n)
def number(n): return Expr('constant-number', str(n).encode('ascii'))
def string(s): return Expr('constant-string', s)
def op(name, a, b): return Expr('binary', name, (a, b))
def length(a): return Expr('unary', '#', (a,))
def index(a, b): return Expr('index', children=(a, b))
def call(*a): return Expr('call', children=a)
def target(n): return Expr('target-register', n)
def write(n, expr): return Stmt('fused-write', ('register', n), (expr,))
def assign(target, expr): return Stmt('assign', 1, (target, expr))
def append():
    return assign(Expr('target-index', children=(reg(5), op('+', length(reg(5)), number(1)))), reg(6))


def fixture():
    i, state = reg(7), reg(4)
    period = op('%', i, number(11))
    state_update = op('%', op('+', op('+', op('*', state, number(17)), number(19)),
                              op('*', period, op('+', period, number(2)))), number(251))
    key = op('%', op('+', state, call(cell(9), op('/', state, number(256)))), number(256))
    byte = op('%', op('-', index(reg(1), i), key), number(256))
    output = op('..', reg(6), index(reg(2), op('+', byte, number(1))))
    state_out = Expr('table', children=tuple(Expr('array-field', children=(op('%', op('+', op('*', state, number(a)), number(b)), number(251)),)) for a, b in ((2, 3), (4, 5), (6, 7), (8, 9))))
    statements = {
        1: Stmt('branch', expressions=(op('~=', cell(8), number(123)),)),
        2: Stmt('effect', expressions=(call(Expr('environment-index', children=(string(b'error'),)), string(b'synthetic')),)),
        3: Stmt('fused', children=(Stmt('fused-write', ('cell-write', 8), (Expr('constant-nil'),)),
                                  write(4, number(12)), write(5, Expr('table')), write(6, string(b'')))),
        4: Stmt('numeric-loop-init', 10, (number(1), length(reg(1)), number(1))),
        5: Stmt('numeric-loop-check', 10, (target(7),)),
        6: Stmt('fused', children=(write(4, state_update), write(6, output))),
        7: Stmt('branch', expressions=(op('==', length(reg(6)), number(4)),)),
        8: append(),
        9: assign(target(6), string(b'')),
        10: Stmt('numeric-loop-advance', 10),
        11: Stmt('branch', expressions=(op('>', length(reg(6)), number(0)),)),
        12: append(),
        13: assign(Expr('target-cell', 10), state_out),
        14: Stmt('tail-return', expressions=(call(reg(3), reg(5)),)),
    }
    edges = {1:[2,3], 2:[3], 3:[4], 4:[5], 5:[6,11], 6:[7], 7:[8,10], 8:[9], 9:[10], 10:[5], 11:[12,13], 12:[13], 13:[14], 14:[]}
    blocks = {n:[n,189,0,0] for n in statements}
    root = {b's': {1: {b'G':blocks, b'n':1, b'X':[1,2,3], b'p':[8,9,10], b'j':0}}, b'h':edges}
    return root, statements


class StreamRecognizerTests(unittest.TestCase):
    def analyze(self, root, statements, verified=True):
        model = ExpressionModel([], {}, {}, {}, {})
        with patch('stream_recognizer.StatementModel') as builder:
            builder.return_value.statement.side_effect = lambda node: statements[node]
            return recognize_stream(root, 1, model, verified_fused=verified)

    def test_recognizes_bounded_synthetic_shape(self):
        root, statements = fixture()
        got = self.analyze(root, statements)
        self.assertEqual((got.seed, got.multiplier, got.increment, got.period, got.offset, got.modulus), (12,17,19,11,2,251))
        self.assertEqual(got.state_coefficients, ((2,3),(4,5),(6,7),(8,9)))
        self.assertEqual((got.guard_cell, got.floor_cell, got.output_state_cell), (8,9,10))

    def test_rejects_unverified_or_changed_graph(self):
        root, statements = fixture()
        with self.assertRaises(Unsupported): self.analyze(root, statements, False)
        root[b'h'][7] = [10,8]
        with self.assertRaises(Unsupported): self.analyze(root, statements)
        root, statements = fixture()
        root[b's'][1][b'G'][15] = [15,189,0,0]
        root[b'h'][15] = []
        statements[15] = Stmt('jump')
        with self.assertRaises(Unsupported): self.analyze(root, statements)

    def test_rejects_changed_floor_and_output(self):
        root, statements = fixture()
        altered = copy.deepcopy(statements)
        altered[13] = assign(Expr('target-cell', 10), Expr('table'))
        with self.assertRaises(Unsupported): self.analyze(root, altered)
        root[b's'][1][b'p'] = [8,10]
        with self.assertRaises(Unsupported): self.analyze(root, statements)
        root, statements = fixture()
        root[b's'][1][b'H'] = 0  # Lua considers zero truthy.
        with self.assertRaises(Unsupported): self.analyze(root, statements)
        root, statements = fixture()
        statements[7] = Stmt('branch')
        with self.assertRaises(Unsupported): self.analyze(root, statements)


if __name__ == '__main__': unittest.main()
