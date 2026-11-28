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
from decode import Keystream  # noqa: E402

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

    k1 = (14843800 + ip * 11250992) % lck
    k2 = (k1 + 12296506) % lck
    k3 = (k2 + 12296506) % lck
    base = (110291 + pid * 2654435761 + ip * 40503) % lck if pid else 0
    hi = (hi_final + k1 + base) % lck
    mid = (mid_final + k2 + (base + 97) % lck) % lck
    lo = (lo_final + k3 + (base + 194) % lck) % lck
    return _be3(lo) + _be3(mid) + _be3(hi)


def escape(data: bytes) -> str:
    return "".join("\\%03d" % b for b in data)


def build(blocks: list[dict], laf: list | None = None,
          nst: list[int] | None = None, lck: int = DEFAULT_LCK,
          lcl: int = DEFAULT_LCL) -> str:
    """blocks = [{"pid": 3 | None, "ops": [(op, a, b), ...], "pad": 0, "declare": True}]

    `declare=False` encodes with `pid` but omits the `fuo` field, which is how a
    real payload hides the block id.
    """
    nst = nst or DEFAULT_NST
    laf = laf or [1] * 108
    longest = max((len(b["ops"]) for b in blocks), default=1)
    ks = Keystream(lck, lcl, nst, longest)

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

    return (
        "-- Protected and obfuscated by Obscura | https://obscuravm.com | fixture\n"
        f"local lck={lck} local lcl={lcl}\n"
        f"local _NST={{{','.join(str(v) for v in nst)}}}\n"
        f"local laf={{{','.join(str(v) for v in laf)}}}\n"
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
