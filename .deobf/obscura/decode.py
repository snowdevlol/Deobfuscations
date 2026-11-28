"""wYnFuscate Deobfuscator - Obscura VM bytecode recovery (all blocks).

Every chunk table in an Obscura payload carries `dlb` (9-byte instructions) and
a chunk id (`fuo`).  The id is sometimes declared outside the table or omitted,
so the id is recovered self-validatingly: a wrong id produces operands outside
the opcode space (1..len(laf)), a right one never does.

    python3 .deobf/obscura/decode.py artifacts/obscura-payload.txt
writes .deobf/obscura/out/bytecode.json
"""

from __future__ import annotations

import json
import re
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from lua_literal import unescape  # noqa: E402

CHUNK_RE = re.compile(r'\{dlb="')
FUO_RE = re.compile(r"fuo\s*=\s*(\d+)")


class Payload:
    """Static view of a protected payload: constants + every bytecode block."""

    def __init__(self, text: str):
        self.src = text
        flat = re.sub(r"\\(\d{1,3})", lambda m: chr(int(m.group(1)) & 0xFF), text)
        self.flat = flat
        self.lck = int(re.search(r"lck\s*=\s*(\d+)", flat).group(1))
        self.lcl = int(re.search(r"lcl\s*=\s*(\d+)", flat).group(1))
        self.nst = self._int_array("_NST")
        self.laf = [
            int(v) if v.strip().lstrip("-").isdigit() else False
            for v in re.search(r"laf\s*=\s*\{([-\d,false ]+)\}", flat).group(1).split(",")
        ]
        self.chunks = self._chunks()

    def _int_array(self, name: str) -> list[int]:
        body = re.search(name + r"\s*=\s*\{([\d,\s]+)\}", self.flat).group(1)
        return [int(x) for x in body.split(",") if x.strip()]

    def _chunks(self) -> list[dict]:
        starts = [m.start() for m in CHUNK_RE.finditer(self.src)] + [len(self.src)]
        out = []
        for k, m in enumerate(CHUNK_RE.finditer(self.src)):
            end = self.src.find('"', m.end())
            data = unescape(self.src[m.end():end])
            span = self.src[end:starts[k + 1]]
            fuo = FUO_RE.findall(span)
            meta = re.findall(r"ujl\s*=\s*(\d+)\s*,\s*fjvs\s*=\s*(true|false)", span)
            out.append(
                {
                    "index": k,
                    "offset": m.start(),
                    "declared_pid": int(fuo[-1]) if fuo else None,
                    "ujl": int(meta[-1][0]) if meta else 0,
                    "junk": (meta[-1][1] == "true") if meta else False,
                    "data": data,
                    "n": len(data) // 9,
                }
            )
        return out


class Decoder:
    def __init__(self, p: Payload):
        self.p = p
        self.lck = p.lck
        self.max_ip = max((c["n"] for c in p.chunks), default=0)
        self.hc = [0] * (self.max_ip + 2)
        acc = 9658702
        for i in range(1, self.max_ip + 2):
            acc = (acc * ((5807065 + i) % self.lck) + i * 163909 + 15148213) % self.lck
            self.hc[i] = acc

    # --- keystream --------------------------------------------------------
    def _nc(self, ip: int, f: int) -> int:
        nst, lck = self.p.nst, self.lck
        m = (ip + f * 39519 + 1257172) % lck
        j1 = (ip + f) % 256
        j2 = (ip * 2206 + f * 52690 + nst[j1]) % 256
        j3 = (ip * 52690 + f * 2206 + nst[j2]) % 256
        nx = nst[(nst[j1] + nst[j2]) % 256]
        return (nx + nst[j3] * m) % lck

    def _chn(self, ip: int, f: int) -> int:
        return (self.hc[ip] * ((4284373 + f) % self.lck)) % self.lck

    def _ksbase(self, ip: int, f: int) -> int:
        return (self.p.lcl + ip * 6923710 + f * 220467 + ip * f * 5463662) % self.lck

    def lcq(self, ip: int, f: int) -> int:
        return (self._ksbase(ip, f) + self._nc(ip, f) + self._chn(ip, f)) % self.lck

    def lcs(self, c: int, ip: int, f: int) -> int:
        t = (c * 9963877 % self.lck * 4733998) % self.lck
        return ((t - self.lcq(ip, f)) % self.lck + self.lck) % self.lck

    # --- instructions -----------------------------------------------------
    def words(self, chunk: dict, ip: int, pid: int):
        lck = self.lck
        o = (ip - 1) * 9
        b = chunk["data"][o:o + 9]
        if len(b) < 9:
            return None
        lo = b[0] * 65536 + b[1] * 256 + b[2]
        mid = b[3] * 65536 + b[4] * 256 + b[5]
        hi = b[6] * 65536 + b[7] * 256 + b[8]
        k1 = (14843800 + ip * 11250992) % lck
        hi = (hi - k1 + lck) % lck
        k2 = (k1 + 12296506) % lck
        mid = (mid - k2 + lck) % lck
        k3 = (k2 + 12296506) % lck
        lo = (lo - k3 + lck) % lck
        if pid:
            base = 110291 + pid * 2654435761 + ip * 40503
            hi = (hi - base % lck + lck) % lck
            mid = (mid - (base + 97) % lck + lck) % lck
            lo = (lo - (base + 194) % lck + lck) % lck
        return hi, mid, lo

    def instruction(self, chunk: dict, ip: int, pid: int):
        w = self.words(chunk, ip, pid)
        if w is None:
            return None
        return tuple(self.lcs(w[i], ip, i) for i in range(3))

    def decode(self, chunk: dict, pid: int, limit: int | None = None):
        n = chunk["n"] if limit is None else min(chunk["n"], limit)
        out = []
        for ip in range(1, n + 1):
            ins = self.instruction(chunk, ip, pid)
            if ins is None:
                return None
            out.append(ins)
        return out

    def good(self, ins: list) -> bool:
        hi = len(self.p.laf)
        return bool(ins) and all(1 <= i[0] <= hi for i in ins)

    def solve_pid(self, chunk: dict, max_pid: int = 400):
        """Find the chunk id by requiring every opcode to land in 1..len(laf)."""
        probe = self.decode(chunk, 0, limit=6)
        cands = set(range(0, max_pid + 1))
        for pid in range(0, max_pid + 1):
            ins = self.decode(chunk, pid, limit=6)
            if not ins or not self.good(ins):
                cands.discard(pid)
            if not cands:
                return None
        for pid in sorted(cands):
            full = self.decode(chunk, pid)
            if full and self.good(full):
                return pid
        return None


def main() -> int:
    path = sys.argv[1] if len(sys.argv) > 1 else "artifacts/obscura-payload.txt"
    p = Payload(open(path, encoding="utf-8", errors="replace").read())
    d = Decoder(p)
    print(f"LCK={p.lck} NST={len(p.nst)} laf={len(p.laf)} "
          f"handlers={len({v for v in p.laf if v is not False})}")
    print(f"bytecode blocks={len(p.chunks)} instructions={sum(c['n'] for c in p.chunks)}")

    rows, ok, solved = [], 0, 0
    for ch in p.chunks:
        pid = ch["declared_pid"]
        ins = d.decode(ch, pid) if pid is not None else None
        if not (ins and d.good(ins)):
            pid = d.solve_pid(ch)
            solved += bool(pid is not None)
            ins = d.decode(ch, pid) if pid is not None else None
        good = bool(ins) and d.good(ins)
        ok += good
        counts: dict[str, int] = {}
        for i in ins or []:
            counts[str(i[0])] = counts.get(str(i[0]), 0) + 1
        rows.append(
            {
                "index": ch["index"],
                "offset": ch["offset"],
                "pid": pid,
                "declared_pid": ch["declared_pid"],
                "instructions": ch["n"],
                "opcodes_in_range": good,
                "distinct_opcodes": len(counts),
                "histogram": counts,
            }
        )
        if ch["index"] < 3:
            print(f"  block[{ch['index']}] pid={pid} n={ch['n']} first={ins[:5]}")
    print(f"blocks decoded cleanly: {ok}/{len(p.chunks)} (id recovered for {solved})")

    with open(".deobf/obscura/out/bytecode.json", "w", encoding="utf-8") as fh:
        json.dump(rows, fh, indent=1)
    print("wrote .deobf/obscura/out/bytecode.json")
    return 0 if ok == len(p.chunks) else 1


if __name__ == "__main__":
    raise SystemExit(main())
