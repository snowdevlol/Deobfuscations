"""Static legacy input preflight; no input Lua is executed by these tests."""
import os
from pathlib import Path
import unittest

from bot_v11 import legacy_v11_shape


class LegacyPreflightTests(unittest.TestCase):
    def test_legacy_shape_and_non_ascii_comment(self):
        self.assertTrue(legacy_v11_shape('return ({entry = function() end}):entry()\n-- تعليق'))

    def test_rejects_other_shapes(self):
        for text in ('return 1', 'print(1)', 'return ("text"):gsub(".", function() end)',
                     'return ({}).entry()', 'local t = {}; return t:entry()',
                     'return ({}):entry(); print(1)', 'return ({}):entry(', 'return ({}):entry(), 1'):
            with self.subTest(text=text):
                self.assertFalse(legacy_v11_shape(text))

    @unittest.skipUnless(os.environ.get('GOOFY_UNSUPPORTED_SAMPLE'), 'private unsupported sample not supplied')
    def test_private_unsupported_input_only_parsed(self):
        text = Path(os.environ['GOOFY_UNSUPPORTED_SAMPLE']).read_text('utf-8')
        self.assertFalse(legacy_v11_shape(text))


if __name__ == '__main__':
    unittest.main()
