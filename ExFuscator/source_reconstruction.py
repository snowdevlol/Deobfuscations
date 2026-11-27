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
from vm_instructions import _JUMPS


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
class Write:
    target: str
    expression: str


@dataclass(frozen=True)
class Hypothesis:
    pc: int
    opcode: int
    register: int
    assumed_nil: bool


@dataclass(frozen=True)
class Return:
    expression: str = None


@dataclass(frozen=True)
class NumericFor:
    variable: str      # internal variable, assigned after the bound is read
    start: str
    limit: str
    step: str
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
        self.prototype = 0


def _emit(statements, level=0):
    lines = []
    indent = '    ' * level
    for stmt in statements:
        if isinstance(stmt, Local):
            lines.append(indent + 'local ' + stmt.name + ' = ' + stmt.expression)
        elif isinstance(stmt, Call):
            lines.append(indent + stmt.expression)
        elif isinstance(stmt, Write):
            # A parenthesized lvalue after a call can be parsed as an extra
            # call argument in Lua unless separated explicitly.
            lines.append(indent + ';' + stmt.target + ' = ' + stmt.expression)
        elif isinstance(stmt, Hypothesis):
            lines.append(indent + '-- HYPOTHESIS ONLY: pc %d opcode %d assumed same-register copy on r%d; dispatch and effects unverified.' % (stmt.pc, stmt.opcode, stmt.register))
            if stmt.assumed_nil:
                lines.append(indent + '-- HYPOTHESIS ONLY: r%d assumed initially nil in a fresh VM frame.' % stmt.register)
        elif isinstance(stmt, Return):
            lines.append(indent + ('return' if stmt.expression is None else 'return ' + stmt.expression))
        elif isinstance(stmt, NumericFor):
            # The step is evaluated once, before the first comparison, so its
            # expression is named here rather than repeated in the loop header.
            lines.append(indent + 'for ' + stmt.variable + ' = ' + stmt.start + ', ' + stmt.limit
                         + ', ' + stmt.step + ' do')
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


def _inline_return_temporaries(statements):
    """Inline a generated scalar temporary used only by the adjacent return.

    Keep parentheses even around calls: the decoded return has exactly one
    value, while ``return f()`` would return every value. No operation is moved
    across another statement, and all earlier effects are retained.
    """
    result = []
    count = 0
    for stmt in statements:
        if isinstance(stmt, Branch):
            yes, yc = _inline_return_temporaries(stmt.yes)
            no, nc = _inline_return_temporaries(stmt.no)
            stmt = Branch(stmt.condition, tuple(yes), tuple(no))
            count += yc + nc
        if (isinstance(stmt, Return) and result and isinstance(result[-1], Local)
                and result[-1].name == stmt.expression
                and (result[-1].name.startswith(('arithmetic_', 'concat_', 'division_'))
                     or result[-1].name == 'call_result' or result[-1].name.startswith('call_result_'))):
            local = result.pop()
            stmt = Return('(' + local.expression + ')')
            count += 1
        result.append(stmt)
    return result, count


def _join(condition, yes, no):
    # Hoist only a *structurally identical* statement suffix. The condition
    # still executes first, including any previous call or environment lookup.
    tail = []
    # A hoisted suffix must not refer to locals whose scope is an arm. Avoid
    # factoring altogether when either arm declares locals (including nested
    # branches); this is deliberately stricter than a free-variable analysis.
    def declares(items):
        return any(isinstance(x, (Local, NumericFor)) or (isinstance(x, Branch) and
                   (declares(x.yes) or declares(x.no))) for x in items)
    if declares(yes) or declares(no):
        return [Branch(condition, tuple(yes), tuple(no))]
    while yes and no and yes[-1] == no[-1]:
        tail.append(yes.pop())
        no.pop()
    return [Branch(condition, tuple(yes), tuple(no)), *reversed(tail)]


def _closure_target(program, parent, slot):
    """Resolve a CLOSURE slot using decoded parent metadata only."""
    if not isinstance(slot, int) or not 1 <= slot <= len(parent.children):
        raise CannotReconstruct('closure slot is outside decoded child metadata')
    child = parent.children[slot - 1] - 1
    if not 0 <= child < len(program.prototypes):
        raise CannotReconstruct('closure child prototype is outside the decoded program')
    return child


def _simple_closure(program, parent, slot, pool):
    """Render a bounded leaf under the decoded model, without executing it.

    Parameter placement follows the lifter (regbase + 1, ...). This does not
    establish the input wrapper, dispatch, or original bindings. Concat is
    emitted at its own instruction rather than deferred.
    """
    child_index = _closure_target(program, parent, slot)
    child = program.prototypes[child_index]
    # Child metadata can include unused decoy slots. Since this leaf matcher
    # rejects CLOSURE instructions, unused child slots are never instantiated.
    if child.upvalues:
        raise CannotReconstruct('closure captures are not proven safe')
    params, regbase = child.header[0], child.header[2]
    if (type(params) is not int or not 0 <= params <= 32 or type(regbase) is not int
            or not 0 <= regbase <= 255 or regbase + params > 255):
        raise CannotReconstruct('closure parameter layout is outside reconstruction limits')
    code = child.instructions
    if not code or len(code) > 100 or any(ins.pc != i + 1 for i, ins in enumerate(code)):
        raise CannotReconstruct('closure prototype instruction count or positions are invalid')
    args = ['arg%d' % (i + 1) for i in range(params)]
    regs = {regbase + i + 1: name for i, name in enumerate(args)}
    statements = []

    def get(reg, ins):
        if type(reg) is not int or not 0 <= reg <= 512 or reg not in regs:
            raise CannotReconstruct('closure reads unknown register %s (prototype %d)' % (reg, child_index), ins.pc)
        return regs[reg]

    def put(reg, value, ins):
        if type(reg) is not int or not 0 <= reg <= 512:
            raise CannotReconstruct('closure register index is invalid (prototype %d)' % child_index, ins.pc)
        regs[reg] = value

    for ins in code:
        if ins.canonical == 5:
            if not 1 <= ins.k <= len(child.constants):
                raise CannotReconstruct('closure constant index is invalid', ins.pc)
            raw = child.constants[ins.k - 1]
            literal = _literal(raw, pool)
            if literal is None:
                raise CannotReconstruct('closure constant value is unsupported', ins.pc)
            put(ins.a, literal, ins)
        elif ins.canonical == 0:
            put(ins.a, get(ins.b, ins), ins)
        elif ins.canonical in (1, 2, 3, 4):
            # nil/true/false and a small immediate integer. These writes are
            # pure: unlike arithmetic or indexing they cannot call a
            # metamethod, so emitting them does not hide an effect.
            if ins.canonical == 4 and (type(ins.s) is not int or abs(ins.s) > 2**31 - 1):
                raise CannotReconstruct('closure integer immediate is invalid', ins.pc)
            put(ins.a, ('nil', 'true', 'false')[ins.canonical - 1] if ins.canonical != 4
                else str(ins.s), ins)
        elif ins.canonical in (17, 104, 105, 106):
            if ins.canonical == 17:
                if not 0 <= ins.b <= ins.c <= 255 or ins.c - ins.b > 32:
                    raise CannotReconstruct('closure concatenation range is invalid', ins.pc)
                operands = [get(i, ins) for i in range(ins.b, ins.c + 1)]
            elif ins.canonical == 104:
                operands = [get(ins.b, ins), get(ins.c, ins)]
            elif ins.canonical == 105:
                operands = [get(ins.b + i, ins) for i in range(3)]
            else:
                if not 1 <= ins.k <= len(child.constants):
                    raise CannotReconstruct('closure constant index is invalid', ins.pc)
                literal = _literal(child.constants[ins.k - 1], pool)
                if literal is None:
                    raise CannotReconstruct('closure constant value is unsupported', ins.pc)
                operands = [get(ins.b, ins), literal]
            if ins.canonical == 105:
                # CONCAT3 is emitted as a Lua expression, so unlike the
                # CONCAT loop its operators associate to the right.
                expression = '(' + operands[0] + ' .. (' + operands[1] + ' .. ' + operands[2] + '))'
            else:
                expression = operands[0]
                for operand in operands[1:]:
                    expression = '(' + expression + ' .. ' + operand + ')'
            # Concat may throw or invoke a metamethod: emit once in order,
            # even when the destination is later overwritten or not read.
            name = 'concat_%d' % ins.pc
            statements.append('local ' + name + ' = ' + expression)
            put(ins.a, name, ins)
        elif ins.canonical in (112, 113):
            # Fused table read plus a second read/arithmetic operation. Emit
            # both effects separately; either can call a metamethod or throw.
            if ins.canonical == 113 and (type(ins.s) is not int or not 1 <= ins.s <= 9):
                raise CannotReconstruct('closure TADDK selector is invalid', ins.pc)
            literals = []
            for index in (ins.b, ins.k):
                if type(index) is not int or not 1 <= index <= len(child.constants):
                    raise CannotReconstruct('closure constant index is invalid', ins.pc)
                literal = _literal(child.constants[index - 1], pool)
                if literal is None:
                    raise CannotReconstruct('closure constant value is unsupported', ins.pc)
                literals.append(literal)
            first, second = 'field_%d_first' % ins.pc, 'field_%d_second' % ins.pc
            statements.append('local ' + first + ' = (' + get(ins.c, ins) + ')[' + literals[0] + ']')
            if ins.canonical == 112:
                expr = '(' + first + ')[' + literals[1] + ']'
            else:
                operator = ('+', '-', '*', '/', '%', '^', '-', '/', '^')[ins.s - 1]
                left, right = (literals[1], first) if ins.s >= 7 else (first, literals[1])
                expr = '((' + left + ') ' + operator + ' (' + right + '))'
            statements.append('local ' + second + ' = ' + expr)
            put(ins.a, second, ins)
        elif ins.canonical == 77:
            if type(ins.s) is not int or not 1 <= ins.s <= 36:
                raise CannotReconstruct('closure KARITH selector is invalid', ins.pc)
            operands = []
            for index in (ins.b, ins.k):
                if type(index) is not int or not 1 <= index <= len(child.constants):
                    raise CannotReconstruct('closure constant index is invalid', ins.pc)
                literal = _literal(child.constants[index - 1], pool)
                if literal is None:
                    raise CannotReconstruct('closure constant value is unsupported', ins.pc)
                operands.append(literal)
            first, second = divmod(ins.s - 1, 6)
            ops = ('+', '-', '*', '/', '%', '^')
            # Preserve two distinct operations, including errors/metamethods,
            # and make exponent precedence explicit for all operands.
            initial = get(ins.c, ins)
            n1, n2 = 'arithmetic_%d_first' % ins.pc, 'arithmetic_%d_second' % ins.pc
            statements.append('local ' + n1 + ' = ((' + initial + ') ' + ops[first] + ' (' + operands[0] + '))')
            statements.append('local ' + n2 + ' = ((' + n1 + ') ' + ops[second] + ' (' + operands[1] + '))')
            put(ins.a, n2, ins)
        elif ins.canonical in (*range(18, 30), *range(79, 85)):
            opcode = ins.canonical
            left = get(ins.b, ins)
            if 24 <= opcode <= 29 or 79 <= opcode <= 81:
                if not 1 <= ins.k <= len(child.constants):
                    raise CannotReconstruct('closure constant index is invalid', ins.pc)
                literal = _literal(child.constants[ins.k - 1], pool)
                if literal is None:
                    raise CannotReconstruct('closure constant value is unsupported', ins.pc)
                if opcode >= 79:
                    left, right = literal, left
                    opcode = {79: 19, 80: 21, 81: 23}[opcode]
                else:
                    right = literal
                    opcode -= 6
            elif 82 <= opcode <= 84:
                if type(ins.s) is not int or abs(ins.s) > 2**53:
                    raise CannotReconstruct('closure immediate arithmetic operand is invalid', ins.pc)
                right = str(ins.s)
                opcode = {82: 18, 83: 19, 84: 20}[opcode]
            else:
                right = get(ins.c, ins)
            op = {18: '+', 19: '-', 20: '*', 21: '/', 22: '%', 23: '^'}[opcode]
            if opcode == 23:
                left, right = '(' + left + ')', '(' + right + ')'
            name = 'arithmetic_%d' % ins.pc
            # Unknown parameters can invoke metamethods: always evaluate in
            # decoded order even if the destination is overwritten later.
            statements.append('local ' + name + ' = (' + left + ' ' + op + ' ' + right + ')')
            put(ins.a, name, ins)
        elif ins.canonical == 97:
            returned = get(ins.a, ins)
            # The last emitted concat/arithmetic is already a single-value expression.
            # Inline it only at the immediate return, after all other emitted
            # effects and with no captures in this leaf. Keep every earlier or
            # overwritten concat: it can call a metamethod or throw.
            prefix = 'local ' + returned + ' = '
            if returned.startswith(('concat_', 'arithmetic_')) and statements and statements[-1].startswith(prefix):
                expression = statements.pop()[len(prefix):]
                statements.append('return ' + expression)
            else:
                statements.append('return ' + returned)
            return 'function(' + ', '.join(args) + ') ' + '; '.join(statements) + ' end', child_index, ins.pc, 1
        elif ins.canonical == 96:
            return 'function(' + ', '.join(args) + ') ' + '; '.join(statements) + ' end', child_index, ins.pc, 0
        else:
            raise CannotReconstruct('closure contains unsupported operation %s (prototype %d)' % (ins.canonical, child_index), ins.pc)
    raise CannotReconstruct('closure has no decoded return')


def reconstruct_program(program, target='luau', *, cfg=None, hypothesis_pc=None):
    """Return (source-or-None, report). Never substitutes unknown operations.

    Supported subset: an entry frame without parameters/captures plus bounded,
    straight-line leaf closures without captures; literal, copy and concat
    operations, fixed-arity calls, limited known-arity packed calls, ordered
    addition/subtraction/multiplication/division, jumps, limited literal
    branches, fused table reads and writes, literal table allocation and the
    paired-write instructions, each emitted in decoded VM order. Straight-line paths
    specialize known VM state; symbolic branches retain both arms. Reject loops,
    unknown operations, ambiguous lookup timing and unmodelled effects.
    """
    if target not in ('lua51', 'lua52', 'lua53', 'lua54', 'luau'):
        raise Unsupported('unknown output target')
    cfg = analyze(program) if cfg is None else cfg
    report = {'schema': 'exfuscator-source-1', 'target': target,
              'status': 'unavailable', 'equivalence': 'not established',
              'entry': 'prototype 0 if invoked; wrapper entry and guards unverified',
              'environment': 'explicit environment parameter; host binding and identity unverified',
              'names': [], 'decisions': [], 'failure': None,
              'prototypes': [{'index': i, 'parameters': p.header[0],
                             'upvalues': list(p.upvalues), 'children': list(p.children),
                             'instructions': len(p.instructions)}
                            for i, p in enumerate(program.prototypes)],
              'decoded_cfg': cfg, 'reached_instructions': [], 'excluded_instructions': []}
    visited = set()
    visited_children = set()
    budget = [0]
    uses_resolver = [False]
    hypothesis_used = []
    if hypothesis_pc is not None and (type(hypothesis_pc) is not int or hypothesis_pc < 1):
        raise ValueError('invalid hypothesis instruction')
    # Snapshot only the unconditional entry-path statements; a symbolic branch
    # may fail in either arm, so never present one arm as an executed prefix.
    prefix = {'body': (), 'pc': None}
    try:
        if not program.prototypes:
            raise CannotReconstruct('decoded program has no prototype entry')
        proto = program.prototypes[0]
        if proto.header[0] or proto.upvalues:
            raise CannotReconstruct('entry parameters or captures are not yet supported')
        # Do not reject captures in every decoded prototype globally: only a
        # reached CLOSURE can bind a child. _simple_closure validates the leaf,
        # rejects captures and rejects any instruction that creates a closure.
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

        def run(pc, regs, active, declarations, depth, stop=None):
            if depth > 32:
                raise CannotReconstruct('branch nesting limit', pc)
            out = []
            while True:
                if stop is not None and pc == stop:
                    # A caller-supplied boundary (an enclosing loop's header)
                    # ends this walk instead of falling through into it.
                    return out, regs
                budget[0] += 1
                if budget[0] > 4000:
                    raise CannotReconstruct('symbolic control-flow budget exceeded', pc)
                if not isinstance(pc, int) or isinstance(pc, bool) or not 1 <= pc <= len(code):
                    raise CannotReconstruct('invalid or fallthrough control edge', pc)
                key = (pc, tuple(sorted(regs.items())))
                if key in active:
                    raise CannotReconstruct('cyclic control flow not yet structured', pc)
                active = active | {key}
                if depth == 0:
                    prefix['body'], prefix['pc'] = tuple(out), pc
                visited.add(pc)
                ins = code[pc - 1]
                op, a, b = ins.canonical, ins.a, ins.b
                if hypothesis_pc == pc and op >= 114:
                    # This is never a proof or a rewrite of the diagnostic. A
                    # separate guarded preview explores exactly one hypothesis.
                    evidence = getattr(program, 'guarded_handler_evidence', None) or {}
                    rows = [row for row in evidence.get('nop_checks', [])
                            if row.get('prototype') == 0 and row.get('instruction') == pc and row.get('opid') == ins.opid]
                    obs = rows[0].get('conditional_copy_observation') if len(rows) == 1 else None
                    reg = obs.get('register') if isinstance(obs, dict) else None
                    if (hypothesis_used or not isinstance(obs, dict) or obs.get('conditional_candidate') != 'same-register copy'
                            or type(reg) is not int or not 1 <= reg <= proto.header[4] or reg not in (ins.a, ins.b, ins.c)
                            or type(obs.get('guard_left')) is not int or type(obs.get('guard_right')) is not int
                            or obs['guard_left'] == obs['guard_right']):
                        raise CannotReconstruct('unsupported handler hypothesis', pc)
                    ensure_no_lookup(regs, pc)
                    if reg in regs and regs[reg].kind == 'packed':
                        raise CannotReconstruct('hypothesized register is packed', pc)
                    assumed_nil = reg not in regs
                    if assumed_nil:
                        regs[reg] = Value('constant', 'nil', None)
                    out.append(Hypothesis(pc, op, reg, assumed_nil))
                    hypothesis_used.append({'instruction': pc, 'canonical': op, 'opid': ins.opid,
                                            'register': reg, 'assumed_initial_nil': assumed_nil})
                elif op in (1, 2, 3, 4, 5):
                    if op == 5:
                        val = const(ins.k, pc)
                    elif op == 4:
                        if type(ins.s) is not int:
                            raise CannotReconstruct('integer immediate is not an integer', pc)
                        val = Value('constant', str(ins.s), ins.s)
                    else:
                        val = (Value('constant', 'nil', None), Value('constant', 'true', True),
                               Value('constant', 'false', False))[op - 1]
                    put(regs, a, val, pc)
                elif op == 0:
                    val = get(regs, b, pc)
                    if val.kind == 'lookup':
                        # A copied global must be evaluated only once, including
                        # a self-copy: __index may have effects or return a new
                        # object on every read. Only bind the unique pending read.
                        pending = [(r, v) for r, v in regs.items() if v.kind == 'lookup']
                        if len(pending) != 1 or pending[0][0] != b:
                            raise CannotReconstruct('copy of environment lookup has ambiguous effects', pc)
                        if ('copy_lookup', pc) in declarations:
                            raise CannotReconstruct('repeated lookup copy in cyclic path', pc)
                        declarations = declarations | {('copy_lookup', pc)}
                        name = 'environment_value_%d' % pc
                        out.append(Local(name, val.source))
                        val = Value('bound_lookup', name)
                        regs[b] = val
                    if a == b:
                        pc += 1
                        continue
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
                elif op in (10, 11, 107):
                    # Emit the lookup at its original point: __index can have
                    # side effects or raise even if the result is overwritten.
                    base = get(regs, b, pc)
                    pending = [(r, v) for r, v in regs.items() if v.kind == 'lookup']
                    if pending and (len(pending) != 1 or pending[0][0] != b):
                        raise CannotReconstruct('ambiguous table lookup ordering', pc)
                    if base.kind == 'packed':
                        raise CannotReconstruct('table lookup base is not scalar', pc)
                    if base.kind == 'lookup':
                        name = 'environment_value_%d' % pc
                        out.append(Local(name, base.source))
                        base = Value('local', name)
                        regs[b] = base
                    if op == 10:
                        keyval = get(regs, ins.c, pc)
                        if keyval.kind in ('lookup', 'packed'):
                            raise CannotReconstruct('table lookup key is not scalar', pc)
                    elif op == 107:
                        if type(ins.s) is not int or abs(ins.s) > 2**53:
                            raise CannotReconstruct('integer table key is outside exact range', pc)
                        keyval = Value('constant', str(ins.s), ins.s)
                    else:
                        keyval = const(ins.k, pc)
                    if ('field', pc) in declarations:
                        raise CannotReconstruct('repeated table lookup in cyclic path', pc)
                    declarations = declarations | {('field', pc)}
                    name = 'field_%d' % pc
                    out.append(Local(name, base.source + '[' + keyval.source + ']'))
                    put(regs, a, Value('local', name), pc)
                    report['decisions'].append('emitted table lookup in decoded order at PC %d' % pc)
                elif op in (12, 13, 108):
                    # Table writes may call __newindex or throw; retain every write
                    # in order, even if the value is later overwritten.
                    ensure_no_lookup(regs, pc)
                    base, value = get(regs, b, pc), get(regs, a, pc)
                    if base.kind in ('lookup', 'packed') or value.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('table write operand is not scalar', pc)
                    if op == 12:
                        keyval = get(regs, ins.c, pc)
                        if keyval.kind in ('lookup', 'packed'):
                            raise CannotReconstruct('table write key is not scalar', pc)
                    elif op == 108:
                        if type(ins.s) is not int or abs(ins.s) > 2**53:
                            raise CannotReconstruct('integer table key is outside exact range', pc)
                        keyval = Value('constant', str(ins.s), ins.s)
                    else:
                        keyval = const(ins.k, pc)
                    out.append(Write('(' + base.source + ')[' + keyval.source + ']', value.source))
                    report['decisions'].append('emitted table write in decoded order at PC %d' % pc)
                elif op == 60:
                    # Numeric FOR. The VM stores start, limit and step in
                    # R(a), R(a+1), R(a+2) and the visible counter in R(a+3).
                    # FORPREP jumps to the loop's FORLOOP, whose jump exits.
                    # Only a single-entry region whose exit is the very next
                    # instruction after the body is reconstructed here.
                    if type(ins.jump_target) is not int:
                        raise CannotReconstruct('numeric for has no exit edge', pc)
                    end_pc = ins.jump_target
                    if not 1 <= end_pc <= len(code):
                        raise CannotReconstruct('numeric for exit is outside the prototype', pc)
                    back = code[end_pc - 1] if end_pc - 1 < len(code) else None
                    if back is None or back.canonical != 61 or back.a != a:
                        raise CannotReconstruct('numeric for has no matching FORLOOP', pc)
                    if type(back.jump_target) is not int:
                        raise CannotReconstruct('numeric for loop has no exit edge', pc)
                    resume = back.jump_target
                    if resume != end_pc + 1:
                        raise CannotReconstruct('numeric for exit is not the next instruction', pc)
                    if end_pc <= pc + 1:
                        raise CannotReconstruct('numeric for body is empty', pc)
                    # A second entry into the body (or the FORLOOP) would make
                    # the loop header's values depend on that edge; refuse it.
                    for other in code:
                        if other.pc == pc or not isinstance(other.jump_target, int):
                            continue
                        if other.canonical in _JUMPS and pc + 1 <= other.jump_target <= end_pc:
                            raise CannotReconstruct('numeric for body has another entry', pc)
                        if other.pc == end_pc:
                            continue
                    ensure_no_lookup(regs, pc)
                    start_v, limit_v, step_v = get(regs, a, pc), get(regs, a + 1, pc), get(regs, a + 2, pc)
                    for label, val in (('start', start_v), ('limit', limit_v), ('step', step_v)):
                        if val.kind in ('lookup', 'packed'):
                            raise CannotReconstruct('numeric for %s is not a scalar' % label, pc)
                        if val.kind == 'constant' and val.constant is None:
                            raise CannotReconstruct('numeric for %s is nil' % label, pc)
                    if ('numeric_for', pc) in declarations:
                        raise CannotReconstruct('repeated numeric for in cyclic path', pc)
                    declarations = declarations | {('numeric_for', pc)}
                    # The limit is read once, before the loop starts; a step of
                    # zero raises at the header. Neither can be reordered past
                    # the body, so both stay as expressions in the header.
                    variable = 'counter_%d' % pc
                    inner = dict(regs)
                    step_name = 'step_%d' % pc
                    out.append(Local(step_name, step_v.source))
                    inner[a + 2] = Value('local', step_name)
                    inner[a + 3] = Value('local', variable)
                    body, _ = run(pc + 1, inner, active, declarations, depth + 1, stop=end_pc)
                    if body and isinstance(body[-1], Return):
                        raise CannotReconstruct('numeric for body returns before the loop exit', pc)
                    # R(a+3) after the loop holds the last written counter, or
                    # nothing when the loop never ran; keep it symbolic-free.
                    put(regs, a + 3, Value('loop_counter', variable), pc)
                    put(regs, a, Value('loop_counter', variable), pc)
                    report['decisions'].append('reconstructed single-entry numeric for at PC %d' % pc)
                    out.append(NumericFor(variable, start_v.source, limit_v.source, step_name, tuple(body)))
                    pc = resume
                    continue
                elif op == 14:
                    # Preserve each allocation and identity, including when the
                    # register is later overwritten or copied. A fresh local
                    # keeps aliases referring to the same table.
                    ensure_no_lookup(regs, pc)
                    if ('table', pc) in declarations:
                        raise CannotReconstruct('repeated table allocation in cyclic path', pc)
                    declarations = declarations | {('table', pc)}
                    name = 'table_%d' % pc
                    out.append(Local(name, '{}'))
                    put(regs, a, Value('local', name), pc)
                    report['decisions'].append('emitted table allocation in decoded order at PC %d' % pc)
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
                elif op == 64:
                    # GETGF uses the VM's resolver, which is not necessarily
                    # the host's environment indexing. Keep it explicit rather
                    # than silently substituting environment[global_name].
                    ensure_no_lookup(regs, pc)
                    global_key, field_key = const(ins.k, pc), const(ins.b, pc)
                    if not isinstance(global_key.constant, bytes) or not isinstance(field_key.constant, bytes):
                        raise CannotReconstruct('GETGF keys are not strings', pc)
                    if ('getgf', pc) in declarations:
                        raise CannotReconstruct('repeated global field lookup in cyclic path', pc)
                    declarations = declarations | {('getgf', pc)}
                    base_name, field_name = 'resolved_global_%d' % pc, 'global_field_%d' % pc
                    out.append(Local(base_name, 'resolve_global(' + global_key.source + ')'))
                    out.append(Local(field_name, base_name + '[' + field_key.source + ']'))
                    put(regs, a, Value('local', field_name), pc)
                    uses_resolver[0] = True
                    report['environment'] = 'explicit environment and caller-provided global resolver; actual wrapper binding and frame effects unverified'
                    report['decisions'].append('GETGF modeled with explicit unresolved resolver at PC %d' % pc)
                elif op == 68 and ins.c == 0 and 1 <= ins.s <= 33:
                    # GCALL combines resolver, field lookup and a fixed-arity
                    # call. Only collapse its packed result when a single-value
                    # SPILL is immediately next and has no independent entry.
                    if (pc >= len(code) or code[pc].canonical != 57 or code[pc].a != a or code[pc].b != 1 or
                        any(i.jump_target == pc + 1 for i in code) or
                        any(dest == pc + 1 for _, dest in proto.flat)):
                        raise CannotReconstruct('GCALL packed result is not safely consumed', pc)
                    ensure_no_lookup(regs, pc)
                    global_key, field_key = const(ins.k, pc), const(ins.b, pc)
                    args = [get(regs, i, pc) for i in range(a + 1, a + ins.s)]
                    if (not isinstance(global_key.constant, bytes) or not isinstance(field_key.constant, bytes) or
                        any(v.kind in ('lookup', 'packed') for v in args)):
                        raise CannotReconstruct('GCALL keys or arguments are not supported', pc)
                    if ('gcall', pc) in declarations:
                        raise CannotReconstruct('repeated GCALL declaration in cyclic path', pc)
                    declarations = declarations | {('gcall', pc)}
                    base_name, field_name, result = 'resolved_global_%d' % pc, 'global_field_%d' % pc, 'call_result_%d' % pc
                    out.append(Local(base_name, 'resolve_global(' + global_key.source + ')'))
                    out.append(Local(field_name, base_name + '[' + field_key.source + ']'))
                    out.append(Local(result, field_name + '(' + ', '.join(v.source for v in args) + ')'))
                    put(regs, a, Value('local', result), pc)
                    uses_resolver[0] = True
                    report['environment'] = 'explicit environment and caller-provided global resolver; actual wrapper binding and frame effects unverified'
                    visited.add(pc + 1)
                    report['decisions'].append('fused GCALL and one-value SPILL with explicit unresolved resolver at PC %d' % pc)
                    pc += 1
                elif op == 65 and ins.c == 0 and ins.s >= 2:
                    # Recognize only a packed SCALL immediately consumed as
                    # exactly one value. A jump/state entry into SPILL would
                    # invalidate the fusion. This follows the decoded model;
                    # dispatch and the global resolver remain unverified.
                    if pc >= len(code) or not 2 <= ins.s <= 33 or b != a + 1:
                        raise CannotReconstruct('unsupported SCALL register layout or arity', pc)
                    spill = code[pc]
                    if (spill.canonical != 57 or spill.a != a or spill.b != 1 or
                        any(i.jump_target == pc + 1 for i in code) or
                        any(dest == pc + 1 for _, dest in proto.flat)):
                        raise CannotReconstruct('SCALL packed result is not safely consumed', pc)
                    obj = get(regs, b, pc)
                    args = [get(regs, i, pc) for i in range(a + 2, a + ins.s)]
                    if obj.kind == 'packed' or any(v.kind in ('lookup', 'packed') for v in args):
                        raise CannotReconstruct('SCALL object or arguments are not scalar', pc)
                    pending = [(r, v) for r, v in regs.items() if v.kind == 'lookup']
                    if pending and (len(pending) != 1 or pending[0][0] != b):
                        raise CannotReconstruct('ambiguous SCALL environment lookup ordering', pc)
                    keyval = const(ins.k, pc)
                    if not isinstance(keyval.constant, bytes):
                        raise CannotReconstruct('SCALL method key is not a string', pc)
                    if ('scall', pc) in declarations:
                        raise CannotReconstruct('repeated SCALL declaration in cyclic path', pc)
                    declarations = declarations | {('scall', pc)}
                    if obj.kind == 'lookup':
                        name = 'environment_value_%d' % pc
                        out.append(Local(name, obj.source))
                        obj = Value('local', name)
                        regs[b] = obj
                    method = 'method_%d' % pc
                    result = 'call_result_%d' % pc
                    out.append(Local(method, obj.source + '[' + keyval.source + ']'))
                    out.append(Local(result, method + '(' + ', '.join([obj.source] + [v.source for v in args]) + ')'))
                    put(regs, a, Value('local', result), pc)
                    visited.add(pc + 1)
                    report['decisions'].append('fused SCALL and one-value SPILL at PC %d; global resolver remains unverified' % pc)
                    pc += 1
                elif op == 58:
                    ensure_no_lookup(regs, pc)
                    try:
                        expression, child_index, last_pc, arity = _simple_closure(program, proto, ins.k, program.pool)
                    except CannotReconstruct as exc:
                        # Child instruction PCs belong to the child. Metadata
                        # failures without a child PC occur at this CLOSURE in
                        # the parent, not at an unknown program location.
                        if exc.pc is not None:
                            exc.prototype = _closure_target(program, proto, ins.k)
                        else:
                            exc.pc = pc
                        raise
                    if ('closure', pc) in declarations:
                        raise CannotReconstruct('repeated closure declaration in cyclic path', pc)
                    declarations = declarations | {('closure', pc)}
                    name = 'closure_%d' % pc
                    out.append(Local(name, expression))
                    put(regs, a, Value('function', name, arity), pc)
                    visited_children.update((child_index, child_pc) for child_pc in range(1, last_pc + 1))
                    report['decisions'].append('rendered capture-free leaf closure from decoded child metadata at PC %d' % pc)
                elif op in (93, 94, 95) and b == 0 and pc < len(code) and code[pc].canonical == 57 and code[pc].a == a and code[pc].b == 1:
                    # A one-result assignment matches the first packed result,
                    # only when no edge enters SPILL and no lookup is moved.
                    if (any(i.jump_target == pc + 1 for i in code) or
                            any(dest == pc + 1 for _, dest in proto.flat)):
                        raise CannotReconstruct('CALL packed result is not safely consumed', pc)
                    ensure_no_lookup(regs, pc)
                    func = get(regs, a, pc)
                    args = [get(regs, a + i, pc) for i in range(1, op - 91)]
                    if func.kind not in ('local', 'bound_lookup', 'function') or any(arg.kind in ('lookup', 'packed') for arg in args):
                        raise CannotReconstruct('CALL target or argument is not scalar', pc)
                    if ('call_spill', pc) in declarations:
                        raise CannotReconstruct('repeated CALL declaration in cyclic path', pc)
                    declarations = declarations | {('call_spill', pc)}
                    name = 'call_result_%d' % pc
                    out.append(Local(name, func.source + '(' + ', '.join(arg.source for arg in args) + ')'))
                    put(regs, a, Value('local', name), pc)
                    visited.add(pc + 1)
                    report['decisions'].append('fused fixed-arity CALL and one-value SPILL at PC %d' % pc)
                    pc += 1
                elif op == 93 and b == 0:
                    func, arg = get(regs, a, pc), get(regs, a + 1, pc)
                    if func.kind != 'function' or func.constant not in (0, 1) or arg.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('CALL1 packed results have unknown arity or arguments', pc)
                    # A pending global lookup happened before this call. Bind it
                    # before the closure executes (concat may invoke a metamethod).
                    pending = [(r, v) for r, v in regs.items() if v.kind == 'lookup']
                    if len(pending) > 1:
                        raise CannotReconstruct('ambiguous environment lookup ordering', pc)
                    if ('packed_call', pc) in declarations:
                        raise CannotReconstruct('repeated packed call declaration in cyclic path', pc)
                    declarations = declarations | {('packed_call', pc)}
                    for reg, value in pending:
                        lookup_name = 'environment_value_%d' % pc
                        out.append(Local(lookup_name, value.source))
                        regs[reg] = Value('bound_lookup', lookup_name)
                    expression = func.source + '(' + arg.source + ')'
                    if func.constant == 1:
                        name = 'packed_result_%d' % pc
                        out.append(Local(name, expression))
                        values = (name,)
                    else:
                        out.append(Call(expression))
                        values = ()
                    put(regs, a, Value('packed', '', values), pc)
                    report['decisions'].append('CALL1 packed arity derived from capture-free leaf at PC %d' % pc)
                elif op == 50 and ins.c == 1 and type(b) is int and 1 <= b <= 33 and a + b <= 512:
                    # CALL with a fixed argument count and a single discarded
                    # result. Both counts are fixed here, so the call needs no
                    # dynamic top. A packed argument list (b == 0) or a result
                    # list (c > 1) needs the dynamic top and stays refused.
                    func = get(regs, a, pc)
                    args = [get(regs, a + i, pc) for i in range(1, b)]
                    if func.kind not in ('lookup', 'bound_lookup', 'local', 'function'):
                        raise CannotReconstruct('unsupported call target', pc)
                    if any(v.kind in ('lookup', 'packed') for v in args):
                        raise CannotReconstruct('unsupported call argument', pc)
                    pending = [(r, v) for r, v in regs.items() if v.kind == 'lookup']
                    if pending and (len(pending) != 1 or pending[0][0] != a):
                        raise CannotReconstruct('ambiguous lookup ordering', pc)
                    if ('general_call', pc) in declarations:
                        raise CannotReconstruct('repeated general call in cyclic path', pc)
                    declarations = declarations | {('general_call', pc)}
                    if func.kind == 'lookup':
                        # __index runs once, before the call, not again later.
                        name = 'environment_value_%d' % pc
                        out.append(Local(name, func.source))
                        func = Value('bound_lookup', name)
                        regs[a] = func
                    out.append(Call(func.source + '(' + ', '.join(v.source for v in args) + ')'))
                    report['decisions'].append('emitted fixed-argument CALL with discarded result at PC %d' % pc)
                elif op == 51 and ins.c == 1:
                    func, packed = get(regs, a, pc), get(regs, a + b + 1, pc)
                    if not 0 <= b <= 32 or packed.kind != 'packed' or func.kind != 'bound_lookup':
                        raise CannotReconstruct('CALLM packed arguments or target are not proven', pc)
                    fixed = [get(regs, a + i, pc) for i in range(1, b + 1)]
                    if any(v.kind in ('lookup', 'packed') for v in fixed):
                        raise CannotReconstruct('CALLM fixed arguments are not proven', pc)
                    ensure_no_lookup(regs, pc)
                    out.append(Call(func.source + '(' + ', '.join([v.source for v in fixed] + list(packed.constant)) + ')'))
                    report['decisions'].append('CALLM consumed statically known packed arity at PC %d' % pc)
                elif op in (94, 95) and b in (1, 2):
                    # CALL2/CALL3 with zero or one fixed result. The VM leaves
                    # the function register unchanged for zero results; bind a
                    # deferred environment lookup before calling so a later read
                    # observes the same function, not a second __index lookup.
                    func = get(regs, a, pc)
                    args = [get(regs, a + i, pc) for i in range(1, op - 91)]
                    if func.kind not in ('lookup', 'bound_lookup', 'local', 'function') or any(v.kind in ('lookup', 'packed') for v in args):
                        raise CannotReconstruct('unsupported call target or argument', pc)
                    pending = [(r, v) for r, v in regs.items() if v.kind == 'lookup']
                    if pending and (len(pending) != 1 or pending[0][0] != a):
                        raise CannotReconstruct('ambiguous lookup ordering', pc)
                    if ('fixed_call', pc) in declarations:
                        raise CannotReconstruct('repeated fixed call in cyclic path', pc)
                    declarations = declarations | {('fixed_call', pc)}
                    if func.kind == 'lookup':
                        name = 'environment_value_%d' % pc
                        out.append(Local(name, func.source))
                        func = Value('bound_lookup', name)
                        regs[a] = func
                    expression = func.source + '(' + ', '.join(v.source for v in args) + ')'
                    if b == 1:
                        out.append(Call(expression))
                    else:
                        name = 'call_result_%d' % pc
                        out.append(Local(name, expression))
                        put(regs, a, Value('local', name), pc)
                    report['decisions'].append('emitted fixed-arity call with %d result(s) at PC %d' % (b - 1, pc))
                elif op == 93 and b in (1, 2):
                    func = get(regs, a, pc)
                    arg = get(regs, a + 1, pc)
                    if func.kind not in ('lookup', 'bound_lookup', 'local', 'function') or arg.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('unsupported call target or argument', pc)
                    pending = [(r, v) for r, v in regs.items() if v.kind == 'lookup']
                    if pending and (len(pending) != 1 or pending[0][0] != a):
                        raise CannotReconstruct('ambiguous lookup ordering', pc)
                    # For no results the VM keeps the original function register.
                    # Bind deferred lookup once so later reads cannot redo __index.
                    if b == 1 and func.kind == 'lookup':
                        if ('call_target', pc) in declarations:
                            raise CannotReconstruct('repeated call target declaration in cyclic path', pc)
                        declarations = declarations | {('call_target', pc)}
                        name = 'environment_value_%d' % pc
                        out.append(Local(name, func.source))
                        func = Value('bound_lookup', name)
                        regs[a] = func
                    expression = func.source + '(' + arg.source + ')'
                    if b == 1:
                        out.append(Call(expression))
                    else:
                        if ('call', pc) in declarations:
                            raise CannotReconstruct('repeated call result declaration in cyclic path', pc)
                        declarations = declarations | {('call', pc)}
                        name = 'call_result' + ('' if calls[pc] == 1 else '_' + str(calls[pc]))
                        out.append(Local(name, expression))
                        # The direct lookup has been evaluated by the emitted call.
                        if func.kind == 'lookup':
                            del regs[a]
                        put(regs, a, Value('local', name), pc)
                elif op in (17, 104, 105, 106):
                    # Concatenation can call metamethods or throw. Never fold,
                    # defer, or delete it even when the destination is dead.
                    ensure_no_lookup(regs, pc)
                    if op == 17:
                        if not 0 <= b <= ins.c <= 255 or ins.c - b > 32:
                            raise CannotReconstruct('concatenation range is invalid', pc)
                        operands = [get(regs, i, pc) for i in range(b, ins.c + 1)]
                    elif op == 104:
                        operands = [get(regs, b, pc), get(regs, ins.c, pc)]
                    elif op == 105:
                        operands = [get(regs, b + i, pc) for i in range(3)]
                    else:
                        operands = [get(regs, b, pc), const(ins.k, pc)]
                    if any(v.kind in ('lookup', 'packed') for v in operands):
                        raise CannotReconstruct('concatenation operand is not scalar', pc)
                    if ('concat', pc) in declarations:
                        raise CannotReconstruct('repeated concatenation declaration in cyclic path', pc)
                    declarations = declarations | {('concat', pc)}
                    if op == 105:
                        # CONCAT3 is a right-associative Lua expression; the
                        # CONCAT range instruction instead folds left in a loop.
                        expression = '(' + operands[0].source + ' .. (' + operands[1].source + ' .. ' + operands[2].source + '))'
                    else:
                        expression = operands[0].source
                        for operand in operands[1:]:
                            expression = '(' + expression + ' .. ' + operand.source + ')'
                    name = 'concat_%d' % pc
                    out.append(Local(name, expression))
                    put(regs, a, Value('local', name), pc)
                    report['decisions'].append('emitted concatenation in decoded order at PC %d' % pc)
                elif op in (112, 113):
                    # Follow the two component effects in VM order; table
                    # lookups and arithmetic can invoke metamethods or throw.
                    ensure_no_lookup(regs, pc)
                    if op == 113 and (type(ins.s) is not int or not 1 <= ins.s <= 9):
                        raise CannotReconstruct('TADDK selector is invalid', pc)
                    base, k1, k2 = get(regs, ins.c, pc), const(b, pc), const(ins.k, pc)
                    if base.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('fused table operand is not scalar', pc)
                    if ('fused_field', pc) in declarations:
                        raise CannotReconstruct('repeated fused table operation in cyclic path', pc)
                    declarations = declarations | {('fused_field', pc)}
                    first, second = 'field_%d_first' % pc, 'field_%d_second' % pc
                    out.append(Local(first, '(' + base.source + ')[' + k1.source + ']'))
                    if op == 112:
                        expression = '(' + first + ')[' + k2.source + ']'
                    else:
                        operator = ('+', '-', '*', '/', '%', '^', '-', '/', '^')[ins.s - 1]
                        left, right = (k2.source, first) if ins.s >= 7 else (first, k2.source)
                        expression = '(' + left + ') ' + operator + ' (' + right + ')'
                    out.append(Local(second, expression))
                    put(regs, a, Value('local', second), pc)
                    report['decisions'].append('emitted fused table operations in decoded order at PC %d' % pc)
                elif op == 77:
                    ensure_no_lookup(regs, pc)
                    if type(ins.s) is not int or not 1 <= ins.s <= 36:
                        raise CannotReconstruct('KARITH selector is invalid', pc)
                    initial, k1, k2 = get(regs, ins.c, pc), const(b, pc), const(ins.k, pc)
                    if initial.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('KARITH operand is not scalar', pc)
                    if ('karith', pc) in declarations:
                        raise CannotReconstruct('repeated KARITH declaration in cyclic path', pc)
                    declarations = declarations | {('karith', pc)}
                    first, second = divmod(ins.s - 1, 6)
                    ops = ('+', '-', '*', '/', '%', '^')
                    n1, n2 = 'arithmetic_%d_first' % pc, 'arithmetic_%d_second' % pc
                    out.append(Local(n1, '(' + initial.source + ') ' + ops[first] + ' (' + k1.source + ')'))
                    out.append(Local(n2, '(' + n1 + ') ' + ops[second] + ' (' + k2.source + ')'))
                    put(regs, a, Value('local', n2), pc)
                    report['decisions'].append('emitted both KARITH operations in decoded order at PC %d' % pc)
                elif op in (18, 19, 20, 22, 23, 24, 25, 26, 28, 29, 79, 81, 82, 83, 84):
                    # Emit in VM order, even if the result is overwritten.
                    # Reversed K variants put the constant on the left.
                    ensure_no_lookup(regs, pc)
                    left = get(regs, b, pc)
                    if op in (79, 81):
                        left, right = const(ins.k, pc), left
                        op = {79: 19, 81: 23}[op]
                    elif op in (82, 83, 84):
                        if type(ins.s) is not int or abs(ins.s) > 2**53:
                            raise CannotReconstruct('immediate arithmetic operand is invalid', pc)
                        right = Value('constant', str(ins.s), ins.s)
                        op = {82: 18, 83: 19, 84: 20}[op]
                    else:
                        right = const(ins.k, pc) if op >= 24 else get(regs, ins.c, pc)
                        op = op - 6 if op >= 24 else op
                    if left.kind in ('lookup', 'packed') or right.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('arithmetic operand is not scalar', pc)
                    if ('arithmetic', pc) in declarations:
                        raise CannotReconstruct('repeated arithmetic declaration in cyclic path', pc)
                    declarations = declarations | {('arithmetic', pc)}
                    operator = {18: '+', 19: '-', 20: '*', 22: '%', 23: '^'}[op]
                    name = 'arithmetic_%d' % pc
                    # Lua exponentiation binds more tightly than unary minus.
                    expression = ('(' + left.source + ') ^ (' + right.source + ')' if op == 23
                                  else left.source + ' ' + operator + ' ' + right.source)
                    out.append(Local(name, expression))
                    known = None
                    if (op in (18, 19, 20) and left.kind == right.kind == 'constant'
                            and type(left.constant) is int and type(right.constant) is int
                            and abs(left.constant) <= 2**53 and abs(right.constant) <= 2**53):
                        candidate = ({18: lambda x,y: x+y, 19: lambda x,y: x-y,
                                      20: lambda x,y: x*y}[op])(left.constant, right.constant)
                        if abs(candidate) <= 2**53:
                            known = candidate
                    elif (op == 22 and left.kind == right.kind == 'constant'
                          and type(left.constant) is int and type(right.constant) is int
                          and abs(left.constant) <= 2**26 and 0 < right.constant <= 2**26):
                        # Small integral operands avoid float rounding ambiguity;
                        # Python % agrees with Lua floor modulo for positive divisors.
                        known = left.constant % right.constant
                    put(regs, a, Value('constant', name, known) if known is not None else Value('local', name), pc)
                    report['decisions'].append('emitted arithmetic in decoded order at PC %d' % pc)
                elif op in (21, 27, 80):
                    ensure_no_lookup(regs, pc)
                    left = get(regs, b, pc)
                    if op == 80:
                        left, right = const(ins.k, pc), left
                    else:
                        right = const(ins.k, pc) if op == 27 else get(regs, ins.c, pc)
                    # Always emit the operation at its decoded position, including
                    # dead destinations, because it may throw or invoke __div.
                    # Specialize later branches only for exact bounded integers.
                    if left.kind in ('lookup', 'packed') or right.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('division operand is not scalar', pc)
                    if ('division', pc) in declarations:
                        raise CannotReconstruct('repeated division declaration in cyclic path', pc)
                    declarations = declarations | {('division', pc)}
                    name = 'division_%d' % pc
                    out.append(Local(name, left.source + ' / ' + right.source))
                    known = None
                    if (left.kind == right.kind == 'constant' and
                        type(left.constant) is int and type(right.constant) is int and
                        abs(left.constant) <= 2**53 and abs(right.constant) <= 2**53 and
                        right.constant != 0 and left.constant % right.constant == 0):
                        known = left.constant // right.constant
                    put(regs, a, Value('constant', name, known) if known is not None else Value('local', name), pc)
                    report['decisions'].append('emitted division in decoded order at PC %d' % pc)
                elif op in (30, 31, 32):
                    ensure_no_lookup(regs, pc)
                    operand = get(regs, b, pc)
                    if operand.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('unary operand is not scalar', pc)
                    if ('unary', pc) in declarations:
                        raise CannotReconstruct('repeated unary declaration in cyclic path', pc)
                    declarations = declarations | {('unary', pc)}
                    name = 'unary_%d' % pc
                    out.append(Local(name, {30: '-', 31: 'not ', 32: '#'}[op] + '(' + operand.source + ')'))
                    value = Value('local', name)
                    if op == 30 and operand.kind == 'constant' and type(operand.constant) is int and abs(operand.constant) <= 2**53:
                        value = Value('constant', name, -operand.constant)
                    elif op == 31 and operand.kind == 'constant':
                        value = Value('constant', name, operand.constant is None or operand.constant is False)
                    put(regs, a, value, pc)
                    report['decisions'].append('emitted unary operation in decoded order at PC %d' % pc)
                elif op in (34, 35, 36, 37, 38, 39):
                    ensure_no_lookup(regs, pc)
                    left, right = get(regs, a, pc), get(regs, b, pc)
                    if (left.kind != 'constant' or right.kind != 'constant' or
                        type(left.constant) is not int or type(right.constant) is not int or
                        abs(left.constant) > 2**53 or abs(right.constant) > 2**53):
                        raise CannotReconstruct('comparison operands are not exact known integers', pc)
                    if not isinstance(ins.jump_target, int) or isinstance(ins.jump_target, bool) or not 1 <= ins.jump_target <= len(code):
                        raise CannotReconstruct('invalid branch target', pc)
                    lv, rv = left.constant, right.constant
                    condition = {34: lv == rv, 35: lv != rv, 36: lv < rv,
                                 37: lv <= rv, 38: lv > rv, 39: lv >= rv}[op]
                    pc = ins.jump_target if condition else pc + 1
                    continue
                elif 85 <= op <= 92:
                    ensure_no_lookup(regs, pc)
                    register, literal = get(regs, a, pc), const(ins.k, pc)
                    if (register.kind != 'constant' or literal.kind != 'constant' or
                        type(register.constant) is not int or type(literal.constant) is not int or
                        abs(register.constant) > 2**53 or abs(literal.constant) > 2**53):
                        raise CannotReconstruct('comparison operands are not exact known integers', pc)
                    if not isinstance(ins.jump_target, int) or isinstance(ins.jump_target, bool) or not 1 <= ins.jump_target <= len(code):
                        raise CannotReconstruct('invalid branch target', pc)
                    lv, rv = (literal.constant, register.constant) if op >= 89 else (register.constant, literal.constant)
                    condition = {0: lv < rv, 1: lv <= rv, 2: lv > rv, 3: lv >= rv}[(op - 85) % 4]
                    pc = ins.jump_target if condition else pc + 1
                    continue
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
                    if left.kind == 'packed':
                        raise CannotReconstruct('packed value used as a scalar', pc)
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
                elif op == 52:
                    # Only a known capture-free leaf is modeled: external tail
                    # calls can observe frame/guard details we have not recovered.
                    ensure_no_lookup(regs, pc)
                    if type(b) is not int or not 1 <= b <= 33:
                        raise CannotReconstruct('unsupported tail-call arity', pc)
                    func = get(regs, a, pc)
                    args = [get(regs, a + i, pc) for i in range(1, b)]
                    if func.kind != 'function' or func.constant not in (0, 1) or any(v.kind in ('lookup', 'packed') for v in args):
                        raise CannotReconstruct('tail-call target or arguments not proven', pc)
                    report['decisions'].append('modeled tail call to capture-free leaf at PC %d; wrapper trampoline is unverified' % pc)
                    return out + [Return(func.source + '(' + ', '.join(v.source for v in args) + ')')]
                elif op == 97:
                    ensure_no_lookup(regs, pc)
                    value = get(regs, a, pc)
                    if value.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('return of an unbound lookup or packed value is not supported', pc)
                    return out + [Return(value.source)]
                elif op in (98, 99, 100):
                    # Fused table accesses read the base, then the key, then the
                    # field. Each step can run a metamethod or throw, so the
                    # intermediate lookup is kept as its own local instead of
                    # folding the two accesses into one expression.
                    ensure_no_lookup(regs, pc)
                    base = get(regs, b, pc)
                    if base.kind == 'packed':
                        raise CannotReconstruct('fused table base is not scalar', pc)
                    if op == 100:
                        keyval = get(regs, ins.c, pc)
                        value = const(ins.k, pc)
                        if keyval.kind in ('lookup', 'packed'):
                            raise CannotReconstruct('fused table write key is not scalar', pc)
                        if ('fused_table', pc) in declarations:
                            raise CannotReconstruct('repeated fused table operation in cyclic path', pc)
                        declarations = declarations | {('fused_table', pc)}
                        out.append(Write('(' + base.source + ')[' + keyval.source + ']', value.source))
                        report['decisions'].append('emitted fused constant table write in decoded order at PC %d' % pc)
                    else:
                        first_key = const(ins.k, pc) if op == 98 else get(regs, ins.c, pc)
                        second_key = get(regs, ins.c, pc) if op == 98 else const(ins.k, pc)
                        if first_key.kind in ('lookup', 'packed'):
                            raise CannotReconstruct('fused table lookup key is not scalar', pc)
                        if ('fused_table', pc) in declarations:
                            raise CannotReconstruct('repeated fused table operation in cyclic path', pc)
                        declarations = declarations | {('fused_table', pc)}
                        first, second = 'field_%d_first' % pc, 'field_%d_second' % pc
                        out.append(Local(first, '(' + base.source + ')[' + first_key.source + ']'))
                        out.append(Local(second, '(' + first + ')[' + second_key.source + ']'))
                        put(regs, a, Value('local', second), pc)
                        report['decisions'].append('emitted fused table lookups in decoded order at PC %d' % pc)
                elif op == 15:
                    # SETLIST copies b-1 registers after A into consecutive
                    # integer keys, one write at a time: __newindex may observe
                    # or throw on each. A trusted synthetic check of the lifter
                    # model shows b=3 writing a single element, so b-1 is the
                    # count rather than Lua 5.1's "b values". b == 0 would take
                    # the count from the dynamic top, which is not recovered.
                    ensure_no_lookup(regs, pc)
                    if type(b) is not int or not 2 <= b <= 256 or a + b > 512:
                        raise CannotReconstruct('SETLIST range is invalid', pc)
                    if type(ins.c) is not int or ins.c < 1:
                        raise CannotReconstruct('SETLIST block index is invalid', pc)
                    base = get(regs, a, pc)
                    if base.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('SETLIST table is not scalar', pc)
                    values = [get(regs, a + i, pc) for i in range(1, b)]
                    if any(v.kind in ('lookup', 'packed') for v in values):
                        raise CannotReconstruct('SETLIST element is not scalar', pc)
                    if ('setlist', pc) in declarations:
                        raise CannotReconstruct('repeated SETLIST in cyclic path', pc)
                    declarations = declarations | {('setlist', pc)}
                    offset = (ins.c - 1) * 24
                    for i, value in enumerate(values, 1):
                        out.append(Write('(' + base.source + ')[' + str(offset + i) + ']', value.source))
                    report['decisions'].append('emitted SETLIST writes in decoded order at PC %d' % pc)
                elif op == 16:
                    # SELF stores the receiver before the method lookup. Reading
                    # the base again afterwards keeps that order observable for a
                    # lookup metamethod and when the two destinations overlap.
                    ensure_no_lookup(regs, pc)
                    if a + 1 > 512:
                        raise CannotReconstruct('SELF destination is out of range', pc)
                    receiver = get(regs, b, pc)
                    if receiver.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('SELF receiver is not scalar', pc)
                    if ('self', pc) in declarations:
                        raise CannotReconstruct('repeated SELF in cyclic path', pc)
                    declarations = declarations | {('self', pc)}
                    keyval = const(ins.k, pc)
                    put(regs, a + 1, receiver, pc)
                    base = get(regs, b, pc)
                    if base.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('SELF base is not scalar', pc)
                    name = 'method_%d' % pc
                    out.append(Local(name, '(' + base.source + ')[' + keyval.source + ']'))
                    put(regs, a, Value('local', name), pc)
                    report['decisions'].append('emitted SELF receiver and method lookup in decoded order at PC %d' % pc)
                elif op == 101:
                    # A fresh table is created before the listed registers are
                    # copied into consecutive integer keys; keep the allocation
                    # so later aliases share one identity.
                    ensure_no_lookup(regs, pc)
                    if type(b) is not int or not 1 <= b <= 255 or a + b > 512:
                        raise CannotReconstruct('NEWTAB_LIST range is invalid', pc)
                    values = [get(regs, a + i, pc) for i in range(1, b + 1)]
                    if any(v.kind in ('lookup', 'packed') for v in values):
                        raise CannotReconstruct('NEWTAB_LIST element is not scalar', pc)
                    if ('table', pc) in declarations:
                        raise CannotReconstruct('repeated table allocation in cyclic path', pc)
                    declarations = declarations | {('table', pc)}
                    name = 'table_%d' % pc
                    out.append(Local(name, '{' + ', '.join(v.source for v in values) + '}'))
                    put(regs, a, Value('local', name), pc)
                    report['decisions'].append('emitted literal table allocation in decoded order at PC %d' % pc)
                elif op in (102, 103):
                    # Both instructions perform two sequential writes. The order
                    # matters when the destination overlaps a later source.
                    ensure_no_lookup(regs, pc)
                    if a + 1 > 512 or (op == 103 and b + 1 > 512):
                        raise CannotReconstruct('paired move range is invalid', pc)
                    if op == 102:
                        first, second = const(ins.k, pc), const(ins.b, pc)
                    else:
                        first, second = get(regs, b, pc), get(regs, b + 1, pc)
                        if first.kind in ('lookup', 'packed') or second.kind in ('lookup', 'packed'):
                            raise CannotReconstruct('paired move source is not scalar', pc)
                    if ('paired_move', pc) in declarations:
                        raise CannotReconstruct('repeated paired move in cyclic path', pc)
                    declarations = declarations | {('paired_move', pc)}
                    put(regs, a, first, pc)
                    if op == 103:
                        # MOVE2 performs the second read after the first write, so
                        # a == b + 1 makes the second source the value just stored.
                        second = get(regs, b + 1, pc)
                        if second.kind in ('lookup', 'packed'):
                            raise CannotReconstruct('paired move source is not scalar', pc)
                    put(regs, a + 1, second, pc)
                    report['decisions'].append('modeled two sequential writes at PC %d' % pc)
                elif op in (66, 71, 75, 78):
                    # RETK returns one constant. KRET returns one field of a table
                    # under a constant key, so its base read has to stay explicit
                    # and in order rather than being folded into the return.
                    # TSETK/MVSETK store a constant or register under a constant
                    # key, in that written order.
                    ensure_no_lookup(regs, pc)
                    if op == 66:
                        value = const(ins.k, pc)
                        if value.kind in ('lookup', 'packed'):
                            raise CannotReconstruct('RETK value is not scalar', pc)
                        return out + [Return(value.source)]
                    if op == 71:
                        base = get(regs, b, pc)
                        if base.kind in ('lookup', 'packed'):
                            raise CannotReconstruct('KRET table is not scalar', pc)
                        keyval = const(ins.k, pc)
                        return out + [Return('(' + base.source + ')[' + keyval.source + ']')]
                    base = get(regs, a, pc)
                    if base.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('constant-key write base is not scalar', pc)
                    keyval = const(ins.k, pc)
                    if op == 75:
                        value = const(ins.b, pc)
                    else:
                        value = get(regs, b, pc)
                    if value.kind in ('lookup', 'packed'):
                        raise CannotReconstruct('constant-key write value is not scalar', pc)
                    out.append(Write('(' + base.source + ')[' + keyval.source + ']', value.source))
                    report['decisions'].append('emitted constant-key table write in decoded order at PC %d' % pc)
                elif op == 96 or (op == 53 and b == 1):
                    ensure_no_lookup(regs, pc)
                    return out + [Return()]
                else:
                    raise CannotReconstruct('unsupported reachable operation %s' % op, pc)
                pc += 1

        body = run(1, {}, set(), set(), 0)
        if hypothesis_used:
            # A speculative run may never be promoted to a source candidate,
            # even if it happens to reach a modeled return.
            raise CannotReconstruct('hypothetical path reached a terminal; not recovered', prefix['pc'])
        body, inlined_returns = _inline_return_temporaries(body)
        if inlined_returns:
            report['decisions'].append('inlined %d adjacent single-value return temporaries' % inlined_returns)
        if body and isinstance(body[-1], Return) and body[-1].expression is None:
            body.pop()
        signature = 'environment, resolve_global' if uses_resolver[0] else 'environment'
        lines = ['return function(' + signature + ')'] + _emit(body, 1) + ['end']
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
        if isinstance(exc, CannotReconstruct) and prefix['body'] and isinstance(prefix['pc'], int):
            # This is an explicitly incomplete reading aid, never a source
            # reconstruction success. Its barrier is inside the function AND at
            # the top level. The full diagnostic retains all omitted operations.
            prefix_lines = ['-- Source reconstruction unavailable; this is an incomplete conditional prefix.',
                            '-- Not original source; wrapper, environment, and effects are unverified.',
                            'error("UNRESOLVED: runtime guards and environment have not been recovered")',
                            'local function __exf_reconstructed_prefix(' + ('environment, resolve_global' if uses_resolver[0] else 'environment') + ')',
                            '    error("UNRESOLVED: incomplete source prefix; do not execute")']
            prefix_lines.extend(_emit(prefix['body'], 1))
            prefix_lines.extend(['    -- UNRESOLVED: stopped before entry instruction %d; remaining behavior omitted.' % prefix['pc'], 'end'])
            preview = '\n'.join(prefix_lines) + '\n'
            try:
                if len(preview.encode('utf8')) <= MAX_OUTPUT // 2:
                    validate_control_flow(_checked_parse(preview), target)
                    report['partial_prefix'] = {'source': preview, 'stopped_before': prefix['pc'],
                                                'prototype': 0, 'complete': False}
            except (Unsupported, ValueError, RecursionError):
                pass  # Prefix is optional: keep the normal unavailable result.
        if isinstance(exc, CannotReconstruct):
            # This structured, numeric-only location is the sole basis for the
            # bot's controlled fallback; reason text stays in the local report.
            report['reconstruction_failure'] = {'stage': 'RECONSTRUCTION',
                                                'prototype': exc.prototype,
                                                'instruction': exc.pc}
    if hypothesis_used:
        report['handler_hypotheses'] = hypothesis_used
        report['hypothesis_warning'] = ('Not verified: speculative same-register copy and optional initial nil; dispatch, guard, register mapping and effects remain unresolved. No executable source is recovered.')
    report['reached_instructions'] = sorted(visited)
    if len(program.prototypes) == 1:
        report['excluded_instructions'] = [ins.pc for ins in program.prototypes[0].instructions if ins.pc not in visited]
    else:
        report['excluded_instructions'] = [
            {'prototype': index, 'pc': ins.pc}
            for index, proto in enumerate(program.prototypes)
            for ins in proto.instructions
            if not ((index == 0 and ins.pc in visited) or (index, ins.pc) in visited_children)]
    return output, report
