#!/usr/bin/python3
"""Sandboxed structural preflight for the existing Goofy v11 bot path.

This check only recognizes a legacy outer shape; it does not prove an input
safe or valid. The actual v11 engine still performs its own checks and runs
only within the existing Landlock/seccomp sandbox.
"""
import contextlib
import io
import json
import os
import resource
import signal
import sys
from pathlib import Path

MAX_INPUT = 1024 * 1024


def classify_v11_shape(text):
    """Classify the outer syntax only; no Lua code or initializer is run."""
    from lua_parse import parse
    from luaparser import astnodes as N
    try:
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            tree = parse(text)
        statements = tree.body.body
        if len(statements) != 1 or not isinstance(statements[0], N.Return):
            return 'other'
        values = statements[0].values
        if len(values) != 1 or not isinstance(values[0], N.Invoke) or not isinstance(values[0].source, N.Table):
            return 'other'
        # The newer observed family constructs the VM by immediately calling
        # a function in a table initializer. The legacy analyzer would execute
        # that initializer before checking its dispatcher, and does not support
        # this VM. Reject this shape instead of invoking it as the old format.
        for field in values[0].source.fields:
            value = field.value
            if (isinstance(value, N.Call) and isinstance(value.func, N.AnonymousFunction)
                    and not value.args):
                return 'iife'
        return 'legacy'
    except TimeoutError:
        raise
    except Exception:
        return 'other'


def legacy_v11_shape(text):
    return classify_v11_shape(text) == 'legacy'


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
        shape = classify_v11_shape(text)
        if shape != 'legacy':
            # Try only the independent fingerprinted static reader. Never pass
            # an unrecognized/new VM to the legacy Lupa-based engine.
            from v11_final_candidate import recover_call, render_candidate
            from v11_final_static import Unsupported
            try:
                name, value = recover_call(text)
            except Unsupported:
                if shape == 'iife':
                    print('GOOFY_UNSUPPORTED_IIFE_PROFILE', file=sys.stderr)
                return 1
            source = render_candidate(name, value)
            # Syntax parsing only, not load or execution of the candidate.
            from lua_parse import parse
            with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
                parse(source)
            Path('result.lua').write_text(source, encoding='utf8')
            Path('result.report.json').write_text(json.dumps({
                'syntax_checked': True, 'output_kind': 'v11-final-static-candidate',
                'partial_analysis': True,
            }), encoding='utf8')
            return 0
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
