import unittest
from luauvmp.decompile import S


class StringLiteralTests(unittest.TestCase):
    def test_decimal_escape_is_unambiguous_before_digits(self):
        self.assertEqual(S(b'\x01' + b'23'), '"\\00123"')

    def test_invalid_utf8_and_unicode_preserve_bytes(self):
        self.assertEqual(S(b'\xff\xc3\xa9'), '"\\255\\195\\169"')

    def test_quotes_and_control_characters(self):
        self.assertEqual(S(b'"\\\n\r\t\x7f'), '"\\"\\\\\\n\\r\\t\\127"')

if __name__ == '__main__':
    unittest.main()
