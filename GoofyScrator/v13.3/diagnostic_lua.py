"""Experimental Lua-syntax VM listing, NOT recovered executable code.

IR and literal candidates must come from a separately validated static parser.
This module never executes Lua. Unknown operations stay explicit, and the
listing is deliberately disabled at runtime. A syntactically valid listing
is neither a program recovery nor proof of semantic equivalence.
"""
from inspect_v13 import MAX_DECODED, Unsupported, inspect_vm_graph
from vm_model import Expr, ExpressionModel
from vm_statements import StatementModel, Stmt


def render_listing(root, expressions, *, verified_compiler=False):
    if verified_compiler is not True or not isinstance(expressions, ExpressionModel):
        raise Unsupported('listing requires a verified VM compiler')
    inspect_vm_graph(root)
    prototypes, transitions = root[b's'], root[b'h']
    stmts = StatementModel(expressions, verified_fused=True)
    lines, size, expression_work = [], 0, 0

    def emit(text=''):
        nonlocal size
        size += len(text) + 1
        if size > MAX_DECODED or len(lines) > 100_000:
            raise Unsupported('listing output limit exceeded')
        lines.append(text)

    def checked(text):
        nonlocal expression_work
        expression_work += len(text) + 1
        if len(text) > MAX_DECODED or expression_work > 8 * MAX_DECODED:
            raise Unsupported('listing expression limit exceeded')
        return text

    def quote(data):
        if not isinstance(data, bytes) or len(data) > MAX_DECODED // 4:
            raise Unsupported('invalid listing literal')
        return '"' + ''.join(chr(x) if 32 <= x <= 126 and x not in (34, 92)
                             else ('\\"' if x == 34 else '\\\\' if x == 92 else '\\%03d' % x)
                             for x in data) + '"'

    def expr(value, depth=0):
        if not isinstance(value, Expr) or depth >= 128:
            raise Unsupported('unsupported listing expression')
        kind, kids = value.kind, value.children
        def c(index): return expr(kids[index], depth + 1)
        if kind in ('register', 'cell', 'target-register', 'target-cell'):
            if type(value.value) is not int or not 0 <= value.value <= 2**53 - 1:
                raise Unsupported('invalid listing register')
            base = ('C' if 'cell' in kind else 'R') + '[' + str(value.value) + ']'
            return checked(base + ('[1]' if 'cell' in kind else ''))
        if kind == 'constant-string':
            return checked(quote(value.value))
        if kind in ('constant-number', 'constant-boolean', 'constant-lazy-bytes'):
            return checked('unknown(' + quote(kind.encode()) + ')')
        if kind == 'constant-nil':
            return 'nil'
        if kind == 'varargs':
            return '...'
        if kind == 'closure':
            if type(value.value) is not int or not 0 <= value.value <= 2**53 - 1:
                raise Unsupported('invalid listing closure')
            return checked('closure(' + str(value.value) + ', C)')
        if kind == 'single-value' and len(kids) == 1:
            return checked('(' + c(0) + ')')
        if kind == 'binary' and len(kids) == 2 and value.value in ('-', '..', '>', '+', '*', '<=', '~=', '/', '>=', '==', '^', '%', 'or', 'and'):
            return checked('(' + c(0) + ' ' + value.value + ' ' + c(1) + ')')
        if kind == 'unary' and len(kids) == 1 and value.value in ('-', '#', 'not'):
            return checked('(' + value.value + ' ' + c(0) + ')')
        if kind == 'unary' and len(kids) == 1 and value.value == 'tostring':
            return checked('unknown_tostring(' + c(0) + ')')
        if kind in ('environment-index', 'target-environment') and len(kids) == 1:
            return checked('E[' + c(0) + ']')
        if kind in ('index', 'target-index') and len(kids) == 2:
            return checked('(' + c(0) + ')[' + c(1) + ']')
        if kind == 'call' and kids:
            return checked('(' + c(0) + ')(' + ', '.join(expr(x, depth + 1) for x in kids[1:]) + ')')
        if kind == 'method-call' and len(kids) >= 2:
            # A computed key and receiver must not be evaluated twice; this is
            # a placeholder, not a claim of equivalent method-call behavior.
            return checked('unknown_method(' + ', '.join(expr(x, depth + 1) for x in kids) + ')')
        if kind == 'conditional' and len(kids) == 3:
            return checked('unknown_conditional()')
        if kind == 'table':
            fields = []
            for field in kids:
                if field.kind == 'keyed-field' and len(field.children) == 2:
                    fields.append('[' + expr(field.children[0], depth + 1) + '] = ' + expr(field.children[1], depth + 1))
                elif field.kind == 'array-field' and len(field.children) == 1:
                    fields.append(expr(field.children[0], depth + 1))
                else:
                    raise Unsupported('unsupported listing table field')
            return checked('{' + ', '.join(fields) + '}')
        raise Unsupported('unsupported listing expression kind')

    def statement(stmt, indent='    '):
        if stmt.kind == 'fused':
            for sub in stmt.children:
                statement(sub, indent)
        elif stmt.kind == 'fused-write':
            action, index = stmt.value
            if len(stmt.expressions) != 1 or type(index) is not int:
                raise Unsupported('invalid listing fused instruction')
            value = expr(stmt.expressions[0])
            if action == 'register':
                emit(indent + 'R[' + str(index) + '] = ' + value)
            elif action == 'cell-write':
                emit(indent + 'C[' + str(index) + '][1] = ' + value)
            elif action == 'cell-new':
                emit(indent + 'C[' + str(index) + '] = {' + value + '}')
            else:
                emit(indent + 'unknown("unsupported fused write")')
        elif stmt.kind in ('assign', 'assign-initialize'):
            count = stmt.value
            if type(count) is not int or not 1 <= count <= len(stmt.expressions):
                raise Unsupported('invalid listing assignment')
            targets, values = stmt.expressions[:count], stmt.expressions[count:]
            # LF can allocate fresh cells; a direct Lua assignment would hide
            # that distinction. Emit a marker rather than false semantics.
            if stmt.kind == 'assign-initialize' and any(x.kind == 'target-cell' for x in targets):
                emit(indent + '-- cell initialization: ' + ', '.join(expr(x) for x in targets) + ' <- ' + ', '.join(expr(x) for x in values))
                emit(indent + 'unknown("cell initialization requires lowering")')
            else:
                emit(indent + ', '.join(expr(x) for x in targets) + ' = ' + (', '.join(expr(x) for x in values) if values else 'nil'))
        elif stmt.kind == 'effect':
            if len(stmt.expressions) != 1:
                raise Unsupported('invalid listing effect')
            value = stmt.expressions[0]
            if value.kind in ('call', 'method-call'):
                emit(indent + expr(value))
            else:
                emit(indent + 'unknown("effect expression")')
        elif stmt.kind == 'initialize-then-assign':
            emit(indent + 'unknown("initialize then assign")')
        elif stmt.kind == 'unresolved-cache-setup':
            emit(indent + 'unknown("cache setup")')
        elif stmt.kind == 'unresolved-cached-assignment':
            emit(indent + 'unknown("cached assignment")')
        elif stmt.kind not in ('jump', 'branch', 'return', 'tail-return'):
            emit(indent + 'unknown(' + quote(stmt.kind.encode('ascii')) + ')')

    emit('-- GoofyScrator V13.3 BETA: experimental VM listing; NOT executable or verified.')
    emit('-- Candidate data, placeholder operations and simplified VM state may differ from runtime.')
    emit('error("Diagnostic listing only; not a recovered executable program")')
    emit('local function unknown(...) error("Unresolved VM operation") end')
    emit('local closure, unknown_method, unknown_conditional, unknown_tostring = unknown, unknown, unknown, unknown')
    emit('local functions = {}')
    for ident, prototype in sorted(prototypes.items()):
        if type(ident) is not int or not 0 <= ident <= 2**53 - 1:
            raise Unsupported('invalid listing prototype ID')
        blocks = prototype.get(b'G')
        if not isinstance(blocks, dict):
            raise Unsupported('invalid listing prototype')
        emit('functions[' + str(ident) + '] = function(...)')
        emit('    local R, C, E = {}, {}, nil -- diagnostic placeholders, not runtime bindings')
        emit('    goto L' + str(prototype[b'n']))
        for label, block in sorted(blocks.items()):
            if type(label) is not int or not 0 <= label <= 2**53 - 1:
                raise Unsupported('invalid listing label')
            node, mode, target, _ = block
            stmt = stmts.statement(node)
            emit('    ::L' + str(label) + '::')
            statement(stmt)
            targets = [target] if mode == 27 else transitions[node]
            if stmt.kind == 'branch' and len(targets) == 2 and 0 not in targets:
                emit('    if ' + expr(stmt.expressions[0]) + ' then goto L' + str(targets[0]) + ' else goto L' + str(targets[1]) + ' end')
            elif stmt.kind in ('return', 'tail-return'):
                emit('    do return' + (' ' + ', '.join(expr(x) for x in stmt.expressions) if stmt.expressions else '') + ' end')
            elif len(targets) == 1 and targets[0] != 0:
                emit('    goto L' + str(targets[0]))
            else:
                emit('    unknown("unresolved control flow")')
        emit('end')
    emit('-- End of non-executable diagnostic listing.')
    return '\n'.join(lines) + '\n'
