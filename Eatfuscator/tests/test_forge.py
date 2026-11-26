# SPDX-License-Identifier: AGPL-3.0-only
# Format and algorithms studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
import hashlib
import json
import os
import random
from itertools import permutations
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import forge
import image_structure
import inner_image
import inspect_eat
import word_fields


def word_hash(words):
    return hashlib.sha256(b''.join(struct.pack('<I', word) for word in words)).hexdigest()


def artificial(mad_operand):
    # Restricted synthetic forge-only record; deliberately not Lua or a VM program.
    head, pairs, lit, high, mad, add, swap, store = 1, 2, 3, 4, 5, 6, 7, 8
    pack = lambda op, v: (v << 8) | op
    tokens = [pack(head, 1), 0, pack(pairs, 2), 3, 7, 5, 11,
              pack(lit, 123), pack(high, 1), pack(mad, mad_operand),
              pack(add, 123456), pack(swap, 0), pack(store, 0)]
    tokens[1] = len(tokens)
    body = b''.join(struct.pack('<I', x) for x in tokens) + struct.pack('<I', 0)
    descriptor = {'forge_offset': 0, 'forge_token_count': len(tokens), 'instruction_words': 1,
                  'forge_pair_count': 2, 'stored_code_digest': 0}
    return body, [descriptor]


class ForgeTests(unittest.TestCase):
    def test_ten_sample_maps_and_both_word_layers_match_upstream_oracles(self):
        manifest = json.loads((ROOT / 'samples/manifest.json').read_text())
        for sample in manifest['samples']:
            with self.subTest(sample=sample['file']):
                loader, _ = inspect_eat.extract((ROOT / 'samples' / sample['file']).read_bytes())
                vals = inner_image.constants(loader)
                image, _ = inner_image.extract_image(loader)
                report = image_structure.inspect_structure(image, vals[30], vals[31])
                programs, tags, sealed = forge.infer_and_recover(image, report['prototypes'])
                masked = forge.open_masked(programs, sealed, (vals[12], vals[25], vals[24]))
                self.assertEqual(tags, sample['forge_map'])
                raw = word_fields.unmask(masked, (vals[12], vals[25], vals[24]), sample['oracle_field_layout'])
                self.assertEqual(len(programs), len(sample['prototypes']))
                for i, expected in enumerate(sample['prototypes']):
                    self.assertEqual(word_hash(sealed[i]), expected['sealed_words_sha256'])
                    self.assertEqual(word_hash(masked[i]), expected['masked_words_sha256'])
                    self.assertEqual(word_hash(raw[i]), expected['raw_words_sha256'])
                    self.assertEqual(programs[i]['stamp'], expected['stamp'])

    def test_forge_literal_tampering_rejected_across_all_samples(self):
        manifest = json.loads((ROOT / 'samples/manifest.json').read_text())
        for sample in manifest['samples']:
            with self.subTest(sample=sample['file']):
                loader, _ = inspect_eat.extract((ROOT / 'samples' / sample['file']).read_bytes())
                vals = inner_image.constants(loader)
                image, _ = inner_image.extract_image(loader)
                report = image_structure.inspect_structure(image, vals[30], vals[31])
                programs, _, _ = forge.infer_and_recover(image, report['prototypes'])
                index = next(i for i, p in enumerate(programs) if p['words'])
                offset = report['prototypes'][index]['forge_offset'] + 4 * programs[index]['base']
                corrupt = bytearray(image)
                corrupt[offset + 1] ^= 1  # Change a literal operand, not the opcode.
                with self.assertRaises(inner_image.InvalidImage):
                    altered, _, sealed = forge.infer_and_recover(bytes(corrupt), report['prototypes'])
                    forge.open_masked(altered, sealed, (vals[12], vals[25], vals[24]))

    def test_unique_inference_and_ambiguous_inference_fails_closed(self):
        image, descriptors = artificial(1)
        _, tags, words = forge.infer_and_recover(image, descriptors)
        self.assertEqual(tags, {'HEAD': 1, 'PAIRS': 2, 'LIT': 3, 'LIT_HI': 4,
                                'MAD': 5, 'ADD': 6, 'SWAP': 7, 'STORE': 8})
        pre = ((1 << 24) + 123) * 5 + 11 + 123456
        pre %= 1 << 32
        self.assertEqual(words, [[(pre % 65536)*65536 + pre//65536]])
        image, descriptors = artificial(0)
        with self.assertRaisesRegex(inner_image.InvalidImage, 'ambiguous'):
            forge.infer_and_recover(image, descriptors)

    def test_legacy_fixed_tag_recipe_and_digest_reject_mutation(self):
        path = ROOT / 'Samples/v0.29.0/hello.obfuscated.lua'
        loader, _ = inspect_eat.extract(path.read_bytes())
        vals = inner_image.constants(loader)
        image, _ = inner_image.extract_image(loader)
        report = image_structure.inspect_structure(image, vals[30], vals[31])
        programs, tags, sealed = forge.infer_and_recover(image, report['prototypes'])
        self.assertTrue(forge.is_fixed_legacy(programs, tags))
        keys = (vals[12], vals[25], vals[24])
        masked = forge.open_masked(programs, sealed, keys, legacy_layout=[1, 2, 3, 0])
        raw = word_fields.unmask_legacy(masked, keys, [1, 2, 3, 0])
        dump = json.loads((ROOT/'Samples/v0.29.0/hello.dump.json').read_text())
        self.assertEqual(raw[0], dump['proto']['code'])
        bad = [words[:] for words in sealed]
        bad[0][0] ^= 1
        with self.assertRaisesRegex(inner_image.InvalidImage, 'digest mismatch'):
            forge.open_masked(programs, bad, keys, legacy_layout=[1, 2, 3, 0])
        corrupt = bytearray(image)
        off = report['prototypes'][0]['forge_offset'] + 4 * (programs[0]['base'] + 2)
        corrupt[off+1] ^= 1  # Change the first MAD pair index.
        with self.assertRaises(inner_image.InvalidImage):
            forge.infer_and_recover(bytes(corrupt), report['prototypes'])
        self.assertFalse(forge.is_fixed_legacy(programs, {**tags, 'ADD': 99}))

    @unittest.skipUnless(os.environ.get('EAT_UPSTREAM_029'), 'set EAT_UPSTREAM_029 to the pinned 0.29 checkout')
    def test_legacy_unmask_all_layouts_against_upstream(self):
        upstream = Path(os.environ['EAT_UPSTREAM_029']).resolve()
        revision = subprocess.check_output(['git', '-C', str(upstream), 'rev-parse', 'HEAD'], text=True).strip()
        self.assertEqual(revision, '0d030f89876f7df6242fd4ea23923195a7cb2307')
        rng = random.Random(843112)
        cases = [{'layout': layout, 'keys': [rng.randrange(2**32), rng.randrange(2**32), rng.randrange(2**24)],
                  'words': [rng.randrange(2**32) for _ in range(10)]} for layout in permutations(range(4))]
        js = """const fs=require('fs'),path=require('path');
const C=require(path.join(process.argv[1],'src/Vm/Image/cipher'));
const O=require(path.join(process.argv[1],'src/Vm/Image/opcodes'));
const cases=JSON.parse(fs.readFileSync(0,'utf8'));
console.log(JSON.stringify(cases.map(({layout,keys,words})=>{
 O.setLayout(layout);const [k1,k2,salt]=keys,box=C.buildBox({k1,k2,salt});
 return words.map(w=>O.setField(w,'op',O.fieldOf(w,'op')+C.opcodeFlip(box,1)));
})));"""
        result = subprocess.run(['node', '-e', js, str(upstream)], input=json.dumps(cases), text=True,
                                capture_output=True, check=True, timeout=30)
        for case, masked in zip(cases, json.loads(result.stdout)):
            self.assertEqual(word_fields.unmask_legacy([masked], case['keys'], case['layout']), [case['words']])

    def test_explicit_layout_is_never_silently_guessed(self):
        loader, _ = inspect_eat.extract((ROOT / 'samples/sample_escapes.lua').read_bytes())
        vals = inner_image.constants(loader)
        image, _ = inner_image.extract_image(loader)
        report = image_structure.inspect_structure(image, vals[30], vals[31])
        programs, _, sealed = forge.infer_and_recover(image, report['prototypes'])
        keys = (vals[12], vals[25], vals[24])
        masked = forge.open_masked(programs, sealed, keys)
        correct = word_fields.unmask(masked, keys, [1, 2, 3, 0])
        wrong = word_fields.unmask(masked, keys, [0, 1, 2, 3])
        self.assertNotEqual(correct, wrong)  # Both layouts are syntactically valid.
        for bad in ([0, 0, 1, 2], [0, 1, 2, 4], [0, 1, 2]):
            with self.assertRaises(inner_image.InvalidImage):
                word_fields.unmask(masked, keys, bad)

    @unittest.skipUnless(os.environ.get('EAT_UPSTREAM'), 'set EAT_UPSTREAM to the pinned upstream checkout')
    def test_all_field_layouts_against_upstream_randomized_masks(self):
        upstream = Path(os.environ['EAT_UPSTREAM']).resolve()
        manifest = json.loads((ROOT / 'samples/manifest.json').read_text())
        revision = subprocess.check_output(['git', '-C', str(upstream), 'rev-parse', 'HEAD'], text=True).strip()
        self.assertEqual(revision, manifest['upstream_commit'])
        rng = random.Random(843112)
        cases = []
        for layout in permutations(range(4)):
            for _ in range(10):
                cases.append({'layout': layout, 'keys': [rng.randrange(2**32), rng.randrange(2**32), rng.randrange(2**24)],
                              'words': [rng.randrange(2**32) for _ in range(rng.randrange(1, 12))]})
        js = """const fs=require('fs'),path=require('path');
const C=require(path.join(process.argv[1],'src/Vm/Image/cipher'));
const O=require(path.join(process.argv[1],'src/Vm/Image/opcodes'));
const cases=JSON.parse(fs.readFileSync(0,'utf8'));
console.log(JSON.stringify(cases.map(({layout,keys,words})=>{
 O.setLayout(layout);const [k1,k2,salt]=keys,box=C.buildBox({k1,k2,salt});
 return words.map((w,i)=>C.maskOperands(O.setField(w,'op',O.fieldOf(w,'op')+C.opcodeFlip(box,1,i+1)),box,1,i+1));
})));"""
        p = subprocess.run(['node', '-e', js, str(upstream)], input=json.dumps(cases), text=True, capture_output=True, check=True, timeout=30)
        for case, masked in zip(cases, json.loads(p.stdout)):
            self.assertEqual(word_fields.unmask([masked], case['keys'], case['layout']), [case['words']])

    def test_mutation_bad_digest_and_short_counts_are_rejected(self):
        path = ROOT / 'samples/sample_escapes.lua'
        loader, _ = inspect_eat.extract(path.read_bytes())
        vals = inner_image.constants(loader)
        image, _ = inner_image.extract_image(loader)
        report = image_structure.inspect_structure(image, vals[30], vals[31])
        programs, tags, sealed = forge.infer_and_recover(image, report['prototypes'])
        bad = [row[:] for row in sealed]
        bad[0][0] ^= 1
        with self.assertRaisesRegex(inner_image.InvalidImage, 'digest mismatch'):
            forge.open_masked(programs, bad, (vals[12], vals[25], vals[24]))
        with self.assertRaisesRegex(inner_image.InvalidImage, 'count mismatch'):
            forge.open_masked(programs, sealed[:-1], (vals[12], vals[25], vals[24]))
        last = report['prototypes'][-1]
        cut = last['forge_offset'] + last['forge_token_count'] * 4 + 3
        with self.assertRaises(inner_image.InvalidImage):
            forge.infer_and_recover(image[:cut], report['prototypes'])
        # Changing the output stamp in an untrusted descriptor must not be trusted.
        report['prototypes'][0]['stored_code_digest'] ^= 1
        with self.assertRaisesRegex(inner_image.InvalidImage, 'descriptor mismatch'):
            forge.infer_and_recover(image, report['prototypes'])

    def test_cli_exposes_masked_words_only_on_explicit_request(self):
        artifact = ROOT / 'samples/sample_escapes.lua'
        p = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(artifact), '--words'], capture_output=True, text=True)
        self.assertEqual(p.returncode, 0, p.stderr)
        result = json.loads(p.stdout)
        self.assertEqual(result['forge']['classification'], 'unverified-inferred-forge-map')
        row = result['structure']['prototypes'][0]
        self.assertEqual(len(row['sealed_words']), row['instruction_words'])
        self.assertEqual(len(row['position_masked_words']), row['instruction_words'])
        self.assertIn('field layout/opcodes are unknown', result['forge']['warning'])
        p = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(artifact), '--layout', '1,2,3,0'], capture_output=True, text=True)
        self.assertEqual(p.returncode, 0, p.stderr)
        assumed = json.loads(p.stdout)
        self.assertIn('not verified', assumed['forge']['layout_warning'])
        self.assertEqual(len(assumed['structure']['prototypes'][0]['assumed_raw_words']), row['instruction_words'])
        p = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(artifact), '--layout', '0,0,1,2'], capture_output=True, text=True)
        self.assertNotEqual(p.returncode, 0)
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp) / 'out.bin'
            dest.write_bytes(b'existing')
            p = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(ROOT / 'README.md'), '--words', '-o', str(dest)], capture_output=True)
            self.assertNotEqual(p.returncode, 0)
            self.assertEqual(dest.read_bytes(), b'existing')


if __name__ == '__main__':
    unittest.main()
