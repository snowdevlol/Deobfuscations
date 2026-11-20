"""Synthetic static lexical lifting tests. Neither Lua input nor output is run."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from cfg_structurer import FlatBlock
from inspect_v13 import Unsupported
from lexical_v13 import Context, LexicalRenderer, render_lexical
from vm_model import Expr
from vm_statements import Stmt
from test_readable_v13 import parse, synthetic


def proto(entry=1, captures=(), params=(), cell_params=None):
    return {b'n': entry, b'p': list(captures), b'X': list(params), b'J': cell_params or {}, b'j': 0}


def graph_renderer(graph, p=None, enclosing=(), protos=None):
    p = p or proto()
    ctx = Context({b's': protos or {1: p}}, None, None, False)
    return LexicalRenderer(p, graph, ctx, set(enclosing), (1,))


class LexicalTests(unittest.TestCase):
    def test_nested_closure_captures_lexical_local(self):
        parent, child = proto(), proto(captures=(5,))
        graphs = {
            1: {1: FlatBlock(Stmt('fused', children=(
                Stmt('fused-write', ('cell-new', 5), (Expr('constant-number', b'7'),)),
                Stmt('fused-write', ('register', 2), (Expr('closure', 2),)),
            )), (2,)), 2: FlatBlock(Stmt('return', expressions=(Expr('register', 2),)), ())},
            2: {1: FlatBlock(Stmt('return', expressions=(Expr('cell', 5),)), ())},
        }
        ctx = Context({b's': {1: parent, 2: child}}, None, None, False)
        ctx.graphs = graphs
        result = 'return ' + ctx.function(1, set(), ())
        parse(result)
        self.assertIn('local L_5, r_2', result)
        self.assertIn('L_5 = 7', result)
        self.assertIn('r_2 = function()', result)
        self.assertIn('return L_5', result)
        self.assertNotIn('cells[', result)
        self.assertNotIn('factories[', result)

    def test_cell_reinitialization_and_loop_allocation_are_rejected(self):
        new = Stmt('fused-write', ('cell-new', 5), (Expr('constant-number', b'1'),))
        duplicate = {1: FlatBlock(new, (2,)), 2: FlatBlock(new, (3,)), 3: FlatBlock(Stmt('return'), ())}
        with self.assertRaises(Unsupported):
            graph_renderer(duplicate)
        loop = {1: FlatBlock(new, (1,))}
        with self.assertRaises(Unsupported):
            graph_renderer(loop)
        with self.assertRaises(Unsupported):
            graph_renderer({1: FlatBlock(new, (2,)), 2: FlatBlock(Stmt('return'), ())},
                           proto(captures=(5,)), enclosing=(5,))

    def test_cell_must_exist_on_every_path_before_capture_or_read(self):
        new = Stmt('fused-write', ('cell-new', 5), (Expr('constant-number', b'1'),))
        branch = {1: FlatBlock(Stmt('branch', expressions=(Expr('register', 9),)), (2, 3)),
                  2: FlatBlock(new, (4,)), 3: FlatBlock(Stmt('jump'), (4,)),
                  4: FlatBlock(Stmt('return', expressions=(Expr('cell', 5),)), ())}
        with self.assertRaises(Unsupported):
            graph_renderer(branch)
        branch[4] = FlatBlock(Stmt('return', expressions=(Expr('closure', 2),)), ())
        with self.assertRaises(Unsupported):
            graph_renderer(branch, protos={1: proto(), 2: proto(captures=(5,))})

    def test_parameters_become_regular_lua_parameters(self):
        graph = {1: FlatBlock(Stmt('return', expressions=(Expr('cell', 5), Expr('register', 6))), ())}
        renderer = graph_renderer(graph, proto(params=(5, 6), cell_params={5: True}))
        source = renderer.render_function()
        parse('return ' + source)
        self.assertTrue(source.startswith('function(L_5, r_6)'))
        self.assertNotIn('local L_5', source)
        self.assertIn('return L_5, r_6', source)

    def test_lifted_literal_effect_remains_valid_luau(self):
        graph = {1: FlatBlock(Stmt('return'), ())}
        renderer = graph_renderer(graph)
        class Decoder:
            def candidate(self, expr):
                return b'text' if expr.kind == 'call' else None
        renderer.context.decoder = Decoder()
        renderer.statement(Stmt('effect', expressions=(Expr('call', children=(Expr('register', 1),)),)), 0)
        source = '\n'.join(renderer.lines)
        self.assertEqual(source, 'do local _discard = "text" end')
        parse(source)

    def test_generic_synthetic_result_is_valid_and_no_vm_tables(self):
        root, model, records = synthetic()
        source, _, _ = render_lexical(root, model, records)
        parse(source)
        self.assertIn('if r_1 then', source)
        self.assertNotIn('local pc', source)
        self.assertNotIn('factories[', source)
        self.assertNotIn('cells[', source)

    @unittest.skipUnless(os.environ.get('GOOFY_V13_SAMPLE'), 'private sample not supplied')
    def test_private_sample_readable_lexical_output(self):
        from candidate_listing import extract_candidate_data
        root, model, records, details = extract_candidate_data(Path(os.environ['GOOFY_V13_SAMPLE']).read_text('ascii'), include_details=True)
        source, count, missing = render_lexical(root, model, records, details)
        parse(source)
        self.assertGreater(count, 1)
        self.assertEqual(missing, 0)
        self.assertNotIn('factories[', source)
        self.assertNotIn('cells[', source)
        self.assertNotIn('local pc', source)
        self.assertIn('unresolved("constant slot 533")', source)
        compiler = os.environ.get('GOOFY_LUAU_COMPILE')
        if compiler:
            with tempfile.TemporaryDirectory() as directory:
                path = Path(directory) / 'output.luau'
                path.write_text(source, encoding='ascii')
                subprocess.run([compiler, '--null', str(path)], check=True, capture_output=True, timeout=20)
