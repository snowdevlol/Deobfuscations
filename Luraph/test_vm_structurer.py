"""Synthetic control-flow regressions for the Luraph archive backend."""
import os
import platform
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / 'archive147' / 'engine'))
import codegen as CG
import structure as ST
import variables as VR
from luasym import Global, Index, Const, Multi, Bin


def forced_fallback(blocks, own, upnames=None):
    # Model a CFG which cannot be structured. The real fallback consumes the
    # original blocks; forcing its selection isolates this generic behavior.
    class Unstructured:
        def __init__(self, entry, blocks):
            self.gotos = []
            self.fallbacks = 1
        def run(self): return ST.SBlock([])
    reserved = ST.reserved_names(blocks, own, upnames)
    with patch.object(ST, 'Structurer', Unstructured), patch.object(ST, 'make_reducible', return_value=0):
        _, body, sr = ST.structure(1, blocks, own, reserved=reserved)
    return CG.Renderer({}).block(VR.declare(body, (), own), ''), sr


class Tests(unittest.TestCase):
    def test_collects_globals_env_indexes_locals_captures_and_child_functions(self):
        b=ST.Block(1);b.kind='ret'
        b.stmts=[CG.AssignS([CG.LocalName('exitTo')], Multi([Index(Global('_ENV'),Const(b'state'))])),
                 CG.AssignS([Global('state2')], Multi([CG.FuncE(['function() return state3, exitTo2 end'])]))]
        b.values=Multi([Global('another.name')])
        names=ST.reserved_names({1:b},{'own_name'},{1:'captured_value'})
        self.assertTrue({'exitTo','exitTo2','state','state2','state3','another','own_name','captured_value'} <= names)
        self.assertEqual(ST.fresh_flow_name('state', names),'state4')
        self.assertEqual(ST.fresh_flow_name('exitTo', names),'exitTo3')

    @unittest.skipUnless(sys.platform=='linux' and platform.machine() in ('x86_64','amd64') and (HERE/'archive147/runtime/luau').is_file(), 'bundled Linux Luau required')
    def test_fallback_preserves_branch_and_loop_behavior(self):
        # A finite loop in a synthetic CFG, with a global named state deciding
        # the exit value. This exercises CFG transitions as well as collisions.
        blocks={i:ST.Block(i) for i in range(1,6)}
        blocks[1].stmts=[CG.AssignS([CG.LocalName('total')],Multi([Const(0)]))]
        blocks[1].succ=[2]
        blocks[2].kind='cond';blocks[2].cond=Bin('CompareLt',CG.LocalName('total'),Const(3));blocks[2].succ=[3,4]
        blocks[3].stmts=[CG.AssignS([CG.LocalName('total')],Multi([Bin('Add',CG.LocalName('total'),Const(1))]))];blocks[3].succ=[2]
        blocks[4].kind='cond';blocks[4].cond=Global('state');blocks[4].succ=[5,1]
        blocks[5].kind='ret';blocks[5].values=Multi([CG.LocalName('total')])
        own={'total'};lines,sr=forced_fallback(blocks,own)
        script='state=true\nlocal function run()\n'+'\n'.join(lines)+'\nend\nprint(run())\n'
        with tempfile.TemporaryDirectory() as tmp:
            file=Path(tmp)/'synthetic.luau';file.write_text(script)
            result=subprocess.run([str(HERE/'archive147/runtime/luau'),str(file)],capture_output=True,text=True,timeout=5)
        self.assertEqual(result.returncode,0,result.stderr);self.assertEqual(result.stdout.strip(),'3')
        self.assertEqual(sr.fallbacks,0)

    @unittest.skipUnless(sys.platform=='linux' and platform.machine() in ('x86_64','amd64') and (HERE/'archive147/runtime/luau').is_file(), 'bundled Linux Luau required')
    def test_fallback_does_not_shadow_global_or_capture(self):
        # `state` is read from the environment and `state2` from an outer
        # closure. The original fallback overwrote both by choosing "state".
        b=ST.Block(1);b.kind='ret';b.values=Multi([Global('state')])
        own=set();lines,sr=forced_fallback({1:b},own,{1:'state2'})
        self.assertIn('state3',own);self.assertEqual(sr.fallbacks,0)
        script='state=42\nlocal function run()\n'+'\n'.join(lines)+'\nend\nprint(run())\n'
        with tempfile.TemporaryDirectory() as tmp:
            file=Path(tmp)/'synthetic.luau';file.write_text(script)
            result=subprocess.run([str(HERE/'archive147/runtime/luau'),str(file)],capture_output=True,text=True,timeout=5)
        self.assertEqual(result.returncode,0,result.stderr);self.assertEqual(result.stdout.strip(),'42')

class FlowNameTests(unittest.TestCase):
    def test_multiple_exit_flag_avoids_existing_names(self):
        block=ST.Block(1); block.kind='ret'; block.values=Multi([])
        calls=[]
        class ExitThenDone:
            def __init__(self,entry,blocks):
                self.gotos=[('exit',1,2)] if not calls else []
                self.loop_exit={1:2}
                self.fallbacks=0
            def run(self): return ST.SBlock([])
        def fake_unify(entry,blocks,sr,h,name):
            calls.append(name);return entry
        own={'exitTo'}
        with patch.object(ST,'Structurer',ExitThenDone), patch.object(ST,'make_reducible',return_value=0), patch.object(ST,'unify_exits',fake_unify):
            ST.structure(1,{1:block},own,reserved={'exitTo2'})
        self.assertEqual(calls,['exitTo3'])
        self.assertIn('exitTo3',own)

if __name__ == '__main__': unittest.main()
