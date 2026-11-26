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
        names = ['071ece4a4f154e4a.lua', '6e5d76f7bb7fd31f.lua',
                 '6ee6bdb96f23e47b.lua', '6fc4959814e5f2be.lua', '6c0198df091d53c7.lua']
        for filename in names:
            with self.subTest(filename=filename):
                manifest, folder = (manifests[0], small) if filename == names[0] else (manifests[1], large)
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
                check = subprocess.run(['node', str(REPO / 'DiscordBot/src/luraph-layout-check.js')],
                                       input=output, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30)
                self.assertEqual((check.returncode, check.stdout), (0, b'OK\n'), check.stderr)


if __name__ == '__main__':
    unittest.main()
