"""Bounded loop structuring tests; only trusted synthetic scripts run."""
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules.deserializer import Chunk, Instruction
from deobfhercules.hercules_opcode import OPNAMES
from deobfhercules.vm_analysis import analyse_proto
from deobfhercules.vm_reconstruction import Statement, structure_single_cycle, reconstruct
from test_reconstruction import run_lua


def op(name, **kw):
    return Instruction(S=OPNAMES.index(name), **kw)


def build(chunk, compact=True, **kw):
    r = reconstruct(analyse_proto(chunk, 'main'), compact_dispatch=compact, **kw)
    if not r.source: raise AssertionError(r.reason)
    return r


class StructuredCycleTests(unittest.TestCase):
    def test_conditional_loop_preserves_calls_exit_and_exceptions(self):
        c = Chunk(Parameters=2, MaxStack=3, Instructions=[
            op('MOVE', A=2, B=0), op('CALL', A=2, B=1, C=2),
            op('TEST', A=2, C=1), op('JMP', f=1), op('RETURN', B=1),
            op('MOVE', A=2, B=1), op('CALL', A=2, B=1, C=1), op('JMP', f=-8)])
        old, new = build(c, False), build(c)
        self.assertEqual(old.translated, new.translated)
        self.assertNotIn('__herc_pc', new.source)
        self.assertIn('while true do', new.source)
        script = '''
local a=%s
local b=%s
local log={}; local n=0
local function cond() n=n+1; log[#log+1]='cond'; return n<=3 end
local function body() log[#log+1]='body' end
a(cond,body); local left=table.concat(log,',')
log={};n=0; b(cond,body); assert(left==table.concat(log,','))
assert(left=='cond,body,cond,body,cond,body,cond')
local function fail() error('sentinel') end
local ok,x=pcall(a,fail,body); local ok2,y=pcall(b,fail,body)
assert(not ok and not ok2 and string.find(x,'sentinel') and string.find(y,'sentinel'))
print('conditional loop matches')
''' % (old.source, new.source)
        self.assertEqual(run_lua(script).strip(), 'conditional loop matches')

    def test_testset_branch_preserves_assignment_and_join(self):
        c = Chunk(Parameters=2, MaxStack=3, Instructions=[
            op('TESTSET', A=2, B=0, C=1), op('JMP', f=2),
            op('MOVE', A=2, B=1), op('JMP', f=0),
            op('TEST', A=2, C=1), op('JMP', f=1), op('RETURN', A=2, B=2),
            op('MOVE', A=0, B=1), op('JMP', f=-9)])
        old, new = build(c, False), build(c)
        self.assertNotIn('__herc_pc', new.source)
        script = '''
local a=%s
local b=%s
assert(a(true,false)==false and b(true,false)==false)
assert(a(false,false)==false and b(false,false)==false)
print('testset matches')
''' % (old.source, new.source)
        self.assertEqual(run_lua(script).strip(), 'testset matches')

    def test_unsupported_nested_loops_fall_back_without_fabrication(self):
        c = Chunk(Parameters=1, MaxStack=1, Instructions=[
            op('TEST', A=0, C=1), op('JMP', f=1), op('JMP', f=-3),
            op('JMP', f=-1)])
        r = build(c)
        self.assertIn('__herc_pc', r.source)
        self.assertGreaterEqual(r.loop_edges, 2)

    def test_structure_budget_and_bad_metadata_fail_closed(self):
        c = Chunk(Parameters=1, MaxStack=1, Instructions=[op('CALL', A=0, B=1, C=1), op('JMP', f=-2)])
        a = analyse_proto(c, 'main')
        blocks = [(0, [Statement('f()'), Statement('pc', ('dispatch', 0))])]
        self.assertIsNone(structure_single_cycle(a, blocks, max_nodes=0))
        self.assertIsNone(structure_single_cycle(a, blocks, max_bytes=0))
        self.assertIsNone(structure_single_cycle(a, [(0, [Statement('unknown')])]))
        self.assertIsNotNone(structure_single_cycle(a, blocks))

    def test_structured_loop_retains_mutable_capture_and_side_effects(self):
        get = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        c = Chunk(Parameters=3, MaxStack=6, Constants=[1], Protos=[get], Instructions=[
            op('CLOSURE', A=5, F=0), op('MOVE', B=2), op('MOVE', A=4, B=5),
            op('MOVE', A=3, B=0), op('CALL', A=3, B=2, C=2),
            op('TEST', A=3, C=1), op('JMP', f=1), op('RETURN', A=2, B=2),
            op('ADD', A=2, B=2, C=256, a=True), op('MOVE', A=3, B=1),
            op('MOVE', A=4, B=2), op('CALL', A=3, B=2, C=1), op('JMP', f=-11)])
        old, new = build(c, False, connect_closures=True), build(c, True, connect_closures=True)
        self.assertNotIn('__herc_pc', new.source)
        script = '''
local a=%s
local b=%s
local log={}
local function cond(g) local n=g(); log[#log+1]='c'..n; return n<3 end
local function body(n) log[#log+1]='b'..n end
assert(a(cond,body,0)==3); local left=table.concat(log,',')
log={}; assert(b(cond,body,0)==3 and table.concat(log,',')==left)
assert(left=='c0,b1,c1,b2,c2,b3,c3')
print('captured loop matches')
''' % (old.source, new.source)
        self.assertEqual(run_lua(script).strip(), 'captured loop matches')

    def test_comparison_effect_is_kept_even_if_both_arms_loop(self):
        c = Chunk(Parameters=3, MaxStack=4, Instructions=[
            op('MOVE', A=3, B=0), op('CALL', A=3, B=1, C=2),
            op('TEST', A=3, C=1), op('JMP', f=1), op('RETURN', B=1),
            op('EQ', A=1, B=1, C=2), op('JMP', f=1), op('JMP', f=-8), op('JMP', f=-9)])
        old, new = build(c, False), build(c)
        self.assertNotIn('__herc_pc', new.source)
        code = '''
local a=%s
local b=%s
local events={}; local n=0
local mt={__eq=function() events[#events+1]='compare'; return true end}
local l,r=setmetatable({},mt),setmetatable({},mt)
local function cond() n=n+1; events[#events+1]='cond'; return n<=3 end
a(cond,l,r); local first=table.concat(events,',')
events={}; n=0; b(cond,l,r)
assert(first=='cond,compare,cond,compare,cond,compare,cond' and table.concat(events,',')==first)
print('comparison effect matches')
''' % (old.source, new.source)
        self.assertEqual(run_lua(code).strip(), 'comparison effect matches')
