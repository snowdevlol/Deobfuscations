"""Optional pinned public inputs, statically parsed only; no Lua is executed."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
MANIFEST = json.loads((Path(__file__).with_name('moonveil-v145-corpus.json')).read_text())


@unittest.skipUnless(os.environ.get('MOONVEIL_CORPUS'), 'set MOONVEIL_CORPUS to the pinned samples directory')
class CorpusTests(unittest.TestCase):
    def test_string_int_only_readers(self):
        from luauvmp.analyse import analyse
        from luauvmp import container, prelude
        cases = {'07065d68e5951680.lua': {0: 'string', 1: 'nil', 2: 'int'},
                 '0b18a9e42067eed6.lua': {1: 'nil', 3: 'string', 5: 'int'}}
        for name, expected in cases.items():
            with self.subTest(sample=name):
                source = Path(os.environ['MOONVEIL_CORPUS']) / name
                data = source.read_bytes()
                item = next(x for x in MANIFEST['files'] if x['name'] == name)
                self.assertEqual(hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest(), item['blob_sha1'])
                spec, report, normalized = analyse(data.decode('utf8', 'surrogateescape'))
                self.assertEqual(spec.const_types, expected)
                self.assertNotIn('constant type codes', report.unknown)
                blob = prelude.find_payload(normalized)
                packed = container.unpack(blob, prelude.payload_pipeline(normalized, blob) or ['base64', 'lzss'])
                _proto, used = container.parse(packed, spec)
                self.assertEqual(used, len(packed))

    def test_static_corpus(self):
        results = {'parsed': 0, 'rejected': 0}
        with tempfile.TemporaryDirectory() as tmp:
            for item in MANIFEST['files']:
                with self.subTest(sample=item['name']):
                    source = Path(os.environ['MOONVEIL_CORPUS']) / item['name']
                    data = source.read_bytes()
                    blob = hashlib.sha1(b'blob ' + str(len(data)).encode('ascii') + b'\0' + data).hexdigest()
                    self.assertEqual(blob, item['blob_sha1'])
                    target = Path(tmp) / item['name']
                    env = dict(os.environ, PYTHONPATH=str(ROOT), PYTHONDONTWRITEBYTECODE='1')
                    run = subprocess.run([sys.executable, '-m', 'luauvmp', 'deobf', str(source), '-o', str(target)],
                                         env=env, capture_output=True, timeout=30)
                    output = Path(str(target) + '.deobf.lua')
                    report = Path(str(target) + '.diagnostics.json')
                    if item['name'] in ('07065d68e5951680.lua', '0b18a9e42067eed6.lua'):
                        self.assertEqual(run.returncode, 0, run.stderr.decode('utf8', 'replace'))
                    if run.returncode:
                        results['rejected'] += 1
                        self.assertFalse(output.exists(), 'failed analysis must not leave output')
                    else:
                        results['parsed'] += 1
                        self.assertGreater(output.stat().st_size, 0)
                        stats = json.loads(report.read_text())
                        self.assertGreater(stats['instructions'], 0)
                        self.assertGreaterEqual(stats['instructions'], stats['unmapped'])
                        self.assertGreaterEqual(stats['unhandled_comments'], 0)
        self.assertGreater(results['parsed'], 0)
        print('MoonVeil corpus:', results)


if __name__ == '__main__':
    unittest.main()
