"""Exercise the CLI's generated header without executing an untrusted script."""
import contextlib
import io
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import decompile
import deobfuscate


class BrandingTest(unittest.TestCase):
    def test_cli_header_and_body(self):
        self.assertEqual(decompile.HEADER, '-- Arena Deobfuscation\n')
        self.assertEqual(decompile.HEADER, deobfuscate.HEADER)
        with tempfile.TemporaryDirectory() as folder:
            source, output = Path(folder) / 'input.lua', Path(folder) / 'out.lua'
            source.write_text('trusted test input', encoding='utf-8')
            with patch.object(sys, 'argv', ['deobfuscate.py', str(source), '-o', str(output), '--no-rename']), \
                 patch.object(decompile, 'decompile_source', return_value=('return 42\n', SimpleNamespace(warnings=[]))), \
                 contextlib.redirect_stdout(io.StringIO()):
                deobfuscate.main()
            self.assertEqual(output.read_text(), '-- Arena Deobfuscation\nreturn 42\n')


if __name__ == '__main__':
    unittest.main()
