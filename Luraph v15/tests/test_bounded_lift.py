"""Trusted synthetic tests: no third-party Luau is executed here."""
import os
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'deobf'))
sys.path.insert(0, ROOT)
from obfuscators.luraph_v15 import driver  # noqa: E402


@unittest.skipUnless(sys.platform == 'linux', 'fork and process groups required')
class BoundedLiftTests(unittest.TestCase):
    def test_success(self):
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, 'result')
            def fake(*_):
                with open(out, 'w') as f:
                    f.write('new')
                return {'functions': 1, 'errors': 0, 'fallbacks': 0}, 0
            with patch.object(driver, 'lift', fake):
                result, issue = driver.bounded_lift(3, None, None, None, None, None, None, None, out, None)
            self.assertIsNone(issue)
            self.assertEqual(result[0]['functions'], 1)
            with open(out) as f:
                self.assertEqual(f.read(), 'new')

    def test_timeout_removes_partial_output_and_stops_descendants(self):
        with tempfile.TemporaryDirectory() as d:
            out, marker = os.path.join(d, 'result'), os.path.join(d, 'marker')
            def fake(*_):
                with open(out, 'w') as f:
                    f.write('partial')
                child = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(1); open(%r, "w").write("alive")' % marker])
                time.sleep(3)
                child.wait()
            with patch.object(driver, 'lift', fake):
                result, issue = driver.bounded_lift(.3, None, None, None, None, None, None, None, out, None)
            self.assertIsNone(result)
            self.assertEqual(issue, 'lift_timeout')
            self.assertFalse(os.path.exists(out))
            time.sleep(1.2)
            self.assertFalse(os.path.exists(marker))

    def test_worker_failure_and_no_budget_do_not_reuse_stale_file(self):
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, 'result')
            with open(out, 'w') as f:
                f.write('stale')
            self.assertEqual(driver.bounded_lift(0, None, None, None, None, None, None, None, out, None), (None, 'lift_timeout'))
            self.assertFalse(os.path.exists(out))
            def fake(*_):
                with open(out, 'w') as f:
                    f.write('partial')
                return None
            with patch.object(driver, 'lift', fake):
                self.assertEqual(driver.bounded_lift(3, None, None, None, None, None, None, None, out, None), (None, 'lift_failed'))
            self.assertFalse(os.path.exists(out))


if __name__ == '__main__':
    unittest.main()
