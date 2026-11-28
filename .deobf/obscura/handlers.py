"""Extract the Obscura handler table (`lah`) statically.

Handlers are registered as `lah[<name>]=function(a,b,c,pc) ... end`, where
`<name>` is a local holding the numeric slot.  Emits slot -> body plus the
opcode -> slot map (`laf`), so a known opcode table can be cross-checked.

    python3 .deobf/obscura/handlers.py artifacts/obscura-payload.txt
"""

from __future__ import annotations

import json
import re
import sys

OPENERS = {"function", "do", "if", "repeat"}
CLOSERS = {"end", "until"}


def tokenize(src: str):
    """[(kind, value, start, end)] with comments/strings skipped."""
    i, n, out = 0, len(src), []
    while i < n:
        c = src[i]
        if c in "\"'":
            q, j = c, i + 1
            while j < n and src[j] != q:
                j += 2 if src[j] == "\\" else 1
            out.append(("str", "", i, min(j + 1, n)))
            i = j + 1
            continue
        if src.startswith("--", i):
            j = src.find("\n", i)
            i = n if j < 0 else j + 1
            continue
        m = re.match(r"[A-Za-z_]\w*", src[i:])
        if m:
            out.append(("id", m.group(0), i, i + m.end()))
            i += m.end()
            continue
        m = re.match(r"\d+", src[i:])
        if m:
            out.append(("num", m.group(0), i, i + m.end()))
            i += m.end()
            continue
        out.append(("p", c, i, i + 1))
        i += 1
    return out


def main() -> int:
    path = sys.argv[1] if len(sys.argv) > 1 else "artifacts/obscura-payload.txt"
    raw = open(path, encoding="utf-8", errors="replace").read()
    src = re.sub(r"\\(\d{1,3})", lambda m: chr(int(m.group(1)) & 0xFF), raw)
    consts = {m.group(1): int(m.group(2)) for m in re.finditer(r"\blocal\s+(\w+)\s*=\s*(\d+)\b", src)}
    toks = tokenize(src)

    found = {}
    for k in range(len(toks) - 5):
        if toks[k][:2] != ("id", "lah") or toks[k + 1][1] != "[" or toks[k + 3][1] != "]":
            continue
        if toks[k + 4][1] != "=" or toks[k + 5][:2] != ("id", "function"):
            continue
        kind, val = toks[k + 2][0], toks[k + 2][1]
        slot = int(val) if kind == "num" else consts.get(val)
        if slot is None:
            continue
        depth, j = 1, k + 5
        while j + 1 < len(toks):
            j += 1
            tk, tv = toks[j][0], toks[j][1]
            if tk == "id" and tv in OPENERS:
                depth += 1
            elif tk == "id" and tv in CLOSERS:
                depth -= 1
                if depth == 0:
                    break
        body = src[toks[k + 5][3]:toks[j][2]]
        found.setdefault(slot, {"slot": slot, "name": val, "chars": len(body), "body": body})

    laf = [int(v) if v.strip().lstrip("-").isdigit() else False
           for v in re.search(r"laf\s*=\s*\{([-\d,false ]+)\}", src).group(1).split(",")]
    used = sorted({v for v in laf if v is not False})
    missing = [v for v in used if v not in found]

    print(f"handlers extracted: {len(found)}  slots {min(found)}..{max(found)}")
    print(f"chars total: {sum(h['chars'] for h in found.values())}")
    print(f"laf entries: {len(laf)}  distinct slots used: {len(used)}  unresolved: {missing}")
    print("opcodes with no handler (laf=false):", [i + 1 for i, v in enumerate(laf) if v is False])
    op_to_slot = {i + 1: v for i, v in enumerate(laf) if v is not False}
    with open(".deobf/obscura/out/handlers.json", "w", encoding="utf-8") as fh:
        json.dump({"op_to_slot": op_to_slot,
                   "handlers": [found[k] for k in sorted(found)]}, fh, indent=1)
    print("wrote .deobf/obscura/out/handlers.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
