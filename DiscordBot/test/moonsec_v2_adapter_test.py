#!/usr/bin/env python3
"""Focused integration checks for the MoonSec V2 Discord adapter."""

import pathlib
import stat
import sys
import tempfile

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
V2_DIR = REPO_ROOT / "MoonSec" / "V2"
sys.path.insert(0, str(V2_DIR))

import main as engine  # noqa: E402
import discord_adapter as adapter  # noqa: E402


def forbidden_editor(_path):
    raise AssertionError("the original CLI editor must not be opened")


engine.opn = forbidden_editor
adapter.recv = lambda _source: "return 42\n"

with tempfile.TemporaryDirectory() as temp_dir:
    root = pathlib.Path(temp_dir)
    source = root / "input.lua"
    output = root / "output.lua"
    source.write_text("input is data, never executed", encoding="utf-8")

    assert adapter.main([str(source), str(output)]) == 0
    assert output.read_text(encoding="utf-8") == "return 42\n"
    assert stat.S_IMODE(output.stat().st_mode) == 0o600

    oversized = root / "oversized.lua"
    oversized.write_bytes(b"x" * (adapter.MAX_INPUT_BYTES + 1))
    rejected_output = root / "rejected.lua"
    try:
        adapter.convert_file(oversized, rejected_output)
    except ValueError:
        pass
    else:
        raise AssertionError("oversized V2 input was accepted")
    assert not rejected_output.exists()
