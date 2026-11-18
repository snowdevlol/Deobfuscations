"""Open-result liveness tests execute trusted synthetic Lua fixtures only."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules.deserializer import Chunk, Instruction
from deobfhercules.hercules_opcode import OPNAMES
from deobfhercules.readable_liveness import dead_after, summarize_open_groups
from deobfhercules.vm_analysis import analyse_proto
from deobfhercules.vm_reconstruction import open_result_groups, reconstruct
from test_reconstruction import run_lua


def op(name, **kw):
    return Instruction(S=OPNAMES.index(name), **kw)


def build(chunk, compact):
    result = reconstruct(analyse_proto(chunk, 'main'), connect_closures=True, compact_dispatch=compact)
    if not result.source:
        raise AssertionError(result.reason)
    return result.source


class OpenGroupLivenessTests(unittest.TestCase):
    def test_group_summary_keeps_conditional_values_and_call_targets_live(self):
        c = Chunk(Parameters=5, MaxStack=6, Instructions=[
            op('LOADK', A=4, F=0, g=True),
            op('CALL', A=2, B=1, C=0), op('CALL', A=1, B=0, C=0),
            op('CALL', A=0, B=0, C=2), op('RETURN', A=4, B=2)], Constants=[10])
        a = analyse_proto(c, 'main')
        groups = open_result_groups(a)
        summary = summarize_open_groups(a, groups)
        reads, writes, last, _ = summary[1]
        self.assertEqual(reads, frozenset({0, 1, 2}))
        self.assertEqual(writes, frozenset({0}))
        self.assertEqual(last, 3)
        self.assertFalse(dead_after(a, 0, 4, open_summaries=summary))
        self.assertFalse(dead_after(a, 0, 1, open_summaries=summary))
        self.assertTrue(dead_after(a, 0, 5, open_summaries=summary))
        self.assertFalse(dead_after(a, 0, 5, open_summaries=summary, budget=[1]))
        self.assertFalse(dead_after(a, 0, 5))  # absent summary is a barrier

    def test_later_open_group_reads_prior_conditional_results(self):
        c = Chunk(Parameters=6, MaxStack=8, Instructions=[
            op('CALL', A=3, B=1, C=0), op('CALL', A=2, B=0, C=2),
            op('CALL', A=4, B=2, C=0), op('CALL', A=2, B=0, C=2),
            op('RETURN', A=2, B=2)])
        old, new = build(c, False), build(c, True)
        self.assertIn('if __herc_values.n >= 2 then __herc_r4 = __herc_values[2] end', new)
        self.assertIn('if __herc_values.n >= 3 then __herc_r5 = __herc_values[3] end', new)
        self.assertNotIn('if __herc_values.n >= 4 then __herc_r6', new)
        script = '''
local __herc_vm_select,__herc_vm_unpack=select,unpack
local a=%s
local b=%s
local log={}
local function nextfn(v) log[#log+1]='next'; assert(v==7); return 42,nil end
local function first() log[#log+1]='first'; return 'prefix',nextfn,7,12 end
local function factory(...) assert(select('#',...)==4); log[#log+1]='factory'
  return function(p,x,y) log[#log+1]='consume'; assert(p=='prefix' and x==42 and y==nil); return 91 end
end
assert(a(false,false,factory,first,false,false)==91)
assert(b(false,false,factory,first,false,false)==91)
assert(table.concat(log,',')=='first,factory,next,consume,first,factory,next,consume')
print('groups match')
''' % (old, new)
        self.assertEqual(run_lua(script).strip(), 'groups match')

    def test_method_lift_after_close_does_not_change_detached_capture(self):
        get = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        def chunk(close):
            inst = [op('CLOSURE', A=4, F=0), op('MOVE', B=1), op('MOVE', A=5, B=4),
                    op('MOVE', A=4, B=3), op('CALL', A=4, B=2, C=1)]
            if close: inst.append(op('CLOSE', A=1))
            inst += [op('SELF', A=1, B=1, C=256, a=True), op('LOADK', A=3, F=1, g=True),
                     op('CALL', A=1, B=3, C=0), op('CALL', A=0, B=0, C=2), op('RETURN', A=0, B=2)]
            return Chunk(Parameters=4, MaxStack=6, Constants=['Fetch', 8], Protos=[get], Instructions=inst)
        for close in (False, True):
            old, new = build(chunk(close), False), build(chunk(close), True)
            if close: self.assertIn('__herc_r1:Fetch(', new)
            else: self.assertNotIn('__herc_r1:Fetch(', new)
            expected = 'obj' if close else '4'
            code = '''
local __herc_vm_select,__herc_vm_unpack=select,unpack
local a=%s
local b=%s
local getter,method
local obj=setmetatable({}, {__index=function(t,k)
  assert(k=='Fetch'); return function(self,n) assert(self==t and n==8); return 4,nil,6 end
end})
method=obj.Fetch
local function setup(g) getter=g end
local function consume(...) assert(select('#',...)==3 and getter()==%s); return 19 end
assert(a(consume,obj,false,setup)==19)
assert(b(consume,obj,false,setup)==19)
print('closed method matches')
''' % (old, new, expected)
            self.assertEqual(run_lua(code).strip(), 'closed method matches')

    def test_named_open_method_preserves_lookup_order_counts_and_errors(self):
        c = Chunk(Parameters=1, MaxStack=4, Constants=['fixture', 'Fetch', 8], Instructions=[
            op('GETGLOBAL', A=1, F=0, g=True), op('SELF', A=1, B=1, C=257, a=True),
            op('LOADK', A=3, F=2, g=True), op('CALL', A=1, B=3, C=0),
            op('CALL', A=0, B=0, C=2), op('RETURN', A=0, B=2)])
        old, new = build(c, False), build(c, True)
        self.assertIn('fixture:Fetch(8)', new)
        code = '''
local __herc_vm_select,__herc_vm_unpack=select,unpack
local a=%s
local b=%s
local log={}
fixture=setmetatable({}, {__index=function(self,key)
 log[#log+1]='get:'..key
 return function(obj,n) assert(obj==self and n==8); log[#log+1]='call'; return 1,nil,3 end
end})
local function consumer(...) assert(select('#',...)==3); local x,y,z=...; assert(x==1 and y==nil and z==3); return 55 end
assert(a(consumer)==55 and b(consumer)==55)
assert(table.concat(log,',')=='get:Fetch,call,get:Fetch,call')
fixture=setmetatable({}, {__index=function() error('lookup failed') end})
local x,e=pcall(a,consumer); local y,f=pcall(b,consumer)
assert(not x and not y and string.find(e,'lookup failed',1,true) and string.find(f,'lookup failed',1,true))
print('named method matches')
''' % (old, new)
        self.assertEqual(run_lua(code).strip(), 'named method matches')

    def test_open_literal_remains_when_live_after_zero_results(self):
        c = Chunk(Parameters=2, MaxStack=4, Constants=['Fetch', 8], Instructions=[
            op('SELF', A=1, B=1, C=256, a=True), op('LOADK', A=3, F=1, g=True),
            op('CALL', A=1, B=3, C=0), op('CALL', A=0, B=0, C=2), op('RETURN', A=3, B=2)])
        old, new = build(c, False), build(c, True)
        self.assertIn('__herc_r3 = 8', new)
        code = '''
local __herc_vm_select,__herc_vm_unpack=select,unpack
local a=%s
local b=%s
local obj={Fetch=function(self,n) assert(n==8) end}
local function consume(...) assert(select('#',...)==0); return 5 end
assert(a(consume,obj)==8 and b(consume,obj)==8)
print('live literal matches')
''' % (old, new)
        self.assertEqual(run_lua(code).strip(), 'live literal matches')

    def test_captured_literal_write_does_not_move_before_method_lookup(self):
        get = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        c = Chunk(Parameters=4, MaxStack=6, Constants=['setup', 'Fetch', 8], Protos=[get], Instructions=[
            op('CLOSURE', A=4, F=0), op('MOVE', B=3), op('MOVE', A=5, B=4),
            op('GETGLOBAL', A=4, F=0, g=True), op('CALL', A=4, B=2, C=1),
            op('SELF', A=1, B=1, C=257, a=True), op('LOADK', A=3, F=2, g=True),
            op('CALL', A=1, B=3, C=0), op('CALL', A=0, B=0, C=2), op('RETURN', A=0, B=2)])
        old, new = build(c, False), build(c, True)
        self.assertIn('__herc_r3 = 8', new)
        self.assertNotIn(':Fetch(8)', new)
        code = '''
local __herc_vm_select,__herc_vm_unpack=select,unpack
local a=%s
local b=%s
local getter
function setup(g) getter=g end
local obj=setmetatable({}, {__index=function(self,key)
 assert(key=='Fetch' and getter()==88)
 return function(receiver,n) assert(receiver==self and n==8 and getter()==8); return 4,nil,6 end
end})
local function consume(...) assert(select('#',...)==3 and getter()==6); return 21 end
assert(a(consume,obj,false,88)==21 and b(consume,obj,false,88)==21)
print('captured order matches')
''' % (old, new)
        self.assertEqual(run_lua(code).strip(), 'captured order matches')

    def test_join_into_open_chain_is_not_summarized(self):
        # One path enters the consumer directly; it is not a proven chain.
        c = Chunk(Parameters=2, MaxStack=2, Instructions=[
            op('TEST', A=0, C=1), op('JMP', f=2),
            op('CALL', A=1, B=1, C=0), op('RETURN', A=1, B=0), op('JMP', f=-2)])
        a = analyse_proto(c, 'main')
        self.assertFalse(a.issues)
        self.assertNotIn(2, open_result_groups(a))
        self.assertEqual(summarize_open_groups(a, {2: (2, 3)}), {})
