#!/usr/bin/env python3
"""Export isolated, explicitly unverified VM candidates to a .candidate.txt file."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules import deobfuscate
from deobfhercules.candidate_source import candidate_source


def main(argv=None):
    args = list(sys.argv[1:] if argv is None else argv)
    if len(args) != 2 or not args[1].endswith('.candidate.txt'):
        raise SystemExit('usage: candidate_source.py INPUT OUTPUT.candidate.txt')
    input_path, output_path = map(Path, args)
    if input_path.resolve() == output_path.resolve():
        raise SystemExit('input and output must differ')
    result = deobfuscate(input_path.read_text(encoding='utf-8'))
    if result.chunk is None or (result.stats or {}).get('payload_kind') not in ('VM', 'VM-in-BytecodeEncoder'):
        raise SystemExit('no decoded VM available; no file written')
    source, generated, omitted = candidate_source(result.chunk)
    if not generated:
        raise SystemExit('no candidate functions; no file written')
    output_path.write_text(source, encoding='utf-8')
    print(f'PARTIAL, UNVERIFIED: {generated} isolated candidates; {len(omitted)} omitted; not a recovered program')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
