# SPDX-License-Identifier: AGPL-3.0-only
"""Integrity and optional syntax checks for the published synthetic corpus."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[2] / 'tests/eatfucator/v1'


class RandomizedCorpusTests(unittest.TestCase):
    def test_manifest_and_published_files(self):
        manifest = json.loads((ROOT / 'manifest.json').read_text())
        rows = manifest['samples']
        self.assertEqual(len(rows), 130)
        self.assertEqual([row['id'] for row in rows], [f'{i:03}' for i in range(130)])
        self.assertEqual(sum(row['status'] == 'candidate' for row in rows), 90)
        self.assertEqual(sum(row['status'] == 'rejected' for row in rows), 40)
        referenced = set()
        for row in rows:
            with self.subTest(sample=row['id']):
                for key in ('original', 'candidate'):
                    if key not in row:
                        continue
                    name = row[key]
                    path = (ROOT / name).resolve()
                    self.assertTrue(path.is_relative_to(ROOT.resolve()))
                    self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), row[key + '_sha256'])
                    referenced.add(name)
                self.assertEqual(row['layout'], [1, 2, 3, 0])
                if row['status'] == 'candidate':
                    self.assertIn('candidate', row)
                    self.assertNotIn('reason', row)
                else:
                    self.assertNotIn('candidate', row)
                    self.assertIn('Eatfuscator image extraction failed:', row['reason'])
        files = {str(p.relative_to(ROOT)) for folder in ('original', 'recovered')
                 for p in (ROOT / folder).iterdir() if p.is_file()}
        self.assertEqual(files, referenced)

    @unittest.skipUnless(os.environ.get('LUAC51'), 'set LUAC51 to a trusted Lua 5.1 compiler')
    def test_candidates_parse_without_execution(self):
        for path in sorted((ROOT / 'recovered').glob('*.txt')):
            with self.subTest(sample=path.name):
                result = subprocess.run([os.environ['LUAC51'], '-p', '-'], input=path.read_bytes(),
                                        capture_output=True, timeout=10)
                self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == '__main__':
    unittest.main()
