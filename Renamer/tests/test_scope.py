import unittest
from renamer.scope_analyzer import analyze
from renamer.variable_renamer import rename_source


class ScopeTests(unittest.TestCase):
    def test_nested_function_closure_resolves_upvalue(self):
        src = "local L0_1 = 7\nlocal function f() return function() return L0_1 end end\n"
        analysis = analyze(src)
        outer = next(s for s in analysis.symbols if s.original_name == "L0_1")
        self.assertEqual(outer.use_count, 1)
        result = rename_source(src)
        self.assertEqual(result.source, src)
        self.assertTrue(result.analysis.symbols[0].captured)

    def test_shadowed_parameter_does_not_capture_outer_local(self):
        src = "local L0_1 = 1\nlocal function f(L0_1) return L0_1 end\nprint(L0_1)\n"
        result = rename_source(src)
        locals_ = [s for s in result.analysis.symbols if s.original_name == "L0_1"]
        self.assertEqual(len(locals_), 2)
        self.assertEqual([s.use_count for s in locals_], [1, 1])
        self.assertEqual(result.source, src)
        self.assertFalse(locals_[0].captured)
        self.assertFalse(locals_[1].captured)

    def test_loop_variable_has_loop_scope(self):
        src = "local L0_1 = 99\nfor L0_1 in pairs({}) do print(L0_1) end\nprint(L0_1)\n"
        result = rename_source(src)
        self.assertEqual(result.source, src)
        symbols = [s for s in result.analysis.symbols if s.original_name == "L0_1"]
        self.assertEqual(len(symbols), 2)
        self.assertEqual([s.use_count for s in symbols], [1, 1])

    def test_nested_shadowed_symbols_get_distinct_semantic_names(self):
        src = "local L0_1 = game.Players.LocalPlayer\ndo\n local L0_1 = game.Players.LocalPlayer\n print(L0_1)\nend\nprint(L0_1)\n"
        result = rename_source(src)
        symbols = [s for s in result.analysis.symbols if s.original_name == "L0_1"]
        self.assertEqual(len(symbols), 2)
        self.assertNotEqual(result.renames[symbols[0].token.start], result.renames[symbols[1].token.start])
        self.assertIn("print(LocalPlayer_2)", result.source)
        self.assertTrue(result.source.endswith("print(LocalPlayer)\n"))

    def test_global_and_method_names_are_not_renamed(self):
        src = "local L0_1 = game\nfunction L0_1:Destroy() self.Name = 'x' end\n"
        result = rename_source(src)
        self.assertIn("function Game:Destroy()", result.source)
        self.assertIn("self.Name", result.source)


if __name__ == "__main__":
    unittest.main()
