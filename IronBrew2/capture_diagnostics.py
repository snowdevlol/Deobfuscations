#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Inspect a decoded IB2 register; never execute input or authorize output."""
import argparse
import contextlib
import json
from pathlib import Path
import sys

VENDOR = Path(__file__).resolve().parent / 'vendor' / 'axom'
sys.path.insert(0, str(VENDOR))
from utils import asttools
from utils.capture_flow import analyze_register, upvalue_relations
from utils.capture_paths import analyze_capture_paths
from utils.codec import preprocesschunk
from modules.luaengine import detect
from modules.luaengine.transform import extractcontext, parsebytecode
from modules.luaengine.flatten import flatten

MAX_SOURCE = 4 * 1024 * 1024


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path)
    parser.add_argument('--register', required=True, type=int)
    parser.add_argument('--prototype', default='', help='comma-separated child prototype indices from the root')
    parser.add_argument('--captures-only', action='store_true', help='omit per-use reaching definitions')
    parser.add_argument('--path-sensitive', action='store_true', help='run bounded disjunctive capture analysis')
    args = parser.parse_args()
    if not 0 <= args.register < 256:
        parser.error('register must be in 0..255')
    try:
        with args.input.open('rb') as stream:
            data = stream.read(MAX_SOURCE + 1)
        if len(data) > MAX_SOURCE:
            raise ValueError('input exceeds limit')
        source = data.decode('utf-8', errors='strict')
        if not detect.detect(source):
            raise ValueError('engine not identified')
        with contextlib.redirect_stdout(sys.stderr):
            ast = asttools.refineast(asttools.loadast(source), {'renamevariables': True, 'format': True})
            asttools.resolvearithmetic(ast)
            vm = flatten(parsebytecode(extractcontext(ast['StatementList'], True), True))
            chunk = vm['Chunk'] if 'Chunk' in vm else vm
            if args.prototype:
                for item in args.prototype.split(','):
                    index = int(item)
                    if index < 0:
                        raise ValueError('invalid prototype path')
                    chunk = chunk.get('Prototypes', [])[index]
            # Keep the decoded instructions that the renderer would fold,
            # so CFG and def-use see their actual intermediate effects.
            def prepare_for_flow(part):
                preprocesschunk(part, fold_strings=False)
            relations = upvalue_relations(chunk, args.register, prepare_for_flow)
            prepare_for_flow(chunk)
            flow = analyze_register(chunk, args.register, include_uses=not args.captures_only)
            paths = analyze_capture_paths(chunk, args.register) if args.path_sensitive else None
        result = {'register': args.register, 'prototype_path': args.prototype,
                  'flow': flow, 'upvalues': relations, 'semantic_equivalence': 'unverified'}
        if paths is not None:
            result['capture_paths'] = paths
        print(json.dumps(result, sort_keys=True))
        return 0
    except (Exception, RecursionError) as exc:
        print('Static capture analysis failed: ' + str(exc)[:500], file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main())
