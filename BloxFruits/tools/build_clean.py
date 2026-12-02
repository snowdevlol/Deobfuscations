# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Arena Devs contributors
# Licence scope: see LICENSE at the repository root and BloxFruits/NOTICE.md.

#!/usr/bin/env python3
"""Build BloxFruits.clean.lua from BloxFruits.restored.lua.

The input (BloxFruits.restored.lua) is the full, VM-level deobfuscation of the
original script: it still carries the obfuscator's own runtime at the top of the
file --

    return(function(...)local I,c,J,K,... = bit32,string.byte,...   -- pool / sandbox
    return(function(I,K,G,x,z,...) M,a,F,y,l,w,r,g,n,B,X,s,b,H,C,J,T,k,Y,t,v = 0, ...
    PROTO[<id>] = function(G, x, z) ...                             -- one function per prototype
    ...  return(n(4023262,{}))(K(V))end)(getfenv and getfenv() or _ENV, ...)

This script rewrites that whole file into one plain Lua/Luau chunk:

 1. the encrypted string pool, the base85 decoder and the sandbox bootstrap that
    occupy the first lines are dropped;
 2. they are replaced by a 27-line plain-Lua runtime (register slots, slot
    reference counts, unpack, the prototype dispatcher);
 3. the trailing call into the sandbox is replaced by a direct call of the
    entry prototype;
 4. every prototype gets a register declaration trimmed to the registers it
    actually uses;
 5. `if <cond> then return __S[a]() else return __S[a]() end` collapses to
    `return __S[a]()` (identical arms, no side effect in the condition);
 6. every comment is removed with a lexer-aware scanner (string literals, long
    strings and long comments are left untouched).

Usage:
    python3 build_clean.py [input.lua] [output.lua]

Defaults: ../BloxFruits.restored.lua  ->  ../BloxFruits.clean.lua
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
DEFAULT_IN = HERE.parent / "BloxFruits.restored.lua"
DEFAULT_OUT = HERE.parent / "BloxFruits.clean.lua"

# ---------------------------------------------------------------------------
# 1. the runtime that replaces the obfuscator's pool + sandbox
# ---------------------------------------------------------------------------
PRELUDE = '''local PROTO = {}

local H, B = {}, {}
local slotCount = 0
local function y() slotCount = slotCount + 1; B[slotCount] = 1; return slotCount end
local function X(slot)
  B[slot] = B[slot] - 1
  if B[slot] == 0 then B[slot], H[slot] = nil, nil end
end

local function K(list) return unpack(list) end

local function C(ctx)
  if type(ctx) == "table" then
    for i = 1, #ctx do if ctx[i] then B[ctx[i]] = (B[ctx[i]] or 0) + 1 end end
  end
  return ctx
end

local J
local function stub(state, ctx)
  local keep = C(ctx)
  return function(...) return J(state, {...}, keep) end
end

local s, g, r, b, n, F, t, w, l, a = stub, stub, stub, stub, stub, stub, stub, stub, stub, stub

local I = {}
for key, value in pairs(getfenv()) do I[key] = value end

function J(id, args, ctx)
  local f = PROTO[id]
  if not f then error("unknown prototype " .. tostring(id), 2) end
  return f(args, ctx, K)
end
'''

ENTRY = "return J(4023262, {})\n"

IDENT = r"[A-Za-z_]\w*"
DECL_RE = re.compile(r"^  local ((?:%s)(?:, (?:%s))*)$" % (IDENT, IDENT))
DECL_TD_RE = re.compile(r"^  local TD = \{\}$")
DECL_J_RE = re.compile(r"^  local J(?: .*)?$")

# `if <cond> then  return __S[a]()  else  return __S[a]()  end` with equal arms
SAME_ARM_RE = re.compile(
    r"(?P<i>[ \t]*)if (?P<c>[^\n]+?) then\n"
    r"[ \t]*return (?P<s>__S\[\d+\]\(\))\n"
    r"[ \t]*else\n"
    r"[ \t]*return (?P=s)\n"
    r"[ \t]*end\n"
)


def strip_comments(src: str) -> str:
    """Remove every comment, leaving strings / long strings untouched."""
    out: list[str] = []
    i, n = 0, len(src)
    while i < n:
        c = src[i]
        if c == "[":
            m = re.match(r"\[(=*)\[", src[i:i + 200])
            if m:
                close = "]" + m.group(1) + "]"
                end = src.find(close, i + len(m.group(0)))
                if end < 0:
                    out.append(src[i:])
                    break
                out.append(src[i:end + len(close)])
                i = end + len(close)
                continue
        if c in "\"'":
            q = c
            out.append(c)
            i += 1
            while i < n:
                out.append(src[i])
                if src[i] == "\\":
                    if i + 1 < n:
                        out.append(src[i + 1])
                    i += 2
                    continue
                if src[i] == q:
                    i += 1
                    break
                i += 1
            continue
        if c == "-" and src.startswith("--", i):
            m = re.match(r"--\[(=*)\[", src[i:i + 200])
            if m:
                close = "]" + m.group(1) + "]"
                end = src.find(close, i + len(m.group(0)))
                i = n if end < 0 else end + len(close)
                continue
            j = src.find("\n", i)
            if j < 0:
                j = n
            # keep the newline; drop trailing blanks on the line
            k = len(out)
            while k > 0 and out[k - 1] in " \t":
                k -= 1
            del out[k:]
            i = j
            continue
        out.append(c)
        i += 1
    text = "".join(out)
    # squeeze blank lines left behind
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text


def split_protos(lines: list[str]) -> tuple[list[str], list[list[str]], int]:
    """Return (head, proto_blocks, tail_index); a block ends at a column-0 `end`."""
    start = next(i for i, l in enumerate(lines) if l.startswith("PROTO["))
    tail = next(i for i, l in enumerate(lines) if "return(n(4023262" in l)
    blocks: list[list[str]] = []
    cur: list[str] | None = None
    for line in lines[start:tail]:
        if line.startswith("PROTO["):
            cur = [line]
            continue
        if cur is not None:
            cur.append(line)
            if line == "end":
                blocks.append(cur)
                cur = None
    if cur:
        blocks.append(cur)
    return lines[:start], blocks, tail


def tidy_registers(block: list[str]) -> list[str]:
    """Drop registers a prototype never reads (declaration lines only)."""
    cut = 1  # block[0] is the `PROTO[..] = function` header
    while cut < len(block) and block[cut].startswith("  local"):
        cut += 1
    decls, body = block[:cut], "\n".join(block[cut:])
    kept: list[str] = []
    for line in decls:
        if DECL_TD_RE.match(line):
            if re.search(r"(?<![\w.])TD(?![\w])", body):
                kept.append(line)
            continue
        m = DECL_RE.match(line)
        if m:
            names = [x.strip() for x in m.group(1).split(",")]
            use = [x for x in names
                   if re.search(r"(?<![\w.])%s(?![\w])" % re.escape(x), body)]
            if use:
                kept.append("  local " + ", ".join(use))
            continue
        if line.startswith("  local ARG = "):
            if re.search(r"(?<![\w.])ARG\(", body):
                kept.append(line)
            continue
        if DECL_J_RE.match(line):
            if re.search(r"(?<![\w.])J(?![\w])", body):
                kept.append("  local J")
            continue
        kept.append(line)
    return kept + block[cut:]


def main() -> int:
    src_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_IN
    out_path = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_OUT

    raw = src_path.read_text(encoding="utf-8", errors="surrogateescape")
    lines = raw.split("\n")

    head, blocks, tail = split_protos(lines)
    print("input      : %s (%d lines, %d prototypes)" % (src_path, len(lines), len(blocks)))
    print("machine    : %d header lines dropped (pool + sandbox bootstrap)" % len(head))

    text = "\n".join(l for b in blocks for l in b)
    text, collapsed = SAME_ARM_RE.subn(lambda m: "%sreturn %s\n" % (m.group("i"), m.group("s")), text)
    print("branches   : %d identical if/else pairs collapsed" % collapsed)

    # re-split after the branch pass, then tidy registers
    out_blocks: list[list[str]] = []
    cur: list[str] | None = None
    for line in text.split("\n"):
        if line.startswith("PROTO["):
            cur = [line]
            continue
        if cur is not None:
            cur.append(line)
            if line == "end":
                out_blocks.append(cur)
                cur = None
    if cur:
        out_blocks.append(cur)
    before = sum(1 for b in out_blocks for l in b)
    out_blocks = [tidy_registers(b) for b in out_blocks]
    after = sum(1 for b in out_blocks for l in b)
    print("registers  : %d declaration lines dropped (%d -> %d lines)" % (before - after, before, after))

    program = PRELUDE + "\n" + "\n".join("\n".join(b) for b in out_blocks) + "\n" + ENTRY

    program = strip_comments(program)

    # structural pass: rebuild control flow out of the per-state closures where it
    # can be proved, leaving every other prototype exactly as it is
    import reloop

    program, stats = reloop.process(program)
    print("structure  : %d / %d prototypes rebuilt, %d left as a state machine"
          % (stats["converted"], stats["total"], len(stats["failed"])))
    if not program.endswith("\n"):
        program += "\n"
    out_path.write_text(program, encoding="utf-8", errors="surrogateescape")

    print("output     : %s (%d bytes, %d lines)" % (out_path, len(program), program.count("\n")))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
