# SPDX-License-Identifier: AGPL-3.0-only
"""Verify provenance of the published reference, not protected-code behavior."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import cleaner

REFERENCE = ROOT/'reference/v050_state_machine.reference.lua'
REVISION = '61beacf29d798bfeb9169a431d7661a1dd3b28f2'


class OfficialReferenceTests(unittest.TestCase):
    def test_reference_digest_no_comments_and_optional_syntax(self):
        data = REFERENCE.read_bytes()
        self.assertEqual(hashlib.sha256(data).hexdigest(), 'd2d4740c387861d6065baf3c87eb508f0267b81d0ff7453fe7bb0328520e2042')
        self.assertEqual(cleaner.strip_comments(data), (data, 0))
        if os.environ.get('LUAC51'):
            subprocess.run([os.environ['LUAC51'], '-p', '-'], input=data, capture_output=True, check=True, timeout=10)

    @unittest.skipUnless(os.environ.get('EAT_UPSTREAM_050'), 'requires trusted pinned upstream checkout')
    def test_reference_comes_from_pinned_manifest_source(self):
        upstream = os.environ['EAT_UPSTREAM_050']
        revision = subprocess.check_output(['git', '-C', upstream, 'rev-parse', 'HEAD'], text=True).strip()
        self.assertEqual(revision, REVISION)
        raw = subprocess.check_output(['git', '-C', upstream, 'show', REVISION+':Test/cases_state_machine.lua'])
        self.assertEqual(hashlib.sha256(raw).hexdigest(), 'de49c85119f90b046dfdf7427d71122ed53bfc78af22708dfccb29f6e1921efc')
        stripped = cleaner.strip_comments(raw)[0]
        normalized = b'\n'.join(line.rstrip(b' \t') if not line.strip(b' \t\r') else line
                                 for line in stripped.split(b'\n'))
        self.assertEqual(normalized, REFERENCE.read_bytes())


if __name__ == '__main__':
    unittest.main()
