#!/usr/bin/env python3
"""Arena bot adapter for the Luast v1 deobfuscator.

This adapter statically parses/deobfuscates source and never executes Lua/Luau.
"""
from __future__ import annotations

import os
import re
import sys
import tempfile
from pathlib import Path

from luastdeob.pipeline import UnsupportedLuastVersion, deobfuscate

DECOMPILER_ROOT = Path(__file__).resolve().parents[1] / "decompiler"
sys.path.insert(0, str(DECOMPILER_ROOT))
from decompile import clean_source  # noqa: E402

MAX_INPUT_BYTES = 4 * 1024 * 1024
MAX_OUTPUT_BYTES = 8 * 1024 * 1024
BANNER = "-- Deobfuscated by Arena Deobfuscations (Luast Deobfuscation)\n"


class PartialRecovery(Exception):
    """The engine reported output that cannot safely be presented as complete."""


def _limit(name: str, default: int) -> int:
    raw = os.environ.get(name, "")
    try:
        value = int(raw)
        return value if 0 < value <= 64 * 1024 * 1024 else default
    except (TypeError, ValueError):
        return default


def _atomic_write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=".luast-", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(text)
            handle.flush()
            os.fsync(handle.fileno())
        os.chmod(temporary, 0o600)
        os.replace(temporary, path)
    finally:
        try:
            os.unlink(temporary)
        except FileNotFoundError:
            pass


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print("LUAST_V1:ERROR=FAILED", file=sys.stderr)
        return 2

    input_path = Path(argv[1])
    output_path = Path(argv[2])
    try:
        if input_path.resolve() == output_path.resolve():
            raise ValueError("input/output path collision")
        stat = input_path.stat()
        if not input_path.is_file() or stat.st_size <= 0 or stat.st_size > _limit("LUAST_MAX_INPUT_BYTES", MAX_INPUT_BYTES):
            raise ValueError("invalid input size")
        raw = input_path.read_bytes()
        source = raw.decode("utf-8-sig", errors="strict")

        # The adapter is intentionally source-only: expand the proven Level 1
        # pool reads inside closures instead of returning a constant-pool dump.
        output, report = deobfuscate(source, emit_static_data=False, source_only=True)
        if report.output_kind == "static-data":
            # The bot is a source-recovery interface, not a pool dump.
            raise PartialRecovery("LEVEL2")
        if any("key-derivation pipeline not recognised" in str(w).lower() for w in report.warnings):
            raise PartialRecovery("KEY_SCHEDULE")
        has_vm_recovery = report.states_total > 0 and report.states_reachable > 0
        if not output.strip() or (not has_vm_recovery and not report.static_recovery):
            raise PartialRecovery()
        if any(getattr(item, "ambiguous", False) for item in report.strings):
            raise PartialRecovery("AMBIGUOUS_STRINGS")
        if "[deobf] unstructured jump" in output.lower():
            raise PartialRecovery("CONTROL_FLOW")
        dispatch_recovery = bool(report.static_recovery and report.static_recovery.endswith("-level1-dispatch-unrolled"))
        if "while true do" in output.lower() and dispatch_recovery:
            # A remaining loop is acceptable user logic, but a dispatcher-shaped
            # state loop means the source recovery did not finish.
            if re.search(r"while true do\s+local\s+Arena\d+", output, re.IGNORECASE):
                raise PartialRecovery("CONTROL_FLOW")

        decompiler_stats = None
        try:
            output, decompiler_stats = clean_source(
                output, conservative=dispatch_recovery)
        except Exception as exc:
            # Level 1 recovery already produced validated source. Keep it if
            # the optional readability pass cannot handle a new Luau construct.
            print(f"LUAST_V1:DECOMPILER=fallback;DETAIL={type(exc).__name__}", file=sys.stderr)
        output = BANNER + output.lstrip("\ufeff\r\n")
        if len(output.encode("utf-8")) > _limit("LUAST_MAX_OUTPUT_BYTES", MAX_OUTPUT_BYTES):
            raise ValueError("output size limit")
        _atomic_write(output_path, output)
        print("LUAST_V1:MODE=source")
        if decompiler_stats is not None:
            print("LUAST_V1:DECOMPILER=standalone")
            print(f"LUAST_V1:DO_REMOVED={decompiler_stats['do_blocks_removed']}")
            print(f"LUAST_V1:EXPORTS_RENAMED={decompiler_stats['api_exports_renamed']}")
            print(f"LUAST_V1:STATE_LOOPS_REMOVED={decompiler_stats['state_loops_removed']}")
        if report.static_recovery:
            print(f"LUAST_V1:STATIC={report.static_recovery}")
        else:
            print(f"LUAST_V1:STATES={report.states_reachable}/{report.states_total}")
        return 0
    except (PartialRecovery, UnsupportedLuastVersion) as exc:
        try:
            output_path.unlink(missing_ok=True)
        except OSError:
            pass
        # Emit only stable allowlisted codes, never arbitrary input or parser text.
        reason = "UNSUPPORTED_VARIANT" if isinstance(exc, UnsupportedLuastVersion) else str(exc)
        allowed = {"LEVEL2", "KEY_SCHEDULE", "AMBIGUOUS_STRINGS", "CONTROL_FLOW", "UNSUPPORTED_VARIANT"}
        print("LUAST_V1:ERROR=PARTIAL" + (f";REASON={reason}" if reason in allowed else ""),
              file=sys.stderr)
        return 3
    except Exception:
        try:
            output_path.unlink(missing_ok=True)
        except OSError:
            pass
        print("LUAST_V1:ERROR=FAILED", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
