#!/usr/bin/python3
"""Fail-closed sandbox for static ExFuscator analysis; never executes Lua."""
import importlib.util
import os
import sys

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('isolation', os.path.join(os.path.dirname(__file__), 'goofy-sandbox.py'))
isolation = importlib.util.module_from_spec(spec)
spec.loader.exec_module(isolation)
stage = 'arguments'
try:
    if len(sys.argv) < 2 or len(sys.argv) > 24:
        raise RuntimeError('invalid arguments')
    work = os.path.realpath(sys.argv[1])
    flags = sys.argv[2:]
    unconfined = bool(flags and flags[0] == '--unconfined')
    if unconfined:
        flags = flags[1:]
    readable_only = flags == ['--reading-aid']
    source_only = flags == ['--source-reconstruction']
    if readable_only or source_only:
        flags = []
    allowed = {'decoy', 'opaque', 'resolve', 'branches', 'unflatten', 'states', 'upvalues',
               'loops', 'numeric-loops', 'linear', 'block-constants', 'deadcode', 'barrier', 'expressions',
               'format', 'entry', 'close'}
    for flag in flags:
        if flag == '--report' or (flag.startswith('--no-') and flag[5:] in allowed):
            continue
        if flag.startswith('--quarantine=') and all(x in allowed for x in flag[13:].split(',')):
            continue
        raise RuntimeError('invalid cleanup option')
    if not os.path.isabs(work) or not os.path.isdir(work):
        raise RuntimeError('invalid work directory')
    if not unconfined:
        stage = 'privileges'
        isolation.no_privileges()
    stage = 'limits'
    isolation.limits()
    if not unconfined:
        stage = 'landlock'
        isolation.limit_filesystem(work)
        stage = 'seccomp'
        isolation.limit_syscalls()
    stage = 'exec'
    os.chdir(work)
    os.environ.clear()
    os.environ.update({'PATH': '/usr/bin:/bin', 'HOME': work, 'TMPDIR': os.path.join(work, 'tmp'),
                       'LANG': 'C.UTF-8', 'PYTHONDONTWRITEBYTECODE': '1', 'PYTHONNOUSERSITE': '1',
                       'PYTHONPATH': os.path.join(work, 'deps')})
    sys.stderr.write('EXF_ENGINE_READY\n' if unconfined else 'EXF_SANDBOX_READY\n')
    sys.stderr.flush()
    if source_only:
        os.execv('/usr/bin/python3.11', ['/usr/bin/python3.11', os.path.join(work, 'ExFuscator', 'decompiler.py'),
                                        os.path.join(work, 'input.lua'), '-o', os.path.join(work, 'result.source.lua'),
                                        '--report', os.path.join(work, 'result.analysis.json'), '--mode', 'source',
                                        '--target', 'lua52', '--input-kind', 'vm'])
    if readable_only:
        os.execv('/usr/bin/python3.11', ['/usr/bin/python3.11', os.path.join(work, 'ExFuscator', 'structure.py'),
                                        os.path.join(work, 'result.lua'), '-o', os.path.join(work, 'result.readable.lua'),
                                        '--already-cleaned'])
    os.execv('/usr/bin/python3.11', ['/usr/bin/python3.11', os.path.join(work, 'ExFuscator', 'bot_dispatch.py'),
                                    os.path.join(work, 'input.lua'), '-o', os.path.join(work, 'result.lua'), *flags])
except Exception as error:
    code = error.errno if isinstance(error, OSError) and isinstance(error.errno, int) and 0 < error.errno < 256 else 0
    print('EXF_SANDBOX_UNAVAILABLE stage=%s errno=%d' % (stage, code), file=sys.stderr)
    sys.exit(125)
