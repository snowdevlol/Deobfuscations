#!/usr/bin/env python3
"""Optional unverified Luau preview of an inspected AZT AST; never executes it."""
from __future__ import annotations

import argparse
import math
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from inspect_azt import inspect, InspectError, MAX_OUTPUT, read_input, write_result

KEYWORDS = set('and break do else elseif end false for function if in local nil not or repeat return then true until while continue type export'.split())
BINARY = {i + 1: value for i, value in enumerate(['+', '-', '*', '/', '//', '%', '^', '..', '==', '~=', '<', '<=', '>', '>=', 'and', 'or'])}
UNARY = {1: 'not ', 2: '-', 3: '#'}
COMPOUND = {i + 1: value for i, value in enumerate(['+=', '-=', '*=', '/=', '//=', '%=', '^=', '..='])}


class Renderer:
    def __init__(self, report):
        self.pool = report['constants']
        self.literal_budget = 0

    def charge(self, size):
        # A small AST can refer to one huge constant thousands of times.
        # Charge before expansion so malicious inputs cannot create GBs of text.
        self.literal_budget += size
        if self.literal_budget > MAX_OUTPUT:
            raise InspectError('candidate expansion exceeds size limit')

    def name(self, index):
        item = self.pool[index - 1]
        if item['type'] != 'string': raise InspectError('identifier is not a string')
        name = item['byte_text_latin1']
        self.charge(len(name))
        if not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', name) or name in KEYWORDS:
            raise InspectError('candidate contains an unsupported identifier')
        return name

    def const(self, index):
        item = self.pool[index - 1]
        if item['type'] == 'number':
            value = item['value']
            if not isinstance(value, (int, float)) or not math.isfinite(value):
                raise InspectError('candidate contains a non-finite number')
            return repr(value)
        self.charge(len(item['raw_hex']) * 2 + 2)  # at most four characters per byte
        data = bytes.fromhex(item['raw_hex'])
        # Fixed-width decimal escapes preserve arbitrary bytes and cannot absorb
        # a following digit. Printable ASCII stays legible.
        return '"' + ''.join(chr(c) if 32 <= c <= 126 and c not in (34, 92)
                             else '\\' + chr(c) if c in (34, 92)
                             else '\\%03d' % c for c in data) + '"'

    def target(self, node):
        kind = node['kind']
        if kind == 'identifier': return self.name(node['name'])
        if kind == 'member': return '(' + self.expr(node['base']) + ').' + self.name(node['name'])
        if kind == 'index': return '(' + self.expr(node['base']) + ')[' + self.expr(node['index']) + ']'
        raise InspectError('unsupported assignment target')

    def declaration_name(self, target):
        # Lua function declarations allow only a dotted name chain, with an
        # optional final method; expressions or indexes cannot appear here.
        def chain(expr):
            if expr['kind'] == 'identifier': return self.name(expr['name'])
            if expr['kind'] == 'member': return chain(expr['base']) + '.' + self.name(expr['name'])
            raise InspectError('unsupported function declaration target')
        if target['kind'] == 'identifier': return self.name(target['name'])
        if target['kind'] == 'member': return chain(target['base']) + '.' + self.name(target['name'])
        raise InspectError('unsupported function declaration target')

    def params(self, names, vararg):
        return ', '.join([self.name(x) for x in names] + (['...'] if vararg else []))

    def expr(self, node):
        kind = node['kind']
        if kind == 'nil': return 'nil'
        if kind == 'boolean': return 'true' if node['value'] else 'false'
        if kind == 'vararg': return '...'
        if kind == 'constant': return self.const(node['index'])
        if kind == 'identifier': return self.name(node['name'])
        if kind == 'unary': return '(' + UNARY[node['operator_code']] + self.expr(node['argument']) + ')'
        if kind == 'binary': return '(' + self.expr(node['left']) + ' ' + BINARY[node['operator_code']] + ' ' + self.expr(node['right']) + ')'
        if kind == 'if_expression':
            if not node['branches']: raise InspectError('empty if expression')
            parts = [('if ' if i == 0 else 'elseif ') + self.expr(b['condition']) + ' then ' + self.expr(b['value']) for i, b in enumerate(node['branches'])]
            return '(' + ' '.join(parts) + ' else ' + self.expr(node['else']) + ')'
        if kind == 'function': return 'function(' + self.params(node['parameters'], node['vararg']) + ')\n' + self.block(node['body'], 1) + '\nend'
        if kind == 'table':
            fields = []
            for field in node['fields']:
                if field['kind'] == 'list': prefix = ''
                elif field['kind'] == 'name': prefix = self.name(field['name']) + ' = '
                elif field['kind'] == 'index': prefix = '[' + self.expr(field['key']) + '] = '
                else: raise InspectError('unsupported table field')
                fields.append(prefix + self.expr(field['value']))
            return '{' + ', '.join(fields) + '}'
        if kind == 'member': return '(' + self.expr(node['base']) + ').' + self.name(node['name'])
        if kind == 'index': return '(' + self.expr(node['base']) + ')[' + self.expr(node['index']) + ']'
        if kind == 'call': return '(' + self.expr(node['base']) + ')(' + self.expr_list(node['arguments']) + ')'
        if kind == 'method_call': return '(' + self.expr(node['base']) + '):' + self.name(node['method']) + '(' + self.expr_list(node['arguments']) + ')'
        if kind == 'group': return '(' + self.expr(node['expression']) + ')'
        raise InspectError('unsupported candidate expression')

    def expr_list(self, values):
        return ', '.join(self.expr(x) for x in values)

    def block(self, nodes, depth=0):
        lines = []
        pad = '    ' * depth
        for node in nodes:
            kind = node['kind']
            if kind == 'runtime_guard': line = '-- AZT runtime guard omitted from this candidate'
            elif kind == 'local':
                names = ', '.join(self.name(x) for x in node['names'])
                if not names: raise InspectError('empty local declaration')
                line = 'local ' + names + (' = ' + self.expr_list(node['values']) if node['values'] else '')
            elif kind == 'assign':
                if not node['targets'] or not node['values']: raise InspectError('empty assignment')
                line = ', '.join(self.target(x) for x in node['targets']) + ' = ' + self.expr_list(node['values'])
            elif kind == 'compound_assign': line = self.target(node['target']) + ' ' + COMPOUND[node['operator_code']] + ' ' + self.expr(node['value'])
            elif kind == 'function_declaration':
                mode = node['mode']
                if mode == 1: prefix = 'local function ' + self.name(node['name'])
                elif mode == 0: prefix = 'function ' + self.declaration_name(node['name'])
                elif mode == 2:
                    target = node['name']
                    if target['kind'] != 'member': raise InspectError('invalid method declaration')
                    dotted = self.declaration_name(target)
                    prefix = 'function ' + dotted.rsplit('.', 1)[0] + ':' + dotted.rsplit('.', 1)[1]
                else: raise InspectError('invalid function declaration')
                line = prefix + '(' + self.params(node['parameters'], node['vararg']) + ')\n' + self.block(node['body'], depth + 1) + '\n' + pad + 'end'
            elif kind == 'if':
                if not node['clauses']: raise InspectError('empty if statement')
                parts = []
                for i, clause in enumerate(node['clauses']):
                    parts.append(('if ' if i == 0 else pad + 'elseif ') + self.expr(clause['condition']) + ' then\n' + self.block(clause['body'], depth + 1))
                if node['else'] is not None: parts.append(pad + 'else\n' + self.block(node['else'], depth + 1))
                line = '\n'.join(parts) + '\n' + pad + 'end'
            elif kind == 'while': line = 'while ' + self.expr(node['condition']) + ' do\n' + self.block(node['body'], depth + 1) + '\n' + pad + 'end'
            elif kind == 'repeat': line = 'repeat\n' + self.block(node['body'], depth + 1) + '\n' + pad + 'until ' + self.expr(node['condition'])
            elif kind == 'numeric_for':
                line = 'for ' + self.name(node['name']) + ' = ' + self.expr(node['start']) + ', ' + self.expr(node['end']) + (', ' + self.expr(node['step']) if node['step'] is not None else '') + ' do\n' + self.block(node['body'], depth + 1) + '\n' + pad + 'end'
            elif kind == 'generic_for': line = 'for ' + ', '.join(self.name(x) for x in node['names']) + ' in ' + self.expr_list(node['iterators']) + ' do\n' + self.block(node['body'], depth + 1) + '\n' + pad + 'end'
            elif kind == 'return': line = 'return' + (' ' + self.expr_list(node['values']) if node['values'] else '')
            elif kind in ('break', 'continue'): line = kind
            elif kind == 'do': line = 'do\n' + self.block(node['body'], depth + 1) + '\n' + pad + 'end'
            elif kind == 'call_statement':
                if node['expression']['kind'] not in ('call', 'method_call'): raise InspectError('invalid call statement')
                line = self.expr(node['expression'])
            else: raise InspectError('unsupported candidate statement')
            # Explicit separators prevent a following parenthesized call from
            # being parsed as a continuation of the previous expression.
            lines.append(pad + line + ('' if kind == 'runtime_guard' else ';'))
        return '\n'.join(lines)


def render(report):
    header = ('-- AZT UNVERIFIED AST CANDIDATE — NOT ORIGINAL SOURCE OR A VERIFIED PROGRAM\n'
              '-- Inspection only. Runtime guards, injected effects and VM behavior are not reproduced.\n'
              '-- Do not execute unknown output. Types/comments and original spelling are not preserved.\n\n')
    result = header + Renderer(report).block(report['ast']) + '\n'
    if len(result.encode('utf-8')) > MAX_OUTPUT: raise InspectError('candidate exceeds size limit')
    return result


def validate_candidate(source, compiler):
    """Optional syntax/compile check, not execution or behavioral verification."""
    with tempfile.TemporaryDirectory(prefix='azt-syntax-') as directory:
        path = Path(directory) / 'candidate.luau'
        path.write_text(source, encoding='utf-8', newline='\n')
        try:
            result = subprocess.run([compiler, '--null', str(path)], stdout=subprocess.DEVNULL,
                                    stderr=subprocess.DEVNULL, timeout=10, check=False)
        except (OSError, subprocess.SubprocessError) as exc:
            raise InspectError('Luau compile check unavailable or timed out') from exc
        if result.returncode != 0:
            raise InspectError('Luau compile check failed')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input')
    parser.add_argument('-o', '--output', help='write atomically to a separate file instead of stdout')
    parser.add_argument('--luau-compile', metavar='PATH', help='optionally check syntax with a trusted Luau compiler')
    args = parser.parse_args(argv)
    try:
        output = render(inspect(read_input(args.input)))
        if args.luau_compile:
            validate_candidate(output, args.luau_compile)
        write_result(args.input, args.output, output)
        return 0
    except (OSError, InspectError, RecursionError) as exc:
        print('AZT candidate failed: ' + str(exc), file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
