import unittest
from pathlib import Path
from antlr4 import InputStream
from luaparser.parser.LuaLexer import LuaLexer
from strip_comments import strip_comments


def code_tokens(source):
    return [(token.type, token.text) for token in LuaLexer(InputStream(source)).getAllTokens()
            if token.channel == 0]


class StripComments(unittest.TestCase):
    def test_line_and_trailing_comments(self):
        src = 'local a = 1 -- note\n-- whole line\nlocal b = 2\n'
        self.assertEqual(strip_comments(src), 'local a = 1\nlocal b = 2\n')

    def test_dashes_inside_strings_are_kept(self):
        src = 'print("a -- b")\nprint(\'x -- y\')\nlocal s = "q\\" -- still string"\n'
        self.assertEqual(strip_comments(src), src)

    def test_long_strings_and_long_comments(self):
        src = 'local s = [[ -- keep ]]\n--[[ drop\nme ]]\nlocal t = [==[ -- keep ]==]\n--[==[ x ]==] local u = 1\n'
        self.assertEqual(strip_comments(src), 'local s = [[ -- keep ]]\nlocal t = [==[ -- keep ]==]\n local u = 1\n'.replace('\n local', '\nlocal'))

    def test_keep_prefix_only_for_whole_line_comments(self):
        keep = ('-- EXPERIMENTAL PARTIAL LIFT.',)
        src = '-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL\n-- drop me\nx = 1 -- EXPERIMENTAL PARTIAL LIFT. trailing\n'
        self.assertEqual(strip_comments(src, keep), '-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL\nx = 1\n')

    def test_blank_lines_collapsed_and_idempotent(self):
        src = 'a = 1\n\n-- c\n\n\n-- d\nb = 2\n'
        once = strip_comments(src)
        self.assertEqual(once, 'a = 1\n\nb = 2\n')
        self.assertEqual(strip_comments(once), once)

    def test_multiline_strings_keep_every_byte(self):
        src = 'local x = [=[ a  \n\n   b \n]=]\nlocal y = "a\\z  \n   -- still string" -- drop\n'
        out = strip_comments(src)
        self.assertIn('[=[ a  \n\n   b \n]=]', out)
        self.assertIn('"a\\z  \n   -- still string"', out)
        self.assertEqual(code_tokens(out), code_tokens(src))

    def test_removed_block_comment_does_not_join_tokens(self):
        src = 'local value = true--[[comment]]and false\n'
        out = strip_comments(src)
        self.assertEqual(code_tokens(out), code_tokens(src))
        self.assertIn('true and false', out)

    def test_keep_unresolved_annotations_and_count(self):
        src = '-- no\nx = 1 -- UNRESOLVED important\n-- UNRESOLVED metadata\n'
        out, count = strip_comments(src, keep_contains=('UNRESOLVED',), return_count=True)
        self.assertEqual(count, 1)
        self.assertIn('x = 1 -- UNRESOLVED important', out)
        self.assertIn('-- UNRESOLVED metadata', out)
        self.assertNotIn('-- no', out)

    def test_fixture_code_tokens_preserved_statically(self):
        fixture_dir = Path(__file__).resolve().parent / 'tests' / 'fixtures'
        for filename in ('raw_lift.lua', 'raw_lift_rev12.lua', 'rev12_nocomments.lua'):
            with self.subTest(filename=filename):
                source = (fixture_dir / filename).read_text(encoding='utf8')
                self.assertEqual(code_tokens(strip_comments(source)), code_tokens(source))

    def test_invalid_string_raises(self):
        with self.assertRaises(ValueError):
            strip_comments('local s = "unterminated\n')

    def test_code_tokens_unchanged(self):
        src = 'r1 = f(a, "--") -- c1\n  r2 = {1, 2} --[[ c2 ]]\nreturn r1 .. r2 -- c3\n'
        out = strip_comments(src)
        self.assertEqual([l.strip() for l in out.splitlines()],
                         ['r1 = f(a, "--")', 'r2 = {1, 2}', 'return r1 .. r2'])


if __name__ == '__main__':
    unittest.main()
