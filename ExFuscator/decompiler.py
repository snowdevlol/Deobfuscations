#!/usr/bin/env python3
"""Experimental integrated static decompiler reading view, not original source.

The existing decoder and lifter remain authoritative for the low-level
artifact. The reading candidate may intentionally omit unreconstructed regions;
its separate diagnostic and JSON evidence are mandatory. Never execute either.
"""
import argparse
import json
from pathlib import Path

from analysis_v3 import analyze as analyze_vm
from cleanup import (MAX_OUTPUT, _checked_parse, _ensure_safety_barrier, cleanup,
                     validate_control_flow, validate_partial_lift)
from decompile import lift
from exfuscator import MAX_INPUT, Unsupported, _cli_budget
from reading_ast import (exclude_labeled_unknown_suffixes, infer_names, portable_view,
                         remove_adjacent_gotos, simplify_literal_prefix)
from semantic import analyze as analyze_semantic
from structure import HEADER, SAFETY_BARRIER, structure_cleaned, remove_unused_register_locals
from vm_instructions import decode

WARNING = ('-- PARTIAL DECOMPILER VIEW; NOT VERIFIED EQUIVALENT OR ORIGINAL SOURCE.\n'
           '-- Omitted control/operations are NOT no-ops. Consult the separate diagnostic and report.\n'
           '-- Never execute this candidate or its diagnostic.\n')


def _whole_chunk_stub():
    return WARNING + HEADER + SAFETY_BARRIER + '-- UNRESOLVED: entire candidate omitted; inspect the diagnostic artifact.\n'


def reconstruct(text, *, mode='readable', target='lua52', input_kind='auto'):
    """Return candidate, complete low-level diagnostic, and structured evidence.

    This is an integrated reading pipeline, not a proof or full decompiler. The
    readable mode includes legacy structure passes whose assumptions are also
    documented; conservative/detailed bypass those passes, but cannot undo any
    transformations already present in a partial input or the existing lifter.
    """
    if mode not in ('readable', 'conservative', 'detailed'):
        raise Unsupported('unknown decompiler mode')
    if target not in ('lua51', 'lua52', 'lua53', 'lua54', 'luau'):
        raise Unsupported('unknown output target')
    if input_kind not in ('auto', 'vm', 'partial'):
        raise Unsupported('unknown input kind')
    program, vm_report = None, None
    if input_kind == 'auto':
        try:
            validate_partial_lift(text)
            input_kind = 'partial'
        except Unsupported:
            input_kind = 'vm'
    if input_kind == 'vm':
        if len(text.encode('utf8')) > MAX_INPUT:
            raise Unsupported('VM input size limit')
        program = decode(text)
        vm_report = analyze_vm(program)
        diagnostic, _ = lift(program, detailed=True)
    else:
        validate_partial_lift(text)
        diagnostic = _ensure_safety_barrier(text)
    if len(diagnostic.encode('utf8')) > MAX_OUTPUT:
        raise Unsupported('diagnostic size limit')
    validate_control_flow(_checked_parse(diagnostic), 'lua54')
    cleanup_report, cleanup_error = None, None
    # Do not feed an artificially added diagnostic barrier back into structure.
    # Strip only our exact prior reading header/barrier; the diagnostic retains it.
    work = text if input_kind == 'partial' else diagnostic
    if input_kind == 'partial':
        for prefix in (WARNING + HEADER + SAFETY_BARRIER, HEADER + SAFETY_BARRIER,
                       '-- READING CANDIDATE ONLY; NOT VERIFIED EQUIVALENT.\n' + SAFETY_BARRIER):
            if work.startswith(prefix):
                work = work[len(prefix):]
                break
    if mode == 'readable':
        before_cleanup = work
        try:
            work, cleanup_report = cleanup(work, quarantine={'barrier', 'decoy', 'resolve', 'upvalues', 'entry', 'deadcode'})
        except (Unsupported, ValueError, RecursionError) as exc:
            cleanup_error = str(exc)[:240]
            work = before_cleanup
    legacy_off = mode != 'readable'
    work, structure_stats = structure_cleaned(work, no_fold=legacy_off, no_funcs=legacy_off,
                                               no_loops2=legacy_off, no_names=legacy_off,
                                               no_strip_comments=True, target='lua52')
    omitted, rewrites, names, skipped = [], [], [], []
    if mode == 'readable' or target in ('lua51', 'luau'):
        try:
            work, goto_rewrites = remove_adjacent_gotos(work)
            rewrites.extend(goto_rewrites)
        except Unsupported as exc:
            skipped.append({'stage': 'adjacent_goto', 'reason': str(exc)[:240]})
    if mode == 'readable':
        try:
            work, excluded = exclude_labeled_unknown_suffixes(work)
            omitted.extend(dict(kind='labeled_region', **entry) for entry in excluded)
        except Unsupported as exc:
            skipped.append({'stage': 'separate_regions', 'reason': str(exc)[:240]})
    if mode == 'readable' or target in ('lua51', 'luau'):
        try:
            candidate, portable_omissions = portable_view(work)
        except (Unsupported, ValueError) as exc:
            candidate, portable_omissions = None, [{'kind': 'whole_chunk', 'reason': 'portable analysis failed: ' + str(exc)[:200]}]
        omitted.extend(portable_omissions)
        work = _whole_chunk_stub() if candidate is None else candidate
    if mode == 'readable' and not any(x['kind'] == 'whole_chunk' for x in omitted):
        try:
            work, literal_rewrites = simplify_literal_prefix(work)
            rewrites.extend(literal_rewrites)
            work, removed_locals = remove_unused_register_locals(work, _checked_parse(work))
            if removed_locals['unused_register_locals_removed']:
                rewrites.append({'kind': 'unused_register_declarations', **removed_locals,
                                 'evidence': 'uninitialized local registers with no remaining code-token references',
                                 'reason': 'reading-view only; omitted regions are retained in diagnostic',
                                 'confidence': 'HIGH in candidate model'})
            work, names = infer_names(work)
        except Unsupported as exc:
            skipped.append({'stage': 'literal_or_names', 'reason': str(exc)[:240]})
    if not work.startswith(WARNING):
        work = WARNING + work
    try:
        tree = _checked_parse(work)
        validate_control_flow(tree, target)
    except Unsupported as exc:
        omitted.append({'kind': 'whole_chunk', 'reason': 'target validation failed; candidate retained only in diagnostic',
                        'validation_error': str(exc)[:240]})
        work = _whole_chunk_stub()
        tree = _checked_parse(work)
        validate_control_flow(tree, target)
    if len(work.encode('utf8')) > MAX_OUTPUT:
        raise Unsupported('reading output size limit')
    semantic_report = analyze_semantic(work, tree, structure_stats['functions_named_details'] +
                                       structure_stats['inferred_locals_details'] + names)
    report = {'schema': 'exfuscator-decompiler-1', 'mode': mode, 'target': target, 'input_kind': input_kind,
              'equivalence': 'not established', 'original_source': 'not established',
              'diagnostic_required': True, 'omitted_regions': omitted, 'rewrites': rewrites,
              'skipped_stages': skipped, 'inferred_names': names, 'semantic': semantic_report, 'decoded_cfg': vm_report,
              'cleanup_error': cleanup_error, 'cleanup_report': cleanup_report,
              'structure': structure_stats,
              'limitations': ['reading view is incomplete when any region is omitted; omissions are not no-ops',
                              'original names, environment, captures, wrapper and handler bindings are unverified',
                              'Lua/Luau parser and target validation cover only a conservative subset',
                              'readable mode uses existing experimental cleanup/structure passes',
                              'debug hooks and reflective inspection of locals are not modeled',
                              'CFG and dataflow do not prove runtime equivalence']}
    return work, diagnostic, report


def main(argv=None):
    parser = argparse.ArgumentParser(description='Static partial decompiler; never executes Lua or generated output.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True, help='new reading candidate file')
    parser.add_argument('--diagnostic', type=Path, required=True, help='new detailed low-level Lua artifact')
    parser.add_argument('--report', type=Path, required=True, help='new JSON evidence report')
    parser.add_argument('--mode', choices=('readable', 'conservative', 'detailed'), default='readable')
    parser.add_argument('--target', choices=('lua51', 'lua52', 'lua53', 'lua54', 'luau'), default='lua52')
    parser.add_argument('--input-kind', choices=('auto', 'vm', 'partial'), default='auto')
    args = parser.parse_args(argv)
    created, streams = [], []
    try:
        expected = '.luau' if args.target == 'luau' else '.lua'
        if args.output.suffix.lower() != expected or args.diagnostic.suffix.lower() != '.lua' or args.report.suffix.lower() != '.json':
            raise Unsupported('candidate, diagnostic and report extensions do not match their targets')
        paths = [args.input.resolve(), args.output.resolve(), args.diagnostic.resolve(), args.report.resolve()]
        if len(set(paths)) != len(paths) or any(p.exists() for p in (args.output, args.diagnostic, args.report)):
            raise Unsupported('input and new output paths must be distinct and outputs must not already exist')
        if args.input.stat().st_size > MAX_OUTPUT:
            raise Unsupported('input size limit')
        with _cli_budget():
            source = args.input.read_text(encoding='utf8')
            result, diagnostic, report = reconstruct(source, mode=args.mode, target=args.target, input_kind=args.input_kind)
            report_json = json.dumps(report, ensure_ascii=True, indent=2) + '\n'
            if len(report_json.encode('utf8')) > 16 * 1024 * 1024:
                raise Unsupported('report size limit')
            for path in (args.output, args.diagnostic, args.report):
                stream = path.open('x', encoding='utf8', newline='\n')
                created.append(path)
                streams.append(stream)
            for stream, content in zip(streams, (result, diagnostic, report_json)):
                stream.write(content)
            for stream in streams:
                stream.close()
    except (OSError, UnicodeError, Unsupported, ValueError, TimeoutError, MemoryError, RecursionError) as exc:
        for stream in streams:
            stream.close()
        for path in created:
            path.unlink(missing_ok=True)
        parser.exit(1, f'Decompiler failed: {exc}\n')
    print('Partial reading candidate, diagnostic and report written; equivalence not proven.')


if __name__ == '__main__':
    main()
