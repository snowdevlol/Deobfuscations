import contextlib
import io
import tempfile
import unittest
from pathlib import Path

from Renamer import main
from renamer.variable_renamer import rename_source
from renamer.validation import validate_transformation


class ValidationAndCommandTests(unittest.TestCase):
    def test_invalid_source_is_rejected_without_result(self):
        result = rename_source("local v1 = {\n")
        self.assertFalse(result.validated)
        self.assertEqual(result.source, "local v1 = {\n")
        self.assertFalse(result.renames)

    def test_dot_rename_command_writes_validated_output(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "input.luau"
            output = root / "output.luau"
            source.write_text("local v1 = game:GetService('Players')\nprint(v1)\n", encoding="utf-8")
            stdout = io.StringIO()
            with contextlib.redirect_stdout(stdout):
                code = main([".rename", str(source), "-o", str(output)])
            self.assertEqual(code, 0)
            self.assertTrue(output.exists())
            self.assertIn("Players", output.read_text(encoding="utf-8"))
            self.assertNotEqual(source.read_text(encoding="utf-8"), output.read_text(encoding="utf-8"))

    def test_validation_rejects_dangling_reference_with_same_token_count(self):
        original = "local v1 = 1\nreturn v1\n"
        changed = "local count = 1\nreturn v1\n"
        report = validate_transformation(original, changed, 1, renames={6: "count"})
        self.assertFalse(report.valid)
        self.assertTrue(any("binding" in error for error in report.errors))

    def test_validation_rejects_an_unrelated_string_change(self):
        original = "local v1 = 1\nreturn v1, 'original'\n"
        changed = "local count = 1\nreturn count, 'changed'\n"
        report = validate_transformation(original, changed, 2, renames={6: "count", 20: "count"})
        self.assertFalse(report.valid)

    def test_strings_and_comments_are_preserved_by_validation_pass(self):
        source = "-- v1\nlocal v1 = 'v1'\nprint(v1)\n"
        result = rename_source(source)
        self.assertTrue(result.validated)
        self.assertIn("-- v1", result.source)
        self.assertIn("'v1'", result.source)


if __name__ == "__main__":
    unittest.main()
