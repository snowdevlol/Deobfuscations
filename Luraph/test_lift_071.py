import unittest
from pathlib import Path

from lift_071 import lift_sample, MAX_INPUT
from unpack_147 import Unsupported

SAMPLE = Path(__file__).with_name('attachments') / 'protected.lua'


class Lift071Tests(unittest.TestCase):
    def test_real_candidate_listing_and_fail_closed(self):
        data = SAMPLE.read_bytes()
        listing, lifted, total = lift_sample(data, 1)
        self.assertEqual((lifted, total), (11, 51))
        self.assertIn('P[(15)]=P[(15)]-P[(45)]', listing)
        self.assertTrue(all(line.startswith('--') for line in listing.splitlines()))
        self.assertIn('NOT recovered source', listing)
        with self.assertRaises(Unsupported):
            lift_sample(data, 174)
        with self.assertRaises(Unsupported):
            lift_sample(data + b'X' * MAX_INPUT, 1)
        # A changed encoded stream or unrelated Lua is never treated as 071.
        with self.assertRaises(Unsupported):
            lift_sample(b'return 1', 1)


if __name__ == '__main__':
    unittest.main()
