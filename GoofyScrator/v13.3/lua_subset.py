"""Research-only Lua lowering for a deliberately small, proven-shape VM subset.

This is not wired to the input CLI and cannot deobfuscate the attached sample.
The caller must verify the compiler, prove that all literal values supplied
in the IR are the actual values, including environment-dependent conversions
and lazy values, and prove that the VM's instrumentation mode is inactive.
The external-sample experiment does NOT establish these conditions.
The output is returned in memory; this module never writes or executes it.
"""
from inspect_v13 import MAX_DECODED, Unsupported
from vm_model import Expr, ExpressionModel
from cfg_structurer import build_graph, structure_acyclic

_MAX_DEPTH = 128
_MAX_PARAMS = 64
_MAX_LINES = 20000


def lower_subset(root, prototype_id, expressions, *, verified_compiler=False, verified_literals=False, verified_runtime=False,
                 _factory=False, _closure_ids=None, control_flow="acyclic"):
    if verified_compiler is not True or verified_literals is not True or verified_runtime is not True:
        raise Unsupported('compiler, literal provenance and runtime mode must be verified')
    if not isinstance(expressions, ExpressionModel) or not isinstance(root, dict):
        raise Unsupported('invalid Lua lowering input')
    prototypes = root.get(b's')
    if not isinstance(prototypes, dict) or type(prototype_id) is not int:
        raise Unsupported('invalid Lua lowering prototype table')
    prototype = prototypes.get(prototype_id)
    if not isinstance(prototype, dict):
        raise Unsupported('missing Lua lowering prototype')
    params = prototype.get(b'X')
    if (not isinstance(params, list) or len(params) > _MAX_PARAMS or
            any(type(x) is not int or not 1 <= x <= 65520 for x in params) or
            len(set(params)) != len(params)):
        raise Unsupported('unsupported Lua lowering parameters')
    captures = prototype.get(b'p')
    if (not isinstance(captures, list) or len(captures) > 1000 or
            any(type(x) is not int or not 1 <= x <= 65520 for x in captures) or
            len(set(captures)) != len(captures)):
        raise Unsupported('invalid inherited Lua cells')
    if captures and not _factory:
        raise Unsupported('inherited cells require linked program lowering')
    cell_params = prototype.get(b'J')
    if cell_params == []:
        cell_params = {}
    if (not isinstance(cell_params, dict) or
            any(type(k) is not int or not 1 <= k <= 65520 or type(v) is not bool
                for k, v in cell_params.items())):
        raise Unsupported('unsupported Lua lowering cell parameters')
    mode = prototype.get(b'j')
    if type(mode) is not int or mode not in (0, 1):
        raise Unsupported('unsupported Lua lowering argument mode')
    if control_flow == 'acyclic':
        graph = structure_acyclic(root, prototype_id, expressions, verified_compiler=True)
    elif control_flow == 'dispatcher':
        entry_label, graph = build_graph(root, prototype_id, expressions, verified_compiler=True)
    else:
        raise Unsupported('unsupported control-flow lowering mode')
    lines, size = [], 0
    expression_work = 0
    indent_offset = 0

    def checked(text):
        nonlocal expression_work
        expression_work += len(text) + 1
        if expression_work > 4 * MAX_DECODED or len(text) > MAX_DECODED:
            raise Unsupported('Lua expression work limit exceeded')
        return text

    def add(indent, code):
        nonlocal size
        line = '    ' * (indent + indent_offset) + code + '\n'
        size += len(line)
        if len(lines) >= _MAX_LINES or size > MAX_DECODED:
            raise Unsupported('Lua lowering output limit exceeded')
        lines.append(line)

    def reg(index):
        if type(index) is not int or not 1 <= index <= 65520:
            raise Unsupported('invalid Lua lowering register')
        return 'registers[' + str(index) + ']'

    def scalar(expr, depth=0):
        if depth >= _MAX_DEPTH or not isinstance(expr, Expr):
            raise Unsupported('unsupported Lua expression or depth')
        if expr.kind == 'register' and not expr.children:
            return checked(reg(expr.value))
        if expr.kind == 'cell' and not expr.children:
            return checked(cell(expr.value) + '[1]')
        if expr.kind == 'constant-nil' and expr.value is None and not expr.children:
            return checked('nil')
        if expr.kind == 'constant-string' and isinstance(expr.value, bytes) and not expr.children:
            if len(expr.value) > MAX_DECODED // 4:
                raise Unsupported('Lua literal size limit exceeded')
            return checked('"' + ''.join('\\%03d' % c for c in expr.value) + '"')
        if expr.kind == 'constant-number' and isinstance(expr.value, bytes) and not expr.children:
            text = expr.value
            if (not 1 <= len(text) <= 16 or any(x < 48 or x > 57 for x in text)
                    or int(text) > 2**53 - 1):
                raise Unsupported('unsupported Lua numeric literal')
            return checked(str(int(text)))
        if expr.kind == 'single-value' and len(expr.children) == 1:
            return checked('(' + scalar(expr.children[0], depth + 1) + ')')
        if expr.kind == 'unary' and expr.value == 'not' and len(expr.children) == 1:
            return checked('(not ' + scalar(expr.children[0], depth + 1) + ')')
        if expr.kind == 'binary' and expr.value in ('and', 'or') and len(expr.children) == 2:
            return checked('(' + scalar(expr.children[0], depth + 1) + ' ' + expr.value + ' ' + scalar(expr.children[1], depth + 1) + ')')
        raise Unsupported('Lua scalar expression kind is not supported')

    def cell(index):
        if type(index) is not int or not 1 <= index <= 65520:
            raise Unsupported('invalid Lua lowering cell')
        return 'cells[' + str(index) + ']'

    def expression(expr, depth=0):
        if depth >= _MAX_DEPTH or not isinstance(expr, Expr):
            raise Unsupported('unsupported Lua expression or depth')
        if expr.kind == 'varargs' and not expr.children:
            if mode != 1:
                raise Unsupported('varargs referenced by a non-vararg prototype')
            return checked('...')
        if expr.kind == 'closure' and not expr.children:
            if (not _factory or not isinstance(_closure_ids, set) or type(expr.value) is not int
                    or expr.value not in prototypes):
                raise Unsupported('unlinked Lua closure')
            _closure_ids.add(expr.value)
            return checked('factories[' + str(expr.value) + '](cells)')
        if expr.kind == 'call' and expr.children:
            # Restrict callee and arguments to side-effect-free scalar reads.
            # This keeps evaluation order explicit without duplicating calls.
            callee = scalar(expr.children[0])
            args = [scalar(child) for child in expr.children[1:]]
            return checked('(' + callee + ')(' + ', '.join(args) + ')')
        if expr.kind == 'single-value' and len(expr.children) == 1:
            return checked('(' + expression(expr.children[0], depth + 1) + ')')
        return scalar(expr)

    def expressions(values):
        # Calls only occur at the last position, so ordinary Lua list expansion
        # matches the compiler's value packet. All preceding expressions are
        # scalar and cannot have effects that would be reordered.
        return [scalar(value) if i < len(values) - 1 else expression(value)
                for i, value in enumerate(values)]

    def advance(target, depth):
        if control_flow == 'dispatcher':
            add(depth + 1, 'pc = ' + str(target))
        else:
            generate(target, depth)

    def generate(node, depth=0):
        if depth >= _MAX_DEPTH:
            raise Unsupported('Lua lowering depth limit exceeded')
        instruction = node.statement
        kind = instruction.kind
        if kind == 'fused':
            for child in instruction.children:
                if child.kind == 'fused-write' and len(child.expressions) == 1:
                    action, slot = child.value
                    if action not in ('register', 'cell-write', 'cell-new'):
                        raise Unsupported('unsupported fused write')
                    # Evaluate the RHS before retrieving or replacing the cell:
                    # a call could mutate a captured cell during evaluation.
                    add(depth + 1, 'do')
                    add(depth + 2, 'local value_1 = ' + expression(child.expressions[0]))
                    target = reg(slot) if action == 'register' else cell(slot)
                    if action == 'cell-write':
                        target += '[1]'
                    rhs = '{value_1}' if action == 'cell-new' else 'value_1'
                    add(depth + 2, target + ' = ' + rhs)
                    add(depth + 1, 'end')
                elif child.kind == 'effect' and len(child.expressions) == 1 and child.expressions[0].kind == 'call':
                    add(depth + 1, expression(child.expressions[0]))
                else:
                    raise Unsupported('unsupported fused instruction')
            advance(node.successors[0], depth)
        elif kind in ('assign', 'assign-initialize'):
            count = instruction.value
            if type(count) is not int or not 1 <= count <= min(_MAX_PARAMS, len(instruction.expressions)):
                raise Unsupported('invalid Lua assignment')
            targets = instruction.expressions[:count]
            values = instruction.expressions[count:]
            if any(x.kind not in ('target-register', 'target-cell') or x.children for x in targets):
                raise Unsupported('only register and cell targets are supported')
            # Evaluate the full RHS first, preserving both last-result expansion
            # and excess expressions. Then commit targets in VM order. This is
            # essential for repeated targets and cell replacement on LF.
            rhs = expressions(values) if values else ['nil']
            temporaries = ['value_' + str(i) for i in range(1, count + 1)]
            add(depth + 1, 'do')
            add(depth + 2, 'local ' + ', '.join(temporaries) + ' = ' + ', '.join(rhs))
            for target, value in zip(targets, temporaries):
                if target.kind == 'target-register':
                    add(depth + 2, reg(target.value) + ' = ' + value)
                elif kind == 'assign-initialize':
                    add(depth + 2, cell(target.value) + ' = {' + value + '}')
                else:
                    add(depth + 2, cell(target.value) + '[1] = ' + value)
            add(depth + 1, 'end')
            advance(node.successors[0], depth)
        elif kind == 'jump':
            advance(node.successors[0], depth)
        elif kind == 'effect':
            if len(instruction.expressions) != 1 or instruction.expressions[0].kind != 'call':
                raise Unsupported('unsupported Lua effect statement')
            add(depth + 1, expression(instruction.expressions[0]))
            advance(node.successors[0], depth)
        elif kind == 'branch':
            if len(instruction.expressions) != 1:
                raise Unsupported('invalid Lua branch')
            add(depth + 1, 'if ' + expression(instruction.expressions[0]) + ' then')
            advance(node.successors[0], depth + 1)
            add(depth + 1, 'else')
            advance(node.successors[1], depth + 1)
            add(depth + 1, 'end')
        elif kind in ('return', 'tail-return'):
            if kind == 'tail-return' and (len(instruction.expressions) != 1 or instruction.expressions[0].kind != 'call'):
                raise Unsupported('unsupported Lua tail return')
            values = expressions(instruction.expressions)
            add(depth + 1, 'return' + (' ' + ', '.join(values) if values else ''))
        else:
            raise Unsupported('Lua statement kind is not supported: ' + kind)

    arguments = ['arg_' + str(i) for i in range(1, len(params) + 1)]
    signature = arguments + (['...'] if mode == 1 else [])
    if _factory:
        add(0, 'return function(parent_cells)')
        add(1, 'local captured_cells = {}')
        for slot in captures:
            add(1, 'captured_cells[' + str(slot) + '] = parent_cells[' + str(slot) + ']')
        indent_offset = 1
    add(0, 'return function(' + ', '.join(signature) + ')')
    add(1, 'local registers = {}')
    add(1, 'local cells = {}')
    if _factory:
        for slot in captures:
            add(1, cell(slot) + ' = captured_cells[' + str(slot) + ']')
    for slot, name in zip(params, arguments):
        if cell_params.get(slot) is True:
            add(1, cell(slot) + ' = {' + name + '}')
        else:
            add(1, reg(slot) + ' = ' + name)
    if control_flow == 'dispatcher':
        add(1, 'local pc = ' + str(entry_label))
        add(1, 'while true do')
        for index, label in enumerate(sorted(graph)):
            add(2, ('if ' if index == 0 else 'elseif ') + 'pc == ' + str(label) + ' then')
            generate(graph[label], 2)
        add(2, 'end')
        add(1, 'end')
    else:
        generate(graph)
    add(0, 'end')
    if _factory:
        indent_offset = 0
        add(0, 'end')
    return ''.join(lines)
