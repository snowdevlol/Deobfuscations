"""Synthetic constants formatting; external samples stay private and in memory."""
import os
from pathlib import Path
import unittest
from constants_v13 import HEADER, constants_for_candidate, format_records, legacy_v11_shape
from inspect_v13 import MAX_DECODED, Unsupported


class CandidateConstantsTests(unittest.TestCase):
    def test_types_binary_and_escaping_are_unambiguous(self):
        records = {1: ('string', 69, b'hello\n"x"'), 2: ('number', 119, b'42'),
                   3: ('boolean', 133, b'1'), 4: ('unknown-tag', 88, b'\xff'),
                   5: ('unresolved-lazy', None, b'')}
        text = format_records(records)
        self.assertTrue(text.startswith(HEADER))
        self.assertIn('L1: candidate string tag=69 text="hello\\n\\"x\\""', text)
        self.assertIn('L2: raw numeric text tag=119 text="42"', text)
        self.assertIn('L3: raw boolean bytes tag=133', text)
        self.assertIn('L4: unknown type tag=88 bytes_hex=ff', text)
        self.assertIn('L5: unresolved lazy value', text)
        self.assertNotIn('return ', text)

    def test_invalid_and_oversized_values_rejected(self):
        for bad in ({True: ('string', 69, b'x')}, {1: ('bad', 0, b'')},
                    {1: ('unresolved-lazy', 0, b'')}, {1: ('string', 69, b'x' * MAX_DECODED)}):
            with self.assertRaises(Unsupported):
                format_records(bad)

    def test_legacy_fallback_only_for_the_expected_static_entry_shape(self):
        self.assertTrue(legacy_v11_shape('return ({entry = function() end}):entry()'))
        self.assertFalse(legacy_v11_shape('return ("x"):gsub(".", function() end)'))
        self.assertFalse(legacy_v11_shape('print("not a vm")'))

    def test_unrecognized_input_fails_closed(self):
        with self.assertRaises(Unsupported):
            constants_for_candidate('return 1')

    @unittest.skipUnless(os.environ.get('GOOFY_V13_SAMPLE'), 'external sample not provided')
    def test_external_sample_is_candidate_data_not_recovered_lua(self):
        text = Path(os.environ['GOOFY_V13_SAMPLE']).read_text(encoding='ascii')
        result = constants_for_candidate(text)
        self.assertTrue(result.startswith(HEADER))
        self.assertGreater(result.count('candidate string'), 0)
        self.assertIn('unresolved lazy value', result)
        self.assertLessEqual(len(result), MAX_DECODED)
        # Never print or store candidate content in test logs or Git.


if __name__ == '__main__':
    unittest.main()
