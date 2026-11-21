"""Integration regression for the partial-lift execution barrier."""
from contextlib import redirect_stdout
import io
from pathlib import Path
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import decompile


class DecompileSafetyTests(unittest.TestCase):
    def test_cleanup_success_keeps_the_runtime_stop_barrier(self):
        lifted = (
            decompile.BANNER
            + 'prototype_0 = function(...) end\n'
            + '-- UNRESOLVED entry, call bindings, guard behavior and 0 lifted operations.\n'
            + 'prototype_0(...)\n'
        )
        with tempfile.TemporaryDirectory(prefix='exfuscator-safety-') as tmp:
            root = Path(tmp)
            source = root / 'input.lua'
            output = root / 'output.lua'
            source.write_text('stub input', encoding='utf8')
            with patch.object(decompile, 'decode', return_value=SimpleNamespace(prototypes=[object()])), \
                    patch.object(decompile, 'lift', return_value=(lifted, 0)):
                stdout = io.StringIO()
                with redirect_stdout(stdout):
                    decompile.main([str(source), '-o', str(output)])

            candidate = output.read_text(encoding='utf8')
            self.assertIn('error("UNRESOLVED: runtime guards and environment have not been recovered")', candidate)
            self.assertIn('prototype_0 = function', candidate)
            self.assertIn('CLEANUP_STATUS=applied', stdout.getvalue())

    def test_cleanup_failure_retains_raw_candidate_and_stop(self):
        lifted = (decompile.BANNER + 'prototype_0 = function(...) end\n'
                  + '-- UNRESOLVED entry\nprototype_0(...)\n')
        with tempfile.TemporaryDirectory(prefix='exfuscator-fallback-') as tmp:
            source, output = Path(tmp) / 'input.lua', Path(tmp) / 'output.lua'
            source.write_text('stub input', encoding='utf8')
            stdout = io.StringIO()
            with patch.object(decompile, 'decode', return_value=SimpleNamespace(prototypes=[object()])), \
                    patch.object(decompile, 'lift', return_value=(lifted, 0)), \
                    patch.object(decompile, 'cleanup', side_effect=ValueError('synthetic failure')), \
                    redirect_stdout(stdout):
                decompile.main([str(source), '-o', str(output)])
            self.assertEqual(output.read_text(encoding='utf8'), lifted)
            self.assertIn('error("UNRESOLVED: runtime guards and environment have not been recovered")', lifted)
            self.assertIn('CLEANUP_STATUS=failed;REASON=synthetic failure', stdout.getvalue())


if __name__ == '__main__':
    unittest.main()
