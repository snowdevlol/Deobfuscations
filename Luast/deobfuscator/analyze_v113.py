#!/usr/bin/env python3
"""Opt-in bounded JSON research report. Does not run or output submitted code."""
from __future__ import annotations

import json
import sys
from pathlib import Path
from luastdeob.research import MAX_INPUT_BYTES, analyze_v113


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print("usage: analyze_v113.py input.lua", file=sys.stderr)
        return 2
    try:
        path = Path(argv[1])
        if not path.is_file() or path.stat().st_size > MAX_INPUT_BYTES:
            raise ValueError("invalid input size")
        with path.open("rb") as handle:
            raw = handle.read(MAX_INPUT_BYTES + 1)
        if len(raw) > MAX_INPUT_BYTES:
            raise ValueError("input exceeds size limit")
        source = raw.decode("utf-8-sig", errors="strict")
        report = analyze_v113(source)
    except (OSError, UnicodeError, ValueError):
        print(json.dumps({"status": "INPUT_INVALID", "error": "Unable to read a bounded UTF-8 input."}))
        return 1
    print(json.dumps(report.to_dict(), indent=2, ensure_ascii=True))
    if report.status == "LEVEL1_SUCCESS":
        return 0
    if report.status == "LEVEL2_ANALYSIS_INCOMPLETE":
        return 3
    return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
