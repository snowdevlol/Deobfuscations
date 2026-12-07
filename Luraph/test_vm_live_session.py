"""Live constant requests must use their own session's captured proto IDs."""
import os
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent / 'archive147' / 'engine'))
from obfuscators.luraph_v15 import driver

INITIAL = '{"tables":{"1":{}},"pid_of_table":{},"protos":{}}'
SERVED = '{"tables":{"2":{}},"pid_of_table":{},"protos":{}}'


class FakeServer:
    def __init__(self, body):
        self.body = body
        self.closed = False
        self.reply_timeouts = []
    def reply(self, _timeout):
        self.reply_timeouts.append(_timeout)
        return self.body, None
    def fetch(self, paths, bufs, timeout):
        return (paths, bufs, timeout)
    def close(self):
        self.closed = True


class LiveSessionTests(unittest.TestCase):
    def run_session(self, body, compatible, serve_timeout=None):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'protos.json'
            path.write_text(INITIAL)
            server = FakeServer(body)
            job = SimpleNamespace(args=SimpleNamespace(timeout=3))
            if serve_timeout is not None:
                job.serve_timeout_seconds = serve_timeout
            runner = SimpleNamespace(bridge=False, luau='unused')
            seen = {}
            def devirtualize(job, proto, result, cfg, rerun, chunk_paths, live):
                seen['snapshot'] = Path(proto).read_text()
                fetch = live()
                seen['live'] = None if fetch is None else fetch(['1,2'], '')
            with patch.dict(os.environ, {'DEOB_NO_SERVE':'', 'DEOB_NO_FETCH':''}), \
                 patch.object(driver.harness, 'HarnessServer', return_value=server), \
                 patch.object(driver.harness, 'same_trace', return_value=compatible), \
                 patch.object(driver, 'devirtualize', side_effect=devirtualize):
                driver.lift(job, runner, '', {}, {}, 'initial trace', str(path), 'result', ())
            self.assertTrue(server.closed)
            seen['reply_timeouts'] = server.reply_timeouts
            return seen

    def test_fetch_uses_the_session_snapshot_not_different_run_ids(self):
        seen = self.run_session('trace\n\x00PROTOS '+SERVED+'\n', True)
        self.assertEqual(seen['snapshot'], SERVED)
        self.assertEqual(seen['live'], (['1,2'], '', 3))

    def test_bounded_live_calls_use_a_shorter_timeout(self):
        seen = self.run_session('trace\n\x00PROTOS '+SERVED+'\n', True, 1.5)
        self.assertEqual(seen['reply_timeouts'], [1.5])
        self.assertEqual(seen['live'], (['1,2'], '', 1.5))

    def test_different_trace_or_malformed_capture_disables_live_and_preserves_original(self):
        for body, compatible in [('trace\n\x00PROTOS '+SERVED+'\n', False),
                                 ('trace\n\x00PROTOS {broken\n', True),
                                 ('trace with no snapshot', True)]:
            with self.subTest(body=body, compatible=compatible):
                seen = self.run_session(body, compatible)
                self.assertEqual(seen['snapshot'], INITIAL)
                self.assertIsNone(seen['live'])

    def test_startup_failure_falls_back_to_original_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/'protos.json';path.write_text(INITIAL)
            job=SimpleNamespace(args=SimpleNamespace(timeout=3), serve_timeout_seconds=1.5)
            runner=SimpleNamespace(bridge=False, luau='missing')
            seen={}
            def devirtualize(job, proto, result, cfg, rerun, chunks, live):
                seen['snapshot']=Path(proto).read_text()
                seen['live']=live()
            with patch.dict(os.environ, {'DEOB_NO_SERVE':''}), \
                 patch.object(driver.harness,'HarnessServer',side_effect=OSError('could not spawn')), \
                 patch.object(driver,'devirtualize',side_effect=devirtualize):
                driver.lift(job,runner,'',{}, {},'trace',str(path),'result',())
            self.assertEqual(seen,{'snapshot':INITIAL,'live':None})

    def test_atomic_snapshot_rejects_missing_or_invalid_data(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'protos.json';path.write_text(INITIAL)
            for data in (None, 'error:bad', '{}', '{', '{"tables":[],"pid_of_table":{},"protos":{}}'):
                self.assertFalse(driver.replace_proto_snapshot(str(path), data))
                self.assertEqual(path.read_text(), INITIAL)
            self.assertTrue(driver.replace_proto_snapshot(str(path), SERVED))
            self.assertEqual(path.read_text(), SERVED)
            self.assertEqual(list(Path(directory).iterdir()), [path])
            with patch.object(driver.os, 'replace', side_effect=OSError('disk failure')):
                self.assertFalse(driver.replace_proto_snapshot(str(path), INITIAL))
            self.assertEqual(path.read_text(), SERVED)
            self.assertEqual(list(Path(directory).iterdir()), [path])

if __name__ == '__main__':
    unittest.main()
