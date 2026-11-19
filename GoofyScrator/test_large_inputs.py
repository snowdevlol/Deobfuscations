"""Large-input regressions: Lua compiler limits, CFG memory and numeric semantics."""
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from lupa.lua52 import LuaRuntime

from lifter import lift
from deobf import Analyzer
from readable import Model,Compiler,Oracle,Closure,Table,finish_models,parse_block
from readable import clone


def rendered(programs):
    prototypes=[SimpleNamespace(index=index,params=0,lines=[],
                  instructions=[(pc,None,b'test') for pc in sorted(program)])
                for index,program in sorted(programs.items())]
    analyzer=SimpleNamespace(prototypes=prototypes,decode=lambda p:None,
             cell_value=1,cell_index=2,cell_registers=3,cell_open=4,
             env_member=b'env',vm={b'env':{}},runtime_name='lua52')
    class StubEngine:
        def __init__(self,a,p):self.p=p
        def instruction(self,pc,ins,name):return programs[self.p.index][pc]
    with patch('lifter.Engine',StubEngine):return lift(analyzer)[0]


class LargeInputTests(unittest.TestCase):
    def test_materialized_callbacks_keep_variadic_arguments(self):
        models=finish_models({
            1:Model(1,0,{1:parse_block('do return functions[2](env, {}) end')}),
            2:Model(2,1,{1:parse_block('do return r[0],unpack_values(args,1,args.n) end')}),
        })
        internal='local functions={[1]=function()return function()end end};local environment={}\nreturn functions[1](environment, {})(...)'
        output=Compiler(models,Oracle(internal,models,(1,2,3,4)),(1,2,3,4)).compile()
        lua=LuaRuntime(unpack_returned_tuples=True)
        callback=lua.execute(output)
        self.assertEqual(callback(5,6,None,8),(5,6,None,8))

    def test_continue_edges_and_breaks_in_while_loop(self):
        models=finish_models({1:Model(1,0,{
            1:parse_block('r[0]=0;r[1]=0'),2:parse_block('if r[0]>=n then pc=10 end'),
            3:parse_block('r[0]=r[0]+1'),4:parse_block('if r[0]%2==0 then pc=6 end'),
            5:parse_block('pc=2'),6:parse_block('r[1]=r[1]+r[0]'),
            7:parse_block('if r[0]<5 then pc=9 end'),8:parse_block('pc=10'),
            9:parse_block('pc=2'),10:parse_block('do return r[1] end'),
        })})
        internal='local functions={[1]=function()return function()end end};local environment={}\nreturn functions[1](environment, {})(...)'
        output=Compiler(models,Oracle(internal,models,(1,2,3,4)),(1,2,3,4)).compile()
        lua=LuaRuntime()
        for count,result in ((0,0),(2,2),(4,6),(7,12)):
            lua.globals().n=count;self.assertEqual(lua.execute(output),result)

    def test_large_local_scopes_preserve_values_and_captures(self):
        from scope_limit import limit_scopes
        from lua_parse import parse
        from luaparser import ast
        source='local output={}\n'+'\n'.join(f'local captured_{i}={i}; output[{i}]=function()return captured_{i} end' for i in range(1,401))+'\nreturn output'
        output=ast.to_lua_source(limit_scopes(parse(source)))
        values=LuaRuntime().execute(output)
        for i in range(1,401):self.assertEqual(values[i](),i)

    def test_dynamic_numeric_loop_preserves_randomness_and_empty_case(self):
        models=finish_models({1:Model(1,0,{
            1:parse_block('r[0]=1; r[1]=n; r[2]=1; r[3]={}'),
            2:parse_block('if (r[2]>0 and r[0]>r[1]) or (r[2]<0 and r[0]<r[1]) then pc=5 end'),
            3:parse_block('r[3][r[0]]=math.random(1,10)'),
            4:parse_block('local step=r[2]; local next=r[0]+step; r[0]=next; local limit=r[1]; if (step>0 and next<=limit) or (step<0 and next>=limit) then pc=3 end'),
            5:parse_block('do return table.concat(r[3],",") end'),
        })})
        internal='local functions={[1]=function()return function()end end};local environment={}\nreturn functions[1](environment, {})(...)'
        output=Compiler(models,Oracle(internal,models,(1,2,3,4)),(1,2,3,4)).compile()
        self.assertIn('for ',output);self.assertIn('math.random',output)
        lua=LuaRuntime()
        reference='local t={} for i=1,n do t[i]=math.random(1,10) end return table.concat(t,",")'
        for count in (0,1,4):
            lua.globals().n=count;lua.execute('math.randomseed(13)');expected=lua.execute(reference)
            lua.execute('math.randomseed(13)');self.assertEqual(lua.execute(output),expected)

    def test_while_loop_carries_scalars_and_handles_exit(self):
        models=finish_models({1:Model(1,0,{
            1:parse_block('r[0]=0'),
            2:parse_block('if r[0]>=n then pc=5 end'),
            3:parse_block('r[0]=r[0]+1'),4:parse_block('pc=2'),
            5:parse_block('do return r[0] end'),
        })})
        internal='local functions={[1]=function()return function()end end};local environment={}\nreturn functions[1](environment, {})(...)'
        output=Compiler(models,Oracle(internal,models,(1,2,3,4)),(1,2,3,4)).compile()
        lua=LuaRuntime()
        for count in (0,1,4):lua.globals().n=count;self.assertEqual(lua.execute(output),count)

    def test_deep_capture_graph_clone_preserves_cycles(self):
        root=Table();current=root
        for i in range(2000):child=Table();current.data[1]=child;current=child
        current.data[1]=root
        other=clone(root);current=other
        for i in range(2001):current=current.data[1]
        self.assertIs(current,other)

    def test_generic_loop_with_early_return(self):
        models=finish_models({1:Model(1,0,{
            1:parse_block('local f,s,c=pairs(data);r[0]=f;r[1]=s;r[2]=c'),
            2:parse_block('local v=pack_values(r[0](r[1],r[2]));r[3]=v[1];r[4]=v[2];if v[1]==nil then pc=7 else r[2]=v[1] end'),
            3:parse_block('if r[3]~=wanted then pc=6 end'),4:parse_block('do return r[4] end'),
            5:parse_block('pc=6'),6:parse_block('pc=2'),7:parse_block('do return nil end'),
        })})
        internal='local functions={[1]=function()return function()end end};local environment={}\nreturn functions[1](environment, {})(...)'
        output=Compiler(models,Oracle(internal,models,(1,2,3,4)),(1,2,3,4)).compile()
        lua=LuaRuntime();lua.globals().data=lua.table_from({'a':12,'b':23})
        for key,expected in (('a',12),('b',23),('c',None)):
            lua.globals().wanted=key;self.assertEqual(lua.execute(output),expected)

    def test_bootstrap_helpers_are_identified_through_captured_cells(self):
        analyzer=Analyzer.__new__(Analyzer)
        lua=LuaRuntime();analyzer.typ=lua.eval('type');analyzer.same=lua.eval('rawequal')
        analyzer.rawget=lua.eval('rawget');analyzer.register_key=1
        analyzer.cell_value=1;analyzer.up_candidates={2}
        vm=lua.table()
        # This test uses strings for the runtime's type labels.
        analyzer.typ=lambda value:lua.eval('type')(value).encode()
        for direct,captured,expected in ((True,False,True),(False,True,True),(False,False,False)):
            regs=lua.table_from({0:vm} if direct else {})
            cells=lua.table_from({1:lua.table_from({1:vm})} if captured else {})
            state=lua.table_from({1:regs,2:cells})
            self.assertEqual(analyzer.is_bootstrap_frame(vm,state),expected)

    def test_more_than_200_factories_compile_and_execute(self):
        programs={index:{1:[f'do return {index} end']} for index in range(1,701)}
        programs[1][1]=['do return functions[700](env, {})() end']
        code=rendered(programs)
        self.assertEqual(LuaRuntime().execute(code),700)

    def test_reading_annotated_ir_restores_chunk_return_semantics(self):
        from ir_input import read_ir
        programs={1:{pc:['r[0]=(r[0] or 0)+1'] for pc in range(1,801)}}
        programs[1][800]=['do return r[0],nil,42,nil end']
        code=rendered(programs)
        report={'vm_runtime':'lua52','prototype_details':[{'id':1,'parameters':0,'instructions':800}]}
        analyzer=read_ir(code,report)
        self.assertEqual(len(analyzer.prototypes[0].lines),800)
        from readable import make_models
        models=make_models(analyzer.prototypes)
        oracle=Oracle(code,models,(1,2,3,4),runtime='lua52')
        source=Compiler(models,oracle,(1,2,3,4)).compile()
        lua=LuaRuntime(unpack_returned_tuples=True)
        run=lua.eval('function(s)local p=table.pack(assert(load(s))());return p.n,p[1],p[2],p[3],p[4]end')
        self.assertEqual(run(source),(4,799,None,42,None))

    def test_chunked_blocks_preserve_captures_and_trailing_nil_returns(self):
        program={pc:['write_register(r, open, 0, r[0] + 1)'] for pc in range(1,801)}
        program[1]=['write_register(r, open, 0, 0)']
        program[500]=['local captured = 42',
                      'write_register(r, open, 2, function() return captured end)',
                      'write_register(r, open, 0, r[0] + 1)']
        program[800]=['do return r[0], nil, r[2](), nil end']
        code=rendered({1:program})
        lua=LuaRuntime(unpack_returned_tuples=True)
        run=lua.eval('function(s)local p=table.pack(assert(load(s))());return p.n,p[1],p[2],p[3],p[4]end')
        self.assertEqual(run(code),(4,798,None,42,None))

    def test_postdominators_for_a_diamond(self):
        model=finish_models({1:Model(1,0,{
            1:parse_block('if flag then pc = 3 end'),
            2:parse_block('pc = 4'),3:parse_block('print(3)'),
            4:parse_block('do return end'),
        })})[1]
        self.assertEqual(set(model.postdom[1]),{1,4,5})
        self.assertEqual(set(model.postdom[2] & model.postdom[3]),{4,5})

    def test_resolved_backedges_are_evaluated(self):
        models=finish_models({1:Model(1,0,{
            1:parse_block('write_register(r, open, 0, 0)'),
            2:parse_block('write_register(r, open, 0, r[0] + 1)'),
            3:parse_block('if r[0] < 7 then pc = 2 end'),
            4:parse_block('print(r[0])'),5:parse_block('do return end'),
        })})
        internal='local functions={[1]=function()return function()end end};local environment={}\nreturn functions[1](environment, {})(...)'
        oracle=Oracle(internal,models,(1,2,3,4))
        self.assertIn('print(7)',Compiler(models,oracle,(1,2,3,4)).compile())

    def test_lua52_oracle_uses_double_number_semantics(self):
        models={1:Model(1,0,{})}
        internal='local functions={[1]=function()return function()return (9007199254740992+1)-9007199254740992 end end};local environment={}\nreturn functions[1](environment, {})(...)'
        oracle=Oracle(internal,models,(1,2,3,4),runtime='lua52')
        closure=Closure(models[1],Table(),oracle.abstract_environment())
        self.assertEqual(oracle.evaluate(closure,[]),[0])

    def test_constant_numeric_loop_with_runtime_break_stays_a_loop(self):
        models=finish_models({1:Model(1,0,{
            1:parse_block('write_register(r, open, 0, 1)\nwrite_register(r, open, 1, 3)\nwrite_register(r, open, 2, 1)'),
            2:parse_block('if r[0] > r[1] then pc = 7 end'),
            3:parse_block('if stop(r[0]) then pc = 7 end'),
            4:parse_block('seen(r[0])'),5:parse_block(''),
            6:parse_block('local s = r[2]\nlocal v = (r[0] + s)\nr[0] = v\nlocal l = r[1]\n'
                          'if (((s > 0) and (v <= l)) or ((s < 0) and (v >= l))) then pc = 3 end'),
            7:parse_block('do return end'),
        })})
        internal='local functions={[1]=function()return function()end end};local environment={}\nreturn functions[1](environment, {})(...)'
        output=Compiler(models,Oracle(internal,models,(1,2,3,4)),(1,2,3,4)).compile()
        self.assertIn('for ',output)
        for limit,expected in ((2,[1]),(10,[1,2,3])):
            lua=LuaRuntime();values=lua.table()
            lua.globals().stop=lua.eval(f'function(i)return i=={limit} end')
            lua.globals().seen=lua.eval('function(t)return function(i)t[#t+1]=i end end')(values)
            lua.execute(output)
            self.assertEqual(list(values.values()),expected)

    def test_statements_starting_with_parentheses_are_separated(self):
        from readable_cleanup import cleanup
        output=cleanup('local a = f\n;(g or nil).x = 1\nif a then\n;(h or nil)()\nend\nreturn a')
        self.assertIn(';(g or nil).x = 1',output)
        lua=LuaRuntime();marks=lua.table()
        lua.globals().f=1;lua.globals().g=marks;lua.globals().h=lua.eval('function()end')
        self.assertEqual(lua.execute(output),1);self.assertEqual(marks.x,1)

    def test_string_methods_are_resolved(self):
        models=finish_models({1:Model(1,0,{
            1:parse_block('print(("hello"):sub(2,4))'),2:parse_block('do return end'),
        })})
        internal='local functions={[1]=function()return function()end end};local environment={}\nreturn functions[1](environment, {})(...)'
        oracle=Oracle(internal,models,(1,2,3,4))
        self.assertIn('print("ell")',Compiler(models,oracle,(1,2,3,4)).compile())


if __name__=='__main__':unittest.main(verbosity=2)
