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

    def test_opt_in_review_protocol_is_bounded_and_does_not_copy_warning_text(self):
        with tempfile.TemporaryDirectory() as folder:
            source, output = Path(folder) / 'input.lua', Path(folder) / 'out.lua'
            source.write_text('trusted synthetic input', encoding='utf-8')
            for warnings, expected in [([], 'ok'), (['private @everyone warning'], 'warning')]:
                stdout = io.StringIO()
                with patch.object(sys, 'argv', ['deobfuscate.py', str(source), '-o', str(output), '--no-rename', '--report-review']), \
                     patch.object(decompile, 'decompile_source', return_value=('return 42\n', SimpleNamespace(warnings=warnings))), \
                     contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(io.StringIO()):
                    deobfuscate.main()
                self.assertIn('RBXLOL_REVIEW_V1:' + expected, stdout.getvalue())
                self.assertNotIn('private @everyone', stdout.getvalue())


if __name__ == '__main__':
    unittest.main()
