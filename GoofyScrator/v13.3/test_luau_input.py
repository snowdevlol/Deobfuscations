"""Strict Luau input lowering tests: parsing only, no Lua execution."""
import contextlib
import io
import os
from pathlib import Path
import unittest

from inspect_v13 import Unsupported, inspect
from luau_input import lower_luau, parse_source


def ast_source(text):
    from luaparser import ast
    with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
        return ast.to_lua_source(parse_source(text)[1])


class LuauInputTests(unittest.TestCase):
    def test_type_syntax_and_numbers_lower_to_same_lua_ast(self):
        luau = '''type Pair<T> = {left: T, right: T}
export type Maybe = number?
local x: number, y: number = 0b1010_1011, 1_000
local function identity<T>(value: T, ...: string): T
    local z = (value :: T)
    return z
end
return identity(x), y, 0xFA_FF
'''
        lua = '''local x,y=171,1000
local function identity(value,...) local z=(value) return z end
return identity(x),y,0xFAFF'''
        lowered, _ = parse_source(luau)
        self.assertEqual(len(lowered), len(luau))
        self.assertEqual(lowered.count('\n'), luau.count('\n'))
        self.assertEqual(ast_source(luau), ast_source(lua))

    def test_strings_and_comments_are_untouched(self):
        luau = '''-- 0b1010_1000 type X = string
local x: number = 0b1_010
local s = 'value 0b111_000 : Foo'
local t = [==[0b111_000 -- x: number]==]
--[=[ local y: T = 0b1_111 ]=]
return x,s,t
'''
        result = lower_luau(luau)
        self.assertIn('-- 0b1010_1000 type X = string', result)
        self.assertIn("'value 0b111_000 : Foo'", result)
        self.assertIn('[==[0b111_000 -- x: number]==]', result)
        self.assertIn('--[=[ local y: T = 0b1_111 ]=]', result)
        self.assertEqual(ast_source(luau), ast_source(result))

    def test_method_colon_and_type_cast_are_distinct(self):
        src = 'function obj:method<T>(value: T): T return (value :: T) end'
        expected = 'function obj:method(value) return (value) end'
        self.assertEqual(ast_source(src), ast_source(expected))

    def test_already_supported_lua_remains_byte_for_byte_unchanged(self):
        src = 'local a = "0b11" -- type A = number\nreturn a\n'
        self.assertEqual(parse_source(src)[0], src)

    def test_unsupported_constructs_fail_closed(self):
        for src in ('local x = 1; x += 2', 'local x = if true then 1 else 2',
                    'local x = `hello {3}`', 'while true do continue end', 'return f() :: number',
                    'local x = 0b' + '1' * 54, 'local x = 0b102'):
            with self.subTest(src=src), self.assertRaises(Unsupported):
                parse_source(src)

    def test_normalization_does_not_bypass_vm_fingerprint(self):
        with self.assertRaises(Unsupported):
            inspect('type Number = number\nlocal x: Number = 0b10\nreturn x')

    @unittest.skipUnless(os.environ.get('GOOFY_V13_SAMPLE'), 'private sample not supplied')
    def test_private_sample_with_luau_types_and_numeric_literal(self):
        from tree_sitter import Language, Parser
        import tree_sitter_luau
        from candidate_listing import extract_candidate_data
        from lexical_v13 import render_lexical
        text = Path(os.environ['GOOFY_V13_SAMPLE']).read_text('ascii')
        raw = text.encode('ascii')
        tree = Parser(Language(tree_sitter_luau.language())).parse(raw)
        self.assertFalse(tree.root_node.has_error)
        pending, match = [tree.root_node], None
        while pending:
            node = pending.pop()
            if node.type == 'number' and node.is_named and raw[node.start_byte:node.end_byte] == b'173':
                match = node
                break
            pending.extend(node.children)
        self.assertIsNotNone(match)
        luau = 'type Alias = number\n' + text[:match.start_byte] + '0b1010_1101' + text[match.end_byte:]
        original = extract_candidate_data(text, include_details=True)
        modified = extract_candidate_data(luau, include_details=True)
        a, _, _ = render_lexical(*original)
        b, _, _ = render_lexical(*modified)
        self.assertEqual(a, b)  # Never write or print the private candidate.
