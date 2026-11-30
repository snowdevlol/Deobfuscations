# SPDX-License-Identifier: AGPL-3.0-only
import unittest
import json
from pathlib import Path
import subprocess
import sys
from seed_profile import find_small_seed, find_seed_range, seed_parameters


def values(seed):
    p = seed_parameters(seed)
    vals = [0] * 35
    for index, name in ((11, 'payload_key'), (12, 'string_key'), (25, 'context_key'),
                        (24, 'code_salt'), (27, 'string_salt'), (34, 'storage_seed')):
        vals[index] = p[name]
    return vals


class SmallSeedTests(unittest.TestCase):
    def test_boundaries_and_mismatch(self):
        for seed in (0, 12345, 65535):
            self.assertEqual(find_small_seed(values(seed)), seed)
        self.assertIsNone(find_small_seed(values(65536)))
        altered = values(12345)
        altered[27] ^= 1
        self.assertIsNone(find_small_seed(altered))
        self.assertIsNone(find_small_seed(values(0), limit=0))
        with self.assertRaises(ValueError):
            find_small_seed(values(1), limit=65537)

    def test_arbitrary_range_boundaries(self):
        for seed in (65536, 123456789, 0xffffffff):
            self.assertEqual(find_seed_range(values(seed), seed, seed + 1), seed)
            self.assertIsNone(find_seed_range(values(seed), seed, seed))
        for a, b in ((-1, 1), (3, 2), (0, 2**32 + 1), (True, 1)):
            with self.assertRaises(ValueError):
                find_seed_range(values(1), a, b)

    def test_offline_search_high_seed_and_miss(self):
        root = Path(__file__).resolve().parents[1]
        cli = root / 'search_seed.py'
        sample = root / 'Samples/v0.51.1/protected.lua'
        def run(start, end):
            return subprocess.run([sys.executable, str(cli), str(sample), '--start', str(start), '--end', str(end)], capture_output=True, text=True, timeout=20)
        hit = run(123450000, 123460000)
        self.assertEqual(hit.returncode, 0, hit.stderr)
        self.assertEqual(json.loads(hit.stdout)['seed'], 123456789)
        self.assertIn('does not authenticate', json.loads(hit.stdout)['warning'])
        miss = run(123450000, 123456789)
        self.assertEqual(miss.returncode, 1, miss.stderr)
        self.assertIsNone(json.loads(miss.stdout)['seed'])
        invalid = run(-1, 10)
        self.assertNotEqual(invalid.returncode, 0)
        self.assertEqual(invalid.stdout, '')

    def test_cli_search_seeds_range_is_reported_and_bounded(self):
        root = Path(__file__).resolve().parents[1]
        cli = root / 'inner_image.py'
        sample = root / 'Samples/v0.51.1/protected.lua'

        def run(limit):
            return subprocess.run([sys.executable, str(cli), str(sample), '--structure',
                                   '--search-seeds', str(limit)],
                                  capture_output=True, text=True, timeout=120)

        report = run(70000)
        self.assertEqual(report.returncode, 0, report.stderr)
        search = json.loads(report.stdout)['small_seed_search']
        self.assertEqual(search['end_exclusive'], 70000, 'the caller-supplied bound is the one reported')
        self.assertIsNone(search['seed'])
        self.assertIn('outside this range', search['warning'])
        for bad in (65535, 67108865):
            failed = run(bad)
            self.assertNotEqual(failed.returncode, 0, bad)
            self.assertEqual(failed.stdout, '')
