"""Bounded source reconstruction from decoded instructions, never Lua execution.

This is a small symbolic control-flow interpreter, not a VM or an execution
engine: values are syntax/known literals, calls are emitted rather than invoked,
and unsupported or cyclic control fails closed. Its result is conditional on
the decoded instruction model, not a proof of the wrapper or its environment.
"""
from dataclasses import dataclass

from analysis_v3 import analyze, _register_effects, _transfer
from cleanup import KEYWORDS, MAX_OUTPUT, _checked_parse, validate_control_flow
from decompile import _literal
from exfuscator import Unsupported
from vm_constants import PoolRef


@dataclass(frozen=True)
class Value:
    kind: str
    source: str
    constant: object = None


@dataclass(frozen=True)
class Local:
    name: str
    expression: str


@dataclass(frozen=True)
class MultiLocal:
    names: tuple
    expression: str


@dataclass(frozen=True)
class Call:
    expression: str


@dataclass(frozen=True)
class Return:
    values: tuple = ()


@dataclass(frozen=True)
class Assign:
    name: str
    expression: str


@dataclass(frozen=True)
class ReturnFunction:
    parameters: tuple
    body: tuple


@dataclass(frozen=True)
class LocalFunction:
    name: str
    parameters: tuple
    body: tuple


@dataclass(frozen=True)
class Branch:
    condition: str
    yes: tuple
    no: tuple


class CannotReconstruct(Exception):
    def __init__(self, reason, pc=None):
        super().__init__(reason)
        self.pc = pc


def _global_identifier(raw):
    if not isinstance(raw, bytes):
        return None
    try:
        name = raw.decode('ascii')
    except UnicodeDecodeError:
        return None
    return name if name.isidentifier() and name not in KEYWORDS else None


def _dead_after_branch(proto, branch, register, states):
    """Conservative CFG proof: result isn't read again before overwrite/return.

    Explore both outcomes, including state edges, without assuming feasibility.
    Unknown effects or transfers fail closed. This is only a local proof for
    emitting an immediately consumed call in a condition, not general SSA.
    """
    code = proto.instructions
    targets = {state: (dest,) for state, dest in states.items()}
    edges, unknown = _transfer(branch, proto, False, targets)
    if unknown:
        return False
    todo = [dest for dest, _ in edges]
    seen = set()
    while todo:
        pc = todo.pop()
        if pc == len(code) + 1:
            continue
        if not isinstance(pc, int) or isinstance(pc, bool) or not 1 <= pc <= len(code):
            return False
        if pc in seen:
            continue
        seen.add(pc)
        if len(seen) > 2048:
            return False
        ins = code[pc - 1]
        effects = _register_effects(ins)
        if effects is None:
            return False
        reads, writes = effects
        if any(not isinstance(r, int) or isinstance(r, bool) or not 0 <= r <= 512 for r in reads | writes):
            return False
        if register in reads:
            return False
        if register in writes:
            continue
        edges, unknown = _transfer(ins, proto, False, targets)
        if unknown:
            return False
        todo.extend(dest for dest, _ in edges)
    return True


def _emit(statements, level=0):
    lines = []
    indent = '    ' * level
    for stmt in statements:
        if isinstance(stmt, Local):
            lines.append(indent + 'local ' + stmt.name + ' = ' + stmt.expression)
        elif isinstance(stmt, MultiLocal):
            lines.append(indent + 'local ' + ', '.join(stmt.names) + ' = ' + stmt.expression)
        elif isinstance(stmt, Call):
            lines.append(indent + stmt.expression)
        elif isinstance(stmt, Return):
            lines.append(indent + 'return' + (' ' + ', '.join(stmt.values) if stmt.values else ''))
        elif isinstance(stmt, Assign):
            lines.append(indent + stmt.name + ' = ' + stmt.expression)
        elif isinstance(stmt, ReturnFunction):
            lines.append(indent + 'return function(' + ', '.join(stmt.parameters) + ')')
            lines.extend(_emit(stmt.body, level + 1))
            lines.append(indent + 'end')
        elif isinstance(stmt, LocalFunction):
            lines.append(indent + 'local ' + stmt.name + ' = function(' + ', '.join(stmt.parameters) + ')')
            lines.extend(_emit(stmt.body, level + 1))
            lines.append(indent + 'end')
        elif isinstance(stmt, Branch):
            lines.append(indent + 'if ' + stmt.condition + ' then')
            lines.extend(_emit(stmt.yes, level + 1))
            if stmt.no:
                lines.append(indent + 'else')
                lines.extend(_emit(stmt.no, level + 1))
            lines.append(indent + 'end')
        else:
            raise AssertionError('unknown source IR')
    return lines


def _join(condition, yes, no):
    # Hoist only a *structurally identical* statement suffix. The condition
    # still executes first, including any previous call or environment lookup.
    tail = []
    # A hoisted suffix must not refer to locals whose scope is an arm. Avoid
    # factoring altogether when either arm declares locals (including nested
    # branches); this is deliberately stricter than a free-variable analysis.
    def declares(items):
        return any(isinstance(x, (Local, MultiLocal, LocalFunction)) or (isinstance(x, Branch) and
                   (declares(x.yes) or declares(x.no))) for x in items)
    if declares(yes) or declares(no):
        return [Branch(condition, tuple(yes), tuple(no))]
    while yes and no and yes[-1] == no[-1]:
        tail.append(yes.pop())
        no.pop()
    return [Branch(condition, tuple(yes), tuple(no)), *reversed(tail)]


def _reconstruct_frame(program, target, cfg, proto_index):
    """Analyze a single frame body; never substitutes unknown operations.

    Until wrapper entry and environment binding are proven, supported body
    fragments are retained in the report as hypotheses, not returned as source.
    Supported subset: a frame without captures; positional argument slots,
    literal and copy operations, fixed-arity calls, jumps, decoded state jumps,
    and literal equality branches. Straight-line paths can be specialized on
    known VM state; symbolic branches retain both arms. Reject loops, unknown
    operations, ambiguous environment lookup timing and unmodelled effects.
    """
    if target not in ('lua51', 'lua52', 'lua53', 'lua54', 'luau'):
        raise Unsupported('unknown output target')
    cfg = analyze(program) if cfg is None else cfg
    report = {'schema': 'exfuscator-source-1', 'target': target,
              'status': 'unavailable', 'equivalence': 'not established',
              'entry': 'prototype %d body fragment if invoked; original scope, entry and wrapper guards unverified' % proto_index,
              'environment': 'decoded global keys rendered as free identifiers; original environment and binding identity unverified',
              'names': [], 'decisions': [], 'failure': None,
              'decoded_cfg': cfg, 'reached_instructions': [], 'excluded_instructions': []}
    visited = set()
    budget = [0]
    prefix = {'statements': (), 'through': ()}
    try:
        proto = program.prototypes[proto_index]
        if proto.upvalues:
            raise CannotReconstruct('captured bindings not yet supported')
        params, base = proto.header[0], proto.header[2]
        if (not isinstance(params, int) or isinstance(params, bool) or not 0 <= params <= 32
                or not isinstance(base, int) or isinstance(base, bool) or not 0 <= base <= 512
                or base + params > 512):
            raise CannotReconstruct('parameter slots outside reconstruction limits')
        code = proto.instructions
        if not code or len(code) > 2048:
            raise CannotReconstruct('instruction count outside reconstruction limits')
        if any(ins.pc != i + 1 for i, ins in enumerate(code)):
            raise CannotReconstruct('non-contiguous instruction positions')
        states = {}
        for state, dest in proto.flat:
            if state in states:
                raise CannotReconstruct('ambiguous state table')
            states[state] = dest
        # Prevent inferred locals from shadowing any decoded global key, even
        # across branches. Allocation is stable for the same instruction.
        reserved, assigned = set(), {}
        for ins in code:
            if ins.canonical == 6 and 1 <= ins.k <= len(proto.constants):
                raw = proto.constants[ins.k - 1]
                if isinstance(raw, PoolRef) and 1 <= raw.index <= len(program.pool):
                    name = _global_identifier(program.pool[raw.index - 1])
                    if name is not None:
                        reserved.add(name)

        def fresh(prefix, pc):
            key = (prefix, pc)
            if key not in assigned:
                name, number = prefix, 1
                while name in reserved:
                    number += 1
                    name = '%s_%d' % (prefix, number)
                assigned[key] = name
                reserved.add(name)
            return assigned[key]

        def get(regs, reg, pc):
            if not isinstance(reg, int) or not 0 <= reg <= 512 or reg not in regs:
                raise CannotReconstruct('read of an unknown register value', pc)
            return regs[reg]

        def put(regs, reg, value, pc):
            if not isinstance(reg, int) or not 0 <= reg <= 512:
                raise CannotReconstruct('invalid register operand', pc)
            if reg in regs and regs[reg].kind == 'lookup':
                raise CannotReconstruct('environment lookup overwritten before its effect can be represented', pc)
            regs[reg] = value

        def const(k, pc):
            if not 1 <= k <= len(proto.constants):
                raise CannotReconstruct('invalid constant index', pc)
            raw = proto.constants[k - 1]
            source = _literal(raw, program.pool)
            if source is None:
                raise CannotReconstruct('unsupported constant value', pc)
            value = program.pool[raw.index - 1] if isinstance(raw, PoolRef) else raw
            return Value('constant', source, value)

        def ensure_no_lookup(regs, pc):
            if any(v.kind == 'lookup' for v in regs.values()):
                raise CannotReconstruct('environment lookup cannot be safely moved across an effect or branch', pc)

        def returned_closure(ins, regs, out, immediate=True):
            # Captured cells are supported only in the immediate-return shape.
            # Non-returned closures are limited to a capture-free straight-line
            # child with fixed-arity return; these remain report-only hypotheses.
            pc = ins.pc
            if not 1 <= ins.k <= len(proto.children):
                raise CannotReconstruct('invalid child prototype reference', pc)
            if immediate and (pc + 1 != len(code) or code[pc].canonical != 97 or code[pc].a != ins.a
                    or code[pc].jump_target is not None
                    or any(x.canonical not in (0, 1, 2, 3, 4, 5) or x.jump_target is not None for x in code[:pc - 1])):
                raise CannotReconstruct('closure outside supported immediate-return shape', pc)
            child_number = proto.children[ins.k - 1]
            if not isinstance(child_number, int) or isinstance(child_number, bool) or not 1 <= child_number <= len(program.prototypes):
                raise CannotReconstruct('invalid child prototype reference', pc)
            child = program.prototypes[child_number - 1]
            if len(child.upvalues) > 1 or (child.upvalues and child.upvalues[0][0] != 0):
                raise CannotReconstruct('closure requires at most one parent-register capture', pc)
            if not immediate and (child.upvalues or not child.instructions):
                raise CannotReconstruct('called closure requires a capture-free child with fixed return arity', pc)
            slot = child.upvalues[0][1] if child.upvalues else None
            if child.upvalues and slot is None:
                raise CannotReconstruct('invalid closure capture', pc)
            initial = None
            if slot is not None:
                if not isinstance(slot, int) or isinstance(slot, bool) or not 1 <= slot <= 512 or slot == ins.a:
                    raise CannotReconstruct('invalid or recursive closure capture', pc)
                initial = get(regs, slot, pc)
                if initial.kind not in ('constant', 'local'):
                    raise CannotReconstruct('closure capture initial value is not safely represented', pc)
            count, vararg, base = child.header[:3]
            if (not isinstance(count, int) or isinstance(count, bool) or not 0 <= count <= 32
                    or vararg not in (0, 1) or not isinstance(base, int) or isinstance(base, bool)
                    or not 0 <= base <= 512 or base + count > 512):
                raise CannotReconstruct('invalid child argument slots', pc)
            if not child.instructions or len(child.instructions) > 128:
                raise CannotReconstruct('child instruction count outside closure limits', pc)
            if any(x.pc != i + 1 for i, x in enumerate(child.instructions)):
                raise CannotReconstruct('non-contiguous child instruction positions', pc)
            captured = fresh('captured_value', pc) if slot is not None else None
            child_regs, child_body, parameters = {}, [], []
            child_names = ([{'name': captured, 'register': slot, 'confidence': 'LOW',
                             'reason': 'inferred shared cell from decoded parent-register capture; original name unknown'}]
                           if captured else [])
            for number in range(1, count + 1):
                name = fresh('parameter_%d' % number, pc)
                parameters.append(name)
                child_regs[base + number] = Value('local', name)
                child_names.append({'name': name, 'register': base + number, 'confidence': 'LOW',
                                    'reason': 'inferred child parameter slot; original name unknown'})
            if vararg:
                parameters.append('...')
            terminated = False
            for child_ins in child.instructions:
                op, a, b = child_ins.canonical, child_ins.a, child_ins.b
                if child_ins.jump_target is not None:
                    raise CannotReconstruct('unexpected child control-flow edge', pc)
                if terminated:
                    raise CannotReconstruct('child has instructions after return', pc)
                if op in (1, 2, 3, 4, 5):
                    if op == 5:
                        if not 1 <= child_ins.k <= len(child.constants):
                            raise CannotReconstruct('invalid child constant', pc)
                        raw = child.constants[child_ins.k - 1]
                        source = _literal(raw, program.pool)
                        if source is None:
                            raise CannotReconstruct('unsupported child constant', pc)
                        val = Value('constant', source)
                    elif op == 4:
                        val = Value('constant', str(child_ins.s), child_ins.s)
                    else:
                        val = (Value('constant', 'nil', None), Value('constant', 'true', True),
                               Value('constant', 'false', False))[op - 1]
                    put(child_regs, a, val, pc)
                elif op == 0:
                    put(child_regs, a, get(child_regs, b, pc), pc)
                elif op in (17, 104, 106):
                    if op == 17 and child_ins.c != b + 1:
                        raise CannotReconstruct('child multi-register concatenation unsupported', pc)
                    left = get(child_regs, b, pc)
                    if op == 106:
                        if not 1 <= child_ins.k <= len(child.constants):
                            raise CannotReconstruct('invalid child concatenation constant', pc)
                        source = _literal(child.constants[child_ins.k - 1], program.pool)
                        if source is None:
                            raise CannotReconstruct('unsupported child concatenation constant', pc)
                        right = Value('constant', source)
                    else:
                        right = get(child_regs, child_ins.c, pc)
                    name = fresh('concat_value', pc * 1000 + child_ins.pc)
                    child_body.append(Local(name, '(' + left.source + ' .. ' + right.source + ')'))
                    child_names.append({'name': name, 'instruction': child_ins.pc, 'confidence': 'LOW',
                                        'reason': 'inferred concatenation temporary; original name unknown'})
                    put(child_regs, a, Value('local', name), pc)
                elif op == 8 and b == 1 and captured is not None:
                    # Reading a cell snapshots its value into a VM register;
                    # a later SETUPVAL must not change that snapshot.
                    name = fresh('captured_snapshot', pc * 1000 + child_ins.pc)
                    child_body.append(Local(name, captured))
                    child_names.append({'name': name, 'instruction': child_ins.pc, 'confidence': 'LOW',
                                        'reason': 'inferred register snapshot of captured cell; original name unknown'})
                    put(child_regs, a, Value('local', name), pc)
                elif op == 9 and b == 1 and captured is not None:
                    child_body.append(Assign(captured, get(child_regs, a, pc).source))
                elif op in (53, 96, 97):
                    if op == 96:
                        values = ()
                    elif op == 97:
                        values = (get(child_regs, a, pc).source,)
                    elif 1 <= b <= 33 and 0 <= a <= 512 and a + b - 2 <= 512:
                        values = tuple(get(child_regs, r, pc).source for r in range(a, a + b - 1))
                    else:
                        raise CannotReconstruct('child packed or oversized return unsupported', pc)
                    child_body.append(Return(values))
                    terminated = True
                else:
                    raise CannotReconstruct('unsupported child operation %s at child instruction %s' % (op, child_ins.pc), pc)
            if not terminated:
                raise CannotReconstruct('child return not established', pc)
            report['names'].extend(child_names)
            if not immediate:
                name = fresh('closure_value', pc)
                report['names'].append({'name': name, 'instruction': pc, 'confidence': 'LOW',
                                        'reason': 'inferred capture-free closure; original name unknown'})
                count = len(child_body[-1].values)
                report['decisions'].append('capture-free closure at instruction %d has a straight-line child with %d fixed results; model only' % (pc, count))
                out.append(LocalFunction(name, tuple(parameters), tuple(child_body)))
                put(regs, ins.a, Value('closure_fixed', name, count), pc)
                return out
            report['decisions'].append('closure at instruction %d returned immediately; child %d has %s and straight-line body; model only' %
                                       (pc, child_number - 1, 'one parent-register cell' if captured else 'no captures'))
            return out + ([Local(captured, initial.source)] if captured else []) + [ReturnFunction(tuple(parameters), tuple(child_body))]

        def run(pc, regs, active, declarations, depth):
            if depth > 32:
                raise CannotReconstruct('branch nesting limit', pc)
            out = []
            while True:
                if depth == 0:
                    prefix['statements'] = tuple(out)
                    prefix['through'] = tuple(sorted(visited))
                budget[0] += 1
                if budget[0] > 4000:
                    raise CannotReconstruct('symbolic control-flow budget exceeded', pc)
                if not isinstance(pc, int) or isinstance(pc, bool) or not 1 <= pc <= len(code):
                    raise CannotReconstruct('invalid or fallthrough control edge', pc)
                key = (pc, tuple(sorted(regs.items())))
                if key in active:
                    raise CannotReconstruct('cyclic control flow not yet structured', pc)
                active = active | {key}
                visited.add(pc)
                ins = code[pc - 1]
                op, a, b = ins.canonical, ins.a, ins.b
                if ins.jump_target is not None and op not in (33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43):
                    raise CannotReconstruct('unexpected control-flow edge for operation %s' % op, pc)
                if op in (1, 2, 3, 4, 5):
                    if op == 5:
                        val = const(ins.k, pc)
                    elif op == 4:
                        val = Value('constant', str(ins.s), ins.s)
                    else:
                        val = (Value('constant', 'nil', None), Value('constant', 'true', True),
                               Value('constant', 'false', False))[op - 1]
                    put(regs, a, val, pc)
                elif op == 0:
                    val = get(regs, b, pc)
                    if val.kind == 'lookup':
                        raise CannotReconstruct('copy of environment lookup has ambiguous effects', pc)
                    if val.kind == 'constant' and isinstance(val.constant, bytes):
                        if ('copy', pc) in declarations:
                            raise CannotReconstruct('repeated local declaration in cyclic path', pc)
                        declarations = declarations | {('copy', pc)}
                        name = fresh('text_value', pc)
                        out.append(Local(name, val.source))
                        report['names'].append({'name': name, 'instruction': pc, 'confidence': 'LOW',
                                                'reason': 'inferred from copied string constant; original name unknown'})
                        val = Value('local', name)
                    put(regs, a, val, pc)
                elif 18 <= op <= 29:
                    ensure_no_lookup(regs, pc)
                    left = get(regs, b, pc)
                    right = get(regs, ins.c, pc) if op <= 23 else const(ins.k, pc)
                    if left.kind not in ('constant', 'local') or right.kind not in ('constant', 'local'):
                        raise CannotReconstruct('arithmetic operands not safely represented', pc)
                    if ('arithmetic', pc) in declarations:
                        raise CannotReconstruct('repeated arithmetic in cyclic path', pc)
                    declarations = declarations | {('arithmetic', pc)}
                    operator = ('+', '-', '*', '/', '%', '^')[(op - 18) % 6]
                    name = fresh('computed_value', pc)
                    out.append(Local(name, '(' + left.source + ') ' + operator + ' (' + right.source + ')'))
                    report['names'].append({'name': name, 'instruction': pc, 'confidence': 'LOW',
                                            'reason': 'inferred arithmetic temporary; original name unknown'})
                    put(regs, a, Value('local', name), pc)
                elif op in (17, 104, 106):
                    ensure_no_lookup(regs, pc)
                    # Do not defer concatenation: an unknown operand can invoke
                    # __concat, mutate state, or raise. Materialize each binary
                    # operation before processing the next instruction.
                    if op == 17:
                        if ins.c != b + 1:
                            raise CannotReconstruct('multi-register concatenation not yet supported', pc)
                        left, right = get(regs, b, pc), get(regs, ins.c, pc)
                    elif op == 104:
                        left, right = get(regs, b, pc), get(regs, ins.c, pc)
                    else:
                        left, right = get(regs, b, pc), const(ins.k, pc)
                    if left.kind not in ('constant', 'local') or right.kind not in ('constant', 'local'):
                        raise CannotReconstruct('concatenation operands not safely represented', pc)
                    if ('concat', pc) in declarations:
                        raise CannotReconstruct('repeated concatenation in cyclic path', pc)
                    declarations = declarations | {('concat', pc)}
                    name = fresh('concat_value', pc)
                    out.append(Local(name, '(' + left.source + ' .. ' + right.source + ')'))
                    report['names'].append({'name': name, 'instruction': pc, 'confidence': 'LOW',
                                            'reason': 'inferred concatenation temporary; original name unknown'})
                    put(regs, a, Value('local', name), pc)
                elif op == 14:
                    ensure_no_lookup(regs, pc)
                    if ('table', pc) in declarations:
                        raise CannotReconstruct('repeated table allocation in cyclic path', pc)
                    declarations = declarations | {('table', pc)}
                    name = fresh('table_value', pc)
                    out.append(Local(name, '{}'))
                    report['names'].append({'name': name, 'instruction': pc, 'confidence': 'LOW',
                                            'reason': 'inferred table allocation temporary; original name unknown'})
                    put(regs, a, Value('local', name), pc)
                elif op in (11, 13):
                    ensure_no_lookup(regs, pc)
                    table = get(regs, b, pc)
                    key = const(ins.k, pc)
                    if table.kind != 'local':
                        raise CannotReconstruct('table base is not a stable named value', pc)
                    target = table.source + '[' + key.source + ']'
                    if op == 11:
                        if ('field', pc) in declarations:
                            raise CannotReconstruct('repeated table read in cyclic path', pc)
                        declarations = declarations | {('field', pc)}
                        name = fresh('field_value', pc)
                        out.append(Local(name, target))
                        report['names'].append({'name': name, 'instruction': pc, 'confidence': 'LOW',
                                                'reason': 'inferred table-read temporary; original name unknown'})
                        put(regs, a, Value('local', name), pc)
                    else:
                        value = get(regs, a, pc)
                        if value.kind not in ('constant', 'local'):
                            raise CannotReconstruct('table assignment value is not stable', pc)
                        out.append(Assign(target, value.source))
                elif op == 6:
                    ensure_no_lookup(regs, pc)
                    keyval = const(ins.k, pc)
                    # Keep the decoded global key as a free source name. This
                    # is not proof of the original or host environment binding.
                    if not isinstance(keyval.constant, bytes):
                        raise CannotReconstruct('non-string environment key', pc)
                    field = _global_identifier(keyval.constant)
                    if field is None:
                        raise CannotReconstruct('global key cannot be represented as a free identifier without inventing an environment binding', pc)
                    report.setdefault('global_references', []).append({
                        'name': field, 'instruction': pc, 'confidence': 'LOW',
                        'evidence': 'decoded GETGLOBAL string key',
                        'reason': 'free identifier preserves key spelling, but VM and target environment bindings are unverified'})
                    put(regs, a, Value('lookup', field), pc)
                elif op == 93 and b == 0 and 0 <= a < 512:
                    # An explicitly modeled capture-free child has a fixed
                    # number of explicit return expressions, so its packed VM
                    # results can be represented without assuming table.pack,
                    # unpack, select, or the result count of an unknown call.
                    func, arg = get(regs, a, pc), get(regs, a + 1, pc)
                    if (func.kind != 'closure_fixed' or type(func.constant) is not int
                            or not 0 <= func.constant <= 32 or arg.kind not in ('constant', 'local')):
                        raise CannotReconstruct('packed call result arity is not established', pc)
                    if ('packed_call', pc) in declarations:
                        raise CannotReconstruct('repeated packed call in cyclic path', pc)
                    declarations = declarations | {('packed_call', pc)}
                    lookups = [(reg, value) for reg, value in regs.items() if value.kind == 'lookup']
                    if len(lookups) > 1:
                        raise CannotReconstruct('ambiguous lookup ordering', pc)
                    for reg, value in lookups:
                        name = fresh('environment_value', pc)
                        out.append(Local(name, value.source))
                        regs[reg] = Value('local', name)
                        report['names'].append({'name': name, 'instruction': pc, 'confidence': 'LOW',
                                                'reason': 'inferred snapshot of earlier environment lookup; binding unverified'})
                    expression = func.source + '(' + arg.source + ')'
                    if func.constant == 0:
                        names = ()
                        out.append(Call(expression))
                    else:
                        names = tuple(fresh('packed_value' if func.constant == 1 else 'packed_value_%d' % i, pc)
                                      for i in range(1, func.constant + 1))
                        if len(names) == 1:
                            out.append(Local(names[0], expression))
                        else:
                            out.append(MultiLocal(names, expression))
                        for name in names:
                            report['names'].append({'name': name, 'instruction': pc, 'confidence': 'LOW',
                                                    'reason': 'fixed packed call result temporary; original name unknown'})
                    put(regs, a, Value('packed_fixed', '', names), pc)
                elif op == 51 and 0 <= b <= 32 and ins.c == 1 and 0 <= a <= 511 - b:
                    ensure_no_lookup(regs, pc)
                    func, packed = get(regs, a, pc), get(regs, a + b + 1, pc)
                    fixed = [get(regs, r, pc) for r in range(a + 1, a + b + 1)]
                    if (func.kind not in ('local', 'closure_fixed') or packed.kind != 'packed_fixed'
                            or not isinstance(packed.constant, tuple)
                            or any(value.kind not in ('constant', 'local') for value in fixed)):
                        raise CannotReconstruct('packed call target or argument arity is not established', pc)
                    args = [value.source for value in fixed] + list(packed.constant)
                    out.append(Call(func.source + '(' + ', '.join(args) + ')'))
                elif op == 93 and 1 <= b <= 33 and 0 <= a <= 512 and a + max(1, b - 2) <= 512:
                    func = get(regs, a, pc)
                    arg = get(regs, a + 1, pc)
                    if func.kind != 'lookup' or arg.kind == 'lookup':
                        raise CannotReconstruct('unsupported call target or argument', pc)
                    if sum(v.kind == 'lookup' for v in regs.values()) != 1:
                        raise CannotReconstruct('ambiguous lookup ordering', pc)
                    expression = func.source + '(' + arg.source + ')'
                    # Lookup and argument setup are adjacent modulo pure local
                    # stores. The call is emitted exactly at this instruction.
                    del regs[a]
                    if b == 1:
                        out.append(Call(expression))
                    elif b > 2:
                        if ('call', pc) in declarations:
                            raise CannotReconstruct('repeated call result declaration in cyclic path', pc)
                        declarations = declarations | {('call', pc)}
                        names = tuple(fresh('call_result_%d' % number, pc) for number in range(1, b))
                        out.append(MultiLocal(names, expression))
                        for number, name in enumerate(names):
                            put(regs, a + number, Value('local', name), pc)
                            report['names'].append({'name': name, 'instruction': pc, 'confidence': 'LOW',
                                                    'reason': 'inferred fixed call-result temporary; original name unknown'})
                    else:
                        next_ins = code[pc] if pc < len(code) else None
                        if (next_ins is not None and next_ins.canonical in (40, 41, 42, 43)
                                and next_ins.a == a and _dead_after_branch(proto, next_ins, a, states)):
                            # The next instruction consumes the result and all
                            # later paths overwrite it before any further read.
                            put(regs, a, Value('pending_call', expression), pc)
                            report['decisions'].append('call at instruction %d used once by the immediately following branch; result dead on both decoded paths' % pc)
                        else:
                            if ('call', pc) in declarations:
                                raise CannotReconstruct('repeated call result declaration in cyclic path', pc)
                            declarations = declarations | {('call', pc)}
                            name = fresh('call_result', pc)
                            out.append(Local(name, expression))
                            report['names'].append({'name': name, 'instruction': pc, 'confidence': 'LOW',
                                                    'reason': 'inferred call-result temporary; original name unknown'})
                            put(regs, a, Value('local', name), pc)
                elif op == 58:
                    ensure_no_lookup(regs, pc)
                    immediate = (pc + 1 == len(code) and code[pc].canonical == 97
                                 and code[pc].a == ins.a)
                    if immediate:
                        result = returned_closure(ins, regs, out)
                        visited.add(pc + 1)
                        return result
                    if ('closure', pc) in declarations:
                        raise CannotReconstruct('repeated closure creation in cyclic path', pc)
                    declarations = declarations | {('closure', pc)}
                    out = returned_closure(ins, regs, out, immediate=False)
                elif op in (33, 111):
                    ensure_no_lookup(regs, pc)
                    dest = ins.jump_target if op == 33 else states.get(ins.s)
                    if dest is None:
                        raise CannotReconstruct('unknown jump or state target', pc)
                    pc = dest
                    continue
                elif op in (34, 35, 36, 37, 38, 39, 40, 41, 42, 43):
                    ensure_no_lookup(regs, pc)
                    left = get(regs, a, pc)
                    if left.kind == 'pending_call':
                        # Consumed exactly once in the condition; the CFG
                        # proof established that its register is dead after it.
                        del regs[a]
                    if 34 <= op <= 39:
                        right = get(regs, b, pc)
                        if left.kind not in ('constant', 'local') or right.kind not in ('constant', 'local'):
                            raise CannotReconstruct('comparison operands not safely represented', pc)
                        condition = '(' + left.source + ') ' + ('==', '~=', '<', '<=', '>', '>=')[op - 34] + ' (' + right.source + ')'
                        # Do not fold: comparisons may invoke metamethods or raise.
                        result = None
                    elif op in (42, 43):
                        right = const(ins.k, pc)
                        condition = left.source + (' == ' if op == 42 else ' ~= ') + right.source
                        if left.kind == 'constant':
                            # Lua boolean and numeric types are distinct.
                            same_type = type(left.constant) is type(right.constant)
                            numeric = (type(left.constant) in (int, float) and type(right.constant) in (int, float))
                            equal = (same_type or numeric) and left.constant == right.constant
                            result = equal if op == 42 else not equal
                        else:
                            result = None
                    else:
                        condition = ('not ' if op == 40 else '') + left.source
                        result = None if left.kind != 'constant' else (left.constant is not None and left.constant is not False)
                        if result is not None and op == 40: result = not result
                    if not isinstance(ins.jump_target, int) or isinstance(ins.jump_target, bool) or not 1 <= ins.jump_target <= len(code):
                        raise CannotReconstruct('invalid branch target', pc)
                    if result is not None:
                        pc = ins.jump_target if result else pc + 1
                        continue
                    yes = run(ins.jump_target, regs.copy(), active, declarations, depth + 1)
                    no = run(pc + 1, regs.copy(), active, declarations, depth + 1)
                    if op == 43:
                        # Lua ~= is the negation of ==; swapping arms preserves
                        # the exact call count, comparison and branch mapping.
                        condition = left.source + ' == ' + right.source
                        yes, no = no, yes
                    return out + _join(condition, yes, no)
                elif op in (53, 96, 97):
                    ensure_no_lookup(regs, pc)
                    if op == 96:
                        values = ()
                    elif op == 97:
                        values = (get(regs, a, pc).source,)
                    elif 1 <= b <= 33 and 0 <= a <= 512 and a + b - 2 <= 512:
                        values = tuple(get(regs, r, pc).source for r in range(a, a + b - 1))
                    else:
                        raise CannotReconstruct('packed or oversized return not supported', pc)
                    return out + [Return(values)]
                else:
                    raise CannotReconstruct('unsupported reachable operation %s' % op, pc)
                pc += 1

        # VM frame initialization assigns parameters to rb + 1 .. rb + np.
        # Names are explicitly inferred, and exist only in the report fragment.
        initial_regs = {}
        for number in range(1, params + 1):
            name = fresh('argument_%d' % number, -number)
            initial_regs[base + number] = Value('local', name)
            report['names'].append({'name': name, 'register': base + number, 'confidence': 'LOW',
                                    'reason': 'inferred parameter slot from decoded frame header; original name unknown'})
        body = run(1, initial_regs, set(), set(), 0)
        if body and isinstance(body[-1], Return) and not body[-1].values:
            body.pop()
        # Emit the recovered body as a fragment, not a fabricated function or
        # entry invocation. The report explicitly records this scope limit.
        output = '\n'.join(_emit(body)) + '\n'
        if len(output.encode('utf8')) > MAX_OUTPUT:
            raise CannotReconstruct('source output size limit')
        validate_control_flow(_checked_parse(output), target)
        # No extractor currently proves the original wrapper's entry or the
        # binding of its environment to the target chunk. Keep the useful
        # model-derived fragment as evidence only, never as recovered source.
        report['hypothetical_fragment'] = output
        report['hypothetical_fragment_warning'] = ('Prototype-body reading hypothesis only; free global bindings, '
                                                   'original scope, entry and wrapper are unverified. Do not execute.')
        output = None
        report['failure'] = {'reason': 'wrapper entry and environment binding are not established; fragment is diagnostic evidence only',
                             'instruction': None}
        report['decisions'].extend([
            'specialized literal dispatcher states on each explored path; retained symbolic branches',
            'emitted effectful environment lookups and calls in decoded order',
            'factored only structurally identical branch suffixes',
            'unknown instructions outside explored paths retained in diagnostic and CFG report, not classified as decoys'])
    except (CannotReconstruct, Unsupported) as exc:
        output = None
        report['failure'] = {'reason': str(exc), 'instruction': getattr(exc, 'pc', None)}
        if prefix['statements']:
            text = '\n'.join(_emit(prefix['statements'])) + '\n'
            if len(text.encode('utf8')) <= MAX_OUTPUT:
                try:
                    validate_control_flow(_checked_parse(text), target)
                except Unsupported:
                    pass
                else:
                    report['hypothetical_prefix'] = {'source': text,
                        'instruction_path': list(prefix['through']),
                        'stopped_at': getattr(exc, 'pc', None),
                        'caveat': 'incomplete effect prefix under decoded model; register state, remainder and all other paths are not represented; not a program'}
    report['reached_instructions'] = sorted(visited)
    report['excluded_instructions'] = [ins.pc for ins in program.prototypes[proto_index].instructions if ins.pc not in visited]
    return output, report


def reconstruct_program(program, target='luau', *, cfg=None):
    """Reconstruct independent frame hypotheses without assuming invocation.

    Each frame is analyzed separately, so one unsupported frame cannot suppress
    another's evidence. No fragment is exposed as the complete source until
    entry, environment and inter-frame bindings have been established.
    """
    if target not in ('lua51', 'lua52', 'lua53', 'lua54', 'luau'):
        raise Unsupported('unknown output target')
    cfg = analyze(program) if cfg is None else cfg
    if not program.prototypes:
        raise Unsupported('no decoded prototypes')
    vault = getattr(program, 'vault', None)
    entry_index = getattr(vault, 'entry', 0)
    if not isinstance(entry_index, int) or isinstance(entry_index, bool) or not 0 <= entry_index < len(program.prototypes):
        raise Unsupported('invalid decoded vault entry')
    _, report = _reconstruct_frame(program, target, cfg, entry_index)
    report['decoded_entry_prototype'] = entry_index
    report['wrapper_evidence'] = getattr(program, 'wrapper_evidence', None)
    report['guarded_handler_evidence'] = getattr(program, 'guarded_handler_evidence', None)
    report['decoded_entry_evidence'] = ('vault entry field; actual wrapper invocation unverified' if vault is not None
                                        else 'prototype 0 assumed for synthetic program without vault metadata')
    regions = []
    unresolved_by_frame = {}
    for operation in cfg['unresolved_instructions']:
        unresolved_by_frame.setdefault(operation['prototype'], []).append({
            'instruction': operation['instruction'], 'opcode': operation['opcode'],
            'canonical': operation['canonical'], 'reachability': operation['reachability'],
            'reason': operation['reason']})
    # Bound work and report size independently of the decoder's larger limits.
    for index in range(min(len(program.prototypes), 128)):
        frame = report if index == entry_index else _reconstruct_frame(program, target, cfg, index)[1]
        fragment = frame.get('hypothetical_fragment')
        regions.append({
            'prototype': index,
            'status': 'body_hypothesis' if fragment is not None else 'unsupported',
            'hypothetical_fragment': fragment,
            'hypothetical_prefix': frame.get('hypothetical_prefix'),
            'failure': frame['failure'],
            'reached_instructions': frame['reached_instructions'],
            'excluded_instructions': frame['excluded_instructions'],
            'unresolved_operations': unresolved_by_frame.get(index, []),
            'names': frame['names'],
            'global_references': frame.get('global_references', []),
            'decisions': frame['decisions'],
            'caveat': 'independent prototype body if invoked; scope, closure binding and interaction with other frames unverified',
        })
    report['prototype_regions'] = regions
    report['prototype_regions_truncated'] = len(program.prototypes) > len(regions)
    if report['prototype_regions_truncated']:
        report['decisions'].append('prototype body analysis limited to the first 128 frames; see decoded CFG for all frames')
    return None, report
