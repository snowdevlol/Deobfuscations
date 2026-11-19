"""Differential tests: compare the input VM and recovered Lua in fresh runtimes."""
import copy
import re
import unittest
from pathlib import Path

from luaparser import ast, astnodes as N
from lupa.lua54 import LuaRuntime

from deobf import Analyzer, Unsupported, walk
from lifter import lift
from readable import reconstruct,Compiler,Model,finish_models,parse_block,Oracle,OracleMiss,Closure,Table,Native
from readable_cleanup import cleanup


MOCK = r'''
local cache = {}
local function stub(name)
    if cache[name] then return cache[name] end
    local object = {}; cache[name] = object
    return setmetatable(object, {
        __index = function(_, key) return stub(name .. '.' .. tostring(key)) end,
        __call = function(_, ...)
            log[#log+1] = {name, select('#', ...)}
            return stub(name .. '()')
        end,
        __tostring = function() return name end,
    })
end
setmetatable(env, {__index = function(_, key) return stub(tostring(key)) end})
env.debug = {
    traceback = function(...)
        log[#log+1] = {'debug.traceback', select('#', ...)}
        return TRACE_TEXT
    end,
    info = function(...)
        log[#log+1] = {'debug.info', select('#', ...)}
        return 'mock', 1, 'Lua'
    end,
}
'''


def execute(text, mock='', trace='stack traceback:',with_arity=False):
    runtime=LuaRuntime(encoding=None,unpack_returned_tuples=True,
                       register_eval=False,register_builtins=False,max_memory=128*1024*1024)
    env=runtime.execute(Path(__file__).with_name('sandbox.lua').read_bytes())
    setup=runtime.eval(b'''function(env, mock, trace)
        local log={}
        env.print=function(...)log[#log+1]={...}end
        local context=setmetatable({env=env,log=log,TRACE_TEXT=trace},{__index=_G})
        assert(load(mock,'@mock','t',context))()
        local count,start=0,os.clock()
        debug.sethook(function()
            count=count+10000
            if count>100000000 or os.clock()-start>5 then error('test budget exceeded')end
        end,'',10000)
        return log,function()debug.sethook()end
    end''')
    log,cleanup=setup(env,mock.encode(),trace.encode())
    try:
        loader=b'function(s,e)return table.pack(assert(load(s,"@test","t",e))())end' if with_arity else b'function(s,e)return assert(load(s,"@test","t",e))()end'
        value=runtime.eval(loader)(text.encode(),env)
        if with_arity:value=(value[b'n'],tuple(value[i] for i in range(1,int(value[b'n'])+1)))
        result=(True,value)
    except Exception as exc:
        # VM-generated and generated-source stack locations differ intentionally.
        message=str(exc)
        if 'attempt to index a nil value' in message:category='nil-index'
        elif 'attempt to call a nil value' in message:category='nil-call'
        elif 'bad argument' in message:category='bad-argument'
        else:
            category=message.splitlines()[0]
            category=re.sub(r'^(?:Goofyscator script:[^:]+: |test:\d+: )','',category)
        result=(False,category)
    finally:cleanup()
    lua_type=runtime.eval(b'type');lua_tostring=runtime.eval(b'tostring')
    def logged(v):
        kind=lua_type(v)
        if kind in (b'table',b'function'):
            text=lua_tostring(v)
            # Mock objects expose stable names through __tostring. Unnamed Lua
            # objects have runtime-specific addresses that cannot be compared.
            text=re.sub(rb'^(table|function): 0x[0-9a-fA-F]+$',rb'\1',text)
            return kind,text
        return v
    events=[[logged(v) for _,v in row.items()] for _,row in log.items()]
    # VM writes to its own environment, rather than changing the supplied globals.
    public_primitive={k:v for k,v in env.items() if isinstance(v,(bytes,bool,int,float))}
    return result,events,public_primitive


class DeobfuscatorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        candidates=[p for p in Path(__file__).parent.glob('*.lua')
                    if re.search(r'\breturn\s*\(\s*\{',p.read_text(encoding='utf-8-sig',errors='replace'))]
        if len(candidates)!=1:raise RuntimeError('Tests need exactly one original table-based VM .lua file.')
        cls.text=candidates[0].read_text(encoding='utf-8-sig')
        cls.tree=ast.parse(cls.text)
        cls.analyzer=Analyzer(cls.text,tree=cls.tree)
        cls.analyzer.capture()
        cls.intermediate,cls.report=lift(cls.analyzer)
        cls.output,readable_report=reconstruct(cls.analyzer,cls.intermediate)
        cls.report.update(readable_report)

    def test_all_prototypes_compile(self):
        checked=self.analyzer.lua.eval(b'function(s)local f,e=load(s);return f~=nil,e end')(self.output.encode())
        self.assertTrue(checked[0],checked[1])
        self.assertGreater(self.report['functions'],1)
        self.assertFalse(self.report['sample_specific_constants'])
        self.assertEqual(self.report['output_kind'],'structured_lua')
        self.assertGreater(self.report['folded_pure_calls'],0)
        self.assertNotIn('write_register',self.output)
        self.assertNotIn('function_1',self.output)
        self.assertNotIn('while true',self.output)
        self.assertLess(len(self.output.splitlines()),200)

    def test_real_execution_matches_with_mocked_platform(self):
        original=execute(self.text,MOCK)
        recovered=execute(self.output,MOCK)
        self.assertTrue(original[0][0],original)
        self.assertEqual(original,recovered)
        self.assertTrue(original[1])

    def test_alternate_traceback_branch_matches(self):
        for text in ('','script:1\nstack traceback:','stack traceback:'):
            with self.subTest(trace=text):
                self.assertEqual(execute(self.text,MOCK,text),execute(self.output,MOCK,text))

    def test_missing_platform_fails_in_same_way(self):
        self.assertEqual(execute(self.text),execute(self.output))

    def test_renamed_members_locals_and_frame_layout(self):
        tree=copy.deepcopy(self.tree)
        table=tree.body.body[0].values[0].source
        keys=[self.analyzer.loader(('return '+ast.to_lua_source(f.key)).encode(),self.analyzer.sandbox) for f in table.fields]
        names=set(k.decode() for k in keys)
        for fn in walk(tree,(N.AnonymousFunction,N.LocalFunction)):
            names.update(p.id for p in fn.args if isinstance(p,N.Name))
        for assign in walk(tree,N.LocalAssign):names.update(t.id for t in assign.targets if isinstance(t,N.Name))
        for fn in walk(tree,N.LocalFunction):names.add(fn.name.id)
        for loop in walk(tree,N.Fornum):names.add(loop.target.id)
        for loop in walk(tree,N.Forin):names.update(t.id for t in loop.targets if isinstance(t,N.Name))
        rename={name:'renamed_'+str(i) for i,name in enumerate(sorted(names))}
        member_names={k.decode() for k in keys}
        protected=set()
        for node in walk(tree):
            if isinstance(node,N.Index) and node.notation==N.IndexNotation.DOT and isinstance(node.idx,N.Name) and node.idx.id not in member_names:
                protected.add(id(node.idx))
            elif isinstance(node,N.Field) and isinstance(node.key,N.Name) and not node.between_brackets:protected.add(id(node.key))
            elif isinstance(node,N.Invoke) and node.func.id not in member_names:protected.add(id(node.func))
        slots=set(self.analyzer.roles)|{self.analyzer.proto_code_key,self.analyzer.proto_param_key}
        numbers={key:9000000+i for i,key in enumerate(sorted(slots))}
        for node in walk(tree):
            if isinstance(node,N.Name) and node.id in rename and id(node) not in protected:node.id=rename[node.id]
            elif isinstance(node,N.Number) and node.n in numbers:node.n=numbers[node.n]
        for f,key in zip(table.fields,keys):
            value=rename[key.decode()];f.key=N.String(value.encode(),value)
        changed=ast.to_lua_source(tree)
        analysis=Analyzer(changed)
        analysis.capture()
        intermediate,report=lift(analysis)
        output,_=reconstruct(analysis,intermediate)
        self.assertEqual(report['functions'],self.report['functions'])
        self.assertEqual(execute(changed,MOCK),execute(output,MOCK))
        self.assertEqual(execute(changed,MOCK)[1],execute(self.text,MOCK)[1])

    def test_platform_failures_and_multiple_returns(self):
        variants=[
            MOCK+"\nenv.workspace={CurrentCamera={CFrame={Inverse=function()log[#log+1]={'camera-error'};error('camera failure',0)end}}}",
            MOCK+"\nenv.Vector3={new=function()log[#log+1]={'vector-error'};error('vector failure',0)end}",
            MOCK+"\nenv.Random={new=function()log[#log+1]={'empty-random'};return end}",
            MOCK+"\nenv.Random={new=function()log[#log+1]={'nil-random'};return nil end}",
            MOCK+"\nenv.Random={new=function()log[#log+1]={'multi-random'};return nil,1,nil end}",
            MOCK,
        ]
        for i,mock in enumerate(variants):
            with self.subTest(variant=i):self.assertEqual(execute(self.text,mock,with_arity=True),execute(self.output,mock,with_arity=True))

    def test_traceback_guard_both_paths(self):
        tree=ast.parse(self.output)
        marker=next(call.args[1].s.decode() for call in walk(tree,N.Call)
                    if isinstance(call.func,N.Index) and isinstance(call.func.value,N.Name)
                    and call.func.value.id=='string' and call.func.idx.id=='find'
                    and len(call.args)>1 and isinstance(call.args[1],N.String))
        for lines in ('17\n','18\n','17\n18\n','\n'):
            mock=MOCK.replace("return 'mock', 1, 'Lua'","return 17")
            trace=marker+':'+lines
            original=execute(self.text,mock,trace,with_arity=True)
            recovered=execute(self.output,mock,trace,with_arity=True)
            self.assertEqual(original[0][0],recovered[0][0])
            self.assertEqual(original[1:],recovered[1:])
            if original[0][0]:self.assertEqual(original[0],recovered[0])

    def test_readable_pass_uses_actual_constants_and_branches(self):
        models=finish_models({1:Model(1,0,{
            1:parse_block('write_register(r, open, 0, flag)'),
            2:parse_block('if r[0] then pc = 5 end'),
            3:parse_block('write_register(r, open, 1, string.reverse("another payload"))'),
            4:parse_block('pc = 6'),
            5:parse_block('write_register(r, open, 1, string.reverse("different text"))'),
            6:parse_block('print(r[1])'),
            7:parse_block('do return end'),
        })})
        layout=(self.analyzer.cell_value,self.analyzer.cell_index,self.analyzer.cell_registers,self.analyzer.cell_open)
        oracle=Oracle(self.intermediate,models,layout)
        output=cleanup(Compiler(models,oracle,layout).compile())
        reference='if flag then print("txet tnereffid") else print("daolyap rehtona") end'
        for value in ('true','false'):
            mock='env.flag = '+value
            self.assertEqual(execute(output,mock,with_arity=True),execute(reference,mock,with_arity=True))

    def test_unsupported_input_is_rejected(self):
        with self.assertRaises(Unsupported):Analyzer('return 123')


class PureEvaluationTests(unittest.TestCase):
    def oracle(self,body):
        models=finish_models({1:Model(1,0,{1:parse_block('do return end')})})
        internal='function_1 = function(env,up) return function() '+body+' end end\nlocal environment={}\nreturn function_1(environment, {})(...)'
        oracle=Oracle(internal,models,(1,2,3,4))
        return oracle,models[1]

    def test_getfenv_cannot_hide_an_external_read(self):
        oracle,model=self.oracle('return up[1][1]().external_flag')
        cell=Table({1:Native('getfenv',oracle.base[b'getfenv']),2:0,3:Table(),4:True})
        closure=Closure(model,Table({1:cell}),oracle.abstract_environment())
        with self.assertRaises(OracleMiss):oracle.evaluate(closure,[])

    def test_randomness_is_not_constant_folded(self):
        oracle,model=self.oracle('return env.math.random()')
        closure=Closure(model,Table(),oracle.abstract_environment())
        with self.assertRaises(OracleMiss):oracle.evaluate(closure,[])
        model.instructions={1:parse_block('print(math.random())')}
        finish_models({1:model})
        output=Compiler({1:model},oracle,(1,2,3,4)).compile()
        self.assertIn('math.random()',output)

    def test_failed_conversion_does_not_commit_mutations(self):
        oracle,model=self.oracle('up[1][1].count=123; return up[1][1],function()end')
        captured=Table({b'count':0});cell=Table({1:captured,2:0,3:Table(),4:True})
        closure=Closure(model,Table({1:cell}),oracle.abstract_environment())
        with self.assertRaises(OracleMiss):oracle.evaluate(closure,[])
        self.assertEqual(captured.data[b'count'],0)

    def test_environment_mutation_is_rejected_and_restored(self):
        oracle,model=self.oracle('env.tonumber=function()return 123 end; return 1')
        original=oracle.environment[b'tonumber']
        closure=Closure(model,Table(),oracle.abstract_environment())
        with self.assertRaises(OracleMiss):oracle.evaluate(closure,[])
        self.assertTrue(oracle.equal(oracle.environment[b'tonumber'],original))


if __name__=='__main__':unittest.main(verbosity=2)
