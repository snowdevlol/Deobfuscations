#!/usr/bin/python3
"""Sandboxed structural preflight for the existing Goofy v11 bot path.

This check only recognizes a legacy outer shape; it does not prove an input
safe or valid. The actual v11 engine still performs its own checks and runs
only within the existing Landlock/seccomp sandbox.
"""
import contextlib
import io
import os
import resource
import signal
import sys
from pathlib import Path

MAX_INPUT = 1024 * 1024


def legacy_v11_shape(text):
    from lua_parse import parse
    from luaparser import astnodes as N
    try:
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            tree = parse(text)
        statements = tree.body.body
        if len(statements) != 1 or not isinstance(statements[0], N.Return):
            return False
        values = statements[0].values
        return (len(values) == 1 and isinstance(values[0], N.Invoke)
                and isinstance(values[0].source, N.Table))
    except TimeoutError:
        raise
    except Exception:
        return False


def main():
    old_soft, hard = resource.getrlimit(resource.RLIMIT_AS)
    cap = min(512 * 1024 * 1024, hard) if hard != resource.RLIM_INFINITY else 512 * 1024 * 1024
    if old_soft != resource.RLIM_INFINITY:
        cap = min(cap, old_soft)
    resource.setrlimit(resource.RLIMIT_AS, (cap, hard))
    def timeout(_signum, _frame):
        raise TimeoutError('preflight timed out')
    signal.signal(signal.SIGALRM, timeout)
    signal.alarm(20)
    try:
        with open('input.lua', 'rb') as f:
            raw = f.read(MAX_INPUT + 1)
        if not raw or len(raw) > MAX_INPUT or b'\0' in raw:
            return 1
        try:
            text = raw.decode('utf-8')
        except UnicodeDecodeError:
            return 1
        if not legacy_v11_shape(text):
            return 1
    finally:
        signal.alarm(0)
        resource.setrlimit(resource.RLIMIT_AS, (old_soft, hard))
    os.execv(sys.executable, [sys.executable, str(Path('engine') / 'deobf.py'),
             'input.lua', '-o', 'result.lua', '--force', '--timeout', '45'])


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception:
        # Avoid exposing input text, paths, or parser diagnostics.
        print('Goofy v11 preflight failed or input is unsupported.', file=sys.stderr)
        sys.exit(1)
