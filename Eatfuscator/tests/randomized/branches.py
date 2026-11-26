# SPDX-License-Identifier: AGPL-3.0-only
"""Test constant branches on synthetic inputs without executing generated Lua."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
EAT = HERE.parents[1]
SOURCES = [f'local x={x}; if x {op} 2 then print("yes") else print("no") end'
           for op in ('==', '~=', '<', '<=', '>', '>=') for x in (1, 2, 3)]
SOURCES += ['local x=false; if x then print("yes") else print("no") end',
            'local x=true; if x then print("yes") else print("no") end',
            'local x=nil; if x then print("yes") else print("no") end',
            'local x=0; if x then print("yes") else print("no") end']


def interpret(tree):
    env, log = {}, []

    def one(node):
        t = node['type']
        if t in ('StringLiteral', 'NumericLiteral', 'BooleanLiteral', 'NilLiteral'):
            return node['value']
        if t == 'Identifier':
            return env[node['name']]
        if t == 'UnaryExpression' and node['operator'] == '-':
            value = one(node['argument'])
            if type(value) in (int, float):
                return -value
        if t == 'BinaryExpression':
            a, b, op = one(node['left']), one(node['right']), node['operator']
            if type(a) not in (int, float) or type(b) not in (int, float):
                raise ValueError('unsupported comparison operands')
            if op == '==': return a == b
            if op == '~=': return a != b
            if op == '<': return a < b
            if op == '<=': return a <= b
            if op == '>': return a > b
            if op == '>=': return a >= b
        raise ValueError('unsupported expression: ' + t)

    def statements(body):
        for stmt in body:
            typ = stmt['type']
            if typ == 'LocalStatement':
                if len(stmt['variables']) != 1 or len(stmt['init']) != 1:
                    raise ValueError('unsupported local')
                env[stmt['variables'][0]['name']] = one(stmt['init'][0])
            elif typ == 'ForNumericStatement':
                start, end = one(stmt['start']), one(stmt['end'])
                step = one(stmt['step']) if stmt.get('step') else 1
                if any(type(v) is not int for v in (start, end, step)) or step == 0:
                    raise ValueError('unsupported numeric loop')
                values = range(start, end + (1 if step > 0 else -1), step)
                if len(values) > 100:
                    raise ValueError('oracle loop limit')
                name, absent = stmt['variable']['name'], object()
                saved = env.get(name, absent)
                for value in values:
                    env[name] = value
                    statements(stmt['body'])
                if saved is absent:
                    env.pop(name, None)
                else:
                    env[name] = saved
            elif typ == 'IfStatement':
                for clause in stmt['clauses']:
                    if clause['type'] not in ('IfClause', 'ElseClause'):
                        raise ValueError('unsupported clause')
                    v = True if clause['type'] == 'ElseClause' else one(clause['condition'])
                    if v is not False and v is not None:
                        statements(clause['body'])
                        break
            elif typ == 'CallStatement':
                call = stmt['expression']
                if call['type'] != 'CallExpression' or call['base'].get('name') != 'print':
                    raise ValueError('unsupported call')
                log.append([one(arg) for arg in call['arguments']])
            elif typ == 'ReturnStatement' and not stmt['arguments']:
                return
            else:
                raise ValueError('unsupported statement: ' + typ)
    statements(tree['body'])
    return log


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
        samples = [{'source': source, 'seed': 908300+i} for i, source in enumerate(SOURCES)]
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
            if expected != actual:
                raise ValueError(f'branch mismatch in case {i}: {expected!r} != {actual!r}')
        print(f'{len(parsed)}/{len(SOURCES)} candidates passed the restricted AST print oracle and luac -p')


if __name__ == '__main__':
    main()
