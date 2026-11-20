"""Differential checks ONLY on the repository's handcrafted fixtures and IR.

Never pass user files here: running Lua is not a security sandbox. Fixtures are
executed in fresh Lua runtimes, not Roblox or a Luau interpreter.
"""
import unittest
from pathlib import Path
from lupa.lua54 import LuaRuntime
from lupa.lua52 import LuaRuntime as Lua52Runtime
from readable_cleanup import cleanup
from readable import Compiler, Model, finish_models, parse_block
from test_readable_static import StubOracle, compile_loop

FIXTURES = Path(__file__).parent / 'tests' / 'behavior'
NAMES = ('Tuple', 'Closures', 'Tables', 'Metatables', 'ControlFlow', 'Strings', 'Luau', 'Behavior')


def execute(source, setup='', runtime_cls=LuaRuntime):
    # Only hardcoded synthetic sources and trusted generated test output.
    lua=runtime_cls(encoding=None, unpack_returned_tuples=True, register_eval=False,
                   register_builtins=False, max_memory=16*1024*1024)
    run=lua.eval(b'''function(source, setup)
      local env=setmetatable({}, {__index=_G})
      assert(load(setup, '@setup', 't', env))()
      local f=assert(load(source, '@fixture', 't', env))
      local count=0
      debug.sethook(function() count=count+1000; if count>1000000 then error('budget') end end, '', 1000)
      local values=table.pack(pcall(f)); debug.sethook()
      return values
    end''')
    result=run(source.encode(),setup.encode())
    return tuple(result[i] for i in range(1,result[b'n']+1))


class SyntheticDifferentialTests(unittest.TestCase):
    def test_handcrafted_cleanups(self):
        for name in NAMES:
            with self.subTest(name=name):
                source=(FIXTURES / ('Test_'+name+'.lua')).read_text()
                reference=execute(source)
                self.assertTrue(reference[0], reference)
                self.assertEqual(reference,execute(cleanup(source)))

    def test_shadowed_pack_helper_is_not_folded(self):
        source = """local log={}
        local function pack_values(x) log[1]='called'; return {x+1} end
        local p=pack_values(4)
        return p[1],log[1]
        """
        self.assertEqual(execute(source), (True,5,b'called'))
        self.assertEqual(execute(source),execute(cleanup(source)))

    def test_nil_guard(self):
        models=finish_models({1:Model(1,0,{1:parse_block('if item==nil then error(reason) end'),
                                       2:parse_block('do return item end')})})
        output=Compiler(models,StubOracle(),(1,2,3,4)).compile()
        reference='if item==nil then error(reason) end; return item'
        for setup in ('item=42;reason="oops"', 'item=nil;reason="oops"'):
            # Compare success and error presence; source locations differ.
            actual,expected=execute(output,setup),execute(reference,setup)
            self.assertEqual(actual[0],expected[0])
            if expected[0]:self.assertEqual(actual,expected)
            else:self.assertIn(b'oops',actual[1]);self.assertIn(b'oops',expected[1])

    def test_short_circuit_reconstruction_preserves_effects_and_arity(self):
        expressions=('flag and effect()', 'flag or effect()',
                     'flag and object.key', 'flag and (value + 1)')
        setup="""flag=%s;value=3;log=0
        effect=function() log=log+1; return 17,99 end
        object=setmetatable({}, {__index=function() log=log+1;return 23 end})
        """
        for expr in expressions:
            models=finish_models({1:Model(1,0,{1:parse_block('r[0]='+expr),
                                           2:parse_block('do return r[0],log end')})})
            output=Compiler(models,StubOracle(),(1,2,3,4)).compile()
            reference='local result='+expr+'; return result,log'
            for flag in ('true','false','nil'):
                for runtime in (LuaRuntime,Lua52Runtime):
                    with self.subTest(expr=expr, flag=flag, runtime=runtime.__module__):
                        expected=execute(reference,setup % flag,runtime)
                        self.assertEqual(expected,execute(output,setup % flag,runtime))
                        self.assertEqual(expected,execute(cleanup(output),setup % flag,runtime))

    def test_short_circuit_call_order_nil_arguments_and_error(self):
        expr='flag and effect(1,nil,3)'
        models=finish_models({1:Model(1,0,{1:parse_block('r[0]='+expr),
                                       2:parse_block('observe()'),
                                       3:parse_block('do return r[0],events end')})})
        output=Compiler(models,StubOracle(),(1,2,3,4)).compile()
        reference='local result='+expr+'; observe(); return result,events'
        for flag in ('true','false','nil'):
            for raises in ('true','false'):
                setup="""flag=%s; events=''; effect=function(...)
                events=events..select('#',...)..':'..tostring(select(2,...))
                if %s then error('effect-error',0) end
                return nil,99 end
                observe=function() events=events..'|observe' end
                """ % (flag,raises)
                for runtime in (LuaRuntime,Lua52Runtime):
                    with self.subTest(flag=flag,raises=raises,runtime=runtime.__module__):
                        expected=execute(reference,setup,runtime)
                        self.assertEqual(expected,execute(output,setup,runtime))
                        self.assertEqual(expected,execute(cleanup(output),setup,runtime))

    def test_synthetic_loop_count(self):
        output=compile_loop('r[5]=r[5]+1')
        reference='local n=0; for _ in pairs(data) do n=n+1 end; return n'
        for setup in ('data={}', 'data={a=1,b=2,c=3}'):
            self.assertEqual(execute(reference,setup),execute(output,setup))


if __name__=='__main__':unittest.main()
