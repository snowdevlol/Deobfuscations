"""Trusted fixtures for the experimental persistent Luraph harness."""
import platform
import sys
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'archive147' / 'engine'))
import harness


class FakeStream:
    def __init__(self, chunks): self.chunks = iter(chunks)
    def read1(self, _limit): return next(self.chunks, b'')


def fake_server(chunks=(), buffered=b'', limit=128):
    hs = harness.HarnessServer.__new__(harness.HarnessServer)
    hs.proc = SimpleNamespace(stdout=FakeStream(chunks))
    hs.buf = buffered
    hs.eof = False
    hs.timed_out = False
    hs.deadline = None
    hs.MAX_REPLY_BYTES = limit
    hs.closed = False
    hs.close = lambda: setattr(hs, 'closed', True)
    return hs


class ResponseLimitTests(unittest.TestCase):
    def test_failed_process_start_removes_temporary_files(self):
        with tempfile.TemporaryDirectory() as directory:
            work = str(Path(directory)/'session')
            Path(work).mkdir()
            with patch('tempfile.mkdtemp', return_value=work), \
                 patch.object(harness,'build_harness',return_value='return nil'), \
                 patch.object(harness.subprocess,'Popen',side_effect=OSError('cannot start')):
                with self.assertRaises(OSError):
                    harness.HarnessServer('missing','',{}, {})
            self.assertFalse(Path(work).exists())

    def test_complete_response_across_chunks(self):
        hs = fake_server([b'prompt\0ENVLOG-BEGIN\nresult\n\0ENVLOG-', b'ENDtrailing'])
        body, err = hs.reply(1)
        self.assertEqual(body, 'result\n')
        self.assertIsNone(err)
        self.assertEqual(hs.buf, b'trailing')
        self.assertFalse(hs.closed)

    def test_oversize_without_sentinel_is_stopped(self):
        hs = fake_server([b'x'*65, b'y'*65], limit=128)
        body, err = hs.reply(1)
        self.assertIsNone(body)
        self.assertEqual(err, 'harness response exceeded size limit')
        self.assertTrue(hs.closed)
        self.assertEqual(hs.buf, b'')

    def test_oversize_prebuffered_response_is_stopped(self):
        hs = fake_server(buffered=b'\0ENVLOG-BEGIN\n'+b'x'*100+b'\0ENVLOG-END', limit=80)
        body, err = hs.reply(1)
        self.assertIsNone(body)
        self.assertEqual(err, 'harness response exceeded size limit')
        self.assertTrue(hs.closed)

    def test_padding_after_valid_sentinel_does_not_count_against_reply(self):
        hs = fake_server([b'\0ENVLOG-BEGIN\nok\n\0ENVLOG-END'+b' '*200],limit=40)
        body, err = hs.reply(1)
        self.assertEqual(body, 'ok\n')
        self.assertIsNone(err)

    @unittest.skipUnless(sys.platform=='linux' and platform.machine() in ('x86_64','amd64') and
                         (ROOT/'archive147/runtime/luau').is_file(), 'bundled Luau required')
    def test_persistent_harness_handles_successive_requests(self):
        module = r'''return function(req, buf, mode)
print("\0ENVLOG-BEGIN")
if mode == "start" then print("first") else print(req .. ":" .. buf .. ":" .. mode) end
print("\0ENVLOG-END")
print(string.rep(" ", 16384))
end
'''
        # Only a fixed, trusted fixture is run; no user-supplied Lua.
        with patch.object(harness,'build_harness',return_value=module):
            server = harness.HarnessServer(str(ROOT/'archive147/runtime/luau'),'',{}, {})
            try:
                body, err=server.reply(4)
                self.assertIsNone(err)
                self.assertEqual(body,'first\n')
                body, err=server.request({'force_req':'1,2','force_buf':'3/0:aa'},4)
                self.assertIsNone(err)
                self.assertEqual(body,'1,2:3/0:aa:dump\n')
            finally:
                server.close()

    @unittest.skipUnless(sys.platform=='linux' and platform.machine() in ('x86_64','amd64') and
                         (ROOT/'archive147/runtime/luau').is_file(), 'bundled Luau required')
    def test_real_harness_timeout_kills_the_worker(self):
        module = 'return function() while true do end end\n'
        with patch.object(harness,'build_harness',return_value=module):
            server = harness.HarnessServer(str(ROOT/'archive147/runtime/luau'),'',{}, {})
            try:
                started=time.monotonic()
                body,err=server.reply(0.2)
                self.assertIsNone(body)
                self.assertIn('no reply',err)
                self.assertLess(time.monotonic()-started,3)
                self.assertIsNotNone(server.proc.poll())
            finally:
                server.close()

    @unittest.skipUnless(sys.platform=='linux' and platform.machine() in ('x86_64','amd64') and
                         (ROOT/'archive147/runtime/luau').is_file(), 'bundled Luau required')
    def test_real_harness_output_overflow_terminates_session(self):
        module = 'return function() print(string.rep("x", 100000)) end\n'
        with patch.object(harness,'build_harness',return_value=module):
            server = harness.HarnessServer(str(ROOT/'archive147/runtime/luau'),'',{}, {})
            server.MAX_REPLY_BYTES=1024
            try:
                body,err=server.reply(3)
                self.assertIsNone(body)
                self.assertEqual(err,'harness response exceeded size limit')
                self.assertIsNotNone(server.proc.poll())
            finally:
                server.close()

if __name__ == '__main__': unittest.main()
