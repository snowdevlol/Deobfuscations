"""Optional static tests for the 15 hash-pinned public fixtures.

The original scripts are only read and decoded. luac, if configured, parses
candidate text with -p; neither original scripts nor candidate code are run.
"""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE / 'deobfuscator'))
from deobfhercules import deobfuscate, vm_analysis, vm_reconstruction


@unittest.skipUnless(os.environ.get('HERCULES_CORPUS'), 'set HERCULES_CORPUS to the optional pinned corpus')
class CorpusTests(unittest.TestCase):
    def test_every_pinned_sample_and_candidate_syntax(self):
        root = Path(os.environ['HERCULES_CORPUS'])
        manifest = json.loads((HERE / 'reports/corpus-join-fallback.json').read_text())
        compiler = os.environ.get('HERCULES_TEST_LUAC51')
        compiled = 0
        expected_compiled = 0
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp) / 'candidate.lua'
            for sample in manifest['samples']:
                with self.subTest(sample=sample['sample']):
                    data = (root / sample['sample']).read_bytes()
                    self.assertEqual(hashlib.sha256(data).hexdigest(), sample['sha256'])
                    result = deobfuscate(data.decode('utf-8'))
                    self.assertEqual(result.stats['total_instructions'], sample['instructions'])
                    self.assertEqual(result.stats['translated_instructions'], sample['translated_candidate_records'])
                    coverage = result.stats['opcode_coverage']
                    self.assertEqual(coverage, sample['opcode_coverage'])
                    self.assertEqual(sum(v['records'] for v in coverage.values()), result.stats['total_instructions'])
                    self.assertEqual(sum(v['translated_candidate_records'] for v in coverage.values()), result.stats['translated_instructions'])
                    self.assertEqual(sum(v['reachable_executable_records'] for v in coverage.values()), sample['reachable_executable_records'])
                    self.assertEqual(sum(v['translated_reachable_executable_records'] for v in coverage.values()), sample['translated_reachable_executable_records'])
                    self.assertEqual(sum(v['data_records'] for v in coverage.values()), sample['data_records'])
                    if not compiler:
                        continue
                    expected_compiled += result.stats['recovered_functions']
                    work = [0]
                    size = 0
                    for analysis in vm_analysis.analyse_tree(result.chunk):
                        if size >= 2 * 1024 * 1024 or work[0] >= 200000:
                            break
                        candidate = vm_reconstruction.reconstruct(analysis, work)
                        if not candidate.source and any(analysis.chunk.Instructions[pc].opname in ('CLOSURE', 'CLOSE') for pc in analysis.reachable):
                            candidate = vm_reconstruction.reconstruct(analysis, work, connect_closures=True)
                        size += len(candidate.source.encode('utf-8'))
                        if candidate.source:
                            output.write_text('return (' + candidate.source + ')\n', encoding='utf-8')
                            check = subprocess.run([compiler, '-p', str(output)], capture_output=True, timeout=10)
                            self.assertEqual(check.returncode, 0, f'{analysis.path}: {check.stderr.decode("utf-8", "replace")}')
                            compiled += 1
        if compiler:
            self.assertGreater(compiled, 0)
            self.assertEqual(compiled, expected_compiled)


if __name__ == '__main__':
    unittest.main()
