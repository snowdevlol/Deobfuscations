import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('runner', Path(__file__).with_name('run.py'))
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)

class RunnerTests(unittest.TestCase):
    def test_counts_and_missing_summary(self):
        self.assertEqual(runner.counts('Ran 20 tests in 1s\nOK (skipped=2)', 'python'), (20, 2))
        self.assertEqual(runner.counts('# tests 4\n# skipped 1\n', 'node'), (4, 1))
        self.assertEqual(runner.counts('', 'python'), (None, 0))

    def test_failure_timeout_and_all_skipped_not_reported_as_pass(self):
        class Result:
            returncode = 0
            stdout = 'Ran 1 test in 0s\nOK (skipped=1)'
            stderr = ''
        with patch.object(runner.subprocess, 'run', return_value=Result()):
            self.assertEqual(runner.run_case('x', [], {}, 'python')['status'], 'failed')
        with patch.object(runner.subprocess, 'run', side_effect=runner.subprocess.TimeoutExpired('x', 1)):
            self.assertEqual(runner.run_case('x', [], {}, 'python')['status'], 'failed')
