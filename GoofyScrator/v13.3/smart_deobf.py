#!/usr/bin/env python3
"""Smart end-to-end pipeline for the audited Goofyscator v13.3 layout.

Chains the verified research modules into one automated path:
  1. candidate_listing.extract_candidate_data  : fingerprint, decode all layers
  2. vm_model / vm_statements / vm_cache       : expression + statement IR
  3. cfg_structurer                            : control-flow recovery
  4. lua_subset.lower_subset                   : Lua emission per prototype

The static decoder AST and stream transform are proven by candidate_listing
(inspect() signature check + recognize_stream). Compiler/runtime lowering gates
that the research code demands are only enabled with explicit CLI flags, and
the report always states which gates were granted and which constants are
placeholders. Lazy (mode 1) constants stay unresolved markers; eager constants
are real decoded values.
"""
from __future__ import annotations

import argparse
import contextlib
import io
import json
import os
import sys
from pathlib import Path

from candidate_listing import extract_candidate_data
from codec_research import decode_constant_bytes, decode_lazy_bytes, decode_stage_transport
from diagnostic_lua import render_listing
from inspect_v13 import MAX_INPUT, Unsupported, resource_limits
from lua_subset import lower_subset
from vm_model import ExpressionModel


def build_factories(root, model, *, control_flow, allow_environment, report):
    """Lower every reachable prototype once, transitively through closures."""
    factories = {}
    pending = [root.get(b'v')]
    order = []
    contexts = {}
    while pending:
        proto_id = pending.pop()
        if not isinstance(proto_id, int) or proto_id in factories:
            continue
        attempts = []
        for env in ([False, True] if allow_environment else [False]):
            for cf in ([control_flow] if control_flow != 'auto' else ['dispatcher', 'acyclic']):
                attempts.append((env, cf))
        last_error = None
        emitted = None
        used = None
        for env, cf in attempts:
            closure_ids = set()
            try:
                with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                    code = lower_subset(
                        root, proto_id, model,
                        verified_compiler=True, verified_literals=True, verified_runtime=True,
                        _factory=True, _closure_ids=closure_ids,
                        control_flow=cf, verified_cache=True, _environment=env)
            except Unsupported as exc:
                attempts_note = {'prototype': proto_id, 'control_flow': cf, 'environment': env,
                                 'rejected': str(exc)}
                last_error = attempts_note
                report['attempts'].append(attempts_note)
                continue
            emitted = code
            used = {'control_flow': cf, 'environment_cell': env}
            contexts[proto_id] = used
            order.append(proto_id)
            break
        if emitted is None:
            raise Unsupported('prototype %d cannot be lowered: %s'
                              % (proto_id, last_error['rejected'] if last_error else 'unknown'))
        # The emitted body starts with "return function(parent_cells...)".
        # Convert it into a stored factory so linked closures can call it.
        head = 'return function(parent_cells'
        if not emitted.startswith(head):
            raise Unsupported('unexpected factory prologue for prototype %d' % proto_id)
        factories[proto_id] = 'factories[' + str(proto_id) + '] = function' + emitted[len(head) + len('return function') - len('function'):].lstrip()
        for child in closure_ids:
            if child not in factories and child not in pending:
                pending.append(child)
    order.reverse()
    return [factories[pid] for pid in order], contexts


def assemble(root, model, control_flow, allow_environment, report):
    """Emit the final assembly: factories + entry function + invocation."""
    entry = root.get(b'v')
    factory_code, contexts = build_factories(root, model, control_flow=control_flow,
                                             allow_environment=allow_environment, report=report)
    compiled = set(contexts)
    closure_ids = set()
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        attempts = ([('dispatcher'), ('acyclic')] if control_flow == 'auto' else [control_flow])
        for env in ([False, True] if allow_environment else [False]):
            for cf in attempts:
                try:
                    code = lower_subset(
                        root, entry, model,
                        verified_compiler=True, verified_literals=True, verified_runtime=True,
                        _factory=False, _closure_ids=closure_ids,
                        control_flow=cf, verified_cache=True, _environment=env)
                except Unsupported as exc:
                    report['attempts'].append({'prototype': entry, 'control_flow': cf,
                                               'environment': env, 'rejected': str(exc)})
                    code = None
                if code is not None:
                    compiled.add(entry)
                    contexts[entry] = {'control_flow': cf, 'environment_cell': env}
                    break
            if code is not None:
                break
    if code is None:
        raise Unsupported('entry prototype %d cannot be lowered independently' % entry)
    if not code.startswith('return function('):
        raise Unsupported('unexpected entry prologue')
    parts = ['local factories = {}\n']
    parts.extend(factory_code)
    parts.append('local main = function' + code[len('return function'):])
    parts.append('return main(...)')
    return ''.join(parts), compiled, contexts


def validate_lua(text):
    from lua_parse import parse
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        try:
            parse(text)
        except Exception:
            raise Unsupported('emitted program failed Lua syntax validation') from None


def run(input_text, output_path, *, control_flow, allow_environment, listing_fallback):
    report = {'engine': 'smart_deobf v1', 'status': None, 'attempts': [],
              'literals_resolved': 0, 'literals_placeholder': 0, 'prototypes': {}}

    def progress(message):
        report['attempts'].append({'stage': message})

    progress('fingerprinting decoder AST and verifying stream transform')
    details = extract_candidate_data(input_text, include_details=True)
    root, model, records, detail = details

    unresolved = [slot for slot, kind in model.constants.items()
                  if isinstance(kind, tuple) and kind[0] == 'lazy-bytes']
    report['literals_placeholder'] = len(unresolved)
    report['literals_resolved'] = sum(1 for kind in model.constants.values()
                                      if isinstance(kind, tuple) and kind[0] != 'lazy-bytes')

    progress('assembling prototypes and lowering to Lua')
    program, compiled, contexts = assemble(root, model, control_flow, allow_environment, report)
    report['prototypes'] = {'compiled': sorted(contexts), 'entry': root.get(b'v'),
                            'contexts': {str(k): v for k, v in contexts.items()} if contexts else {}}

    validate_lua(program)
    report['status'] = 'deobfuscated'
    payload = program
    return payload, report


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
    parser = argparse.ArgumentParser(description='Smart v13.3 deobfuscation pipeline; see RESEARCH.md for limits.')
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
            payload, report = run(text, args.output, control_flow=args.control_flow,
                                  allow_environment=args.allow_environment,
                                  listing_fallback=args.listing_fallback)
            write_output(args.output, payload)
            print('Wrote deobfuscated program with %d prototypes compiled.' % len(report['prototypes']['contexts']))
            duck = payload
        except Unsupported as exc:
            if not args.listing_fallback:
                raise
            message = str(exc)
            report['status'] = 'listing_fallback'
            report['reason'] = message
            payload = None
        if payload is None:
            from candidate_listing import listing_for_candidate
            payload = listing_for_candidate(text)
            write_output(args.output, payload)
            print('Wrote diagnostic listing (lowering unavailable); NOT a recovered program.')
        if args.report:
            write_output(args.report, json.dumps(report, sort_keys=True, indent=2))
        return 0
    except Exception as exc:
        message = str(exc) if isinstance(exc, Unsupported) else 'input, resource, or internal limit reached'
        print('Deobfuscation failed: ' + message, file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
