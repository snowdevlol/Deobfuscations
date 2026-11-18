#!/usr/bin/env python3
"""Statically inventory a locally supplied Hercules corpus; never executes Lua."""
from __future__ import annotations
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules import deobfuscate, vm_analysis, vm_reconstruction


def report(root: Path) -> dict:
    samples = []
    aggregate_unsupported = Counter()
    for sample in sorted(root.glob('*/*.lua')):
        data = sample.read_bytes()
        item = {'sample': sample.relative_to(root).as_posix(), 'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data)}
        try:
            result = deobfuscate(data.decode('utf-8'))
            stats = result.stats or {}
            item.update(status=result.status, success=result.success,
                        instructions=stats.get('total_instructions'), translated_candidate_records=stats.get('translated_instructions'),
                        prototypes=stats.get('prototypes'), candidate_functions=stats.get('recovered_functions'),
                        wire_warnings=len(stats.get('wire_warnings', [])), unresolved_constants=stats.get('unresolved_constants'),
                        prototype_failures=stats.get('prototype_failures', []), opcode_coverage=stats.get('opcode_coverage', {}))
            coverage = item['opcode_coverage'].values()
            item['reachable_executable_records'] = sum(x.get('reachable_executable_records', 0) for x in coverage)
            item['translated_reachable_executable_records'] = sum(x.get('translated_reachable_executable_records', 0) for x in coverage)
            item['untranslated_reachable_executable_records'] = item['reachable_executable_records'] - item['translated_reachable_executable_records']
            item['data_records'] = sum(x.get('data_records', 0) for x in coverage)
            if result.chunk and stats.get('payload_kind') in ('VM', 'VM-in-BytecodeEncoder'):
                analyses = vm_analysis.analyse_tree(result.chunk)
                reachable = Counter(ins.opname for a in analyses for pc, ins in enumerate(a.chunk.Instructions)
                                    if pc in a.reachable and pc not in a.data)
                unsupported = {name: n for name, n in sorted(reachable.items()) if name not in vm_reconstruction.SUPPORTED}
                aggregate_unsupported.update(unsupported)
                item['reachable_opcodes'] = dict(sorted(reachable.items()))
                item['unsupported_reachable_opcodes'] = unsupported
                item['no_candidate_handler_reachable_records'] = sum(unsupported.values())
        except (UnicodeError, OSError, ValueError) as exc:
            item.update(status='CORPUS_ERROR', error=type(exc).__name__)
        samples.append(item)
    if not samples:
        raise ValueError('no *.lua files found in immediate subdirectories')
    return {'description': 'Static analysis only. Candidate records are not a connected or verified program.',
            'sample_count': len(samples), 'unsupported_reachable_totals': dict(aggregate_unsupported.most_common()), 'samples': samples}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    args.output.write_text(json.dumps(report(args.root), indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
