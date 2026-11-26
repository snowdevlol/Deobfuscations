# SPDX-License-Identifier: AGPL-3.0-only
import os
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from readable_source import readable


class ReadableSourceTests(unittest.TestCase):
    def test_example_preserves_local_and_length_without_guessing_original_name(self):
        source = (
            'local value_1 = "XYZ0X3Y3a21"\nprint(#value_1, value_1, value_1)\nreturn\n'
        )
        out, reason = readable(source)
        self.assertIsNone(reason)
        self.assertEqual(out, 'local v1 = "XYZ0X3Y3a21"\nprint(#v1, v1, v1)\n')

    def test_comment_markers_in_strings_are_not_comments(self):
        source = 'local value_1 = "hello--world"\nprint(value_1)\nreturn\n'
        out, reason = readable(source)
        self.assertIsNone(reason)
        self.assertEqual(out, 'local v1 = "hello--world"\nprint(v1)\n')
        with_comment = source.replace('print(value_1)', 'print(value_1) -- actual comment')
        out, reason = readable(with_comment)
        self.assertIsNotNone(reason)
        self.assertEqual(out, with_comment)

    def test_names_avoid_global_collisions_and_scope(self):
        source = "print(v1)\nlocal value_1 = get()\nprint(value_1)\nreturn\n"
        out, reason = readable(source)
        self.assertIsNone(reason)
        self.assertEqual(out, "print(v1)\nlocal v2 = get()\nprint(v2)\n")

    def test_table_assignments_and_calls_remain_ordered(self):
        source = (
            "local table_1 = {}\n(table_1)[1] = get()\nprint((table_1)[1])\nreturn\n"
        )
        out, reason = readable(source)
        self.assertIsNone(reason)
        self.assertEqual(out, "local v1 = {};\n(v1)[1] = get()\nprint((v1)[1])\n")

    def test_unsupported_constructs_are_not_changed(self):
        for source in (
            "if a then print(a) end\n",
            "local value_1 = 1\n-- comment\nprint(value_1)\n",
            "local value_1 = {}\nvalue_1 = 2\nprint(value_1)\n",
        ):
            with self.subTest(source=source):
                out, reason = readable(source)
                self.assertIsNotNone(reason)
                self.assertEqual(out, source)

    def test_cli_readable_option_contract(self):
        base = [
            sys.executable,
            str(ROOT / "inner_image.py"),
            str(ROOT / "samples/sample_escapes.lua"),
            "--seed",
            "2363405184",
            "--layout",
            "1,2,3,0",
        ]
        p = subprocess.run(
            base + ["--source", "--readable"],
            capture_output=True,
            text=True,
            check=True,
        )
        self.assertIn('local v1 = "abcd"\nprint(#v1, v1)', p.stdout)
        self.assertIn("not the original or proven equivalent", p.stderr)
        for args in (["--readable"], ["--source", "--readable", "--optimize"]):
            p = subprocess.run(base + args, capture_output=True, text=True)
            self.assertNotEqual(p.returncode, 0)
            self.assertEqual(p.stdout, "")

    def test_closure_candidate_is_multiline_without_redundant_root_return(self):
        source = ROOT / 'Samples/v0.50.0/capture_child_write.obfuscated.lua'
        result = subprocess.run([sys.executable, str(ROOT/'inner_image.py'), str(source),
                                 '--seed', '908402', '--layout', '1,2,3,0', '--source', '--readable'],
                                capture_output=True, text=True, check=True, timeout=20)
        self.assertIn('function()\n  local v1 = ', result.stdout)
        self.assertIn('\n  return v3\nend\n', result.stdout)
        self.assertFalse(result.stdout.endswith('\nreturn\n'))
        self.assertNotIn('--', result.stdout)
        self.assertIn('not the original or proven equivalent', result.stderr)

    @unittest.skipUnless(
        os.environ.get("LUAC51"), "set LUAC51 to a trusted Lua 5.1 compiler"
    )
    def test_readable_candidate_parses_without_execution(self):
        source = 'local table_1 = {}\n(table_1)[1] = "a"\nprint((table_1)[1])\nreturn\n'
        out, reason = readable(source)
        self.assertIsNone(reason)
        p = subprocess.run(
            [os.environ["LUAC51"], "-p", "-"], input=out, capture_output=True, text=True
        )
        self.assertEqual(p.returncode, 0, p.stderr)


if __name__ == "__main__":
    unittest.main()
