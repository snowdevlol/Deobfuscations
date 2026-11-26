# SPDX-License-Identifier: AGPL-3.0-only
"""Fixed-return smoke test on trusted synthetic inputs; never executes Lua artifacts."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
EAT = HERE.parents[1]
SOURCES = [
    'return 42', 'return nil, false, true', 'local a="hello"; return a, a',
    'return 2 + 7, "hello", nil', 'return -9',
    'local a=2; return a*3, a+4', 'return "a", "b", "c"',
    'return', 'return #"hello"', 'local a=true; return a, nil, false',
]


def interpret(tree):
    """Evaluate only this fixture's tiny AST subset, failing closed otherwise."""
    env = {}

    def expr(node):
        typ = node['type']
        if typ in ('NumericLiteral', 'StringLiteral', 'BooleanLiteral', 'NilLiteral'):
            return node['value']
        if typ == 'Identifier':
            return env[node['name']]
        if typ == 'UnaryExpression':
            value = expr(node['argument'])
            if node['operator'] == '-' and type(value) in (int, float):
                return -value
            if node['operator'] == '#' and isinstance(value, str) and value.isascii():
                return len(value)
        if typ == 'BinaryExpression':
            a, b = expr(node['left']), expr(node['right'])
            if type(a) in (int, float) and type(b) in (int, float):
                if node['operator'] == '+': return a + b
                if node['operator'] == '*': return a * b
        raise ValueError('unsupported expression: ' + typ)

    for stmt in tree['body']:
        if stmt['type'] == 'LocalStatement':
            if len(stmt['variables']) != 1 or len(stmt['init']) != 1:
                raise ValueError('unsupported local declaration')
            env[stmt['variables'][0]['name']] = expr(stmt['init'][0])
        elif stmt['type'] == 'ReturnStatement':
            return [expr(v) for v in stmt['arguments']]
        else:
            raise ValueError('unsupported statement: ' + stmt['type'])
    return []


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--upstream', required=True, type=Path)
    parser.add_argument('--luac', required=True, type=Path)
    args = parser.parse_args()
    upstream = args.upstream.resolve()
    revision = subprocess.check_output(['git', '-C', str(upstream), 'rev-parse', 'HEAD'], text=True).strip()
    if revision != '61beacf29d798bfeb9169a431d7661a1dd3b28f2':
        raise SystemExit('requires the tested upstream 0.50.0 commit')
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        samples = [{'source': source, 'seed': 100340+i} for i, source in enumerate(SOURCES)]
        (root/'input.json').write_text(json.dumps(samples))
        subprocess.run(['node', str(HERE/'make.js'), str(upstream), str(root)], check=True, timeout=120)
        generated = json.loads((root/'generated.json').read_text())
        parsed = []
        for i, sample in enumerate(generated):
            if 'generation_error' in sample:
                raise RuntimeError(sample['generation_error'])
            cmd = [sys.executable, str(EAT/'inner_image.py'), str(root/f'{i:03}.lua'),
                   '--source', '--readable', '--seed', str(sample['seed']), '--layout',
                   ','.join(map(str, sample['layout']))]
            candidate = subprocess.run(cmd, capture_output=True, text=True, check=True, timeout=20).stdout
            subprocess.run([str(args.luac.resolve()), '-p', '-'], input=candidate, text=True,
                           capture_output=True, check=True, timeout=10)
            parsed.append({'source': sample['source'], 'candidate': candidate})
        (root/'to_parse.json').write_text(json.dumps(parsed))
        subprocess.run(['node', str(HERE/'parse.js'), str(upstream), str(root)], check=True, timeout=30)
        for i, sample in enumerate(json.loads((root/'asts.json').read_text())):
            if 'source_error' in sample or 'candidate_error' in sample:
                raise ValueError(f'parse failure in case {i}: {sample}')
            expected, actual = interpret(sample['source_ast']), interpret(sample['candidate_ast'])
            # Compare types as well as values: Python equates false and zero.
            if [(type(v), v) for v in actual] != [(type(v), v) for v in expected]:
                raise ValueError(f'return mismatch in case {i}: {expected!r} != {actual!r}')
        print(f'{len(parsed)}/{len(SOURCES)} fixed-return candidates passed the restricted AST oracle and luac -p')


if __name__ == '__main__':
    main()
