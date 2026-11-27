# SPDX-License-Identifier: AGPL-3.0-only
import unittest
from seed_profile import find_small_seed, seed_parameters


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
