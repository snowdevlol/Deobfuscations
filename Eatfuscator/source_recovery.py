# SPDX-License-Identifier: AGPL-3.0-only
# Candidate VM semantics studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
"""Strict single-path source-like reconstruction, without executing input.

This is a reading aid, not recovery of the original source. It accepts only a
small explicit VM subset, folding constant branches and bounded numeric loops,
and refuses uncertain control flow or data flow.
"""
import re
from dataclasses import dataclass
from itertools import islice

from candidate_flow import analyze
from inner_image import InvalidImage
from pseudo_source import _constant

MAX_OUTPUT = 2 * 1024 * 1024
MAX_STEPS = 4000
MAX_LOOKAHEAD = 512
MAX_CLOSURE_DEPTH = 4
MAX_CLOSURES = 64
KEYWORDS = frozenset(('and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for',
                      'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat',
                      'return', 'then', 'true', 'until', 'while'))


@dataclass(frozen=True)
class Expr:
    text: str
    kind: str


def _access(ins):
    """Conservative register accesses for the supported straight-line subset."""
    name, a, b, c = ins['candidate_name'], ins['a'], ins['b'], ins['c']
    if name in ('JMP', 'TFORPREP'): return set(), set()
    if name in ('LOADK', 'LOADBOOL', 'GETGLOBAL', 'NEWTABLE', '__FIXED_INT__'): return set(), {a}
    # CLOSURE reads capture registers from its child descriptor, not encoded
    # operands. Treat it as a barrier for register-use and dynamic-result checks.
    if name == 'CLOSURE': return None
    if name == 'BOX': return {a}, {a}
    if name == 'BOXGET': return {b}, {a}
    if name == 'BOXSET': return {a, b}, set()
    if name == 'LOADNIL':
        d = ins['combined_signed_d']
        return (set(), set(range(a, a+d+1))) if 0 <= d <= 255-a else None
    if name in ('MOVE', 'LEN', 'UNM', 'NOT', 'ADDK', 'SUBK', 'MULK', 'DIVK', 'MODK', 'GETTABLEC'): return {b}, {a}
    if name in ('CONCAT', 'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW', 'GETTABLE'): return {b, c}, {a}
    if name == 'SETTABLE': return {a, b, c}, set()
    if name == 'SETTABLEC': return {a, b}, set()
    if name == 'SETLIST':
        return (set(range(a, a+b+1)), set()) if 1 <= b <= 255-a else None
    if name == 'SELF': return {b, c}, {a, a+1}
    if name == 'CALL' and 1 <= b <= 17:
        reads = set(range(a, a+b))
        if c == 1: return reads, set()
        if c == 2: return reads, {a}
        # Dynamic results can clobber arbitrarily many registers.
        return None
    if name == 'RETURN' and 1 <= b <= 257-a:
        return set(range(a, a+b-1)), set()
    return None


def _uses(trace, start, reg):
    count = 0
    stop = min(len(trace), start + MAX_LOOKAHEAD)
    for ins in islice(trace, start, stop):
        access = _access(ins)
        if access is None:
            return max(count, 2)
        reads, writes = access
        if reg in reads:
            count += 1
            if count >= 2:
                return count
        if reg in writes:
            return count
    # Unknown later uses require a binding rather than unsafe inlining.
    return max(count, 2) if stop < len(trace) else count


def _safe_after_dynamic(trace, start, lowest):
    # Unknown result count can clobber every register >= lowest. Require that
    # every later observed read is preceded by a definite overwrite.
    overwritten = set()
    index = start
    while index < len(trace):
        ins = trace[index]
        # A later dynamic-result call can itself be consumed immediately by a
        # zero-result outer call. Check both calls' fixed input registers, then
        # forget every definite overwrite in the new dynamic result range.
        if ins['candidate_name'] == 'CALL' and ins['c'] == 0 and 1 <= ins['b'] <= 17:
            inner, nargs = ins['a'], ins['b']
            following = index + 1
            while following < len(trace) and trace[following]['candidate_name'] in ('JMP', 'TFORPREP'):
                following += 1
            if following >= len(trace): return False
            outer = trace[following]
            if (outer['candidate_name'] != 'CALL' or outer['b'] != 0 or outer['c'] != 1
                    or outer['a'] >= inner):
                return False
            reads = range(outer['a'], inner + nargs)
            if any(r >= lowest and r not in overwritten for r in reads):
                return False
            overwritten = {r for r in overwritten if r < inner}
            index = following + 1
            continue
        access = _access(ins)
        if access is None: return False
        reads, writes = access
        if any(r >= lowest and r not in overwritten for r in reads):
            return False
        overwritten.update(writes)
        index += 1
    return True


def _refusal(reason, position, prototype=None):
    """Refuse with the bounded position where traversal stopped.

    Attached separately so the reason text stays stable for existing reports.
    The location is diagnostic: it never turns a refusal into a result.
    """
    error = InvalidImage(reason)
    error.position = position
    if prototype is not None:
        error.prototype = prototype
    return error


def _linear(instructions, constants, prototype=None):
    graph = analyze(instructions)
    seen, trace, pc = set(), [], 1
    # Track only side-effect-free primitive constants; absence means unknown.
    # Unknown writes invalidate facts rather than guessing their values.
    known = {}

    def fixed_assignment(register, value):
        if len(trace) >= MAX_STEPS:
            raise _refusal('source-like mode exceeds instruction limit', len(trace), prototype)
        known[register] = ('number', value)
        trace.append({'candidate_name': '__FIXED_INT__', 'a': register, 'b': 0,
                      'c': 0, 'combined_signed_d': 0, 'int_value': value})

    if not instructions:
        raise _refusal('source-like mode requires a nonempty root prototype', None, prototype)
    while True:
        if not 1 <= pc <= len(instructions):
            raise _refusal('source-like mode refuses out-of-range jumps', pc, prototype)
        state = (pc, tuple(sorted(known.items())))
        if state in seen:
            raise _refusal('source-like mode refuses loops without proven progress', pc, prototype)
        seen.add(state)
        ins, node = instructions[pc-1], graph['nodes'][pc-1]
        trace.append(ins)
        if len(trace) > MAX_STEPS:
            raise _refusal('source-like mode exceeds instruction limit', len(trace), prototype)
        if node['status'] == 'terminal':
            if ins['candidate_name'] != 'RETURN' or not 1 <= ins['b'] <= 257-ins['a']:
                raise _refusal('source-like mode requires a fixed, bounded return', pc, prototype)
            return trace
        name, a, b, c, d = (ins['candidate_name'], ins['a'], ins['b'], ins['c'], ins['combined_signed_d'])
        if name == 'LOADK':
            known.pop(a, None)
            if 0 <= d < len(constants):
                text = _constant(constants, d)
                if constants[d].get('kind') == 'number' and re.fullmatch(r'-?[0-9]{1,16}', text):
                    value = int(text)
                    if abs(value) <= 2**53:
                        known[a] = ('number', value)
                elif constants[d].get('kind') in ('nil', 'true', 'false'):
                    known[a] = (text, text == 'true')
        elif name == 'LOADBOOL':
            known[a] = ('true' if b else 'false', bool(b))
        elif name == 'LOADNIL':
            if not 0 <= d <= 255-a:
                raise _refusal('source-like mode refuses an invalid LOADNIL range', pc, prototype)
            for reg in range(a, a+d+1):
                known[reg] = ('nil', None)
        elif name == 'MOVE':
            value = known.get(b)
            known.pop(a, None)
            if value is not None:
                known[a] = value
        elif name == 'UNM':
            value = known.get(b)
            known.pop(a, None)
            if value is not None and value[0] == 'number':
                known[a] = ('number', -value[1])
        elif name == 'GETGLOBAL':
            # A lookup changes its destination, not other primitive registers.
            known.pop(a, None)
        elif name == 'CALL' and c == 1 and 1 <= b <= 17:
            # Fixed zero-result calls do not overwrite registers in this VM.
            pass
        elif name not in ('JMP', 'TFORPREP', 'FORPREP', 'FORLOOP', 'EQ', 'NE', 'LT', 'LE', 'GT', 'GE', 'TEST'):
            known.clear()

        if node['status'] == 'unknown-opcode':
            raise _refusal('source-like mode refuses unknown instructions or branches', pc, prototype)
        if len(node['successors']) == 1:
            edge = node['successors'][0]
        elif name in ('FORPREP', 'FORLOOP'):
            if a > 252 or any(known.get(r, (None,))[0] != 'number' for r in (a, a+1, a+2)):
                raise _refusal('source-like mode refuses numeric loop with unknown bounds', pc, prototype)
            initial, limit, step = (known[r][1] for r in (a, a+1, a+2))
            if step == 0:
                raise _refusal('source-like mode refuses zero-step numeric loop', pc, prototype)
            trace.pop()  # Replace VM control with explicit proven assignments.
            if name == 'FORPREP':
                skip = initial > limit if step > 0 else initial < limit
                if not skip:
                    fixed_assignment(a+3, initial)
                edge = node['successors'][1 if skip else 0]
            else:
                next_value = initial + step
                if abs(next_value) > 2**53:
                    raise _refusal('source-like mode refuses inexact numeric loop', pc, prototype)
                again = next_value <= limit if step > 0 else next_value >= limit
                if again:
                    fixed_assignment(a, next_value)
                    fixed_assignment(a+3, next_value)
                edge = node['successors'][1 if again else 0]
        elif name == 'TEST' and a in known:
            falsey = known[a][0] in ('nil', 'false')
            edge = node['successors'][1 if int(falsey) == c else 0]
        elif name in ('EQ', 'NE', 'LT', 'LE', 'GT', 'GE') and b in known and c in known:
            left, right = known[b], known[c]
            # Restrict ordered comparisons to exact small integers. Equality
            # also permits nil/booleans, without Python's bool/int coercion.
            if name not in ('EQ', 'NE') and (left[0] != 'number' or right[0] != 'number'):
                raise _refusal('source-like mode refuses uncertain comparison', pc, prototype)
            eq = left == right
            if name == 'EQ': result = eq
            elif name == 'NE': result = not eq
            elif name == 'LT': result = left[1] < right[1]
            elif name == 'LE': result = left[1] <= right[1]
            elif name == 'GT': result = left[1] > right[1]
            else: result = left[1] >= right[1]
            edge = node['successors'][1 if int(result) != a else 0]
        else:
            raise _refusal('source-like mode refuses unknown instructions or branches', pc, prototype)
        if not edge['in_range']:
            raise _refusal('source-like mode refuses out-of-range jumps', pc, prototype)
        pc = edge['target']


def _pure_closure(prototypes, root, child_slot, capture_value, budget, path=()):
    """Render a bounded child, including simple nested closures and captures.

    Snapshot values and cell identities are saved at creation; cell reads,
    writes and fixed-count calls occur in instruction order on invocation.
    Dynamic calls, varargs, recursion and unproven control flow are excluded.
    Each creation is a fresh object.
    """
    children = root.get('children', [])
    if not 0 <= child_slot < len(children):
        raise _refusal('source-like mode refuses invalid closure child', child_slot)
    child_index = children[child_slot]
    if (type(child_index) is not int or not 0 < child_index < len(prototypes)
            or child_index in path or len(path) >= MAX_CLOSURE_DEPTH):
        raise _refusal('source-like mode refuses invalid, recursive or deeply nested closure', child_slot)
    budget['closures'] += 1
    if budget['closures'] > MAX_CLOSURES:
        raise _refusal('source-like mode exceeds closure expansion limit', None, child_index)
    child = prototypes[child_index]
    count = child.get('parameters')
    descriptors = child.get('upvalues')
    if (type(count) is not int or not 0 <= count <= 16 or child.get('vararg') is not False
            or not isinstance(descriptors, list) or len(descriptors) > 60):
        raise _refusal('source-like mode refuses unsupported or variadic closure', None, child_index)
    if any(not isinstance(desc, list) or len(desc) != 2 or desc[0] not in (1, 2, 3, 4)
           or type(desc[0]) is not int or type(desc[1]) is not int
           or not 0 <= desc[1] <= 255 for desc in descriptors):
        raise _refusal('source-like mode refuses invalid captures', None, child_index)
    captures = [(1 if kind in (1, 2) else 3, capture_value(kind, reg)) for kind, reg in descriptors]
    depth = len(path)
    args = [f'arg{i}' if depth == 0 else f'arg{depth}_{i}' for i in range(1, count+1)]
    registers = {i: value for i, value in enumerate(args, 1)}
    cell_registers = set()
    constants = child['constants']
    trace = _linear(child['instruction_candidates'], constants, child_index)
    budget['steps'] += len(trace)
    if budget['steps'] > MAX_STEPS:
        raise _refusal('source-like mode exceeds closure instruction limit', None, child_index)
    statements, temp_count = [], 0
    # Position of the instruction being rendered; a refusal raised by a helper
    # inherits it so the caller can report where the bounded path stopped.
    progress = [None]

    def temporary(expression):
        nonlocal temp_count
        temp_count += 1
        # Keep emitted Lua under Lua 5.1's function-local variable limit.
        if temp_count > 120:
            raise _refusal('source-like closure exceeds local variable limit', progress[0], child_index)
        name = f'v{temp_count}' if depth == 0 else f'v{depth}_{temp_count}'
        statements.append(f'local {name} = ' + expression.replace('\n', '\n  '))
        return name

    def constant(index):
        if not 0 <= index < len(constants) or constants[index].get('kind') not in ('number', 'string', 'nil', 'false', 'true'):
            raise _refusal('source-like mode refuses closure constant', progress[0], child_index)
        text = _constant(constants, index)
        if text.startswith('K[') or text.startswith('number_bytes('):
            raise _refusal('source-like mode refuses closure constant', progress[0], child_index)
        return text

    def raw_value(reg):
        if reg not in registers:
            raise _refusal('source-like mode cannot establish closure register', progress[0], child_index)
        return registers[reg]

    def value(reg):
        result = raw_value(reg)
        if reg in cell_registers:
            raise _refusal('source-like mode refuses an escaping child cell', progress[0], child_index)
        return result

    def cell_value(reg):
        result = raw_value(reg)
        if reg not in cell_registers:
            raise _refusal('source-like mode requires a proven child cell', progress[0], child_index)
        return result

    def put(reg, expression, is_cell=False):
        registers[reg] = expression
        if is_cell:
            cell_registers.add(reg)
        else:
            cell_registers.discard(reg)

    for ins in trace:
        progress[0] = ins.get('position')
        name, a, b, c, d = (ins['candidate_name'], ins['a'], ins['b'], ins['c'], ins['combined_signed_d'])
        if name in ('JMP', 'TFORPREP', 'EQ', 'NE', 'LT', 'LE', 'GT', 'GE', 'TEST'):
            continue
        if name == 'MOVE':
            put(a, raw_value(b), b in cell_registers)
        elif name == 'BOX':
            put(a, temporary('{[1] = ' + value(a) + '}'), True)
        elif name == 'BOXGET':
            put(a, temporary(cell_value(b) + '[1]'))
        elif name == 'BOXSET':
            statements.append(cell_value(a) + '[1] = ' + value(b))
        elif name in ('GETUPVALV', 'GETUPVAL'):
            if not 0 <= b < len(captures):
                raise _refusal('source-like mode refuses invalid closure upvalue', progress[0], child_index)
            kind, captured = captures[b]
            if name == 'GETUPVALV' and kind == 3:
                put(a, captured)
            elif name == 'GETUPVAL' and kind == 1:
                # Snapshot the read now: later writes or arithmetic metamethods
                # may change this shared cell before the register is used.
                put(a, temporary(captured + '[1]'))
            else:
                raise _refusal('source-like mode refuses mismatched closure upvalue', progress[0], child_index)
        elif name == 'SETUPVAL':
            if not 0 <= b < len(captures) or captures[b][0] != 1:
                raise _refusal('source-like mode refuses invalid closure cell write', progress[0], child_index)
            statements.append(captures[b][1] + '[1] = ' + value(a))
        elif name == 'CLOSURE':
            def nested_capture(kind, index):
                if kind == 1:
                    captured = cell_value(index)
                elif kind == 3:
                    captured = value(index)
                elif kind in (2, 4):
                    expected = 1 if kind == 2 else 3
                    if not 0 <= index < len(captures) or captures[index][0] != expected:
                        raise _refusal('source-like mode refuses invalid inherited capture', progress[0], child_index)
                    captured = captures[index][1]
                else:
                    raise _refusal('source-like mode refuses invalid nested capture', progress[0], child_index)
                return temporary(captured)
            nested = _pure_closure(prototypes, child, d, nested_capture, budget, path + (child_index,))
            put(a, temporary(nested))
        elif name == 'CALL' and 1 <= b <= 17 and c == 1:
            function = value(a)
            arguments = [value(reg) for reg in range(a+1, a+b)]
            statements.append('(' + function + ')(' + ', '.join(arguments) + ')')
        elif name == 'CALL' and 1 <= b <= 17 and c == 2:
            function = value(a)
            arguments = [value(reg) for reg in range(a+1, a+b)]
            put(a, temporary('(' + function + ')(' + ', '.join(arguments) + ')'))
        elif name == 'CALL' and 1 <= b <= 17 and c == 0:
            # A fixed argument list with an open result list. The results are
            # captured into a fresh table so their count is preserved exactly,
            # including a returned nil; no result is dropped or invented.
            function = value(a)
            arguments = [value(reg) for reg in range(a+1, a+b)]
            pack = temporary('{n = 0}')
            statements.append('do local r = {(' + function + ')(' + ', '.join(arguments)
                              + ')}; ' + pack + '.n = #r; for i = 1, #r do ' + pack
                              + '[i] = r[i] end end')
        elif name in ('ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW', 'ADDK', 'SUBK', 'MULK', 'DIVK', 'MODK'):
            left = value(b)
            right = constant(c) if name.endswith('K') else value(c)
            operator = {'ADD': '+', 'SUB': '-', 'MUL': '*', 'DIV': '/', 'MOD': '%', 'POW': '^'}[name[:3]]
            # Parenthesize operands for exponent precedence. Evaluate at this
            # PC even for dead results: arithmetic can throw or invoke hooks.
            expression = '((' + left + ') ' + operator + ' (' + right + '))' if name == 'POW' else '(' + left + ' ' + operator + ' ' + right + ')'
            put(a, temporary(expression))
        elif name == 'LOADK':
            put(a, constant(d))
        elif name == 'LOADBOOL':
            put(a, 'true' if b else 'false')
        elif name == 'LOADNIL':
            if not 0 <= d <= 255-a:
                raise _refusal('source-like mode refuses closure nil range', progress[0], child_index)
            for reg in range(a, a+d+1):
                put(reg, 'nil')
        elif name == 'NEWTABLE':
            put(a, temporary('{}'))
        elif name in ('GETTABLE', 'GETTABLEC'):
            # A table read is an observable operation: it can raise on a nil
            # base or run a __index metamethod, so it stays a separate statement
            # in decode order rather than being folded into a later expression.
            obj = value(b)
            key = constant(c) if name == 'GETTABLEC' else value(c)
            put(a, temporary('(' + obj + ')[' + key + ']'))
        elif name in ('SETTABLE', 'SETTABLEC'):
            obj = value(a)
            key = constant(c) if name == 'SETTABLEC' else value(b)
            item = value(b) if name == 'SETTABLEC' else value(c)
            statements.append('(' + obj + ')[' + key + '] = ' + item)
        elif name == 'GETGLOBAL':
            if not 0 <= d < len(constants):
                raise _refusal('source-like mode refuses invalid closure global', progress[0], child_index)
            key = constant(d)
            if not re.fullmatch(r'"[A-Za-z_][A-Za-z0-9_]*"', key):
                raise _refusal('source-like mode requires simple global names', progress[0], child_index)
            put(a, key[1:-1])
        elif name == 'SELF':
            # SELF writes the receiver to a+1 and looks the method up from the
            # original a, so the lookup must be emitted before either register
            # is rewritten. A repeated lookup would rerun __index.
            obj, key = value(b), value(c)
            method = temporary('(' + obj + ')[' + key + ']')
            put(a, method)
            put(a + 1, obj)
        elif name == 'RETURN' and 1 <= b <= 257-a:
            results = [value(reg) for reg in range(a, a+b-1)]
            statements.append('return' + (' ' + ', '.join(results) if results else ''))
            # Lua does not treat newlines as statement terminators. A call
            # beginning with '(' can be parsed as a continuation of the prior
            # statement, so insert a separator only at that boundary.
            formatted = []
            for statement in statements:
                if statement.startswith('(') and formatted:
                    formatted[-1] += ';'
                formatted.append(statement)
            return 'function(' + ', '.join(args) + ')\n  ' + '\n  '.join(formatted) + '\nend'
        else:
            raise _refusal('source-like mode refuses nontrivial closure', progress[0], child_index)
    raise _refusal('source-like mode requires a closure return', progress[0], child_index)


def render(prototypes):
    if not prototypes:
        raise InvalidImage('missing root prototype')
    root = prototypes[0]
    constants = root['constants']
    trace = _linear(root['instruction_candidates'], constants, root.get('index'))
    values, lines, serial, output_size = {}, [], 0, 0
    closure_budget = {'closures': 0, 'steps': 0}
    # Generated locals must never shadow a global referenced anywhere, including
    # inside a rendered child closure whose statements share the same chunk.
    reserved = set()
    for head in prototypes:
        for item in head.get('instruction_candidates', ()):
            if item.get('candidate_name') != 'GETGLOBAL':
                continue
            idx = item.get('combined_signed_d')
            head_constants = head.get('constants', ())
            if isinstance(idx, int) and 0 <= idx < len(head_constants):
                text = _constant(head_constants, idx)
                if re.fullmatch(r'"[A-Za-z_][A-Za-z0-9_]*"', text):
                    reserved.add(text[1:-1])
    pending_global = None

    def emit(line):
        nonlocal output_size
        separator = bool(lines and line.startswith('('))
        output_size += len(line.encode('utf-8')) + 1 + int(separator)
        if output_size > MAX_OUTPUT:
            raise InvalidImage('source-like output exceeds size limit')
        if separator:
            lines[-1] += ';'
        lines.append(line)

    def bind(expr, kind, prefix='value'):
        nonlocal serial
        while True:
            serial += 1
            name = f'{prefix}_{serial}'
            if name not in reserved:
                break
        emit(f'local {name} = {expr}')
        return Expr(name, kind)

    def raw_val(register):
        if register not in values:
            raise InvalidImage(f'source-like mode cannot establish register {register}')
        return values[register]

    def val(register):
        value = raw_val(register)
        # VM cells are internal objects. Letting them escape would expose our
        # representation and could introduce unmodeled mutation or metatables.
        if value.kind == 'cell':
            raise InvalidImage('source-like mode refuses an escaping VM cell')
        return value

    def cell(register):
        value = raw_val(register)
        if value.kind != 'cell':
            raise InvalidImage('source-like mode requires a proven VM cell')
        return value

    def flush_global():
        nonlocal pending_global
        if pending_global is None:
            return
        # Lookup is observable: materialize it before a possible side effect.
        saved = bind(pending_global.text, 'function', 'global')
        for reg, expression in list(values.items()):
            if expression is pending_global:
                values[reg] = saved
        pending_global = None

    def literal(index):
        if not 0 <= index < len(constants):
            raise InvalidImage('source-like mode encountered an invalid constant index')
        entry = constants[index]
        text = _constant(constants, index)
        if text.startswith('K[') or text.startswith('number_bytes('):
            raise InvalidImage('source-like mode cannot safely render a constant')
        kind = entry['kind']
        if kind not in ('string', 'number', 'nil', 'false', 'true'):
            raise InvalidImage('source-like mode encountered an unsupported constant')
        return Expr(text, kind)

    def args_for(ins):
        a, b = ins['a'], ins['b']
        if not 1 <= b <= 17:
            raise InvalidImage('source-like mode refuses an unknown argument range')
        return [val(a+j).text for j in range(1, b)]

    def method_call(ins):
        return val(ins['a']).text + '(' + ', '.join(args_for(ins)) + ')'

    index = 0
    while index < len(trace):
        ins = trace[index]
        name, a, b, c, d = (ins['candidate_name'], ins['a'], ins['b'], ins['c'], ins['combined_signed_d'])
        if name in ('JMP', 'TFORPREP', 'EQ', 'NE', 'LT', 'LE', 'GT', 'GE', 'TEST'):
            # Comparisons and tests reach here only when _linear proved their
            # operands are inert primitives and chose one successor.
            pass
        elif name == '__FIXED_INT__':
            values[a] = Expr(str(ins['int_value']), 'number')
        elif name == 'LOADK':
            value = literal(d)
            if _uses(trace, index+1, a) > 1:
                value = bind(value.text, value.kind)
            values[a] = value
        elif name == 'LOADBOOL':
            values[a] = Expr('true' if b != 0 else 'false', 'true' if b != 0 else 'false')
        elif name == 'LOADNIL':
            if not 0 <= d <= 255-a:
                raise InvalidImage('source-like mode refuses an invalid LOADNIL range')
            for reg in range(a, a+d+1):
                values[reg] = Expr('nil', 'nil')
        elif name == 'MOVE':
            values[a] = raw_val(b)
        elif name == 'BOX':
            flush_global()
            values[a] = bind('{[1] = ' + val(a).text + '}', 'cell', 'cell')
        elif name == 'BOXGET':
            flush_global()
            values[a] = bind(cell(b).text + '[1]', 'unknown')
        elif name == 'BOXSET':
            flush_global()
            emit(cell(a).text + '[1] = ' + val(b).text)
        elif name == 'GETGLOBAL':
            flush_global()
            key = literal(d)
            # Only simple ASCII identifiers can be represented without an
            # explicit VM-global helper. This assumes nominal global lookup.
            if key.kind != 'string' or not re.fullmatch(r'"[A-Za-z_][A-Za-z0-9_]*"', key.text):
                raise InvalidImage('source-like mode requires simple global names')
            symbol = key.text[1:-1]
            if symbol in KEYWORDS:
                raise InvalidImage('source-like mode refuses a Lua keyword global')
            pending_global = Expr(symbol, 'pending-global')
            values[a] = pending_global
        elif name in ('UNM', 'NOT'):
            item = val(b)
            if (name == 'UNM' and item.kind != 'number') or item.kind == 'pending-global':
                flush_global()
                item = val(b)
            text = ('-(' if name == 'UNM' else 'not (') + item.text + ')'
            if name == 'UNM' and item.kind != 'number':
                values[a] = bind(text, 'unknown')
            else:
                values[a] = Expr(text, 'number' if name == 'UNM' else 'unknown')
        elif name in ('ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW', 'ADDK', 'SUBK', 'MULK', 'DIVK', 'MODK'):
            left = val(b)
            right = literal(c) if name.endswith('K') else val(c)
            sensitive = name in ('DIV', 'MOD', 'POW', 'DIVK', 'MODK')
            if sensitive or left.kind != 'number' or right.kind != 'number':
                flush_global()
                left = val(b)
                right = literal(c) if name.endswith('K') else val(c)
            op = {'ADD': '+', 'SUB': '-', 'MUL': '*', 'DIV': '/', 'MOD': '%', 'POW': '^'}[name[:3]]
            text = ('((' + left.text + ') ^ (' + right.text + '))' if name == 'POW'
                    else '(' + left.text + ' ' + op + ' ' + right.text + ')')
            # Do not defer or erase potentially trapping operations, including
            # numeric modulo by zero on Lua versions that raise an error.
            values[a] = (Expr(text, 'number') if not sensitive and left.kind == right.kind == 'number'
                         else bind(text, 'unknown'))
        elif name == 'CLOSURE':
            flush_global()
            def capture_value(kind, register):
                if kind not in (1, 3):
                    raise InvalidImage('source-like mode refuses inherited root captures')
                captured = cell(register) if kind == 1 else val(register)
                return bind(captured.text, captured.kind, 'capture').text
            values[a] = bind(_pure_closure(prototypes, root, d, capture_value, closure_budget), 'function', 'closure')
        elif name == 'NEWTABLE':
            flush_global()
            values[a] = bind('{}', 'table', 'table')
        elif name in ('GETTABLE', 'GETTABLEC'):
            flush_global()
            obj = val(b)
            key = literal(c) if name == 'GETTABLEC' else val(c)
            values[a] = bind(f'({obj.text})[{key.text}]', 'unknown')
        elif name in ('SETTABLE', 'SETTABLEC', 'SETLIST'):
            flush_global()
            if name == 'SETLIST':
                if not 1 <= b <= 255-a:
                    raise InvalidImage('source-like mode refuses a dynamic or invalid SETLIST range')
                for j in range(1, b+1):
                    emit(f'({val(a).text})[{c+j}] = {val(a+j).text}')
            else:
                key = literal(c) if name == 'SETTABLEC' else val(b)
                value = val(b) if name == 'SETTABLEC' else val(c)
                emit(f'({val(a).text})[{key.text}] = {value.text}')
        elif name == 'LEN':
            item = val(b)
            if item.kind != 'string':
                flush_global()
                item = val(b)
            expression = '#' + item.text
            values[a] = Expr(expression, 'number') if item.kind == 'string' else bind(expression, 'unknown')
        elif name == 'CONCAT':
            left, right = val(b), val(c)
            if left.kind != 'string' or right.kind != 'string':
                flush_global()
                left, right = val(b), val(c)
            expression = f'{left.text} .. {right.text}'
            values[a] = Expr('(' + expression + ')', 'string') if left.kind == right.kind == 'string' else bind(expression, 'unknown')
        elif name == 'SELF':
            flush_global()
            obj, key = val(b), val(c)
            if obj.kind != 'string' or key.kind != 'string':
                raise InvalidImage('source-like mode refuses an uncertain method lookup')
            fn = bind(f'({obj.text})[{key.text}]', 'function', 'method')
            values[a], values[a+1] = fn, obj
        elif name == 'CALL' and c == 0 and b != 0:
            flush_global()
            # The generator may relocate a block and insert unconditional
            # jumps between the inner and outer calls. Along an already
            # validated linear trace these jumps do not change VM registers.
            next_index = index + 1
            while next_index < len(trace) and trace[next_index]['candidate_name'] in ('JMP', 'TFORPREP'):
                next_index += 1
            if next_index >= len(trace):
                raise InvalidImage('source-like mode cannot resolve dynamic results')
            outer = trace[next_index]
            oa = outer['a']
            if outer['candidate_name'] != 'CALL' or outer['b'] != 0 or outer['c'] != 1 or oa >= a or not _safe_after_dynamic(trace, next_index+1, a):
                raise InvalidImage('source-like mode cannot safely inline dynamic call results')
            fn, prefix = val(oa).text, [val(r).text for r in range(oa+1, a)]
            nested = method_call(ins)
            emit(fn + '(' + ', '.join(prefix + [nested]) + ')')
            values = {r: v for r, v in values.items() if r < a}
            index = next_index
        elif name == 'CALL' and b != 0 and c in (1, 2):
            if pending_global is not None:
                aliases = [r for r, expr in values.items() if expr is pending_global]
                # The same lookup may also be an argument to this very call.
                # Inlining it twice would repeat an observable global lookup.
                can_inline = (values.get(a) is pending_global
                              and all(not a < r < a+b for r in aliases)
                              and all(_uses(trace, index+1, r) == 0 for r in aliases))
                if can_inline:
                    pending_global = None
                else:
                    flush_global()
            call = method_call(ins)
            if c == 1:
                emit(call)
            else:
                values[a] = bind(call, 'unknown', 'result')
        elif name == 'RETURN' and 1 <= b <= 257-a:
            flush_global()
            results = [val(reg).text for reg in range(a, a+b-1)]
            emit('return' + (' ' + ', '.join(results) if results else ''))
        else:
            raise InvalidImage(f'source-like mode does not support {name or "unknown"} on the root path')
        index += 1
    return '\n'.join(lines) + '\n'
