"""Structured candidate tests use synthetic IR and never execute Lua."""
import contextlib
import copy
import io
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

import readable_v13

from luaparser import ast
from inspect_v13 import Unsupported
from readable_v13 import ConservativeExpressionModel, LoopRenderer, Renderer, render_candidate
from cfg_structurer import FlatBlock
from vm_statements import Stmt
from test_lua_subset import fixture
from vm_model import Expr


def parse(source):
    with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
        return ast.parse(source)


def synthetic():
    root, model = fixture()
    root[b'v'] = 9
    return root, model, {3: ('string', 69, b'example\x00"\\')}


class ReadableTests(unittest.TestCase):
    def test_structures_branch_and_local_registers_without_pc(self):
        root, model, records = synthetic()
        source, done, missing = render_candidate(root, model, records)
        parse(source)
        self.assertEqual((done, missing), (1, 0))
        self.assertIn('if r_1 then', source)
        self.assertIn('r_1 = "example\\000\\"\\\\"', source)
        self.assertNotIn('local pc', source)
        self.assertNotIn('goto ', source)
        self.assertIn('not', source.lower())  # warning: not a recovered program

    def test_unknown_tag_stays_symbolic_not_nil(self):
        root, model, records = synthetic()
        records[3] = ('unknown-tag', 49, b'')
        wrapped = ConservativeExpressionModel(model, records)
        self.assertEqual(wrapped.model(3), Expr('unresolved-constant', 3))
        source, _, _ = render_candidate(root, model, records)
        parse(source)
        self.assertIn('unresolved("constant slot 3")', source)
        self.assertNotIn('r_1 = nil', source)

    def test_cycles_are_explicitly_unresolved_not_silently_dropped(self):
        root, model, records = synthetic()
        root[b'h'][10] = [30]
        source, done, missing = render_candidate(root, model, records)
        parse(source)
        self.assertEqual((done, missing), (0, 1))
        self.assertIn('unresolved("prototype 9")', source)

    def test_method_receiver_and_untrusted_method_names(self):
        root, model, records = synthetic()
        from cfg_structurer import structure_acyclic
        graph = structure_acyclic(root, 9, model, verified_compiler=True, verified_cache=True)
        renderer = Renderer(root[b's'][9], graph)
        recv = Expr('register', 1)
        source = renderer.expression(Expr('method-call', children=(recv, Expr('constant-string', b'hello'), recv)))
        self.assertEqual(source, '(r_1):hello(r_1)')
        for name in (b'end', b'hello\nerror()', b'\xff'):
            source = renderer.expression(Expr('method-call', children=(recv, Expr('constant-string', name))))
            self.assertEqual(source, 'unresolved("expression method-call")')

    def test_numeric_loop_and_conditional_continue_are_structured(self):
        proto = {b'n': 10, b'X': [], b'p': [], b'J': [], b'j': 0}
        reg = lambda n: Expr('register', n)
        target = lambda n: Expr('target-register', n)
        num = lambda n: Expr('constant-number', str(n).encode())
        graph = {10: FlatBlock(Stmt('numeric-loop-init', 7, (num(1), num(3), num(1))), (20,)),
                 20: FlatBlock(Stmt('numeric-loop-check', 7, (target(1),)), (30, 70)),
                 30: FlatBlock(Stmt('branch', expressions=(reg(2),)), (40, 50)),
                 40: FlatBlock(Stmt('assign', 1, (target(3), reg(1))), (60,)),
                 50: FlatBlock(Stmt('jump'), (60,)),
                 60: FlatBlock(Stmt('numeric-loop-advance', 7), (20,)),
                 70: FlatBlock(Stmt('return', expressions=(reg(3),)), ())}
        source = LoopRenderer(proto, graph).render(8)
        parse(source)
        self.assertIn('local loop_7_1, limit_7, step_7', source)
        self.assertIn('while (step_7 > 0', source)
        self.assertIn('r_1 = loop_7_1', source)
        self.assertIn('loop_7_1 = loop_7_1 + step_7', source)
        self.assertNotIn('local pc', source)
        graph[50] = FlatBlock(Stmt('jump'), (70,))
        with self.assertRaises(Unsupported): LoopRenderer(proto, graph).render(8)

    def test_generic_and_plain_loops_preserve_branch_continuations(self):
        proto = {b'n': 10, b'X': [], b'p': [], b'J': [], b'j': 0}
        reg = lambda n: Expr('register', n)
        target = lambda n: Expr('target-register', n)
        graph = {10: FlatBlock(Stmt('generic-loop-init', 4, (reg(1),)), (20,)),
                 20: FlatBlock(Stmt('generic-loop-check', 4, (target(2),)), (30, 70)),
                 30: FlatBlock(Stmt('branch', expressions=(reg(3),)), (20, 40)),
                 40: FlatBlock(Stmt('jump'), (20,)),
                 70: FlatBlock(Stmt('return', expressions=(reg(2),)), ())}
        source = LoopRenderer(proto, graph).render(8)
        parse(source)
        self.assertIn('for loop_4_1 in r_1 do', source)
        self.assertIn('r_2 = loop_4_1', source)
        self.assertIn('repeat', source)
        self.assertEqual(source.count('break'), 2)
        plain = {10: FlatBlock(Stmt('branch', expressions=(reg(1),)), (20, 70)),
                 20: FlatBlock(Stmt('assign', 1, (target(2), reg(1))), (10,)),
                 70: FlatBlock(Stmt('return', expressions=(reg(2),)), ())}
        source = LoopRenderer(proto, plain).render(8)
        parse(source)
        self.assertIn('while r_1 do', source)
        self.assertIn('r_2 = r_1', source)

    def test_initialize_then_assign_respects_cell_replacement_order(self):
        root, model, records = synthetic()
        from cfg_structurer import structure_acyclic
        graph = structure_acyclic(root, 9, model, verified_compiler=True, verified_cache=True)
        renderer = Renderer(root[b's'][9], graph)
        stmt = Stmt('initialize-then-assign', expressions=(Expr('target-cell', 2), Expr('cell', 2)))
        renderer.statement(stmt, 0)
        source = '\n'.join(renderer.lines)
        self.assertLess(source.index('cells[2] = {nil}'), source.index('local value = cells[2][1]'))
        self.assertLess(source.index('local value = cells[2][1]'), source.index('cells[2][1] = value'))
        parse('local cells = {}\n' + source)

    def test_duplicate_register_targets_are_committed_in_order(self):
        root, model, records = synthetic()
        from cfg_structurer import structure_acyclic
        graph = structure_acyclic(root, 9, model, verified_compiler=True, verified_cache=True)
        renderer = Renderer(root[b's'][9], graph)
        t = Expr('target-register', 1)
        renderer.statement(Stmt('assign', 2, (t, t, Expr('constant-number', b'1'), Expr('constant-number', b'2'))), 0)
        source = '\n'.join(renderer.lines)
        self.assertIn('local value_1, value_2 = ', source)
        self.assertLess(source.index('r_1 = value_1'), source.index('r_1 = value_2'))
        parse('local r_1\n' + source)

    def test_indexed_initialization_does_not_invent_a_write(self):
        root, model, records = synthetic()
        from cfg_structurer import structure_acyclic
        graph = structure_acyclic(root, 9, model, verified_compiler=True, verified_cache=True)
        renderer = Renderer(root[b's'][9], graph)
        target = Expr('target-index', children=(Expr('register', 1), Expr('constant-number', b'1')))
        renderer.statement(Stmt('assign-initialize', 1, (target, Expr('constant-string', b'x'))), 0)
        source = '\n'.join(renderer.lines)
        self.assertIn('unresolved("indexed initialization")', source)
        self.assertNotIn('object_', source)

    def test_invalid_generated_syntax_is_not_written(self):
        with tempfile.TemporaryDirectory() as directory:
            source, dest = Path(directory)/'input.lua', Path(directory)/'output.luau'
            source.write_text('synthetic')
            with mock.patch.object(readable_v13, 'resource_limits'), \
                 mock.patch.object(readable_v13, 'extract_candidate_data', return_value=(None, None, None)), \
                 mock.patch.object(readable_v13, 'render_candidate', return_value=('local = broken', 1, 0)), \
                 contextlib.redirect_stderr(io.StringIO()):
                status = readable_v13.main(['--accept-unverified-candidates', str(source), '-o', str(dest)])
            self.assertEqual(status, 1)
            self.assertFalse(dest.exists())

    def test_invalid_input_never_creates_or_overwrites_output(self):
        with tempfile.TemporaryDirectory() as directory:
            source, dest = Path(directory)/'input.lua', Path(directory)/'output.luau'
            source.write_text('return 1')
            dest.write_text('unchanged')
            cmd = [sys.executable, str(Path(__file__).with_name('readable_v13.py')),
                   '--accept-unverified-candidates', str(source), '-o', str(dest)]
            run = subprocess.run(cmd, capture_output=True, timeout=30)
            self.assertNotEqual(run.returncode, 0)
            self.assertEqual(dest.read_text(), 'unchanged')
            dest.unlink()
            self.assertNotEqual(subprocess.run(cmd, capture_output=True, timeout=30).returncode, 0)
            self.assertFalse(dest.exists())

    @unittest.skipUnless(os.environ.get('GOOFY_V13_SAMPLE'), 'private sample not supplied')
    def test_private_sample_entry_is_structured_without_execution(self):
        from candidate_listing import extract_candidate_data
        root, model, records = extract_candidate_data(Path(os.environ['GOOFY_V13_SAMPLE']).read_text('ascii'))
        output, rendered, missing = render_candidate(root, model, records)
        parse(output)
        self.assertEqual(rendered + missing, len(root[b's']))
        self.assertGreater(rendered, 0)
        self.assertEqual(missing, 0)  # the researched external sample only
        self.assertIn('factories[' + str(root[b'v']) + '] = function(parent_cells', output)
        self.assertNotIn('local pc', output)
        self.assertNotIn('goto ', output)
        self.assertIn('unresolved("constant slot 533")', output)
        compiler = os.environ.get('GOOFY_LUAU_COMPILE')
        if compiler:
            with tempfile.TemporaryDirectory() as directory:
                target = Path(directory) / 'candidate.luau'
                target.write_text(output, encoding='ascii')
                result = subprocess.run([compiler, '--null', str(target)], capture_output=True, timeout=30)
                self.assertEqual(result.returncode, 0, 'Luau syntax compilation failed')


if __name__ == '__main__': unittest.main()
