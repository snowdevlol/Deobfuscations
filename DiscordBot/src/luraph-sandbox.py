#!/usr/bin/python3
"""Fail-closed isolation for the user-provided Luraph capture engine.

The engine DOES execute the uploaded Lua in an instrumented Luau interpreter.
Run it only after Landlock, seccomp and resource limits have been installed.
"""
import importlib.util
import os
import resource
import sys

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('isolation', os.path.join(os.path.dirname(__file__), 'goofy-sandbox.py'))
isolation = importlib.util.module_from_spec(spec)
spec.loader.exec_module(isolation)
stage = 'arguments'
try:
    if len(sys.argv) != 3 or sys.argv[2] not in ('14.3', '14.3-trace', '14.7'):
        raise RuntimeError('invalid arguments')
    work, version = os.path.realpath(sys.argv[1]), sys.argv[2]
    if not os.path.isabs(work) or not os.path.isdir(work):
        raise RuntimeError('invalid work directory')
    stage = 'privileges'
    isolation.no_privileges()
    stage = 'limits'
    isolation.limits()
    # Linux applies NPROC per real UID, so contention fails closed instead of
    # allowing a runaway tree. The outer runner also kills the process group.
    _, hard = resource.getrlimit(resource.RLIMIT_NPROC)
    limit = 128 if hard == resource.RLIM_INFINITY else min(128, hard)
    resource.setrlimit(resource.RLIMIT_NPROC, (limit, limit))
    stage = 'landlock'
    isolation.limit_filesystem(work)
    stage = 'seccomp'
    isolation.limit_syscalls()
    stage = 'exec'
    os.chdir(work)
    os.environ.clear()
    os.environ.update({'PATH': '/usr/bin:/bin', 'HOME': work, 'TMPDIR': os.path.join(work, 'tmp'),
                       'LANG': 'C.UTF-8', 'PYTHONDONTWRITEBYTECODE': '1', 'PYTHONNOUSERSITE': '1',
                       'DEOB_NO_SERVE': '1'})
    sys.stderr.write('LURAPH_SANDBOX_READY\n')
    sys.stderr.flush()
    if version == '14.3':
        os.execv('/usr/bin/python3.11', ['/usr/bin/python3.11', os.path.join(work, 'engine', 'bot_adapter.py'),
                                        os.path.join(work, 'input.lua'), os.path.join(work, 'result.luau')])
    os.execv('/usr/bin/python3.11', ['/usr/bin/python3.11', os.path.join(work, 'engine', 'deob.py'),
                                    os.path.join(work, 'input.lua'), '-o', os.path.join(work, 'result.luau'),
                                    '--obfuscator', 'luraph_v147', '--no-pypy', '--timeout', '60', '--budget', '15'])
except Exception as error:
    code = error.errno if isinstance(error, OSError) and isinstance(error.errno, int) and 0 < error.errno < 256 else 0
    print('LURAPH_SANDBOX_UNAVAILABLE stage=%s errno=%d' % (stage, code), file=sys.stderr)
    sys.exit(125)
