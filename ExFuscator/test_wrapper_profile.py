"""Outer wrapper result syntax evidence; never execute arbitrary input."""
import unittest
from exfuscator import _parse
from wrapper_profile import inspect_wrapper_result


class WrapperProfileTests(unittest.TestCase):
    def test_vararg_iife_result_shapes(self):
        cases = {
            '(function(...) return 42 end)(...)': 'discarded-call-results',
            'return (function(...) return 42 end)(...)': 'direct-return-call',
            '-- comment\nreturn (function(...) return 42 end)(...)': 'direct-return-call',
            'return {[1]=(function(...) return 42 end)(...)}': 'unknown',
            'return (table.unpack or unpack)({true, "exfuscator", 65, (function(...) return 42 end)(...)})': 'unknown',
            'return ({[1]=function(...) return 42 end})[1](...)': 'unknown',
            'return (function() return 42 end)()': 'unknown',
            'return ((function(...) return 42 end)(...))': 'unknown',
            'other(); (function(...) return 42 end)(...)': 'unknown',
            'return (function(...) return 42 end)(...), 1': 'unknown',
            'local x = (function(...) return 42 end)(...)': 'unknown',
        }
        for source, expected in cases.items():
            with self.subTest(source=source):
                result = inspect_wrapper_result(_parse(source))
                self.assertEqual(result['classification'], expected)
                self.assertIn('not', result['warning'].lower())
