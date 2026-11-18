"""Preview generation never executes user or corpus scripts."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules.deserializer import Chunk, Instruction
from deobfhercules.hercules_opcode import OPNAMES
from deobfhercules.readable_preview import readable_preview
from deobfhercules.vm_analysis import analyse_proto
from deobfhercules.vm_reconstruction import reconstruct


def op(name, **kwargs):
    return Instruction(S=OPNAMES.index(name), **kwargs)


class ReadablePreviewTests(unittest.TestCase):
    def test_empty_value_is_explicit_binding_not_guessed(self):
        c = Chunk(MaxStack=1, Constants=[''], Instructions=[op('LOADK', F=0, g=True), op('RETURN', B=2)])
        self.assertFalse(reconstruct(analyse_proto(c, 'main')).source)
        source, reason = readable_preview(c)
        self.assertFalse(reason)
        self.assertIn('candidate_entry(__herc_ambiguous_empty)', source)
        self.assertIn('Arena1 = __herc_ambiguous_empty', source)
        self.assertNotIn('Arena1 = nil', source)
        self.assertNotIn('Arena1 = ""', source)
        self.assertEqual(c.Constants, [''])

    def test_unresolved_index_is_never_replaced_by_binding(self):
        c = Chunk(MaxStack=1, Instructions=[op('LOADK', F=0, g=True), op('RETURN', B=2)])
        source, reason = readable_preview(c)
        self.assertIsNone(source)
        self.assertIn('unresolved LOADK', reason)

    def test_compact_blocks_keep_join_targets_and_translated_set(self):
        c = Chunk(Parameters=1, MaxStack=2, Instructions=[
            op('MOVE', A=1, B=0), op('MOVE', A=1, B=0),
            op('TEST', A=0, C=1), op('JMP', f=1), op('MOVE', A=1, B=0),
            op('JMP', f=-4)])
        a = analyse_proto(c, 'main')
        normal = reconstruct(a)
        compact = reconstruct(a, compact_dispatch=True)
        self.assertTrue(compact.source, compact.reason)
        self.assertEqual(compact.translated, normal.translated)
        self.assertLess(compact.source.count('__herc_pc =='), normal.source.count('__herc_pc =='))
        self.assertIn('while true do', compact.source)  # back edge remains a real loop

    @unittest.skipUnless(os.environ.get('HERCULES_2142_SAMPLE'), 'pinned sample not configured')
    def test_pinned_sample_has_entry_candidate_and_ambiguous_binding(self):
        import hashlib
        from deobfhercules import deobfuscate
        data = Path(os.environ['HERCULES_2142_SAMPLE']).read_bytes()
        self.assertEqual(hashlib.sha256(data).hexdigest(), 'e931ad2b9f3c390c1b71c5852c79ecf3791ee16966622f6bb33b9a3e0a55193f')
        result = deobfuscate(data.decode('utf8'))
        source, reason = readable_preview(result.chunk)
        self.assertFalse(reason)
        self.assertIn('local function candidate_entry(', source)
        self.assertIn('__herc_ambiguous_empty', source)
        self.assertIn('ZENX HUB KEY SYSTEM', source)
        self.assertIn('game:HttpGet(', source)
        self.assertLess(source.count('__herc_pc'), 146)
        self.assertIn('NOT THE ORIGINAL PROGRAM', source)
        self.assertFalse(result.success)

    def test_cli_refuses_unsupported_input_and_lua_extension(self):
        tool = Path(__file__).resolve().parents[1] / 'tools/readable_preview.py'
        with tempfile.TemporaryDirectory() as d:
            source = Path(d) / 'in.lua'
            source.write_text('return 1')
            for filename in ['output.lua', 'output.candidate.txt']:
                out = Path(d) / filename
                result = subprocess.run([sys.executable, str(tool), str(source), str(out)], capture_output=True, timeout=5)
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse(out.exists())

    def test_decoded_lookup_chain_and_fields_are_compacted_not_guessed(self):
        c = Chunk(MaxStack=1, Constants=['game', 'Players', 'LocalPlayer', 'end', 'x-y', 'continue'], Instructions=[
            op('GETGLOBAL', A=0, F=0, g=True),
            op('GETTABLE', A=0, B=0, C=257, a=True),
            op('GETTABLE', A=0, B=0, C=258, a=True),
            op('GETTABLE', A=0, B=0, C=259, a=True),
            op('GETTABLE', A=0, B=0, C=260, a=True),
            op('GETTABLE', A=0, B=0, C=261, a=True), op('RETURN', A=0, B=2)])
        baseline = reconstruct(analyse_proto(c, 'main'))
        readable = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertTrue(readable.source, readable.reason)
        self.assertIn('__herc_r0 = game.Players.LocalPlayer["end"]["x-y"]["continue"]', readable.source)
        self.assertEqual(readable.translated, baseline.translated)
        self.assertEqual(readable.runtime_bindings, baseline.runtime_bindings)

    def test_captured_register_never_fused_across_observable_assignment(self):
        getter = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        root = Chunk(Parameters=2, MaxStack=4, Protos=[getter], Constants=['fixture', 'item'], Instructions=[
            op('CLOSURE', A=2, F=0), op('MOVE', B=0), op('MOVE', A=3, B=2),
            op('MOVE', A=2, B=1), op('CALL', A=2, B=2, C=1),
            op('GETGLOBAL', A=0, F=0, g=True), op('GETTABLE', A=0, B=0, C=257, a=True),
            op('RETURN', A=0, B=2)])
        result = reconstruct(analyse_proto(root, 'main'), connect_closures=True, compact_dispatch=True)
        self.assertTrue(result.source, result.reason)
        self.assertIn('__herc_r0 = fixture\n', result.source)
        self.assertIn('__herc_r0 = __herc_r0.item', result.source)
        self.assertNotIn('__herc_r0 = fixture.item', result.source)

    def test_literal_arguments_inlined_only_after_proven_dead(self):
        c = Chunk(Parameters=1, MaxStack=3, Constants=[460, 320, 1], Instructions=[
            op('LOADK', A=1, F=0, g=True), op('LOADK', A=2, F=1, g=True),
            op('CALL', A=0, B=3, C=2),
            op('LOADK', A=1, F=2, g=True), op('LOADK', A=2, F=2, g=True),
            op('RETURN', A=0, B=2)])
        r = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertTrue(r.source, r.reason)
        self.assertIn('__herc_r0 = __herc_r0(460, 320)', r.source)
        self.assertNotIn('__herc_r1 = 460', r.source)
        self.assertNotIn('__herc_r2 = 320', r.source)
        # Returning a value after the call makes that register live.
        c.Instructions[-1] = op('RETURN', A=1, B=3)
        c.Instructions[3:5] = []
        r = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertIn('__herc_r1 = 460', r.source)
        self.assertIn('__herc_r2 = 320', r.source)
        self.assertIn('__herc_r0 = __herc_r0(__herc_r1, __herc_r2)', r.source)

    def test_literal_arguments_do_not_cross_live_branches_or_open_call(self):
        c = Chunk(Parameters=1, MaxStack=3, Constants=[6], Instructions=[
            op('LOADK', A=1, F=0, g=True), op('CALL', A=0, B=2, C=2),
            op('TEST', A=0, C=1), op('JMP', f=2), op('LOADBOOL', A=1, B=0, C=0),
            op('RETURN', A=0, B=2), op('RETURN', A=1, B=2)])
        r = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertTrue(r.source, r.reason)
        self.assertIn('__herc_r1 = 6', r.source)
        self.assertIn('__herc_r0 = __herc_r0(__herc_r1)', r.source)

    def test_lookup_and_literal_rewrites_match_synthetic_lua_51(self):
        from test_reconstruction import run_lua
        c = Chunk(Parameters=1, MaxStack=3, Constants=['fixture', 'method', 9], Instructions=[
            op('GETGLOBAL', A=1, F=0, g=True), op('GETTABLE', A=1, B=1, C=257, a=True),
            op('LOADK', A=2, F=2, g=True), op('CALL', A=1, B=2, C=2),
            op('MOVE', A=0, B=1), op('RETURN', A=0, B=2)])
        normal = reconstruct(analyse_proto(c, 'main'))
        readable = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertTrue(normal.source, normal.reason)
        self.assertTrue(readable.source, readable.reason)
        self.assertIn('fixture.method', readable.source)
        self.assertIn('fixture.method(9)', readable.source)
        script = '''
local events = {}
fixture = setmetatable({}, {__index=function(_,key)
  events[#events+1] = key
  return function(n) events[#events+1] = tostring(n); return n + 1 end
end})
local before = %s
local after = %s
assert(before(false) == 10 and after(false) == 10)
assert(table.concat(events, ',') == 'method,9,method,9')
print('lookup and literals match')
''' % (normal.source, readable.source)
        self.assertEqual(run_lua(script).strip(), 'lookup and literals match')

    def test_liveness_budget_and_open_results_are_conservative(self):
        from deobfhercules.readable_liveness import dead_after
        c = Chunk(Parameters=1, MaxStack=3, Instructions=[
            op('CALL', A=0, B=1, C=2), op('CALL', A=0, B=0, C=0), op('RETURN', A=0, B=0)])
        a = analyse_proto(c, 'main')
        self.assertFalse(dead_after(a, 0, 1))
        self.assertFalse(dead_after(a, 0, 1, budget=[0]))

    def test_backward_jump_without_cycle_is_structured(self):
        from deobfhercules.vm_reconstruction import has_cfg_cycle
        from test_reconstruction import run_lua
        c = Chunk(MaxStack=1, Instructions=[op('JMP', f=2), op('LOADBOOL', A=0, B=1, C=0),
                                           op('RETURN', A=0, B=2), op('JMP', f=-3)])
        a = analyse_proto(c, 'main')
        self.assertGreater(a.back_edges, 0)
        self.assertFalse(has_cfg_cycle(a))
        basic = reconstruct(a)
        improved = reconstruct(a, compact_dispatch=True)
        self.assertTrue(improved.source, improved.reason)
        self.assertIn('__herc_pc', basic.source)
        self.assertNotIn('__herc_pc', improved.source)
        self.assertEqual(improved.translated, basic.translated)
        self.assertEqual(run_lua('local f=' + improved.source + "\nassert(f()==true)\nprint('ok')").strip(), 'ok')

    def test_true_cycle_is_not_treated_as_acyclic(self):
        from deobfhercules.vm_reconstruction import has_cfg_cycle
        c = Chunk(MaxStack=1, Instructions=[op('JMP', f=-1)])
        analysis = analyse_proto(c, 'main')
        self.assertTrue(has_cfg_cycle(analysis))
        r = reconstruct(analysis, compact_dispatch=True)
        self.assertTrue(r.source, r.reason)
        self.assertIn('while true do', r.source)

    def test_arena_names_do_not_shadow_globals_or_change_strings(self):
        from test_reconstruction import run_lua
        c = Chunk(MaxStack=2, Constants=['Arena1', '__herc_r0'], Instructions=[
            op('GETGLOBAL', A=0, F=0, g=True), op('LOADK', A=1, F=1, g=True),
            op('RETURN', A=0, B=3)])
        source, reason = readable_preview(c)
        self.assertFalse(reason)
        self.assertIn('local Arena_1, Arena_2', source)
        self.assertIn('Arena_1 = Arena1', source)
        self.assertIn('"__herc_r0"', source)
        script = 'Arena1=123\n' + source + '''
local f=candidate_entry()
local a,b=f()
assert(a==123 and b=='__herc_r0')
print('global name safe')
'''
        self.assertEqual(run_lua(script).strip(), 'global name safe')

    def test_nested_globals_and_candidate_factory_do_not_shadow(self):
        from test_reconstruction import run_lua
        child = Chunk(MaxStack=2, Constants=['Arena1', 'candidate_entry'], Instructions=[
            op('GETGLOBAL', A=0, F=0, g=True), op('GETGLOBAL', A=1, F=1, g=True),
            op('RETURN', A=0, B=3)])
        root = Chunk(MaxStack=1, Protos=[child], Instructions=[op('CLOSURE', A=0, F=0), op('RETURN', A=0, B=2)])
        source, reason = readable_preview(root)
        self.assertFalse(reason)
        self.assertIn('local function __herc_candidate_entry(', source)
        self.assertIn('Arena_1 = Arena1', source)
        self.assertIn('Arena_2 = candidate_entry', source)
        script = 'Arena1=20; candidate_entry=30\n' + source + '''
local outer=__herc_candidate_entry()
local inner=outer()
local a,b=inner()
assert(a==20 and b==30)
print('nested globals safe')
'''
        self.assertEqual(run_lua(script).strip(), 'nested globals safe')

    def test_prefix_selection_is_bounded_and_fails_safe(self):
        from deobfhercules.readable_preview import _synthetic_names
        names = ['Arena' + '_' * i + '1' for i in range(65)]
        c = Chunk(MaxStack=1, Constants=names, Instructions=[op('GETGLOBAL', A=0, F=i, g=True) for i in range(65)])
        prefix, factory = _synthetic_names(c)
        self.assertIsNone(prefix)
        self.assertEqual(factory, 'candidate_entry')

    def test_self_lowering_preserves_dynamic_keys_and_register_aliasing(self):
        from test_reconstruction import run_lua
        simple = Chunk(Parameters=1, MaxStack=2, Constants=['method'], Instructions=[
            op('SELF', A=0, B=0, C=256, a=True), op('CALL', A=0, B=2, C=2), op('RETURN', A=0, B=2)])
        dynamic = Chunk(Parameters=2, MaxStack=2, Instructions=[
            op('SELF', A=0, B=0, C=1), op('CALL', A=0, B=2, C=2), op('RETURN', A=0, B=2)])
        old = reconstruct(analyse_proto(simple, 'main'))
        new = reconstruct(analyse_proto(simple, 'main'), compact_dispatch=True)
        dyn = reconstruct(analyse_proto(dynamic, 'main'), compact_dispatch=True)
        self.assertTrue(new.source, new.reason)
        self.assertIn('__herc_r0 = __herc_r0:method()', new.source)
        self.assertIn('local __herc_key = __herc_r1', dyn.source)
        code = '''
local hits=0
local obj=setmetatable({}, {__index=function(t,k)
  hits=hits+1; assert(k=='method')
  return function(self) assert(self==t); return 42 end
end})
local a=%s
local b=%s
local d=%s
assert(a(obj)==42 and b(obj)==42 and d(obj,'method')==42 and hits==3)
print('self matches')
''' % (old.source, new.source, dyn.source)
        self.assertEqual(run_lua(code).strip(), 'self matches')

    def test_global_write_avoids_arena_local(self):
        from test_reconstruction import run_lua
        c = Chunk(Parameters=1, MaxStack=1, Constants=['Arena1'], Instructions=[
            op('SETGLOBAL', A=0, F=0, g=True), op('RETURN', B=1)])
        source, reason = readable_preview(c)
        self.assertFalse(reason)
        self.assertIn('function(Arena_1)', source)
        self.assertIn('Arena1 = Arena_1', source)
        self.assertEqual(run_lua(source + '\ncandidate_entry()(17)\nassert(Arena1==17)\nprint("write safe")\n').strip(), 'write safe')

    def test_method_and_named_call_lifting_matches_metamethods_and_results(self):
        from test_reconstruction import run_lua
        c = Chunk(Parameters=1, MaxStack=3, Constants=['Invoke', 8], Instructions=[
            op('SELF', A=0, B=0, C=256, a=True), op('LOADK', A=2, F=1, g=True),
            op('CALL', A=0, B=3, C=2), op('RETURN', A=0, B=2)])
        normal = reconstruct(analyse_proto(c, 'main'))
        pretty = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertTrue(pretty.source, pretty.reason)
        self.assertIn('__herc_r0:Invoke(8)', pretty.source)
        code = '''
local events={}
local obj=setmetatable({}, {__index=function(self,k)
  events[#events+1]='lookup:'..k
  return function(receiver,n) assert(receiver==self); events[#events+1]='call:'..n; return 73 end
end})
local a=%s
local b=%s
assert(a(obj)==73 and b(obj)==73)
assert(table.concat(events,',')=='lookup:Invoke,call:8,lookup:Invoke,call:8')
print('method matches')
''' % (normal.source, pretty.source)
        self.assertEqual(run_lua(code).strip(), 'method matches')

    def test_manual_method_pattern_and_live_receiver_fallback(self):
        from test_reconstruction import run_lua
        c = Chunk(Parameters=1, MaxStack=3, Constants=['Invoke', 8], Instructions=[
            op('MOVE', A=1, B=0), op('GETTABLE', A=0, B=0, C=256, a=True),
            op('LOADK', A=2, F=1, g=True), op('CALL', A=0, B=3, C=2), op('RETURN', A=0, B=2)])
        result = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertIn('__herc_r0:Invoke(8)', result.source)
        self.assertEqual(run_lua('local f=' + result.source + '''
local obj={Invoke=function(self,n) assert(self); return n end}
assert(f(obj)==8); print('manual matches')
''').strip(), 'manual matches')
        c.Instructions[-1] = op('RETURN', A=1, B=2)
        result = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertNotIn(':Invoke(', result.source)
        self.assertIn('__herc_r1 = __herc_r0', result.source)

    def test_method_lifting_rejects_captured_and_modified_receiver(self):
        child = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        c = Chunk(Parameters=2, MaxStack=4, Protos=[child], Constants=['Invoke'], Instructions=[
            op('CLOSURE', A=3, F=0), op('MOVE', B=1),
            op('SELF', A=0, B=0, C=256, a=True), op('CALL', A=0, B=2, C=2),
            op('RETURN', A=0, B=2)])
        r = reconstruct(analyse_proto(c, 'main'), connect_closures=True, compact_dispatch=True)
        self.assertTrue(r.source, r.reason)
        self.assertNotIn(':Invoke(', r.source)
        self.assertIn('__herc_r1 = __herc_r0', r.source)
        # Replacing the self register with a literal invalidates a colon call.
        c = Chunk(Parameters=1, MaxStack=2, Constants=['Invoke', 5], Instructions=[
            op('SELF', A=0, B=0, C=256, a=True), op('LOADK', A=1, F=1, g=True),
            op('CALL', A=0, B=2, C=2), op('RETURN', A=0, B=2)])
        r = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertNotIn(':Invoke(', r.source)

    def test_open_method_calls_preserve_results_and_live_values(self):
        from test_reconstruction import run_lua
        c = Chunk(Parameters=2, MaxStack=4, Constants=['Fetch', 8], Instructions=[
            op('SELF', A=1, B=1, C=256, a=True), op('LOADK', A=3, F=1, g=True),
            op('CALL', A=1, B=3, C=0), op('CALL', A=0, B=0, C=2), op('RETURN', A=0, B=2)])
        normal = reconstruct(analyse_proto(c, 'main'), compact_dispatch=False)
        pretty = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertTrue(pretty.source, pretty.reason)
        self.assertIn('__herc_r1:Fetch(8)', pretty.source)
        code = '''
local __herc_vm_select, __herc_vm_unpack = select, unpack
local seen={}
local obj=setmetatable({}, {__index=function(self,k)
  seen[#seen+1]='lookup'; return function(receiver,n)
    assert(receiver==self and n==8); seen[#seen+1]='fetch'; return 4,nil,6
  end
end})
local function consumer(...) assert(select('#',...)==3); local a,b,c=...; assert(a==4 and b==nil and c==6); return 99 end
local a=%s
local b=%s
assert(a(consumer,obj)==99 and b(consumer,obj)==99)
assert(table.concat(seen,',')=='lookup,fetch,lookup,fetch')
print('open method matches')
''' % (normal.source, pretty.source)
        self.assertEqual(run_lua(code).strip(), 'open method matches')
        # A value surviving the open call is observable on zero results.
        c.Instructions[-1] = op('RETURN', A=2, B=2)
        fallback = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertNotIn(':Fetch(', fallback.source)

    def test_call_target_not_inlined_if_live_or_crossing_captured_load(self):
        c = Chunk(MaxStack=1, Constants=['callback'], Instructions=[op('GETGLOBAL', A=0, F=0, g=True),
            op('CALL', A=0, B=1, C=1), op('RETURN', A=0, B=2)])
        result = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertIn('__herc_r0 = callback', result.source)
        self.assertIn('__herc_r0()', result.source)
        self.assertNotIn('callback()', result.source)
        child = Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])
        c = Chunk(Parameters=2, MaxStack=3, Protos=[child], Constants=['callback', 1], Instructions=[
            op('CLOSURE', A=2, F=0), op('MOVE', B=1), op('GETGLOBAL', A=0, F=0, g=True),
            op('LOADK', A=1, F=1, g=True), op('CALL', A=0, B=2, C=2), op('RETURN', A=0, B=2)])
        result = reconstruct(analyse_proto(c, 'main'), connect_closures=True, compact_dispatch=True)
        self.assertIn('__herc_r0 = callback', result.source)
        self.assertNotIn('callback(', result.source)

    def test_method_lookup_exception_order_and_nonliteral_barriers(self):
        from test_reconstruction import run_lua
        c = Chunk(Parameters=1, MaxStack=3, Constants=['Fail', 8], Instructions=[
            op('SELF', A=0, B=0, C=256, a=True), op('LOADK', A=2, F=1, g=True),
            op('CALL', A=0, B=3, C=2), op('RETURN', A=0, B=2)])
        a = reconstruct(analyse_proto(c, 'main'))
        b = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        script = '''
local n=0
local obj=setmetatable({}, {__index=function(_,key) n=n+1; error('failure '..key) end})
local a=%s
local b=%s
local ok1,e1=pcall(a,obj); local ok2,e2=pcall(b,obj)
assert(not ok1 and not ok2 and n==2 and string.find(e1,'failure Fail') and string.find(e2,'failure Fail'))
print('exception matches')
''' % (a.source, b.source)
        self.assertEqual(run_lua(script).strip(), 'exception matches')
        c = Chunk(Parameters=1, MaxStack=3, Constants=['Fail'], Instructions=[
            op('SELF', A=0, B=0, C=256, a=True), op('NEWTABLE', A=2),
            op('CALL', A=0, B=3, C=2), op('RETURN', A=0, B=2)])
        candidate = reconstruct(analyse_proto(c, 'main'), compact_dispatch=True)
        self.assertTrue(candidate.source, candidate.reason)
        self.assertNotIn(':Fail(', candidate.source)
        self.assertIn('__herc_r0 = __herc_r0.Fail', candidate.source)
