"""Test candidate export on synthetic fixtures; never run an unknown source."""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules.candidate_source import candidate_source
from deobfhercules.deserializer import Chunk, Instruction
from deobfhercules.hercules_opcode import OPNAMES
from test_reconstruction import run_lua


def op(name, **kw):
    return Instruction(S=OPNAMES.index(name), **kw)


class CandidateSourceTests(unittest.TestCase):
    def test_real_code_is_uncommented_but_marked_incomplete(self):
        c = Chunk(Parameters=1, MaxStack=2, Instructions=[
            op('MOVE', A=1, B=0), op('RETURN', A=1, B=2)])
        source, count, omitted = candidate_source(c)
        self.assertEqual(count, 1)
        self.assertEqual(omitted, [])
        self.assertIn('NOT THE RECOVERED PROGRAM', source)
        self.assertIn('local function candidate_main()', source)
        self.assertIn('        __herc_r1 = __herc_r0', source)
        self.assertNotIn('-- |', source)
        # Only this trusted synthetic function is executed, not corpus Lua.
        script = source + '\nlocal f = candidate_main()\nprint(f(42))\n'
        self.assertEqual(run_lua(script).strip(), '42')

    def test_unresolved_root_is_omitted_and_children_not_linked_by_guess(self):
        c = Chunk(MaxStack=1, Instructions=[op('LOADK', A=0, F=0, g=True), op('RETURN', A=0, B=2)],
                  Protos=[Chunk(MaxStack=1, Instructions=[op('RETURN', A=0, B=1)])])
        source, count, omitted = candidate_source(c)
        self.assertEqual(count, 1)
        self.assertIn('local function candidate_main_P0()', source)
        self.assertNotIn('local function candidate_main()', source)
        self.assertIn('unresolved LOADK', omitted[0][1])
        self.assertIn('-- main: pc 0: unresolved LOADK', source)

    def test_tool_requires_txt_and_rejects_unsupported_input(self):
        tool = Path(__file__).resolve().parents[1] / 'tools' / 'candidate_source.py'
        with tempfile.TemporaryDirectory() as d:
            inp = Path(d) / 'input.lua'; inp.write_text('return 1')
            for name in ('out.lua', 'out.candidate.txt'):
                out = Path(d) / name
                process = subprocess.run([sys.executable, str(tool), str(inp), str(out)], capture_output=True, timeout=5)
                self.assertNotEqual(process.returncode, 0)
                self.assertFalse(out.exists())

    @unittest.skipUnless(os.environ.get('HERCULES_0122_SAMPLE'), 'pinned sample not configured')
    def test_pinned_sample_preview_keeps_four_prototypes_omitted(self):
        from deobfhercules import deobfuscate
        result = deobfuscate(Path(os.environ['HERCULES_0122_SAMPLE']).read_text())
        source, count, omitted = candidate_source(result.chunk)
        self.assertEqual(result.status, 'PARTIAL_SUCCESS')
        self.assertEqual(count, 25)
        self.assertEqual([p for p, _ in omitted], ['main', 'main.P11', 'main.P11.P0', 'main.P15'])
        self.assertIn('local function candidate_main_P11_P3(', source)
        self.assertIn('-- main: pc 920:', source)
        compiler = os.environ.get('HERCULES_TEST_LUAC51')
        if compiler:
            with tempfile.TemporaryDirectory() as d:
                path = Path(d) / 'preview.txt'; path.write_text(source, encoding='utf-8')
                result = subprocess.run([compiler, '-p', str(path)], capture_output=True, timeout=10)
                self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == '__main__':
    unittest.main()
