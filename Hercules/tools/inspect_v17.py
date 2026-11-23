#!/usr/bin/env python3
"""Print a bounded static V1.7 wire-candidate report; never execute Lua."""
import json
import os
from pathlib import Path
import stat
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules.v17_inspect import inspect, MAX_INPUT, MAX_REPORT


def main(args):
    if len(args) != 1:
        raise ValueError('usage: python Hercules/tools/inspect_v17.py input.lua')
    # A named pipe must not block before the regular-file check.
    fd = os.open(args[0], os.O_RDONLY | getattr(os, 'O_NONBLOCK', 0))
    with os.fdopen(fd, 'rb') as file:
        if not stat.S_ISREG(os.fstat(file.fileno()).st_mode): raise ValueError('input must be a regular file')
        data = file.read(MAX_INPUT + 1)
    report = json.dumps(inspect(data), ensure_ascii=True, allow_nan=False, indent=2) + '\n'
    if len(report.encode('utf8')) > MAX_REPORT: raise ValueError('report exceeds output limit')
    sys.stdout.write(report)


if __name__ == '__main__':
    try: main(sys.argv[1:])
    except (ValueError, OSError, RecursionError):
        print('Unsupported, invalid or oversized V1.7 inspection input.', file=sys.stderr)
        raise SystemExit(1)
