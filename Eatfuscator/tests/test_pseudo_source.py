# SPDX-License-Identifier: AGPL-3.0-only
import base64
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import candidate_flow
import inner_image
import pseudo_source


def ins(pos, name, a=0, b=0, c=0, d=0, opcode=1):
    return {'position': pos, 'candidate_name': name, 'a': a, 'b': b, 'c': c,
            'combined_signed_d': d, 'opcode': opcode, 'word': '00000000'}


def proto(code, constants=None):
    return {'index': 0, 'parameters': 0, 'vararg': False, 'children': [], 'upvalues': [],
            'constants': constants or [], 'instruction_candidates': code}


def const(data, kind='string'):
    return {'kind': kind, 'stored_bytes': len(data), 'candidate_base64': base64.b64encode(data).decode('ascii')}


class PseudoSourceTests(unittest.TestCase):
    def test_literal_escaping_indexes_and_unknown_constants(self):
        constants = [const(b'a"\\\x00\xff9'), const(b'12.5e-2', 'number'), const(b'1;evil()', 'number'), const(b'x'*97)]
        self.assertEqual(pseudo_source._constant(constants, 0), r'"a\"\\\000\2559"')
        self.assertEqual(pseudo_source._constant(constants, 1), '12.5e-2')
        self.assertEqual(pseudo_source._constant(constants, 2), 'number_bytes("1;evil()")')
        self.assertIn('omitted', pseudo_source._constant(constants, 3))
        self.assertIn('out-of-range', pseudo_source._constant(constants, -1))

    def test_lift_subset_and_self_evaluation_order(self):
        k = [const(b'print'), const(b'hello')]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'LOADK', a=2, d=1),
                ins(3, 'SELF', a=3, b=4, c=4), ins(4, 'CALL', a=1, b=2, c=1),
                ins(5, 'RETURN', b=1)]
        text = pseudo_source.render([proto(code, k)])
        self.assertIn('r[1] = env["print"]', text)
        self.assertIn('r[2] = "hello"', text)
        self.assertIn('local obj_3, key_3 = r[4], r[4]; r[4] = obj_3; r[3] = obj_3[key_3]', text)
        self.assertIn('r[1](r[2])', text)
        self.assertIn('  return\n', text)
        self.assertNotIn('goto L2', text)

    def test_control_flow_both_arms_and_unknown_frontier(self):
        code = [ins(1, 'EQ', a=1, b=2, c=3), ins(2, None, opcode=222),
                ins(3, 'JMP', d=99), ins(4, 'MOVE')]
        text = pseudo_source.render([proto(code)])
        self.assertIn('if bool01(r[2] == r[3]) ~= 1 then goto L3 else goto L2 end', text)
        self.assertIn('unknown frontier: [2]', text)
        self.assertIn('UNLIFTED(UNKNOWN', text)
        self.assertIn('goto OUT_OF_RANGE(103)', text)
        self.assertNotIn('::L4::', text)
        self.assertIn('not proven unreachable', text)

    def test_source_hints_clear_at_unknown_and_join(self):
        k = [const(b'print'), const(b'hello')]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'LOADK', a=2, d=1),
                ins(3, 'VARARG'), ins(4, 'CALL', a=1, b=2, c=1), ins(5, 'RETURN', b=1)]
        text = pseudo_source.render([proto(code, k)])
        self.assertNotIn('possible source-like call', text)
        # Both paths reach the call, so no single speculative register state is
        # propagated across the merge even if one displayed path has literals.
        code = [ins(1, 'EQ', a=1, b=2, c=3), ins(2, 'LOADK', a=2, d=1),
                ins(3, 'CALL', a=1, b=2, c=1), ins(4, 'RETURN', b=1)]
        text = pseudo_source.render([proto(code, k)])
        self.assertNotIn('possible source-like call', text)

    def test_branch_predicates_and_unsupported_operations(self):
        code = [ins(1, 'TESTSET', a=2, b=3, c=1), ins(2, 'VARARG'),
                ins(3, 'TEST', a=2, c=0), ins(4, 'RETURN', b=1), ins(5, 'RETURN', b=1)]
        text = pseudo_source.render([proto(code)])
        self.assertIn('if bool01(r[3]) == 1 then r[2] = r[3]; goto L2 else goto L3 end', text)
        self.assertIn('if bool01(not r[2]) == 0 then goto L5 else goto L4 end', text)
        self.assertIn('assign_varargs(r, 0, vargs, nvargs); top = 0 + nvargs', text)

    def test_dynamic_calls_returns_varargs_and_setlist(self):
        p = proto([])
        def stmt(name, **kwargs):
            return pseudo_source._statement(ins(7, name, **kwargs), [], p, [p])
        dynamic = stmt('CALL', a=2, b=0, c=0)
        self.assertIn('local nargs_7 = top - 2 - 1', dynamic)
        self.assertIn('pack(r[2](unpack(r, 3, 2 + nargs_7)))', dynamic)
        self.assertIn('top = 2 + results_7.count', dynamic)
        self.assertIn('clear_registers(2 + results_7.count, 2 + nargs_7)', dynamic)
        fixed = stmt('CALL', a=2, b=3, c=0)
        self.assertIn('pack(r[2](r[3], r[4]))', fixed)
        self.assertIn('clear_registers(2 + results_7.count, 4)', fixed)
        self.assertEqual(stmt('RETURN', a=3, b=0), 'return unpack(r, 3, top - 1)')
        self.assertEqual(stmt('VARARG', a=4, b=3), 'assign_varargs(r, 4, vargs, 2)  -- pads missing values with nil')
        self.assertIn('for j = 1, top - 4 - 1 do list_7[7 + j] = r[4 + j] end', stmt('SETLIST', a=4, b=0, c=7))
        self.assertIn('iterator_or_next(iterator_7, r[5], r[6])', stmt('TFORCALL', a=4, b=2))

    def test_closure_capture_descriptors_and_invalid_child(self):
        parent = proto([ins(1, 'CLOSURE', a=2, d=0), ins(2, 'RETURN', b=1)])
        child = proto([])
        child.update(index=1, upvalues=[[1, 4], [2, 3], [3, 5], [4, 8]])
        parent['children'] = [1]
        text = pseudo_source.render([parent, child])
        self.assertIn('r[2] = closure(prototype_1, {r[4], upvalues[3], r[5], upvalues[8]})', text)
        parent['children'] = []
        self.assertIn('closure(UNKNOWN_CHILD(0), UNKNOWN_CAPTURES)', pseudo_source.render([parent, child]))

    def test_loop_branch_register_updates_and_out_of_range_targets(self):
        code = [ins(1, 'FORPREP', a=4, d=2), ins(2, 'FORLOOP', a=4, d=-2),
                ins(3, 'TFORLOOP', a=8, d=10), ins(4, 'RETURN', b=1)]
        text = pseudo_source.render([proto(code)])
        self.assertIn('local init_1, limit_1, step_1 = r[4], r[5], r[6]', text)
        self.assertIn('if skip_1 then goto L4 else r[4] = init_1; r[7] = init_1; goto L2 end', text)
        self.assertIn('local step_2 = r[6]; local idx_2 = r[4] + step_2; local limit_2 = r[5]', text)
        self.assertIn('if again_2 then r[4] = idx_2; r[7] = idx_2; goto L1 else goto L3 end', text)
        self.assertIn('if value_3 ~= nil then r[10] = value_3; goto OUT_OF_RANGE(14) else goto L4 end', text)

    def test_all_pinned_names_are_explicitly_rendered(self):
        import seed_profile
        p = proto([])
        for name in seed_profile.NAMES:
            with self.subTest(name=name):
                statement = pseudo_source._statement(ins(1, name, a=1, b=2, c=2), [], p, [p])
                self.assertFalse(statement and 'UNLIFTED(' in statement)

    def test_all_sample_reports_can_be_lifted(self):
        manifest = json.loads((ROOT / 'samples/manifest.json').read_text())
        for row in manifest['samples']:
            with self.subTest(sample=row['file']):
                report = json.loads((ROOT / 'samples' / row['analysis_report']).read_text())
                text = pseudo_source.render(report['structure']['prototypes'])
                self.assertIn('UNVERIFIED CANDIDATE PSEUDOCODE', text)
                self.assertEqual(text.count('function prototype_'), len(report['structure']['prototypes']))
                self.assertLessEqual(len(text.encode()), pseudo_source.MAX_OUTPUT)

    def test_real_sample_candidates_and_preserved_unknowns(self):
        path = ROOT / 'samples/analysis/sample_escapes.analysis.json'
        report = json.loads(path.read_text())
        text = pseudo_source.render(report['structure']['prototypes'])
        self.assertIn('NOT ORIGINAL OR EXECUTABLE LUA', text)
        self.assertIn('r[1] = "abcd"', text)
        self.assertIn('env["print"]', text)
        self.assertIn('-- possible source-like call (unverified): env["print"](#"abcd", "abcd")', text)
        self.assertIn('UNLIFTED(UNKNOWN', text)
        sections = text.split('-- prototype ')[1:]
        for section, p in zip(sections, report['structure']['prototypes']):
            labels = {int(n) for n in re.findall(r'::L(\d+)::', section)}
            self.assertEqual(labels, set(candidate_flow.analyze(p['instruction_candidates'])['visited_from_entry']))

    def test_cli_requires_hints_preserves_output_and_matches_sample(self):
        sample = ROOT / 'samples/sample_escapes.lua'
        cmd = [sys.executable, str(ROOT / 'inner_image.py'), str(sample)]
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'keep.bin'
            out.write_bytes(b'keep')
            for args in (['--pseudo'], ['--pseudo', '--seed', '2363405184']):
                result = subprocess.run(cmd + args + ['-o', str(out)], capture_output=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(out.read_bytes(), b'keep')
            result = subprocess.run(cmd + ['--pseudo', '--seed', '2363405184', '--layout', '1,2,3,0'], capture_output=True, check=True)
            self.assertEqual(result.stdout, (ROOT / 'samples/analysis/sample_escapes.pseudo.txt').read_bytes())

    def test_clean_hides_only_unused_labels_and_jumps(self):
        sample = ROOT / 'samples/analysis/sample_escapes.analysis.json'
        report = json.loads(sample.read_text())
        verbose = pseudo_source.render(report['structure']['prototypes'])
        clean = pseudo_source.render(report['structure']['prototypes'], clean=True)
        root = clean.split('function prototype_1(')[0]
        self.assertNotIn('::L', root)
        self.assertNotIn('goto ', root)
        self.assertIn('r[1] = "abcd"', root)
        self.assertIn('r[2](r[3], r[4])', root)
        self.assertIn('UNLIFTED(UNKNOWN', clean)
        self.assertIn('UNRESOLVED_CONTINUATION()', clean)
        self.assertNotIn('--', clean)
        self.assertIn('opcode=', verbose)
        self.assertNotIn('-- candidate jump', clean)
        self.assertNotIn('word=', clean)
        # A conditional and a cycle still require labels; no unresolved marker
        # or explicit out-of-range target is silently dropped.
        code = [ins(1, 'EQ', a=1, b=2, c=3), ins(2, 'JMP', d=-2),
                ins(3, 'JMP', d=99)]
        cleaned = pseudo_source.render([proto(code)], clean=True)
        self.assertIn('::L1::', cleaned)
        for target in re.findall(r'\bgoto L(\d+)\b', cleaned):
            self.assertIn('::L'+target+'::', cleaned)
        self.assertIn('goto OUT_OF_RANGE(103)', cleaned)

    def test_clean_preserves_all_non_metadata_lines_across_samples(self):
        manifest = json.loads((ROOT / 'samples/manifest.json').read_text())
        for row in manifest['samples']:
            report = json.loads((ROOT / 'samples' / row['analysis_report']).read_text())
            verbose = pseudo_source.render(report['structure']['prototypes'])
            clean = pseudo_source.render(report['structure']['prototypes'], clean=True)
            # Non-comment instructions and branches remain, byte-for-byte.
            def statements(text):
                result = []
                for line in text.splitlines():
                    if re.match(r'^  ::L\d+::', line) or line.strip().startswith('--'):
                        continue
                    plain = pseudo_source._without_comment(line)
                    if plain.strip() and plain.strip() != 'UNRESOLVED_CONTINUATION()' and not plain.strip().startswith('UNRESOLVED_SUCCESSORS('):
                        result.append(plain)
                return result
            with self.subTest(sample=row['file']):
                self.assertEqual(statements(verbose), statements(clean))
                for section in re.split(r'(?=^function prototype_\d+\()', clean, flags=re.MULTILINE)[1:]:
                    labels = set(re.findall(r'::L(\d+)::', section))
                    self.assertLessEqual(set(re.findall(r'\bgoto L(\d+)\b', section)), labels)

    def test_clean_cli_and_guard(self):
        cmd = [sys.executable, str(ROOT / 'inner_image.py'), str(ROOT / 'samples/sample_escapes.lua')]
        bad = subprocess.run(cmd + ['--clean'], capture_output=True)
        self.assertNotEqual(bad.returncode, 0)
        self.assertIn(b'--clean requires --pseudo', bad.stderr)
        result = subprocess.run(cmd + ['--pseudo', '--clean', '--seed', '2363405184', '--layout', '1,2,3,0'], capture_output=True, check=True)
        self.assertEqual(result.stdout, (ROOT / 'samples/analysis/sample_escapes.clean.pseudo.txt').read_bytes())
        self.assertIn(b'not original source', result.stderr)

    def test_clean_keeps_dashes_and_escapes_inside_string_literals(self):
        code = [ins(1, 'LOADK', a=1, d=0), ins(2, 'RETURN', b=1)]
        text = pseudo_source.render([proto(code, [const(b'a--b"\\\\--c')])], clean=True)
        self.assertIn('r[1] = "a--b', text)
        self.assertIn('--c"', text)
        self.assertEqual(pseudo_source._without_comment('r[1] = "a--b"  -- comment'), 'r[1] = "a--b"')
        self.assertFalse(any(line.lstrip().startswith('--') for line in text.splitlines()))

    def test_instruction_limit(self):
        with self.assertRaises(inner_image.InvalidImage):
            pseudo_source.render([proto([ins(1, 'MOVE')] * 40001)])


if __name__ == '__main__':
    unittest.main()
