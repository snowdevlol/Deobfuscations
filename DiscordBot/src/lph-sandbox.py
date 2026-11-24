#!/usr/bin/python3
"""Fail-closed OS isolation for the unmodified dynamic Luraph worker.

Landlock and seccomp are inherited by Node, Python, bash and Luau children.
This is defense in depth, not protection against kernel/runtime vulnerabilities.
"""
import ctypes
import importlib.util
import os
import resource
import sys

spec = importlib.util.spec_from_file_location('isolation', os.path.join(os.path.dirname(__file__), 'goofy-sandbox.py'))
iso = importlib.util.module_from_spec(spec)
spec.loader.exec_module(iso)


def filesystem(work, node):
    abi = iso.syscall(iso.SYS_CREATE_RULESET, 0, 0, 1)
    if abi < 2:
        raise RuntimeError('Landlock ABI 2 required')
    handled = (1 << 14) - 1
    if abi >= 3: handled |= iso.TRUNCATE
    if abi >= 5: handled |= iso.IOCTL_DEV
    rules = iso.Ruleset(handled)
    fd = iso.syscall(iso.SYS_CREATE_RULESET, ctypes.byref(rules), ctypes.sizeof(rules), 0)
    try:
        def allow(location, perms):
            opened = os.open(location, os.O_PATH | os.O_CLOEXEC)
            try:
                entry = iso.PathBeneath(perms, opened)
                iso.syscall(iso.SYS_ADD_RULE, fd, 1, ctypes.byref(entry), 0)
            finally:
                os.close(opened)
        rw = iso.EXECUTE | iso.WRITE | iso.READ | iso.READ_DIR | iso.REMOVE_DIR | iso.REMOVE_FILE | iso.MAKE_DIR | iso.MAKE_REG | iso.MAKE_SYM | iso.REFER
        if abi >= 3: rw |= iso.TRUNCATE
        allow(work, rw)
        for directory in ('/usr/lib', '/usr/lib64'):
            if os.path.isdir(directory): allow(directory, iso.EXECUTE | iso.READ | iso.READ_DIR)
        for binary in (node, '/usr/bin/python3.11', '/bin/bash'):
            allow(binary, iso.EXECUTE | iso.READ)
        dev = iso.READ | iso.WRITE | (iso.IOCTL_DEV if abi >= 5 else 0)
        allow('/dev/null', dev)
        iso.syscall(iso.SYS_RESTRICT_SELF, fd, 0)
    finally:
        os.close(fd)


def syscalls():
    # Node uses socketpair for child stdio. Permit only local anonymous pairs;
    # socket, connect, bind, listen and accept remain blocked, including AF_UNIX.
    import errno
    import platform
    arch = platform.machine().lower()
    common = [424,425,426,427,428,429,430,431,432,433,434,438,440,442]
    if arch in ('x86_64','amd64'):
        audit, pair = 0xC000003E, 53
        blocked = list(range(41,56)) + [101,109,112,165,166,200,234,248,249,250,272,288,298,299,303,304,307,308,310,311,312,321,323] + common
    elif arch in ('aarch64','arm64'):
        audit, pair = 0xC00000B7, 199
        blocked = list(range(198,213)) + [39,40,97,117,130,131,154,157,217,218,219,241,242,243,264,265,268,269,270,271,272,280,282,417] + common
    else: raise RuntimeError('unsupported architecture')
    blocked.remove(pair)
    ins=[iso.Filter(0x20,0,0,4),iso.Filter(0x15,1,0,audit),iso.Filter(0x06,0,0,0x80000000),iso.Filter(0x20,0,0,0)]
    if audit==0xC000003E: ins += [iso.Filter(0x45,0,1,0x40000000),iso.Filter(0x06,0,0,0x00050000|errno.EPERM)]
    # If socketpair, require its domain argument to equal AF_UNIX (1).
    ins += [iso.Filter(0x15,0,3,pair),iso.Filter(0x20,0,0,16),iso.Filter(0x15,1,0,1),
            iso.Filter(0x06,0,0,0x00050000|errno.EPERM),iso.Filter(0x20,0,0,0)]
    for nr in sorted(set(blocked)):
        ins += [iso.Filter(0x15,0,1,nr),iso.Filter(0x06,0,0,0x00050000|errno.EPERM)]
    ins.append(iso.Filter(0x06,0,0,0x7FFF0000))
    array=(iso.Filter*len(ins))(*ins)
    program=iso.Program(len(ins),array)
    iso.prctl(iso.PR_SET_SECCOMP,iso.SECCOMP_MODE_FILTER,ctypes.byref(program))


stage = 'arguments'

def main():
    global stage
    if len(sys.argv) != 3: raise RuntimeError('invalid arguments')
    work, node = map(os.path.realpath, sys.argv[1:])
    if not os.path.isdir(work) or not os.path.isfile(node): raise RuntimeError('missing runtime')
    # The wrapper must be PID 1 in a fresh namespace: worker kill() calls then
    # cannot signal any host processes, and killing PID 1 reaps all descendants.
    stage = 'pid-namespace'
    if os.getpid() != 1: raise RuntimeError('private PID namespace required')
    stage = 'no-new-privileges'
    iso.no_privileges()
    stage = 'resource-limits'
    for kind, target in ((resource.RLIMIT_AS, 6 * 1024 ** 3), (resource.RLIMIT_FSIZE, 32 * 1024 ** 2),
                         (resource.RLIMIT_CPU, 180), (resource.RLIMIT_NOFILE, 128), (resource.RLIMIT_CORE, 0)):
        hard = resource.getrlimit(kind)[1]
        value = target if hard == resource.RLIM_INFINITY else min(target, hard)
        resource.setrlimit(kind, (value, value))
    stage = 'landlock'
    filesystem(work, node)
    stage = 'seccomp'
    syscalls()
    stage = 'working-directory'
    os.chdir(work)
    os.environ.clear()
    os.environ.update({'PATH':'/usr/bin:/bin', 'HOME':work, 'TMPDIR':os.path.join(work, 'tmp'),
                       'LANG':'C.UTF-8', 'PYTHON_BIN':'/usr/bin/python3.11', 'PYTHONDONTWRITEBYTECODE':'1',
                       'PYTHONNOUSERSITE':'1', 'NODE_OPTIONS':'--max-old-space-size=384', 'OPENSSL_CONF':'/dev/null',
                       'DEOB_LUAU_MEM_KB':'2097152'})
    sys.stderr.write('LPH_SANDBOX_READY\n'); sys.stderr.flush()
    os.execv(node, [node, os.path.join(work,'engine','deob.js'), os.path.join(work,'input.lua'), '-o', os.path.join(work,'result.luau')])

if __name__ == '__main__':
    try: main()
    except Exception as error:
        # Fixed stage and numeric errno only: never log paths, input or secrets.
        number = error.errno if isinstance(error, OSError) and isinstance(error.errno, int) else 0
        print(f'LPH_SANDBOX_UNAVAILABLE stage={stage} errno={number}', file=sys.stderr)
        sys.exit(125)
