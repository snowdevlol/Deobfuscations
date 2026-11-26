# SPDX-License-Identifier: AGPL-3.0-only
"""Check committed synthetic artifacts against generator build-time dumps.

Protected Lua and resulting candidates are never executed.
"""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import seed_profile


class VersionedSamples(unittest.TestCase):
    def test_artifacts_match_upstream_instruction_dumps(self):
        for version in ('v0.29.0', 'v0.50.0'):
            directory = ROOT/'Samples'/version
            manifest = json.loads((directory/'manifest.json').read_text())
            self.assertEqual(len(manifest['samples']), 14)
            for sample in manifest['samples']:
                with self.subTest(version=version, sample=sample['name']):
                    for kind in ('source', 'artifact', 'dump', 'output'):
                        content = (directory/sample[kind]).read_bytes()
                        self.assertEqual(hashlib.sha256(content).hexdigest(), sample['sha256'][kind])
                    base = [sys.executable, str(ROOT/'inner_image.py'), str(directory/sample['artifact']),
                            '--seed', str(sample['seed']), '--layout', ','.join(map(str, sample['layout']))]
                    info = json.loads(subprocess.run(base, text=True, capture_output=True, check=True, timeout=30).stdout)
                    dump = json.loads((directory/sample['dump']).read_text())
                    self.assertEqual(seed_profile.opcode_map(sample['seed']), dump['opmap'])
                    expected = {}
                    def visit(proto):
                        expected[proto['i']] = proto['code']
                        for child in proto['child']:
                            visit(child)
                    visit(dump['proto'])
                    actual = {p['index']: [int(w, 16) for w in p['assumed_raw_words']]
                              for p in info['structure']['prototypes']}
                    self.assertEqual(actual, expected)
                    flags = ['--source', '--readable'] if sample['outcome'] == 'candidate' else ['--pseudo', '--clean']
                    if sample['outcome'] == 'pseudocode':
                        refusal = subprocess.run(base + ['--source'], text=True, capture_output=True, timeout=30)
                        self.assertNotEqual(refusal.returncode, 0)
                        self.assertFalse(refusal.stdout)
                        self.assertIn('Eatfuscator image extraction failed:', refusal.stderr)
                    output = subprocess.run(base + flags, text=True, capture_output=True, check=True, timeout=30)
                    self.assertEqual(output.stdout, (directory/sample['output']).read_text())
                    inferred_base = [sys.executable, str(ROOT/'inner_image.py'), str(directory/sample['artifact']),
                                     '--seed', str(sample['seed']), '--use-inferred-layout']
                    inferred = subprocess.run(inferred_base + flags, text=True, capture_output=True, check=True, timeout=30)
                    self.assertEqual(inferred.stdout, output.stdout)
                    self.assertIn('heuristic', inferred.stderr.lower())
                    self.assertIn('unverified', output.stderr.lower())
                    self.assertFalse(any(line.lstrip().startswith('--') for line in output.stdout.splitlines()))
                    if sample['outcome'] == 'candidate' and os.environ.get('LUAC51'):
                        subprocess.run([os.environ['LUAC51'], '-p', '-'], input=output.stdout, text=True,
                                       capture_output=True, check=True, timeout=10)

    def test_legacy_wrong_layout_and_malformed_recipe_are_rejected(self):
        directory = ROOT/'Samples'/'v0.29.0'
        base = [sys.executable, str(ROOT/'inner_image.py'), str(directory/'hello.obfuscated.lua'),
                '--seed', '721600', '--layout', '0,1,2,3', '--source']
        result = subprocess.run(base, text=True, capture_output=True, timeout=30)
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(result.stdout)


if __name__ == '__main__':
    unittest.main()
