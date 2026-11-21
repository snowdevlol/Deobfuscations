"""Regression tests for explicit, validated pass quarantine selection."""
import argparse
import unittest

from cleanup import PASS_NAMES, QUARANTINED, add_options, cleanup, parse_quarantine_option


class QuarantineOptionTests(unittest.TestCase):
    def test_default_quarantine_is_empty(self):
        self.assertEqual(QUARANTINED, frozenset())
        disabled = PASS_NAMES
        result, report = cleanup('return 7', disabled=disabled)
        self.assertEqual(result, 'return 7')
        self.assertEqual(report['quarantined_passes'], [])

    def test_cli_accepts_explicit_known_passes(self):
        parser = argparse.ArgumentParser()
        parser.add_argument('input')
        parser.add_argument('-o', '--output', required=True)
        add_options(parser)
        args = parser.parse_args(['input.lua', '-o', 'output.lua', '--quarantine=resolve,states'])
        self.assertEqual(args.quarantine, frozenset({'resolve', 'states'}))
        self.assertEqual(parse_quarantine_option('close'), frozenset({'close'}))

    def test_quarantined_passes_are_skipped_and_reported(self):
        disabled = PASS_NAMES - {'resolve'}
        result, report = cleanup('return 7', disabled=disabled, quarantine={'resolve'})
        self.assertEqual(result, 'return 7')
        self.assertEqual(report['quarantined_passes'], ['resolve'])

    def test_cli_rejects_unknown_empty_duplicate_and_spaced_names(self):
        for value in ('missing', 'resolve,,states', 'resolve,resolve', ' resolve'):
            with self.subTest(value=value):
                with self.assertRaises(argparse.ArgumentTypeError):
                    parse_quarantine_option(value)


if __name__ == '__main__':
    unittest.main()
