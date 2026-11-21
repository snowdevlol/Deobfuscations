"""Byte-exact runtime regression for the supplied ExFuscator rev-12 lift."""
import os
from pathlib import Path
import re
import resource
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent
FIXTURE = ROOT / 'tests' / 'fixtures' / 'raw_lift_rev12.lua'
EXPECTED = ROOT / 'tests' / 'fixtures' / 'expected_output.txt'
CLEANUP = ROOT / 'cleanup.py'


def _limit_lua_process():
    resource.setrlimit(resource.RLIMIT_CPU, (5, 5))
    resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024, 512 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_FSIZE, (1024 * 1024, 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_NOFILE, (32, 32))


def _first_difference(expected, actual):
    expected_lines = expected.splitlines(keepends=True)
    actual_lines = actual.splitlines(keepends=True)
    for index in range(max(len(expected_lines), len(actual_lines))):
        left = expected_lines[index] if index < len(expected_lines) else b'<EOF>'
        right = actual_lines[index] if index < len(actual_lines) else b'<EOF>'
        if left != right:
            return index + 1, left, right
    return None


@unittest.skipUnless(shutil.which('lua5.4'), 'lua5.4 is not installed')
class Rev12GoldenTests(unittest.TestCase):
    def test_full_cleanup_chain_matches_expected_output_byte_for_byte(self):
        with tempfile.TemporaryDirectory(prefix='exfuscator-rev12-') as tmp:
            work = Path(tmp)
            cleaned = work / 'cleaned.lua'
            cleanup_run = subprocess.run(
                [sys.executable, str(CLEANUP), str(FIXTURE), '-o', str(cleaned), '--report'],
                cwd=work, env={'PATH': os.defpath}, capture_output=True, timeout=30)
            self.assertEqual(cleanup_run.returncode, 0,
                             cleanup_run.stderr.decode('utf8', errors='replace'))
            cleaned_source = cleaned.read_text(encoding='utf8')
            self.assertNotIn('error("UNRESOLVED: DECOY_', cleaned_source)
            self.assertNotIn('UNRESOLVED_PACK', cleaned_source)

            lua_run = subprocess.run(
                [shutil.which('lua5.4'), str(cleaned)], cwd=work,
                env={'PATH': os.defpath, 'HOME': str(work)}, capture_output=True,
                timeout=7, preexec_fn=_limit_lua_process)
            expected = EXPECTED.read_bytes()
            difference = _first_difference(expected, lua_run.stdout)
            if lua_run.returncode != 0 or difference is not None:
                detail = []
                if difference is not None:
                    line, wanted, got = difference
                    detail.append(f'first stdout difference at line {line}: expected={wanted!r} actual={got!r}')
                detail.append('Lua error/stderr: ' + lua_run.stderr.decode('utf8', errors='replace'))
                match = re.search(rb'cleaned\.lua:(\d+):', lua_run.stderr)
                if match:
                    error_line = int(match.group(1))
                    lines = cleaned.read_text(encoding='utf8').splitlines()
                    first = max(1, error_line - 5)
                    last = min(len(lines), error_line + 5)
                    excerpt = '\n'.join(f'{n}: {lines[n - 1]}' for n in range(first, last + 1))
                    detail.append(f'generated Lua lines {first}-{last} around runtime error:\n{excerpt}')
                self.fail('\n'.join(detail))
            self.assertEqual(lua_run.stdout, expected)


if __name__ == '__main__':
    unittest.main()
