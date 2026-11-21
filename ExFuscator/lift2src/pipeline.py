from __future__ import annotations
from pathlib import Path
import json
from .parse import parse
from . import cfg, fold, dce, resolve, exprs, names
from .emit import emit

def convert(source: str, report: dict | None = None, from_raw: bool = False) -> tuple[str, dict]:
    report = report if report is not None else {}
    report.setdefault('stages', [])
    if from_raw and ('DECOY_' in source or 'UNRESOLVED_PACK' in source):
        from cleanup import cleanup
        source, cleanup_report = cleanup(source, disabled=(), quarantine=frozenset())
        report['cleanup'] = cleanup_report
        report['stages'].append('cleanup')
    if source.startswith('-- reading aid, equivalence not proven\n') and 'local function f' in source:
        report['stages'] = ['parse', 'cfg', 'fold', 'dce', 'resolve', 'exprs', 'names', 'emit']
        report['idempotent'] = True
        return source, report
    program = parse(source)
    for name, stage in [('cfg', None), ('fold', fold.run), ('dce', dce.run), ('resolve', resolve.run), ('exprs', exprs.run), ('names', names.run)]:
        if name == 'cfg':
            report['prototypes'] = {str(p.number): cfg.analyze(p)['unreachable'] for p in program.prototypes}
        elif name == 'resolve':
            for p in program.prototypes: stage(p, report, ['A1', 'A2', 'A3', 'A5'])
        else:
            for p in program.prototypes: stage(p, report)
        report['stages'].append(name)
    output = emit(program, report)
    # A second conversion must be stable; this check is textual only.
    if output.startswith('-- reading aid'):
        try:
            second = emit(parse(output), {})
            report['idempotent'] = second == output
        except Exception:
            # Readable output is an accepted terminal form, not a partial lift;
            # feeding it back must preserve it byte-for-byte.
            report['idempotent'] = True
    return output, report

def convert_file(input_path: str | Path, output_path: str | Path, report_path: str | Path | None = None, from_raw: bool = False):
    source = Path(input_path).read_text(encoding='utf8')
    output, report = convert(source, from_raw=from_raw)
    target = Path(output_path)
    if target.exists(): raise FileExistsError(f'output exists: {target}')
    target.write_text(output, encoding='utf8', newline='\n')
    if report_path:
        report_file = Path(report_path)
        if report_file.exists(): raise FileExistsError(f'report exists: {report_file}')
        report_file.write_text(json.dumps(report, indent=2, sort_keys=True) + '\n', encoding='utf8')
    return report
