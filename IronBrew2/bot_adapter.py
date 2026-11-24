#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Static, bounded-process adapter for the bundled AXOM IronBrew engine.

The caller is responsible for resource limits and validating the returned Lua.
Neither the input nor the generated source is executed.
"""
import contextlib
import sys
from pathlib import Path

MAX_SOURCE = 4 * 1024 * 1024
VENDOR = Path(__file__).resolve().parent / 'vendor' / 'axom'
sys.path.insert(0, str(VENDOR))


def main():
    if len(sys.argv) != 2:
        return 2
    try:
        with Path(sys.argv[1]).open('rb') as stream:
            data = stream.read(MAX_SOURCE + 1)
        if len(data) > MAX_SOURCE:
            raise ValueError('input exceeds limit')
        source = data.decode('utf-8', errors='strict')
        # The vendored engine writes progress messages to stdout. The worker
        # protocol reserves stdout for the candidate, only after full success.
        with contextlib.redirect_stdout(sys.stderr):
            from utils import asttools
            from modules.luaengine import detect
            if not detect.detect(source):
                raise ValueError('engine not identified')
            ast = asttools.loadast(source)
            ast = asttools.refineast(ast, {'renamevariables': True, 'format': True})
            output = detect.execute(ast)
        if not isinstance(output, str) or not output:
            raise ValueError('empty candidate')
        sys.stdout.buffer.write(output.encode('utf-8'))
        return 0
    except Exception as exc:
        print('Unsupported or invalid IronBrew candidate: ' + str(exc)[:500], file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main())
