#!/usr/bin/env python3
"""Bot adapter: recover Obscura VM bytecode and write a text dump.

    python3 bot_adapter.py <input> <output> [--json <path>] [--max-bytes N]

Exit codes: 0 ok, 2 usage/IO, 3 payload not decoded.

This never executes the payload or any Lua. The dump is bytecode, not source:
full Lua recovery needs the external Obscura engine, which the bot calls
separately when it is installed.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from collections import Counter  # noqa: E402

from decode import Decoder, Payload, PayloadError, Scheme, stack_profile  # noqa: E402

MAX_BYTES = 8 * 1024 * 1024


def parse(argv):
    args = {"json": None, "strings": None, "max_bytes": MAX_BYTES, "rest": []}
    it = iter(argv)
    for item in it:
        if item == "--json":
            args["json"] = next(it, None)
        elif item == "--strings":
            args["strings"] = next(it, None)
        elif item == "--max-bytes":
            args["max_bytes"] = int(next(it, "0") or 0)
        else:
            args["rest"].append(item)
    return args


def opcode_names(payload) -> dict:
    """Semantic names for this exact build, when the table knows its fingerprint.

    Names are derived from instruction-level behaviour analysis of that build:
    an opcode that could not be resolved to a single operation is left unnamed
    rather than guessed. Other builds simply get no names.
    """
    path = Path(__file__).resolve().parent / "opcode_names.json"
    try:
        table = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    entry = table.get(payload.build_fingerprint())
    return entry if isinstance(entry, dict) else {}


def dump(payload, decoder, report) -> str:
    handlers = len({v for v in payload.laf if v is not False})
    lines = [
        "; Obscura VM bytecode (static recovery, nothing executed)",
        f"; blocks={report.total} instructions={sum(b.n for b in payload.blocks)}"
        f" clean={report.ok}/{report.total} ambiguous={report.ambiguous}"
        f" dispatch={payload.dispatch}"
        + (f" modulus={payload.modulus}" if payload.modulus else ""),
        f"; lck={payload.lck} laf={len(payload.laf)} handlers={handlers}"
        f" scheme_mined={len(payload.mined)}/{len(Scheme.__dataclass_fields__)}",
    ]
    if report.failed:
        lines.append(f"; undecoded blocks: {report.failed[:20]}")
    names = opcode_names(payload)
    if names:
        lines.append(f"; build={payload.build_fingerprint()} named_ops={len(names)}"
                     f" (unnamed opcodes keep their number; numbering is per build)")
    try:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import handlers as vm_handlers
        effects = vm_handlers.opcode_effects(payload.src)
        profile = stack_profile(report.blocks, {str(k): v for k, v in effects.items()})
        lines.append(
            f"; vm: {len(effects)}/{len(vm_handlers.opcode_table(payload.src))} opcodes tied to handlers,"
            f" stack modelled in {profile['modelled']}/{profile['blocks']} blocks,"
            f" peak depth {profile['peak']}, {profile['balanced']} end balanced")
    except Exception:
        pass
    constant_op = next((int(raw) for raw, name in names.items() if name == "CONSTANT"), None)
    records = payload.constant_records(report.blocks, constant_op) if constant_op else []
    if records:
        tags = {}
        for record in records:
            tags[record["tag"]] = tags.get(record["tag"], 0) + 1
        summary = " ".join(f"tag{tag}x{count}" for tag, count in sorted(tags.items(), key=lambda kv: (kv[0] is None, kv[0])))
        lines.append(f"; constants={len(records)} uses in {len(payload.constant_blocks())} blobs ({summary});"
                     f" operand = byte offset into the block's own blob")
    strings = payload.strings()
    if strings:
        lines.append(f"; strings={len(strings)} decoded literals (xor241; values the loader builds at run time are not listed)")
    counts = Counter(op for row in report.blocks for op, _a, _b in row["_instructions"])
    if counts:
        top = " ".join(f"op{op}x{count}" for op, count in counts.most_common(8))
        lines.append(f"; ops distinct={len(counts)} total={sum(counts.values())} top: {top}")
        lines.append("; columns: ip  op(raw, per build)  name(semantic, when known)  slot(handler)  operand_a  operand_b")
    for row in report.blocks:
        lines.append(f"; block {row['index']} pid={row['pid']} ({row['pid_source']})"
                     f" n={row['instructions']}")
        for ip, (op, a, b) in enumerate(row["_instructions"], 1):
            slot = payload.slot_for(op)
            name = names.get(str(op), "")
            lines.append(f"  {ip:05d}  op{op:<6d} {name:<24s} slot{str(slot):<5s} {a:>8d} {b:>8d}")
    return "\n".join(lines) + "\n"


def main(argv) -> int:
    args = parse(argv)
    rest = args["rest"]
    if len(rest) != 2:
        print("usage: bot_adapter.py <input> <output> [--json PATH]", file=sys.stderr)
        return 2
    src, dst = Path(rest[0]), Path(rest[1])
    try:
        size = src.stat().st_size
        if args["max_bytes"] and size > args["max_bytes"]:
            print(f"input too large: {size} bytes (limit {args['max_bytes']})", file=sys.stderr)
            return 2
        text = src.read_text(encoding="utf-8", errors="replace")
    except OSError as exc:
        print(f"cannot read {src}: {exc}", file=sys.stderr)
        return 2

    try:
        payload = Payload(text)
        decoder = Decoder(payload)
        report = decoder.run()
    except PayloadError as exc:
        print(f"not an Obscura payload: {exc}", file=sys.stderr)
        return 3

    dst.write_text(dump(payload, decoder, report), encoding="utf-8")
    if args["strings"]:
        Path(args["strings"]).write_text("\n".join(payload.strings()) + "\n", encoding="utf-8")
    if args["json"]:
        rows = [{k: v for k, v in r.items() if k != "_instructions"} for r in report.blocks]
        Path(args["json"]).write_text(json.dumps(rows, indent=1), encoding="utf-8")

    print(f"blocks={report.total} instructions={sum(b.n for b in payload.blocks)}"
          f" clean={report.ok}/{report.total} ambiguous={report.ambiguous}")
    return 0 if report.ok == report.total else 3


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
