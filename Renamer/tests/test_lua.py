import unittest
from renamer.variable_renamer import rename_source
from renamer.scope_analyzer import analyze


class LuaTests(unittest.TestCase):
    def test_basic_locals_and_global_preservation(self):
        src = "local L0_1 = 4\nprint(L0_1)\n"
        result = rename_source(src)
        self.assertIn("local UnknownVariable1 = 4", result.source)
        self.assertIn("print(UnknownVariable1)", result.source)
        self.assertIn("print", result.source)

    def test_shadowed_names_bind_to_nearest_scope(self):
        src = "local L0_1 = 10\nlocal function Test()\n local L0_1 = 20\n return L0_1\nend\nprint(L0_1)\n"
        result = rename_source(src)
        declarations = [s for s in result.analysis.symbols if s.original_name == "L0_1"]
        self.assertEqual(len(declarations), 2)
        self.assertNotEqual(result.renames[declarations[0].token.start], result.renames[declarations[1].token.start])
        self.assertIn("return UnknownVariable2", result.source)
        self.assertIn("print(UnknownVariable1)", result.source)

    def test_multiple_assignment_and_returns(self):
        src = "local L0_1, L1_1 = 1, 2\nlocal function f() return L0_1, L1_1 end\nlocal a, b = f()\n"
        result = rename_source(src)
        self.assertIn("UnknownVariable1, UnknownVariable2 = 1, 2", result.source)
        self.assertIn("return UnknownVariable1, UnknownVariable2", result.source)
        self.assertIn("local a, b = f()", result.source)

    def test_tables_keys_and_property_names_are_unchanged(self):
        src = "local L0_1 = {Name = 'x', value = 2}\nprint(L0_1.Name, L0_1.value)\n"
        result = rename_source(src)
        self.assertIn("UnknownVariable1 = {Name = 'x', value = 2}", result.source)
        self.assertIn("UnknownVariable1.Name", result.source)

    def test_metatable_and_methods(self):
        src = "local L0_1 = {}\nsetmetatable(L0_1, {__index = function(self, key) return self[key] end})\n"
        result = rename_source(src)
        self.assertIn("UnknownVariable1", result.source)
        self.assertIn("__index", result.source)
        self.assertIn("function(self, key)", result.source)

    def test_loops_conditions_and_continue_keyword(self):
        src = "for L0_1 = 1, 3 do\n if L0_1 > 1 then continue end\n print(L0_1)\nend\n"
        result = rename_source(src)
        self.assertIn("for UnknownVariable1 = 1, 3 do", result.source)
        self.assertIn("print(UnknownVariable1)", result.source)

    def test_closure_and_upvalue(self):
        src = "local L0_1 = 1\nlocal function outer()\n return function() L0_1 += 1; return L0_1 end\nend\n"
        result = rename_source(src)
        self.assertIn("UnknownVariable1 += 1", result.source)
        self.assertIn("return UnknownVariable1", result.source)

    def test_safe_empty_local_cleanup_only(self):
        src = "local L0_1\nlocal L1_1 = sideEffect()\nprint(L1_1)\n"
        result = rename_source(src, cleanup=True)
        self.assertEqual(result.cleanup_count, 1)
        self.assertNotIn("local L0_1", result.source)
        self.assertIn("sideEffect()", result.source)
        self.assertIn("UnknownVariable1", result.source)


if __name__ == "__main__":
    unittest.main()
