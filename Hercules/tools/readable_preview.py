#!/usr/bin/env python3
"""Generate a compact, explicitly unverified VM source preview without execution."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules import deobfuscate
from deobfhercules.readable_preview import readable_preview


def main(argv=None):
    args = list(sys.argv[1:] if argv is None else argv)
    if len(args) != 2 or not args[1].endswith('.candidate.txt'):
        raise SystemExit('usage: readable_preview.py INPUT OUTPUT.candidate.txt')
    inp, out = map(Path, args)
    if inp.resolve() == out.resolve():
        raise SystemExit('input and output must differ')
    result = deobfuscate(inp.read_text(encoding='utf-8'))
    if result.chunk is None or (result.stats or {}).get('payload_kind') not in ('VM', 'VM-in-BytecodeEncoder'):
        raise SystemExit('no decoded VM; no file written')
    source, reason = readable_preview(result.chunk)
    if source is None:
        raise SystemExit('entry candidate unavailable; no file written: ' + reason)
    out.write_text(source, encoding='utf-8')
    print('PARTIAL, UNVERIFIED candidate; not a recovered program; nothing executed')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
