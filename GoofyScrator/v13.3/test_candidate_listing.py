"""CLI safety tests; optional external sample stays outside the repository."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).with_name('candidate_listing.py')


class CandidateListingTests(unittest.TestCase):
    def run_cli(self, source, output, consent=True):
        args = [sys.executable, str(SCRIPT)]
        if consent:
            args.append('--accept-unverified-candidates')
        return subprocess.run(args + [str(source), '-o', str(output)], capture_output=True, text=True, timeout=30)

    def test_requires_opt_in_and_does_not_echo_or_write_unrecognized_input(self):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / 'input.lua'
            output = Path(folder) / 'output.lua'
            sentinel = 'SYNTHETIC_PRIVATE_INPUT_904701'
            source.write_text('return "' + sentinel, encoding='ascii')
            for consent in (False, True):
                result = self.run_cli(source, output, consent)
                self.assertNotEqual(result.returncode, 0)
                self.assertNotIn(sentinel, result.stdout + result.stderr)
                self.assertFalse(output.exists())
            self.assertEqual(source.read_text(encoding='ascii'), 'return "' + sentinel)

    @unittest.skipUnless(os.environ.get('GOOFY_V13_SAMPLE'), 'external sample not provided')
    def test_private_sample_listing_is_disabled_and_existing_output_is_preserved(self):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(os.environ['GOOFY_V13_SAMPLE'])
            output = Path(folder) / 'listing.lua'
            result = self.run_cli(source, output)
            self.assertEqual(result.returncode, 0, 'external candidate listing failed')
            self.assertIn('non-executable', result.stdout)
            self.assertEqual(result.stderr, '')
            data = output.read_bytes()
            self.assertLessEqual(len(data), 1024 * 1024)
            self.assertIn(b'NOT executable or verified', data)
            self.assertIn(b'error("Diagnostic listing only', data)
            self.assertEqual(output.stat().st_mode & 0o777, 0o600)
            second = self.run_cli(source, output)
            self.assertNotEqual(second.returncode, 0)
            self.assertEqual(output.read_bytes(), data)


if __name__ == '__main__': unittest.main()
