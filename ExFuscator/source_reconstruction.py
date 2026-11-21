"""Bounded source reconstruction from decoded instructions, never Lua execution.

This is a small symbolic control-flow interpreter, not a VM or an execution
engine: values are syntax/known literals, calls are emitted rather than invoked,
and unsupported or cyclic control fails closed. Its result is conditional on
the decoded instruction model, not a proof of the wrapper or its environment.
"""
from dataclasses import dataclass

from analysis_v3 import analyze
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
class Call:
    expression: str


@dataclass(frozen=True)
class Return:
    pass


@dataclass(frozen=True)
class Branch:
    condition: str
    yes: tuple
    no: tuple


class CannotReconstruct(Exception):
    def __init__(self, reason, pc=None):
        super().__init__(reason)
        self.pc = pc


def _emit(statements, level=0):
    lines = []
    indent = '    ' * level
    for stmt in statements:
        if isinstance(stmt, Local):
            lines.append(indent + 'local ' + stmt.name + ' = ' + stmt.expression)
        elif isinstance(stmt, Call):
            lines.append(indent + stmt.expression)
        elif isinstance(stmt, Return):
            lines.append(indent + 'return')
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
        return any(isinstance(x, Local) or (isinstance(x, Branch) and
                   (declares(x.yes) or declares(x.no))) for x in items)
    if declares(yes) or declares(no):
        return [Branch(condition, tuple(yes), tuple(no))]
    while yes and no and yes[-1] == no[-1]:
        tail.append(yes.pop())
        no.pop()
    return [Branch(condition, tuple(yes), tuple(no)), *reversed(tail)]


def reconstruct_program(program, target='luau', *, cfg=None):
    """Return (source-or-None, report). Never substitutes unknown operations.

    Supported subset: one entry frame without parameters/captures/children;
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
              'entry': 'prototype 0 if invoked; wrapper entry and guards unverified',
              'environment': 'explicit environment parameter; host binding and identity unverified',
              'names': [], 'decisions': [], 'failure': None,
              'decoded_cfg': cfg, 'reached_instructions': [], 'excluded_instructions': []}
    visited = set()
    budget = [0]
    try:
        if len(program.prototypes) != 1:
            raise CannotReconstruct('multiple prototypes/closures not yet supported')
        proto = program.prototypes[0]
        if proto.header[0] or proto.children or proto.upvalues:
            raise CannotReconstruct('parameters, child functions, or captures not yet supported')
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
        # Stable identifiers across separately analysed branches enable safe
        # factoring without relying on printed VM register or PC names.
        copies = {}
        calls = {ins.pc: i + 1 for i, ins in enumerate(x for x in code if x.canonical == 93 and x.b == 2)}
        report['names'] = [{'name': 'environment', 'reason': 'explicit parameter for unknown environment', 'confidence': 'LOW'}]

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

        def run(pc, regs, active, declarations, depth):
            if depth > 32:
                raise CannotReconstruct('branch nesting limit', pc)
            out = []
            while True:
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
                        copies.setdefault(pc, len(copies) + 1)
                        name = 'text_value' + ('' if copies[pc] == 1 else '_' + str(copies[pc]))
                        out.append(Local(name, val.source))
                        report['names'].append({'name': name, 'instruction': pc, 'confidence': 'LOW',
                                                'reason': 'inferred from copied string constant; original name unknown'})
                        val = Value('local', name)
                    put(regs, a, val, pc)
                elif op == 6:
                    ensure_no_lookup(regs, pc)
                    keyval = const(ins.k, pc)
                    # A literal string key is known, but the environment itself
                    # is a parameter, never silently rebound to host globals.
                    if not isinstance(keyval.constant, bytes):
                        raise CannotReconstruct('non-string environment key', pc)
                    try:
                        field = keyval.constant.decode('ascii')
                    except UnicodeDecodeError:
                        field = ''
                    if field.isidentifier() and field not in KEYWORDS:
                        expression = 'environment.' + field
                    else:
                        expression = 'environment[' + keyval.source + ']'
                    put(regs, a, Value('lookup', expression), pc)
                elif op == 93 and b in (1, 2):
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
                    else:
                        if ('call', pc) in declarations:
                            raise CannotReconstruct('repeated call result declaration in cyclic path', pc)
                        declarations = declarations | {('call', pc)}
                        name = 'call_result' + ('' if calls[pc] == 1 else '_' + str(calls[pc]))
                        out.append(Local(name, expression))
                        put(regs, a, Value('local', name), pc)
                elif op in (33, 111):
                    ensure_no_lookup(regs, pc)
                    dest = ins.jump_target if op == 33 else states.get(ins.s)
                    if dest is None:
                        raise CannotReconstruct('unknown jump or state target', pc)
                    pc = dest
                    continue
                elif op in (40, 41, 42, 43):
                    ensure_no_lookup(regs, pc)
                    left = get(regs, a, pc)
                    if op in (42, 43):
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
                    return out + _join(condition, yes, no)
                elif op == 96 or (op == 53 and b == 1):
                    ensure_no_lookup(regs, pc)
                    return out + [Return()]
                else:
                    raise CannotReconstruct('unsupported reachable operation %s' % op, pc)
                pc += 1

        body = run(1, {}, set(), set(), 0)
        if body and isinstance(body[-1], Return): body.pop()
        lines = ['return function(environment)'] + _emit(body, 1) + ['end']
        output = '\n'.join(lines) + '\n'
        if len(output.encode('utf8')) > MAX_OUTPUT:
            raise CannotReconstruct('source output size limit')
        validate_control_flow(_checked_parse(output), target)
        report['status'] = 'partial_model_reconstructed'
        report['decisions'].extend([
            'specialized literal dispatcher states on each explored path; retained symbolic branches',
            'emitted effectful environment lookups and calls in decoded order',
            'factored only structurally identical branch suffixes',
            'unknown instructions outside explored paths retained in diagnostic and CFG report, not classified as decoys'])
    except (CannotReconstruct, Unsupported) as exc:
        output = None
        report['failure'] = {'reason': str(exc), 'instruction': getattr(exc, 'pc', None)}
    report['reached_instructions'] = sorted(visited)
    if len(program.prototypes) == 1:
        report['excluded_instructions'] = [ins.pc for ins in program.prototypes[0].instructions if ins.pc not in visited]
    return output, report
