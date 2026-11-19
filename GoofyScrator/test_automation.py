"""Regression checks for the fast parser, batch discovery and cache invalidation."""
import contextlib
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from luaparser import ast
from lua_parse import parse
from runner import Cache, discover, main, process


class FastParserTests(unittest.TestCase):
    def test_upstream_ast_matches_for_lua_syntax(self):
        expressions = (
            '-2^2 + 3*4 // 2 % 3', '2^3^2', '"a".."b".."c"',
            '1 | 2 ~ 3 & 4 << 2 >> 1', 'not a and b or c',
            '(obj.f)(x, y.z)', 'factory()()[x]:method({a=1,[2]=3,4})',
            '(function(a,...) if a then return ... else return nil end end)(1,2)',
            '{["key"]=function() return x end; foo=2; 3,}',
            '"\\000\\255\\x41"', '[=[long\nstring]=]',
        )
        statements = (
            '(obj.f)(1); (obj.g)(2); return (factory())',
            'local a,b=1,2; while a<3 do a=a+1 end; return a,b',
            'for i=1,4,2 do print(i) end; for k,v in pairs(t) do t[k]=v end',
            'local function f(x) repeat x=x-1 until x<1; return x end; return f(3)',
            'function t.foo:bar(x) do return self,x end end',
            '::again:: if x then goto again elseif y then return 1 else return 2 end',
            'local x <const> = 1; return x',
            '-- head\nlocal a={ -- field\nx=1}; return a.x -- tail\n',
        )
        for text in tuple('return '+x for x in expressions)+statements:
            with self.subTest(text=text):
                self.assertEqual(ast.to_lua_source(ast.parse(text)), ast.to_lua_source(parse(text)))

    def test_invalid_syntax_is_rejected(self):
        for text in ('return 1 +', 'return f(,)', 'local = 2', 'return "unterminated'):
            with self.subTest(text=text), self.assertRaises(ast.SyntaxException):
                parse(text)


class AutomationTests(unittest.TestCase):
    def test_recursive_discovery_accepts_text_and_deduplicates(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory); nested=root/'nested'; nested.mkdir()
            source=nested/'input.txt'; source.write_text('return ({}):run()')
            (root/'plain.lua').write_text('print("plain Lua")')
            (root/'output.deobfuscated.lua').write_text('return ({}):run()')
            self.assertEqual(discover([root,source]),[source])

    def test_cache_tracks_content_mode_engine_and_force(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory); source=root/'input.lua'; output=root/'output.lua'
            source.write_text('first'); cache=Cache(root/'cache','engine-one')
            report={'syntax_checked':True,'functions':1,'instructions':1}
            with patch('runner.deobfuscate', return_value=('return 42\n',report)) as analyze:
                self.assertFalse(process(source,output,cache)['cache_hit'])
                output.write_text('edited')
                self.assertTrue(process(source,output,cache)['cache_hit'])
                self.assertEqual(output.read_text(),'return 42\n')
                self.assertEqual(analyze.call_count,1)
                source.write_text('changed')
                self.assertFalse(process(source,output,cache)['cache_hit'])
                self.assertFalse(process(source,output,cache,register_ir=True)['cache_hit'])
                self.assertFalse(process(source,output,Cache(root/'cache','engine-two'))['cache_hit'])
                self.assertFalse(process(source,output,cache,force=True)['cache_hit'])
                self.assertEqual(analyze.call_count,5)

    def test_corrupt_cache_is_ignored(self):
        with tempfile.TemporaryDirectory() as directory:
            cache=Cache(Path(directory),'engine'); key=cache.key(b'source',False)
            path=Path(directory)/(key+'.json');path.write_text('{incomplete')
            self.assertIsNone(cache.read(key))
            cache.write(key,'return 1',{'syntax_checked':True})
            path.write_text(path.read_text().replace('return 1','return 9'))
            self.assertIsNone(cache.read(key))

    def test_one_failure_does_not_stop_other_inputs(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory); first=root/'one.lua'; second=root/'two.txt'
            first.touch();second.touch()
            from deobf import Unsupported
            with patch('runner.process',side_effect=[Unsupported('unsupported'),{'cache_hit':False,'elapsed_seconds':0}]) as run:
                with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
                    self.assertEqual(main([str(first),str(second)]),1)
                self.assertEqual(run.call_count,2)

    def test_same_stem_lua_and_text_get_separate_outputs(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory); lua=root/'same.lua'; text=root/'same.txt'
            lua.touch();text.touch()
            with patch('runner.process',return_value={'cache_hit':False,'elapsed_seconds':0}) as run:
                with contextlib.redirect_stdout(io.StringIO()):self.assertEqual(main([str(lua),str(text)]),0)
                self.assertEqual([call.args[1].name for call in run.call_args_list],
                                 ['same.lua.deobfuscated.lua','same.txt.deobfuscated.lua'])


if __name__=='__main__':unittest.main(verbosity=2)
