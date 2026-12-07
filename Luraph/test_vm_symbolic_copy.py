"""Regression tests for symbolic copies of variable-length argument lists."""
import platform
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'archive147' / 'engine'))
from obfuscators.luraph_v15 import devirt as D
import codegen as CG
from luasym import Bin, Const, Multi, RegFile, SymList, TempTail, VarargTail


def local(name):
    return {'type':'AstExprLocal', 'local':{'location':name}}

def number(n):
    return {'type':'AstExprConstantNumber', 'value':n}

def case(offset=4, start=9, items=(), tail=None):
    loop_var = {'location':'i'}
    target = {'type':'AstExprIndexExpr', 'expr':local('dst'), 'index':local('i')}
    source = {'type':'AstExprIndexExpr', 'expr':local('src'),
              'index':{'type':'AstExprBinary', 'op':'Add', 'left':local('offset'), 'right':local('count')}}
    node = {'var':loop_var, 'body':{'body':[
        {'type':'AstStatAssign', 'vars':[target], 'values':[source]},
        {'type':'AstStatCompoundAssign', 'op':'Add', 'var':local('count'), 'value':number(1)}]}}
    src = SymList(items, tail or VarargTail())
    values = {'dst':RegFile(), 'src':src, 'offset':offset, 'count':0}
    class Interpreter:
        def eval(self, expr, scope):
            if expr['type']=='AstExprLocal': return values[expr['local']['location']]
            if expr['type']=='AstExprConstantNumber': return expr['value']
            raise AssertionError('unexpected expression: '+expr['type'])
        def setvar(self, scope, descriptor, value):
            values[descriptor['location']]=value
    p = D.ProtoLifter.__new__(D.ProtoLifter)
    p.packs = {}
    end = Bin('Add', src.count_expr(), Const(start-offset))
    return p, node, src, values, Interpreter(), start, end


class SymbolicCopyTests(unittest.TestCase):
    def test_copies_suffix_and_preserves_known_prefix(self):
        for offset, expected_items, tail_start in ((1, [Const(10), Const(None)], 1),
                                                    (2, [Const(None)], 1), (3, [], 1), (4, [], 2)):
            with self.subTest(offset=offset):
                p,node,src,values,it,start,end = case(offset,items=[Const(10),Const(None)])
                self.assertTrue(p.symbolic_for(node, None, start, end, 1, it))
                span = p.packs[D.RETURN_SPAN]
                self.assertEqual([x.v for x in span.items], [x.v for x in expected_items])
                self.assertEqual(span.tail.start, tail_start)
                self.assertEqual(span.extra[b'start'], start)
                self.assertIsNot(span, src)

    def test_temporary_tail_is_sliced_from_its_original_start(self):
        p,node,src,values,it,start,end=case(4,items=[Const(10)],tail=TempTail('result',2))
        self.assertTrue(p.symbolic_for(node,None,start,end,1,it))
        span=p.packs[D.RETURN_SPAN]
        self.assertEqual(span.items,[])
        self.assertEqual(span.tail.t,'result')
        self.assertEqual(span.tail.start,4)

    def test_rejects_unproven_shapes_without_modifying_state(self):
        for variant in ('wrong_end','wrong_step','wrong_count','bad_offset','source_override','side_effect_offset',
                        'different_counter','wrong_destination','reverse_statements'):
            with self.subTest(variant=variant):
                p,node,src,values,it,start,end=case()
                body=node['body']['body']
                if variant=='wrong_end': end=Bin('Add',end,Const(1))
                if variant=='wrong_step': step=2
                else: step=1
                if variant=='wrong_count': values['count']=1
                if variant=='bad_offset': values['offset']=0
                if variant=='source_override': src.extra[1]=Const(12)
                if variant=='side_effect_offset': body[0]['values'][0]['index']['left']={'type':'AstExprCall'}
                if variant=='different_counter': body[0]['values'][0]['index']['right']=local('other')
                if variant=='wrong_destination': values['dst']=object()
                if variant=='reverse_statements': body.reverse()
                self.assertFalse(p.symbolic_for(node,None,start,end,step,it))
                self.assertEqual(p.packs,{})

    @unittest.skipUnless(sys.platform=='linux' and platform.machine() in ('x86_64','amd64') and
                         (ROOT/'archive147/runtime/luau').is_file(), 'bundled Luau required')
    def test_emitted_suffix_matches_reference_for_varargs_including_nil(self):
        renderer=CG.Renderer()
        for offset,items in [(1,[]),(4,[]),(2,[Const(10),Const(None)]),(4,[Const(10),Const(None)])]:
            with self.subTest(offset=offset, prefix=len(items)):
                p,node,src,values,it,start,end=case(offset,items=items)
                self.assertTrue(p.symbolic_for(node,None,start,end,1,it))
                span=p.packs[D.RETURN_SPAN]
                prefix='10, nil, ' if items else ''
                emitted=renderer.multi(Multi(span.items,span.tail))
                count=renderer.expr(values['count'])
                code=f'''local function run(...)
 local src=table.pack({prefix}...)
 local reference={{}}
 local counter=0
 for i={start},{start}+src.n-{offset} do
  reference[#reference+1]=src[{offset}+counter] == nil and "<nil>" or tostring(src[{offset}+counter])
  counter += 1
 end
 local result=table.pack({emitted})
 assert(result.n == counter and ({count}) == counter)
 for i=1,result.n do assert((result[i] == nil and "<nil>" or tostring(result[i])) == reference[i]) end
end
run(); run(1); run(1,nil,3); run(1,nil,3,4,5)
print("ok")
'''
                with tempfile.TemporaryDirectory() as tmp:
                    f=Path(tmp)/'case.luau';f.write_text(code)
                    r=subprocess.run([str(ROOT/'archive147/runtime/luau'),str(f)],capture_output=True,text=True,timeout=5)
                self.assertEqual(r.returncode,0, r.stderr+'\n'+code)
                self.assertEqual(r.stdout.strip(),'ok')

if __name__=='__main__': unittest.main()
