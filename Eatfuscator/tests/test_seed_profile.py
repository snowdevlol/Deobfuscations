# SPDX-License-Identifier: AGPL-3.0-only
# Format and algorithms studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
import json
import hashlib
import struct
import os
from pathlib import Path
import random
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import inspect_eat
import inner_image
import seed_profile


class SeedProfileTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = json.loads((ROOT / 'samples/manifest.json').read_text())

    def test_ten_sample_seed_keys_and_opcode_maps_match_upstream(self):
        for sample in self.manifest['samples']:
            with self.subTest(sample=sample['file']):
                loader, _ = inspect_eat.extract((ROOT / 'samples' / sample['file']).read_bytes())
                vals = inner_image.constants(loader)
                seed_profile.check_seed(sample['seed'], vals)
                self.assertEqual(seed_profile.opcode_map(sample['seed']), sample['oracle_vm_opcode_map'])
                with self.assertRaises(inner_image.InvalidImage):
                    seed_profile.check_seed((sample['seed'] + 1) % 2**32, vals)
                for field in (11, 12, 24, 25, 27, 34):
                    mutated = vals[:]
                    mutated[field] ^= 1
                    with self.assertRaises(inner_image.InvalidImage):
                        seed_profile.check_seed(sample['seed'], mutated)

    def test_all_sample_cli_instructions_match_recorded_upstream_words(self):
        for sample in self.manifest['samples']:
            with self.subTest(sample=sample['file']):
                path = ROOT / 'samples' / sample['file']
                layout = sample['oracle_field_layout']
                p = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(path),
                                    '--seed', str(sample['seed']), '--layout', ','.join(map(str, layout))],
                                   text=True, capture_output=True)
                self.assertEqual(p.returncode, 0, p.stderr)
                result = json.loads(p.stdout)
                reverse = {value: name for name, value in sample['oracle_vm_opcode_map'].items()}
                self.assertEqual(len(result['structure']['prototypes']), len(sample['prototypes']))
                for proto, reference in zip(result['structure']['prototypes'], sample['prototypes']):
                    words = [int(word, 16) for word in proto['assumed_raw_words']]
                    digest = hashlib.sha256(b''.join(struct.pack('<I', word) for word in words)).hexdigest()
                    self.assertEqual(digest, reference['raw_words_sha256'])
                    self.assertEqual(len(words), len(proto['instruction_candidates']))
                    for pos, (word, item) in enumerate(zip(words, proto['instruction_candidates']), 1):
                        op, a, b, c = [(word >> (shift*8)) & 255 for shift in layout]
                        self.assertEqual(item, {'position':pos, 'word':f'{word:08x}', 'opcode':op,
                            'candidate_name':reverse.get(op), 'a':a, 'b':b, 'c':c,
                            'combined_signed_d':b+c*256-32768})

    def test_listing_preserves_unknown_ops_and_literal_bytes(self):
        mapping = seed_profile.opcode_map(42)
        reverse = {code: name for name, code in mapping.items()}
        unknown = next(x for x in range(256) if x not in reverse)
        # For layout op,a,b,c = byte positions 1,2,3,0.
        words = [(7 << 8) | (12 << 16) | (13 << 24) | 128,
                 (unknown << 8) | (4 << 16) | (5 << 24) | 6]
        first, second = seed_profile.candidate_listing(words, [1, 2, 3, 0], reverse)
        self.assertEqual((first['opcode'], first['a'], first['b'], first['c']), (7, 12, 13, 128))
        self.assertEqual(first['candidate_name'], reverse.get(7))
        self.assertEqual(first['combined_signed_d'], 13)
        self.assertIsNone(second['candidate_name'])
        self.assertEqual(second['opcode'], unknown)

    def test_cli_seed_requires_matching_keys_and_explicit_layout(self):
        sample = next(s for s in self.manifest['samples'] if s['file'] == 'sample_escapes.lua')
        input_path = ROOT / 'samples' / sample['file']
        base = [sys.executable, str(ROOT / 'inner_image.py'), str(input_path)]
        p = subprocess.run(base + ['--seed', str(sample['seed']), '--layout', '1,2,3,0', '--constants'], text=True, capture_output=True)
        self.assertEqual(p.returncode, 0, p.stderr)
        result = json.loads(p.stdout)
        self.assertEqual(result['seed_analysis']['classification'], 'unverified-seed-derived-instructions')
        self.assertIn('does not authenticate', result['seed_analysis']['warning'])
        instructions = result['structure']['prototypes'][0]['instruction_candidates']
        self.assertTrue(any(i['candidate_name'] == 'LOADK' for i in instructions))
        self.assertTrue(any('candidate_base64' in c for c in result['structure']['prototypes'][0]['constants']))
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / 'out.bin'
            out.write_bytes(b'keep')
            for args in (['--seed', str(sample['seed'])],
                         ['--seed', str(sample['seed'] + 1), '--layout', '1,2,3,0'],
                         ['--seed', '-1', '--layout', '1,2,3,0'],
                         ['--seed', '4294967296', '--layout', '1,2,3,0'],
                         ['--seed', '999999999999999999999999', '--layout', '1,2,3,0'],
                         ['--seed', str(sample['seed']), '--layout', '0,0,1,2']):
                p = subprocess.run(base + args + ['-o', str(out)], capture_output=True)
                self.assertNotEqual(p.returncode, 0, args)
                self.assertEqual(out.read_bytes(), b'keep')

    @unittest.skipUnless(os.environ.get('EAT_UPSTREAM'), 'set EAT_UPSTREAM to the pinned upstream checkout')
    def test_seed_stream_and_opcode_maps_against_upstream(self):
        upstream = Path(os.environ['EAT_UPSTREAM']).resolve()
        revision = subprocess.check_output(['git', '-C', str(upstream), 'rev-parse', 'HEAD'], text=True).strip()
        self.assertEqual(revision, self.manifest['upstream_commit'])
        rng = random.Random(715907)
        seeds = [0, 1, 2**32-1] + [rng.randrange(2**32) for _ in range(253)]
        js = '''const fs=require('fs'),path=require('path');
const root=process.argv[1];
const {createKeyring}=require(path.join(root,'src/Core/rng'));
const {opmapForSeed,storageSeedFor}=require(path.join(root,'src/Envelope/wrap'));
const seeds=JSON.parse(fs.readFileSync(0,'utf8'));
console.log(JSON.stringify(seeds.map(seed=>{const ring=createKeyring(seed);
 return {params:{payload_key:ring.k0,string_key:ring.k1,context_key:ring.k2,
 code_salt:ring.b.word()%16777216,string_salt:ring.b.word()%16777216,
 storage_seed:storageSeedFor(seed)%16777216},map:opmapForSeed(seed)};})));'''
        p = subprocess.run(['node', '-e', js, str(upstream)], input=json.dumps(seeds), text=True, capture_output=True, check=True, timeout=30)
        for seed, expected in zip(seeds, json.loads(p.stdout)):
            self.assertEqual(seed_profile.seed_parameters(seed), expected['params'], seed)
            self.assertEqual(seed_profile.opcode_map(seed), expected['map'], seed)


if __name__ == '__main__':
    unittest.main()
