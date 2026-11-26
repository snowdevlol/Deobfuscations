# SPDX-License-Identifier: AGPL-3.0-only
import os
import io
from contextlib import redirect_stdout, redirect_stderr
from unittest import mock
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import cleaner


class CleanerTests(unittest.TestCase):
    def test_literals_comments_and_token_boundaries(self):
        data = (b'local a="-- not comment \\\" end" -- comment\r\n'
                b"local b='quote \\\' -- kept'\n"
                b'local c=[==[-- long\r\n[=[x]=] ]==]\n'
                b'local d=1--[=[multiline\r\ncomment]=]+2\n'
                b'local e=5- -- tail\n-2\n')
        cleaned, count = cleaner.strip_comments(data)
        self.assertEqual(count, 3)
        self.assertEqual(cleaned, (b'local a="-- not comment \\\" end"  \r\n'
                b"local b='quote \\\' -- kept'\n"
                b'local c=[==[-- long\r\n[=[x]=] ]==]\n'
                b'local d=1 \r\n+2\nlocal e=5-  \n-2\n'))
        self.assertEqual(cleaner.strip_comments(cleaned), (cleaned, 0))

    def test_escaped_newlines_z_and_hashbang_are_preserved(self):
        data = b'#!/usr/bin/lua -- directive\r\nlocal s="a\\\r\nb\\z \n  c--d" --remove\n'
        out, count = cleaner.strip_comments(data)
        self.assertEqual(count, 1)
        self.assertEqual(out, b'#!/usr/bin/lua -- directive\r\nlocal s="a\\\r\nb\\z \n  c--d"  \n')

    def test_fail_closed_invalid_or_ambiguous_input(self):
        for data in (b'"unclosed', b"'raw\nnewline'", b'[=[unterminated',
                     b'--[==[unterminated', b'`hello {1}` -- x', b'print(1)\x00',
                     b'-- UNLIFTED unknown opcode\nprint(1)',
                     b'-- unknown frontier: continuation not inferred\n'):
            with self.subTest(data=data), self.assertRaises(cleaner.CleanError):
                cleaner.strip_comments(data)
        with self.assertRaises(cleaner.CleanError):
            cleaner.strip_comments(b'x' * (cleaner.MAX_INPUT + 1))

    def test_literal_markers_and_backticks_are_not_comments(self):
        data = b'print("UNLIFTED -- `", [=[-- UNRESOLVED `]=]) -- remove\n'
        self.assertEqual(cleaner.strip_comments(data)[0], b'print("UNLIFTED -- `", [=[-- UNRESOLVED `]=])  \n')

    def test_generated_pseudocode_preserves_unknowns_and_auxiliary_words(self):
        raw = (b'-- UNVERIFIED CANDIDATE PSEUDOCODE, NOT ORIGINAL OR EXECUTABLE LUA.\n'
               b'-- prototype 0: parameters=0\nfunction prototype_0(...) -- symbolic\n'
               b'  ::L1::  -- opcode\n  UNLIFTED(UNKNOWN, a=1)\n'
               b'  -- AUX_WORD(3): setlist-extra-word abcdef01 (not assumed executable)\n'
               b'  -- unknown frontier: continuation not inferred\n'
               b'  -- UNRESOLVED successors: L2, OUT_OF_RANGE(9)\nend\n')
        result = cleaner.clean_generated_pseudocode(raw)
        self.assertIn(b'UNLIFTED(UNKNOWN, a=1)', result)
        self.assertIn(b'AUX_WORD(3, "setlist-extra-word", "abcdef01")', result)
        self.assertIn(b'UNRESOLVED_CONTINUATION()', result)
        self.assertIn(b'UNRESOLVED_SUCCESSORS("L2, OUT_OF_RANGE(9)")', result)
        self.assertNotIn(b'--', result)
        with self.assertRaises(cleaner.CleanError):
            cleaner.strip_comments(raw)
        with self.assertRaises(cleaner.CleanError):
            cleaner.clean_generated_pseudocode(b'print(1) -- arbitrary input')
        with self.assertRaises(cleaner.CleanError):
            cleaner.clean_generated_pseudocode(raw.replace(b'  UNLIFTED(UNKNOWN, a=1)', b'  -- UNLIFTED_NEW: unsupported diagnostic'))

    def test_generated_clean_cli_matches_pseudocode_renderer(self):
        base = [sys.executable, str(ROOT/'inner_image.py'), str(ROOT/'samples/sample_escapes.lua'),
                '--seed', '2363405184', '--layout', '1,2,3,0', '--pseudo']
        raw = subprocess.run(base, capture_output=True, check=True, timeout=20).stdout
        expected = subprocess.run(base + ['--clean'], capture_output=True, check=True, timeout=20).stdout
        with tempfile.TemporaryDirectory() as directory:
            input_path = Path(directory)/'in.txt'
            output_path = Path(directory)/'out.txt'
            input_path.write_bytes(raw)
            result = subprocess.run([sys.executable, str(ROOT/'cleaner.py'), str(input_path),
                                     '--generated-pseudo', '-o', str(output_path)],
                                    capture_output=True, timeout=20)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(b'non-executable pseudocode', result.stderr)
            self.assertEqual(output_path.read_bytes(), expected)
            again = subprocess.run([sys.executable, str(ROOT/'cleaner.py'), str(input_path),
                                    '--generated-pseudo', '-o', str(output_path)], capture_output=True)
            self.assertNotEqual(again.returncode, 0)
            self.assertEqual(output_path.read_bytes(), expected)
            failure = subprocess.run([sys.executable, str(ROOT/'cleaner.py'), str(input_path)], capture_output=True)
            self.assertNotEqual(failure.returncode, 0)
            self.assertFalse(failure.stdout)

    def test_source_cli_applies_cleaner_and_keeps_warning_outside_output(self):
        import inner_image
        import source_recovery
        output, warnings = io.StringIO(), io.StringIO()
        with mock.patch.object(source_recovery, 'render', return_value='local x="a--b" -- remove\nreturn x\n'):
            with redirect_stdout(output), redirect_stderr(warnings):
                code = inner_image.main([str(ROOT/'samples/sample_escapes.lua'), '--source',
                                         '--seed', '2363405184', '--layout', '1,2,3,0'])
        self.assertEqual(code, 0)
        self.assertEqual(output.getvalue(), 'local x="a--b"  \nreturn x\n')
        self.assertIn('unverified source-like candidate', warnings.getvalue())

    @unittest.skipUnless(os.environ.get('LUA51') and os.environ.get('LUAC51'), 'requires trusted Lua 5.1 tools')
    def test_trusted_fixture_syntax_and_behavior(self):
        source = b'local x = 10--[=[tokens\nremain separate]=] - -2\nlocal s = [=[-- data\nkeep]=]\nprint(x,s,"a--b") -- removed\n'
        cleaned, _ = cleaner.strip_comments(source)
        subprocess.run([os.environ['LUAC51'], '-p', '-'], input=cleaned, capture_output=True, check=True)
        def run(program):
            return subprocess.run([os.environ['LUA51'], '-'], input=program,
                                  capture_output=True, check=True, timeout=10).stdout
        self.assertEqual(run(source), run(cleaned))


if __name__ == '__main__':
    unittest.main()
