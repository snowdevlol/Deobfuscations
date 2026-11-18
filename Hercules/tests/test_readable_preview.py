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
