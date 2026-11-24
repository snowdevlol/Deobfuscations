"""Trusted generated Edited VM, with a local uncompressed byte-string payload."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / 'IronBrew2' / 'tests' / 'fixtures' / 'uncompressed'
ADAPTER = ROOT / 'IronBrew2' / 'bot_adapter.py'


class UncompressedPayloadTests(unittest.TestCase):
    def adapter(self, filename):
        return subprocess.run([sys.executable, '-B', str(ADAPTER), str(filename)],
                              capture_output=True, timeout=30)

    def test_mixed_literal_payload_produces_candidate(self):
        result = self.adapter(FIXTURES / 'edited.obfuscated.lua')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(b'print("total"', result.stdout)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to run trusted fixtures')
    def test_mixed_literal_candidate_matches_generated_vm_and_source(self):
        result = self.adapter(FIXTURES / 'edited.obfuscated.lua')
        self.assertEqual(result.returncode, 0, result.stderr)
        lua = os.environ['LUA51']
        with tempfile.TemporaryDirectory() as tmp:
            candidate = Path(tmp) / 'candidate.lua'
            candidate.write_bytes(result.stdout)
            def run(path):
                return subprocess.run([lua, str(path)], check=True, capture_output=True, timeout=10).stdout
            self.assertEqual(run(FIXTURES / 'source.lua'), run(FIXTURES / 'edited.obfuscated.lua'))
            self.assertEqual(run(FIXTURES / 'edited.obfuscated.lua'), run(candidate))

    def test_long_bracket_payload_is_not_misread_as_short_string(self):
        source = (FIXTURES / 'edited.obfuscated.lua').read_text()
        start = source.index("local ByteString='") + len("local ByteString=")
        end = source.index("'", start + 1)
        source = source[:start] + '[=[' + source[start + 1:end] + ']=]' + source[end + 1:]
        with tempfile.TemporaryDirectory() as tmp:
            filename = Path(tmp) / 'long.lua'
            filename.write_text(source)
            result = self.adapter(filename)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(result.stdout, b'')


if __name__ == '__main__':
    unittest.main()
