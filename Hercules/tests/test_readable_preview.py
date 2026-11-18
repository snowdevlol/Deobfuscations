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
        self.assertIn('__herc_r0 = __herc_ambiguous_empty', source)
        self.assertNotIn('__herc_r0 = nil', source)
        self.assertNotIn('__herc_r0 = ""', source)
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
        self.assertIn('__herc_pc == 2', compact.source)  # back edge target remains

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
        self.assertIn('__herc_r1(9)', readable.source)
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
        self.assertIn('__herc_pc', r.source)
