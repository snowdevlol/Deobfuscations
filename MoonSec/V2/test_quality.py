#!/usr/bin/env python3
"""Regression tests for safe MoonSec V2 source reconstruction improvements."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import main  # noqa: E402


class ReconstructionQualityTests(unittest.TestCase):
    def parse(self, source):
        parser = main.Prs(main.lex(source))
        ast = parser.blk()
        self.assertEqual(parser.cur().k, "eof")
        return ast

    def test_rendered_output_has_arena_brand_and_keeps_lua_body(self):
        source = "local v1=2;return v1"
        output = main.rend(self.parse(source), source)
        self.assertTrue(output.startswith("-- Arena Deobfuscation\n"))
        self.assertTrue(output.endswith("-- Arena Deobfuscation\n"))
        self.assertIn("return 2", output)

    def test_confident_roblox_name_is_camel_cased(self):
        ast = self.parse('local v1 = game:GetService("Players").LocalPlayer')
        names = main.Rn(ast)
        rendered = main.Em(nms=names.map).bs(ast)
        self.assertIn("local localPlayer =", rendered)
        self.assertNotIn("local v1 =", rendered)

    def test_unknown_names_are_not_invented(self):
        ast = self.parse("local sourceValue = sourceObject")
        names = main.Rn(ast)
        rendered = main.Em(nms=names.map).bs(ast)
        self.assertIn("local sourceValue = sourceObject", rendered)

    def test_getgenv_alias_keeps_global_property_reference(self):
        ast = self.parse(
            "local environment = getgenv()\n"
            "environment.Settings = {}\n"
            "return Settings.Enabled"
        )
        names = main.Rn(ast)
        rendered = main.Em(nms=names.map).bs(ast)
        self.assertIn("environment.Settings = {}", rendered)
        self.assertIn("return environment.Settings.Enabled", rendered)

    def test_unary_atomic_expression_drops_only_safe_parentheses(self):
        ast = self.parse("return not value")
        rendered = main.Em(nms={}).bs(ast)
        self.assertEqual(rendered.strip(), "return not value")

    def test_unary_compound_expression_keeps_parentheses(self):
        ast = self.parse("return not (left == right)")
        rendered = main.Em(nms={}).bs(ast)
        self.assertEqual(rendered.strip(), "return not ((left == right))")

    def test_luau_typed_numeric_for(self):
        ast = self.parse("for i: number = 1, 3 do print(i) end")
        rendered = main.Em(nms={}).bs(ast)
        self.assertIn("for i = 1, 3 do", rendered)

    def test_luau_typed_generic_for(self):
        ast = self.parse(
            "for key: string, value: number in pairs(items) do "
            "print(key, value) end"
        )
        rendered = main.Em(nms={}).bs(ast)
        self.assertIn("for key, value in pairs(items) do", rendered)

    def test_luau_generic_function_and_exported_type(self):
        source = (
            "export type User = { name: string }\n"
            "local function identity<T>(value: T): T return value end"
        )
        ast = self.parse(source)
        rendered = main.Em(src=source, nms={}).bs(ast)
        self.assertIn("export type User = { name: string }", rendered)
        self.assertIn("function identity(value)", rendered)

    def test_luau_cast_and_interpolated_string(self):
        source = "local value: number = (raw :: number)\nreturn `value={value}`"
        ast = self.parse(source)
        rendered = main.Em(src=source, nms={}).bs(ast)
        self.assertIn("local value", rendered)
        self.assertIn("value=", rendered)


if __name__ == "__main__":
    unittest.main()
