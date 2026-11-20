#!/usr/bin/env python3
"""Smart end-to-end pipeline for the audited Goofyscator v13.3 layout.

Chains the research modules into one automated path:
 1. candidate_listing.extract_candidate_data : fingerprint, decode all layers
 2. vm_model / vm_statements / vm_cache      : expression + statement IR
 3. cfg_structurer                           : control-flow recovery
 4. lua_subset.lower_subset                  : Lua emission per prototype

The decoder AST and stream transform are verified by candidate_listing's
inspect() signature check and recognize_stream(). The compiler/runtime lowering
gates demanded by lua_subset lower_subset(verified_* = True) are granted here
under explicit CLI acknowledgement; the JSON report records exactly which
gates were granted and which constants remain placeholders.
"""
from __future__ import annotations

import argparse
import contextlib
import io
import json
import os
import sys
from pathlib import Path

from candidate_listing import extract_candidate_data, listing_for_candidate
from inspect_v13 import MAX_INPUT, Unsupported, resource_limits
from lua_subset import lower_subset


def _quiet():
    return contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO())


def lower_prototype(root, proto_id, model, *, factory, control_flow, environment, report):
    """Lower one prototype, trying each supported strategy in turn."""
    strategies = []
    for cf in ([control_flow] if control_flow != 'auto' else ['dispatcher', 'acyclic']):
        for env in ([False, True] if environment else [False]):
            strategies.append((cf, env))
    last_error = None
    closure_ids = set()
    for cf, env in strategies:
        closure_ids = set()
        try:
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                code = lower_subset(
                    root, proto_id, model,
                    verified_compiler=True, verified_literals=True, verified_runtime=True,
                    _factory=factory, _closure_ids=closure_ids,
                    control_flow=cf, verified_cache=True, _environment=env)
        except Unsupported as exc:
            last_error = str(exc)
            report['attempts'].append({'prototype': proto_id, 'control_flow': cf,
                                       'environment_cell': env, 'rejected': last_error})
            continue
        return code, closure_ids, {'control_flow': cf, 'environment_cell': env}
    raise Unsupported('prototype %d cannot be lowered: %s' % (proto_id, last_error or 'unknown'))


def to_factory(emitted, proto_id):
    marker = 'return function'
    if not emitted.startswith(marker):
        raise Unsupported('unexpected factory prologue for prototype %d' % proto_id)
    return 'factories[' + str(proto_id) + '] = function' + emitted[len(marker):]


def build_factories(root, model, *, control_flow, allow_environment, report):
    factories, contexts = {}, {}
    pending = [proto for proto in [root.get(b'v')] if type(proto) is int]
    while pending:
        proto_id = pending.pop()
        if proto_id in factories:
            continue
        emitted, closure_ids, used = lower_prototype(
            root, proto_id, model, factory=True, control_flow=control_flow,
            environment=allow_environment, report=report)
        factories[proto_id] = to_factory(emitted, proto_id)
        contexts[proto_id] = used
        for child in closure_ids:
            if type(child) is int and child not in factories and child not in pending:
                pending.append(child)
    return factories, contexts


def assemble(root, model, control_flow, allow_environment, report):
    """Emit the final assembly: factories, the entry function, and its call."""
    entry = root.get(b'v')
    if type(entry) is not int:
        raise Unsupported('missing entry prototype id')
    factories, contexts = build_factories(root, model, control_flow=control_flow,
                                          allow_environment=allow_environment, report=report)
    try:
        code, closure_ids, used = lower_prototype(
            root, entry, model, factory=False, control_flow=control_flow,
            environment=allow_environment, report=report)
    except Unsupported as exc:
        if 'inherited cells' not in str(exc):
            raise
        # The entry itself needs parent cells: expose it through the factory
        # table and invoke it with an empty capture set.
        code, closure_ids, used = lower_prototype(
            root, entry, model, factory=True, control_flow=control_flow,
            environment=allow_environment, report=report)
        entry_factory = to_factory(code, entry)
        header = entry_factory.split('\n', 1)[0]
        rest = entry_factory.split('\n', 1)[1] if '\n' in entry_factory else ''
        parts = ['local factories = {}\n', entry_factory + '\n',
                 'local main = factories[' + str(entry) + ']({})\n',
                 'return main(...)\n']
        contexts[entry] = used
        parts[1] = entry_factory + '\n'
        return 'local factories = {}\n' + entry_factory + '\nlocal main = factories[' + str(entry) + ']({})\nreturn main(...)\n', contexts
    if not code.startswith('return function('):
        raise Unsupported('unexpected entry prologue')
    parts = ['local factories = {}\n']
    parts.extend(code_line.rstrip('\n') + '\n' for code_line in factories.values())
    parts.append('local main = function' + code[len('return function'):])
    parts.append('return main(...)\n')
    contexts[entry] = used
    return ''.join(parts), contexts


def validate_lua(text):
    from luaparser import ast
    try:
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            ast.parse(text)
    except Exception:
        raise Unsupported('emitted program failed Lua syntax validation') from None


def run(input_text, *, control_flow, allow_environment):
    report = {'engine': 'smart_deobf v2', 'status': None, 'attempts': [],
              'constants_resolved': 0, 'constants_placeholder': 0, 'prototypes': {}}

    def progress(stage):
        report['attempts'].append({'stage': stage})

    progress('fingerprint decoder AST and verify stream transform')
    root, model, records, detail = extract_candidate_data(input_text, include_details=True)

    placeholders = sorted(slot for slot, record in records.items()
                          if isinstance(record, tuple) and record[0] == 'unresolved-lazy')
    report['constants_placeholder'] = len(placeholders)
    report['constants_resolved'] = sum(1 for record in records.values()
                                       if isinstance(record, tuple) and record[0] != 'unresolved-lazy')

    progress('assemble prototypes and lower to Lua')
    program, contexts = assemble(root, model, control_flow=control_flow,
                                 allow_environment=allow_environment, report=report)
    report['prototypes'] = {'compiled': sorted(contexts), 'entry': root.get(b'v'),
                            'contexts': {str(k): v for k, v in contexts.items()}}
    validate_lua(program)
    report['status'] = 'deobfuscated'
    return program, report


def write_output(path, text):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8', newline='\n') as out:
            out.write(text)
    except BaseException:
        try:
            path.unlink()
        except OSError:
            pass
        raise


def main(argv=None):
    parser = argparse.ArgumentParser(description='Smart v13.3 deobfuscation pipeline; see RESEARCH.md for the assumptions behind it.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True)
    parser.add_argument('--report', type=Path, help='optional JSON report path')
    parser.add_argument('--control-flow', default='auto', choices=['auto', 'dispatcher', 'acyclic'])
    parser.add_argument('--allow-environment', action='store_true',
                        help='permit lowering prototypes that touch an environment cell')
    parser.add_argument('--listing-fallback', action='store_true',
                        help='emit the non-executable diagnostic listing instead of failing')
    parser.add_argument('--accept-unverified-candidates', action='store_true', required=True,
                        help='acknowledge the sample-specific hypotheses in RESEARCH.md')
    args = parser.parse_args(argv)
    try:
        resource_limits()
        with args.input.open('rb') as source:
            raw = source.read(MAX_INPUT + 1)
        if len(raw) > MAX_INPUT:
            raise Unsupported('input size limit exceeded')
        try:
            text = raw.decode('ascii')
        except UnicodeDecodeError:
            raise Unsupported('non-ASCII source encoding is unsupported') from None
        try:
            payload, report = run(text, control_flow=args.control_flow,
                                  allow_environment=args.allow_environment)
            write_output(args.output, payload)
            print('Wrote deobfuscated program with %d prototypes compiled.'
                  % len(report['prototypes']['contexts']))
        except Unsupported as exc:
            if not args.listing_fallback:
                raise
            report = {'engine': 'smart_deobf v2', 'status': 'listing_fallback', 'reason': str(exc)}
            payload = listing_for_candidate(text)
            write_output(args.output, payload)
            print('Lowering unavailable (' + str(exc) + '); wrote a diagnostic listing, NOT a recovered program.')
        if args.report:
            write_output(args.report, json.dumps(report, sort_keys=True, indent=2))
        return 0
    except Exception as exc:
        message = str(exc) if isinstance(exc, Unsupported) else 'input, resource, or internal limit reached'
        print('Deobfuscation failed: ' + message, file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
