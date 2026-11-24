"""Conservative capture dataflow: no untrusted program is executed here."""
import contextlib
import copy
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'IronBrew2' / 'vendor' / 'axom'))
from utils.capture_flow import analyze_register, upvalue_relations
from utils.capture_paths import analyze_capture_paths
from utils.codec import preprocesschunk
from utils import asttools
from modules.luaengine.transform import extractcontext, parsebytecode
from modules.luaengine.flatten import flatten


def child():
    return {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                             {'OpName': 'Return', 'A': 0, 'B': 2}],
            'Constants': [], 'Prototypes': []}


def prepared(instructions, prototypes=None):
    chunk = {'Instructions': copy.deepcopy(instructions), 'Constants': [],
             'Prototypes': copy.deepcopy(prototypes or [])}
    preprocesschunk(chunk)
    return chunk


def capture(reg=37):
    return [{'OpName': 'Closure', 'A': 1, 'B': 0, 'UpvalueCount': 1},
            {'OpName': 'Move', 'A': 0, 'B': reg}]


class CaptureFlowTests(unittest.TestCase):
    def test_correlated_cell_lifetime_and_definition_at_join(self):
        # One branch closes and overwrites; the other retains the first cell.
        # The old may-analysis merged these facts into a Cartesian ambiguity.
        for reg in (11, 37):
            code = [{'OpName': 'LoadK', 'A': reg, 'B': 0}] + capture(reg) + [
                    {'OpName': 'Test', 'A': 0, 'C': 0}, {'OpName': 'Jmp', 'B': 2},
                    {'OpName': 'Close', 'A': reg}, {'OpName': 'LoadK', 'A': reg, 'B': 1}] + capture(reg) + [
                    {'OpName': 'Return', 'A': 1, 'B': 2}]
            result = analyze_capture_paths(prepared(code, [child()]), reg)
            self.assertEqual(result['status'], 'complete')
            first, second = result['captures']
            self.assertEqual(first['binding_model'], 'register-reference')
            self.assertEqual(first['cell_already_open'], {'status': 'proven', 'value': False})
            self.assertEqual(second['cell_already_open']['status'], 'ambiguous')
            self.assertEqual(second['reaching_definition_site_at_entry']['status'], 'ambiguous')
            states = {(a['definition'], tuple(a['open_capture_sites']), a['last_close'])
                      for a in second['alternatives']}
            self.assertEqual(states, {(0, (1,), -1), (6, (), 5)})
            self.assertEqual(result['semantic_equivalence'], 'unverified')

    def test_shared_capture_writes_and_settop_are_preserved(self):
        settop = {'OpName': 'Move', 'CustomOp': 'settop', 'OrigA': 0, 'A': 0, 'B': 0, 'C': 0}
        code = [{'OpName': 'LoadK', 'A': 37, 'B': 0}] + capture() + [
                settop, {'OpName': 'LoadK', 'A': 37, 'B': 1}] + capture() + [
                {'OpName': 'Return', 'A': 1, 'B': 2}]
        result = analyze_capture_paths(prepared(code, [child()]), 37)
        self.assertEqual(result['status'], 'complete')
        second = result['captures'][1]
        self.assertEqual(second['cell_already_open'], {'status': 'proven', 'value': True})
        self.assertEqual(second['reaching_definition_site_at_entry'], {'status': 'proven', 'value': 4})
        self.assertEqual(second['write_since_prior_capture_when_open'], {'status': 'proven', 'value': True})
        self.assertEqual(second['alternatives'][0]['open_capture_sites'], [1])

    def test_closure_writing_its_own_captured_register_is_post_capture(self):
        code = [{'OpName': 'LoadK', 'A': 37, 'B': 0},
                {'OpName': 'Closure', 'A': 37, 'B': 0, 'UpvalueCount': 1},
                {'OpName': 'Move', 'A': 0, 'B': 37}] + capture() + [
                {'OpName': 'Return', 'A': 1, 'B': 2}]
        result = analyze_capture_paths(prepared(code, [child()]), 37)
        self.assertEqual(result['status'], 'complete')
        second = result['captures'][1]
        self.assertEqual(second['cell_already_open'], {'status': 'proven', 'value': True})
        self.assertEqual(second['write_since_prior_capture_when_open'], {'status': 'proven', 'value': True})

    def test_backedge_and_unknown_callback_remain_ambiguous(self):
        code = [{'OpName': 'LoadK', 'A': 37, 'B': 0},
                {'OpName': 'Test', 'A': 0, 'C': 0}, {'OpName': 'Jmp', 'B': 4}] + capture() + [
                {'OpName': 'Call', 'A': 2, 'B': 1, 'C': 1}, {'OpName': 'Jmp', 'B': -6},
                {'OpName': 'Return', 'A': 1, 'B': 2}]
        result = analyze_capture_paths(prepared(code, [child()]), 37)
        self.assertEqual(result['status'], 'complete')
        cap = result['captures'][0]
        self.assertEqual(cap['cell_already_open']['status'], 'ambiguous')
        self.assertTrue(any(x['backedge_since_capture'] for x in cap['alternatives']))
        self.assertTrue(any(x['write_since_first_capture'] for x in cap['alternatives']))
        self.assertTrue(any(not x['write_since_first_capture'] for x in cap['alternatives']))

    def test_path_analysis_fails_closed_on_unknowns_and_budgets(self):
        code = [{'OpName': 'Move', 'CustomOp': 'mystery'}] + capture() + [
                {'OpName': 'Return', 'A': 1, 'B': 2}]
        self.assertEqual(analyze_capture_paths(prepared(code, [child()]), 37)['status'], 'incomplete')
        code = [{'OpName': 'LoadK', 'A': 37, 'B': 0}] + capture() + [
                {'OpName': 'Return', 'A': 1, 'B': 2}]
        result = analyze_capture_paths(prepared(code, [child()]), 37, max_states=1)
        self.assertEqual(result['status'], 'incomplete')
        self.assertNotIn('captures', result)
        self.assertEqual(result['semantic_equivalence'], 'unverified')

    def test_generated_paths_track_shared_nested_upvalues_and_break(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'capture_paths'
        for generator in ('legacy', 'edited'):
            for index in range(2):
                with self.subTest(generator=generator, index=index):
                    vm = fixtures / f'{generator}-{index}.lua'
                    proc = subprocess.run([sys.executable, '-B', str(ROOT / 'IronBrew2' / 'capture_diagnostics.py'),
                                           str(vm), '--prototype', '0', '--register', '2',
                                           '--captures-only', '--path-sensitive'], capture_output=True, timeout=20)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    report = json.loads(proc.stdout)
                    paths = report['capture_paths']
                    self.assertEqual(paths['status'], 'complete')
                    self.assertEqual(len(paths['captures']), 3)
                    self.assertEqual(paths['captures'][0]['cell_already_open'], {'status': 'proven', 'value': False})
                    self.assertEqual(paths['captures'][1]['cell_already_open'], {'status': 'proven', 'value': True})
                    self.assertTrue(any(r.get('operation') == 'SetUpval' for r in report['upvalues']['relations']))
                    self.assertTrue(any(r.get('operation') == 'GetUpval' and len(r['path']) >= 3
                                        for r in report['upvalues']['relations']))
                    self.assertEqual(paths['semantic_equivalence'], 'unverified')

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_generated_paths_match_source_vm_and_candidate(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'capture_paths'
        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory)
            runner = directory / 'runner.lua'
            runner.write_text('count=tonumber(arg[2]); dofile(arg[1])')
            for generator in ('legacy', 'edited'):
                for index in range(2):
                    vm = fixtures / f'{generator}-{index}.lua'
                    proc = subprocess.run([sys.executable, '-B', str(ROOT / 'IronBrew2' / 'bot_adapter.py'), str(vm)],
                                          capture_output=True, timeout=20)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = directory / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    for count in ('0', '1', '3'):
                        with self.subTest(generator=generator, index=index, count=count):
                            runs = [subprocess.run([os.environ['LUA51'], str(runner), str(p), count],
                                                   capture_output=True, timeout=10)
                                    for p in (fixtures / 'shared.lua', vm, candidate)]
                            self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                            for run in runs[1:]:
                                self.assertEqual((run.returncode, run.stdout, run.stderr),
                                                 (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def test_folded_sequences_with_captures_remain_path_bounded(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'capture_folded'
        for generator in ('legacy', 'edited'):
            for index in range(2):
                with self.subTest(generator=generator, index=index):
                    vm = fixtures / f'{generator}-{index}.lua'
                    proc = subprocess.run([sys.executable, '-B', str(ROOT / 'IronBrew2' / 'capture_diagnostics.py'),
                                           str(vm), '--prototype', '0', '--register', '2',
                                           '--captures-only', '--path-sensitive'], capture_output=True, timeout=20)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    paths = json.loads(proc.stdout)['capture_paths']
                    self.assertEqual(paths['status'], 'complete')
                    self.assertEqual(len(paths['captures']), 3)
                    self.assertEqual(paths['captures'][0]['cell_already_open'], {'status': 'proven', 'value': False})
                    self.assertEqual(paths['semantic_equivalence'], 'unverified')

    def test_generated_folded_sequences_are_analyzed_as_original_instructions(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'capture_folded'
        for generator in ('legacy', 'edited'):
            for index in range(2):
                vm = fixtures / f'{generator}-{index}.lua'
                with self.subTest(generator=generator, index=index):
                    # Static decoding only; the generated VM is not run here.
                    with contextlib.redirect_stdout(io.StringIO()):
                        ast = asttools.refineast(asttools.loadast(vm.read_text()),
                                                 {'renamevariables': True, 'format': True})
                        asttools.resolvearithmetic(ast)
                        decoded = flatten(parsebytecode(extractcontext(ast['StatementList'], True), True))
                    root = decoded.get('Chunk', decoded)
                    raw, folded = copy.deepcopy(root['Prototypes'][0]), copy.deepcopy(root['Prototypes'][0])
                    original_constants = copy.deepcopy(raw['Constants'])
                    preprocesschunk(raw, fold_strings=False)
                    preprocesschunk(folded)
                    self.assertEqual(raw['Constants'], original_constants)
                    unmodeled = [i for i, ins in enumerate(raw['Instructions'])
                                 if folded['Instructions'][i].get('_skip') and not ins.get('_skip')]
                    self.assertGreater(len(unmodeled), 50)
                    self.assertTrue(any(raw['Instructions'][i].get('CustomOp') == 'settop' for i in unmodeled))
                    self.assertTrue(any(raw['Instructions'][i]['OpName'] == 'ForLoop' for i in unmodeled))
                    result = analyze_register(raw, 2, include_uses=False)
                    self.assertEqual(result['status'], 'complete-overapproximation', result)
                    self.assertEqual(len(result['captures']), 3)
                    self.assertFalse(result['uses_included'])
                    self.assertGreater(len(result['backedges']), 3)
                    relations = upvalue_relations(root['Prototypes'][0], 2,
                                                  lambda c: preprocesschunk(c, fold_strings=False))
                    self.assertEqual(relations['status'], 'syntactic-overapproximation')
                    self.assertTrue(any(x.get('operation') == 'SetUpval' for x in relations['relations']))
                    self.assertTrue(any(x.get('operation') == 'GetUpval' and len(x['path']) == 2
                                        for x in relations['relations']))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_generated_folded_capture_source_vm_and_candidate_traces(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'capture_folded'
        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory)
            runner = directory / 'runner.lua'
            runner.write_text('count=tonumber(arg[2]); dofile(arg[1])')
            for generator in ('legacy', 'edited'):
                for index in range(2):
                    vm = fixtures / f'{generator}-{index}.lua'
                    proc = subprocess.run([sys.executable, '-B', str(ROOT / 'IronBrew2' / 'bot_adapter.py'), str(vm)],
                                          capture_output=True, timeout=20)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = directory / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    for count in ('0', '1', '3'):
                        with self.subTest(generator=generator, index=index, count=count):
                            runs = [subprocess.run([os.environ['LUA51'], str(runner), str(p), count],
                                                   capture_output=True, timeout=10)
                                    for p in (fixtures / 'shared.lua', vm, candidate)]
                            self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                            for run in runs[1:]:
                                self.assertEqual((run.returncode, run.stdout, run.stderr),
                                                 (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def test_generated_register37_reports_shared_and_nested_captures(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'capture_flow'
        for generator in ('legacy', 'edited'):
            for index in range(2):
                vm = fixtures / f'{generator}-{index}.lua'
                with self.subTest(generator=generator, index=index):
                    proc = subprocess.run([sys.executable, '-B', str(ROOT / 'IronBrew2' / 'capture_diagnostics.py'),
                                           str(vm), '--prototype', '0', '--register', '37'],
                                          capture_output=True, timeout=20)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    report = json.loads(proc.stdout)
                    self.assertEqual(report['semantic_equivalence'], 'unverified')
                    self.assertEqual(report['flow']['status'], 'complete-overapproximation')
                    self.assertEqual(len(report['flow']['captures']), 3)
                    reaching = report['flow']['captures'][0]['reaching_definitions']
                    self.assertEqual(len(reaching), 2)
                    self.assertNotIn(-1, reaching)
                    self.assertTrue(report['flow']['backedges'])
                    relations = report['upvalues']['relations']
                    self.assertEqual(len([r for r in relations if not r['path'] and r.get('bound_upvalues')]), 3)
                    self.assertTrue(any(r.get('operation') == 'SetUpval' for r in relations))
                    self.assertTrue(any(r.get('operation') == 'GetUpval' and len(r['path']) == 2 for r in relations))

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted fixtures')
    def test_generated_register37_source_vm_and_candidate_traces(self):
        fixtures = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'capture_flow'
        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory)
            runner = directory / 'runner.lua'
            runner.write_text('count=tonumber(arg[2]); dofile(arg[1])')
            for generator in ('legacy', 'edited'):
                for index in range(2):
                    vm = fixtures / f'{generator}-{index}.lua'
                    proc = subprocess.run([sys.executable, '-B', str(ROOT / 'IronBrew2' / 'bot_adapter.py'), str(vm)],
                                          capture_output=True, timeout=20)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    candidate = directory / 'candidate.lua'
                    candidate.write_bytes(proc.stdout)
                    for count in ('0', '1', '3'):
                        with self.subTest(generator=generator, index=index, count=count):
                            runs = [subprocess.run([os.environ['LUA51'], str(runner), str(p), count],
                                                   capture_output=True, timeout=10)
                                    for p in (fixtures / 'register37.lua', vm, candidate)]
                            self.assertEqual(runs[0].returncode, 0, runs[0].stderr)
                            for run in runs[1:]:
                                self.assertEqual((run.returncode, run.stdout, run.stderr),
                                                 (runs[0].returncode, runs[0].stdout, runs[0].stderr))

    def test_branch_join_does_not_turn_textual_write_into_dominating_write(self):
        for reg in (37, 11):
            code = [{'OpName': 'Test', 'A': 0, 'C': 0}, {'OpName': 'Jmp', 'B': 1},
                    {'OpName': 'LoadK', 'A': reg, 'B': 0}] + capture(reg) + [
                    {'OpName': 'Return', 'A': 1, 'B': 2}]
            result = analyze_register(prepared(code, [child()]), reg)
            self.assertEqual(result['status'], 'complete-overapproximation')
            self.assertEqual(result['captures'][0]['reaching_definitions'], [-1, 2])
            self.assertFalse(result['captures'][0]['may_have_open_cell'])

    def test_write_on_both_branches_reaches_capture(self):
        code = [{'OpName': 'Test', 'A': 0, 'C': 0}, {'OpName': 'Jmp', 'B': 2},
                {'OpName': 'LoadK', 'A': 37, 'B': 0}, {'OpName': 'Jmp', 'B': 1},
                {'OpName': 'LoadK', 'A': 37, 'B': 1}] + capture() + [
                {'OpName': 'Return', 'A': 1, 'B': 2}]
        result = analyze_register(prepared(code, [child()]), 37)
        self.assertEqual(result['status'], 'complete-overapproximation')
        self.assertEqual(result['captures'][0]['reaching_definitions'], [2, 4])

    def test_backedge_reaches_capture_with_prior_iteration_write_and_open_cell(self):
        code = [{'OpName': 'LoadK', 'A': 37, 'B': 0},
                {'OpName': 'Test', 'A': 0, 'C': 0}, {'OpName': 'Jmp', 'B': 4}] + capture() + [
                {'OpName': 'LoadK', 'A': 37, 'B': 1}, {'OpName': 'Jmp', 'B': -6},
                {'OpName': 'Return', 'A': 1, 'B': 2}]
        result = analyze_register(prepared(code, [child()]), 37)
        self.assertEqual(result['status'], 'complete-overapproximation')
        self.assertEqual(result['captures'][0]['reaching_definitions'], [0, 5])
        self.assertTrue(result['captures'][0]['may_have_open_cell'])
        self.assertTrue(result['captures'][0]['may_have_no_open_cell'])
        self.assertIn((6, 1), result['backedges'])

    def test_close_stops_unknown_call_writing_the_current_cell(self):
        code = [{'OpName': 'LoadK', 'A': 37, 'B': 0}] + capture() + [
                {'OpName': 'Call', 'A': 2, 'B': 1, 'C': 1},
                {'OpName': 'Move', 'A': 3, 'B': 37},
                {'OpName': 'Close', 'A': 37},
                {'OpName': 'Call', 'A': 2, 'B': 1, 'C': 1},
                {'OpName': 'Move', 'A': 3, 'B': 37},
                {'OpName': 'Return', 'A': 3, 'B': 2}]
        result = analyze_register(prepared(code, [child()]), 37)
        uses = {item['pc']: item for item in result['uses']}
        self.assertEqual(uses[4]['reaching_definitions'], [0, 3])
        self.assertEqual(uses[7]['reaching_definitions'], [0, 3])
        self.assertTrue(uses[3]['may_read_through_closure'])
        self.assertFalse(uses[7]['may_have_open_cell'])

    def test_open_result_is_may_definition_and_conditional_write_is_not_kill(self):
        code = [{'OpName': 'LoadK', 'A': 37, 'B': 0},
                {'OpName': 'Call', 'A': 3, 'B': 2, 'C': 0},
                {'OpName': 'TestSet', 'A': 37, 'B': 0, 'C': 0},
                {'OpName': 'Move', 'A': 7, 'B': 37}] + capture() + [
                {'OpName': 'Return', 'A': 1, 'B': 2}]
        result = analyze_register(prepared(code, [child()]), 37)
        self.assertEqual(result['captures'][0]['reaching_definitions'], [0, 1, 2])

    def test_close_on_only_one_path_merges_open_and_closed_lifetimes(self):
        code = [{'OpName': 'LoadK', 'A': 37, 'B': 0}] + capture() + [
                {'OpName': 'Test', 'A': 0, 'C': 0}, {'OpName': 'Jmp', 'B': 1},
                {'OpName': 'Close', 'A': 37}, {'OpName': 'Call', 'A': 2, 'B': 1, 'C': 1},
                {'OpName': 'Move', 'A': 3, 'B': 37}, {'OpName': 'Return', 'A': 3, 'B': 2}]
        result = analyze_register(prepared(code, [child()]), 37)
        uses = {entry['pc']: entry for entry in result['uses']}
        self.assertTrue(uses[6]['may_have_open_cell'])
        self.assertTrue(uses[6]['may_have_no_open_cell'])
        self.assertEqual(uses[7]['reaching_definitions'], [0, 6])

    def test_metamethod_can_modify_a_shared_open_cell(self):
        code = [{'OpName': 'LoadK', 'A': 37, 'B': 0}] + capture() + [
                {'OpName': 'GetTable', 'A': 4, 'B': 5, 'C': 256},
                {'OpName': 'Move', 'A': 3, 'B': 37}, {'OpName': 'Return', 'A': 3, 'B': 2}]
        result = analyze_register(prepared(code, [child()]), 37)
        uses = {item['pc']: item for item in result['uses']}
        self.assertTrue(uses[3]['may_read_through_closure'])
        self.assertEqual(uses[4]['reaching_definitions'], [0, 3])

    def test_unreachable_capture_and_conditional_loop_exit(self):
        code = [{'OpName': 'Jmp', 'B': 2}] + capture() + [
                {'OpName': 'Test', 'A': 0, 'C': 0}, {'OpName': 'Jmp', 'B': 1},
                {'OpName': 'Jmp', 'B': -3}, {'OpName': 'Return', 'A': 0, 'B': 1}]
        result = analyze_register(prepared(code, [child()]), 37)
        self.assertEqual(result['status'], 'complete-overapproximation')
        self.assertEqual(result['captures'], [])
        self.assertIn((3, 3), result['backedges'])  # folded conditional backedge

    @unittest.skipUnless(os.environ.get('IB2_PUBLIC_08F8'), 'public sample not redistributed')
    def test_public_sample_analysis_is_bounded_and_never_executes_it(self):
        import hashlib
        source = Path(os.environ['IB2_PUBLIC_08F8'])
        self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(),
                         '08f8c04554780afc1f2d52358ce7781aa2cb96495fa25e97f6f76d779d663ef1')
        proc = subprocess.run([sys.executable, '-B', str(ROOT / 'IronBrew2' / 'capture_diagnostics.py'),
                               str(source), '--register', '37'], capture_output=True, timeout=20)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        report = json.loads(proc.stdout)
        self.assertEqual(report['flow']['status'], 'incomplete')
        self.assertEqual(report['flow']['reason'], 'report limit')
        self.assertEqual(report['upvalues']['status'], 'syntactic-overapproximation')
        self.assertEqual(report['semantic_equivalence'], 'unverified')
        proc = subprocess.run([sys.executable, '-B', str(ROOT / 'IronBrew2' / 'capture_diagnostics.py'),
                               str(source), '--register', '37', '--captures-only'], capture_output=True, timeout=20)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        report = json.loads(proc.stdout)
        self.assertEqual(report['flow']['status'], 'complete-overapproximation')
        self.assertFalse(report['flow']['uses_included'])
        captures = report['flow']['captures']
        self.assertEqual([entry['pc'] for entry in captures], [23825, 33327, 33945])
        self.assertEqual(captures[0]['reaching_definitions'], [5523])
        self.assertTrue(captures[1]['may_have_open_cell'])
        self.assertGreater(len(captures[2]['reaching_definitions']), 1000)
        self.assertEqual(report['semantic_equivalence'], 'unverified')
        proc = subprocess.run([sys.executable, '-B', str(ROOT / 'IronBrew2' / 'capture_diagnostics.py'),
                               str(source), '--register', '37', '--captures-only', '--path-sensitive'],
                              capture_output=True, timeout=20)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        paths = json.loads(proc.stdout)['capture_paths']
        self.assertEqual(paths['status'], 'incomplete')
        self.assertEqual(paths['reason'], 'path state limit')
        self.assertNotIn('captures', paths)
        self.assertEqual(paths['semantic_equivalence'], 'unverified')

    def test_nested_inherited_and_shared_upvalue_reads_and_writes(self):
        grandchild = {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                      {'OpName': 'SetUpval', 'A': 0, 'B': 0},
                                      {'OpName': 'Return', 'A': 0, 'B': 1}],
                      'Constants': [], 'Prototypes': []}
        inner = {'Instructions': [{'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'SetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'Closure', 'A': 1, 'B': 0, 'UpvalueCount': 1},
                                  {'OpName': 'GetUpval', 'A': 0, 'B': 0},
                                  {'OpName': 'Return', 'A': 1, 'B': 2}],
                 'Constants': [], 'Prototypes': [grandchild]}
        root = {'Instructions': capture() + capture() + [{'OpName': 'Return', 'A': 1, 'B': 2}],
                'Constants': [], 'Prototypes': [inner]}
        before = copy.deepcopy(root)
        result = upvalue_relations(root, 37, preprocesschunk)
        self.assertEqual(root, before)
        self.assertEqual(result['status'], 'syntactic-overapproximation')
        rels = result['relations']
        self.assertEqual(len([x for x in rels if x.get('bound_upvalues') and not x['path']]), 2)
        self.assertEqual(len([x for x in rels if x.get('operation') == 'SetUpval']), 4)
        self.assertEqual(len([x for x in rels if x.get('operation') == 'GetUpval']), 4)
        self.assertEqual(result['escape'], 'unknown')

    def test_settop_preserves_cells_and_conservatively_reads_open_arguments(self):
        settop = {'OpName': 'Move', 'CustomOp': 'settop', 'OrigA': 0, 'A': 0, 'B': 0, 'C': 0}
        code = [{'OpName': 'LoadK', 'A': 0, 'B': 0}, settop] + capture(0) + [
                {'OpName': 'Call', 'A': 0, 'B': 0, 'C': 1}, {'OpName': 'Return', 'A': 1, 'B': 2}]
        result = analyze_register(prepared(code, [child()]), 0)
        self.assertEqual(result['status'], 'complete-overapproximation')
        self.assertEqual(result['captures'][0]['reaching_definitions'], [0])
        call = next(x for x in result['uses'] if x['pc'] == 4)
        self.assertTrue(call['may_have_open_cell'])
        self.assertTrue(call['may_read_through_closure'])
        # Top=0 cannot be used to discard a possible open-argument access:
        # this analysis deliberately retains the broad range at joins.
        code = [{'OpName': 'LoadK', 'A': 37, 'B': 0}, settop,
                {'OpName': 'Call', 'A': 1, 'B': 0, 'C': 1}] + capture() + [
                {'OpName': 'Return', 'A': 1, 'B': 2}]
        result = analyze_register(prepared(code, [child()]), 37)
        self.assertIn(2, [entry['pc'] for entry in result['uses']])
        self.assertEqual(result['captures'][0]['reaching_definitions'], [0])
        captures_only = analyze_register(prepared(code, [child()]), 37, include_uses=False)
        self.assertFalse(captures_only['uses_included'])
        self.assertEqual(captures_only['captures'], result['captures'])
        self.assertEqual(captures_only['uses'], [])

    def test_unmodeled_skips_invalid_edges_and_limits_are_incomplete(self):
        code = [{'OpName': 'LoadK', 'A': 37, 'B': 0}, {'OpName': 'Return', 'A': 37, 'B': 2}]
        part = prepared(code)
        part['Instructions'][1]['_skip'] = True
        self.assertEqual(analyze_register(part, 37)['status'], 'incomplete')
        part = prepared([{'OpName': 'Jmp', 'B': 99}])
        self.assertEqual(analyze_register(part, 37)['status'], 'incomplete')
        part = prepared(code)
        self.assertEqual(analyze_register(part, 37, max_transfers=0)['status'], 'incomplete')
        part = prepared([{'OpName': 'Custom', 'CustomOp': 'SetTop'}])
        self.assertEqual(analyze_register(part, 37)['status'], 'incomplete')
        part = prepared([{'OpName': 'Move', 'CustomOp': 'settop', 'OrigA': -1},
                         {'OpName': 'Return', 'A': 0, 'B': 1}])
        self.assertEqual(analyze_register(part, 37)['status'], 'incomplete')
        # An unsupported operation after an unconditional return is still
        # rejected: the current graph builder validates the entire chunk and
        # makes no unproven claim that a collapsed region is unreachable.
        part = prepared([{'OpName': 'Return', 'A': 0, 'B': 1},
                         {'OpName': 'Move', 'CustomOp': 'mystery'},
                         {'OpName': 'Return', 'A': 0, 'B': 1}])
        self.assertEqual(analyze_register(part, 37)['status'], 'incomplete')
        part = prepared([{'OpName': 'Move', 'CustomOp': 'mystery'}] + capture() +
                        [{'OpName': 'Return', 'A': 1, 'B': 2}], [child()])
        self.assertEqual(analyze_register(part, 37)['status'], 'incomplete')
        part = prepared(capture() + [{'OpName': 'Return', 'A': 1, 'B': 2}])
        self.assertEqual(analyze_register(part, 37)['reason'], 'invalid prototype')


if __name__ == '__main__':
    unittest.main()
