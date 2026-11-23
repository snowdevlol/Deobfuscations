#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Optional Lua 5.1 compiler and unluac round trip; never executes a chunk.

This is separate from IronBrew VM extraction. unluac accepts Lua bytecode,
not an IronBrew VM image, and does not establish equivalence or shorter output.
External executables/JARs must be trusted. This is not an OS sandbox.
"""
from __future__ import annotations

import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

from image import InvalidImage, atomic_write, parse_source

MAX_SOURCE = 1024 * 1024
MAX_OUTPUT = 4 * 1024 * 1024
DEFAULT_JAR = Path(__file__).resolve().parents[1] / 'DiscordBot' / 'vendor' / 'unluac-2025-10-20.jar'


def _limit_file_size():
    try:
        import resource
        resource.setrlimit(resource.RLIMIT_FSIZE, (MAX_OUTPUT, MAX_OUTPUT))
    except ImportError:
        pass


def _execute(command, input_bytes, stdout_path, stderr_path, timeout):
    try:
        with stdout_path.open('wb') as out, stderr_path.open('wb') as err:
            proc = subprocess.run(command, input=input_bytes, stdout=out, stderr=err,
                                  timeout=timeout, check=False,
                                  preexec_fn=_limit_file_size if os.name == 'posix' else None)
    except subprocess.TimeoutExpired as exc:
        raise InvalidImage('external tool timed out') from exc
    if proc.returncode != 0:
        detail = stderr_path.read_bytes()[:4096].decode('utf-8', 'replace').strip()
        raise InvalidImage(f'external tool failed ({proc.returncode}): {detail}')
    if stdout_path.stat().st_size > MAX_OUTPUT:
        raise InvalidImage('external tool output exceeds limit')


def _exe(value):
    found = shutil.which(value)
    if not found:
        raise InvalidImage(f'executable not found: {value}')
    return Path(found).resolve()


def _check_paths(inputs, outputs):
    resolved_inputs = [p.resolve() for p in inputs]
    resolved_outputs = [p.resolve() for p in outputs]
    if len(set(resolved_outputs)) != len(resolved_outputs) or set(resolved_inputs) & set(resolved_outputs):
        raise InvalidImage('outputs must not overwrite inputs, tools, or each other')
    # resolve() catches symlinks; samefile also catches existing hard links.
    for i, output in enumerate(outputs):
        for other in inputs + outputs[:i]:
            if output.exists() and other.exists() and os.path.samefile(output, other):
                raise InvalidImage('outputs must not overwrite inputs, tools, or each other')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Lua 5.1 source; compiled but never executed')
    parser.add_argument('--luac', default='luac', help='trusted Lua 5.1 luac executable')
    parser.add_argument('--bytecode-out', type=Path, help='save standard Lua 5.1 bytecode')
    parser.add_argument('--unluac-out', type=Path, help='save unverified unluac source from compiled bytecode')
    parser.add_argument('--unluac-jar', type=Path, default=DEFAULT_JAR)
    parser.add_argument('--java', default='java', help='trusted Java executable for unluac')
    parser.add_argument('--timeout', type=int, default=15, help='seconds per external tool (1–60)')
    args = parser.parse_args(argv)
    try:
        outputs = [p for p in (args.bytecode_out, args.unluac_out) if p is not None]
        if not outputs or not 1 <= args.timeout <= 60:
            raise InvalidImage('provide an output and a timeout between 1 and 60 seconds')
        luac = _exe(args.luac)
        inputs = [args.source, luac]
        java = None
        if args.unluac_out:
            java = _exe(args.java)
            if not args.unluac_jar.is_file():
                raise InvalidImage('unluac JAR not found')
            inputs += [java, args.unluac_jar]
        _check_paths(inputs, outputs)
        with args.source.open('rb') as f:
            source = f.read(MAX_SOURCE + 1)
        if len(source) > MAX_SOURCE:
            raise InvalidImage('source exceeds size limit')
        with tempfile.TemporaryDirectory(prefix='ib2-bytecode-') as tmp:
            work = Path(tmp)
            chunk, stdout, stderr = work / 'chunk.luac', work / 'stdout', work / 'stderr'
            _execute([str(luac), '-o', str(chunk), '-'], source, stdout, stderr, args.timeout)
            if not chunk.is_file() or chunk.stat().st_size > MAX_OUTPUT:
                raise InvalidImage('invalid or oversized compiled chunk')
            bytecode = chunk.read_bytes()
            if not bytecode.startswith(b'\x1bLua\x51'):
                raise InvalidImage('compiler must produce standard Lua 5.1 bytecode')
            result = None
            if args.unluac_out:
                _execute([str(java), '-Xmx128m', '-jar', str(args.unluac_jar.resolve()), str(chunk)],
                         None, stdout, stderr, args.timeout)
                result = stdout.read_bytes()
                if len(result) > MAX_SOURCE:
                    raise InvalidImage('unluac source exceeds size limit')
                parse_source(result)  # strict syntax check only; not semantic validation
                result = b'-- Unverified unluac round trip; semantics are not proven.\n' + result
            if args.bytecode_out:
                atomic_write(args.bytecode_out, bytecode)
            if args.unluac_out:
                atomic_write(args.unluac_out, result)
        print('Compiled/decompiled without executing the Lua chunk; results are unverified.')
        return 0
    except (OSError, ValueError, RecursionError, subprocess.SubprocessError) as exc:
        print(f'error: {exc}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
