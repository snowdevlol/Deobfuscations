"""Static checks only; do not execute any submitted Luau."""
import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'deobf')))
from obfuscators.luraph_v15.driver import is_unlifted_stub  # noqa: E402


class StubDetectionTests(unittest.TestCase):
    def test_only_single_devirt_error_is_a_stub(self):
        self.assertTrue(is_unlifted_stub('-- header\n\nerror("devirt: storing value (at 12:34)")\n'))
        self.assertTrue(is_unlifted_stub('error("devirt: message with \\\"quotes\\\"");'))
        self.assertFalse(is_unlifted_stub('error("user error")'))
        self.assertFalse(is_unlifted_stub('error("devirt: x")\nprint("real code")'))
        self.assertFalse(is_unlifted_stub('local s = "error(\\\"devirt: x\\\")"'))
        self.assertFalse(is_unlifted_stub('-- error("devirt: x")'))
        self.assertFalse(is_unlifted_stub('error("devirt: x") or print("other")'))


if __name__ == '__main__':
    unittest.main()
