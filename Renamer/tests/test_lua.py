import unittest
from renamer.variable_renamer import rename_source
from renamer.scope_analyzer import analyze


class LuaTests(unittest.TestCase):
    def test_basic_locals_and_global_preservation(self):
        src = "local L0_1 = 4\nprint(L0_1)\n"
        result = rename_source(src)
        self.assertEqual(result.source, src)
        self.assertEqual(result.analysis.symbols[0].inferred_type, "Number")
        self.assertEqual(result.analysis.symbols[0].semantic_confidence, "low")
        self.assertIn("print", result.source)

    def test_shadowed_names_bind_to_nearest_scope(self):
        src = "local L0_1 = 10\nlocal function Test()\n local L0_1 = 20\n return L0_1\nend\nprint(L0_1)\n"
        result = rename_source(src)
        declarations = [s for s in result.analysis.symbols if s.original_name == "L0_1"]
        self.assertEqual(len(declarations), 2)
        self.assertEqual([s.use_count for s in declarations], [1, 1])
        self.assertEqual(result.source, src)

    def test_multiple_assignment_and_returns_keep_bindings(self):
        src = "local L0_1, L1_1 = 1, 2\nlocal function f() return L0_1, L1_1 end\nlocal a, b = f()\n"
        result = rename_source(src)
        self.assertIn("local L0_1, L1_1 = 1, 2", result.source)
        self.assertIn("return L0_1, L1_1", result.source)
        self.assertIn("local a, b = f()", result.source)
        self.assertEqual(result.analysis.symbols[0].initial_tokens[0].value, "1")
        self.assertEqual(result.analysis.symbols[1].initial_tokens[0].value, "2")
        self.assertTrue(result.analysis.symbols[0].returned)
        self.assertTrue(result.analysis.symbols[1].returned)

    def test_function_multiple_return_values_infer_types_by_position(self):
        src = "local function values() return 7, 'text' end\nlocal L0_1, L1_1 = values()\n"
        result = rename_source(src)
        function, first, second = result.analysis.symbols
        self.assertEqual(len(function.return_value_groups), 1)
        self.assertEqual(len(function.return_value_groups[0]), 2)
        self.assertEqual(first.inferred_type, "Number")
        self.assertEqual(second.inferred_type, "String")
        self.assertIn("local L0_1, L1_1 = values()", result.source)

    def test_tables_keys_and_property_names_are_unchanged(self):
        src = "local L0_1 = {Name = 'x', value = 2}\nprint(L0_1.Name, L0_1.value)\n"
        result = rename_source(src)
        self.assertIn("local Data = {Name = 'x', value = 2}", result.source)
        self.assertIn("Data.Name", result.source)
        self.assertIn("Data.value", result.source)

    def test_metatable_and_methods_without_semantic_evidence_are_preserved(self):
        src = "local L0_1 = {}\nsetmetatable(L0_1, {__index = function(self, key) return self[key] end})\n"
        result = rename_source(src)
        self.assertIn("local L0_1 = {}", result.source)
        self.assertIn("__index", result.source)
        self.assertIn("function(self, key)", result.source)

    def test_loops_conditions_and_continue_keyword(self):
        src = "for L0_1 = 1, 3 do\n if L0_1 > 1 then continue end\n print(L0_1)\nend\n"
        result = rename_source(src)
        self.assertEqual(result.source, src)
        loop_variable = next(s for s in result.analysis.symbols if s.kind == "loop-variable")
        self.assertGreaterEqual(loop_variable.read_count, 2)

    def test_closure_capture_and_mutation_are_recorded(self):
        src = "local L0_1 = 0\nlocal function increment() L0_1 += 1; return L0_1 end\n"
        result = rename_source(src)
        symbol = next(s for s in result.analysis.symbols if s.original_name == "L0_1")
        self.assertIn("local Count = 0", result.source)
        self.assertIn("Count += 1", result.source)
        self.assertIn("return Count", result.source)
        self.assertTrue(symbol.captured)
        self.assertTrue(symbol.mutated_in_closure)
        self.assertGreaterEqual(symbol.write_count, 2)
        self.assertTrue(symbol.returned)

    def test_safe_empty_local_cleanup_only(self):
        src = "local L0_1\nlocal L1_1 = sideEffect()\nprint(L1_1)\n"
        result = rename_source(src, cleanup=True)
        self.assertEqual(result.cleanup_count, 1)
        self.assertNotIn("local L0_1", result.source)
        self.assertIn("sideEffect()", result.source)
        self.assertIn("local L1_1 = sideEffect()", result.source)


if __name__ == "__main__":
    unittest.main()
