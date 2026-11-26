# SPDX-License-Identifier: AGPL-3.0-only
"""Restricted AST oracle for synthetic mutable closure cells.

This interprets AST data only, not Lua artifacts or candidates. It deliberately
supports only single-value functions and a tiny statement/expression subset.
"""
import branches

SOURCES = [
    'local x=7; local function f() return x end; x=9; print(f())',
    'local x=7; local function f() return x end; x=9; x=11; print(f())',
    'local x=7; local function f() return x end; x=nil; print(f())',
    'local x=nil; local function f() return x end; x=false; print(f())',
    'local x=true; local function f() return x end; x="changed"; print(f())',
    'local x=7; local function f() return x end; local function g() return x end; x=9; print(f(),g())',
    'local x=7; local function f() return x end; x=9; print(x,f())',
    'local x=7; local function f(a) return x end; x=9; print(f(5))',
    'local x=7; local function f(a) return a end; x=9; print(f(x))',
]


def interpret(tree):
    output = []
    # Each list is a lexical binding; copying an environment retains its cells.
    env = {'print': [('builtin', 'print')]}

    def expr(node, scope):
        typ = node['type']
        if typ in ('StringLiteral', 'NumericLiteral', 'BooleanLiteral', 'NilLiteral'):
            return node['value']
        if typ == 'Identifier':
            return scope[node['name']][0]
        if typ == 'UnaryExpression' and node['operator'] == '-':
            value = expr(node['argument'], scope)
            if type(value) not in (int, float):
                raise ValueError('unsupported unary value')
            return -value
        if typ == 'BinaryExpression' and node['operator'] in ('+', '-', '*'):
            left, right = expr(node['left'], scope), expr(node['right'], scope)
            if type(left) not in (int, float) or type(right) not in (int, float):
                raise ValueError('unsupported arithmetic')
            if node['operator'] == '+': return left + right
            if node['operator'] == '-': return left - right
            return left * right
        if typ == 'TableConstructorExpression':
            table = {}
            for field in node['fields']:
                if field['type'] != 'TableKey':
                    raise ValueError('unsupported table field')
                key = expr(field['key'], scope)
                if type(key) is not int:
                    raise ValueError('unsupported table key')
                table[key] = expr(field['value'], scope)
            return table
        if typ == 'IndexExpression':
            base, key = expr(node['base'], scope), expr(node['index'], scope)
            if not isinstance(base, dict) or type(key) is not int:
                raise ValueError('unsupported index')
            return base.get(key)
        if typ == 'FunctionDeclaration':
            if any(p['type'] != 'Identifier' for p in node['parameters']):
                raise ValueError('unsupported parameter')
            return ('function', node, scope.copy())
        if typ == 'CallExpression':
            fn = expr(node['base'], scope)
            args = [expr(arg, scope) for arg in node['arguments']]
            if fn == ('builtin', 'print'):
                if any(v is not None and type(v) not in (bool, int, float, str) for v in args):
                    raise ValueError('unsupported print value')
                output.append(args)
                return None
            if not isinstance(fn, tuple) or fn[0] != 'function':
                raise ValueError('unsupported call')
            function, inner = fn[1], fn[2].copy()
            for i, p in enumerate(function['parameters']):
                inner[p['name']] = [args[i] if i < len(args) else None]
            returned, result = statements(function['body'], inner, True)
            if not returned:
                raise ValueError('function must return one value')
            return result
        raise ValueError('unsupported expression: ' + typ)

    def statements(body, scope, is_function=False):
        for stmt in body:
            typ = stmt['type']
            if typ == 'LocalStatement':
                if len(stmt['variables']) != 1 or len(stmt['init']) != 1:
                    raise ValueError('unsupported local')
                scope[stmt['variables'][0]['name']] = [expr(stmt['init'][0], scope)]
            elif typ == 'FunctionDeclaration' and stmt['isLocal']:
                scope[stmt['identifier']['name']] = [expr(stmt, scope)]
            elif typ == 'AssignmentStatement':
                if len(stmt['variables']) != 1 or len(stmt['init']) != 1:
                    raise ValueError('unsupported assignment')
                target = stmt['variables'][0]
                value = expr(stmt['init'][0], scope)
                if target['type'] == 'Identifier':
                    scope[target['name']][0] = value
                elif target['type'] == 'IndexExpression':
                    base, key = expr(target['base'], scope), expr(target['index'], scope)
                    if not isinstance(base, dict) or type(key) is not int:
                        raise ValueError('unsupported index assignment')
                    base[key] = value
                else:
                    raise ValueError('unsupported assignment target')
            elif typ == 'CallStatement':
                expr(stmt['expression'], scope)
            elif typ == 'ReturnStatement':
                if is_function and len(stmt['arguments']) == 1:
                    return True, expr(stmt['arguments'][0], scope)
                if not is_function and not stmt['arguments']:
                    return False, None
                raise ValueError('unsupported return')
            else:
                raise ValueError('unsupported statement: ' + typ)
        return False, None

    statements(tree['body'], env)

    return (output, [])


if __name__ == '__main__':
    branches.SOURCES = SOURCES
    branches.interpret = interpret
    branches.main()
