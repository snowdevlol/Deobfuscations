import unittest
from renamer.variable_renamer import rename_source
from renamer.lexer import tokenize


class LuauTests(unittest.TestCase):
    def test_type_annotations_are_preserved(self):
        src = "local L0_1: string = 'ok'\nlocal L1_1: number = 4\nprint(L0_1, L1_1)\n"
        result = rename_source(src)
        self.assertIn("local UnknownVariable1: string = 'ok'", result.source)
        self.assertIn("local UnknownVariable2: number = 4", result.source)

    def test_type_alias_and_exported_type_are_not_value_names(self):
        src = "export type User<T> = { name: T }\nlocal L0_1: User<string> = {name = 'a'}\n"
        result = rename_source(src)
        self.assertTrue(result.source.startswith("export type User<T> = { name: T }"))
        self.assertIn("local UnknownVariable1: User<string>", result.source)

    def test_generic_function_and_function_scope(self):
        src = "local function L0_1<T>(arg: T): T\n return arg\nend\n"
        result = rename_source(src)
        self.assertIn("local function UnknownVariable1<T>(arg: T): T", result.source)
        self.assertIn("return arg", result.source)

    def test_compound_assignment_and_type_cast(self):
        src = "local L0_1: number = 1\nL0_1 += 2\nlocal L1_1 = L0_1 :: number\n"
        result = rename_source(src)
        self.assertIn("UnknownVariable1 += 2", result.source)
        self.assertIn("UnknownVariable1 :: number", result.source)

    def test_typeof_keeps_referenced_local_name_stable(self):
        src = "local L0_1 = game.Players.LocalPlayer\nlocal L1_1: typeof(L0_1) = L0_1\nprint(L1_1)\n"
        result = rename_source(src)
        self.assertIn("local L0_1 = game.Players.LocalPlayer", result.source)
        self.assertIn("typeof(L0_1)", result.source)
        self.assertTrue(any(s.original_name == "L0_1" and s.protected_by_type for s in result.analysis.symbols))

    def test_backtick_interpolation_expression_is_bound(self):
        src = "local L0_1 = 'world'\nlocal L1_1 = `hello {L0_1}`\nprint(L1_1)\n"
        result = rename_source(src)
        self.assertIn("`hello {UnknownVariable1}`", result.source)
        self.assertIn("print(UnknownVariable2)", result.source)

    def test_lexer_handles_luau_attributes_and_varargs(self):
        values = [t.value for t in tokenize("@native local function f(...: any) return ... end")]
        self.assertIn("@", values)
        self.assertIn("...", values)
        self.assertIn("native", values)


if __name__ == "__main__":
    unittest.main()
