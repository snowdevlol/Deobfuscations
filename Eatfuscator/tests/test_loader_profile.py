# SPDX-License-Identifier: AGPL-3.0-only
# Format studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
import itertools
import json
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import inspect_eat as outer
import inner_image as inner
import loader_profile as profile


class LoaderProfileTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = json.loads((ROOT / 'samples/manifest.json').read_text())
        cls.loader, _ = outer.extract((ROOT / 'samples/sample_escapes.lua').read_bytes())

    def test_fixtures_match_recorded_layout(self):
        for row in self.manifest['samples']:
            with self.subTest(sample=row['file']):
                loader, _ = outer.extract((ROOT / 'samples' / row['file']).read_bytes())
                result = profile.infer_layout(loader)
                self.assertEqual(result['layout'], row['oracle_field_layout'])
                self.assertEqual(result['classification'], 'unverified-loader-pattern-layout')

    def test_versioned_corpus_layouts(self):
        for version in ('v0.29.0', 'v0.50.0'):
            directory = ROOT / 'Samples' / version
            manifest = json.loads((directory / 'manifest.json').read_text())
            for sample in manifest['samples']:
                with self.subTest(version=version, sample=sample['name']):
                    loader, _ = outer.extract((directory / sample['artifact']).read_bytes())
                    result = profile.infer_layout(loader)
                    self.assertEqual(result['layout'], sample['layout'])

    def test_legacy_permutations_and_ambiguous_decoder(self):
        loader, _ = outer.extract((ROOT / 'Samples/v0.29.0/hello.obfuscated.lua').read_bytes())
        match = next(profile.DECODER.finditer(profile.code_only(loader)))
        bindings = profile.BINDING.findall(match['bindings'])
        original = dict(bindings)
        names = [match['q0'], match['q1'], match['q2'], match['q3']]
        base = profile.infer_layout(loader)['layout']
        roles = [next(k for k, v in bindings if names.index(v) == i) for i in base]
        for permutation in itertools.permutations(range(4)):
            segment = match['bindings']
            for key, value in original.items():
                segment = segment.replace(b'local '+key+b'='+value,
                                          b'local '+key+b'=PLACEHOLDER'+str(dict(zip(roles, permutation))[key]).encode(), 1)
            for i, name in enumerate(names):
                segment = segment.replace(b'PLACEHOLDER'+str(i).encode(), name)
            changed = loader[:match.start('bindings')] + segment + loader[match.end('bindings'):]
            with self.subTest(layout=permutation):
                self.assertEqual(profile.infer_layout(changed)['layout'], list(permutation))
        with self.assertRaises(inner.InvalidImage):
            profile.infer_layout(loader + b'\n' + loader)
        # Unknown code between bindings and the signed operand is not accepted
        # as a direct dispatch profile.
        changed = loader[:match.end()] + b' local unrelated=1 ' + loader[match.end():]
        with self.assertRaises(inner.InvalidImage):
            profile.infer_layout(changed)

    def test_all_permutations_of_binding_syntax(self):
        # This mutates loader syntax, not a complete new generator build. It
        # exercises field permutation logic rather than proving execution.
        match = next(profile.DECODER.finditer(profile.code_only(self.loader)))
        bindings = profile.BINDING.findall(match['bindings'])
        original = dict(bindings)
        names = [match['q0'], match['q1'], match['q2'], match['q3']]
        base = profile.infer_layout(self.loader)['layout']
        roles = [next(k for k, v in bindings if names.index(v) == i) for i in base]
        for permutation in itertools.permutations(range(4)):
            replacements = dict(zip(roles, permutation))
            segment = match['bindings']
            for key, value in original.items():
                old = b'local ' + key + b'=' + value
                segment = segment.replace(old, b'local ' + key + b'=PLACEHOLDER' + str(replacements[key]).encode(), 1)
            for i, name in enumerate(names):
                segment = segment.replace(b'PLACEHOLDER' + str(i).encode(), name)
            changed = self.loader[:match.start('bindings')] + segment + self.loader[match.end('bindings'):]
            with self.subTest(layout=permutation):
                self.assertEqual(profile.infer_layout(changed)['layout'], list(permutation))

    def test_comments_strings_duplicate_and_corruption(self):
        # A syntactically perfect copy inside a long comment/string is ignored.
        for prefix, suffix in [(b'--[==[', b']==]\n'), (b'local ignored=[==[', b']==]\n')]:
            self.assertEqual(profile.infer_layout(prefix + self.loader + suffix + self.loader)['layout'], [1, 2, 3, 0])
        with self.assertRaises(inner.InvalidImage):
            profile.infer_layout(self.loader + b'\n' + self.loader)
        m = next(profile.DECODER.finditer(profile.code_only(self.loader)))
        corrupt = self.loader[:m.start()] + b'--decoder removed\n' + self.loader[m.end():]
        with self.assertRaises(inner.InvalidImage):
            profile.infer_layout(corrupt)
        with self.assertRaises(inner.InvalidImage):
            profile.infer_layout(self.loader + b'\n`unsupported`')
        for bad in (b'local x="unterminated', b'--[=[unfinished', b'local x=[=[unfinished'):
            with self.assertRaises(inner.InvalidImage):
                profile.code_only(bad)
        with self.assertRaises(inner.InvalidImage):
            profile.infer_layout(b' ' * (outer.MAX_LOADER + 1))

    def test_modified_formula_can_still_match_so_candidate_is_not_proof(self):
        m = next(profile.DECODER.finditer(profile.code_only(self.loader)))
        # The matcher checks anchors and constants, not expression semantics.
        # Deliberately change a multiplication in the first mask to addition.
        start = m.end()
        pos = self.loader.index(b'*', start, start + 300)
        modified = self.loader[:pos] + b'+' + self.loader[pos+1:]
        self.assertEqual(profile.infer_layout(modified)['layout'], [1, 2, 3, 0])

    def test_cli_reports_but_never_implicitly_applies_candidate(self):
        sample = ROOT / 'samples/sample_escapes.lua'
        result = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(sample), '--infer-layout'], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        self.assertEqual(report['loader_layout_candidate']['layout'], [1, 2, 3, 0])
        self.assertNotIn('forge', report)
        result = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(sample), '--infer-layout', '--seed', '2363405184'], capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('requires --layout or --use-inferred-layout', result.stderr)

    def test_explicit_use_of_heuristic_layout_and_invalid_combinations(self):
        for version in ('v0.29.0', 'v0.50.0'):
            directory = ROOT / 'Samples' / version
            sample = next(x for x in json.loads((directory / 'manifest.json').read_text())['samples'] if x['name'] == 'hello')
            base = [sys.executable, str(ROOT / 'inner_image.py'), str(directory / sample['artifact']), '--seed', str(sample['seed'])]
            inferred = subprocess.run(base + ['--use-inferred-layout', '--source', '--readable'], capture_output=True, text=True)
            explicit = subprocess.run(base + ['--layout', ','.join(map(str, sample['layout'])), '--source', '--readable'], capture_output=True, text=True)
            self.assertEqual(explicit.returncode, 0, explicit.stderr)
            self.assertEqual(inferred.returncode, 0, inferred.stderr)
            self.assertEqual(inferred.stdout, explicit.stdout)
            self.assertIn('heuristic', inferred.stderr)
            conflict = subprocess.run(base + ['--use-inferred-layout', '--layout', '1,2,3,0'], capture_output=True, text=True)
            self.assertNotEqual(conflict.returncode, 0)
            self.assertFalse(conflict.stdout)
            wrong = subprocess.run(base[:-1] + ['0', '--use-inferred-layout', '--source'], capture_output=True, text=True)
            self.assertNotEqual(wrong.returncode, 0)
            self.assertFalse(wrong.stdout)
        missing = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(ROOT / 'samples/sample_escapes.lua'), '--use-inferred-layout'], capture_output=True, text=True)
        self.assertNotEqual(missing.returncode, 0)
        self.assertFalse(missing.stdout)


if __name__ == '__main__':
    unittest.main()
