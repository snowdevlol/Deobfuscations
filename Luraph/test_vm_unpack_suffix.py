"""Symbolic VM argument suffix unpacking, including short and nil varargs."""
import platform
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/'archive147'/'engine'))
from obfuscators.luraph_v15 import devirt as D
from luasym import Bin, Const, Multi, RegFile, SymList, TailCount, Unsupported, VarargTail
import codegen as CG


def make_case(start=9, first=7, tail_start=4, items=()):
    lf=D.ProtoLifter.__new__(D.ProtoLifter)
    lf.packs={};lf.jvals={};lf.jread=set();lf.stack_base=None
    lf.pack_copies={};lf.pack_read=set();lf.instruction_facts={};lf.out=[]
    lf.temp_prefix='probe';lf.tcount=0
    span=SymList(list(items),VarargTail(tail_start))
    span.extra[b'start']=start
    lf.packs[D.RETURN_SPAN]=span
    last=Bin('Add',TailCount(VarargTail(1)),Const(start-tail_start+len(items)))
    return lf,span,first,last


class SuffixUnpackTests(unittest.TestCase):
    def test_symbolic_end_emits_a_runtime_unpack_instead_of_error(self):
        lf,span,first,last=make_case()
        result=lf.unpack(Multi([RegFile(),first,last]))
        self.assertIsInstance(result.tail,D.TempTail)
        self.assertEqual(len(lf.out),1)
        self.assertIsInstance(lf.out[0],D.CallStmt)
        self.assertEqual(lf.out[0].fn.name,'table.unpack')
        self.assertEqual(lf.out[0].args.items[0].tail.start,4)

    def test_unknown_range_and_overwritten_span_still_fail_closed(self):
        for mode in ('different_tail','wrong_bound','modified','large_prefix','negative_start'):
            with self.subTest(mode=mode):
                lf,span,first,last=make_case()
                if mode=='different_tail': span.tail=D.TempTail('other',4)
                if mode=='wrong_bound': last=Bin('Add',last,Const(1))
                if mode=='modified': span.extra[1]=Const(99)
                if mode=='large_prefix': span.extra[b'start']=70000
                if mode=='negative_start': first=-1
                with self.assertRaises(Unsupported): lf.unpack(Multi([RegFile(),first,last]))
                self.assertEqual(lf.out,[])

    @unittest.skipUnless(sys.platform=='linux' and platform.machine() in ('x86_64','amd64') and
                         (ROOT/'archive147/runtime/luau').is_file(), 'bundled Luau required')
    def test_emitted_unpack_matches_vm_for_short_long_and_nil_arguments(self):
        for first,start,tail_start in [(7,9,4),(9,9,4),(1,3,2),(2,3,1)]:
            with self.subTest(first=first,start=start,tail_start=tail_start):
                lf,span,first,last=make_case(start,first,tail_start)
                result=lf.unpack(Multi([RegFile(),first,last]))
                renderer=CG.Renderer()
                if lf.out:
                    call=CG.convert_stmts(lf.out,D)[0].call
                    expr=renderer.expr(call)
                else:
                    expr=renderer.multi(result)
                prefix='\n'.join(f'local r{n} = {n} * 10' for n in range(first,start))
                # Reference executes the original copy and then unpacks the VM
                # register range. Both sides include explicit nil values.
                set_prefix='\n'.join(f'    regs[{n}] = r{n}' for n in range(first,start))
                code=f'''local function run(...)
 {prefix}
 local src=table.pack(...)
 local regs={{}}
 {set_prefix}
 local counter=0
 for k={start},src.n+{start-tail_start} do
   regs[k]=src[{tail_start}+counter]
   counter += 1
 end
 local expected=table.pack(table.unpack(regs,{first},src.n+{start-tail_start}))
 local actual=table.pack({expr})
 assert(expected.n==actual.n, "count "..expected.n..":"..actual.n)
 for k=1,expected.n do assert(expected[k]==actual[k],"value "..k) end
end
run(); run(1); run(1,nil); run(1,nil,3); run(1,nil,3,4,5); run(nil,nil,nil,nil,6,7)
print("ok")
'''
                with tempfile.TemporaryDirectory() as tmp:
                    file=Path(tmp)/'fixture.luau';file.write_text(code)
                    r=subprocess.run([str(ROOT/'archive147/runtime/luau'),str(file)],capture_output=True,text=True,timeout=5)
                self.assertEqual(r.returncode,0,r.stderr+'\n'+code)
                self.assertEqual(r.stdout.strip(),'ok')

    @unittest.skipUnless(sys.platform=='linux' and platform.machine() in ('x86_64','amd64') and
                         (ROOT/'archive147/runtime/luau').is_file(), 'bundled Luau required')
    def test_suffix_with_fixed_prefix_matches_reference(self):
        lf,span,first,last=make_case(9,7,4,[Const(123),Const(None)])
        lf.unpack(Multi([RegFile(),first,last]))
        call=CG.convert_stmts(lf.out,D)[0].call
        expr=CG.Renderer().expr(call)
        code=f'''local function run(...)
 local r7, r8 = 70, 80
 local src=table.pack(...)
 local regs={{[7]=r7,[8]=r8,[9]=123}}
 for k=1,src.n-3 do regs[10+k]=src[k+3] end
 local expected=table.pack(table.unpack(regs,7,src.n+7))
 local actual=table.pack({expr})
 assert(expected.n==actual.n)
 for k=1,expected.n do assert(expected[k]==actual[k]) end
end
run(); run(1); run(1,2,3); run(1,2,3,4,nil,6)
print("ok")
'''
        with tempfile.TemporaryDirectory() as tmp:
            file=Path(tmp)/'fixed.luau';file.write_text(code)
            r=subprocess.run([str(ROOT/'archive147/runtime/luau'),str(file)],capture_output=True,text=True,timeout=5)
        self.assertEqual(r.returncode,0,r.stderr+'\n'+code)
        self.assertEqual(r.stdout.strip(),'ok')

if __name__=='__main__': unittest.main()
