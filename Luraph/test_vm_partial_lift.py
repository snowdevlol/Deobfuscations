"""Regressions for preserving partial VM output when one function cannot lift."""
import os
import subprocess
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'archive147' / 'engine'))
from obfuscators.luraph_v15 import devirt as D
from luasym import LTable, Unsupported


class PartialLiftTests(unittest.TestCase):
    def test_recursive_closure_is_explicit_and_counted(self):
        fl = D.FunctionLifter(SimpleNamespace())
        proto = LTable()
        fl.lifted.add(id(proto))
        closure = fl.closure(None, None, SimpleNamespace(proto=proto, upvals=[]), {}, 0)
        self.assertIn('error("devirt: recursive closure not lifted")', '\n'.join(closure.lines))
        self.assertEqual(fl.stats['errors'], 1)

    def test_unsupported_closure_keeps_siblings_and_escapes_diagnostic(self):
        fl = D.FunctionLifter(SimpleNamespace())
        proto = LTable()
        closure = SimpleNamespace(proto=proto, upvals=[])
        message = 'quote " slash \\ newline\nnot Lua\x00'
        with patch.object(fl, 'lift', side_effect=Unsupported(message)):
            result = fl.closure(None, None, closure, {}, 0)
            cached = fl.closure(None, None, closure, {}, 0)
        text='\n'.join(result.lines)
        self.assertIn('devirt: could not lift closure:', text)
        self.assertNotIn('\nnot Lua', text)
        self.assertEqual(result.lines, cached.lines)
        self.assertEqual(fl.stats['errors'], 1)
        self.assertEqual(fl.lifted, set())
        self.check_syntax('local x = '+text+'\nreturn x\n')

    def test_active_recursion_state_is_released_on_success_and_failure(self):
        fl = D.FunctionLifter(SimpleNamespace())
        proto = LTable()
        for fail in (False, True):
            def run(*args):
                self.assertIn(id(proto), fl.lifted)
                if fail: raise Unsupported('failed')
                return ['return 1']
            with patch.object(fl, '_lift', side_effect=run):
                if fail:
                    with self.assertRaises(Unsupported): fl.lift(None,None,proto,None,{},0)
                else:
                    self.assertEqual(fl.lift(None,None,proto,None,{},0),['return 1'])
            self.assertNotIn(id(proto), fl.lifted)

    def test_requests_survive_failed_graph_walk(self):
        proto = LTable()
        lf = SimpleNamespace(requests={'root,constant,2'})
        prog = SimpleNamespace(dump=object(), globals=None, requests=set(),
                               _walk=lambda *args: (_ for _ in ()).throw(Unsupported('walk stopped')))
        fl = D.FunctionLifter(prog)
        with patch.object(D, 'ProtoLifter', return_value=lf), patch.object(D, 'make_stepper', return_value=object()):
            with self.assertRaises(Unsupported): fl.lift(None,None,proto,None,{},0)
        self.assertEqual(prog.requests, {'root,constant,2'})
        self.assertEqual(fl.lifted,set())

    def test_failed_root_does_not_discard_other_roots(self):
        prog = SimpleNamespace(dump=SimpleNamespace(fetcher=None, shared={}),requests=set())
        vm = SimpleNamespace(proto_of=lambda cap:cap, vmobj_of=lambda cap:None)
        prog.vm_of = lambda cap:vm
        roots = [(b'loader', [(0,1,'broken')]), (b'payload', [(0,2,'good')])]
        def lift(fl, vm, vmobj, proto, ups, names, depth):
            if proto=='broken': raise Unsupported('bad "thing"\nline')
            fl.params=['...']; return ['return 42']
        with patch.dict(os.environ, {'DEVIRT_LOADERS':'1'}), \
             patch.object(D,'Program',return_value=prog), \
             patch.object(D,'_vm_roots',return_value=(roots,b'payload')), \
             patch.object(D.FunctionLifter,'lift',new=lift), \
             patch.object(D.backend,'polish',side_effect=lambda text:text), \
             patch.object(D,'buffer_patches',return_value=''):
            text,stats,_,_=D.lift_program('source','snapshot')
        self.assertIn('devirt: could not lift VM root',text)
        self.assertIn('return 42',text)
        self.assertEqual(stats['errors'],1)
        self.check_syntax(text)

    def test_missing_payload_vm_is_marked_partial_and_remains_syntax_valid(self):
        prog = SimpleNamespace(dump=SimpleNamespace(fetcher=None, shared={}),requests=set())
        def missing(_): raise Unsupported('unknown VM')
        prog.vm_of=missing
        roots=[(b'payload', [(0,2,'missing')])]
        with patch.dict(os.environ, {'DEVIRT_LOADERS':''}), \
             patch.object(D,'Program',return_value=prog), \
             patch.object(D,'_vm_roots',return_value=(roots,b'payload')), \
             patch.object(D,'_returned_vm_root',return_value=2), \
             patch.object(D.backend,'polish',side_effect=lambda text:text), \
             patch.object(D,'buffer_patches',return_value=''):
            text,stats,_,_=D.lift_program('source','snapshot')
        self.assertIn('return function(...)', text)
        self.assertIn('devirt: could not lift VM root', text)
        self.assertEqual(stats['errors'],1)
        self.check_syntax(text)

    def check_syntax(self,text):
        checker=ROOT.parent/'DiscordBot/src/luraph-layout-check.js'
        result=subprocess.run(['node',str(checker)],input=text,capture_output=True,text=True,timeout=5)
        self.assertEqual(result.returncode,0,result.stderr+'\n'+text)
        self.assertEqual(result.stdout,'OK\n')

if __name__ == '__main__': unittest.main()
