#!/usr/bin/env python3
"""Static, dependency-free adapter for the Hercules deobfuscator bot command."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from deobfhercules import deobfuscate  # noqa: E402
from deobfhercules.constants_output import constants_output  # noqa: E402
from deobfhercules.candidate_source import candidate_source  # noqa: E402
from deobfhercules.readable_preview import readable_preview  # noqa: E402

BANNER = "-- deobfuscated by Arena Deobfuscations (Hercules)\n\n"
DECOMPILER = HERE.parent / "decompiler" / "hercules-decompiler.js"


def run_decompiler(source: str, output_path: Path) -> tuple[bool, str]:
    """Run the bundled static JS decompiler without executing Lua/Luau."""
    node = os.environ.get("NODE_BIN") or shutil.which("node")
    def restore() -> None:
        output_path.write_text(source, encoding="utf-8", newline="\n")

    if not node or not DECOMPILER.is_file():
        return False, "unavailable"
    try:
        with tempfile.TemporaryDirectory(prefix="hercules-decomp-") as work:
            input_path = Path(work) / "recovered.lua"
            input_path.write_text(source, encoding="utf-8", newline="\n")
            proc = subprocess.run(
                [node, str(DECOMPILER), str(input_path), "-o", str(output_path), "-r"],
                cwd=str(DECOMPILER.parent), text=True, capture_output=True,
                timeout=int(os.environ.get("HERCULES_DECOMPILER_TIMEOUT", "90")),
                check=False,
            )
            if proc.returncode == 0 and output_path.is_file() and output_path.stat().st_size:
                return True, "ok"
            restore()
            return False, "failed"
    except (OSError, subprocess.SubprocessError, ValueError):
        try:
            restore()
        except OSError:
            pass
        return False, "failed"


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
    if (report_path is not None and args[2] == "--candidate-or-constants"
            and Path(str(report_path) + ".isolated.txt").resolve() in {input_path.resolve(), output_path.resolve()}):
        return fail("USAGE")
    # Do not allow a stale report from a previous invocation to be mistaken
    # for this result. The report is opt-in and never replaces source output.
    if report_path is not None:
        try:
            report_path.unlink(missing_ok=True)
            if args[2] == "--candidate-or-constants":
                Path(str(report_path) + ".isolated.txt").unlink(missing_ok=True)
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
            # If the entry cannot be connected, retain the constants report and
            # optionally expose independent function candidates as a separate,
            # explicitly non-program diagnostic. Never fill unknown values.
            if (mode == "--candidate-or-constants" and marker == "CONSTANTS"
                    and result.chunk is not None and kind in ("VM", "VM-in-BytecodeEncoder")
                    and os.environ.get("HERCULES_SKIP_DECOMPILER") != "1"):
                isolated_path = Path(str(report_path) + ".isolated.txt")
                try:
                    isolated, generated, _ = candidate_source(result.chunk)
                    raw = isolated.encode("utf-8")
                    if generated and len(raw) <= 2 * 1024 * 1024:
                        fd = os.open(isolated_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
                        with os.fdopen(fd, "wb") as stream:
                            stream.write(raw)
                except Exception:
                    try:
                        isolated_path.unlink(missing_ok=True)
                    except OSError:
                        pass
            return fail(marker)
        # Use only fixed, bounded protocol codes; never echo submitted source
        # or exception text into Discord messages.
        statuses = {"ANALYSIS_REPORT", "UNSUPPORTED_FORMAT", "NO_PAYLOAD", "MALFORMED_VM",
                    "MALFORMED_BYTECODE", "TRUNCATED_PAYLOAD"}
        return fail(result.status if result.status in statuses else "INCOMPLETE")

    recovered = BANNER + result.output.lstrip("\ufeff\r\n")
    try:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(output_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as stream:
            stream.write(recovered)
    except OSError:
        return fail("OUTPUT")

    print(f"HERCULES_V1:MODE={result.mode}")
    if os.environ.get("HERCULES_SKIP_DECOMPILER") != "1":
        ok, state = run_decompiler(recovered, output_path)
        print(f"HERCULES_V1:DECOMPILER={'standalone' if ok else 'fallback'}")
        if not ok:
            print(f"HERCULES_V1:DECOMPILER_STATUS={state}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
