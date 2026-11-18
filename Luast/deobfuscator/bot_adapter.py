#!/usr/bin/env python3
"""Arena bot adapter for the Luast v1 deobfuscator.

This adapter statically parses/deobfuscates source and never executes Lua/Luau.
"""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

from luastdeob.pipeline import UnsupportedLuastVersion, deobfuscate

MAX_INPUT_BYTES = 4 * 1024 * 1024
MAX_OUTPUT_BYTES = 8 * 1024 * 1024
BANNER = "-- Deobfuscated by Arena Deobfuscations (Luast Deobfuscation)\n"
STATIC_DATA_BANNER = (
    "-- Static Luast data dump; this is NOT reconstructed source.\n"
    "-- Use the constant pool and decoded arrays with a downstream decompiler.\n"
)


class PartialRecovery(Exception):
    """The engine reported output that cannot safely be presented as complete."""


def _static_summary(report) -> str:
    """Return a small readable artifact; never expose the opaque pool/blobs."""
    return "\n".join([
        "-- Static Luast data dump; this is NOT reconstructed source.",
        "-- Static Luast analysis summary; opaque Constant/Base85 bytes are omitted.",
        "-- The encrypted Constant/Base85 payload was intentionally omitted.",
        "return {",
        "  format = \"luast-static-summary-v1\",",
        "  source_recovered = false,",
        f"  constant_pool_entries = {report.consts},",
        f"  vm_states_decoded = {report.states_total},",
        f"  vm_states_reachable = {report.states_reachable},",
        f"  pool_shuffles = {report.shuffles},",
        "  post_base85_layout = \"parsed\",",
        "  recovery_blocker = \"lazy-value VM, buffer payload decrypt, and final dispatch not statically lifted\",",
        "  note = \"This report is metadata only; it is not executable recovered program code.\",",
        "}",
        "",
    ])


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

        output, report = deobfuscate(source)
        has_vm_recovery = report.states_total > 0 and report.states_reachable > 0
        if not output.strip() or (not has_vm_recovery and not report.static_recovery):
            raise PartialRecovery()
        is_static_data = report.output_kind == "static-data"
        if is_static_data:
            # Replace the opaque multi-megabyte dump with a small readable
            # metadata artifact. It is explicitly not source and contains no
            # encrypted Constant/Base85 bytes.
            output = _static_summary(report)
        else:
            if any(getattr(item, "ambiguous", False) for item in report.strings):
                raise PartialRecovery()
            if "[deobf] unstructured jump" in output.lower():
                raise PartialRecovery()
            if any("key-derivation pipeline not recognised" in str(w).lower() for w in report.warnings):
                raise PartialRecovery()

        output = (STATIC_DATA_BANNER if is_static_data else BANNER) + output.lstrip("\ufeff\r\n")
        if len(output.encode("utf-8")) > _limit("LUAST_MAX_OUTPUT_BYTES", MAX_OUTPUT_BYTES):
            raise ValueError("output size limit")
        _atomic_write(output_path, output)
        print("LUAST_V1:MODE=static-data" if is_static_data else "LUAST_V1:MODE=source")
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
        detail = str(exc).strip()
        print("LUAST_V1:ERROR=PARTIAL" + (f";DETAIL={detail}" if detail else ""),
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
