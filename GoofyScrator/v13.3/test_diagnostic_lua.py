"""Synthetic VM listing tests. Syntax is checked without executing Lua."""
import unittest
from luaparser import ast
from diagnostic_lua import render_listing
from inspect_v13 import Unsupported
from test_lua_program import fixture


class DiagnosticListingTests(unittest.TestCase):
    def example(self):
        root, model = fixture()
        root[b'B'] = model.slots
        root[b'M'] = model.operands
        return root, model

    def test_listing_is_labeled_disabled_and_syntactically_valid(self):
        root, model = self.example()
        output = render_listing(root, model, verified_compiler=True)
        ast.parse(output)
        self.assertIn('NOT executable or verified', output)
        self.assertIn('error("Diagnostic listing only', output)
        self.assertIn('::L10::', output)
        self.assertIn('functions[2] = function(...)', output)
        self.assertIn('unknown("cell initialization requires lowering")', output)

    def test_rejects_unverified_or_invalid_graphs(self):
        root, model = self.example()
        with self.assertRaises(Unsupported): render_listing(root, model)
        root[b's'][1][b'G'][10][2] = 999
        with self.assertRaises(Unsupported): render_listing(root, model, verified_compiler=True)


if __name__ == '__main__': unittest.main()
