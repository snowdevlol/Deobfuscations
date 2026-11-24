"""AXOM integration: execute only the trusted synthetic regression fixtures."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
ADAPTER = ROOT / 'IronBrew2' / 'bot_adapter.py'
FIXTURES = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'axom'
sys.path.insert(0, str(ROOT / 'IronBrew2' / 'vendor' / 'axom'))
from modules.luaengine import flatten as flattener
from utils.codec import decompilechunk, parameternames


class AxomTests(unittest.TestCase):
    def run_adapter(self, source):
        return subprocess.run([sys.executable, '-B', str(ADAPTER), str(source)],
                              capture_output=True, timeout=20)

    def test_fixtures_produce_candidates(self):
        for name in ('branch', 'closure', 'loop', 'vararg', 'captured_close', 'while_guard'):
            with self.subTest(name=name):
                proc = self.run_adapter(FIXTURES / (name + '.obfuscated.lua'))
                self.assertEqual(proc.returncode, 0, proc.stderr)
                self.assertTrue(proc.stdout)
                self.assertNotIn(b'extracting vm state', proc.stdout)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_trusted_behavior_matches_original_and_vm(self):
        lua = os.environ['LUA51']
        for name in ('branch', 'closure', 'loop', 'vararg', 'captured_close', 'while_guard'):
            with self.subTest(name=name), tempfile.TemporaryDirectory() as tmp:
                proc = self.run_adapter(FIXTURES / (name + '.obfuscated.lua'))
                self.assertEqual(proc.returncode, 0, proc.stderr)
                candidate = Path(tmp) / 'out.lua'
                candidate.write_bytes(proc.stdout)
                outputs = []
                for source in (FIXTURES / (name + '.lua'), FIXTURES / (name + '.obfuscated.lua'), candidate):
                    run = subprocess.run([lua, str(source)], capture_output=True, timeout=10)
                    self.assertEqual(run.returncode, 0, run.stderr)
                    outputs.append(run.stdout)
                self.assertEqual(outputs[0], outputs[1])
                self.assertEqual(outputs[0], outputs[2])

    def test_complex_captured_close_is_refused_without_partial_source(self):
        for name in ('close_reuse', 'close_mutation'):
            with self.subTest(name=name):
                proc = self.run_adapter(FIXTURES / (name + '.obfuscated.lua'))
                self.assertEqual(proc.returncode, 2)
                self.assertEqual(proc.stdout, b'')
                self.assertIn(b'captured register', proc.stderr)

    def test_infinite_self_jump_and_tail_close(self):
        chunk = {'Instructions': [{'OpName': 'Jmp', 'B': -1}, {'OpName': 'Return', 'B': 1}],
                 'Constants': [], 'Prototypes': []}
        self.assertEqual(decompilechunk(chunk), 'while true do end')
        chunk = {'Instructions': [{'OpName': 'Close', 'A': 0},
                                  {'OpName': 'Jmp', 'B': 1},
                                  {'OpName': 'Return', 'B': 1},
                                  {'OpName': 'Return', 'B': 1}],
                 'Constants': [], 'Prototypes': []}
        self.assertEqual(decompilechunk(chunk), 'return')

    def test_parameter_does_not_shadow_capture(self):
        self.assertEqual(parameternames(2, {0: 'p1', 1: '_p1'}), ['__p1', 'p2'])

    def test_unknown_instruction_and_data_are_not_skipped(self):
        def vm(instructions):
            return {'Version': 'IronBrew V2.7.1', 'Tokens': {},
                    'Chunk': {'Instructions': instructions, 'Prototypes': []}}
        with mock.patch.object(flattener, 'traceflow', return_value=None):
            with self.assertRaisesRegex(RuntimeError, 'unresolved virtual opcode'):
                flattener.flatten(vm([{'Enum': 999}]))
        with self.assertRaisesRegex(RuntimeError, 'unresolved instruction data slot'):
            flattener.flatten(vm([{'IsData': True}]))

    def test_truncated_superinstruction_is_not_skipped(self):
        vm = {'Version': 'IronBrew V2.7.1', 'Tokens': {},
              'Chunk': {'Instructions': [{'Enum': 1}], 'Prototypes': []}}
        statements = [{'Type': 'SuperJump'}, {'Type': 'AssignmentStat'}]
        # The dispatcher contains one super-jump, hence two subtemplates,
        # while the encoded stream contains only one instruction.
        with mock.patch.object(flattener, 'traceflow', return_value=statements), \
             mock.patch.object(flattener, 'issuperjump', side_effect=lambda s, _: s['Type'] == 'SuperJump'), \
             mock.patch.object(flattener, 'findmatchingtemplate', side_effect=[None, {}, {}]):
            with self.assertRaisesRegex(RuntimeError, 'truncated superinstruction'):
                flattener.flatten(vm)

    @unittest.skipUnless(os.environ.get('IB2_PUBLIC_0391'), 'public sample not redistributed')
    def test_public_sample_is_processed_statically_without_executing_it(self):
        import hashlib
        source = Path(os.environ['IB2_PUBLIC_0391'])
        self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(),
                         '0391ee1b4c92e0fbe8680212a003bb66781980567f62e2e7f5aab24bf671cc78')
        proc = self.run_adapter(source)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertTrue(proc.stdout)
        # This checks syntax only; it is NOT a behavioral equivalence test.
        luac = os.environ.get('LUAC51')
        if luac:
            with tempfile.TemporaryDirectory() as tmp:
                candidate = Path(tmp) / 'out.lua'
                candidate.write_bytes(proc.stdout)
                check = subprocess.run([luac, '-p', str(candidate)], capture_output=True, timeout=10)
                self.assertEqual(check.returncode, 0, check.stderr)

    def test_unknown_emitted_instruction_is_not_skipped(self):
        chunk = {'Instructions': [{'OpName': 'Unknown'}], 'Constants': [], 'Prototypes': []}
        with self.assertRaisesRegex(RuntimeError, 'unsupported instruction'):
            decompilechunk(chunk)

    def test_invalid_input_produces_no_candidate(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / 'bad.lua'
            source.write_text('-- IronBrew 2\nreturn 1')
            proc = self.run_adapter(source)
            self.assertEqual(proc.returncode, 2)
            self.assertEqual(proc.stdout, b'')


if __name__ == '__main__':
    unittest.main()
