"""Optional, hash-pinned real sample regression; never runs Lua."""
import hashlib
import json
import os
import subprocess
import unittest
from pathlib import Path

from inline_vm_147 import inline_vm
from unpack_147 import extract_parts

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent


class RealInlineTests(unittest.TestCase):
    def test_pinned_two_stream_samples(self):
        small = os.environ.get('LURAPH_SAMPLE_DIR')
        large = os.environ.get('LURAPH_REAL_SAMPLE_DIR')
        if not small or not large:
            self.skipTest('set both LURAPH_SAMPLE_DIR and LURAPH_REAL_SAMPLE_DIR')
        manifests = [json.loads((ROOT / name).read_text()) for name in
                     ('corpus-manifest.json', 'real-large-corpus.json')]
        small_names = ['071ece4a4f154e4a.lua', '59df62dcfd851ab8.lua',
                       'b4c2f23acc55c062.lua', '28510f8fae914853.lua']
        large_names = ['cf2a61284ff5c85b.lua', '5f800855954c8458.lua',
                       '8c7924e61ccebd80.lua', 'a27488578e92a4a0.lua',
                       'fdc0e98d5f7b3121.lua', 'ea267bb2b7df8bdb.lua',
                       '6e5d76f7bb7fd31f.lua', '6ee6bdb96f23e47b.lua',
                       '33ce765afaab6d34.lua', 'ba557c6bf499444e.lua',
                       'f5dd8ca120212581.lua', '033c04faccea08b2.lua',
                       '46532a1c22ae1572.lua', '6fc4959814e5f2be.lua',
                       '6c0198df091d53c7.lua', '38a8df5e16a097d7.lua',
                       'cdbb16ff96992e59.lua']
        for filename in small_names + large_names:
            with self.subTest(filename=filename):
                manifest, folder = (manifests[0], small) if filename in small_names else (manifests[1], large)
                item = next(x for x in manifest['samples'] if x['file'] == filename)
                source = (Path(folder) / filename).read_bytes()
                self.assertEqual(hashlib.sha256(source).hexdigest(), item.get('input_sha256', item.get('sha256')))
                vm, data, mode = extract_parts(source)
                self.assertEqual(mode, 'partial_vm')
                output = inline_vm(source)
                # The original compressed data and source remain present;
                # only one invocation is replaced by the exact VM source.
                self.assertIn(vm, output)
                self.assertEqual(extract_parts(output), (vm, data, mode))
                def parse(value):
                    return subprocess.run(['node', str(REPO / 'DiscordBot/src/luraph-layout-check.js')],
                                          input=value, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30)
                original_check, output_check = parse(source), parse(output)
                # The pinned cdbb sample has a stray final `end`, so neither
                # version parses. Inlining must not silently make it valid.
                expected = 2 if filename == 'cdbb16ff96992e59.lua' else 0
                self.assertEqual(original_check.returncode, expected, original_check.stderr)
                self.assertEqual(output_check.returncode, expected, output_check.stderr)


if __name__ == '__main__':
    unittest.main()
