"""Synthetic Obscura payload builder, used to test the decoder without any
real (protected) sample.

The encoder is the exact inverse of `Decoder.words` + `Decoder.lcs`, so a
round-trip test proves the arithmetic on both sides:

    op  = lcs(hi_final, ip, 0)      ->  hi_final = (op  + lcq(ip,0)) * M^-1
    raw = hi_final + key(ip) [+ pid term]

    python3 .deobf/obscura/make_payload.py /tmp/fixture.txt
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from decode import Keystream, Scheme  # noqa: E402

DEFAULT_LCK = 16777213
DEFAULT_LCL = 14890753
DEFAULT_NST = [(i * 97 + 13) % 256 for i in range(256)]


def _be3(value: int) -> bytes:
    return bytes(((value >> 16) & 0xFF, (value >> 8) & 0xFF, value & 0xFF))


def encode_instruction(ks: Keystream, ip: int, pid: int, op: int, a: int, b: int) -> bytes:
    lck = ks.lck
    inv = pow(ks.multiplier, -1, lck)
    hi_final = ((op + ks.lcq(ip, 0)) * inv) % lck
    mid_final = ((a + ks.lcq(ip, 1)) * inv) % lck
    lo_final = ((b + ks.lcq(ip, 2)) * inv) % lck

    sc = ks.s
    k1 = (sc.lfg_a + ip * sc.lfg_b) % lck
    k2 = (k1 + sc.lfg_c1) % lck
    k3 = (k2 + sc.lfg_c2) % lck
    base = (sc.pid_a + pid * sc.pid_b + ip * sc.pid_c) % lck if pid else 0
    hi = (hi_final + k1 + base) % lck
    mid = (mid_final + k2 + (base + sc.pid_o1) % lck) % lck
    lo = (lo_final + k3 + (base + sc.pid_o2) % lck) % lck
    return _be3(lo) + _be3(mid) + _be3(hi)


def scheme_header(scheme: Scheme) -> str:
    """Emit the helper bodies a real payload carries, for the given constants.

    The decoder mines these (see `decode.mine_scheme`); the shapes match the
    builds observed so far so the same regexes apply.
    """
    s = scheme
    return "\n".join([
        f"local function lcs(c,ip,f)local t=(c*{s.lcs_m1}%lck*{s.lcs_m2})%lck "
        "return((t-lcq(ip,f))%lck+lck)%lck end",
        f"local function _ksbase(ip,f)return(lcl+ip*{s.ks_a}+f*{s.ks_b}+ip*f*{s.ks_c})%lck end",
        f"local function _chn(ip,f)return(_HC[ip]*(({s.chn_a}+f)%lck))%lck end",
        f"local function _nc(ip,f)local _m=(ip+f*{s.nc_a}+{s.nc_b})%lck "
        "local _j1=(ip+f)%256+1 "
        f"local _j2=(ip*{s.nc_c}+f*{s.nc_d}+_NST[_j1])%256+1 "
        f"local _j3=(ip*{s.nc_e}+f*{s.nc_f}+_NST[_j2])%256+1 "
        "local _nx=_NST[((_NST[_j1]+_NST[_j2])%256)+1]"
        "return(_nx+_NST[_j3]*_m)%lck end",
        f"do local ldg={s.hc_seed} for _i=1,{max(1, 8)} do "
        f"ldg=(ldg*(({s.hc_a}+_i)%lck)+_i*{s.hc_b}+{s.hc_c})%lck _HC[_i]=ldg end end",
        f"local function lfg(ip)local lfo=(ip-1)*9 local lfy=({s.lfg_a}+ip*{s.lfg_b})%lck "
        "lfl=(lfl-lfy+lck)%lck "
        f"local lfz=(lfy+{s.lfg_c1})%lck lfm=(lfm-lfz+lck)%lck "
        f"local lga=(lfz+{s.lfg_c2})%lck lfn=(lfn-lga+lck)%lck if lff~=0 then "
        f"lfl=(lfl-({s.pid_a}+lff*{s.pid_b}+ip*{s.pid_c})%lck+lck)%lck "
        f"lfm=(lfm-({s.pid_a}+lff*{s.pid_b}+ip*{s.pid_c}+{s.pid_o1})%lck+lck)%lck "
        f"lfn=(lfn-({s.pid_a}+lff*{s.pid_b}+ip*{s.pid_c}+{s.pid_o2})%lck+lck)%lck "
        "end return lfl,lfm,lfn,lfe and lfe[ip] end",
    ]) + "\n"


def escape(data: bytes) -> str:
    return "".join("\\%03d" % b for b in data)


def build(blocks: list[dict], laf: list | None = None,
          nst: list[int] | None = None, lck: int = DEFAULT_LCK,
          lcl: int = DEFAULT_LCL, scheme: Scheme | None = None,
          emit_header: bool = True, dispatch: str = "direct",
          modulus: int = 0) -> str:
    """blocks = [{"pid": 3 | None, "ops": [(op, a, b), ...], "pad": 0, "declare": True}]

    `declare=False` encodes with `pid` but omits the `fuo` field, which is how a
    real payload hides the block id.
    """
    nst = nst or DEFAULT_NST
    laf = laf or [1] * 108
    scheme = scheme or Scheme()
    longest = max((len(b["ops"]) for b in blocks), default=1)
    ks = Keystream(lck, lcl, nst, longest, scheme=scheme)

    chunks = []
    for block in blocks:
        pid = block.get("pid")
        blob = b"".join(
            encode_instruction(ks, ip, pid or 0, op, a, b)
            for ip, (op, a, b) in enumerate(block["ops"], 1)
        )
        blob += b"\x00" * block.get("pad", 0)
        head = f'{{dlb="{escape(blob)}",buk={{}},nyt="",ozej={{}},ctmr={{}},rkvm={{}}'
        declared = pid is not None and block.get("declare", True)
        tail = f",fuo={pid}" if declared else ""
        chunks.append(head + tail + ",ujl=0,fjvs=false}")

    header = scheme_header(scheme) if emit_header else ""
    if dispatch == "permuted":
        header += f"local ldu=lah[laf[_dop%{modulus}+1]]\n"
    elif not emit_header:
        pass
    return (
        "-- Protected and obfuscated by Obscura | https://obscuravm.com | fixture\n"
        f"local lck={lck} local lcl={lcl}\n"
        + header +
        f"local _NST={{{','.join(str(v) for v in nst)}}}\n"
        f"local laf={{{','.join('false' if v is False else str(v) for v in laf)}}}\n"
        f"local lag={{{','.join(chunks)}}}\n"
        "return(function(...)local a=(1)return a end)(...)\n"
    )


if __name__ == "__main__":
    import random

    rng = random.Random(7)
    spec = [
        {"pid": 3, "ops": [(rng.randint(1, 108), rng.randrange(1000), rng.randrange(1000))
                           for _ in range(40)]},
        {"pid": 7, "ops": [(rng.randint(1, 108), rng.randrange(1000), rng.randrange(1000))
                           for _ in range(12)]},
    ]
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/obscura-fixture.txt")
    out.write_text(build(spec), encoding="utf-8")
    print(f"wrote {out} ({out.stat().st_size} bytes, {sum(len(b['ops']) for b in spec)} instructions)")
