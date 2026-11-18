"""Only trusted synthetic VM inputs are executed; samples are never run."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules.deserializer import Chunk, Instruction
from deobfhercules.hercules_opcode import OPNAMES
from deobfhercules.readable_liveness import dead_after, possibly_open_captures
from deobfhercules.vm_analysis import analyse_proto
from deobfhercules.vm_reconstruction import reconstruct
from test_reconstruction import run_lua


def op(name, **kw):
    return Instruction(S=OPNAMES.index(name), **kw)


def build(chunk, **kw):
    result = reconstruct(analyse_proto(chunk, 'main'), **kw)
    if not result.source:
        raise AssertionError(result.reason)
    return result.source


class CleanupTests(unittest.TestCase):
    def test_literal_table_fold_is_liveness_checked(self):
        c = Chunk(MaxStack=4, Constants=['one', 'two', 'three'], Instructions=[
            op('NEWTABLE', A=0), op('LOADK', A=1, F=0, g=True), op('LOADK', A=2, F=1, g=True),
            op('LOADK', A=3, F=2, g=True), op('SETLIST', A=0, B=3, C=1), op('RETURN', A=0, B=2)])
        old = build(c)
        new = build(c, compact_dispatch=True)
        self.assertIn('__herc_r0 = {"one", "two", "three"}', new)
        script = '''
local a=%s
local b=%s
local x,y=a(),b()
for i=1,3 do assert(x[i]==y[i]) end
print('table matches')
''' % (old, new)
        self.assertEqual(run_lua(script).strip(), 'table matches')
        # Returning an element register makes its value observable.
        c.Instructions[-1] = op('RETURN', A=0, B=3)
        live = build(c, compact_dispatch=True)
        self.assertNotIn('{"one", "two", "three"}', live)
        self.assertIn('__herc_r0[1] = __herc_r1', live)
        # A non-first SETLIST block cannot be represented as an array literal.
        c.Instructions[4] = op('SETLIST', A=0, B=3, C=2)
        c.Instructions[-1] = op('RETURN', A=0, B=2)
        self.assertIn('__herc_r0[51]', build(c, compact_dispatch=True))

    def test_dead_literal_keeps_captures_and_side_effecting_operations(self):
        getter = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        c = Chunk(Parameters=1, MaxStack=3, Protos=[getter], Constants=[111, 222], Instructions=[
            op('LOADK', A=1, F=0, g=True), op('LOADK', A=2, F=1, g=True),
            op('CLOSURE', A=0, F=0), op('MOVE', B=1), op('RETURN', A=0, B=2)])
        old = build(c, connect_closures=True)
        new = build(c, connect_closures=True, compact_dispatch=True)
        self.assertIn('__herc_r1 = 111', new)
        self.assertNotIn('__herc_r2 = 222', new)
        script = 'local a=' + old + '\nlocal b=' + new + '''
assert(a(false)()==111 and b(false)()==111)
print('dead write matches')
'''
        self.assertEqual(run_lua(script).strip(), 'dead write matches')
        # A global lookup can execute an __index and must never be erased.
        c = Chunk(MaxStack=1, Constants=['observable'], Instructions=[op('GETGLOBAL', A=0, F=0, g=True), op('RETURN', B=1)])
        self.assertIn('__herc_r0 = observable', build(c, compact_dispatch=True))

    def test_open_writeback_keeps_open_cell_but_removes_closed_cell(self):
        getter = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        def program(close=False, recapture=False):
            instructions = [op('CLOSURE', A=4, F=0), op('MOVE', B=2)]
            if close: instructions.append(op('CLOSE', A=2))
            instructions += [op('CALL', A=1, B=1, C=0), op('CALL', A=0, B=0, C=2)]
            if recapture:
                instructions += [op('CLOSURE', A=5, F=0), op('MOVE', B=2), op('MOVE', A=1, B=5)]
            else:
                instructions += [op('MOVE', A=1, B=4)]
            instructions += [op('RETURN', A=0, B=3)]
            return Chunk(Parameters=3, MaxStack=6, Protos=[getter], Instructions=instructions)
        for close, recapture in [(False, False), (True, False), (True, True)]:
            c = program(close, recapture)
            normal = build(c, connect_closures=True)
            compact = build(c, connect_closures=True, compact_dispatch=True)
            mirror = 'if __herc_values.n >= 2 then __herc_r2 = __herc_values[2] end'
            if close and not recapture: self.assertNotIn(mirror, compact)
            else: self.assertIn(mirror, compact)
            expected = '99' if close and not recapture else 'nil'
            script = '''
local __herc_vm_select, __herc_vm_unpack = select, unpack
local a=%s
local b=%s
local function producer() return 10,nil,30 end
local function consumer(...) assert(select('#',...)==3); return 7 end
local x,g1=a(consumer,producer,99)
local y,g2=b(consumer,producer,99)
assert(x==7 and y==7 and g1()==%s and g2()==%s)
print('open cells match')
''' % (normal, compact, expected, expected)
            self.assertEqual(run_lua(script).strip(), 'open cells match')

    def test_capture_flow_merges_paths_and_budget_fails_safe(self):
        child = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        c = Chunk(Parameters=3, MaxStack=4, Protos=[child], Instructions=[
            op('CLOSURE', A=3, F=0), op('MOVE', B=2), op('TEST', A=0, C=1),
            op('JMP', f=1), op('CLOSE', A=2), op('RETURN', A=0, B=1)])
        a = analyse_proto(c, 'main')
        facts = possibly_open_captures(a)
        self.assertIn(2, facts[5])  # one incoming branch did not close it
        self.assertIsNone(possibly_open_captures(a, limit=0))
        # A later capture is an observable read even if the call is deferred.
        c = Chunk(Parameters=1, MaxStack=2, Protos=[child], Instructions=[
            op('LOADBOOL', A=0, B=1, C=0), op('CLOSURE', A=1, F=0), op('MOVE', B=0), op('RETURN', A=1, B=2)])
        self.assertFalse(dead_after(analyse_proto(c, 'main'), 0, 0))

    def test_multi_stage_open_calls_preserve_counts_and_cells(self):
        c = Chunk(Parameters=3, MaxStack=6, Instructions=[
            op('CALL', A=2, B=1, C=0), op('CALL', A=1, B=0, C=0),
            op('CALL', A=0, B=0, C=2), op('RETURN', A=0, B=2)])
        normal = build(c)
        compact = build(c, compact_dispatch=True)
        self.assertNotIn('if __herc_values.n >= 4 then __herc_r5', compact)
        code = '''
local __herc_vm_select, __herc_vm_unpack=select,unpack
local a=%s
local b=%s
local function first() return 1,nil,3 end
local function second(...) assert(select('#',...)==3); return 'ok',nil end
local function last(...) assert(select('#',...)==2); local x,y=...; assert(x=='ok' and y==nil); return 44 end
assert(a(last,second,first)==44 and b(last,second,first)==44)
print('multi open matches')
''' % (normal, compact)
        self.assertEqual(run_lua(code).strip(), 'multi open matches')

    def test_literal_table_capture_and_intervening_calls_remain_unchanged(self):
        getter = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        # A captured value register may be observed after SETLIST.
        c = Chunk(Parameters=2, MaxStack=4, Protos=[getter], Constants=['one'], Instructions=[
            op('CLOSURE', A=3, F=0), op('MOVE', B=1), op('NEWTABLE', A=0),
            op('LOADK', A=1, F=0, g=True), op('SETLIST', A=0, B=1, C=1),
            op('MOVE', A=2, B=0), op('RETURN', A=2, B=3)])
        new = build(c, connect_closures=True, compact_dispatch=True)
        self.assertNotIn('{"one"}', new)
        old = build(c, connect_closures=True)
        script = 'local a=' + old + '\nlocal b=' + new + '''
local t1,g1=a(false,false); local t2,g2=b(false,false)
assert(t1[1]=='one' and t2[1]=='one' and g1()=='one' and g2()=='one')
print('captured table matches')
'''
        self.assertEqual(run_lua(script).strip(), 'captured table matches')
        # A call between construction and filling cannot be reordered.
        c = Chunk(Parameters=1, MaxStack=3, Constants=['one'], Instructions=[
            op('NEWTABLE', A=1), op('LOADK', A=2, F=0, g=True), op('CALL', A=0, B=1, C=1),
            op('SETLIST', A=1, B=1, C=1), op('RETURN', A=1, B=2)])
        self.assertNotIn('{"one"}', build(c, compact_dispatch=True))

    def test_call_register_copy_inlining_respects_aliases_and_capture(self):
        c = Chunk(Parameters=5, MaxStack=5, Instructions=[
            op('MOVE', A=1, B=3), op('MOVE', A=2, B=4),
            op('CALL', A=0, B=3, C=2), op('RETURN', A=0, B=2)])
        old = build(c)
        new = build(c, compact_dispatch=True)
        self.assertIn('__herc_r0(__herc_r3, __herc_r4)', new)
        code = 'local a=' + old + '\nlocal b=' + new + '''
local function f(x,y) return x..':'..y end
assert(a(f,0,0,'x','y')=='x:y' and b(f,0,0,'x','y')=='x:y')
print('copy calls match')
'''
        self.assertEqual(run_lua(code).strip(), 'copy calls match')
        # A later move overwrites the first move's source; do not substitute it.
        c = Chunk(Parameters=4, MaxStack=4, Instructions=[
            op('MOVE', A=1, B=2), op('MOVE', A=2, B=3),
            op('CALL', A=0, B=3, C=2), op('RETURN', A=0, B=2)])
        old = build(c)
        new = build(c, compact_dispatch=True)
        self.assertIn('__herc_r1 = __herc_r2', new)
        code = 'local a=' + old + '\nlocal b=' + new + '''
local function f(x,y) return x..':'..y end
assert(a(f,0,'old','new')=='old:new' and b(f,0,'old','new')=='old:new')
print('copy alias matches')
'''
        self.assertEqual(run_lua(code).strip(), 'copy alias matches')
        # A subsequent move reads an earlier move's destination. It must stay.
        c = Chunk(Parameters=4, MaxStack=4, Instructions=[
            op('MOVE', A=2, B=3), op('MOVE', A=1, B=2),
            op('CALL', A=0, B=3, C=2), op('RETURN', A=0, B=2)])
        old = build(c)
        new = build(c, compact_dispatch=True)
        self.assertIn('__herc_r2 = __herc_r3', new)
        code = 'local a=' + old + '\nlocal b=' + new + '''
local function f(x,y) return x..':'..y end
assert(a(f,0,'old','new')=='new:new' and b(f,0,'old','new')=='new:new')
print('dependent copies match')
'''
        self.assertEqual(run_lua(code).strip(), 'dependent copies match')
        child = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        c = Chunk(Parameters=4, MaxStack=6, Protos=[child], Instructions=[
            op('CLOSURE', A=4, F=0), op('MOVE', B=1), op('MOVE', A=5, B=4),
            op('MOVE', A=4, B=2), op('CALL', A=4, B=2, C=1),
            op('MOVE', A=1, B=3), op('CALL', A=0, B=2, C=2), op('RETURN', A=0, B=2)])
        old = build(c, connect_closures=True)
        new = build(c, connect_closures=True, compact_dispatch=True)
        self.assertIn('__herc_r1 = __herc_r3', new)
        code = 'local a=' + old + '\nlocal b=' + new + '''
local get
local function setup(g) get=g end
local function f(x) assert(get()==x); return x end
assert(a(f,'old',setup,'new')=='new' and b(f,'old',setup,'new')=='new')
print('captured copy matches')
'''
        self.assertEqual(run_lua(code).strip(), 'captured copy matches')

    def test_zero_capture_closure_skips_cell_wrapper_and_keeps_nested_cells(self):
        get = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        inner = Chunk(Parameters=1, MaxStack=2, Protos=[get], Instructions=[
            op('CLOSURE', A=1, F=0), op('MOVE', B=0), op('RETURN', A=1, B=2)])
        outer = Chunk(MaxStack=1, Protos=[inner], Instructions=[op('CLOSURE', A=0, F=0), op('RETURN', A=0, B=2)])
        old = build(outer, connect_closures=True)
        new = build(outer, connect_closures=True, compact_dispatch=True)
        self.assertIn('__herc_r0 = function(', new)
        self.assertNotIn('end end)({})', new)
        # The child still opens its own captured cell.
        self.assertIn('__herc_capture(0', new)
        code = 'local a=' + old + '\nlocal b=' + new + '''
local f1=a(); local f2=b(); local g1=f1(14); local g2=f2(14)
assert(g1()==14 and g2()==14)
print('zero captures match')
'''
        self.assertEqual(run_lua(code).strip(), 'zero captures match')
        empty = Chunk(MaxStack=1, Protos=[Chunk(MaxStack=1, Instructions=[op('RETURN', B=1)])],
                      Instructions=[op('CLOSURE', A=0, F=0), op('RETURN', A=0, B=2)])
        new = build(empty, connect_closures=True, compact_dispatch=True)
        self.assertNotIn('__herc_capture', new)
        self.assertNotIn('__herc_close', new)

    def test_forwarded_upvalue_remains_shared_without_extra_capture_helper(self):
        getter = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        middle = Chunk(Upvals=1, MaxStack=1, Protos=[getter], Instructions=[
            op('CLOSURE', A=0, F=0), op('GETUPVAL', B=0), op('RETURN', A=0, B=2)])
        root = Chunk(Parameters=1, MaxStack=2, Protos=[middle], Instructions=[
            op('CLOSURE', A=1, F=0), op('MOVE', B=0), op('RETURN', A=1, B=2)])
        mid = build(middle, connect_closures=True, compact_dispatch=True)
        self.assertIn('__herc_up[0]', mid)
        self.assertNotIn('__herc_capture', mid)
        old = build(root, connect_closures=True)
        new = build(root, connect_closures=True, compact_dispatch=True)
        code = 'local a=' + old + '\nlocal b=' + new + '''
assert(a(27)()()==27 and b(27)()()==27)
print('forwarded cells match')
'''
        self.assertEqual(run_lua(code).strip(), 'forwarded cells match')

    def test_single_block_backedge_keeps_loop_and_side_effect_order(self):
        c = Chunk(Parameters=1, MaxStack=1, Instructions=[
            op('CALL', A=0, B=1, C=1), op('JMP', f=-2)])
        old = build(c)
        new = build(c, compact_dispatch=True)
        self.assertIn('while true do', new)
        self.assertNotIn('__herc_pc = 0\n        else', new)
        code = 'local a=' + old + '\nlocal b=' + new + '''
local events={}
local function tick() events[#events+1]='tick'; if #events==4 then error('stop-loop') end end
local ok,e=pcall(a,tick); assert(not ok and string.find(e,'stop-loop',1,true) and #events==4)
events={}
local ok2,e2=pcall(b,tick); assert(not ok2 and string.find(e2,'stop-loop',1,true) and #events==4)
print('loop matches')
'''
        self.assertEqual(run_lua(code).strip(), 'loop matches')

    def test_open_cell_visible_inside_consumer_callback(self):
        getter = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        c = Chunk(Parameters=4, MaxStack=6, Protos=[getter], Instructions=[
            op('CLOSURE', A=4, F=0), op('MOVE', B=2), op('MOVE', A=5, B=4),
            op('MOVE', A=4, B=3), op('CALL', A=4, B=2, C=1),
            op('CALL', A=1, B=1, C=0), op('CALL', A=0, B=0, C=2), op('RETURN', A=0, B=2)])
        old = build(c, connect_closures=True)
        new = build(c, connect_closures=True, compact_dispatch=True)
        self.assertIn('if __herc_values.n >= 2 then __herc_r2 = __herc_values[2] end', new)
        script = '''
local __herc_vm_select,__herc_vm_unpack=select,unpack
local a=%s
local b=%s
local get
local function setup(g) get=g end
local function produce() return 1,nil,3 end
local function consume(...) assert(select('#',...)==3 and get()==nil); return 21 end
assert(a(consume,produce,99,setup)==21 and b(consume,produce,99,setup)==21)
print('live callback matches')
''' % (old, new)
        self.assertEqual(run_lua(script).strip(), 'live callback matches')
