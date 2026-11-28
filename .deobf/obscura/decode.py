"""wYnFuscate Deobfuscator - Obscura VM bytecode recovery.

Static only: the payload is never executed and no Lua is ever run.

Structure recovered here
------------------------
Every bytecode block carries `dlb`: N instructions of 9 bytes, i.e. three
24-bit words masked by a keystream keyed by (block id `pid`, instruction `ip`).

    hi <- bytes 7..9 , mid <- bytes 4..6 , lo <- bytes 1..3

    lfg: hi -= (A + ip*B) % LCK
         mid -= (previous + C1) % LCK
         lo  -= (previous + C2) % LCK
         if pid != 0:
             base = PA + pid*PB + ip*PC
             hi -= base % LCK ; mid -= (base+O1) % LCK ; lo -= (base+O2) % LCK

    lcs(c, ip, f) = ((c*M1 % LCK * M2) % LCK - lcq(ip, f)) % LCK
    lcq(ip, f)    = _ksbase + _nc + _chn

Every constant above is *mined from the payload*, not assumed: `mine_scheme()`
reads the decoded helper bodies (`_ksbase`, `_chn`, `_nc`, `lcs`, `lfg`, the
`_HC` seed loop) and falls back to the defaults of the 2024-2026 builds when a
payload does not expose them. Opcode `op` -> handler `lah[laf[op]]`, with `laf`
a 1-based table whose `false` slots are unused; a wrong `pid` pushes opcodes
outside that range, which is what makes the id recoverable without executing.

CLI
---
    python3 .deobf/obscura/decode.py PAYLOAD              # summary
    python3 .deobf/obscura/decode.py PAYLOAD --json out.json
    python3 .deobf/obscura/decode.py PAYLOAD --asm out.asm
    python3 .deobf/obscura/decode.py PAYLOAD --check       # exit code only
"""

from __future__ import annotations

import hashlib

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lua_literal import unescape  # noqa: E402

CHUNK_RE = re.compile(r'\{dlb="')
# `lah[laf[_dop]]` (direct) vs `x[map[_dop%N+1]]` (permuted opcode space)
PERMUTED_RE = re.compile(r"=\w+\[(\w+)\[_dop\s*%\s*(\d+)\s*\+\s*1\]\]")
FUO_RE = re.compile(r"fuo\s*=\s*(\d+)")
OPCODE_SPAN = 108


class PayloadError(ValueError):
    """Raised when the input is not a payload this decoder understands."""


@dataclass(frozen=True)
class Scheme:
    """Keystream constants. Defaults = the builds observed so far."""

    lcs_m1: int = 9963877
    lcs_m2: int = 4733998
    lfg_a: int = 14843800
    lfg_b: int = 11250992
    lfg_c1: int = 12296506
    lfg_c2: int = 12296506
    pid_a: int = 110291
    pid_b: int = 2654435761
    pid_c: int = 40503
    pid_o1: int = 97
    pid_o2: int = 194
    ks_a: int = 6923710
    ks_b: int = 220467
    ks_c: int = 5463662
    chn_a: int = 4284373
    nc_a: int = 39519
    nc_b: int = 1257172
    nc_c: int = 2206
    nc_d: int = 52690
    nc_e: int = 52690
    nc_f: int = 2206
    hc_seed: int = 9658702
    hc_a: int = 5807065
    hc_b: int = 163909
    hc_c: int = 15148213


# (field names, regex) - order matters inside each tuple.
_MINING = (
    (("lcs_m1", "lcs_m2"),
     r"local function lcs\(c,ip,f\)local t=\(c\*(\d+)%lck\*(\d+)\)%lck"),
    (("ks_a", "ks_b", "ks_c"),
     r"local function _ksbase\(ip,f\)return\(lcl\+ip\*(\d+)\+f\*(\d+)\+ip\*f\*(\d+)\)%lck"),
    (("chn_a",),
     r"local function _chn\(ip,f\)return\(_HC\[ip\]\*\(\((\d+)\+f\)%lck\)\)%lck"),
    (("nc_a", "nc_b", "nc_c", "nc_d", "nc_e", "nc_f"),
     r"local function _nc\(ip,f\)local _m=\(ip\+f\*(\d+)\+(\d+)\)%lck.*?"
     r"local _j2=\(ip\*(\d+)\+f\*(\d+)\+_NST.*?"
     r"local _j3=\(ip\*(\d+)\+f\*(\d+)\+_NST"),
    (("hc_seed", "hc_limit", "hc_a", "hc_b", "hc_c"),
     r"local ldg=(\d+) for _i=1,(\d+) do ldg=\(ldg\*\(\((\d+)\+_i\)%lck\)\+_i\*(\d+)\+(\d+)\)%lck"),
    (("lfg_a", "lfg_b", "lfg_c1", "lfg_c2"),
     r"local lfy=\((\d+)\+ip\*(\d+)\)%lck.*?local lfz=\(lfy\+(\d+)\)%lck.*?local lga=\(lfz\+(\d+)\)%lck"),
    (("pid_a", "pid_b", "pid_c", "pid_o1", "pid_o2"),
     r"lfl=\(lfl-\((\d+)\+lff\*(\d+)\+ip\*(\d+)\)%lck.*?\+(\d+)\)%lck\+lck\)%lck"
     r".*?\+(\d+)\)%lck\+lck\)%lck"),
)


def mine_scheme(text: str) -> tuple[Scheme, list[str]]:
    """Read keystream constants out of the payload's own helper functions."""
    base = asdict(Scheme())
    found: list[str] = []
    for names, pattern in _MINING:
        m = re.search(pattern, text, re.S)
        if not m:
            continue
        for name, value in zip(names, m.groups()):
            if name not in base:
                continue  # informational only (hc_limit)
            base[name] = int(value)
            found.append(name)
    known = set(Scheme.__dataclass_fields__)
    return Scheme(**{k: v for k, v in base.items() if k in known}), found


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
        self.scheme, self.mined = mine_scheme(self.flat)
        self.laf = self._laf()
        self.dispatch, self.modulus = self._dispatch()
        if self.dispatch == "permuted" and self.modulus > len(self.laf):
            raise PayloadError(
                f"permuted dispatch uses modulo {self.modulus} but laf has only "
                f"{len(self.laf)} slots")
        self.blocks = self._blocks()
        if not self.blocks:
            raise PayloadError('no bytecode blocks found (expected `{dlb="...")` tables)')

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

    def _dispatch(self) -> tuple[str, int]:
        """`direct` = opcode indexes laf; `permuted` = opcode % N + 1 does."""
        m = PERMUTED_RE.search(self.flat)
        if m:
            return "permuted", int(m.group(2))
        return "direct", 0

    @property
    def opcode_limit(self) -> int:
        return len(self.laf) or OPCODE_SPAN

    def slot_for(self, opcode: int):
        """Handler slot for a decoded opcode, or False when unused."""
        if self.dispatch == "permuted":
            if not self.modulus:
                return False
            return self.laf[opcode % self.modulus] if opcode % self.modulus < len(self.laf) else False
        if 1 <= opcode <= len(self.laf):
            return self.laf[opcode - 1]
        return False

    def strings(self):
        """Printable string literals recovered from the payload.

        Obscura stores its own strings as decimal escapes XORed with 241; the
        transform is stable for this family and is verified against known
        literals (``pcall``, ``game``, the Obscura banner). Nothing is executed.
        """
        out = []
        seen = set()
        for literal in re.findall(r'"((?:[^"\\]|\\.)*)"', self.src):
            raw = unescape(literal)
            if not raw:
                continue
            text = "".join(chr(byte ^ 241) for byte in raw)
            if len(text) < 3 or not all(32 <= ord(ch) < 127 for ch in text):
                continue
            if text in seen:
                continue
            seen.add(text)
            out.append(text)
        return out

    def constant_blocks(self):
        """Byte blobs that hold each block's constants, in source order."""
        return [unescape(m.group(1)) for m in re.finditer(r'nyt="((?:[^"\\]|\\.)*)"', self.src)]

    def constant_records(self, blocks, constant_op):
        """One record per CONSTANT instruction: offset, tag and raw triple."""
        blob_list = self.constant_blocks()
        rows = []
        for index, row in enumerate(blocks):
            blob = blob_list[index] if index < len(blob_list) else b""
            for ip, (op, a, _b) in enumerate(row["_instructions"], 1):
                if op != constant_op:
                    continue
                if a >= len(blob):
                    rows.append({"block": index, "ip": ip, "offset": a, "tag": None})
                    continue
                tag = blob[a]
                triple = None
                if tag == 0 and a + 9 < len(blob):
                    b = blob[a + 1:a + 10]
                    triple = (b[0] * 65536 + b[1] * 256 + b[2],
                              b[3] * 65536 + b[4] * 256 + b[5],
                              b[6] * 65536 + b[7] * 256 + b[8])
                rows.append({"block": index, "ip": ip, "offset": a, "tag": tag, "triple": triple})
        return rows

    def build_fingerprint(self) -> str:
        """Stable id for this build: opcode table plus the mined constants."""
        seed = "|".join(str(x) for x in self.laf) + f"|{self.lck}|{self.lcl}"
        return hashlib.sha256(seed.encode()).hexdigest()[:12]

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

    def __init__(self, lck: int, lcl: int, nst: list[int], max_ip: int,
                 scheme: Scheme | None = None):
        self.lck = lck
        self.lcl = lcl
        self.nst = nst
        self.s = scheme or Scheme()
        self.max_ip = max(max_ip, 1)
        self.hc = [0] * (self.max_ip + 2)
        acc = self.s.hc_seed
        for i in range(1, self.max_ip + 2):
            acc = (acc * ((self.s.hc_a + i) % lck) + i * self.s.hc_b + self.s.hc_c) % lck
            self.hc[i] = acc

    def _nc(self, ip: int, f: int) -> int:
        s, nst, lck = self.s, self.nst, self.lck
        m = (ip + f * s.nc_a + s.nc_b) % lck
        j1 = (ip + f) % 256
        j2 = (ip * s.nc_c + f * s.nc_d + nst[j1]) % 256
        j3 = (ip * s.nc_e + f * s.nc_f + nst[j2]) % 256
        return (nst[(nst[j1] + nst[j2]) % 256] + nst[j3] * m) % lck

    def _chn(self, ip: int, f: int) -> int:
        return (self.hc[ip] * ((self.s.chn_a + f) % self.lck)) % self.lck

    def _ksbase(self, ip: int, f: int) -> int:
        s, lck = self.s, self.lck
        return (self.lcl + ip * s.ks_a + f * s.ks_b + ip * f * s.ks_c) % lck

    def lcq(self, ip: int, f: int) -> int:
        return (self._ksbase(ip, f) + self._nc(ip, f) + self._chn(ip, f)) % self.lck

    def lcs(self, c: int, ip: int, f: int) -> int:
        t = (c * self.s.lcs_m1 % self.lck * self.s.lcs_m2) % self.lck
        return ((t - self.lcq(ip, f)) % self.lck + self.lck) % self.lck

    @property
    def multiplier(self) -> int:
        return (self.s.lcs_m1 * self.s.lcs_m2) % self.lck


class Decoder(Keystream):
    def __init__(self, payload: Payload):
        self.p = payload
        super().__init__(payload.lck, payload.lcl, payload.nst,
                         max((b.n for b in payload.blocks), default=0),
                         scheme=payload.scheme)

    # --- instructions -----------------------------------------------------
    def words(self, block: Block, ip: int, pid: int):
        s, lck = self.s, self.lck
        o = (ip - 1) * 9
        b = block.data[o:o + 9]
        if len(b) < 9:
            return None
        lo = b[0] * 65536 + b[1] * 256 + b[2]
        mid = b[3] * 65536 + b[4] * 256 + b[5]
        hi = b[6] * 65536 + b[7] * 256 + b[8]
        k1 = (s.lfg_a + ip * s.lfg_b) % lck
        hi = (hi - k1 + lck) % lck
        k2 = (k1 + s.lfg_c1) % lck
        mid = (mid - k2 + lck) % lck
        k3 = (k2 + s.lfg_c2) % lck
        lo = (lo - k3 + lck) % lck
        if pid:
            base = s.pid_a + pid * s.pid_b + ip * s.pid_c
            hi = (hi - base % lck + lck) % lck
            mid = (mid - (base + s.pid_o1) % lck + lck) % lck
            lo = (lo - (base + s.pid_o2) % lck + lck) % lck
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
        if not ins:
            return False
        return all(self.p.slot_for(i[0]) is not False for i in ins)

    def solve_pid(self, block: Block, max_pid: int = 400):
        """Recover the block id: a wrong id scatters opcodes outside 1..limit."""
        probe = 6 if self.p.dispatch == "direct" else 12
        survivors = [pid for pid in range(max_pid + 1)
                     if self.sane(self.decode(block, pid, limit=probe))]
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
                how = "recovered"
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
    with path.open("w", encoding="utf-8") as fh:
        for row in report.blocks:
            fh.write(f"; block {row['index']} pid={row['pid']} n={row['instructions']}\n")
            for ip, (op, a, b) in enumerate(row["_instructions"], 1):
                slot = payload.slot_for(op)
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
        print(f"dispatch={payload.dispatch}"
              + (f" modulus={payload.modulus}" if payload.modulus else ""))
        print(f"scheme fields mined from payload: {len(payload.mined)}"
              f"/{len(Scheme.__dataclass_fields__)}")
        if payload.mined != [f for names, _ in _MINING for f in names if f in
                             Scheme.__dataclass_fields__]:
            missing = [f for names, _ in _MINING for f in names
                       if f in Scheme.__dataclass_fields__ and f not in payload.mined]
            print(f"  defaults used for: {', '.join(missing)}")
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


def stack_profile(blocks, effects):
    """Static stack depth per block using each handler's net effect.

    Effects are counted from the VM's own handler bodies (see
    `.deobf/obscura/effects.json`), never guessed: a handler that pops `n`
    values and pushes `m` has effect `m - n`.
    """
    modelled = 0
    unknown = set()
    peak = 0
    balanced = 0
    for row in blocks:
        depth = 0
        local_peak = 0
        ok = True
        for op, _a, _b in row["_instructions"]:
            effect = effects.get(str(op))
            if effect is None:
                unknown.add(op)
                ok = False
                continue
            depth += effect["pushes"] - effect["pops"]
            if depth < 0:
                ok = False
                depth = 0
            local_peak = max(local_peak, depth)
        if ok:
            modelled += 1
            peak = max(peak, local_peak)
            if depth == 0:
                balanced += 1
    return {"blocks": len(blocks), "modelled": modelled, "unknown_ops": sorted(unknown),
            "peak": peak, "balanced": balanced}


def trace_block(block, effects, opcode_map=None):
    """Mechanical data-flow trace of one block.

    Slots are named `rN` in push order. A handler that pops `p` and pushes `u`
    therefore rewrites the top of the stack deterministically, which is exactly
    what an emitter needs; no operation is guessed here.
    """
    depth = 0
    marks = []
    lines = []
    for ip, (op, a, b) in enumerate(block["_instructions"], start=1):
        effect = effects.get(str(op))
        handler = (opcode_map or {}).get(op)
        if effect is None:
            lines.append(f"{ip:5d}  op{op:<4d}  unsupported        depth={depth}")
            continue
        pops, pushes = effect["pops"], effect["pushes"]
        if pops > depth:
            lines.append(f"{ip:5d}  op{op:<4d}  underflow pops={pops} depth={depth}")
            pops = depth
        popped = [f"r{depth - i + 1}" for i in range(pops, 0, -1)]
        depth -= pops
        produced = []
        for _ in range(pushes):
            depth += 1
            produced.append(f"r{depth}")
        target = ", ".join(produced) or "_"
        source = ", ".join(popped) or "-"
        label = f"handler={handler}" if handler else ""
        lines.append(f"{ip:5d}  op{op:<4d}  {target} <- {source}  {label}")
    return lines, depth
