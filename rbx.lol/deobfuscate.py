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
import argparse, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.setrecursionlimit(20000)

HEADER = '-- Arena Deobfuscation\n'

def main():
    ap = argparse.ArgumentParser(description='Deobfuscate rbx.lol protected Lua scripts.')
    ap.add_argument('input')
    ap.add_argument('-o', '--output')
    ap.add_argument('-v', '--verbose', action='store_true')
    ap.add_argument('--no-rename', action='store_true', help='skip the conservative Lua/Luau semantic rename pass')
    ap.add_argument('--report-review', action='store_true', help='emit fixed review status codes for integrations')
    a = ap.parse_args()
    out_path = a.output or os.path.splitext(a.input)[0] + '_deobfuscated.lua'
    with open(a.input, 'rb') as fh:
        src = fh.read().decode('latin1')
    log = (lambda *m: print(*m, file=sys.stderr)) if a.verbose else (lambda *m: None)
    from decompile import decompile_source
    try:
        body, main_fn = decompile_source(src, log)
    except Exception as e:
        print('Error: this does not look like a supported rbx.lol VM script (%s: %s)' % (type(e).__name__, e), file=sys.stderr)
        sys.exit(1)
    for warning in getattr(main_fn, 'warnings', []):
        print('Warning: ' + warning, file=sys.stderr)
    if not a.no_rename:
        try:
            renamer_root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'Renamer')
            sys.path.insert(0, renamer_root)
            from renamer.variable_renamer import rename_source
            renamed = rename_source(body)
            if renamed.validated:
                body = renamed.source
                log('Applied conservative semantic rename pass (%d edits)' % len(renamed.renames))
            else:
                log('Semantic rename pass rolled back; keeping decompiler output')
        except Exception as e:
            log('Semantic rename pass unavailable: %s' % e)
    with open(out_path, 'w', encoding='utf-8') as fh:
        fh.write(HEADER + body)
    if a.report_review:
        warnings = getattr(main_fn, 'warnings', None)
        code = 'unavailable' if not isinstance(warnings, list) else ('warning' if warnings else 'ok')
        print('RBXLOL_REVIEW_V1:' + code)
    print('Wrote %s' % out_path)

if __name__ == '__main__':
    main()
