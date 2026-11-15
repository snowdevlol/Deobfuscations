#!/usr/bin/env python3
"""Safe file adapter for the static MoonSec V2 parser used by the Discord bot."""

import os
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))

from main import recv  # noqa: E402

MAX_INPUT_BYTES = 8 * 1024 * 1024
MAX_OUTPUT_BYTES = 16 * 1024 * 1024


def convert_file(input_path, output_path):
    input_file = Path(input_path)
    output_file = Path(output_path)
    size = input_file.stat().st_size
    if size == 0:
        raise ValueError("input is empty")
    if size > MAX_INPUT_BYTES:
        raise ValueError("input exceeds the adapter size limit")

    source = input_file.read_bytes().decode("utf-8-sig")
    if "\x00" in source:
        raise ValueError("input is not plain UTF-8 Lua text")

    # This calls only the AST-based decoder. It does not call the original CLI,
    # its editor-launch code, subprocess.Popen, or execute Lua output.
    result = recv(source)
    if not isinstance(result, str) or not result.strip():
        raise ValueError("decoder returned no Lua source")

    output = result.encode("utf-8")
    if len(output) > MAX_OUTPUT_BYTES:
        raise ValueError("output exceeds the adapter size limit")

    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
    flags |= getattr(os, "O_NOFOLLOW", 0)
    fd = os.open(output_file, flags, 0o600)
    with os.fdopen(fd, "wb") as stream:
        stream.write(output)


def main(argv=None):
    args = list(sys.argv[1:] if argv is None else argv)
    if len(args) != 2:
        print("usage: discord_adapter.py INPUT OUTPUT", file=sys.stderr)
        return 2
    try:
        convert_file(args[0], args[1])
        return 0
    except Exception:
        # Do not echo user source or parser internals to Discord or container logs.
        print("MoonSec V2 could not decode this input.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
