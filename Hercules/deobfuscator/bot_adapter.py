#!/usr/bin/env python3
"""Static, dependency-free adapter for the Hercules deobfuscator bot command."""
from __future__ import annotations

import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from deobfhercules import deobfuscate  # noqa: E402
from deobfhercules.constants_output import constants_output  # noqa: E402
from deobfhercules.readable_preview import readable_preview  # noqa: E402

BANNER = "-- deobfuscated by Arena Deobfuscations (Hercules)\n\n"


def fail(code: str) -> int:
    # Fixed protocol only: do not echo untrusted Lua or decoder diagnostics.
    print(f"HERCULES_V1:ERROR={code}", file=sys.stderr)
    return 2


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if len(args) not in (2, 4) or (len(args) == 4 and args[2] not in ("--partial-report", "--constants-report", "--candidate-or-constants")):
        return fail("USAGE")

    input_path, output_path = map(Path, args[:2])
    report_path = Path(args[3]) if len(args) == 4 else None
    if report_path is not None and report_path.resolve() in {input_path.resolve(), output_path.resolve()}:
        return fail("USAGE")
    # Do not allow a stale report from a previous invocation to be mistaken
    # for this result. The report is opt-in and never replaces source output.
    if report_path is not None:
        try:
            report_path.unlink(missing_ok=True)
        except OSError:
            return fail("OUTPUT")
    try:
        source = input_path.read_text(encoding="utf-8")
    except (OSError, UnicodeError):
        return fail("INPUT")

    try:
        result = deobfuscate(source)
    except Exception:
        return fail("INTERNAL_ERROR")

    if not result.success or result.mode not in {"source", "decompiled"} or not result.output.strip():
        if (report_path is not None and result.mode == "partial" and result.output.strip()
                and result.status in {"PARTIAL_SUCCESS", "UNSUPPORTED_OPCODE", "RECONSTRUCTION_ERROR"}):
            try:
                mode = args[2]
                marker = "PARTIAL"
                if mode == "--candidate-or-constants":
                    kind = (result.stats or {}).get('payload_kind')
                    text = None
                    if result.chunk is not None and kind in ("VM", "VM-in-BytecodeEncoder"):
                        text, _ = readable_preview(result.chunk, result.status)
                    if text:
                        marker = "CANDIDATE"
                    else:
                        marker = "CONSTANTS"
                        text = constants_output(result.chunk, result.status, kind or 'VM')
                elif mode == "--constants-report":
                    marker = "CONSTANTS"
                    text = constants_output(result.chunk, result.status, (result.stats or {}).get('payload_kind', 'VM'))
                else:
                    text = ("STATIC ANALYSIS ONLY — NOT A DECOMPILED PROGRAM\n"
                            f"Status: {result.status}\n\n" + result.output)
            except Exception:
                return fail("INTERNAL_ERROR")
            try:
                report_path.parent.mkdir(parents=True, exist_ok=True)
                fd = os.open(report_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as stream:
                    stream.write(text)
            except OSError:
                return fail("OUTPUT")
            return fail(marker)
        # Use only fixed, bounded protocol codes; never echo submitted source
        # or exception text into Discord messages.
        statuses = {"ANALYSIS_REPORT", "UNSUPPORTED_FORMAT", "NO_PAYLOAD", "MALFORMED_VM",
                    "MALFORMED_BYTECODE", "TRUNCATED_PAYLOAD"}
        return fail(result.status if result.status in statuses else "INCOMPLETE")

    output = BANNER + result.output.lstrip("\ufeff\r\n")
    try:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(output_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as stream:
            stream.write(output)
    except OSError:
        return fail("OUTPUT")

    print(f"HERCULES_V1:MODE={result.mode}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
