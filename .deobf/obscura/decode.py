"""wYnFuscate Deobfuscator - Obscura VM bytecode recovery.

Static only: the payload is never executed and no Lua is ever run.

Structure recovered here
------------------------
Every bytecode block carries `dlb`: N instructions of 9 bytes, i.e. three
24-bit words masked by a keystream keyed by (block id `pid`, instruction `ip`).

    hi <- bytes 7..9 , mid <- bytes 4..6 , lo <- bytes 1..3

    lfg: hi -= (14843800 + ip*11250992) % LCK
         mid -= (previous + 12296506)  % LCK
         lo  -= (previous + 12296506)  % LCK
         if pid != 0:
             base = 110291 + pid*2654435761 + ip*40503
             hi -= base % LCK ; mid -= (base+97) % LCK ; lo -= (base+194) % LCK

    lcs(c, ip, f) = ((c*9963877 % LCK * 4733998) % LCK - lcq(ip, f)) % LCK
    lcq(ip, f)    = _ksbase + _nc + _chn          (closed form, constants in file)

Opcode `op` -> handler `lah[laf[op]]`, with `laf` a 1-based 108-entry table
whose `false` slots are unused. A wrong `pid` pushes opcodes outside 1..108,
which is what makes the id recoverable without executing anything.

CLI
---
    python3 .deobf/obscura/decode.py PAYLOAD              # summary
    python3 .deobf/obscura/decode.py PAYLOAD --json out.json
    python3 .deobf/obscura/decode.py PAYLOAD --asm out.asm
    python3 .deobf/obscura/decode.py PAYLOAD --check       # exit code only
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lua_literal import unescape  # noqa: E402

CHUNK_RE = re.compile(r'\{dlb="')
FUO_RE = re.compile(r"fuo\s*=\s*(\d+)")
OPCODE_SPAN = 108  # len(laf) in every sample seen so far


class PayloadError(ValueError):
    """Raised when the input is not a payload this decoder understands."""


@dataclass
class Block:
    index: int
    offset: int
    declared_pid: int | None
    data: bytes
    ujl: int = 0
    junk: bool = False
    truncated: int = 0

    @property
    def n(self) -> int:
        return len(self.data) // 9


class Payload:
    """Constants and bytecode blocks read from a protected payload."""

    def __init__(self, text: str):
        if not text or len(text) < 64:
            raise PayloadError("input is empty or far too small to be an Obscura payload")
        self.src = text
        self.flat = re.sub(r"\\(\d{1,3})", lambda m: chr(int(m.group(1)) & 0xFF), text)
        try:
            self.lck = int(re.search(r"\blck\s*=\s*(\d{1,12})\b", self.flat).group(1))
            self.lcl = int(re.search(r"\blcl\s*=\s*(\d{1,12})\b", self.flat).group(1))
        except AttributeError:
            raise PayloadError(
                "no VM constants found (expected `lck=` and `lcl=`): "
                "this is not an Obscura VM payload, or it is a variant not covered yet"
            ) from None
        self.nst = self._int_array("_NST")
        if len(self.nst) != 256:
            raise PayloadError(f"_NST must have 256 entries, found {len(self.nst)}")
        self.laf = self._laf()
        self.blocks = self._blocks()
        if not self.blocks:
            raise PayloadError("no bytecode blocks found (expected `{dlb=\"...\"` tables)")

    def _int_array(self, name: str) -> list[int]:
        m = re.search(name + r"\s*=\s*\{([\d,\s]+)\}", self.flat)
        if not m:
            raise PayloadError(f"missing constant table {name}")
        return [int(x) for x in m.group(1).split(",") if x.strip()]

    def _laf(self) -> list:
        m = re.search(r"\blaf\s*=\s*\{([-\d,false ]+)\}", self.flat)
        if not m:
            raise PayloadError("missing opcode map (expected `laf={...}`)")
        out = []
        for item in m.group(1).split(","):
            item = item.strip()
            if not item:
                continue
            out.append(False if item == "false" else int(item))
        return out

    @property
    def opcode_limit(self) -> int:
        return len(self.laf) or OPCODE_SPAN

    def _blocks(self) -> list[Block]:
        starts = [m.start() for m in CHUNK_RE.finditer(self.src)] + [len(self.src)]
        blocks = []
        for k, m in enumerate(CHUNK_RE.finditer(self.src)):
            end = self.src.find('"', m.end())
            if end < 0:
                raise PayloadError(f"unterminated bytecode literal at offset {m.start()}")
            data = unescape(self.src[m.end():end])
            span = self.src[end:starts[k + 1]]
            fuo = FUO_RE.findall(span)
            meta = re.findall(r"ujl\s*=\s*(\d+)\s*,\s*fjvs\s*=\s*(true|false)", span)
            blocks.append(
                Block(
                    index=k,
                    offset=m.start(),
                    declared_pid=int(fuo[-1]) if fuo else None,
                    data=data,
                    ujl=int(meta[-1][0]) if meta else 0,
                    junk=(meta[-1][1] == "true") if meta else False,
                    truncated=len(data) % 9,
                )
            )
        return blocks


@dataclass
class Report:
    blocks: list[dict] = field(default_factory=list)
    ok: int = 0
    ambiguous: int = 0
    failed: list[int] = field(default_factory=list)

    @property
    def total(self) -> int:
        return len(self.blocks)


class Keystream:
    """Closed-form keystream shared by the decoder and by fixture writers."""

    def __init__(self, lck: int, lcl: int, nst: list[int], max_ip: int):
        self.lck = lck
        self.lcl = lcl
        self.nst = nst
        self.max_ip = max(max_ip, 1)
        self.hc = [0] * (self.max_ip + 2)
        acc = 9658702
        for i in range(1, self.max_ip + 2):
            acc = (acc * ((5807065 + i) % lck) + i * 163909 + 15148213) % lck
            self.hc[i] = acc

    def _nc(self, ip: int, f: int) -> int:
        nst, lck = self.nst, self.lck
        m = (ip + f * 39519 + 1257172) % lck
        j1 = (ip + f) % 256
        j2 = (ip * 2206 + f * 52690 + nst[j1]) % 256
        j3 = (ip * 52690 + f * 2206 + nst[j2]) % 256
        return (nst[(nst[j1] + nst[j2]) % 256] + nst[j3] * m) % lck

    def _chn(self, ip: int, f: int) -> int:
        return (self.hc[ip] * ((4284373 + f) % self.lck)) % self.lck

    def _ksbase(self, ip: int, f: int) -> int:
        return (self.lcl + ip * 6923710 + f * 220467 + ip * f * 5463662) % self.lck

    def lcq(self, ip: int, f: int) -> int:
        return (self._ksbase(ip, f) + self._nc(ip, f) + self._chn(ip, f)) % self.lck

    def lcs(self, c: int, ip: int, f: int) -> int:
        t = (c * 9963877 % self.lck * 4733998) % self.lck
        return ((t - self.lcq(ip, f)) % self.lck + self.lck) % self.lck

    @property
    def multiplier(self) -> int:
        return (9963877 * 4733998) % self.lck


class Decoder(Keystream):
    def __init__(self, payload: Payload):
        self.p = payload
        super().__init__(payload.lck, payload.lcl, payload.nst,
                         max((b.n for b in payload.blocks), default=0))

    # --- instructions -----------------------------------------------------
    def words(self, block: Block, ip: int, pid: int):
        lck = self.lck
        o = (ip - 1) * 9
        b = block.data[o:o + 9]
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

    def instruction(self, block: Block, ip: int, pid: int):
        w = self.words(block, ip, pid)
        if w is None:
            return None
        return tuple(self.lcs(w[i], ip, i) for i in range(3))

    def decode(self, block: Block, pid: int, limit: int | None = None):
        n = block.n if limit is None else min(block.n, limit)
        out = []
        for ip in range(1, n + 1):
            ins = self.instruction(block, ip, pid)
            if ins is None:
                return None
            out.append(ins)
        return out

    def sane(self, ins) -> bool:
        limit = self.p.opcode_limit
        return bool(ins) and all(1 <= i[0] <= limit for i in ins)

    def solve_pid(self, block: Block, max_pid: int = 400):
        """Recover the block id: a wrong id scatters opcodes outside 1..limit."""
        survivors = [pid for pid in range(max_pid + 1)
                     if self.sane(self.decode(block, pid, limit=6))]
        for pid in survivors:
            full = self.decode(block, pid)
            if full and self.sane(full):
                return pid, len(survivors)
        return None, len(survivors)

    # --- whole payload ----------------------------------------------------
    def run(self) -> Report:
        report = Report()
        for block in self.p.blocks:
            pid, ins, how = block.declared_pid, None, "declared"
            if pid is not None:
                ins = self.decode(block, pid)
            if not (ins and self.sane(ins)):
                pid, how = None, "recovered"
                pid, candidates = self.solve_pid(block)
                if candidates > 1:
                    report.ambiguous += 1
                ins = self.decode(block, pid) if pid is not None else None
            good = bool(ins) and self.sane(ins)
            report.ok += good
            if not good:
                report.failed.append(block.index)
            counts: dict[str, int] = {}
            for i in ins if good else []:
                counts[str(i[0])] = counts.get(str(i[0]), 0) + 1
            report.blocks.append(
                {
                    "index": block.index,
                    "offset": block.offset,
                    "pid": pid,
                    "pid_source": how,
                    "declared_pid": block.declared_pid,
                    "instructions": block.n,
                    "truncated_bytes": block.truncated,
                    "opcodes_in_range": good,
                    "distinct_opcodes": len(counts),
                    "histogram": counts,
                    "_instructions": ins if good else [],
                }
            )
        return report


def write_asm(report: Report, path: Path, payload: Payload) -> None:
    slot_of = {i + 1: v for i, v in enumerate(payload.laf) if v is not False}
    with path.open("w", encoding="utf-8") as fh:
        for row in report.blocks:
            fh.write(f"; block {row['index']} pid={row['pid']} n={row['instructions']}\n")
            for ip, (op, a, b) in enumerate(row["_instructions"], 1):
                slot = slot_of.get(op, "-")
                fh.write(f"  {ip:05d}  op{op:<4d} slot{slot!s:<4s} {a:>8d} {b:>8d}\n")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Recover Obscura VM bytecode statically.")
    ap.add_argument("payload", help="protected payload file")
    ap.add_argument("--json", dest="json_out", help="write per-block report here")
    ap.add_argument("--asm", dest="asm_out", help="write per-instruction dump here")
    ap.add_argument("--check", action="store_true", help="print nothing, use exit code only")
    ap.add_argument("--max-pid", type=int, default=400, help="block id search bound")
    args = ap.parse_args(argv)

    try:
        payload = Payload(Path(args.payload).read_text(encoding="utf-8", errors="replace"))
        decoder = Decoder(payload)
        report = decoder.run()
    except PayloadError as exc:
        print(f"not decoded: {exc}", file=sys.stderr)
        return 2
    except OSError as exc:
        print(f"cannot read {args.payload}: {exc}", file=sys.stderr)
        return 2

    if not args.check:
        handlers = len({v for v in payload.laf if v is not False})
        print(f"LCK={payload.lck} NST={len(payload.nst)} laf={len(payload.laf)} handlers={handlers}")
        print(f"blocks={report.total} instructions={sum(b.n for b in payload.blocks)}")
        print(f"clean={report.ok}/{report.total} ambiguous_ids={report.ambiguous} failed={report.failed}")
        for row in report.blocks[:3]:
            print(f"  block[{row['index']}] pid={row['pid']} ({row['pid_source']}) "
                  f"n={row['instructions']} first={row['_instructions'][:3]}")

    if args.json_out:
        Path(args.json_out).parent.mkdir(parents=True, exist_ok=True)
        rows = [{k: v for k, v in r.items() if k != "_instructions"} for r in report.blocks]
        Path(args.json_out).write_text(json.dumps(rows, indent=1), encoding="utf-8")
    if args.asm_out:
        Path(args.asm_out).parent.mkdir(parents=True, exist_ok=True)
        write_asm(report, Path(args.asm_out), payload)

    return 0 if report.ok == report.total and not report.ambiguous else 1


if __name__ == "__main__":
    raise SystemExit(main())
