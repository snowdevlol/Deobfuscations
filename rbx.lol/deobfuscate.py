#!/usr/bin/env python3
"""
rbx.lol deobfuscator
--------------------
Usage:
    python3 deobfuscate.py input.lua              # writes input_deobfuscated.lua
    python3 deobfuscate.py input.lua -o out.lua   # custom output path
    python3 deobfuscate.py input.lua --verbose    # print progress to stderr

How it works:
  1. Loads the protected script inside a small Lua 5.1/Luau interpreter written
     in Python (luai.py / luaparse.py), with stubs for the Roblox globals (stubs.py).
  2. Locates the VM's interpreter variants and runs each instruction symbolically
     (vmsem.py) to recover the semantics of every opcode of every prototype.
  3. Builds a register-level IR (ir.py), basic blocks (cfg.py), SSA-like
     variable webs and constant/alias propagation (flow.py).
  4. Recovers control flow (structure.py) and cleans up the AST (fold.py, lift.py):
     anti-tamper junk removal, and/or reconstruction, loop/if recovery,
     local declaration and naming.
  5. Prints one clean Lua file with the header at the top.
"""
import argparse, json, os, shutil, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.setrecursionlimit(20000)

HEADER = '--This File Deobfuscated at Vtrace \u2014 https://discord.gg/pymXGrrxDp\n'

def run_luaobfuscator_backend(input_path, out_path, verbose=False, force=False, source=''):
    node = shutil.which('node')
    has_watermark = any(marker in source for marker in (
        'LuaObfuscator.com', 'Much Love, Ferib', 'Much Love,Ferib'))
    if not node:
        if force or has_watermark:
            raise RuntimeError('LuaObfuscator backend requires Node.js (Termux: pkg install nodejs-lts)')
        return False

    repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    bridge = os.path.join(repo_root, 'LuaObfuscator', 'bridge.js')
    try:
        proc = subprocess.run([node, bridge, os.path.abspath(input_path)],
                              capture_output=True, text=True, check=False)
    except OSError as exc:
        raise RuntimeError('could not start Node.js: %s' % exc) from exc
    if proc.returncode != 0:
        detail = proc.stderr.strip() or 'bridge exited with status %d' % proc.returncode
        raise RuntimeError('LuaObfuscator backend failed: %s' % detail)
    try:
        result = json.loads(proc.stdout)
    except (TypeError, json.JSONDecodeError) as exc:
        detail = proc.stderr.strip() or proc.stdout.strip() or str(exc)
        raise RuntimeError('invalid response from LuaObfuscator backend: %s' % detail) from exc

    status = result.get('status')
    if status == 'not_luaobfuscator':
        if force:
            raise RuntimeError('input was not detected as a supported LuaObfuscator script')
        return False
    if status == 'candidate':
        detection = result.get('detection') or {}
        raise RuntimeError('LuaObfuscator-like input was detected but is incomplete/unsupported (%s)' %
                           (detection.get('reason') or 'unknown detection reason'))
    if status == 'error':
        raise RuntimeError('LuaObfuscator %s deobfuscation failed: %s' %
                           (result.get('family') or 'backend', result.get('error') or 'unknown error'))
    if status != 'ok' or not isinstance(result.get('lua'), str):
        raise RuntimeError('LuaObfuscator backend returned an unexpected result')

    with open(out_path, 'w', encoding='utf-8') as fh:
        fh.write(result['lua'])
    if verbose:
        print('LuaObfuscator detected: %s' % result.get('family', 'unknown'), file=sys.stderr)
    print('Wrote %s' % out_path)
    return True

def main():
    ap = argparse.ArgumentParser(description='Deobfuscate rbx.lol and LuaObfuscator protected Lua scripts.')
    ap.add_argument('input')
    ap.add_argument('-o', '--output')
    ap.add_argument('-v', '--verbose', action='store_true')
    ap.add_argument('--backend', choices=('auto', 'rbx.lol', 'luaobfuscator'), default='auto',
                    help='select a backend (default: auto-detect)')
    a = ap.parse_args()
    out_path = a.output or os.path.splitext(a.input)[0] + '_deobfuscated.lua'
    with open(a.input, 'rb') as fh:
        src = fh.read().decode('latin1')
    log = (lambda *m: print(*m, file=sys.stderr)) if a.verbose else (lambda *m: None)
    if a.backend in ('auto', 'luaobfuscator'):
        try:
            if run_luaobfuscator_backend(a.input, out_path, a.verbose,
                                         force=(a.backend == 'luaobfuscator'), source=src):
                return
        except RuntimeError as e:
            print('Error: %s' % e, file=sys.stderr)
            sys.exit(1)
    from decompile import decompile_source
    try:
        body, main_fn = decompile_source(src, log)
    except Exception as e:
        print('Error: this does not look like a supported rbx.lol VM script (%s: %s)' % (type(e).__name__, e), file=sys.stderr)
        sys.exit(1)
    with open(out_path, 'w', encoding='utf-8') as fh:
        fh.write(HEADER + body)
    print('Wrote %s' % out_path)

if __name__ == '__main__':
    main()
