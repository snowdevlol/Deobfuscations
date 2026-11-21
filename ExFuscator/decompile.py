#!/usr/bin/env python3
"""Experimental static ExVM-to-Lua lifter; unresolved operations fail closed."""
import argparse
from collections import Counter
import math
from pathlib import Path
from exfuscator import _cli_budget, _parse, MAX_INPUT, Unsupported
from vm_constants import PoolRef
from vm_instructions import decode, OP_NAMES, _JUMPS
from cleanup import add_options, cleanup, disabled_options, report_text, validate_control_flow

BANNER = '''-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.
-- EXF LIFTER REVISION: 12
-- UNRESOLVED: wrapper guards, environment, runtime-dependent behavior and unsupported instructions.
-- This is a reading candidate only. It intentionally stops before executing the lift.
error("UNRESOLVED: runtime guards and environment have not been recovered")
local UNRESOLVED_ENV = nil
local UNRESOLVED_GETGLOBAL, UNRESOLVED_ERROR, UNRESOLVED_UPVALUES = nil, nil, nil
local UNRESOLVED_PACK, UNRESOLVED_UNPACK, UNRESOLVED_CLOSURE = nil, nil, nil
local UNRESOLVED_INSTRUCTION, UNRESOLVED_EDGE = nil, nil -- symbolic placeholders, not recovered behavior
'''


def _literal(value, pool):
    if isinstance(value, PoolRef):
        if not 1 <= value.index <= len(pool):
            return None
        raw = pool[value.index - 1]
        if len(raw) > 8192:
            return None
        out = ['"']
        for b in raw:
            if b in (34, 92):
                out.append('\\' + chr(b))
            elif 32 <= b < 127:
                out.append(chr(b))
            else:
                out.append('\\%03d' % b)
        return ''.join(out) + '"'
    if value is None: return 'nil'
    if value is True: return 'true'
    if value is False: return 'false'
    if isinstance(value, int): return str(value)
    if isinstance(value, float) and math.isfinite(value): return repr(value)
    return None


def _statement(ins, proto, pool, reg, closure=None):
    op, a, b, c, k = ins.canonical, ins.a, ins.b, ins.c, ins.k
    R = reg
    def K(i):
        return _literal(proto.constants[i - 1], pool) if 1 <= i <= len(proto.constants) else None
    def fail():
        name = OP_NAMES[op] if 0 <= op < len(OP_NAMES) else f'OPCODE_{op}'
        fields = f'opid={ins.opid} a={a} b={b} c={c} s={ins.s} k={k}'
        if ins.jump_target is not None: fields += f' target={ins.jump_target}'
        return (f'UNRESOLVED_INSTRUCTION({op}, {ins.pc}) -- UNRESOLVED: {name} at instruction {ins.pc}; '
                f'decoded {fields}'), True
    def jump():
        return f'goto pc_{ins.jump_target}' if ins.jump_target is not None else None
    if op in _JUMPS and (not isinstance(ins.jump_target, int) or isinstance(ins.jump_target, bool)
                         or not 1 <= ins.jump_target <= len(proto.instructions) + 1):
        return f'UNRESOLVED_EDGE({ins.pc}) -- UNRESOLVED: unverified control-flow edge at instruction {ins.pc}', True
    if op == 0: return f'{R(a)} = {R(b)}', False
    if op in (1, 2, 3): return f'{R(a)} = ' + ('nil', 'true', 'false')[op - 1], False
    if op == 4: return f'{R(a)} = {ins.s}', False
    if op == 5 and K(k) is not None: return f'{R(a)} = {K(k)}', False
    if op in (6, 7) and K(k) is not None:
        if op == 6: return f'{R(a)} = UNRESOLVED_ENV[{K(k)}] -- UNRESOLVED environment lookup', True
        return f'UNRESOLVED_ENV[{K(k)}] = {R(a)} -- UNRESOLVED global-write policy', True
    if op == 8 and 1 <= b <= len(proto.upvalues):
        return f'{R(a)} = UNRESOLVED_UPVALUES[{b}] -- UNRESOLVED captured binding', True
    if op == 9 and 1 <= b <= len(proto.upvalues):
        return f'UNRESOLVED_UPVALUES[{b}] = {R(a)} -- UNRESOLVED captured binding', True
    if op == 10: return f'{R(a)} = {R(b)}[{R(c)}]', False
    if op == 11 and K(k) is not None: return f'{R(a)} = {R(b)}[{K(k)}]', False
    if op == 12: return f'{R(b)}[{R(c)}] = {R(a)}', False
    if op == 13 and K(k) is not None: return f'{R(b)}[{K(k)}] = {R(a)}', False
    if op == 14: return f'{R(a)} = {{}}', False
    if op == 15 and b > 0:
        # SETLIST writes in sequence; do not collapse it into parallel assignment.
        offset = (c - 1) * 24
        writes = '; '.join(f't[{offset + i}] = {R(a + i)}' for i in range(1, b))
        return f'do local t = {R(a)}; {writes} end' if writes else 'do end', False
    if op == 16 and K(k) is not None:
        # The self register is written before the method lookup. A lookup
        # metamethod may observe captured registers, so do not combine writes.
        return f'{R(a + 1)} = {R(b)}; {R(a)} = {R(b)}[{K(k)}]', False
    if op == 17 and b <= c <= 255:
        expression = R(b)
        for i in range(b + 1, c + 1):
            expression = f'({expression} .. {R(i)})'
        return f'{R(a)} = {expression}', False
    if 18 <= op <= 23:
        operator = ('+', '-', '*', '/', '%', '^')[op - 18]
        return f'{R(a)} = {R(b)} {operator} {R(c)}', False
    if 24 <= op <= 29 and K(k) is not None:
        operator = ('+', '-', '*', '/', '%', '^')[op - 24]
        return f'{R(a)} = {R(b)} {operator} {K(k)}', False
    if op in (30, 31, 32): return f'{R(a)} = ' + ('-', 'not ', '#')[op - 30] + R(b), False
    if op == 33 and jump(): return jump(), False
    comparisons = {34:'==',35:'~=',36:'<',37:'<=',38:'>',39:'>=',42:'==',43:'~=',
                   44:'==',45:'~=',46:'<',47:'<=',48:'>',49:'>=',
                   85:'<',86:'<=',87:'>',88:'>=',89:'<',90:'<=',91:'>',92:'>='}
    if op in comparisons and jump():
        if op in (42,43) or 85 <= op <= 92:
            if K(k) is None: return fail()
            left, right = (K(k), R(a)) if op >= 89 else (R(a), K(k))
        else:
            left, right = ('#' + R(a) if 44 <= op <= 49 else R(a)), R(b)
        return f'if {left} {comparisons[op]} {right} then {jump()} end', False
    if op in (40, 41) and jump():
        return f'if {"not " if op == 40 else ""}{R(a)} then {jump()} end', False
    if op == 50:
        args = (f'UNRESOLVED_UNPACK({R(a + 1)})' if b == 0
                else ', '.join(R(i) for i in range(a + 1, a + b)))
        call = f'{R(a)}({args})'
        if c == 0:
            reason = 'packed arguments and multiple results' if b == 0 else 'multiple results'
            return f'{R(a)} = UNRESOLVED_PACK({call}) -- UNRESOLVED {reason}', True
        if c == 1: code = call
        else: code = ', '.join(R(i) for i in range(a, a + c - 1)) + ' = ' + call
        if b == 0: return code + ' -- UNRESOLVED packed arguments', True
        return code, False
    if op in (93, 94, 95):
        args = ', '.join(R(i) for i in range(a + 1, a + 1 + op - 92))
        call = f'{R(a)}({args})'
        if b == 0:
            return f'{R(a)} = UNRESOLVED_PACK({call}) -- UNRESOLVED multiple results', True
        if b == 1: return call, False
        return ', '.join(R(i) for i in range(a, a + b - 1)) + ' = ' + call, False
    if op == 51:
        args = [R(i) for i in range(a + 1, a + b + 1)]
        args.append(f'UNRESOLVED_UNPACK({R(a + b + 1)})')
        call = f'{R(a)}({", ".join(args)})'
        if c == 0: code = f'{R(a)} = UNRESOLVED_PACK({call})'
        elif c == 1: code = call
        else: code = ', '.join(R(i) for i in range(a, a + c - 1)) + ' = ' + call
        return code + ' -- UNRESOLVED packed arguments/results', True
    if op == 52 and b > 0:
        # The VM uses a tail-call trampoline whose environment and frame
        # closing behavior are not yet recovered.
        args = ', '.join(R(i) for i in range(a + 1, a + b))
        return f'do return {R(a)}({args}) end -- UNRESOLVED tail-call trampoline', True
    if op == 53:
        if b == 0:
            return f'do return UNRESOLVED_UNPACK({R(a)}) end -- UNRESOLVED packed return', True
        return 'do return' + (' ' + ', '.join(R(i) for i in range(a, a + b - 1)) if b > 1 else '') + ' end', False
    if op == 54:
        values = [R(i) for i in range(a, a + b)]
        values.append(f'UNRESOLVED_UNPACK({R(a + b)})')
        return f'do return {", ".join(values)} end -- UNRESOLVED packed return', True
    if op == 55 and proto.header[1]:
        if b == 0:
            return f'{R(a)} = UNRESOLVED_PACK(...) -- UNRESOLVED packed varargs', True
        targets = ', '.join(R(i) for i in range(a, a + b - 1))
        return (f'{targets} = ...' if targets else 'do end'), False
    if op == 56 and proto.header[1]:
        return f'{R(a)} = ...', False
    if op == 57 and b > 0:
        targets = ', '.join(R(i) for i in range(a, a + b))
        return f'{targets} = UNRESOLVED_UNPACK({R(a)}, {b}) -- UNRESOLVED packed results', True
    if op == 58 and closure is not None:
        resolved = closure(k)
        if resolved is not None:
            target, captured = resolved
            if captured:
                return f'{R(a)} = UNRESOLVED_CLOSURE({target}) -- UNRESOLVED captured bindings and closure identity', True
            return f'{R(a)} = function(...) return {target}(...) end -- UNRESOLVED closure identity', True
    if op == 60 and jump():
        return (f'if {R(a + 2)} == 0 then UNRESOLVED_ERROR("for step is zero") end; '
                f'{R(a)} = {R(a)} - {R(a + 2)}; {jump()} -- UNRESOLVED error policy'), True
    if op == 61 and jump():
        return (f'do local step = {R(a + 2)}; {R(a)} = {R(a)} + step; '
                f'if step > 0 then if {R(a)} <= {R(a + 1)} then {R(a + 3)} = {R(a)}; {jump()} end '
                f'elseif step < 0 then if {R(a)} >= {R(a + 1)} then {R(a + 3)} = {R(a)}; {jump()} end end end'), False
    if op == 62 and jump():
        call = f'{R(a)}({R(a + 1)}, {R(a + 2)})'
        if c:
            targets = ', '.join(R(i) for i in range(a + 3, a + 3 + c))
            call = f'{targets} = {call}'
        return (f'{call}; if {R(a + 3)} ~= nil then {R(a + 2)} = {R(a + 3)} '
                f'else {jump()} end'), False
    if op == 64 and K(k) is not None and K(b) is not None:
        # GETGF uses the VM's global resolver, not a proven host _G lookup.
        return f'{R(a)} = UNRESOLVED_GETGLOBAL({K(k)})[{K(b)}] -- UNRESOLVED global resolver', True
    if op == 65 and ins.s >= 2 and K(k) is not None:
        # The VM writes self before looking up the method, then calls it.
        # Keep the writes sequential even when source and destination overlap.
        setup = f'{R(a + 1)} = {R(b)}; {R(a)} = {R(b)}[{K(k)}]'
        args = ', '.join(R(i) for i in range(a + 1, a + ins.s))
        call = f'{R(a)}({args})'
        if c == 0:
            return f'{setup}; {R(a)} = UNRESOLVED_PACK({call}) -- UNRESOLVED multiple results', True
        if c == 1: return f'{setup}; {call}', False
        targets = ', '.join(R(i) for i in range(a, a + c - 1))
        return f'{setup}; {targets} = {call}', False
    if op == 66 and K(k) is not None: return f'do return {K(k)} end', False
    if op == 67 and K(k) is not None:
        # MCALL loads the method into the destination before reading args;
        # do not rewrite as obj:method(...) or a single parallel assignment.
        setup = f'{R(a)} = {R(b)}[{K(k)}]'
        if ins.s == 0:
            args = f'UNRESOLVED_UNPACK({R(a + 1)})'
        else:
            args = ', '.join(R(i) for i in range(a + 1, a + ins.s))
        call = f'{R(a)}({args})'
        if c == 0:
            reason = 'packed arguments and multiple results' if ins.s == 0 else 'multiple results'
            return f'{setup}; {R(a)} = UNRESOLVED_PACK({call}) -- UNRESOLVED {reason}', True
        if c == 1: code = f'{setup}; {call}'
        else: code = f'{setup}; ' + ', '.join(R(i) for i in range(a, a + c - 1)) + ' = ' + call
        if ins.s == 0: return code + ' -- UNRESOLVED packed arguments', True
        return code, False
    if op == 71 and K(k) is not None: return f'do return {R(b)}[{K(k)}] end', False
    if op == 75 and K(k) is not None and K(b) is not None:
        return f'{R(a)}[{K(k)}] = {K(b)}', False
    if op == 77 and 1 <= ins.s <= 36 and K(b) is not None and K(k) is not None:
        # KARITH performs two arithmetic operations before writing A. Keep the
        # intermediate local so metamethods run in VM order even if A == C.
        ops = ('+', '-', '*', '/', '%', '^')
        first, second = divmod(ins.s - 1, 6)
        return (f'do local x = {R(c)} {ops[first]} {K(b)}; '
                f'x = x {ops[second]} {K(k)}; {R(a)} = x end'), False
    if op == 78 and K(k) is not None: return f'{R(a)}[{K(k)}] = {R(b)}', False
    if op == 96: return 'do return end', False
    if op == 97: return f'do return {R(a)} end', False
    if op in (98, 99, 100) and K(k) is not None:
        if op == 98: return f'{R(a)} = {R(b)}[{K(k)}][{R(c)}]', False
        if op == 99: return f'{R(a)} = {R(b)}[{R(c)}][{K(k)}]', False
        return f'{R(b)}[{R(c)}] = {K(k)}', False
    if op == 101:
        values = ', '.join(R(i) for i in range(a + 1, a + b + 1))
        return f'{R(a)} = {{{values}}}', False
    if op in (79, 80, 81) and K(k) is not None:
        return f'{R(a)} = {K(k)} {("-", "/", "^")[op-79]} {R(b)}', False
    if op in (82, 83, 84): return f'{R(a)} = {R(b)} {("+", "-", "*")[op-82]} {ins.s}', False
    if op == 102 and K(k) is not None and K(b) is not None:
        return f'{R(a)}, {R(a + 1)} = {K(k)}, {K(b)}', False
    if op == 103:
        # VM performs the two writes sequentially. This matters when a == b+1.
        return f'{R(a)} = {R(b)}; {R(a + 1)} = {R(b + 1)}', False
    if op == 104: return f'{R(a)} = {R(b)} .. {R(c)}', False
    if op == 105: return f'{R(a)} = {R(b)} .. {R(b + 1)} .. {R(b + 2)}', False
    if op == 106 and K(k) is not None: return f'{R(a)} = {R(b)} .. {K(k)}', False
    if op == 107: return f'{R(a)} = {R(b)}[{ins.s}]', False
    if op == 108: return f'{R(b)}[{ins.s}] = {R(a)}', False
    if op == 109 and jump(): return f'{R(a)} = {R(a)} - 1; {jump()}', False
    if op == 110 and jump():
        return f'{R(a)} = {R(a)} + 1; if {R(a)} <= {R(a + 1)} then {R(a + 3)} = {R(a)}; {jump()} end', False
    if op == 112 and K(b) is not None and K(k) is not None:
        return f'{R(a)} = {R(c)}[{K(b)}][{K(k)}]', False
    if op == 113 and 1 <= ins.s <= 9 and K(b) is not None and K(k) is not None:
        operator = ('+', '-', '*', '/', '%', '^', '-', '/', '^')[ins.s - 1]
        left, right = (K(k), 'x') if ins.s >= 7 else ('x', K(k))
        return (f'do local x = {R(c)}[{K(b)}]; x = {left} {operator} {right}; '
                f'{R(a)} = x end'), False
    if op == 111:
        targets = [target for state, target in proto.flat if state == ins.s]
        if len(targets) == 1 and 1 <= targets[0] <= len(proto.instructions) + 1:
            return f'goto pc_{targets[0]}', False
        return f'UNRESOLVED_EDGE({ins.pc}) -- UNRESOLVED: unverified control-flow edge at instruction {ins.pc}', True
    return fail()


def _reconstruct(proto, rendered, reg, pool=()):
    """Rewrite only complete local patterns with fully bounded incoming edges.

    This is conditional on the decoded VM model, not a proof of wrapper
    bindings, reachability, guards or whole-program equivalence. Unknown decoy
    handlers and dynamic dispatch disable rewrites for the entire prototype.
    """
    from collections import Counter
    instructions = proto.instructions
    n = len(instructions)
    if any(ins.pc != i + 1 or not 0 <= ins.canonical < 114 or ins.canonical in (63, 111)
           or (ins.canonical in _JUMPS and (ins.jump_target is None or not 1 <= ins.jump_target <= n + 1))
           for i, ins in enumerate(instructions)):
        return rendered
    incoming = Counter(ins.jump_target for ins in instructions if ins.jump_target is not None)
    for _, target in proto.flat:
        if not 1 <= target <= n + 1: return rendered
        incoming[target] += 1
    result = list(rendered)
    consumed = set()
    # A complete single-entry FORPREP1/body/FORLOOP1 region, with no inner
    # branch or unresolved operation, can become a while without changing the
    # order of the arithmetic, comparison, writes, calls or error effects.
    control = _JUMPS | {52, 53, 54, 63, 66, 69, 70, 71, 72, 73, 74, 96, 97, 111}
    scan_budget = 4 * n
    for i, prep in enumerate(instructions):
        if prep.canonical != 109 or prep.jump_target is None: continue
        end = prep.jump_target - 1
        if end <= i + 1 or end >= n: continue
        loop = instructions[end]
        if loop.canonical != 110 or loop.a != prep.a or loop.jump_target != prep.pc + 1: continue
        if end - i > scan_budget: continue
        scan_budget -= end - i
        if incoming[prep.pc + 1] != 1 or incoming[loop.pc] != 1: continue
        if any(incoming[instructions[j].pc] for j in range(i + 2, end)): continue
        if any(instructions[j].canonical in control or rendered[j][1] for j in range(i + 1, end)): continue
        if any(j in consumed for j in range(i, end + 1)): continue
        a = prep.a
        lines = [f'{reg(a)} = {reg(a)} - 1', 'while true do',
                 f'  {reg(a)} = {reg(a)} + 1',
                 f'  if not ({reg(a)} <= {reg(a + 1)}) then break end',
                 f'  {reg(a + 3)} = {reg(a)}']
        lines.extend('  ' + rendered[j][0] for j in range(i + 1, end))
        lines.append('end -- reconstructed step-one VM loop')
        result[i] = ('\n  '.join(lines), False)
        for j in range(i + 1, end + 1): result[j] = ('', False)
        consumed.update(range(i, end + 1))
    # Structure a complete forward if/else diamond. Preserve the exact
    # comparison, its evaluation order and every instruction in either arm.
    # All interior entries must come only from the candidate's own edges.
    conditional = (set(range(34, 50)) | set(range(85, 93)))
    for i, branch in enumerate(instructions):
        if i in consumed or branch.canonical not in conditional or rendered[i][1]: continue
        if branch.jump_target is None: continue
        other = branch.jump_target - 1
        jump_index = other - 1
        if jump_index <= i + 1 or other >= n: continue
        skip = instructions[jump_index]
        if skip.canonical != 33 or skip.jump_target is None: continue
        end = skip.jump_target - 1
        if end <= other or end > n: continue
        if end - i > scan_budget: continue
        scan_budget -= end - i
        if incoming[branch.jump_target] != 1: continue
        if any(incoming[instructions[j].pc] for j in range(i + 1, other - 1)): continue
        if incoming[skip.pc]: continue
        if any(incoming[instructions[j].pc] for j in range(other + 1, end)): continue
        arms = list(range(i + 1, jump_index)) + list(range(other, end))
        if any(j in consumed or instructions[j].canonical in control or rendered[j][1] for j in arms): continue
        if jump_index in consumed: continue
        prefix, suffix = 'if ', f' then goto pc_{branch.jump_target} end'
        condition = rendered[i][0]
        if not condition.startswith(prefix) or not condition.endswith(suffix): continue
        condition = condition[len(prefix):-len(suffix)]
        lines = [f'if {condition} then']
        lines.extend('  ' + rendered[j][0] for j in range(other, end))
        lines.append('else')
        lines.extend('  ' + rendered[j][0] for j in range(i + 1, jump_index))
        lines.append('end -- reconstructed VM branch')
        result[i] = ('\n  '.join(lines), False)
        for j in range(i + 1, end): result[j] = ('', False)
        consumed.update(range(i, end))
    # A packed call/vararg followed immediately by a fixed SPILL can be
    # represented by ordinary Lua multiple assignment, but only if no branch
    # can enter the SPILL independently and at least one result is written.
    for i in range(n - 1):
        if i in consumed or i + 1 in consumed: continue
        first, spill = instructions[i:i + 2]
        if spill.canonical != 57 or spill.a != first.a or spill.b <= 0 or incoming[spill.pc]: continue
        a = first.a
        setup = ''
        if first.canonical in (65, 67) and first.c == 0 and 1 <= first.k <= len(proto.constants):
            key = _literal(proto.constants[first.k - 1], pool)
            if key is None or first.s < (2 if first.canonical == 65 else 1): continue
            if first.canonical == 65:
                setup = f'{reg(a + 1)} = {reg(first.b)}; {reg(a)} = {reg(first.b)}[{key}]; '
            else:
                setup = f'{reg(a)} = {reg(first.b)}[{key}]; '
            args = ', '.join(reg(x) for x in range(a + 1, a + first.s))
            expression = f'{reg(a)}({args})'
        elif first.canonical == 50 and first.b > 0 and first.c == 0:
            args = ', '.join(reg(x) for x in range(a + 1, a + first.b))
            expression = f'{reg(a)}({args})'
        elif first.canonical in (93, 94, 95) and first.b == 0:
            args = ', '.join(reg(x) for x in range(a + 1, a + 1 + first.canonical - 92))
            expression = f'{reg(a)}({args})'
        elif first.canonical == 55 and first.b == 0 and proto.header[1]:
            expression = '...'
        else:
            continue
        targets = ', '.join(reg(x) for x in range(a, a + spill.b))
        result[i] = (f'{setup}{targets} = {expression} -- reconstructed fixed results', False)
        result[i + 1] = ('', False)
    return result


def _recover_literal_copies(proto, rendered, reg, pool):
    """Render bounded IR copy propagation, retaining explicit PC provenance."""
    from analysis_v3 import literal_copy_candidates
    by_pc = {ins.pc: item for ins, item in zip(proto.instructions, rendered)}
    plans = literal_copy_candidates(proto, by_pc)
    if not plans:
        return rendered
    result = list(rendered)
    for plan in plans:
        literal = proto.instructions[plan['literal_pc'] - 1]
        if literal.canonical in (1, 2, 3):
            value = ('nil', 'true', 'false')[literal.canonical - 1]
        elif literal.canonical == 4:
            value = str(literal.s)
        else:
            value = _literal(proto.constants[literal.k - 1], pool) if 1 <= literal.k <= len(proto.constants) else None
        if value is None:
            continue
        dst = reg(plan['destination'])
        result[plan['literal_pc'] - 1] = ('', False)
        result[plan['copy_pc'] - 1] = (f'{dst} = {value} -- reconstructed literal/copy; '
                                       f'VM instructions {plan["literal_pc"]}, {plan["copy_pc"]}', False)
    return result


def _reading_order(proto, rendered):
    """Lay out all basic blocks in decoded-edge order, without deleting code.

    This only rearranges the *partial lift*. Decoy/unknown handlers and the
    wrapper are not recovered, so the edges do not prove VM reachability.
    Return None if dynamic dispatch, invalid targets, or an existing regional
    rewrite prevent us from representing every original instruction verbatim.
    """
    code = proto.instructions
    n = len(code)
    if (not n or len(rendered) != n
            or any(not text or text.startswith(('UNRESOLVED_INSTRUCTION(', 'UNRESOLVED_EDGE('))
                   for text, _ in rendered)):
        return None
    if any(ins.pc != i + 1 or not 0 <= ins.canonical < 114 or ins.canonical in (63, 111)
           or (ins.canonical in _JUMPS and (ins.jump_target is None or not 1 <= ins.jump_target <= n + 1))
           or (ins.canonical not in _JUMPS and ins.jump_target is not None)
           for i, ins in enumerate(code)): return None
    if any(not 1 <= target <= n + 1 for _, target in proto.flat): return None
    # Halt opcodes include unsupported variants: do not infer fallthrough for
    # a VM return just because its partial representation is an error marker.
    halt = {52, 53, 54, 66, 69, 70, 71, 72, 73, 74, 96, 97}
    unconditional = {33, 60, 109}
    transfer = _JUMPS | halt
    starts = {1}
    starts.update(ins.jump_target for ins in code if ins.jump_target is not None and ins.jump_target <= n)
    starts.update(target for _, target in proto.flat if target <= n)
    starts.update(ins.pc + 1 for ins in code if ins.canonical in transfer and ins.pc < n)
    starts = sorted(starts)
    ends = {start: (starts[i + 1] - 1 if i + 1 < len(starts) else n)
            for i, start in enumerate(starts)}
    edges = {}
    for start, end in ends.items():
        last = code[end - 1]
        successors = []
        if last.canonical not in halt | unconditional and end < n:
            successors.append(end + 1)
        if last.jump_target is not None and last.jump_target <= n:
            successors.append(last.jump_target)
        edges[start] = successors
    ordered, seen = [], set()
    def walk(initial):
        stack = [initial]
        while stack:
            start = stack.pop()
            if start in seen: continue
            seen.add(start)
            ordered.append(start)
            stack.extend(reversed(edges[start]))
    walk(1)
    for start in starts:
        if start not in seen: walk(start)
    if ordered == starts: return None
    return [(start, ends[start]) for start in ordered]


def _clean_literal_calls(proto, pool):
    """Render a narrowly proven straight-line pattern without register noise.

    Every instruction in the prototype must be a global lookup, literal
    argument loads, an ignored-result call, or the final empty return. No
    captures, children, alternate entries or unknown instructions are allowed.
    This is still conditional on the decoded VM model and global resolver.
    """
    code = proto.instructions
    if (proto.header[0] or proto.upvalues or proto.children or proto.flat or not code
            or any(x.pc != i + 1 or x.jump_target is not None for i, x in enumerate(code))):
        return None
    if not (code[-1].canonical == 96 or
            (code[-1].canonical == 53 and code[-1].b == 1)):
        return None
    body, i, output_bytes = [], 0, 0
    while i < len(code) - 1:
        get = code[i]
        if get.canonical != 6 or not 1 <= get.k <= len(proto.constants): return None
        key = _literal(proto.constants[get.k - 1], pool)
        if key is None or not 0 <= get.a <= 512: return None
        i += 1
        values = []
        while i < len(code) - 1 and code[i].canonical in (1, 2, 3, 4, 5):
            ins = code[i]
            if ins.a != get.a + len(values) + 1 or ins.a > 512: return None
            if ins.canonical in (1, 2, 3): value = ('nil', 'true', 'false')[ins.canonical - 1]
            elif ins.canonical == 4: value = str(ins.s)
            elif 1 <= ins.k <= len(proto.constants): value = _literal(proto.constants[ins.k - 1], pool)
            else: return None
            if value is None: return None
            output_bytes += len(value) + 2
            if output_bytes > 8 * 1024 * 1024: raise Unsupported('output size limit')
            values.append(value)
            i += 1
        if i >= len(code) - 1: return None
        call = code[i]
        if call.a != get.a: return None
        if call.canonical == 50:
            if call.b != len(values) + 1 or call.c != 1: return None
        elif call.canonical in (93, 94, 95):
            if len(values) != call.canonical - 92 or call.b != 1: return None
        else: return None
        statement = f'UNRESOLVED_ENV[{key}]({", ".join(values)}) -- UNRESOLVED environment lookup'
        output_bytes += len(key) + 64
        if output_bytes > 8 * 1024 * 1024: raise Unsupported('output size limit')
        body.append(statement)
        i += 1
    return body if body else None


def _uncertainty_category(ins, text):
    """Categorize a rendered unknown operation, not a proof of VM behavior."""
    if 'unverified control-flow edge' in text or ins.canonical in (63, 111):
        return 'control_flow_edge'
    if text.startswith('UNRESOLVED_INSTRUCTION('):
        return 'unsupported_opcode_or_operands'
    if ins.canonical == 58:
        return 'closure_reconstruction'
    if ins.canonical in (8, 9):
        return 'upvalue_binding'
    if ins.canonical in (6, 7, 64):
        return 'environment_lookup_or_write'
    if 'UNRESOLVED_PACK' in text or 'UNRESOLVED_UNPACK' in text:
        return 'call_or_return_arity'
    return 'other_operation'


def lift(program, detailed=False):
    lines = [BANNER]
    if not detailed:
        lines.append('-- Compact view: opcode operands and possible handler writes omitted; use --detailed for those details.\n')
    decoy_writes = {opid: (kind, dst, src) for opid, kind, dst, src in getattr(program, 'decoy_writes', ())}
    unresolved = 0
    categories = Counter()
    if sum(len(p.instructions) for p in program.prototypes) > 65536:
        raise Unsupported('instruction count limit')
    total_statement_bytes = 0
    if len(program.prototypes) > 150:
        raise Unsupported('UNRESOLVED: too many prototypes for Lua local limits')
    if program.prototypes:
        lines.append('local ' + ', '.join(f'prototype_{i}' for i in range(len(program.prototypes))) + '\n')
    for index, proto in enumerate(program.prototypes):
        if any(ins.pc != i + 1 for i, ins in enumerate(proto.instructions)):
            raise Unsupported('invalid instruction positions')
        nparams, vararg, regbase, _, nregs, *_ = proto.header
        if nparams > 150 or regbase + nparams > 255:
            raise Unsupported('UNRESOLVED: prototype argument limit')
        args = [f'arg{i}' for i in range(1, nparams + 1)]
        if vararg: args.append('...')
        lines.append(f'\n-- Recovered prototype {index}; reachability and guards UNRESOLVED\n')
        for uv_index, (kind, slot) in enumerate(proto.upvalues, 1):
            origin = f'parent register {slot}' if kind == 0 else f'parent upvalue {slot} (kind {kind})'
            lines.append(f'-- Upvalue {uv_index}: {origin}; binding/lifetime UNRESOLVED\n')
        lines.append(f'prototype_{index} = function({", ".join(args)})\n')
        clean_body = _clean_literal_calls(proto, program.pool)
        if clean_body is not None:
            for statement in clean_body:
                lines.append(f'  {statement}\n')
            unresolved += len(clean_body)
            categories['environment_lookup_or_write'] += len(clean_body)
            total_statement_bytes += sum(len(statement) for statement in clean_body)
            if total_statement_bytes > 8 * 1024 * 1024:
                raise Unsupported('output size limit')
            lines.append('end\n')
            continue
        registers = {regbase + i for i in range(1, nparams + 1)}
        array_regs = False
        def reg(i):
            if not 0 <= i <= 512:
                raise Unsupported('UNRESOLVED: invalid register index')
            registers.add(i)
            return f'r[{i}]' if array_regs else f'r{i}'
        def closure(child_index):
            if not 1 <= child_index <= len(proto.children):
                return None
            child = proto.children[child_index - 1] - 1
            if not 0 <= child < len(program.prototypes):
                return None
            return f'prototype_{child}', bool(program.prototypes[child].upvalues)
        # Discover registers, then render again in the selected representation.
        # Never rewrite source text by regex: string literals may contain 'r42'.
        first_pass_bytes = 0
        provisional = []
        for ins in proto.instructions:
            item = _statement(ins, proto, program.pool, reg, closure)
            first_pass_bytes += len(item[0])
            if total_statement_bytes + first_pass_bytes > 8 * 1024 * 1024:
                raise Unsupported('output size limit')
            provisional.append(item)
        # A reconstructed instruction can reference more registers than its
        # unresolved placeholder (e.g. CALL with packed results).
        _reconstruct(proto, provisional, reg, program.pool)
        array_regs = len(registers) + nparams > 170
        if not array_regs:
            ordered = sorted(registers)
            for start in range(0, len(ordered), 12):
                lines.append('  local ' + ', '.join(f'r{i}' for i in ordered[start:start + 12]) + '\n')
        else:
            lines.append('  local r = {} -- UNRESOLVED source variable names\n')
        rendered = [_statement(ins, proto, program.pool, reg, closure) for ins in proto.instructions]
        rendered = _reconstruct(proto, rendered, reg, program.pool)
        rendered = _recover_literal_copies(proto, rendered, reg, program.pool)
        unresolved += sum(int(unknown) for _, unknown in rendered)
        for ins, (code, unknown) in zip(proto.instructions, rendered):
            if unknown:
                categories[_uncertainty_category(ins, code)] += 1
        total_statement_bytes += sum(len(code) for code, _ in rendered)
        if total_statement_bytes > 8 * 1024 * 1024:
            raise Unsupported('output size limit')
        for i in range(1, nparams + 1):
            lines.append(f'  {reg(regbase + i)} = arg{i}\n')
        labels = {x.jump_target for x in proto.instructions if x.jump_target is not None}
        labels.update(target for _, target in proto.flat if 1 <= target <= len(proto.instructions) + 1)
        order = _reading_order(proto, rendered)
        if order:
            lines.append('  -- Block order follows decoded edges only; reachability and unknown handlers UNRESOLVED.\n')
            labels.update(start for start, _ in order)
            # The original end can be a fallthrough even if its block is moved.
            labels.add(len(proto.instructions) + 1)
        else:
            order = [(1, len(proto.instructions))]
        halt = {52, 53, 54, 66, 69, 70, 71, 72, 73, 74, 96, 97, 33, 60, 109}
        for block_index, (start, end) in enumerate(order):
            for ins, (code, _) in zip(proto.instructions[start - 1:end], rendered[start - 1:end]):
                if not code:
                    continue
                if ins.pc in labels:
                    lines.append(f'  ::pc_{ins.pc}::\n')
                if not detailed and code.startswith('UNRESOLVED_INSTRUCTION(') and '; decoded ' in code:
                    code = code.split('; decoded ', 1)[0]
                if detailed and ins.canonical >= 114 and ins.opid in decoy_writes:
                    kind, dst, src = decoy_writes[ins.opid]
                    def display_reg(operand):
                        index = getattr(ins, operand)
                        return f'r[{index}]' if array_regs else f'r{index}'
                    value = 'nil' if kind == 'nil' else ('not ' if kind == 'not' else '') + display_reg(src)
                    code += f'; possible handler write (partial syntax): {display_reg(dst)} = {value}; guards and binding UNRESOLVED'
                if ins.canonical == 58:
                    if 1 <= ins.k <= len(proto.children):
                        child = proto.children[ins.k - 1] - 1
                        target = f'prototype_{child}' if 0 <= child < len(program.prototypes) else f'out-of-range id {child + 1}'
                        lines.append(f'  -- CLOSURE pc {ins.pc}: child slot {ins.k} -> {target}; binding UNRESOLVED\n')
                    else:
                        lines.append(f'  -- CLOSURE pc {ins.pc}: child slot {ins.k} out of range; binding UNRESOLVED\n')
                lines.append(f'  {code}\n')
            if end >= start:
                next_block = order[block_index + 1][0] if block_index + 1 < len(order) else len(proto.instructions) + 1
                last = proto.instructions[end - 1]
                if last.canonical not in halt and end + 1 != next_block:
                    lines.append(f'  goto pc_{end + 1} -- original fallthrough\n')
        if len(proto.instructions) + 1 in labels:
            lines.append(f'  ::pc_{len(proto.instructions) + 1}::\n')
        lines.append('end\n')
    lines.append(f'\n-- UNRESOLVED entry, call bindings, guard behavior and {unresolved} lifted operations.\n')
    lines.append('-- UNRESOLVED categories (rendered operations; runtime guard is separate): ' +
                 ', '.join(f'{key}={categories[key]}' for key in (
                     'environment_lookup_or_write', 'unsupported_opcode_or_operands', 'upvalue_binding',
                     'control_flow_edge', 'closure_reconstruction', 'call_or_return_arity', 'other_operation')) + '\n')
    output = ''.join(lines)
    if len(output) > 8 * 1024 * 1024:
        raise Unsupported('output size limit')
    try:
        tree = _parse(output)
    except Exception as exc:
        raise Unsupported('generated Lua syntax invalid') from exc
    validate_control_flow(tree)
    return output, unresolved


def main(argv=None):
    parser = argparse.ArgumentParser(description='Experimental static ExVM partial Lua lift. Never executes Lua.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True)
    parser.add_argument('--detailed', action='store_true', help='include decoded opcode operands and tentative handler writes')
    parser.add_argument('--analysis-json', type=Path, help='write decoded CFG, reachability and uncertainty report to a new JSON file')
    parser.add_argument('--target', choices=('lua51', 'lua52', 'lua53', 'lua54', 'luau'), default='lua52',
                        help='compatibility subset; lua51/luau require fully structured control flow')
    add_options(parser)
    args = parser.parse_args(argv)
    try:
        expected_extension = '.luau' if args.target == 'luau' else '.lua'
        if args.output.suffix.lower() != expected_extension:
            raise Unsupported('only .lua output is supported; Luau does not support goto' if args.target != 'luau'
                              else 'Luau output must have a .luau extension')
        if args.input.resolve() == args.output.resolve() or args.input.stat().st_size > MAX_INPUT:
            raise Unsupported('invalid input or output')
        if args.analysis_json and (args.analysis_json.resolve() in (args.input.resolve(), args.output.resolve())
                                   or args.analysis_json.exists()):
            raise Unsupported('analysis report must be a new file distinct from input and output')
        with _cli_budget():
            program = decode(args.input.read_bytes().decode('utf8'))
            analysis_json = None
            if args.analysis_json:
                import json
                from analysis_v3 import analyze
                analysis_json = json.dumps(analyze(program), indent=2, ensure_ascii=True) + '\n'
                if len(analysis_json) > 16 * 1024 * 1024:
                    raise Unsupported('analysis report size limit')
            result, unresolved = lift(program, detailed=args.detailed)
            cleanup_failed = None
            try:
                # A partial lift is intentionally non-executable. Preserve its
                # top-level stop barrier even though cleanup is opt-in for all
                # other quarantined passes; the Discord bot validates this
                # exact notice before attaching the candidate.
                quarantine = set(args.quarantine)
                # These legacy passes can erase unknown handlers, assume host
                # globals, or invent capture bindings. Preserve uncertainty by
                # default; unknown regions must not become apparent facts.
                quarantine.update(('barrier', 'decoy', 'resolve', 'upvalues', 'entry', 'deadcode'))
                result, cleanup_report = cleanup(result, disabled_options(args), quarantine=quarantine)
            except Exception as exc:
                # The lifted candidate is already syntactically checked. Cleanup
                # is a readability pass only, so retain that candidate rather
                # than turning an optional cleanup failure into total failure.
                cleanup_failed = str(exc).replace('\n', ' ')[:240] or exc.__class__.__name__
                cleanup_report = None
            if args.target in ('lua51', 'luau'):
                from structure import structure_cleaned
                result, _ = structure_cleaned(result, target=args.target, no_strip_comments=True)
            else:
                validate_control_flow(_parse(result), args.target)
            with args.output.open('x', encoding='utf8', newline='\n') as output:
                output.write(result)
            if args.analysis_json:
                with args.analysis_json.open('x', encoding='utf8', newline='\n') as report_file:
                    report_file.write(analysis_json)
    except (OSError, UnicodeError, Unsupported, TimeoutError, MemoryError, RecursionError) as exc:
        parser.exit(1, f'Analysis failed: {exc}\n')
    print(f'Partial Lua written: {len(program.prototypes)} prototypes, {unresolved} unresolved operations.')
    print('UNRESOLVED: guards, environment, reachability and equivalence; output stops before execution.')
    if cleanup_failed is None:
        print('CLEANUP_STATUS=applied')
    else:
        print(f'CLEANUP_STATUS=failed;REASON={cleanup_failed}')
    if args.report:
        import sys
        if cleanup_report is not None:
            print(report_text(cleanup_report), file=sys.stderr)
        else:
            print(f'Cleanup failed; raw partial candidate retained: {cleanup_failed}', file=sys.stderr)


if __name__ == '__main__':
    main()
