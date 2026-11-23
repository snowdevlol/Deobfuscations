# SPDX-License-Identifier: AGPL-3.0-only
"""Sixty trusted, synthetic IronBrew fixtures. Never execute user input here."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import image
import profile_inference
import readable_candidate
import source_candidate

CORPUS = ROOT / 'tests' / 'corpus'
MANIFEST = json.loads((CORPUS / 'manifest.json').read_text())


class CorpusTests(unittest.TestCase):
    def test_manifest_has_sixty_distinct_fixtures(self):
        self.assertEqual(len(MANIFEST['samples']), 60)
        self.assertEqual(len({entry['sample'] for entry in MANIFEST['samples']}), 60)


def corpus_test(entry):
    def test(self):
        name = entry['sample']
        source = (CORPUS / (name + '.obfuscated.lua')).read_bytes()
        profile = profile_inference.infer_profile(source)
        blob = image.extract_candidate(source)
        self.assertEqual(blob, (CORPUS / (name + '.bin')).read_bytes())
        chunk = image.decode_image(blob, profile)
        oracle = json.loads((CORPUS / (name + '.profile.json')).read_text())
        self.assertEqual(chunk, image.decode_image(blob, oracle))
        if entry['status'] == 'refused':
            with self.assertRaisesRegex(image.InvalidImage, entry['reason']):
                source_candidate.recover(source, profile, chunk)
            return
        raw = source_candidate.recover(source, profile, chunk)
        levels = {level: readable_candidate.render(raw, level)[0] for level in ('raw', 'reconstructed', 'optimized')}
        self.assertEqual(levels['reconstructed'], (CORPUS / (name + '.reconstructed.lua')).read_text())
        for result in levels.values():
            image.parse_source(result.encode())
        lua = os.environ.get('LUA51')
        if not lua:
            return
        harness = ROOT / 'tests' / 'loop_harness.lua'
        with tempfile.TemporaryDirectory() as tmp:
            paths = {}
            for level, result in levels.items():
                paths[level] = Path(tmp) / (level + '.lua')
                paths[level].write_text(result)
            for case in ('positive', 'break', 'break_later'):
                with self.subTest(case=case):
                    def trace(path, mode=None):
                        command = [lua, str(harness), str(path), case]
                        if mode:
                            command.append(mode)
                        return subprocess.run(command, capture_output=True, check=True, timeout=5).stdout
                    vm = trace(CORPUS / (name + '.obfuscated.lua'))
                    self.assertEqual(trace(CORPUS / (name + '.lua')), vm)
                    for path in paths.values():
                        self.assertEqual(trace(path), vm)
                    for mode in ('custom-unpack', 'custom-unpack-nil'):
                        altered_vm = trace(CORPUS / (name + '.obfuscated.lua'), mode)
                        for path in paths.values():
                            self.assertEqual(trace(path, mode), altered_vm)
    return test


for entry in MANIFEST['samples']:
    setattr(CorpusTests, 'test_sample_' + entry['sample'], corpus_test(entry))


if __name__ == '__main__':
    unittest.main()
