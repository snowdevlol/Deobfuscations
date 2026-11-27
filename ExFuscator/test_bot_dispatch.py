"""Static dispatch regressions; these tests never execute the Lua input."""
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import bot_dispatch
import cleanup
from exfuscator import Unsupported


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
            cleaner.assert_called_once_with(args)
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

    def test_format_gate_rejects_vm_wrapper_without_parsing_it(self):
        # A VM wrapper has no line-initial prototype_N assignment, so the
        # format check must fail closed before the ANTLR parser starts. Parsing
        # it first cost ~12 s of a 90 s job budget for no diagnostic value.
        wrapper = '(function(...) local a = 1 do return a end end)(1)\n'
        with patch('cleanup._checked_parse') as parser:
            with self.assertRaises(Unsupported) as caught:
                cleanup.validate_partial_lift(wrapper)
        parser.assert_not_called()
        self.assertIn('prototype_N', str(caught.exception))

    def test_format_gate_still_requires_the_named_assignment(self):
        # The textual gate only skips a doomed parse; text without the
        # statement is still rejected even when it parses cleanly.
        with self.assertRaises(Unsupported):
            cleanup.validate_partial_lift('local prototype_0 = function() end\n')
        with self.assertRaises(Unsupported):
            cleanup.validate_partial_lift('-- prototype_0 = x\nreturn 1\n')
        cleanup.validate_partial_lift('prototype_0 = function() return 1 end\n')

    def test_format_gate_keeps_the_parse_as_the_authority(self):
        # A matching statement that does not parse is still a format failure.
        with self.assertRaises(Unsupported) as caught:
            cleanup.validate_partial_lift('prototype_0 = function( return 1 end\n')
        self.assertIn('expected a Lua partial lift', str(caught.exception))

    def test_vm_wrapper_still_routes_to_the_vm_analyzer(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'input.lua'
            source.write_text('(function(...) local a = 1 do return a end end)(1)\n', encoding='utf8')
            with patch('cleanup.main') as cleaner, patch('decompile.main') as decompiler:
                with redirect_stdout(StringIO()):
                    bot_dispatch.main([str(source), '-o', str(Path(directory) / 'out.lua')])
            decompiler.assert_called_once()
            cleaner.assert_not_called()


if __name__ == '__main__':
    unittest.main()
