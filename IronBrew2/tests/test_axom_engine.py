"""AXOM integration: execute only the trusted synthetic regression fixtures."""
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
ADAPTER = ROOT / 'IronBrew2' / 'bot_adapter.py'
FIXTURES = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'axom'
EDITED = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited'
EDITED_CALLS = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_calls'
EDITED_SETLIST = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_setlist'
EDITED_SETLIST_MATRIX = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_setlist_matrix'
EDITED_TABLEWIDE = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_tablewide'
EDITED_KEYED = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_keyed'
EDITED_TERMINAL_CLOSE = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_terminal_close'
EDITED_BEHAVIOR_MATRIX = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_behavior_matrix'
LEGACY_BEHAVIOR_MATRIX = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'legacy_behavior_matrix'
CAPTURE = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'capture'
CAPTURE_CASES = ('branch', 'stress00', 'stress03', 'stress07', 'stress13', 'stress19',
                 'recursion', 'recursion_nested', 'recursion_reassign')
sys.path.insert(0, str(ROOT / 'IronBrew2' / 'vendor' / 'axom'))
from modules.luaengine import flatten as flattener
from modules.luaengine.transform import identifyresultpack, verifiedunpack
from utils import asttools as parser
from utils.codec import canhoistcaptured, decompilechunk, instructionset, isvalidident, parameternames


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

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_edited_generic_for_matches_vm_including_false(self):
        # Edited checks truthiness, unlike Lua generic for's nil-only check.
        # This locally generated input intentionally differs from its source.
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_tfor'
        for index in range(3):
            with self.subTest(index=index), tempfile.TemporaryDirectory() as tmp:
                vm = fixtures / f'iterator-{index}.obfuscated.lua'
                proc = self.run_adapter(vm)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                candidate = Path(tmp) / 'candidate.lua'
                candidate.write_bytes(proc.stdout)
                results = [subprocess.run([os.environ['LUA51'], str(p)], capture_output=True, timeout=10)
                           for p in (vm, candidate)]
                self.assertEqual(results[0].returncode, 0, results[0].stderr)
                self.assertEqual((results[0].returncode, results[0].stdout, results[0].stderr),
                                 (results[1].returncode, results[1].stdout, results[1].stderr))
                self.assertEqual(results[0].stdout, b'next\tstate\t0\nbody\t1\tfirst\nnext\tstate\t1\n')

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_edited_large_generic_for_matches_source_and_vm(self):
        examples = ROOT / 'IronBrew2' / 'examples'
        vm = examples / 'edited-large-obfuscated.lua'
        with tempfile.TemporaryDirectory() as tmp:
            proc = self.run_adapter(vm)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            candidate = Path(tmp) / 'candidate.lua'
            candidate.write_bytes(proc.stdout)
            results = [subprocess.run([os.environ['LUA51'], str(p)], capture_output=True, timeout=10)
                       for p in (examples / 'edited-large-source.lua', vm, candidate)]
            for result in results:
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual((result.stdout, result.stderr), (results[0].stdout, results[0].stderr))

    def test_edited_generic_for_handler_match_is_strict(self):
        sample = ('A=Inst[2];C=Inst[4];Offset=A+2;'
                  'Result={Stack[A](Stack[A+1],Stack[Offset])};'
                  'for I=1,C do Stack[Offset+I]=Result[I] end;'
                  'R=Stack[A+3];if R then Stack[Offset]=R else IP=IP+1 end')
        ast = lambda text: parser.loadast(text)['StatementList']
        known = frozenset({'Inst', 'Stack', 'IP'})
        expected = ast(sample)
        self.assertTrue(flattener.strictloopmatch(ast(sample), expected, known))
        for altered in (sample.replace('Stack[A+3]', 'Stack[A+2]'),
                        sample.replace('IP+1', 'IP+2'),
                        sample.replace('Stack[Offset+I]', 'Other[Offset+I]'),
                        sample.replace('Stack[Offset]=R', 'Stack[A]=R')):
            with self.subTest(altered=altered):
                self.assertFalse(flattener.strictloopmatch(ast(altered), expected, known))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_edited_fixed_tail_call_preserves_incremental_nil_appends(self):
        # The generator appends to #Args, which compacts nil values; compare
        # against the VM rather than assuming original source semantics.
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_tail'
        expected = b'args\t5\ta\tb\tc\tnil\tnil\ndone\nargs\t3\tx\ty\tnil\ndone\n'
        for index in range(4):
            with self.subTest(index=index), tempfile.TemporaryDirectory() as tmp:
                vm = fixtures / f'fixed-{index}.obfuscated.lua'
                proc = self.run_adapter(vm)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                candidate = Path(tmp) / 'candidate.lua'
                candidate.write_bytes(proc.stdout)
                runs = [subprocess.run([os.environ['LUA51'], str(p)], capture_output=True, timeout=10)
                        for p in (vm, candidate)]
                self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                self.assertEqual(runs[0].stdout, expected)
                self.assertEqual((runs[0].returncode, runs[0].stdout, runs[0].stderr),
                                 (runs[1].returncode, runs[1].stdout, runs[1].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_edited_open_tail_preserves_argument_count_and_nil_compaction(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_tail'
        expected = b'args\t0\ndone\nargs\t1\tone\ndone\nargs\t5\ta\tb\tc\tnil\tnil\ndone\n'
        for index in range(4):
            with self.subTest(index=index), tempfile.TemporaryDirectory() as tmp:
                vm = fixtures / f'open-{index}.obfuscated.lua'
                proc = self.run_adapter(vm)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                candidate = Path(tmp) / 'candidate.lua'
                candidate.write_bytes(proc.stdout)
                runs = [subprocess.run([os.environ['LUA51'], str(p)], capture_output=True, timeout=10)
                        for p in (vm, candidate)]
                self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                self.assertEqual(runs[0].stdout, expected)
                self.assertEqual((runs[0].returncode, runs[0].stdout, runs[0].stderr),
                                 (runs[1].returncode, runs[1].stdout, runs[1].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_edited_open_tail_consumes_open_call_results(self):
        vm = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_tail' / 'producer-0.obfuscated.lua'
        with tempfile.TemporaryDirectory() as tmp:
            proc = self.run_adapter(vm)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            candidate = Path(tmp) / 'candidate.lua'
            candidate.write_bytes(proc.stdout)
            runs = [subprocess.run([os.environ['LUA51'], str(p)], capture_output=True, timeout=10)
                    for p in (vm, candidate)]
            self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
            self.assertEqual(runs[0].stdout, b'producer\nsink\t3\t1\t3\tnil\n')
            self.assertEqual((runs[0].returncode, runs[0].stdout, runs[0].stderr),
                             (runs[1].returncode, runs[1].stdout, runs[1].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_edited_method_tail_preserves_receiver_and_lookup(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_method_tail'
        for name, count, expected in (
            ('method_tail', 4, b'm\t5\t3\tnil\n3\n'),
            ('method_meta', 3, b'lookup\tm\nmethod\t5\t3\tnil\n3\n')):
            for index in range(count):
                with self.subTest(name=name, index=index), tempfile.TemporaryDirectory() as tmp:
                    vm = fixtures / f'{name}-{index}.obfuscated.lua'
                    proc = self.run_adapter(vm)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = Path(tmp) / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    runs = [subprocess.run([os.environ['LUA51'], str(p)], capture_output=True, timeout=10)
                            for p in (vm, candidate)]
                    self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                    self.assertEqual(runs[0].stdout, expected)
                    self.assertEqual((runs[0].returncode, runs[0].stdout, runs[0].stderr),
                                     (runs[1].returncode, runs[1].stdout, runs[1].stderr))

    def test_edited_method_tail_rejects_unproven_lookup_order(self):
        import copy
        chunk = {'Instructions': [
            {'OpName': 'GetGlobal', 'A': 0, 'B': 0},
            {'OpName': 'Self', 'A': 0, 'B': 0, 'C': 257},
            {'OpName': 'LoadK', 'A': 2, 'B': 2},
            {'OpName': 'TailCall', 'A': 0, 'B': 3, 'C': 0, '_edited_tail_list': True},
            {'OpName': 'Return', 'A': 0, 'B': 0}],
            'Constants': ['obj', 'm', 3], 'Prototypes': []}
        self.assertIn('__ib2_tail_receiver', decompilechunk(copy.deepcopy(chunk)))
        impure = copy.deepcopy(chunk)
        impure['Instructions'].insert(2, {'OpName': 'Call', 'A': 5, 'B': 1, 'C': 1})
        replaced = copy.deepcopy(chunk)
        replaced['Instructions'][1]['B'] = 2
        for bad in (impure, replaced):
            with self.subTest(bad=bad), self.assertRaisesRegex(RuntimeError, 'unsafe edited method tail call'):
                decompilechunk(bad)

    def test_edited_tail_handler_checks_length_and_operands(self):
        sample = ('A=Inst[2];Args={};Lim=A+Inst[3]-1;'
                  'for I=A+1,Lim do Args[#Args+1]=Stack[I] end;'
                  'do return Stack[A](Unpack(Args,1,Lim-A)) end')
        ast = lambda text: parser.loadast(text)['StatementList']
        known = frozenset({'Inst', 'Stack', 'Unpack'})
        expected = ast(sample)
        self.assertTrue(flattener.strictloopmatch(ast(sample), expected, known))
        for changed in (sample.replace('#Args+1', '#Args+2'),
                        sample.replace('#Args', '-Args'),
                        sample.replace('Stack[I]', 'Other[I]'),
                        sample.replace('Lim-A', 'Lim+A')):
            with self.subTest(changed=changed):
                self.assertFalse(flattener.strictloopmatch(ast(changed), expected, known))

    def test_edited_generic_for_rejects_unsafe_control_lifetimes(self):
        def chunk(body, after=None, jump=-3):
            return {'Instructions': [
                {'OpName': 'Jmp', 'B': 1}, body,
                {'OpName': 'TForLoop', 'A': 0, 'C': 1, '_edited_tfor_truthy': True},
                {'OpName': 'Jmp', 'B': jump},
                *(after or []), {'OpName': 'Return', 'A': 0, 'B': 1}],
                'Constants': [], 'Prototypes': [], 'Parameters': 3}
        safe = chunk({'OpName': 'Move', 'A': 5, 'B': 3})
        self.assertIn('if not k_3 then break end', decompilechunk(safe))
        with self.assertRaisesRegex(RuntimeError, 'unsafe edited generic loop controls'):
            decompilechunk(chunk({'OpName': 'Move', 'A': 1, 'B': 3}))
        with self.assertRaisesRegex(RuntimeError, 'unsafe edited generic loop register lifetime'):
            decompilechunk(chunk({'OpName': 'Move', 'A': 5, 'B': 3},
                                 [{'OpName': 'Move', 'A': 6, 'B': 3}]))
        with self.assertRaisesRegex(RuntimeError, 'unsafe edited generic loop register lifetime'):
            decompilechunk(chunk({'OpName': 'Move', 'A': 5, 'B': 3}, jump=-2))

    def test_edited_fixtures_produce_candidates(self):
        for name in ('branch', 'while_guard', 'loop', 'comparisons', 'nan2', 'closure', 'vararg'):
            with self.subTest(name=name):
                proc = self.run_adapter(EDITED / (name + '.obfuscated.lua'))
                self.assertEqual(proc.returncode, 0, proc.stderr)
                self.assertTrue(proc.stdout)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_edited_vm_behavior_is_preserved(self):
        # Compare to the generated VM, not just the original: the Edited
        # generator itself changes NaN comparison semantics (nan2).
        lua = os.environ['LUA51']
        for name in ('branch', 'while_guard', 'loop', 'comparisons', 'nan2', 'closure', 'vararg'):
            with self.subTest(name=name), tempfile.TemporaryDirectory() as tmp:
                source = EDITED / (name + '.obfuscated.lua')
                proc = self.run_adapter(source)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                candidate = Path(tmp) / 'out.lua'
                candidate.write_bytes(proc.stdout)
                vm = subprocess.run([lua, str(source)], capture_output=True, timeout=10)
                result = subprocess.run([lua, str(candidate)], capture_output=True, timeout=10)
                self.assertEqual(vm.returncode, 0, vm.stderr)
                self.assertEqual((result.returncode, result.stdout, result.stderr),
                                 (vm.returncode, vm.stdout, vm.stderr))
                if name != 'nan2':
                    original = subprocess.run([lua, str(EDITED / (name + '.lua'))],
                                              capture_output=True, timeout=10)
                    self.assertEqual((original.returncode, original.stdout, original.stderr),
                                     (vm.returncode, vm.stdout, vm.stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_additional_randomized_edited_behavior_matrix(self):
        # Locally authored programs only; never execute public/user inputs.
        cases = ('loops', 'empty_loop', 'closures', 'varargs', 'tables',
                 'methods', 'strings', 'branch', 'recursion', 'while',
                 'multi', 'metatable')
        for name in cases:
            original = subprocess.run([os.environ['LUA51'], str(EDITED_BEHAVIOR_MATRIX / (name + '.lua'))],
                                      capture_output=True, timeout=10)
            self.assertEqual(original.returncode, 0, original.stderr)
            for variant in range(2):
                with self.subTest(name=name, variant=variant), tempfile.TemporaryDirectory() as tmp:
                    vm = EDITED_BEHAVIOR_MATRIX / f'{name}-{variant}.obfuscated.lua'
                    proc = self.run_adapter(vm)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = Path(tmp) / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    vm_run, result = [subprocess.run([os.environ['LUA51'], str(path)],
                                                     capture_output=True, timeout=10)
                                      for path in (vm, candidate)]
                    self.assertEqual((vm_run.returncode, vm_run.stdout, vm_run.stderr),
                                     (original.returncode, original.stdout, original.stderr))
                    self.assertEqual((result.returncode, result.stdout, result.stderr),
                                     (vm_run.returncode, vm_run.stdout, vm_run.stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_additional_randomized_legacy_behavior_matrix(self):
        cases = ('loops', 'empty_loop', 'closures', 'varargs', 'tables',
                 'methods', 'strings', 'branch', 'recursion', 'while',
                 'multi', 'metatable')
        for name in cases:
            original = subprocess.run([os.environ['LUA51'], str(EDITED_BEHAVIOR_MATRIX / (name + '.lua'))],
                                      capture_output=True, timeout=10)
            self.assertEqual(original.returncode, 0, original.stderr)
            for variant in range(2):
                with self.subTest(name=name, variant=variant), tempfile.TemporaryDirectory() as tmp:
                    vm = LEGACY_BEHAVIOR_MATRIX / f'{name}-{variant}.obfuscated.lua'
                    proc = self.run_adapter(vm)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = Path(tmp) / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    vm_run, result = [subprocess.run([os.environ['LUA51'], str(path)],
                                                     capture_output=True, timeout=10)
                                      for path in (vm, candidate)]
                    self.assertEqual((vm_run.returncode, vm_run.stdout, vm_run.stderr),
                                     (original.returncode, original.stdout, original.stderr))
                    self.assertEqual((result.returncode, result.stdout, result.stderr),
                                     (vm_run.returncode, vm_run.stdout, vm_run.stderr))

    def test_unreachable_post_return_jump_with_incoming_edge_is_not_dropped(self):
        chunk = {'Instructions': [
            {'OpName': 'Jmp', 'B': 1},
            {'OpName': 'Return', 'A': 0, 'B': 1},
            {'OpName': 'Jmp', 'B': 1},
            {'OpName': 'LoadK', 'A': 0, 'B': 0},
            {'OpName': 'Return', 'A': 0, 'B': 2}],
            'Constants': [1], 'Prototypes': []}
        with self.assertRaisesRegex(RuntimeError, 'unresolved jump'):
            decompilechunk(chunk)

    def test_modified_edited_result_helper_is_refused(self):
        original = (EDITED / 'closure.obfuscated.lua').read_text()
        helper = "return{...},M('#',...)end"
        self.assertEqual(original.count(helper), 1)
        for replacement in ('return{...},0 end', "return{...},M('#',...)+1 end"):
            with self.subTest(replacement=replacement), tempfile.TemporaryDirectory() as tmp:
                source = Path(tmp) / 'modified.lua'
                source.write_text(original.replace(helper, replacement))
                proc = self.run_adapter(source)
                self.assertEqual(proc.returncode, 2)
                self.assertEqual(proc.stdout, b'')

    def test_modified_edited_unpack_alias_is_refused(self):
        original = (EDITED / 'closure.obfuscated.lua').read_text()
        alias = 'local t=unpack;'
        self.assertEqual(original.count(alias), 1)
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / 'modified.lua'
            source.write_text(original.replace(alias, alias + 't=print;'))
            proc = self.run_adapter(source)
            self.assertEqual(proc.returncode, 2)
            self.assertEqual(proc.stdout, b'')

    def test_modified_edited_vararg_count_is_refused(self):
        original = (EDITED_CALLS / 'case01_0.obfuscated.lua').read_text()
        count = "local d=h('#',...)-1"
        self.assertEqual(original.count(count), 1)
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / 'modified.lua'
            source.write_text(original.replace(count, "local d=h('#',...)-2"))
            proc = self.run_adapter(source)
            self.assertEqual(proc.returncode, 2)
            self.assertEqual(proc.stdout, b'')

    def test_unpack_binding_must_be_standard_and_stable(self):
        def verify(source):
            ast = parser.refineast(parser.loadast(source), {'renamevariables': True})
            return verifiedunpack(ast['StatementList'], ast['StatementList'][0]['VarList'][0]['Source'])
        self.assertTrue(verify('local U=unpack'))
        self.assertTrue(verify('local U=unpack or table.unpack'))
        self.assertFalse(verify('local U=print'))
        self.assertFalse(verify('local U=unpack or math.random'))
        self.assertFalse(verify('local U=unpack; U=print'))
        self.assertFalse(verify('local U=unpack; function U(...) return 0 end'))

    def test_result_pack_helper_requires_stable_exact_implementation(self):
        def check(extra='', body='return {...}, S("#",...)'):
            text = f'local S=select; local function pack(...) {body} end; local P=pack; {extra}'
            ast = parser.refineast(parser.loadast(text), {'renamevariables': True})
            statements = ast['StatementList']
            return identifyresultpack(statements, statements)
        self.assertIsNotNone(check())
        self.assertIsNone(check(body='return {...}, 0'))
        self.assertIsNone(check(extra='pack = function(...) return {},0 end'))
        self.assertIsNone(check(extra='P = function(...) return {},0 end'))
        self.assertIsNone(check(extra='S = function(...) return 0 end'))
        self.assertIsNone(check(extra='function P(...) return {},0 end'))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_edited_call_matrix_matches_vm_and_original(self):
        with tempfile.TemporaryDirectory() as tmp:
            for index in range(14):
                original = EDITED_CALLS / f'case{index:02}.lua'
                expected = subprocess.run([os.environ['LUA51'], str(original)],
                                          capture_output=True, timeout=10)
                self.assertEqual(expected.returncode, 0, expected.stderr)
                for variant in range(3):
                    with self.subTest(case=index, variant=variant):
                        vm = EDITED_CALLS / f'case{index:02}_{variant}.obfuscated.lua'
                        proc = self.run_adapter(vm)
                        self.assertEqual(proc.returncode, 0, proc.stderr)
                        candidate = Path(tmp) / 'out.lua'
                        candidate.write_bytes(proc.stdout)
                        for source in (vm, candidate):
                            run = subprocess.run([os.environ['LUA51'], str(source)],
                                                 capture_output=True, timeout=10)
                            self.assertEqual((run.returncode, run.stdout, run.stderr),
                                             (expected.returncode, expected.stdout, expected.stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_edited_extra_calls_match_vm_and_original(self):
        with tempfile.TemporaryDirectory() as tmp:
            for name in ('extra00', 'extra04', 'extra07', 'extra08', 'extra13', 'extra16'):
                with self.subTest(name=name):
                    vm = EDITED_CALLS / f'{name}.obfuscated.lua'
                    proc = self.run_adapter(vm)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = Path(tmp) / 'out.lua'
                    candidate.write_bytes(proc.stdout)
                    results = [subprocess.run([os.environ['LUA51'], str(source)],
                                              capture_output=True, timeout=10)
                               for source in (EDITED_CALLS / f'{name}.lua', vm, candidate)]
                    expected = (results[0].returncode, results[0].stdout, results[0].stderr)
                    self.assertEqual(results[0].returncode, 0, results[0].stderr)
                    for run in results[1:]:
                        self.assertEqual((run.returncode, run.stdout, run.stderr), expected)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_edited_previously_unhandled_open_tail_matches_vm(self):
        vm = EDITED_CALLS / 'extra05.obfuscated.lua'
        with tempfile.TemporaryDirectory() as tmp:
            proc = self.run_adapter(vm)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            candidate = Path(tmp) / 'out.lua'
            candidate.write_bytes(proc.stdout)
            runs = [subprocess.run([os.environ['LUA51'], str(p)], capture_output=True, timeout=10)
                    for p in (vm, candidate)]
            self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
            self.assertEqual(runs[0].stdout, b'1\t3\tnil\n')
            self.assertEqual((runs[0].returncode, runs[0].stdout, runs[0].stderr),
                             (runs[1].returncode, runs[1].stdout, runs[1].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_edited_noarg_trusted_behavior(self):
        cases = ('case12_0', 'case14_0')
        with tempfile.TemporaryDirectory() as tmp:
            for name in cases:
                with self.subTest(name=name):
                    source = EDITED_SETLIST / (name + '.lua')
                    vm = EDITED_SETLIST / (name + '.obfuscated.lua')
                    proc = self.run_adapter(vm)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = Path(tmp) / 'out.lua'
                    candidate.write_bytes(proc.stdout)
                    runs = [subprocess.run([os.environ['LUA51'], str(path)],
                                           capture_output=True, timeout=10)
                            for path in (source, vm, candidate)]
                    expected = (runs[0].returncode, runs[0].stdout, runs[0].stderr)
                    self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                    for run in runs[1:]:
                        self.assertEqual((run.returncode, run.stdout, run.stderr), expected)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_edited_open_setlist_matches_vm_not_necessarily_source(self):
        # Includes nil holes, zero returns, side effects, modified global select,
        # helper-name collisions, loops, varargs and nested prototypes. The VM
        # and source need not agree on # of a sparse table.
        accepted = set(range(16))
        with tempfile.TemporaryDirectory() as tmp:
            for index in range(16):
                for variant in range(3):
                    with self.subTest(case=index, variant=variant):
                        vm = EDITED_SETLIST_MATRIX / f'case{index:02}_{variant}.obfuscated.lua'
                        proc = self.run_adapter(vm)
                        if index not in accepted:
                            self.assertEqual(proc.returncode, 2, proc.stderr)
                            self.assertEqual(proc.stdout, b'')
                            continue
                        self.assertEqual(proc.returncode, 0, proc.stderr)
                        candidate = Path(tmp) / 'candidate.lua'
                        candidate.write_bytes(proc.stdout)
                        runs = [subprocess.run([os.environ['LUA51'], str(path)],
                                               capture_output=True, timeout=10)
                                for path in (vm, candidate)]
                        self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                        self.assertEqual((runs[0].returncode, runs[0].stdout, runs[0].stderr),
                                         (runs[1].returncode, runs[1].stdout, runs[1].stderr))
            for name in ('order', 'pre_mutate'):
                with self.subTest(name=name):
                    vm = EDITED_SETLIST / (name + '.obfuscated.lua')
                    proc = self.run_adapter(vm)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = Path(tmp) / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    runs = [subprocess.run([os.environ['LUA51'], str(path)],
                                           capture_output=True, timeout=10)
                            for path in (vm, candidate)]
                    self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                    self.assertEqual((runs[0].returncode, runs[0].stdout, runs[0].stderr),
                                     (runs[1].returncode, runs[1].stdout, runs[1].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_edited_fixed_tables_and_open_prefix_match_vm(self):
        # Includes nil holes, trailing values, captured tables, arithmetic
        # metamethods, loops, and global unpack replacements with side effects.
        with tempfile.TemporaryDirectory() as tmp:
            for index in range(18):
                for variant in range(3):
                    with self.subTest(case=index, variant=variant):
                        vm = EDITED_TABLEWIDE / f'case{index:02}_{variant}.obfuscated.lua'
                        proc = self.run_adapter(vm)
                        self.assertEqual(proc.returncode, 0, proc.stderr)
                        candidate = Path(tmp) / 'candidate.lua'
                        candidate.write_bytes(proc.stdout)
                        runs = [subprocess.run([os.environ['LUA51'], str(path)],
                                               capture_output=True, timeout=10)
                                for path in (vm, candidate)]
                        self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                        self.assertEqual((runs[0].returncode, runs[0].stdout, runs[0].stderr),
                                         (runs[1].returncode, runs[1].stdout, runs[1].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_edited_mixed_keyed_and_list_entries_match_vm(self):
        # Key/value side effects, overwrites, custom unpack and later captures.
        with tempfile.TemporaryDirectory() as tmp:
            for index in range(12):
                for variant in range(3):
                    with self.subTest(case=index, variant=variant):
                        vm = EDITED_KEYED / f'case{index:02}_{variant}.obfuscated.lua'
                        proc = self.run_adapter(vm)
                        self.assertEqual(proc.returncode, 0, proc.stderr)
                        candidate = Path(tmp) / 'candidate.lua'
                        candidate.write_bytes(proc.stdout)
                        runs = [subprocess.run([os.environ['LUA51'], str(path)],
                                               capture_output=True, timeout=10)
                                for path in (vm, candidate)]
                        self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                        self.assertEqual((runs[0].returncode, runs[0].stdout, runs[0].stderr),
                                         (runs[1].returncode, runs[1].stdout, runs[1].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_terminal_close_preserves_captured_cells(self):
        # After CLOSE, closures share their detached cell. Root-join closes
        # and later reuse are tested; the loop case remains rejected.
        harness = EDITED_TERMINAL_CLOSE / 'harness.lua'
        with tempfile.TemporaryDirectory() as tmp:
            for index in range(8):
                for variant in range(3):
                    with self.subTest(case=index, variant=variant):
                        vm = EDITED_TERMINAL_CLOSE / f'case{index:02}_{variant}.obfuscated.lua'
                        proc = self.run_adapter(vm)
                        if index == 6:
                            self.assertEqual(proc.returncode, 2, proc.stderr)
                            self.assertEqual(proc.stdout, b'')
                            continue
                        self.assertEqual(proc.returncode, 0, proc.stderr)
                        candidate = Path(tmp) / 'candidate.lua'
                        candidate.write_bytes(proc.stdout)
                        for flag in ('true', 'false'):
                            runs = [subprocess.run([os.environ['LUA51'], str(harness), str(path), flag],
                                                   capture_output=True, timeout=10)
                                    for path in (EDITED_TERMINAL_CLOSE / f'case{index:02}.lua', vm, candidate)]
                            self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                            for run in runs[1:]:
                                self.assertEqual((run.returncode, run.stdout, run.stderr),
                                                 (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def test_edited_allocation_global_unpack_cannot_be_replaced(self):
        original = (EDITED_TABLEWIDE / 'case00_0.obfuscated.lua').read_text()
        call = 'unpack({},1,l[3])'
        self.assertGreaterEqual(original.count(call), 1)
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / 'modified.lua'
            source.write_text(original.replace(call, 'print({},1,l[3])'))
            proc = self.run_adapter(source)
            self.assertEqual(proc.returncode, 2)
            self.assertEqual(proc.stdout, b'')

    def test_edited_setlist_requires_unexposed_fresh_table_and_safe_flow(self):
        def table(): return {'OpName': 'NewTable', 'A': 0}
        def load(): return {'OpName': 'GetGlobal', 'A': 1, 'B': 0}
        def producer(): return {'OpName': 'Call', 'A': 1, 'B': 1, 'C': 0, '_edited_open_call': True}
        def consumer(): return {'OpName': 'SetList', 'A': 0, 'B': 0, 'C': 1, '_edited_setlist_open': True}
        def ret(): return {'OpName': 'Return', 'A': 0, 'B': 2}
        def build(instructions, protos=None):
            return {'Instructions': instructions, 'Constants': ['f'], 'Prototypes': protos or []}
        out = decompilechunk(build([table(), load(), producer(), consumer(), ret()]))
        self.assertIn('local __ib2_select = select', out)
        self.assertIn('t[i] = values[i]', out)
        for middle in ([{'OpName': 'SetGlobal', 'A': 0, 'B': 0}],
                       [{'OpName': 'SetTable', 'A': 0, 'B': 256, 'C': 0}],
                       [{'OpName': 'LoadBool', 'A': 5, 'B': 1, 'C': 1}],
                       [{'OpName': 'Jmp', 'B': 0}],
                       [{'CustomOp': 'SetTop', 'OpName': 'Custom', 'OrigA': 0}]):
            with self.subTest(middle=middle), self.assertRaises(RuntimeError):
                decompilechunk(build([table(), *middle, load(), producer(), consumer(), ret()]))
        child = {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'Return', 'A': 0, 'B': 2}],
                 'Constants': [], 'Prototypes': []}
        capture = [{'OpName': 'Closure', 'A': 2, 'B': 0, 'UpvalueCount': 1},
                   {'OpName': 'Move', 'A': 0, 'B': 0}]
        # A later capture is safe only in the absence of a possible backedge.
        decompilechunk(build([table(), load(), producer(), consumer(), *capture, ret()], [child]))
        with self.assertRaises(RuntimeError):
            decompilechunk(build([table(), *capture, load(), producer(), consumer(), ret()], [child]))
        with self.assertRaises(RuntimeError):
            decompilechunk(build([table(), load(), producer(), consumer(), *capture,
                                  {'OpName': 'Jmp', 'B': -7}, ret()], [child]))
        with self.assertRaisesRegex(RuntimeError, 'unproven open-result consumer'):
            decompilechunk(build([table(), consumer(), ret()]))
        with self.assertRaises(RuntimeError):
            decompilechunk(build([table(), {'OpName': 'VarArg', 'A': 1, 'B': 0,
                                           '_edited_vararg_open': True}, consumer(), ret(),
                                  {'OpName': 'Jmp', 'B': -3}]))

    def test_edited_setlist_handler_matching_is_strict(self):
        sample = ('local A=Inst[2];local T=Stack[A];local X=Top-A;'
                  'for Idx=1,X do T[Idx]=Stack[A+Idx] end')
        ast = lambda text: parser.loadast(text)['StatementList']
        known = frozenset({'Inst', 'Stack', 'Top'})
        self.assertTrue(flattener.strictloopmatch(ast(sample), ast(sample), known))
        for altered in (sample.replace('Top-A', 'Top-A-1'),
                        sample.replace('T[Idx]', 'T[Idx+1]'),
                        sample.replace('Stack[A+Idx]', 'Stack[A]'),
                        sample.replace('Stack[A]', 'Other[A]')):
            with self.subTest(altered=altered):
                self.assertFalse(flattener.strictloopmatch(ast(altered), ast(sample), known))

    def test_noarg_top_source_must_be_local(self):
        def check(declaration):
            ast = parser.refineast(parser.loadast(declaration + '; Stack[Inst[2]](); Top=Value'),
                                   {'renamevariables': True})
            return flattener.local_top_source(ast['StatementList'][-2:])
        self.assertTrue(check('local Value=0'))
        self.assertFalse(check('local Other=0'))

    def test_modified_noarg_top_global_is_refused(self):
        original = (EDITED_CALLS / 'extra16.obfuscated.lua').read_text()
        handler = 'e[l[2]]();n=c;'
        self.assertGreaterEqual(original.count(handler), 1)
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / 'modified.lua'
            source.write_text(original.replace(handler, 'e[l[2]]();n=unsafeGlobal;'))
            proc = self.run_adapter(source)
            self.assertEqual(proc.returncode, 2)
            self.assertEqual(proc.stdout, b'')

    def test_noarg_unknown_top_cannot_feed_open_consumers(self):
        noarg = {'OpName': 'Call', 'A': 3, 'B': 1, 'C': 1, '_edited_unknown_top': True}
        for op in ('Call', 'TailCall', 'Return', 'SetList'):
            instructions = [dict(noarg), {'OpName': op, 'A': 0, 'B': 0, 'C': 1}]
            with self.subTest(op=op), self.assertRaisesRegex(RuntimeError, 'unknown VM top'):
                decompilechunk({'Instructions': instructions, 'Constants': [], 'Prototypes': []})

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_sparse_setlist_vm_matches_incremental_table_writes(self):
        # Lua 5.1 permits different borders for sparse tables. The VM fills
        # an empty table incrementally, so a constructor need not be equivalent.
        vm = subprocess.run([os.environ['LUA51'], str(EDITED_SETLIST / 'sparse.obfuscated.lua')],
                            capture_output=True, timeout=10)
        incremental = subprocess.run([os.environ['LUA51'], '-e',
            "local t={} t[1]=nil t[2]=2 print('length',#t,t[1],t[2])"],
            capture_output=True, timeout=10)
        self.assertEqual(vm.returncode, 0, vm.stderr)
        self.assertEqual((vm.returncode, vm.stdout, vm.stderr),
                         (incremental.returncode, incremental.stdout, incremental.stderr))
        with tempfile.TemporaryDirectory() as tmp:
            proc = self.run_adapter(EDITED_SETLIST / 'sparse.obfuscated.lua')
            self.assertEqual(proc.returncode, 0, proc.stderr)
            candidate = Path(tmp) / 'candidate.lua'
            candidate.write_bytes(proc.stdout)
            run = subprocess.run([os.environ['LUA51'], str(candidate)], capture_output=True, timeout=10)
            self.assertEqual((run.returncode, run.stdout, run.stderr),
                             (vm.returncode, vm.stdout, vm.stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_edited_open_call_after_numeric_loop_detachment_matches_vm(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'loop_detached'
        for index in range(4):
            with self.subTest(index=index), tempfile.TemporaryDirectory() as tmp:
                vm = fixtures / f'open-{index}.obfuscated.lua'
                proc = self.run_adapter(vm)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                candidate = Path(tmp) / 'candidate.lua'
                candidate.write_bytes(proc.stdout)
                runs = [subprocess.run([os.environ['LUA51'], str(p)], capture_output=True, timeout=10)
                        for p in (fixtures / 'open.lua', vm, candidate)]
                self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                for run in runs[1:]:
                    self.assertEqual((run.returncode, run.stdout, run.stderr),
                                     (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_edited_generic_loop_detaches_captured_results(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'loop_detached'
        for index in range(4):
            with tempfile.TemporaryDirectory() as tmp:
                vm = fixtures / f'generic-{index}.obfuscated.lua'
                proc = self.run_adapter(vm)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                candidate = Path(tmp) / 'candidate.lua'
                candidate.write_bytes(proc.stdout)
                runner = Path(tmp) / 'runner.lua'
                runner.write_text('values=arg[2]=="false" and {0,false,19} or {3,5,7}; dofile(arg[1])')
                for values in ('normal', 'false'):
                    with self.subTest(index=index, values=values):
                        runs = [subprocess.run([os.environ['LUA51'], str(runner), str(p), values],
                                               capture_output=True, timeout=10)
                                for p in (fixtures / 'generic.lua', vm, candidate)]
                        self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                        for run in runs[1:]:
                            self.assertEqual((run.returncode, run.stdout, run.stderr),
                                             (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def test_edited_loop_detachment_rejects_skips_and_later_capture(self):
        import copy
        child = {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'Return', 'A': 0, 'B': 2}],
                 'Constants': [], 'Prototypes': []}
        chunk = {'Instructions': [
            {'OpName': 'LoadK', 'A': 1, 'B': 0}, {'OpName': 'LoadK', 'A': 2, 'B': 1},
            {'OpName': 'LoadK', 'A': 3, 'B': 0}, {'OpName': 'ForPrep', 'A': 1, 'B': 4},
            {'OpName': 'Move', 'A': 5, 'B': 4},
            {'OpName': 'Closure', 'A': 6, 'B': 0, 'UpvalueCount': 1},
            {'OpName': 'Move', 'A': 0, 'B': 5}, {'OpName': 'Close', 'A': 5},
            {'OpName': 'ForLoop', 'A': 1, 'B': -5},
            {'OpName': 'GetGlobal', 'A': 1, 'B': 2}, {'OpName': 'GetGlobal', 'A': 4, 'B': 3},
            {'OpName': 'Call', 'A': 4, 'B': 1, 'C': 0, '_edited_open_call': True},
            {'OpName': 'Call', 'A': 1, 'B': 0, 'C': 1, '_edited_b0': True},
            {'OpName': 'Return', 'A': 0, 'B': 1}],
            'Constants': [1, 3, 'sink', 'producer'], 'Prototypes': [child]}
        self.assertIn('for i_4', decompilechunk(copy.deepcopy(chunk)))
        skip = copy.deepcopy(chunk)
        skip['Instructions'].insert(7, {'OpName': 'LoadBool', 'A': 7, 'B': 1, 'C': 1})
        skip['Instructions'][3]['B'] = 5
        skip['Instructions'][9]['B'] = -6
        later = copy.deepcopy(chunk)
        later['Instructions'][9:9] = [
            {'OpName': 'Closure', 'A': 7, 'B': 0, 'UpvalueCount': 1},
            {'OpName': 'Move', 'A': 0, 'B': 5}]
        for bad in (skip, later):
            with self.subTest(bad=bad), self.assertRaisesRegex(RuntimeError, 'unsafe open-result call'):
                decompilechunk(bad)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_edited_literal_list_generic_loop_captures_match_vm(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'loop_detached'
        for name, count in (('literal', 4), ('iter_both', 3), ('iter_false', 3)):
            for index in range(count):
                with self.subTest(name=name, index=index), tempfile.TemporaryDirectory() as tmp:
                    vm = fixtures / f'{name}-{index}.obfuscated.lua'
                    proc = self.run_adapter(vm)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = Path(tmp) / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    runs = [subprocess.run([os.environ['LUA51'], str(p)], capture_output=True, timeout=10)
                            for p in (fixtures / f'{name}.lua', vm, candidate)]
                    self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                    for run in runs[1:]:
                        self.assertEqual((run.returncode, run.stdout, run.stderr),
                                         (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def test_edited_generic_loop_detachment_rejects_close_skip(self):
        import copy
        child = {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'Return', 'A': 0, 'B': 2}],
                 'Constants': [], 'Prototypes': []}
        chunk = {'Instructions': [
            {'OpName': 'GetGlobal', 'A': 1, 'B': 0}, {'OpName': 'GetGlobal', 'A': 2, 'B': 1},
            {'OpName': 'Call', 'A': 1, 'B': 2, 'C': 4}, {'OpName': 'Jmp', 'B': 3},
            {'OpName': 'Closure', 'A': 6, 'B': 0, 'UpvalueCount': 1},
            {'OpName': 'Move', 'A': 0, 'B': 5}, {'OpName': 'Close', 'A': 4},
            {'OpName': 'TForLoop', 'A': 1, 'B': 0, 'C': 2, '_edited_tfor_truthy': True},
            {'OpName': 'Jmp', 'B': -5}, {'OpName': 'GetGlobal', 'A': 1, 'B': 2},
            {'OpName': 'LoadK', 'A': 2, 'B': 4}, {'OpName': 'LoadK', 'A': 3, 'B': 4},
            {'OpName': 'LoadK', 'A': 4, 'B': 4}, {'OpName': 'GetGlobal', 'A': 5, 'B': 3},
            {'OpName': 'Call', 'A': 5, 'B': 1, 'C': 0, '_edited_open_call': True},
            {'OpName': 'Call', 'A': 1, 'B': 0, 'C': 1, '_edited_b0': True},
            {'OpName': 'Return', 'A': 0, 'B': 1}],
            'Constants': ['ipairs', 'values', 'sink', 'producer', 9], 'Prototypes': [child]}
        self.assertIn('for k_4, v_5', decompilechunk(copy.deepcopy(chunk)))
        bad = copy.deepcopy(chunk)
        bad['Instructions'].insert(6, {'OpName': 'LoadBool', 'A': 7, 'B': 1, 'C': 1})
        bad['Instructions'][3]['B'] = 4
        bad['Instructions'][9]['B'] = -6
        with self.assertRaisesRegex(RuntimeError, 'unsafe open-result call'):
            decompilechunk(bad)

    def test_edited_open_results_require_a_safe_immediate_consumer(self):
        def producer():
            return {'OpName': 'Call', 'A': 0, 'B': 1, 'C': 0, '_edited_open_call': True}
        def consumer():
            return {'OpName': 'Return', 'A': 0, 'B': 0, '_edited_b0_return': True}
        def build(instructions, protos=None):
            return {'Instructions': instructions, 'Constants': ['f', 1], 'Prototypes': protos or []}
        load = lambda: {'OpName': 'GetGlobal', 'A': 0, 'B': 0}
        self.assertEqual(decompilechunk(build([load(), producer(), consumer()])), 'return f()')
        cases = [
            [load(), producer(), {'OpName': 'LoadK', 'A': 5, 'B': 1}, consumer()],
            [{'OpName': 'Jmp', 'B': 2}, load(), producer(), consumer()],
            [load(), {'OpName': 'LoadBool', 'A': 5, 'B': 1, 'C': 1}, producer(), consumer()],
        ]
        for instructions in cases:
            with self.subTest(instructions=instructions), self.assertRaisesRegex(RuntimeError, 'unsafe open-result call'):
                decompilechunk(build(instructions))
        child = {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'Return', 'A': 0, 'B': 2}],
                 'Constants': [], 'Prototypes': []}
        captured = [{'OpName': 'Closure', 'A': 3, 'B': 0, 'UpvalueCount': 1},
                    {'OpName': 'Move', 'A': 0, 'B': 0}, load(), producer(), consumer()]
        with self.assertRaisesRegex(RuntimeError, 'unsafe open-result call'):
            decompilechunk(build(captured, [child]))
        with self.assertRaisesRegex(RuntimeError, 'unproven open-result consumer'):
            decompilechunk(build([load(), consumer()]))

    def test_strict_call_handler_checks_helper_operands_and_loops(self):
        sample = ('A=Inst[2]; Args={}; Edx=0; Lim=A+Inst[3]-1; '
                  'for I=A+1,Lim do Edx=Edx+1; Args[Edx]=Stack[I] end; '
                  'Results,Lim=Pack(Stack[A](Unpack(Args,1,Lim-A))); '
                  'Lim=Lim+A-1; Edx=0; for J=A,Lim do Edx=Edx+1; Stack[J]=Results[Edx] end; Top=Lim')
        def ast(text):
            return parser.loadast(text)['StatementList']
        known = frozenset({'Inst', 'Stack', 'Pack', 'Unpack', 'Top'})
        expected = ast(sample)
        self.assertTrue(flattener.strictloopmatch(ast(sample), expected, known))
        for altered in (sample.replace('Pack(', 'Other('), sample.replace('Stack[I]', 'Other[I]'),
                        sample.replace('Inst[3]-1', 'Inst[2]-1'),
                        sample.replace('for J=A,Lim', 'for J=A+1,Lim'),
                        sample.replace('Top=Lim', 'Top=A')):
            with self.subTest(altered=altered):
                self.assertFalse(flattener.strictloopmatch(ast(altered), expected, known))

    def test_relative_comparison_is_strict_and_preserves_negation(self):
        def ast(text):
            return parser.loadast(text)['StatementList']
        handler = ('if Stack[Inst[2]] >= Constants[Inst[5]] then '
                   'IP=IP+1 else IP=IP+Inst[3] end')
        with mock.patch.object(flattener, 'knowntokenset', frozenset({'Stack', 'Constants', 'Inst', 'IP'})):
            expected = ast(handler)
            self.assertTrue(flattener.strictloopmatch(ast(handler), expected))
            for altered in (handler.replace('>=', '<'),
                            handler.replace('Constants[', 'Stack['),
                            handler.replace('IP+Inst[3]', 'IP+Inst[2]'),
                            handler.replace('IP+1', 'IP+2')):
                self.assertFalse(flattener.strictloopmatch(ast(altered), expected))
        def chunk(sense, target=4, extra=None):
            instructions = [
                {'OpName': 'Lt', 'A': sense, 'B': 0, 'C': 1,
                 '_ib2_relative_branch': True, '_ib2_cmp': '>=', '_ib2_sense': 1,
                 '_ib2_target': target},
                {'OpName': 'Move', 'A': 0, 'B': 0},
                {'OpName': 'LoadK', 'A': 2, 'B': 0},
                {'OpName': 'Jmp', 'B': 1},
                {'OpName': 'LoadK', 'A': 2, 'B': 1},
                {'OpName': 'Return', 'A': 2, 'B': 2},
            ]
            if extra:
                instructions.extend(extra)
            return {'Instructions': instructions, 'Constants': [1, 2],
                    'Prototypes': [], 'Parameters': 2}
        self.assertIn('if not (p1 >= p2) then', decompilechunk(chunk(0)))
        self.assertIn('if p1 >= p2 then', decompilechunk(chunk(1)))
        with self.assertRaisesRegex(RuntimeError, 'invalid relative conditional'):
            decompilechunk(chunk(1, target=99))
        with self.assertRaisesRegex(RuntimeError, 'placeholder has another entry'):
            decompilechunk(chunk(1, extra=[{'OpName': 'Jmp', 'B': -6}]))

    def test_lexer_rejects_gaps_and_scans_large_strings(self):
        self.assertEqual(parser.tokenize('local x="a\\\\\\"b" --[=[ignore]=] return [==[x]==]')[-2],
                         ('STRING', 'x'))
        for invalid in ('local x=@', 'local x="unterminated', 'local x=[=[unterminated'):
            with self.subTest(invalid=invalid), self.assertRaises(RuntimeError):
                parser.tokenize(invalid)
        # A large escaped string previously exhausted the bot's 512 MiB regex
        # allocation limit. This synthetic test does not execute the source.
        text = 'return "' + ('\\\\123' * 400_000) + '"'
        ast = parser.loadast(text)
        self.assertEqual(len(ast['StatementList']), 1)
        prlimit = shutil.which('prlimit')
        if prlimit:
            code = ('import sys; sys.path.insert(0, sys.argv[1]); '
                    'from utils.asttools import loadast; loadast(sys.stdin.read())')
            proc = subprocess.run([prlimit, '--as=134217728', '--', sys.executable, '-B', '-c', code,
                                   str(ROOT / 'IronBrew2' / 'vendor' / 'axom')],
                                  input=text, capture_output=True, text=True, timeout=10)
            self.assertEqual(proc.returncode, 0, proc.stderr)

    def test_hoisted_capture_fixtures_produce_candidates(self):
        for name in CAPTURE_CASES:
            with self.subTest(name=name):
                proc = self.run_adapter(CAPTURE / (name + '.obfuscated.lua'))
                self.assertEqual(proc.returncode, 0, proc.stderr)
                self.assertTrue(proc.stdout)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_hoisted_capture_preserves_shared_cells(self):
        for name in CAPTURE_CASES:
            with self.subTest(name=name), tempfile.TemporaryDirectory() as tmp:
                vm = CAPTURE / (name + '.obfuscated.lua')
                proc = self.run_adapter(vm)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                candidate = Path(tmp) / 'out.lua'
                candidate.write_bytes(proc.stdout)
                runs = [subprocess.run([os.environ['LUA51'], str(f)], capture_output=True, timeout=10)
                        for f in (CAPTURE / (name + '.lua'), vm, candidate)]
                self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                expected = (runs[0].returncode, runs[0].stdout, runs[0].stderr)
                for run in runs[1:]:
                    self.assertEqual((run.returncode, run.stdout, run.stderr), expected)

    def test_capture_hoisting_rejects_close_and_implicit_writes(self):
        regs = {4}
        self.assertTrue(canhoistcaptured([{'OpName': 'Close', 'A': 5}], regs))
        self.assertFalse(canhoistcaptured([{'OpName': 'Close', 'A': 4}], regs))
        self.assertFalse(canhoistcaptured([{'OpName': 'Close', 'A': 0, '_skip': True}], regs))
        for ins in ({'OpName': 'ForPrep', 'A': 1}, {'OpName': 'ForLoop', 'A': 2},
                    {'OpName': 'TForLoop', 'A': 1, 'C': 2},
                    {'OpName': 'Call', 'A': 3, 'C': 0},
                    {'OpName': 'Call', 'A': 3, 'C': 3},
                    {'OpName': 'VarArg', 'A': 3, 'B': 0},
                    {'OpName': 'VarArg', 'A': 3, 'B': 3}):
            with self.subTest(ins=ins):
                self.assertFalse(canhoistcaptured([ins], regs))
        for ins in ({'OpName': 'ForPrep', 'A': 5}, {'OpName': 'TForLoop', 'A': 5, 'C': 2},
                    {'OpName': 'Call', 'A': 5, 'C': 0},
                    {'OpName': 'Call', 'A': 3, 'C': 2},
                    {'OpName': 'VarArg', 'A': 5, 'B': 0}):
            with self.subTest(ins=ins):
                self.assertTrue(canhoistcaptured([ins], regs))

    def test_identifier_key_with_trailing_newline_is_not_an_identifier(self):
        self.assertTrue(isvalidident('name'))
        self.assertFalse(isvalidident('name\n'))
        self.assertFalse(isvalidident('end'))
        chunk = {'Instructions': [{'OpName': 'GetTable', 'A': 1, 'B': 0, 'C': 256},
                                  {'OpName': 'Return', 'A': 1, 'B': 2}],
                 'Constants': ['name\n'], 'Parameters': 1, 'Prototypes': []}
        source = decompilechunk(chunk)
        self.assertIn('["name\\n"]', source)
        self.assertNotIn('.name', source)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_newline_key_lookup_preserves_byte(self):
        chunk = {'Instructions': [{'OpName': 'GetTable', 'A': 1, 'B': 0, 'C': 256},
                                  {'OpName': 'Return', 'A': 1, 'B': 2}],
                 'Constants': ['name\n'], 'Parameters': 1, 'Prototypes': []}
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            candidate, harness = tmp / 'candidate.lua', tmp / 'harness.lua'
            candidate.write_text('return function(p1)\n' + decompilechunk(chunk) + '\nend')
            harness.write_text("local f=assert(loadfile(arg[1]))(); "
                               "print(f({name=11,['name\\n']=22}))")
            run = subprocess.run([os.environ['LUA51'], str(harness), str(candidate)],
                                 capture_output=True, timeout=10)
            self.assertEqual(run.returncode, 0, run.stderr)
            self.assertEqual(run.stdout, b'22\n')

    def _compound_prefix_chunk(self, operation):
        instructions = [{'OpName': 'LoadK', 'A': 1, 'B': 0},
                        {'OpName': 'Concat', 'A': 1, 'B': 0, 'C': 1}]
        if operation == 'method':
            instructions += [{'OpName': 'Self', 'A': 2, 'B': 1, 'C': 257},
                             {'OpName': 'Call', 'A': 2, 'B': 2, 'C': 2},
                             {'OpName': 'Return', 'A': 2, 'B': 2}]
        elif operation == 'index':
            instructions += [{'OpName': 'GetTable', 'A': 2, 'B': 1, 'C': 257},
                             {'OpName': 'Call', 'A': 2, 'B': 1, 'C': 2},
                             {'OpName': 'Return', 'A': 2, 'B': 2}]
        elif operation == 'call':
            instructions += [{'OpName': 'Call', 'A': 1, 'B': 1, 'C': 2},
                             {'OpName': 'Return', 'A': 1, 'B': 2}]
        elif operation == 'set':
            instructions += [{'OpName': 'SetTable', 'A': 1, 'B': 257, 'C': 258},
                             {'OpName': 'Return', 'A': 0, 'B': 2}]
        else:
            raise ValueError(operation)
        return {'Instructions': instructions, 'Constants': ['tag', 'm', 7],
                'Parameters': 1, 'Prototypes': []}

    def test_compound_receivers_and_callees_are_parenthesized(self):
        for operation in ('method', 'index', 'call', 'set'):
            with self.subTest(operation=operation):
                source = decompilechunk(self._compound_prefix_chunk(operation))
                self.assertIn('(p1 .. "tag")', source)
                if operation == 'set':
                    self.assertIn('do (p1 .. "tag").m = 7 end', source)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_compound_prefixes_match_trusted_metamethod_behavior(self):
        # Only synthetic code runs. Check single evaluation, receiver identity,
        # __index/__newindex and calls for a compound expression prefix.
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            harness = tmp / 'harness.lua'
            harness.write_text("local target; target=setmetatable({}, {"
                "__index=function(t,k) print('index',k); return function(self) "
                "print('called',self==target); return 17 end end, "
                "__newindex=function(t,k,v) print('newindex',k,v) end}); "
                "local p=setmetatable({}, {__concat=function(a,b) print('concat',b); "
                "if arg[2]=='call' then return function() print('called'); return 17 end end; "
                "return target end}); local r=assert(loadfile(arg[1]))()(p); "
                "print('result',r==p and 'parameter' or r)")
            bodies = {'method': 'return (p .. "tag"):m()',
                      'index': 'return (p .. "tag").m()',
                      'call': 'return (p .. "tag")()',
                      'set': '(p .. "tag").m = 7; return p'}
            for operation, body in bodies.items():
                with self.subTest(operation=operation):
                    candidate, reference = tmp / 'candidate.lua', tmp / 'reference.lua'
                    candidate.write_text('return function(p1)\n' +
                                         decompilechunk(self._compound_prefix_chunk(operation)) + '\nend')
                    reference.write_text('return function(p) ' + body + ' end')
                    runs = [subprocess.run([os.environ['LUA51'], str(harness), str(path), operation],
                                           capture_output=True, timeout=10)
                            for path in (reference, candidate)]
                    self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                    self.assertEqual((runs[1].returncode, runs[1].stdout, runs[1].stderr),
                                     (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def _escaping_numeric_loop_chunk(self, start, limit, step, overwrite):
        instructions = [
            {'OpName': 'LoadK', 'A': 3, 'B': 0},
            {'OpName': 'LoadK', 'A': 0, 'B': 1},
            {'OpName': 'LoadK', 'A': 1, 'B': 2},
            {'OpName': 'LoadK', 'A': 2, 'B': 3},
            {'OpName': 'ForPrep', 'A': 0, 'B': 1},
            ({'OpName': 'LoadK', 'A': 3, 'B': 4} if overwrite else
             {'OpName': 'Move', 'A': 4, 'B': 3}),
            {'OpName': 'ForLoop', 'A': 0, 'B': -2},
            {'OpName': 'Return', 'A': 3, 'B': 2},
        ]
        return {'Instructions': instructions, 'Constants': [91, start, limit, step, 77],
                'Prototypes': [], 'Top': True}

    def test_escaping_numeric_loop_uses_persistent_register(self):
        candidate = decompilechunk(self._escaping_numeric_loop_chunk(1, 3, 1, False))
        self.assertIn('local v3', candidate)
        self.assertIn('v3 = i_3', candidate)
        self.assertIn('return v3', candidate)

    def test_escaping_numeric_loop_refuses_unproven_hidden_controls(self):
        for body in ({'OpName': 'Move', 'A': 4, 'B': 0},
                     {'OpName': 'LoadK', 'A': 1, 'B': 4}):
            with self.subTest(body=body):
                chunk = self._escaping_numeric_loop_chunk(1, 3, 1, False)
                chunk['Instructions'][5] = body
                with self.assertRaisesRegex(RuntimeError, 'unsafe escaping numeric loop controls'):
                    decompilechunk(chunk)
        chunk = self._escaping_numeric_loop_chunk(1, 3, 1, False)
        chunk['Instructions'][-1] = {'OpName': 'Return', 'A': 0, 'B': 5}
        with self.assertRaisesRegex(RuntimeError, 'unsafe escaping numeric loop controls'):
            decompilechunk(chunk)
        chunk = self._escaping_numeric_loop_chunk(1, 3, 1, False)
        chunk['Instructions'][6]['B'] = -1
        with self.assertRaisesRegex(RuntimeError, 'unsafe escaping numeric loop controls'):
            decompilechunk(chunk)

    def test_escaping_loop_cannot_bypass_live_control_overwrite(self):
        chunk = self._escaping_numeric_loop_chunk(1, 3, 1, False)
        # The loop can jump over a control overwrite directly to a read.
        chunk['Instructions'][5] = {'OpName': 'Jmp', 'B': 2}
        chunk['Instructions'].insert(7, {'OpName': 'LoadK', 'A': 0, 'B': 4})
        chunk['Instructions'][-1] = {'OpName': 'Return', 'A': 0, 'B': 5}
        with self.assertRaisesRegex(RuntimeError, 'unsafe escaping numeric loop controls'):
            decompilechunk(chunk)

    def _escaping_loop_with_fixed_control_overwrite(self, start, limit):
        chunk = self._escaping_numeric_loop_chunk(start, limit, 1, False)
        chunk['Constants'].append('f')
        chunk['Instructions'][-1:] = [
            {'OpName': 'GetGlobal', 'A': 0, 'B': 5},
            {'OpName': 'Call', 'A': 0, 'B': 1, 'C': 4},
            {'OpName': 'Return', 'A': 0, 'B': 5},
        ]
        return chunk

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_fixed_results_overwrite_old_loop_controls(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            harness = tmp / 'harness.lua'
            harness.write_text("f=function() return 22,nil,44 end; "
                               "local function p(...) print(select('#',...), ...) end; "
                               "p(assert(loadfile(arg[1]))())")
            for start, limit, expected in ((1, 3, b'4\t22\tnil\t44\t3\n'),
                                           (4, 1, b'4\t22\tnil\t44\t91\n')):
                with self.subTest(start=start, limit=limit):
                    candidate = tmp / 'candidate.lua'
                    candidate.write_text(decompilechunk(
                        self._escaping_loop_with_fixed_control_overwrite(start, limit)))
                    run = subprocess.run([os.environ['LUA51'], str(harness), str(candidate)],
                                         capture_output=True, timeout=10)
                    self.assertEqual(run.returncode, 0, run.stderr)
                    self.assertEqual(run.stdout, expected)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_escaping_loop_open_result_call_keeps_iteration_order(self):
        # The open producer and immediate consumer both use slots above the
        # loop controls. Check repeated calls, nil arity and the zero-trip path.
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            harness = tmp / 'harness.lua'
            harness.write_text("f=function() print('f'); return nil,'z',3 end; "
                               "g=function(...) print('g',select('#',...),...) end; "
                               "print('done',assert(loadfile(arg[1]))())")
            for start, limit in ((1, 3), (4, 1)):
                with self.subTest(start=start, limit=limit):
                    chunk = {'Instructions': [
                        {'OpName': 'LoadK', 'A': 3, 'B': 0},
                        {'OpName': 'LoadK', 'A': 0, 'B': 1},
                        {'OpName': 'LoadK', 'A': 1, 'B': 2},
                        {'OpName': 'LoadK', 'A': 2, 'B': 3},
                        {'OpName': 'ForPrep', 'A': 0, 'B': 4},
                        {'OpName': 'GetGlobal', 'A': 4, 'B': 4},
                        {'OpName': 'GetGlobal', 'A': 5, 'B': 5},
                        {'OpName': 'Call', 'A': 5, 'B': 1, 'C': 0,
                         '_edited_open_call': True},
                        {'OpName': 'Call', 'A': 4, 'B': 0, 'C': 1,
                         '_edited_b0': True},
                        {'OpName': 'ForLoop', 'A': 0, 'B': -5},
                        {'OpName': 'Return', 'A': 3, 'B': 2}],
                        'Constants': [91, start, limit, 1, 'g', 'f'], 'Prototypes': []}
                    candidate, reference = tmp / 'candidate.lua', tmp / 'reference.lua'
                    candidate.write_text(decompilechunk(chunk))
                    reference.write_text('local visible=91; for i=' + str(start) + ',' +
                                         str(limit) + ' do visible=i; g(f()) end; return visible')
                    runs = [subprocess.run([os.environ['LUA51'], str(harness), str(path)],
                                           capture_output=True, timeout=10)
                            for path in (reference, candidate)]
                    self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                    self.assertEqual((runs[1].returncode, runs[1].stdout, runs[1].stderr),
                                     (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def _escaping_loop_with_open_return(self, start, limit, call_reg=4):
        # Slots 0..2 are loop controls, slot 3 is the visible counter.
        return {'Instructions': [
                    {'OpName': 'LoadK', 'A': 3, 'B': 0},
                    {'OpName': 'LoadK', 'A': 0, 'B': 1},
                    {'OpName': 'LoadK', 'A': 1, 'B': 2},
                    {'OpName': 'LoadK', 'A': 2, 'B': 3},
                    {'OpName': 'ForPrep', 'A': 0, 'B': 3},
                    {'OpName': 'GetGlobal', 'A': call_reg, 'B': 4},
                    {'OpName': 'Call', 'A': call_reg, 'B': 1, 'C': 0,
                     '_edited_open_call': True},
                    {'OpName': 'Return', 'A': call_reg, 'B': 0,
                     '_edited_b0_return': True},
                    {'OpName': 'ForLoop', 'A': 0, 'B': -4},
                    {'OpName': 'Return', 'A': 3, 'B': 2}],
                'Constants': [91, start, limit, 1, 'f'], 'Prototypes': []}

    def test_escaping_loop_open_result_must_not_touch_controls(self):
        source = decompilechunk(self._escaping_loop_with_open_return(1, 3))
        self.assertIn('v3 = i_3', source)
        self.assertIn('return f()', source)
        with self.assertRaisesRegex(RuntimeError, 'unsafe escaping numeric loop controls'):
            decompilechunk(self._escaping_loop_with_open_return(1, 3, call_reg=2))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_escaping_loop_open_result_preserves_nil_arity(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            harness = tmp / 'harness.lua'
            harness.write_text("f=function() return 'first',nil,'third' end; "
                               "local function p(...) print(select('#',...), ...) end; "
                               "p(assert(loadfile(arg[1]))())")
            for start, limit, expected in ((1, 3, b'3\tfirst\tnil\tthird\n'),
                                           (4, 1, b'1\t91\n')):
                with self.subTest(start=start, limit=limit):
                    candidate = tmp / 'candidate.lua'
                    candidate.write_text(decompilechunk(self._escaping_loop_with_open_return(start, limit)))
                    run = subprocess.run([os.environ['LUA51'], str(harness), str(candidate)],
                                         capture_output=True, timeout=10)
                    self.assertEqual(run.returncode, 0, run.stderr)
                    self.assertEqual(run.stdout, expected)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_escaping_numeric_loop_matches_trusted_lua_bytecode(self):
        # Construct Lua 5.1 bytecode directly from reviewed synthetic opcodes;
        # no uploaded or public sample is executed. The initial value tests the
        # zero-iteration path and an explicit body write tests per-iteration
        # refresh of the visible VM register. Use the interpreter's own header.
        lua = os.environ['LUA51']
        header = subprocess.check_output([lua, '-e',
            'io.write(string.dump(function() end):sub(1,12))'], timeout=10)
        self.assertEqual(header[:6], b'\x1bLua\x51\x00')
        self.assertEqual(header[7], 4)   # int
        self.assertEqual(header[9:12], b'\x04\x08\x00')  # instruction, double, non-integral
        self.assertIn(header[8], (4, 8))
        endian = '<' if header[6] == 1 else '>'
        u32 = lambda n: struct.pack(endian + 'I', n)
        size = lambda n: struct.pack(endian + ('I' if header[8] == 4 else 'Q'), n)
        def bytecode(chunk):
            insts = chunk['Instructions']
            result = header + size(0) + u32(0) + u32(0) + bytes([0, 0, 2, 10]) + u32(len(insts))
            for ins in insts:
                op = ins['OpName']
                a, b, c = ins.get('A', 0), ins.get('B', 0), ins.get('C', 0)
                word = instructionset.index(op) | (a << 6)
                if op in ('ForPrep', 'ForLoop'):
                    word |= (b + 131071) << 14
                elif op == 'LoadK':
                    word |= b << 14
                else:
                    word |= (b << 23) | (c << 14)
                result += u32(word)
            result += u32(len(chunk['Constants']))
            for number in chunk['Constants']:
                result += b'\x03' + struct.pack(endian + 'd', number)
            return result + u32(0) + u32(0) + u32(0) + u32(0)
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            harness = tmp / 'harness.lua'
            harness.write_text('print(assert(loadfile(arg[1]))())')
            for start, limit, step in ((1, 3, 1), (4, 1, 1), (4, 1, -1), (1, 4, -1)):
                for overwrite in (False, True):
                    with self.subTest(start=start, limit=limit, step=step, overwrite=overwrite):
                        chunk = self._escaping_numeric_loop_chunk(start, limit, step, overwrite)
                        vm, candidate = tmp / 'vm.luac', tmp / 'candidate.lua'
                        vm.write_bytes(bytecode(chunk))
                        candidate.write_text(decompilechunk(chunk))
                        runs = [subprocess.run([lua, str(harness), str(path)], capture_output=True, timeout=10)
                                for path in (vm, candidate)]
                        self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                        self.assertEqual((runs[1].returncode, runs[1].stdout, runs[1].stderr),
                                         (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def _branch_captured_fixed_results_chunk(self, is_vararg, condition):
        child = {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'Return', 'A': 0, 'B': 2}],
                 'Constants': [], 'Prototypes': []}
        middle = ([{'OpName': 'VarArg', 'A': 3, 'B': 3}] if is_vararg else
                  [{'OpName': 'GetGlobal', 'A': 3, 'B': 1},
                   {'OpName': 'Call', 'A': 3, 'B': 1, 'C': 3}])
        return {'Instructions': [
                    {'OpName': 'LoadK', 'A': 4, 'B': 0},
                    {'OpName': 'Closure', 'A': 0, 'B': 0, 'UpvalueCount': 1},
                    {'OpName': 'Move', 'A': 0, 'B': 4},
                    {'OpName': 'SetGlobal', 'A': 0, 'B': 2},
                    {'OpName': 'LoadBool', 'A': 1, 'B': int(condition), 'C': 0},
                    {'OpName': 'Test', 'A': 1, 'C': 0},
                    {'OpName': 'Jmp', 'B': len(middle)}, *middle,
                    {'OpName': 'Move', 'A': 5, 'B': 4},
                    {'OpName': 'Return', 'A': 0, 'B': 2}],
                'Constants': [42, 'foo', 'saved'], 'Prototypes': [child],
                'VarArg': is_vararg}

    def test_fixed_results_in_branch_reuse_hoisted_capture(self):
        for is_vararg in (False, True):
            with self.subTest(is_vararg=is_vararg):
                source = decompilechunk(self._branch_captured_fixed_results_chunk(is_vararg, True))
                self.assertIn('local v4\n', source)
                self.assertIn('local v3\n    v3, v4 = ' + ('...' if is_vararg else 'foo()'), source)
                self.assertNotIn('local v3, v4', source)

    def _precapture_open_results_chunk(self, condition):
        chunk = self._branch_captured_fixed_results_chunk(True, condition)
        chunk['Constants'].extend(['sink', 'producer'])
        chunk['Instructions'][:0] = [
            {'OpName': 'GetGlobal', 'A': 2, 'B': 3},
            {'OpName': 'GetGlobal', 'A': 3, 'B': 4},
            {'OpName': 'Call', 'A': 3, 'B': 1, 'C': 0},
            {'OpName': 'Call', 'A': 2, 'B': 0, 'C': 1}]
        return chunk

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_precapture_open_results_overwritten_before_capture(self):
        # Reference uses the VM's separate slot table, not native stack slots.
        # The producer has side effects and nil-bearing variable-length results.
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            harness = tmp / 'harness.lua'
            harness.write_text("producer=function() print('producer'); "
                "if arg[3]=='zero' then return elseif arg[3]=='one' then return 7 end; return 7,nil,9 end; "
                "sink=function(...) print('sink',select('#',...),...) end; "
                "local v; if arg[2]=='number' then v=22 end; "
                "local f=assert(loadfile(arg[1]))(11,v); print('captured',f(),saved())")
            for condition in (False, True):
                for result in ('nil', 'number'):
                    for count in ('zero', 'one', 'three'):
                        with self.subTest(condition=condition, result=result, count=count):
                            candidate, reference = tmp / 'candidate.lua', tmp / 'reference.lua'
                            candidate.write_text(decompilechunk(self._precapture_open_results_chunk(condition)))
                            reference.write_text("local stk={}; stk[2]=sink; "
                                "local function pack(...) return {n=select('#',...),...} end; "
                                "local out=pack(producer()); for i=1,out.n do stk[2+i]=out[i] end; "
                                "stk[2](unpack(stk,3,2+out.n)); stk[4]=42; "
                                "local f=function() return stk[4] end; saved=f; "
                                "if " + str(condition).lower() + " then local a,b=...; stk[3],stk[4]=a,b end; "
                                "local observed=stk[4]; return f")
                            runs = [subprocess.run([os.environ['LUA51'], str(harness), str(path), result, count],
                                                   capture_output=True, timeout=10)
                                    for path in (reference, candidate)]
                            self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                            self.assertEqual((runs[1].returncode, runs[1].stdout, runs[1].stderr),
                                             (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_precapture_open_call_single_result_consumer_matches_vm(self):
        # Original OpCallB0C2 stores exactly one result at the consumer base;
        # it does not replace the producer's later slots before capture.
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            harness = tmp / 'harness.lua'
            harness.write_text("producer=function() print('producer'); "
                "if arg[2]=='zero' then return elseif arg[2]=='one' then return 7 end; return 7,nil,9 end; "
                "sink=function(...) print('sink',select('#',...),...); return select('#',...) end; "
                "local f=assert(loadfile(arg[1]))(11,22); print('result',sink_result,f(),saved())")
            for condition in (False, True):
                for count in ('zero', 'one', 'three'):
                    with self.subTest(condition=condition, count=count):
                        chunk = self._precapture_open_results_chunk(condition)
                        chunk['Instructions'][3]['C'] = 2
                        chunk['Constants'].append('sink_result')
                        chunk['Instructions'].insert(4, {'OpName': 'SetGlobal', 'A': 2, 'B': 5})
                        candidate, reference = tmp / 'candidate.lua', tmp / 'reference.lua'
                        candidate.write_text(decompilechunk(chunk))
                        reference.write_text("local stk={[2]=sink}; "
                            "local function pack(...) return {n=select('#',...),...} end; "
                            "local out=pack(producer()); for i=1,out.n do stk[2+i]=out[i] end; "
                            "stk[2]=stk[2](unpack(stk,3,2+out.n)); sink_result=stk[2]; stk[4]=42; "
                            "local f=function() return stk[4] end; saved=f; "
                            "if " + str(condition).lower() + " then local a,b=...; stk[3],stk[4]=a,b end; "
                            "local observed=stk[4]; return f")
                        runs = [subprocess.run([os.environ['LUA51'], str(harness), str(path), count],
                                               capture_output=True, timeout=10)
                                for path in (reference, candidate)]
                        self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                        self.assertEqual((runs[1].returncode, runs[1].stdout, runs[1].stderr),
                                         (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def _precapture_open_with_disjoint_loop_chunk(self, condition, count, consumer_results):
        chunk = self._precapture_open_results_chunk(condition)
        chunk['Instructions'][3]['C'] = consumer_results
        chunk['Constants'].extend([1, count, 'step'])
        chunk['Instructions'][-1:-1] = [
            {'OpName': 'LoadK', 'A': 8, 'B': 5},
            {'OpName': 'LoadK', 'A': 9, 'B': 6},
            {'OpName': 'LoadK', 'A': 10, 'B': 5},
            {'OpName': 'ForPrep', 'A': 8, 'B': 3},
            {'OpName': 'GetGlobal', 'A': 12, 'B': 7},
            {'OpName': 'Move', 'A': 13, 'B': 11},
            {'OpName': 'Call', 'A': 12, 'B': 2, 'C': 1},
            {'OpName': 'ForLoop', 'A': 8, 'B': -4}]
        return chunk

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_legacy_precapture_open_results_with_disjoint_later_loop(self):
        # The reference models IB2's separate Stk table and open result count.
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            harness = tmp / 'harness.lua'
            harness.write_text("producer=function() print('producer'); "
                "if arg[2]=='zero' then return elseif arg[2]=='one' then return 7 end; return 7,nil,9 end; "
                "sink=function(...) print('sink',select('#',...),...); return select('#',...) end; "
                "step=function(i) print('step',i) end; "
                "local f=assert(loadfile(arg[1]))(11,22); print('captured',f(),saved())")
            for condition in (False, True):
                for count in (0, 1, 3):
                    for results in (1, 2):
                        chunk = self._precapture_open_with_disjoint_loop_chunk(condition, count, results)
                        candidate, reference = tmp / 'candidate.lua', tmp / 'reference.lua'
                        candidate.write_text(decompilechunk(chunk))
                        reference.write_text("local stk={[2]=sink}; "
                            "local function pack(...) return {n=select('#',...),...} end; "
                            "local out=pack(producer()); for i=1,out.n do stk[2+i]=out[i] end; "
                            "local result=stk[2](unpack(stk,3,2+out.n)); "
                            + ("stk[2]=result; " if results == 2 else "") +
                            "stk[4]=42; local f=function() return stk[4] end; saved=f; "
                            "if " + str(condition).lower() + " then local a,b=...; stk[3],stk[4]=a,b end; "
                            "local observed=stk[4]; for i=1," + str(count) + " do step(i) end; return f")
                        for mode in ('zero', 'one', 'three'):
                            with self.subTest(condition=condition, count=count, results=results, mode=mode):
                                runs = [subprocess.run([os.environ['LUA51'], str(harness), str(path), mode],
                                                       capture_output=True, timeout=10)
                                        for path in (reference, candidate)]
                                self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                                self.assertEqual((runs[1].returncode, runs[1].stdout, runs[1].stderr),
                                                 (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def test_legacy_precapture_rejects_backedge_to_producer_or_consumer(self):
        for target in (2, 3):
            chunk = self._precapture_open_with_disjoint_loop_chunk(True, 3, 1)
            instructions = chunk['Instructions']
            backedge = next(i for i, ins in enumerate(instructions) if ins['OpName'] == 'ForLoop')
            instructions[backedge]['B'] = target - backedge - 1
            with self.subTest(target=target), self.assertRaises(RuntimeError):
                decompilechunk(chunk)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_edited_precapture_open_results_match_source_and_vm(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'edited_precapture'
        for name in ('single', 'zero', 'nil'):
            for index in range(4):
                with self.subTest(name=name, index=index), tempfile.TemporaryDirectory() as tmp:
                    vm = fixtures / f'{name}-{index}.obfuscated.lua'
                    proc = self.run_adapter(vm)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = Path(tmp) / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    # A generated register name in the environment must not
                    # substitute for an uninitialized (nil) VM slot.
                    runner = Path(tmp) / 'runner.lua'
                    runner.write_text('v0="sentinel"; dofile(arg[1])')
                    runs = [subprocess.run([os.environ['LUA51'], str(runner), str(p)],
                                           capture_output=True, timeout=10)
                            for p in (fixtures / f'{name}.lua', vm, candidate)]
                    self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                    for run in runs[1:]:
                        self.assertEqual((run.returncode, run.stdout, run.stderr),
                                         (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def test_edited_precapture_open_call_rejects_unproven_flow(self):
        import copy
        child = {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'Return', 'A': 0, 'B': 2}],
                 'Constants': [], 'Prototypes': []}
        chunk = {'Instructions': [
            {'OpName': 'GetGlobal', 'A': 1, 'B': 0},
            {'OpName': 'GetGlobal', 'A': 2, 'B': 1},
            {'OpName': 'Call', 'A': 2, 'B': 1, 'C': 0, '_edited_open_call': True},
            {'OpName': 'Call', 'A': 1, 'B': 0, 'C': 2, '_edited_b0': True},
            {'OpName': 'LoadK', 'A': 2, 'B': 2},
            {'OpName': 'Closure', 'A': 3, 'B': 0, 'UpvalueCount': 1},
            {'OpName': 'Move', 'A': 0, 'B': 2},
            {'OpName': 'Return', 'A': 3, 'B': 2}],
            'Constants': ['sink', 'producer', 42], 'Prototypes': [child]}
        self.assertIn('v2 = 42', decompilechunk(copy.deepcopy(chunk)))
        variants = []
        other = copy.deepcopy(chunk); other['Instructions'][4]['A'] = 4; variants.append(other)
        other = copy.deepcopy(chunk); other['Instructions'][3]['C'] = 1; variants.append(other)
        other = copy.deepcopy(chunk); other['Instructions'].append({'OpName': 'Jmp', 'B': -9}); variants.append(other)
        # A later backedge must not revisit the producer, overwrite, or capture:
        # previous iteration closures could still refer to the same VM cell.
        for target in (2, 4, 5):
            other = copy.deepcopy(chunk)
            other['Instructions'].append({'OpName': 'Jmp', 'B': target - 9})
            variants.append(other)
        other = copy.deepcopy(chunk); other['Instructions'].insert(0, {'OpName': 'Jmp', 'B': 5}); variants.append(other)
        for other in variants:
            with self.subTest(other=other), self.assertRaisesRegex(RuntimeError, 'unsafe open-result call'):
                decompilechunk(other)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_edited_open_results_before_disjoint_later_loop_match_source_and_vm(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'open_before_later_loop'
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            runner = tmp / 'runner.lua'
            runner.write_text('mode=arg[2]; count=tonumber(arg[3]); dofile(arg[1])')
            for generator in ('legacy', 'edited'):
                for index in range(4):
                    vm = fixtures / f'{generator}-{index}.lua'
                    proc = self.run_adapter(vm)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = tmp / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    for mode in ('zero', 'one', 'three'):
                        for count in ('0', '1', '3'):
                            with self.subTest(generator=generator, index=index, mode=mode, count=count):
                                runs = [subprocess.run([os.environ['LUA51'], str(runner), str(p), mode, count],
                                                       capture_output=True, timeout=10)
                                        for p in (fixtures / 'shared.lua', vm, candidate)]
                                self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                                for run in runs[1:]:
                                    self.assertEqual((run.returncode, run.stdout, run.stderr),
                                                     (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_conditional_break_after_table_write_and_unsafe_builder(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'open_before_later_loop'
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            runner = tmp / 'runner.lua'
            runner.write_text('count=tonumber(arg[2]); dofile(arg[1])')
            for generator in ('legacy', 'edited'):
                builder = self.run_adapter(fixtures / f'builder-{generator}.lua')
                self.assertNotEqual(builder.returncode, 0)
                self.assertIn(b'conditional branch escapes reconstructed scope', builder.stderr)
                for index in range(2):
                    vm = fixtures / f'break-{generator}-{index}.lua'
                    proc = self.run_adapter(vm)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = tmp / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    for count in ('0', '1', '3'):
                        with self.subTest(generator=generator, index=index, count=count):
                            runs = [subprocess.run([os.environ['LUA51'], str(runner), str(p), count],
                                                   capture_output=True, timeout=10)
                                    for p in (fixtures / 'simple_break.lua', vm, candidate)]
                            self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                            for run in runs[1:]:
                                self.assertEqual((run.returncode, run.stdout, run.stderr),
                                                 (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_nested_conditional_break_with_shared_upvalue_is_rejected(self):
        # The previous reconstruction silently erased a conditional break and
        # disagreed with both source and VM. Preserve rejection until the join
        # and loop-exit semantics can be proven instead of truncating the arm.
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'open_before_later_loop'
        with tempfile.TemporaryDirectory() as tmp:
            runner = Path(tmp) / 'runner.lua'
            runner.write_text('mode=arg[2]; count=tonumber(arg[3]); dofile(arg[1])')
            for generator in ('legacy', 'edited'):
                for index in range(2):
                    vm = fixtures / f'nested-{generator}-{index}.lua'
                    proc = self.run_adapter(vm)
                    self.assertNotEqual(proc.returncode, 0)
                    self.assertIn(b'conditional branch escapes reconstructed scope', proc.stderr)
                    self.assertFalse(proc.stdout)
                    for mode in ('zero', 'one', 'three'):
                        for count in ('0', '1', '3'):
                            with self.subTest(generator=generator, index=index, mode=mode, count=count):
                                runs = [subprocess.run([os.environ['LUA51'], str(runner), str(p), mode, count],
                                                       capture_output=True, timeout=10)
                                        for p in (fixtures / 'shared_nested.lua', vm)]
                                self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                                self.assertEqual((runs[1].returncode, runs[1].stdout, runs[1].stderr),
                                                 (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_open_results_before_capture_after_loop_match_source_and_vm(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'open_after_loop'
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            runner = tmp / 'runner.lua'
            runner.write_text('mode=arg[2]; count=tonumber(arg[3]); dofile(arg[1])')
            for generator in ('legacy', 'edited'):
                for index in range(4):
                    vm = fixtures / f'shared-{generator}-{index}.obfuscated.lua'
                    proc = self.run_adapter(vm)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = tmp / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    for mode in ('zero', 'one', 'three'):
                        for count in ('0', '1', '3'):
                            with self.subTest(generator=generator, index=index, mode=mode, count=count):
                                runs = [subprocess.run([os.environ['LUA51'], str(runner), str(p), mode, count],
                                                       capture_output=True, timeout=10)
                                        for p in (fixtures / 'shared.lua', vm, candidate)]
                                self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                                for run in runs[1:]:
                                    self.assertEqual((run.returncode, run.stdout, run.stderr),
                                                     (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def test_open_results_after_loop_reject_control_reads_and_recapture(self):
        import copy
        child = {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'Return', 'A': 0, 'B': 2}],
                 'Constants': [], 'Prototypes': []}
        chunk = {'Instructions': [
            {'OpName': 'LoadK', 'A': 1, 'B': 0}, {'OpName': 'LoadK', 'A': 2, 'B': 1},
            {'OpName': 'LoadK', 'A': 3, 'B': 0}, {'OpName': 'ForPrep', 'A': 1, 'B': 3},
            {'OpName': 'GetGlobal', 'A': 5, 'B': 2}, {'OpName': 'Move', 'A': 6, 'B': 4},
            {'OpName': 'Call', 'A': 5, 'B': 2, 'C': 1}, {'OpName': 'ForLoop', 'A': 1, 'B': -4},
            {'OpName': 'Move', 'A': 8, 'B': 4}, {'OpName': 'GetGlobal', 'A': 1, 'B': 3},
            {'OpName': 'GetGlobal', 'A': 2, 'B': 4},
            {'OpName': 'Call', 'A': 2, 'B': 1, 'C': 0, '_edited_open_call': True},
            {'OpName': 'Call', 'A': 1, 'B': 0, 'C': 2, '_edited_b0': True},
            {'OpName': 'LoadK', 'A': 2, 'B': 5},
            {'OpName': 'Closure', 'A': 3, 'B': 0, 'UpvalueCount': 1},
            {'OpName': 'Move', 'A': 0, 'B': 2}, {'OpName': 'Test', 'A': 0, 'C': 0},
            {'OpName': 'Jmp', 'B': 1}, {'OpName': 'Add', 'A': 2, 'B': 2, 'C': 1},
            {'OpName': 'Return', 'A': 3, 'B': 2}],
            'Constants': [1, 2, 'print', 'sink', 'producer', 42],
            'Parameters': 1, 'Prototypes': [child]}
        self.assertIn('for i_4', decompilechunk(copy.deepcopy(chunk)))
        read = copy.deepcopy(chunk)
        read['Instructions'].insert(9, {'OpName': 'Move', 'A': 9, 'B': 3})
        with self.assertRaisesRegex(RuntimeError, 'unsafe escaping numeric loop controls'):
            decompilechunk(read)
        recapture = copy.deepcopy(chunk)
        recapture['Instructions'][13:13] = [
            {'OpName': 'Closure', 'A': 7, 'B': 0, 'UpvalueCount': 1},
            {'OpName': 'Move', 'A': 0, 'B': 2}]
        with self.assertRaisesRegex(RuntimeError, 'unsafe open-result call'):
            decompilechunk(recapture)
        entry = copy.deepcopy(chunk)
        entry['Instructions'].append({'OpName': 'Jmp', 'B': 12 - (len(entry['Instructions']) + 1)})
        with self.assertRaises(RuntimeError):
            decompilechunk(entry)

    def test_precapture_open_results_reject_unproven_flows(self):
        cases = []
        # Reading the slot after the open consumer but before the overwrite.
        chunk = self._precapture_open_results_chunk(True)
        chunk['Instructions'].insert(4, {'OpName': 'Move', 'A': 8, 'B': 4})
        cases.append(chunk)
        # A later backedge could revisit the producer after capture.
        chunk = self._precapture_open_results_chunk(True)
        chunk['Instructions'].append({'OpName': 'Jmp', 'B': -len(chunk['Instructions']) - 1})
        cases.append(chunk)
        # The consumer cannot have a separate entry edge.
        chunk = self._precapture_open_results_chunk(True)
        chunk['Instructions'].append({'OpName': 'Jmp', 'B': 3 - (len(chunk['Instructions']) + 1)})
        cases.append(chunk)
        # A skip instruction is also an incoming edge to the producer.
        chunk = self._precapture_open_results_chunk(True)
        chunk['Instructions'].insert(1, {'OpName': 'LoadBool', 'A': 8, 'B': 1, 'C': 1})
        cases.append(chunk)
        # Without the immediate consumer, the open results cannot be proven dead.
        chunk = self._precapture_open_results_chunk(True)
        chunk['Instructions'].insert(3, {'OpName': 'LoadK', 'A': 8, 'B': 0})
        cases.append(chunk)
        for chunk in cases:
            with self.subTest(chunk=chunk), self.assertRaisesRegex(RuntimeError, 'captured register crosses reconstructed branch scope'):
                decompilechunk(chunk)

    def test_unreachable_close_after_return_keeps_incoming_edge_guard(self):
        chunk = self._branch_captured_fixed_results_chunk(True, True)
        chunk['Instructions'].extend([{'OpName': 'Close', 'A': 4},
                                      {'OpName': 'LoadK', 'A': 4, 'B': 0},
                                      {'OpName': 'Return', 'A': 0, 'B': 2}])
        source = decompilechunk(chunk)
        self.assertIn('do return', source)
        chunk = self._branch_captured_fixed_results_chunk(True, True)
        closepc = len(chunk['Instructions'])
        chunk['Instructions'].extend([{'OpName': 'Close', 'A': 4},
                                      {'OpName': 'LoadK', 'A': 4, 'B': 0},
                                      {'OpName': 'Jmp', 'B': closepc - (closepc + 2 + 1)}])
        with self.assertRaisesRegex(RuntimeError, 'captured register crosses reconstructed branch scope'):
            decompilechunk(chunk)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_unreachable_close_after_return_preserves_captured_cell(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            harness = tmp / 'harness.lua'
            harness.write_text("local f=assert(loadfile(arg[1]))(11,22); print('cell',f(),saved())")
            for condition in (False, True):
                with self.subTest(condition=condition):
                    chunk = self._branch_captured_fixed_results_chunk(True, condition)
                    chunk['Instructions'].extend([{'OpName': 'Close', 'A': 4},
                                                  {'OpName': 'LoadK', 'A': 4, 'B': 0},
                                                  {'OpName': 'Return', 'A': 0, 'B': 2}])
                    candidate, reference = tmp / 'candidate.lua', tmp / 'reference.lua'
                    candidate.write_text(decompilechunk(chunk))
                    reference.write_text("local stk={[4]=42}; local f=function() return stk[4] end; saved=f; "
                        "if " + str(condition).lower() + " then local a,b=...; stk[3],stk[4]=a,b end; "
                        "local observed=stk[4]; return f")
                    runs = [subprocess.run([os.environ['LUA51'], str(harness), str(path)],
                                           capture_output=True, timeout=10) for path in (reference, candidate)]
                    self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                    self.assertEqual((runs[1].returncode, runs[1].stdout, runs[1].stderr),
                                     (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def _captured_close_after_loop_chunk(self, condition, limit=2):
        chunk = self._branch_captured_fixed_results_chunk(True, condition)
        chunk['Constants'].extend([1, limit])
        chunk['Instructions'][-1:] = [
            {'OpName': 'LoadK', 'A': 8, 'B': 3},
            {'OpName': 'LoadK', 'A': 9, 'B': 4},
            {'OpName': 'LoadK', 'A': 10, 'B': 3},
            {'OpName': 'ForPrep', 'A': 8, 'B': 1},
            {'OpName': 'Move', 'A': 12, 'B': 11},
            {'OpName': 'ForLoop', 'A': 8, 'B': -2},
            {'OpName': 'Close', 'A': 4},
            {'OpName': 'Jmp', 'B': 1},
            {'OpName': 'Return', 'A': 0, 'B': 1},
            {'OpName': 'Return', 'A': 0, 'B': 1}]
        return chunk

    def test_close_before_return_still_rejects_reuse_and_incoming_edges(self):
        chunk = self._captured_close_after_loop_chunk(True)
        closepc = next(i for i, ins in enumerate(chunk['Instructions']) if ins['OpName'] == 'Close')
        chunk['Instructions'][closepc + 1] = {'OpName': 'LoadK', 'A': 4, 'B': 0}
        with self.assertRaisesRegex(RuntimeError, 'captured register crosses reconstructed branch scope'):
            decompilechunk(chunk)
        chunk = self._captured_close_after_loop_chunk(True)
        closepc = next(i for i, ins in enumerate(chunk['Instructions']) if ins['OpName'] == 'Close')
        chunk['Instructions'].append({'OpName': 'Jmp', 'B': closepc + 1 - (len(chunk['Instructions']) + 1)})
        with self.assertRaisesRegex(RuntimeError, 'captured register crosses reconstructed branch scope'):
            decompilechunk(chunk)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_captured_close_before_return_after_loop_preserves_behavior(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            harness = tmp / 'harness.lua'
            harness.write_text("local value; if arg[2]=='number' then value=22 end; "
                               "local f=assert(loadfile(arg[1])); "
                               "print('arity',select('#',f(11,value))); print('cell',saved())")
            for condition in (False, True):
                for limit in (0, 2):
                    for result in ('nil', 'number'):
                        with self.subTest(condition=condition, limit=limit, result=result):
                            candidate, reference = tmp / 'candidate.lua', tmp / 'reference.lua'
                            candidate.write_text(decompilechunk(self._captured_close_after_loop_chunk(condition, limit)))
                            reference.write_text("local stk={[4]=42}; "
                                "saved=function() return stk[4] end; "
                                "if " + str(condition).lower() + " then local a,b=...; stk[3],stk[4]=a,b end; "
                                "local observed=stk[4]; for i=1," + str(limit) + " do local ignored=i end; return")
                            runs = [subprocess.run([os.environ['LUA51'], str(harness), str(path), result],
                                                   capture_output=True, timeout=10)
                                    for path in (reference, candidate)]
                            self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                            self.assertEqual((runs[1].returncode, runs[1].stdout, runs[1].stderr),
                                             (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def test_fixed_results_generic_for_remains_conservative(self):
        child = {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'Return', 'A': 0, 'B': 2}],
                 'Constants': [], 'Prototypes': []}
        chunk = {'Instructions': [
                    {'OpName': 'LoadK', 'A': 4, 'B': 0},
                    {'OpName': 'Closure', 'A': 0, 'B': 0, 'UpvalueCount': 1},
                    {'OpName': 'Move', 'A': 0, 'B': 4},
                    {'OpName': 'LoadBool', 'A': 1, 'B': 1, 'C': 0},
                    {'OpName': 'Test', 'A': 1, 'C': 0},
                    {'OpName': 'Jmp', 'B': 6},
                    {'OpName': 'GetGlobal', 'A': 3, 'B': 1},
                    {'OpName': 'Call', 'A': 3, 'B': 1, 'C': 4},
                    {'OpName': 'Jmp', 'B': 1},
                    {'OpName': 'Move', 'A': 6, 'B': 3},
                    {'OpName': 'TForLoop', 'A': 3, 'C': 1},
                    {'OpName': 'Jmp', 'B': -3},
                    {'OpName': 'Move', 'A': 5, 'B': 4},
                    {'OpName': 'Return', 'A': 0, 'B': 2}],
                 'Constants': [42, 'foo'], 'Prototypes': [child]}
        with self.assertRaisesRegex(RuntimeError, 'captured register crosses reconstructed branch scope'):
            decompilechunk(chunk)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_fixed_results_in_branch_preserve_hoisted_capture_behavior(self):
        # Only reviewed synthetic code runs: the closure observes the old cell
        # inside foo and the updated cell afterwards, including nil results.
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            harness = tmp / 'harness.lua'
            harness.write_text("local second; if arg[2] ~= 'nil' then second=22 end; "
                               "foo=function() print('inside',saved()); return 100,second end; "
                               "local f=assert(loadfile(arg[1]))(11,second); print('after',f())")
            for is_vararg in (False, True):
                for condition in (False, True):
                    for result in ('nil', 'number'):
                        with self.subTest(is_vararg=is_vararg, condition=condition, result=result):
                            candidate, reference = tmp / 'candidate.lua', tmp / 'reference.lua'
                            candidate.write_text(decompilechunk(
                                self._branch_captured_fixed_results_chunk(is_vararg, condition)))
                            rhs = '...' if is_vararg else 'stk[3]()'
                            setup = '' if is_vararg else 'stk[3]=foo; '
                            # The IB2 VM uses a separate Stk table, not native
                            # Lua call-stack slots. Write the fixed results only
                            # after the call has returned, as the handler does.
                            reference.write_text("local stk={[4]=42}; "
                                                 "local f=function() return stk[4] end; "
                                                 "saved=f; if " + str(condition).lower() +
                                                 " then " + setup + "local results={" + rhs +
                                                 "}; stk[3],stk[4]=results[1],results[2] end; "
                                                 "local observed=stk[4]; return f")
                            runs = [subprocess.run([os.environ['LUA51'], str(harness), str(path), result],
                                                   capture_output=True, timeout=10)
                                    for path in (reference, candidate)]
                            self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                            self.assertEqual((runs[1].returncode, runs[1].stdout, runs[1].stderr),
                                             (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def _captured_multi_result_chunk(self, is_vararg):
        proto = {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'Return', 'A': 0, 'B': 2}],
                 'Constants': [], 'Prototypes': []}
        instructions = [{'OpName': 'LoadK', 'A': 2, 'B': 0},
                        {'OpName': 'Closure', 'A': 0, 'B': 0, 'UpvalueCount': 1},
                        {'OpName': 'Move', 'A': 0, 'B': 2}]
        if is_vararg:
            instructions.append({'OpName': 'VarArg', 'A': 2, 'B': 3})
        else:
            instructions.extend([{'OpName': 'SetGlobal', 'A': 0, 'B': 2},
                                 {'OpName': 'GetGlobal', 'A': 2, 'B': 1},
                                 {'OpName': 'Call', 'A': 2, 'B': 1, 'C': 3}])
        instructions.append({'OpName': 'Return', 'A': 0, 'B': 2})
        return {'Instructions': instructions, 'Constants': [42, 'foo', 'saved'],
                'Prototypes': [proto], 'VarArg': is_vararg}

    def test_multi_result_assignment_does_not_shadow_captured_cell(self):
        call = decompilechunk(self._captured_multi_result_chunk(False))
        vararg = decompilechunk(self._captured_multi_result_chunk(True))
        self.assertIn('v2 = foo', call)  # Captured assignment cannot be inlined away.
        self.assertIn('local v3\nv2, v3 = v2()', call)
        self.assertNotIn('local v2, v3', call)
        self.assertIn('local v3\nv2, v3 = ...', vararg)
        self.assertNotIn('local v2, v3', vararg)

    def _mixed_multi_result_chunk(self):
        proto = {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'Return', 'A': 0, 'B': 2}],
                 'Constants': [], 'Prototypes': []}
        return {'Instructions': [
                    {'OpName': 'LoadK', 'A': 3, 'B': 0},
                    {'OpName': 'Closure', 'A': 0, 'B': 0, 'UpvalueCount': 1},
                    {'OpName': 'Move', 'A': 0, 'B': 3},
                    {'OpName': 'SetGlobal', 'A': 0, 'B': 2},
                    {'OpName': 'GetGlobal', 'A': 2, 'B': 1},
                    {'OpName': 'SetGlobal', 'A': 2, 'B': 3},
                    {'OpName': 'Call', 'A': 2, 'B': 2, 'C': 4},
                    {'OpName': 'Return', 'A': 0, 'B': 2}],
                'Constants': [42, 'foo', 'saved', 'callee'], 'Prototypes': [proto]}

    def test_multi_result_call_reuses_existing_callee_local(self):
        output = decompilechunk(self._mixed_multi_result_chunk())
        self.assertIn('local v4\nv2, v3, v4 = v2(v3)', output)
        self.assertNotIn('local v2, v3, v4', output)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_multi_result_captured_cell_observed_during_call(self):
        # Synthetic instruction-level regression: the call must update the
        # captured slot to foo before calling it, then to its first result.
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            for is_vararg in (False, True):
                candidate = tmp / ('vararg.lua' if is_vararg else 'call.lua')
                candidate.write_text(decompilechunk(self._captured_multi_result_chunk(is_vararg)))
                harness = tmp / 'harness.lua'
                if is_vararg:
                    harness.write_text('local f=assert(loadfile(arg[1]))(11,22); print(f())')
                    expected = b'11\n'
                else:
                    harness.write_text('foo=function() print(type(saved())); return 100,200 end; '
                                       'local f=assert(loadfile(arg[1]))(); print(f())')
                    expected = b'function\n100\n'
                run = subprocess.run([os.environ['LUA51'], str(harness), str(candidate)],
                                     capture_output=True, timeout=10)
                self.assertEqual(run.returncode, 0, run.stderr)
                self.assertEqual(run.stdout, expected)
            candidate = tmp / 'mixed.lua'
            candidate.write_text(decompilechunk(self._mixed_multi_result_chunk()))
            harness = tmp / 'harness.lua'
            harness.write_text('foo=function(x) print(x, saved()); return 100,200,300 end; '
                               'local f=assert(loadfile(arg[1]))(); print(f())')
            run = subprocess.run([os.environ['LUA51'], str(harness), str(candidate)],
                                 capture_output=True, timeout=10)
            self.assertEqual(run.returncode, 0, run.stderr)
            self.assertEqual(run.stdout, b'42\t42\n200\n')

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_straight_line_close_reuse_matches_vm_and_source(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'close_reuse_linear'
        cases = [('shared', generator, i) for generator in ('legacy', 'edited') for i in range(4)]
        cases += [('multiple', 'edited', i) for i in range(3)]
        for name, generator, index in cases:
            with self.subTest(name=name, generator=generator, index=index), tempfile.TemporaryDirectory() as tmp:
                vm = fixtures / f'{name}-{generator}-{index}.obfuscated.lua'
                proc = self.run_adapter(vm)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                candidate = Path(tmp) / 'candidate.lua'
                candidate.write_bytes(proc.stdout)
                runs = [subprocess.run([os.environ['LUA51'], str(p)], capture_output=True, timeout=10)
                        for p in (fixtures / f'{name}.lua', vm, candidate)]
                self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                for run in runs[1:]:
                    self.assertEqual((run.returncode, run.stdout, run.stderr),
                                     (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_branch_join_close_preserves_detached_shared_cells(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'branch_close'
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            runner = tmp / 'runner.lua'
            runner.write_text('flag=arg[2]=="true"; dofile(arg[1])')
            for generator in ('legacy', 'edited'):
                for index in range(4):
                    vm = fixtures / f'shared-{generator}-{index}.obfuscated.lua'
                    proc = self.run_adapter(vm)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = tmp / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    for flag in ('true', 'false'):
                        with self.subTest(generator=generator, index=index, flag=flag):
                            runs = [subprocess.run([os.environ['LUA51'], str(runner), str(path), flag],
                                                   capture_output=True, timeout=10)
                                    for path in (fixtures / 'shared.lua', vm, candidate)]
                            self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                            for run in runs[1:]:
                                self.assertEqual((run.returncode, run.stdout, run.stderr),
                                                 (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def test_straight_line_close_shadow_requires_safe_flow(self):
        import copy
        chunk = {'Instructions': [
            {'OpName': 'LoadK', 'A': 2, 'B': 0},
            {'OpName': 'Closure', 'A': 0, 'B': 0, 'UpvalueCount': 1},
            {'OpName': 'Move', 'A': 0, 'B': 2},
            {'OpName': 'Close', 'A': 2},
            {'OpName': 'LoadK', 'A': 2, 'B': 1},
            {'OpName': 'Return', 'A': 0, 'B': 2}],
            'Constants': [10, 20], 'Prototypes': [{
                'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                 {'OpName': 'Return', 'A': 0, 'B': 2}],
                'Constants': [], 'Prototypes': []}]}
        self.assertIn('local v2 = v2', decompilechunk(copy.deepcopy(chunk)))
        # An open result touching the closed slot or a skip that bypasses
        # CLOSE needs stack/control-flow tracking beyond the proof.
        other = copy.deepcopy(chunk)
        other['Instructions'].insert(4, {'OpName': 'Call', 'A': 1, 'B': 1, 'C': 0})
        with self.assertRaisesRegex(RuntimeError, 'cannot reconstruct captured-register close'):
            decompilechunk(other)
        other = copy.deepcopy(chunk)
        other['Instructions'][3:3] = [{'OpName': 'Test', 'A': 3, 'C': 0},
                                      {'OpName': 'Jmp', 'B': 1}]
        with self.assertRaises(RuntimeError):
            decompilechunk(other)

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

    def test_vm_stack_and_constant_tables_are_distinct(self):
        def ast(text):
            return parser.loadast(text)['StatementList']
        stack = 'Stack[Inst[2]]=Stack[Inst[3]]+Stack[Inst[5]]'
        constant = 'Stack[Inst[2]]=Stack[Inst[3]]+Constants[Inst[5]]'
        with mock.patch.object(flattener, 'knowntokenset', frozenset({'Stack', 'Constants', 'Inst'})):
            self.assertTrue(flattener.matchast(ast(stack), ast(stack), False))
            self.assertTrue(flattener.matchast(ast(constant), ast(constant), False))
            self.assertFalse(flattener.matchast(ast(constant), ast(stack), False))
            self.assertFalse(flattener.matchast(ast(stack), ast(constant), False))

    def test_strict_loop_match_checks_bindings_and_elseif_condition(self):
        loop = '''local A=Inst[2]; local Step=Stack[A+2]; local Index=Stack[A]+Step;
            Stack[A]=Index; if Step>0 then if Index<=Stack[A+1] then
            IP=IP+Inst[3]; Stack[A+3]=Index end
            elseif Index>=Stack[A+1] then IP=IP+Inst[3]; Stack[A+3]=Index end'''
        def ast(text):
            return parser.loadast(text)['StatementList']
        with mock.patch.object(flattener, 'knowntokenset', frozenset({'Stack', 'Inst', 'IP'})):
            expected = ast(loop)
            self.assertTrue(flattener.strictloopmatch(ast(loop), expected))
            self.assertFalse(flattener.strictloopmatch(ast(loop.replace('Index>=', 'Index<')), expected))
            self.assertFalse(flattener.strictloopmatch(ast(loop.replace('Stack[A]=Index', 'Stack[A]=Step')), expected))
            self.assertFalse(flattener.strictloopmatch(ast(loop.replace('Stack[A+3]=Index', 'Other[A+3]=Index')), expected))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_legacy_corpus_behavior_in_five_scenarios(self):
        lua = os.environ['LUA51']
        corpus = ROOT / 'IronBrew2' / 'tests' / 'corpus'
        harness = ROOT / 'IronBrew2' / 'tests' / 'loop_harness.lua'
        sources = sorted(corpus.glob('*.obfuscated.lua'))
        self.assertEqual(len(sources), 60)
        with tempfile.TemporaryDirectory() as tmp:
            for source in sources:
                ident = source.name[:2]
                with self.subTest(fixture=ident):
                    proc = self.run_adapter(source)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = Path(tmp) / (ident + '.lua')
                    candidate.write_bytes(proc.stdout)
                    for scenario in ('positive', 'break', 'break_later', 'negative', 'empty'):
                        def run(file):
                            return subprocess.run([lua, str(harness), str(file), scenario],
                                                  capture_output=True, timeout=5)
                        original = run(corpus / (ident + '.lua'))
                        vm = run(source)
                        result = run(candidate)
                        expected = (original.returncode, original.stdout, original.stderr)
                        self.assertEqual((vm.returncode, vm.stdout, vm.stderr), expected, scenario)
                        self.assertEqual((result.returncode, result.stdout, result.stderr), expected, scenario)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_legacy_loop_constants_match_known_vm_trace(self):
        source = ROOT / 'IronBrew2' / 'examples' / 'bot-test-new.obfuscated.lua'
        proc = self.run_adapter(source)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertIn(b'* 7', proc.stdout)
        self.assertIn(b'+ 3', proc.stdout)
        expected = (b'round\t1\t10\nround\t2\t17\nround\t3\t24\n'
                    b'round\t4\t31\nround\t5\t38\ntotal\t120\n')
        with tempfile.TemporaryDirectory() as tmp:
            candidate = Path(tmp) / 'out.lua'
            candidate.write_bytes(proc.stdout)
            for file in (source, candidate):
                run = subprocess.run([os.environ['LUA51'], str(file)], capture_output=True, timeout=10)
                self.assertEqual(run.returncode, 0, run.stderr)
                self.assertEqual(run.stdout, expected)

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
