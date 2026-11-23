# SPDX-License-Identifier: AGPL-3.0-only
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = ROOT / 'samples'


class SampleSetsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = json.loads((SAMPLES / 'manifest.json').read_text())

    def test_source_and_analysis_hashes_and_reproducible_reports(self):
        for row in self.manifest['samples']:
            with self.subTest(sample=row['file']):
                source = (SAMPLES / row['source_copy']).read_bytes()
                artifact = (SAMPLES / row['file']).read_bytes()
                saved = (SAMPLES / row['analysis_report']).read_bytes()
                for data, key in ((source, 'source_sha256'), (artifact, 'artifact_sha256'), (saved, 'analysis_sha256')):
                    self.assertEqual(hashlib.sha256(data).hexdigest(), row[key])
                cmd = [sys.executable, str(ROOT / 'inner_image.py'), str(SAMPLES / row['file']),
                       '--constants', '--layout', ','.join(map(str, row['oracle_field_layout'])),
                       '--seed', str(row['seed']), '--infer-layout']
                result = subprocess.run(cmd, capture_output=True, check=True, timeout=30)
                self.assertEqual(result.stdout, saved)
                parsed = json.loads(saved)
                self.assertEqual(parsed['input_sha256'], row['artifact_sha256'])
                self.assertEqual(parsed['image_sha256'], row['image_sha256'])
                self.assertEqual(parsed['loader_layout_candidate']['layout'], row['oracle_field_layout'])
                self.assertEqual(parsed['seed_analysis']['seed'], row['seed'])

    @unittest.skipUnless(os.environ.get('EAT_UPSTREAM'), 'set EAT_UPSTREAM to the pinned upstream checkout')
    def test_originals_match_pinned_upstream(self):
        upstream = Path(os.environ['EAT_UPSTREAM']).resolve()
        revision = subprocess.check_output(['git', '-C', str(upstream), 'rev-parse', 'HEAD'], text=True).strip()
        self.assertEqual(revision, self.manifest['upstream_commit'])
        upstream_manifest = json.loads((upstream / 'Samples/manifest.json').read_text())
        by_output = {Path(r['output']).name: r for r in upstream_manifest}
        for row in self.manifest['samples']:
            with self.subTest(sample=row['file']):
                reference = by_output[row['file']]
                self.assertEqual(reference['input'], row['source_fixture'])
                self.assertEqual(reference['seed'], row['seed'])
                self.assertEqual((SAMPLES / row['source_copy']).read_bytes(), (upstream / reference['input']).read_bytes())
                self.assertEqual((SAMPLES / row['file']).read_bytes(), (upstream / reference['output']).read_bytes())


if __name__ == '__main__':
    unittest.main()
