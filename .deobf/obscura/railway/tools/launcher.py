"""Platform-aware resolution for the bundled Luau tools.

The package ships Windows executables in `tools/` (`luau.exe`, `luau-compile.exe`,
`luau-analyze.exe`, `luau-ast.exe`).  Those are PE binaries: they cannot execute
on a Linux container such as Railway.  Nothing in the toolchain calls them (the
fetch/deobfuscation path is pure Python), but when they are needed this resolver
finds a working binary in a predictable order:

    1. $LUAU_TOOLS_DIR/<name>
    2. tools/linux/<name>            (provisioned by the Docker image)
    3. tools/macos/<name>
    4. tools/<name>.exe              (Windows bundle only)
    5. <name> on $PATH               (system install)

Usage:
    python tools/launcher.py --selftest
    python -c "from tools.launcher import resolve; print(resolve('luau'))"
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

NAMES = ("luau", "luau-compile", "luau-analyze", "luau-ast")
HERE = Path(__file__).resolve().parent


class ToolMissing(RuntimeError):
    pass


def candidates(name: str):
    env_dir = os.environ.get("LUAU_TOOLS_DIR")
    if env_dir:
        yield Path(env_dir) / name
    if os.name == "nt":
        yield HERE / f"{name}.exe"
    else:
        yield HERE / "linux" / name
        yield HERE / "darwin" / name
        yield HERE / name
        found = shutil.which(name)
        if found:
            yield Path(found)


def resolve(name: str) -> Path:
    """Return an executable path for `name`, or raise ToolMissing."""
    if name not in NAMES:
        raise ToolMissing(f"unknown tool {name!r}; expected one of {NAMES}")
    for path in candidates(name):
        if path.is_file() and os.access(path, os.X_OK):
            return path
    raise ToolMissing(
        f"{name} is not available on this platform ({sys.platform}).\n"
        "The bundled tools/*.exe files are Windows-only. On Linux/macOS either:\n"
        "  - build the image from the provided Dockerfile (installs official "
        "Luau binaries into tools/linux), or\n"
        "  - set LUAU_TOOLS_DIR to a directory holding the official binaries, or\n"
        "  - pip/apt install a `luau` binary on PATH.\n"
        "Fetching and deobfuscating never require these tools."
    )


def run(name: str, *args: str, **kwargs) -> subprocess.CompletedProcess:
    return subprocess.run([str(resolve(name)), *args], check=False, **kwargs)


def selftest() -> int:
    rc = 0
    for name in NAMES:
        try:
            path = resolve(name)
        except ToolMissing as exc:
            print(f"missing  {name:14s} {exc}".splitlines()[0])
            rc = 1
            continue
        proc = subprocess.run([str(path), "--help"], capture_output=True, text=True, timeout=30)
        ok = proc.returncode == 0 or bool(proc.stdout or proc.stderr)
        print(f"ok       {name:14s} {path}")
        rc |= 0 if ok else 1
    return rc


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        raise SystemExit(selftest())
    print("usage: python tools/launcher.py --selftest")
