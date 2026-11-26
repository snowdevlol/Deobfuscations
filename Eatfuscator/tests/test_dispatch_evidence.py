# SPDX-License-Identifier: AGPL-3.0-only
# Syntax studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import inspect_eat as outer
import inner_image
import loader_profile
import dispatch_evidence as evidence


class DispatchEvidenceTests(unittest.TestCase):
    def test_ten_fixtures_cover_oracles_but_include_decoys(self):
        manifest = json.loads((ROOT / 'samples/manifest.json').read_text())
        for row in manifest['samples']:
            loader, _ = outer.extract((ROOT / 'samples' / row['file']).read_bytes())
            result = loader_profile.infer_layout(loader, include_dispatch=True)['dispatch_evidence']
            observed = {x['value'] for x in result['comparisons']}
            expected = set(row['oracle_vm_opcode_map'].values())
            with self.subTest(sample=row['file']):
                self.assertLessEqual(expected, observed)
                self.assertTrue(observed - expected, 'fixtures contain injected non-opcode comparison values')
                self.assertEqual(result['comparison_count'], len(result['comparisons']))
                for item in result['comparisons']:
                    if item['equal_arm'] is not None:
                        arm = item['equal_arm']
                        actual = loader[arm['start']:arm['end']]
                        self.assertEqual(len(actual), arm['bytes'])
                        self.assertEqual(hashlib.sha256(actual).hexdigest(), arm['sha256'])
                        self.assertEqual(actual.decode('utf-8', 'replace'), arm['source'])

    def test_branch_boundaries_nested_blocks_masked_strings_and_inequality(self):
        source = (b'if op==7 then local s="else end" '
                  b'if x then while y do f() end else repeat f() until x end '
                  b'else fallback() end\n'
                  b'if op~=8 then wrong() else good() end\n'
                  b'if op~=9 then wrong() end continuation()\n')
        code = loader_profile.code_only(source)
        result = evidence.collect(code, source, b'op', 0)['comparisons']
        self.assertEqual([x['value'] for x in result], [7, 8, 9])
        self.assertIn('repeat f() until x', result[0]['equal_arm']['source'])
        self.assertNotIn('fallback()', result[0]['equal_arm']['source'])
        self.assertEqual(result[1]['equal_arm']['source'].strip(), 'good()')
        self.assertIsNone(result[2]['equal_arm'])

    def test_nested_repeat_and_function_and_unfinished_body(self):
        source = (b'if op==1 then local function f() repeat if a then break end until b end f() end\n'
                  b'if op==2 then if bad then x()')
        result = evidence.collect(loader_profile.code_only(source), source, b'op', 0)['comparisons']
        self.assertEqual(result[0]['equal_arm']['source'].strip(), 'local function f() repeat if a then break end until b end f()')
        self.assertIsNone(result[1]['equal_arm'])

    def test_limit_and_unknown_syntax_are_not_silently_accepted(self):
        source = b' '.join(b'if op==1 then x() end' for _ in range(evidence.MAX_COMPARISONS + 1))
        with self.assertRaises(inner_image.InvalidImage):
            evidence.collect(source, source, b'op', 0)
        with self.assertRaises(inner_image.InvalidImage):
            loader_profile.code_only(b'local x=`interpolation`')

    def test_arithmetic_shapes_are_not_an_opcode_map(self):
        source = (b'if op==7 then reg[a]=reg[b]+reg[c] end '
                  b'if op==8 then reg[a]=reg[b]-reg[c] end '
                  b'if op==9 then fake[a]=fake[b]*fake[c] end '
                  b'if op==10 then reg[a]=reg[b]+other[c] end '
                  b'if op==11 then reg[a]=reg[b]+reg[c] side_effect() end '
                  b'if op==12 then reg[a]=reg[b]+reg[c] end '
                  b'if op==7 then reg[a]=reg[b]-reg[c] end')
        code = loader_profile.code_only(source)
        dispatch = evidence.collect(code, source, b'op', 0)
        result = evidence.arithmetic_candidates(code, dispatch, b'a', b'b', b'c')
        self.assertEqual([(r['value'], r['candidate_name']) for r in result['candidates']],
                         [(7, 'ADD'), (8, 'SUB'), (9, 'MUL'), (12, 'ADD'), (7, 'SUB')])
        self.assertEqual(result['conflicts']['names_with_multiple_values'], {'ADD': [7, 12], 'SUB': [7, 8]})
        self.assertEqual(result['conflicts']['values_with_multiple_names'], {'7': ['ADD', 'SUB']})
        self.assertIn('not verified', result['warning'])
        # Even a perfect syntactic match can refer to an unrelated table.
        self.assertEqual(result['candidates'][2]['register_table_identifier'], 'fake')

    def test_versioned_arithmetic_evidence_against_generator_oracles(self):
        matches = false_matches = 0
        for version in ('v0.29.0', 'v0.50.0'):
            directory = ROOT / 'Samples' / version
            manifest = json.loads((directory / 'manifest.json').read_text())
            for sample in manifest['samples']:
                loader, _ = outer.extract((directory / sample['artifact']).read_bytes())
                profile = loader_profile.infer_layout(loader, include_handler_evidence=True)
                data = profile['arithmetic_handler_evidence']
                opmap = json.loads((directory / sample['dump']).read_text())['opmap']
                self.assertEqual(data['classification'], 'unverified-arithmetic-handler-shapes')
                self.assertTrue(data['candidates'])
                for row in data['candidates']:
                    if opmap[row['candidate_name']] == row['value']:
                        matches += 1
                    else:
                        false_matches += 1
        self.assertGreater(matches, 0)
        # Generator-injected decoys actually collide with these shapes.
        self.assertGreater(false_matches, 0)

    def test_handler_evidence_cli_is_opt_in_and_seedless(self):
        sample = ROOT / 'Samples/v0.29.0/hello.obfuscated.lua'
        base = [sys.executable, str(ROOT / 'inner_image.py'), str(sample)]
        result = subprocess.run(base + ['--handler-evidence'], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        self.assertNotIn('forge', report)
        candidate = report['loader_layout_candidate']['arithmetic_handler_evidence']
        self.assertTrue(candidate['candidates'])
        self.assertIn('not use as an opcode map', candidate['warning'])
        conflict = subprocess.run(base + ['--handler-evidence', '--source', '--seed', '721600', '--use-inferred-layout'], capture_output=True, text=True)
        self.assertNotEqual(conflict.returncode, 0)
        self.assertFalse(conflict.stdout)

    def test_cli_opt_in_and_no_implicit_word_decoding(self):
        sample = ROOT / 'samples/sample_escapes.lua'
        result = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(sample), '--dispatch-evidence'],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        self.assertNotIn('forge', report)
        result = report['loader_layout_candidate']['dispatch_evidence']
        self.assertGreaterEqual(result['comparison_count'], 53)
        self.assertTrue(any(x['equal_arm'] for x in result['comparisons']))
        self.assertTrue(any(x['equal_arm'] is None for x in result['comparisons']))
        self.assertNotIn('opcode_map', result)


if __name__ == '__main__':
    unittest.main()
