# SPDX-License-Identifier: AGPL-3.0-only
# Control-flow rules studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import candidate_flow
import inner_image


def ins(pc, name, d=0, c=0):
    return {'position': pc, 'candidate_name': name, 'combined_signed_d': d, 'c': c}


class CandidateFlowTests(unittest.TestCase):
    def test_branch_skip_terminal_and_unknown_frontier(self):
        code = [ins(1, 'JMP', 2), ins(2, 'RETURN'), ins(3, 'MOVE'), ins(4, 'EQ'),
                ins(5, 'RETURN'), ins(6, None), ins(7, 'TAILCALL')]
        report = candidate_flow.analyze(code)
        self.assertEqual(report['classification'], 'unverified-candidate-normal-flow')
        self.assertEqual(report['visited_from_entry'], [1, 4, 5, 6])
        self.assertEqual(report['unknown_frontier'], [6])
        self.assertEqual(report['nodes'][0]['successors'], [{'target':4,'kind':'branch','in_range':True}])
        self.assertEqual(report['nodes'][3]['successors'], [{'target':5,'kind':'fallthrough','in_range':True},
                                                            {'target':6,'kind':'skip','in_range':True}])
        self.assertEqual(report['nodes'][4]['status'], 'terminal')
        self.assertEqual(report['nodes'][5]['status'], 'unknown-opcode')
        self.assertIn('not proven unreachable', report['warning'])

    def test_every_control_family_and_boundaries(self):
        skip = ('TEST', 'TESTSET', 'EQ', 'NE', 'LT', 'LE', 'GT', 'GE')
        for op in skip:
            r = candidate_flow.analyze([ins(1, op), ins(2, 'RETURN'), ins(3, 'RETURN')])
            self.assertEqual([x['target'] for x in r['nodes'][0]['successors']], [2, 3], op)
        for op in ('FORPREP', 'FORLOOP', 'TFORLOOP'):
            r = candidate_flow.analyze([ins(1, op, 1), ins(2, 'RETURN'), ins(3, 'RETURN')])
            self.assertEqual([x['target'] for x in r['nodes'][0]['successors']], [2, 3], op)
        for op in ('JMP', 'TFORPREP'):
            r = candidate_flow.analyze([ins(1, op, 1), ins(2, 'RETURN'), ins(3, 'RETURN')])
            self.assertEqual([x['target'] for x in r['nodes'][0]['successors']], [3], op)
        for c, target in ((0,2), (1,3), (255,3)):
            r = candidate_flow.analyze([ins(1, 'LOADBOOL', c=c), ins(2, 'RETURN'), ins(3, 'RETURN')])
            self.assertEqual(r['nodes'][0]['successors'][0]['target'], target)
        r = candidate_flow.analyze([ins(1, 'JMP', -2)])
        self.assertEqual(r['out_of_range_from_visited'], 1)
        self.assertEqual(r['nodes'][0]['successors'][0]['target'], 0)
        self.assertFalse(r['nodes'][0]['successors'][0]['in_range'])
        self.assertEqual(candidate_flow.analyze([])['entry'], None)
        with self.assertRaises(inner_image.InvalidImage):
            candidate_flow.analyze([ins(2, 'MOVE')])
        with self.assertRaises(inner_image.InvalidImage):
            candidate_flow.analyze([ins(1, 'MOVE')] * (candidate_flow.MAX_NODES+1))

    def test_cli_requires_hints_and_preserves_existing_output_on_error(self):
        path = ROOT / 'samples/sample_escapes.lua'
        base = [sys.executable, str(ROOT / 'inner_image.py'), str(path)]
        p = subprocess.run(base + ['--cfg', '--seed', '2363405184', '--layout', '1,2,3,0'], capture_output=True, text=True)
        self.assertEqual(p.returncode, 0, p.stderr)
        graph = json.loads(p.stdout)['structure']['prototypes'][0]['candidate_control_flow']
        self.assertEqual(graph['nodes'][0]['successors'][0]['target'], 77)
        self.assertIn(77, graph['visited_from_entry'])
        self.assertIn('does not model exceptions', graph['warning'])
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'out.bin'
            out.write_bytes(b'keep')
            for args in (['--cfg'], ['--cfg', '--seed', '2363405184']):
                p = subprocess.run(base + args + ['-o', str(out)], capture_output=True)
                self.assertNotEqual(p.returncode, 0)
                self.assertEqual(out.read_bytes(), b'keep')


if __name__ == '__main__':
    unittest.main()
