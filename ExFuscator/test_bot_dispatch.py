"""Static dispatch regressions; these tests never execute the Lua input."""
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import bot_dispatch


class BotDispatchTests(unittest.TestCase):
    def test_partial_lift_goes_to_cleanup_with_flags(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'input.lua'
            source.write_text('prototype_0 = function() return 1 end\n', encoding='utf8')
            args = [str(source), '-o', str(Path(directory) / 'out.lua'), '--no-format', '--report']
            with patch('cleanup.main') as cleaner, patch('decompile.main') as decompiler:
                stream = StringIO()
                with redirect_stdout(stream):
                    bot_dispatch.main(args)
            cleaner.assert_called_once_with(args + ['--no-decoy', '--no-resolve', '--no-upvalues', '--no-barrier', '--no-entry', '--no-deadcode'])
            decompiler.assert_not_called()
            self.assertIn('EXF_INPUT=partial', stream.getvalue())
            self.assertIn('CLEANUP_STATUS=applied', stream.getvalue())

    def test_non_lift_routes_to_vm_analyzer_with_flags(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'input.lua'
            source.write_text('return "EXF1"\n', encoding='utf8')
            args = [str(source), '-o', str(Path(directory) / 'out.lua'), '--no-format']
            with patch('cleanup.main') as cleaner, patch('decompile.main') as decompiler:
                stream = StringIO()
                with redirect_stdout(stream):
                    bot_dispatch.main(args)
            decompiler.assert_called_once_with(args)
            cleaner.assert_not_called()
            self.assertIn('EXF_INPUT=vm', stream.getvalue())


if __name__ == '__main__':
    unittest.main()
