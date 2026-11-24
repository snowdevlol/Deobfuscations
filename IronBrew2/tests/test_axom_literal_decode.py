"""Lua 5.1 byte-string decoding without executing input programs."""
import os
import pathlib
import subprocess
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'vendor' / 'axom'))
from utils.eval import decode
from utils.asttools import loadast


class LiteralDecodeTests(unittest.TestCase):
    def test_mixed_short_string_and_decimal_boundaries(self):
        self.assertEqual(decode(r'abc\065\0\2559\n\t\\\"', 0),
                         b'abcA\x00\xff9\n\t\\"')
        self.assertEqual(decode(r'\001A\002', 1), b'\x00@\x03')

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixture')
    def test_parser_and_decoder_match_trusted_lua_literal(self):
        # Fixed synthetic source only; never evaluate a submitted file.
        source = r'''local value = "A\065\0\2559\n\\\""; io.write(value)'''
        literal = loadast(source)['StatementList'][0]['ExprList'][0]['Source']
        actual = subprocess.run([os.environ['LUA51'], '-e', source],
                                check=True, capture_output=True, timeout=5).stdout
        self.assertEqual(decode(literal, 0), actual)

    def test_invalid_or_truncated_escape_rejected(self):
        for value in (r'\256', 'abc\\'):
            with self.subTest(value=value), self.assertRaises(ValueError):
                decode(value, 0)

    def test_lua51_unknown_escape_and_newline(self):
        self.assertEqual(decode('a\\q\\\r\nb', 0), b'aq\nb')
