#!/usr/bin/env python3
"""Fail-closed Linux isolation for the separate ExFuscator Env runner.

Runs only the single-process Luau WASM recorder in a private job directory.
Landlock restricts files, seccomp denies networking/process creation except
threads, and resource limits bound execution. This is defense in depth, not
protection against kernel or runtime vulnerabilities.
"""
import ctypes
import errno
import importlib.util
import os
import platform
import resource
import sys

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('sandbox_base', os.path.join(os.path.dirname(__file__), 'sandbox_base.py'))
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)


def main():
    if len(sys.argv) != 3:
        raise RuntimeError('invalid arguments')
    work, node = map(os.path.realpath, sys.argv[1:])
    if not os.path.isdir(work) or not os.path.isfile(node) or not os.path.isabs(work):
        raise RuntimeError('invalid runtime paths')
    if platform.machine().lower() not in ('x86_64', 'amd64'):
        raise RuntimeError('unsupported architecture')
    s.no_privileges()
    for key, value in ((resource.RLIMIT_AS, 12 * 1024**3), (resource.RLIMIT_CPU, 45),
                       (resource.RLIMIT_FSIZE, 8 * 1024**2), (resource.RLIMIT_NOFILE, 128),
                       (resource.RLIMIT_CORE, 0)):
        _, hard = resource.getrlimit(key)
        target = value if hard == resource.RLIM_INFINITY else min(value, hard)
        resource.setrlimit(key, (target, target))

    abi = s.syscall(s.SYS_CREATE_RULESET, 0, 0, 1)
    if abi < 2:
        raise RuntimeError('Landlock ABI 2 required')
    handled = (1 << 14) - 1
    if abi >= 3: handled |= s.TRUNCATE
    if abi >= 5: handled |= s.IOCTL_DEV
    cfg = s.Ruleset(handled)
    fd = s.syscall(s.SYS_CREATE_RULESET, ctypes.byref(cfg), ctypes.sizeof(cfg), 0)
    try:
        def allow(location, permissions):
            handle = os.open(location, os.O_PATH | os.O_CLOEXEC)
            try:
                rule = s.PathBeneath(permissions, handle)
                s.syscall(s.SYS_ADD_RULE, fd, 1, ctypes.byref(rule), 0)
            finally:
                os.close(handle)
        rw = s.EXECUTE | s.READ | s.READ_DIR | s.WRITE | s.REMOVE_DIR | s.REMOVE_FILE | s.MAKE_DIR | s.MAKE_REG | s.MAKE_SYM | s.REFER
        if abi >= 3: rw |= s.TRUNCATE
        allow(work, rw)
        allow('/usr/lib', s.EXECUTE | s.READ | s.READ_DIR)
        if os.path.exists('/usr/lib64'): allow('/usr/lib64', s.EXECUTE | s.READ | s.READ_DIR)
        allow(node, s.EXECUTE | s.READ)
        allow('/dev/null', s.READ | s.WRITE | (s.IOCTL_DEV if abi >= 5 else 0))
        s.syscall(s.SYS_RESTRICT_SELF, fd, 0)
    finally:
        os.close(fd)

    # No network, fork/vfork, ptrace, namespaces, kernel interfaces or x32.
    # Node needs threads: clone is allowed only with CLONE_THREAD and CLONE_VM.
    # Return ENOSYS for clone3 so glibc falls back to the filtered clone syscall.
    blocked = list(range(41, 56)) + [57, 58, 62, 101, 109, 112, 165, 166, 200, 234,
        248, 249, 250, 272, 288, 298, 299, 303, 304, 307, 308, 310, 311, 312,
        321, 323, 424, 425, 426, 427, 428, 429, 430, 431, 432, 433, 434, 438, 440, 442]
    ins = [s.Filter(0x20, 0, 0, 4), s.Filter(0x15, 1, 0, 0xC000003E),
           s.Filter(0x06, 0, 0, 0x80000000), s.Filter(0x20, 0, 0, 0),
           s.Filter(0x45, 0, 1, 0x40000000), s.Filter(0x06, 0, 0, 0x00050000 | errno.EPERM),
           s.Filter(0x15, 0, 1, 435), s.Filter(0x06, 0, 0, 0x00050000 | errno.ENOSYS)]
    for number in sorted(set(blocked)):
        ins += [s.Filter(0x15, 0, 1, number), s.Filter(0x06, 0, 0, 0x00050000 | errno.EPERM)]
    ins += [s.Filter(0x15, 0, 4, 56), s.Filter(0x20, 0, 0, 16),
            s.Filter(0x54, 0, 0, 0x10100), s.Filter(0x15, 1, 0, 0x10100),
            s.Filter(0x06, 0, 0, 0x00050000 | errno.EPERM), s.Filter(0x06, 0, 0, 0x7fff0000)]
    array = (s.Filter * len(ins))(*ins)
    program = s.Program(len(ins), array)
    s.prctl(s.PR_SET_SECCOMP, s.SECCOMP_MODE_FILTER, ctypes.byref(program))
    os.chdir(work)
    os.environ.clear()
    os.environ.update({'PATH': '/usr/bin:/bin', 'LANG': 'C.UTF-8', 'HOME': work,
                       'TMPDIR': work, 'OPENSSL_CONF': '/dev/null'})
    print('EXF_ENV_SANDBOX_READY', file=sys.stderr, flush=True)
    os.execv(node, [node, '--max-old-space-size=192', '--wasm-max-mem-pages=4096', 'runner.mjs'])


if __name__ == '__main__':
    try:
        main()
    except Exception:
        print('EXF_ENV_SANDBOX_UNAVAILABLE', file=sys.stderr)
        sys.exit(1)
