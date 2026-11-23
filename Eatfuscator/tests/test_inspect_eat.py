# SPDX-License-Identifier: AGPL-3.0-only
# Format and algorithms studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import random
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import zlib

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('inspect_eat', ROOT / 'inspect_eat.py')
eat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(eat)


def synthetic(loader, seed=1, compressed=None):
    """Independent minimal packer for the byte-level format, not a Lua program."""
    rng = random.Random(seed)
    alphabet = list(eat.ALPHABET)
    rng.shuffle(alphabet)
    comp = zlib.compressobj(wbits=-15)
    raw = compressed if compressed is not None else comp.compress(loader) + comp.flush()
    k1, k2 = rng.randrange(127) * 2 + 1, rng.randrange(256)
    encrypted = bytes((b + i * k1 + k2) & 255 for i, b in enumerate(raw))
    chars = bytearray()
    for i in range(0, len(encrypted), 4):
        n = int.from_bytes(encrypted[i:i+4].ljust(4, b'\0'), 'big')
        group = bytearray(5)
        for j in range(4, -1, -1):
            n, rem = divmod(n, 91)
            group[j] = alphabet[rem]
        chars.extend(group)
    alpha, payload = bytes(alphabet), b'EAT-' + chars
    def lit(value):
        for n in range(17):
            eq = b'=' * n
            if b']' + eq + b']' not in value and not value.endswith(b']' + eq):
                return b'[' + eq + b'[' + value + b']' + eq + b']'
        raise AssertionError('unexpected delimiter')
    return (b'local a=' + lit(alpha) + b' local b=' + lit(payload) +
            b' local size=' + str(len(raw)).encode() + b' ((x-(i*' + str(k1).encode() +
            b'+' + str(k2).encode() + b')%256)%256)')


class EnvelopeTests(unittest.TestCase):
    def test_real_upstream_samples_match_upstream_extractor_oracles(self):
        manifest = json.loads((ROOT / 'samples/manifest.json').read_text())
        self.assertEqual(len(manifest['samples']), 10)
        for row in manifest['samples']:
            with self.subTest(sample=row['file']):
                data = (ROOT / 'samples' / row['file']).read_bytes()
                loader, meta = eat.extract(data)
                self.assertEqual(hashlib.sha256(data).hexdigest(), row['artifact_sha256'])
                self.assertEqual(hashlib.sha256(loader).hexdigest(), row['loader_sha256'])
                self.assertEqual(len(loader), row['loader_bytes'])
                self.assertEqual(meta['classification'], 'unverified-extracted-loader')
                self.assertIn('not original source', meta['warning'])

    def test_independent_randomized_packer(self):
        rng = random.Random(82014)
        for seed in range(128):
            source = rng.randbytes(seed * 3)
            with self.subTest(seed=seed):
                got, _ = eat.extract(synthetic(source, seed))
                self.assertEqual(got, source)

    def test_matching_bytes_do_not_imply_authenticity(self):
        arbitrary = b'not a real loader'
        recovered, info = eat.extract(synthetic(arbitrary))
        self.assertEqual(recovered, arbitrary)
        self.assertEqual(info['classification'], 'unverified-extracted-loader')

    def test_ambiguous_and_invalid_inputs_fail(self):
        good = synthetic(b'hello' * 100)
        samples = [b'', b'-- Protected By Eatfuscator', good + b' local again=[[EAT-abc]]',
                   good.replace(b' local size=', b' local size=9', 1),
                   good.replace(b'%256)%256)', b'%255)%256)', 1),
                   good.replace(b'EAT-', b'EAT-\\', 1),
                   b'local z=[=[EAT-unterminated', b'x' * (eat.MAX_INPUT + 1),
                   synthetic(b'ignored', compressed=b'\x00'),
                   synthetic(b'ignored', compressed=zlib.compress(b'test') + b'extra')]
        for value in samples:
            with self.subTest(prefix=value[:30]):
                with self.assertRaises(eat.InvalidEnvelope):
                    eat.extract(value)

    def test_reject_incomplete_and_trailing_raw_deflate(self):
        c = zlib.compressobj(wbits=-15)
        comp = c.compress(b'known output') + c.flush()
        for raw in (comp[:-1], comp + b'garbage'):
            with self.assertRaises(eat.InvalidEnvelope):
                eat.extract(synthetic(b'', compressed=raw))

    def test_reject_expansion_limit(self):
        artifact = synthetic(b'A' * 20000)
        with patch.object(eat, 'MAX_LOADER', 1000):
            with self.assertRaisesRegex(eat.InvalidEnvelope, 'limit'):
                eat.extract(artifact)

    def test_cli_atomic_output_and_same_path_guard(self):
        with tempfile.TemporaryDirectory() as d:
            src, out = Path(d) / 'input', Path(d) / 'loader'
            src.write_bytes(synthetic(b'return 123'))
            p = subprocess.run([sys.executable, str(ROOT / 'inspect_eat.py'), str(src), '-o', str(out)], capture_output=True)
            self.assertEqual(p.returncode, 0, p.stderr)
            self.assertEqual(out.read_bytes(), b'return 123')
            self.assertEqual(json.loads(p.stdout)['loader_bytes'], 10)
            before = src.read_bytes()
            p = subprocess.run([sys.executable, str(ROOT / 'inspect_eat.py'), str(src), '-o', str(src)], capture_output=True)
            self.assertNotEqual(p.returncode, 0)
            self.assertEqual(src.read_bytes(), before)
            src.write_bytes(b'bad')
            p = subprocess.run([sys.executable, str(ROOT / 'inspect_eat.py'), str(src), '-o', str(out)], capture_output=True)
            self.assertNotEqual(p.returncode, 0)
            self.assertEqual(out.read_bytes(), b'return 123')

    @unittest.skipUnless(os.environ.get('EAT_UPSTREAM'), 'set EAT_UPSTREAM to the pinned upstream checkout')
    def test_fresh_upstream_builds_match_in_memory_loader(self):
        upstream = Path(os.environ['EAT_UPSTREAM']).resolve()
        revision = subprocess.check_output(['git', '-C', str(upstream), 'rev-parse', 'HEAD'], text=True).strip()
        self.assertEqual(revision, '06e542b4e01e40c21dbb49f2ac9e062359664f0b')
        script = '''const fs=require('fs'),path=require('path');
const dir=process.argv[1],out=process.argv[2];
const {obfuscate}=require(path.join(dir,'src/Core/obfuscate'));
const {loaderText}=require(path.join(dir,'src/Envelope/wrap'));
for(const seed of [3,42,2026]) {
 const a=obfuscate('local x=42; return x+1', {seed,compileGuard:false});
 fs.writeFileSync(path.join(out,seed+'.lua'),a);
 fs.writeFileSync(path.join(out,seed+'.loader'),Buffer.from(loaderText(),'latin1'));
}'''
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(['node', '-e', script, str(upstream), tmp], check=True, timeout=120)
            for seed in (3, 42, 2026):
                actual, _ = eat.extract((Path(tmp) / f'{seed}.lua').read_bytes())
                self.assertEqual(actual, (Path(tmp) / f'{seed}.loader').read_bytes())


if __name__ == '__main__':
    unittest.main()
