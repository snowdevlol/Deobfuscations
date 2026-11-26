# SPDX-License-Identifier: AGPL-3.0-only
"""Synthetic snapshot-capture tests; never execute generated artifacts."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

import branches

branches.SOURCES = [
    f'local x={value}; local function f() return x end; print(f())'
    for value in ('7', '-2', '0', '"hello"', '""', 'true', 'false', 'nil')
] + [
    'local x=11; local function f(y) return x end; print(f(2))',
    'local x="hi"; local function f(y) return x end; print(f())',
    'local x=19; local function f() return x end; print(f(), f())',
    'local x=23; local function f() return x end; local function g() return x end; print(f(), g())',
]

# Unsupported dynamic result flows, child calls and nested captures must be refused.
REJECT = [
    'local function f() return 7 end; return f()',
    'local x=7; local function f() x=tonumber("9"); return x end; print(f())',
    'local x=7; local function f() local function g() return x end; return g end; print(f()())',
]


def rejected_cases(upstream):
    here = Path(__file__).resolve().parent
    eat = here.parents[1]
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root/'input.json').write_text(json.dumps([
            {'source': source, 'seed': 909100+i} for i, source in enumerate(REJECT)
        ]))
        subprocess.run(['node', str(here/'make.js'), str(upstream), str(root)], check=True, timeout=120)
        generated = json.loads((root/'generated.json').read_text())
        for i, sample in enumerate(generated):
            if 'generation_error' in sample:
                raise RuntimeError(sample['generation_error'])
            result = subprocess.run([sys.executable, str(eat/'inner_image.py'), str(root/f'{i:03}.lua'),
                                     '--source', '--seed', str(sample['seed']), '--layout',
                                     ','.join(map(str, sample['layout']))],
                                    capture_output=True, text=True, timeout=20)
            if result.returncode == 0 or result.stdout or 'Eatfuscator image extraction failed:' not in result.stderr:
                raise AssertionError(f'unexpected non-rejection for case {i}: {result.stderr}')
        print(f'{len(REJECT)}/{len(REJECT)} unsupported flow or capture cases explicitly rejected')


if __name__ == '__main__':
    # branches.main performs the revision check before invoking the generator.
    branches.main()
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--upstream', required=True, type=Path)
    parser.add_argument('--luac', required=True, type=Path)
    parser.add_argument('--upstream-revision')
    args = parser.parse_args()
    rejected_cases(args.upstream.resolve())
