"""Tests for the Obscura bytecode decoder.

No protected sample is needed: `make_payload.build()` writes a payload whose
instructions are known, using the exact inverse of the decoder's arithmetic.
"""

from __future__ import annotations

import random
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from decode import Decoder, Keystream, Payload, PayloadError, main  # noqa: E402
from make_payload import build, encode_instruction  # noqa: E402


def random_ops(n: int, seed: int = 0, op_max: int = 108):
    rng = random.Random(seed)
    return [(rng.randint(1, op_max), rng.randrange(16777213), rng.randrange(16777213))
            for _ in range(n)]


def decode_text(text: str):
    payload = Payload(text)
    decoder = Decoder(payload)
    return payload, decoder, decoder.run()


def test_roundtrip_with_declared_ids():
    specs = [
        {"pid": 3, "ops": random_ops(40, seed=1)},
        {"pid": 7, "ops": random_ops(12, seed=2)},
        {"pid": 1, "ops": random_ops(1, seed=3)},
    ]
    _, decoder, report = decode_text(build(specs))
    assert report.ok == report.total == 3
    assert report.ambiguous == 0
    for spec, block in zip(specs, decoder.p.blocks):
        got = [tuple(x) for x in decoder.decode(block, spec["pid"])]
        assert got == [tuple(x) for x in spec["ops"]]


def test_id_is_recovered_when_fuo_missing():
    ops = random_ops(24, seed=4)
    payload, decoder, report = decode_text(build([{"pid": 7, "ops": ops, "declare": False}]))
    assert payload.blocks[0].declared_pid is None
    row = report.blocks[0]
    assert row["pid_source"] == "recovered"
    assert row["pid"] == 7
    assert [tuple(x) for x in decoder.decode(payload.blocks[0], row["pid"])] == [tuple(x) for x in ops]


def test_wrong_declared_id_falls_back_to_recovery():
    ops = random_ops(16, seed=5)
    text = build([{"pid": 7, "ops": ops}]).replace("fuo=7", "fuo=999")
    _, decoder, report = decode_text(text)
    assert report.blocks[0]["pid"] == 7
    assert report.blocks[0]["pid_source"] == "recovered"


def test_truncated_block_is_reported_not_fatal():
    ops = random_ops(5, seed=6)
    spec = [{"pid": 3, "ops": ops, "pad": 4}]
    payload, decoder, report = decode_text(build(spec))
    block = payload.blocks[0]
    assert block.truncated == 4
    assert block.n == 5
    assert report.ok == 1
    assert len(decoder.decode(block, 3)) == 5


def test_encoder_is_exact_inverse_of_decoder():
    ops = random_ops(3, seed=7)
    payload, decoder, _ = decode_text(build([{"pid": 9, "ops": ops}]))
    ks = Keystream(payload.lck, payload.lcl, payload.nst, 3)
    blob = encode_instruction(ks, 2, 9, *ops[1])
    assert blob == payload.blocks[0].data[9:18]
    assert decoder.decode(payload.blocks[0], 9)[1] == ops[1]


@pytest.mark.parametrize("text", [
    "",
    "print('hello')",
    "-- Protected and obfuscated by Obscura\nprint(1)\n",
    "local lck=16777213\n" + "x" * 200,
])
def test_non_payload_inputs_raise_readable_errors(text):
    with pytest.raises(PayloadError) as exc:
        Payload(text)
    assert str(exc.value)


def test_opcode_limit_follows_laf_size():
    payload = Payload(build([{"pid": 2, "ops": random_ops(4, seed=8)}], laf=[1] * 50))
    assert payload.opcode_limit == 50
    decoder = Decoder(payload)
    # opcodes were generated in 1..108, so anything above 50 must be rejected
    assert not decoder.sane([(60, 0, 0)])


def test_cli_exit_codes(tmp_path):
    good = tmp_path / "ok.txt"
    good.write_text(build([{"pid": 3, "ops": random_ops(8, seed=9)}]), encoding="utf-8")
    bad = tmp_path / "bad.txt"
    bad.write_text("print('nope')", encoding="utf-8")

    assert main([str(good), "--check"]) == 0
    assert main([str(bad), "--check"]) == 2
    assert main([str(tmp_path / "missing.txt"), "--check"]) == 2


def test_asm_and_json_outputs(tmp_path):
    src = tmp_path / "payload.txt"
    src.write_text(build([{"pid": 4, "ops": random_ops(6, seed=10)}]), encoding="utf-8")
    asm = tmp_path / "out.asm"
    js = tmp_path / "out.json"
    assert main([str(src), "--asm", str(asm), "--json", str(js)]) == 0
    text = asm.read_text(encoding="utf-8")
    assert "; block 0 pid=4 n=6" in text
    assert len([ln for ln in text.splitlines() if ln.strip().startswith(("00001", "00002"))]) == 2
    assert '"opcodes_in_range": true' in js.read_text(encoding="utf-8")


REAL = Path(__file__).resolve().parents[3] / "artifacts" / "obscura-payload.txt"


@pytest.mark.skipif(not REAL.exists(), reason="sample payload not present (kept untracked)")
def test_real_sample_decodes_completely():
    payload, decoder, report = decode_text(REAL.read_text(encoding="utf-8", errors="replace"))
    assert report.total == 207
    assert report.ok == 207
    assert report.ambiguous == 0
    assert sum(b.n for b in payload.blocks) == 20673
    assert len({v for v in payload.laf if v is not False}) == 81
    used = {int(k) for row in report.blocks for k in row["histogram"]}
    assert len(used) == 69
    assert all(1 <= op <= payload.opcode_limit for op in used)


def test_scheme_is_mined_from_the_payload_not_assumed():
    from decode import Scheme
    ops = random_ops(10, seed=12)
    payload, decoder, report = decode_text(build([{"pid": 5, "ops": ops}]))
    assert payload.scheme == Scheme()
    assert len(payload.mined) == len(Scheme.__dataclass_fields__)
    assert report.ok == 1


def test_custom_scheme_roundtrip():
    from decode import Scheme
    custom = Scheme(lcs_m1=9963879, lcs_m2=4733999, lfg_a=14843803,
                    lfg_b=11250995, lfg_c1=12296509, lfg_c2=12296511,
                    pid_a=110293, pid_b=2654435763, pid_c=40507,
                    pid_o1=101, pid_o2=199, ks_a=6923717, ks_b=220473,
                    ks_c=5463667, chn_a=4284377, nc_a=39527, nc_b=1257179,
                    nc_c=2213, nc_d=52697, nc_e=52699, nc_f=2209,
                    hc_seed=9658707, hc_a=5807071, hc_b=163913, hc_c=15148219)
    ops = random_ops(14, seed=13)
    payload, decoder, _ = decode_text(build([{"pid": 8, "ops": ops}], scheme=custom))
    assert payload.scheme == custom
    assert len(payload.mined) == len(custom.__dataclass_fields__)
    assert [tuple(x) for x in decoder.decode(payload.blocks[0], 8)] == [tuple(x) for x in ops]


def test_payload_without_helper_bodies_uses_defaults():
    from decode import Scheme
    ops = random_ops(6, seed=14)
    payload, decoder, report = decode_text(build([{"pid": 2, "ops": ops}], emit_header=False))
    assert payload.mined == []
    assert payload.scheme == Scheme()
    assert report.ok == 1


@pytest.mark.skipif(not REAL.exists(), reason="sample payload not present (kept untracked)")
def test_real_sample_scheme_matches_defaults():
    from decode import Scheme, mine_scheme
    text = REAL.read_text(encoding="utf-8", errors="replace")
    flat = __import__("re").sub(r"\\(\d{1,3})", lambda m: chr(int(m.group(1)) & 0xFF), text)
    scheme, mined = mine_scheme(flat)
    assert scheme == Scheme()
    assert len(mined) == len(Scheme.__dataclass_fields__)


def test_permuted_dispatch_is_detected_and_round_trips():
    rng = random.Random(21)
    ops = [(rng.randrange(16777213), rng.randrange(1000), rng.randrange(1000)) for _ in range(20)]
    text = build([{"pid": 4, "ops": ops}], dispatch="permuted", modulus=97)
    payload, decoder, report = decode_text(text)
    assert payload.dispatch == "permuted"
    assert payload.modulus == 97
    assert report.ok == 1
    assert [tuple(x) for x in decoder.decode(payload.blocks[0], 4)] == [tuple(x) for x in ops]


def test_permuted_dispatch_recovers_missing_id_with_sparse_map():
    rng = random.Random(22)
    laf = [False if i % 4 == 0 else i for i in range(1, 98)]  # 97 slots, 24 unused
    valid = [i for i in range(97) if laf[i] is not False]
    ops = [(valid[rng.randrange(len(valid))], rng.randrange(500), rng.randrange(500))
           for _ in range(30)]
    payload, decoder, report = decode_text(
        build([{"pid": 6, "ops": ops, "declare": False}], laf=laf,
              dispatch="permuted", modulus=97))
    assert payload.dispatch == "permuted"
    assert report.blocks[0]["pid"] == 6
    assert [tuple(x) for x in decoder.decode(payload.blocks[0], 6)] == [tuple(x) for x in ops]


def test_impossible_permuted_modulus_is_rejected():
    text = build([{"pid": 1, "ops": [(1, 2, 3)]}], dispatch="permuted", modulus=200)
    with pytest.raises(PayloadError) as exc:
        Payload(text)
    assert "modulo 200" in str(exc.value)
