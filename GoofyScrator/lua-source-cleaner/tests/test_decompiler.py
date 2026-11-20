import importlib.util
import sys
import unittest
from pathlib import Path


MODULE_PATH = Path(__file__).resolve().parents[1] / "decompiler.py"
SPEC = importlib.util.spec_from_file_location("lua_source_cleaner", MODULE_PATH)
cleaner = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = cleaner
SPEC.loader.exec_module(cleaner)


class LexerTests(unittest.TestCase):
    def test_ignores_identifiers_inside_strings_and_comments(self):
        tokens = cleaner.lex('local callback_10 = "callback_20" -- callback_30\n')
        identifiers = [token.text for token in tokens if token.kind == "identifier"]
        self.assertEqual(identifiers, ["callback_10"])

    def test_scans_long_strings_without_exposing_contents(self):
        tokens = cleaner.lex('local payload = [=[loadstring(callback_10)]=]\n')
        self.assertFalse(any(token.text == "loadstring" for token in tokens))
        self.assertTrue(any(token.kind == "string" for token in tokens))

    def test_preserves_luau_interpolated_strings_and_compound_operators(self):
        source = 'local text = `callback_10 {value}`\nvalue += 1\n'
        tokens = cleaner.lex(source)
        self.assertFalse(any(token.text == "callback_10" for token in tokens))
        self.assertTrue(any(token.text == "+=" for token in tokens))
        self.assertIn("value += 1", cleaner.format_source(source))

    def test_finds_direct_and_method_calls(self):
        tokens = cleaner.lex('game:GetService("Players")\nprint(value)\n')
        names = [call["name"] for call in cleaner.find_calls(tokens)]
        self.assertEqual(names, ["game:GetService", "print"])

    def test_finds_lua_call_sugar(self):
        tokens = cleaner.lex('warn "message"\nrequire { Name = "Module" }\n')
        names = [call["name"] for call in cleaner.find_calls(tokens)]
        self.assertEqual(names, ["warn", "require"])


class CleanupTests(unittest.TestCase):
    def test_formats_indentation_and_spacing(self):
        source = "local function f(x)\nif x==1 then\nprint(x)\nend\nlocal t = {\na = {\nb = 1,\n},\n}\nend\n"
        cleaned = cleaner.format_source(source)
        self.assertIn("if x == 1 then", cleaned)
        self.assertIn("        print(x)", cleaned)
        self.assertIn("            b = 1,", cleaned)
        self.assertIn("    }\nend", cleaned)
        self.assertTrue(cleaned.endswith("\n"))

    def test_inline_else_does_not_shift_later_code(self):
        source = "local function f(x)\nif x then print(x) else print(0) end\nreturn 1\nend\n"
        cleaned = cleaner.format_source(source)
        self.assertIn("\n    return 1\n", cleaned)

    def test_suggests_names_from_event_and_export_context(self):
        source = (
            "local function callback_12(player)\n"
            'print("Player joined:", player.Name)\n'
            "end\n"
            "service.PlayerAdded.Connect(service.PlayerAdded, callback_12)\n"
            "return { Calculate = callback_14 }\n"
        )
        suggestions = {item["from"]: item["to"] for item in cleaner.infer_names(source, cleaner.lex(source))}
        self.assertEqual(suggestions["callback_12"], "onPlayerAdded")
        self.assertEqual(suggestions["callback_14"], "calculate")

    def test_reports_vm_signals_without_running_code(self):
        source = "while true do\n  loadstring(text)\nend\n"
        signals = cleaner.find_vm_indicators(source, cleaner.lex(source))
        self.assertGreaterEqual(len(signals), 2)

    def test_strips_only_known_header_lines(self):
        source = "-- This File Deobfuscation By Test\n-- user's note\nlocal x = 1\n"
        self.assertEqual(cleaner.strip_known_tool_notes(source), "-- user's note\nlocal x = 1\n")


if __name__ == "__main__":
    unittest.main()
