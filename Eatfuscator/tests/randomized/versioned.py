# SPDX-License-Identifier: AGPL-3.0-only
"""Restricted print/return AST oracle for committed versioned fixtures.

Uses trusted upstream's parser as data parser, not Lua execution. It is not
independent of the upstream compiler and does not establish general semantics.
"""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

import branches
import mutable_cells

HERE = Path(__file__).resolve().parent
EAT = HERE.parents[1]
COMMITS = {'v0.29.0': '0d030f89876f7df6242fd4ea23923195a7cb2307',
           'v0.50.0': '61beacf29d798bfeb9169a431d7661a1dd3b28f2'}


def tagged(value):
    if isinstance(value, list):
        return ('list', tuple(tagged(v) for v in value))
    if isinstance(value, tuple):
        return ('tuple', tuple(tagged(v) for v in value))
    return (type(value).__name__, value)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--upstream-029', required=True, type=Path)
    parser.add_argument('--upstream-050', required=True, type=Path)
    parser.add_argument('--luac', required=True, type=Path)
    args = parser.parse_args()
    for version, upstream in (('v0.29.0', args.upstream_029), ('v0.50.0', args.upstream_050)):
        upstream = upstream.resolve()
        revision = subprocess.check_output(['git', '-C', str(upstream), 'rev-parse', 'HEAD'], text=True).strip()
        if revision != COMMITS[version]:
            raise SystemExit(f'{version}: upstream revision mismatch')
        directory = EAT/'Samples'/version
        manifest = json.loads((directory/'manifest.json').read_text())
        parsed = []
        for sample in manifest['samples']:
            if sample['outcome'] != 'candidate':
                continue
            candidate = (directory/sample['output']).read_text()
            subprocess.run([str(args.luac.resolve()), '-p', '-'], input=candidate, text=True,
                           capture_output=True, check=True, timeout=10)
            parsed.append({'source': (directory/sample['source']).read_text(), 'candidate': candidate,
                           'name': sample['name']})
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            (work/'to_parse.json').write_text(json.dumps(parsed))
            subprocess.run(['node', str(HERE/'parse.js'), str(upstream), str(work)], check=True, timeout=30)
            for row in json.loads((work/'asts.json').read_text()):
                if 'source_error' in row or 'candidate_error' in row:
                    raise ValueError(f"{version}/{row['name']}: parse failed")
                oracle = mutable_cells.interpret if row['name'] in ('capture_mutable', 'capture_child_write', 'capture_nested', 'repeated_dynamic', 'child_call') else branches.interpret
                expected, actual = oracle(row['source_ast']), oracle(row['candidate_ast'])
                if tagged(expected) != tagged(actual):
                    raise ValueError(f"{version}/{row['name']}: oracle mismatch {expected!r} != {actual!r}")
        print(f'{version}: {len(parsed)} candidates passed limited AST print/return oracle and Lua 5.1 syntax')


if __name__ == '__main__':
    main()
