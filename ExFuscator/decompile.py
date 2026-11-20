#!/usr/bin/env python3
"""Experimental static ExVM-to-Lua lifter; unresolved operations fail closed."""
import argparse
import math
from pathlib import Path
from exfuscator import _cli_budget, _parse, MAX_INPUT, Unsupported
from vm_constants import PoolRef
from vm_instructions import decode, OP_NAMES

BANNER = '''-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.
-- UNRESOLVED: wrapper guards, environment, runtime-dependent behavior and unsupported instructions.
-- This is a reading candidate only. It intentionally stops before executing the lift.
error("UNRESOLVED: runtime guards and environment have not been recovered")
local UNRESOLVED_ENV = nil
local UNRESOLVED_GETGLOBAL = nil
local UNRESOLVED_PACK, UNRESOLVED_UNPACK = nil, nil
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
        name = OP_NAMES[op] if 0 <= op < len(OP_NAMES) else f'DECOY_{op}'
        return f'error("UNRESOLVED: {name} at instruction {ins.pc}")', True
    def jump():
        return f'goto pc_{ins.jump_target}' if ins.jump_target is not None else None
    if op == 0: return f'{R(a)} = {R(b)}', False
    if op in (1, 2, 3): return f'{R(a)} = ' + ('nil', 'true', 'false')[op - 1], False
    if op == 4: return f'{R(a)} = {ins.s}', False
    if op == 5 and K(k) is not None: return f'{R(a)} = {K(k)}', False
    if op in (6, 7) and K(k) is not None:
        if op == 6: return f'{R(a)} = UNRESOLVED_ENV[{K(k)}] -- UNRESOLVED environment lookup', True
        return f'UNRESOLVED_ENV[{K(k)}] = {R(a)} -- UNRESOLVED global-write policy', True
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
        return f'{R(a + 1)}, {R(a)} = {R(b)}, {R(b)}[{K(k)}]', False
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
    if op == 50 and b > 0 and c > 0:
        args = ', '.join(R(i) for i in range(a + 1, a + b))
        call = f'{R(a)}({args})'
        if c == 1: return call, False
        return ', '.join(R(i) for i in range(a, a + c - 1)) + ' = ' + call, False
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
    if op == 53 and b > 0:
        return 'do return' + (' ' + ', '.join(R(i) for i in range(a, a + b - 1)) if b > 1 else '') + ' end', False
    if op == 56 and proto.header[1]:
        return f'{R(a)} = ...', False
    if op == 57 and b > 0:
        targets = ', '.join(R(i) for i in range(a, a + b))
        return f'{targets} = UNRESOLVED_UNPACK({R(a)}, {b}) -- UNRESOLVED packed results', True
    if op == 58 and closure is not None:
        target = closure(k)
        if target is not None:
            return f'{R(a)} = function(...) return {target}(...) end -- UNRESOLVED closure identity', True
    if op == 64 and K(k) is not None and K(b) is not None:
        # GETGF uses the VM's global resolver, not a proven host _G lookup.
        return f'{R(a)} = UNRESOLVED_GETGLOBAL({K(k)})[{K(b)}] -- UNRESOLVED global resolver', True
    if op == 66 and K(k) is not None: return f'do return {K(k)} end', False
    if op == 71 and K(k) is not None: return f'do return {R(b)}[{K(k)}] end', False
    if op == 75 and K(k) is not None and K(b) is not None:
        return f'{R(a)}[{K(k)}] = {K(b)}', False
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
    if op == 111:
        targets = [target for state, target in proto.flat if state == ins.s]
        if len(targets) == 1 and 1 <= targets[0] <= len(proto.instructions) + 1:
            return f'goto pc_{targets[0]}', False
    return fail()


def lift(program):
    lines = [BANNER]
    unresolved = 0
    if sum(len(p.instructions) for p in program.prototypes) > 65536:
        raise Unsupported('instruction count limit')
    total_statement_bytes = 0
    if len(program.prototypes) > 150:
        raise Unsupported('UNRESOLVED: too many prototypes for Lua local limits')
    if program.prototypes:
        lines.append('local ' + ', '.join(f'prototype_{i}' for i in range(len(program.prototypes))) + '\n')
    for index, proto in enumerate(program.prototypes):
        nparams, vararg, regbase, _, nregs, *_ = proto.header
        if nparams > 150 or regbase + nparams > 255:
            raise Unsupported('UNRESOLVED: prototype argument limit')
        args = [f'arg{i}' for i in range(1, nparams + 1)]
        if vararg: args.append('...')
        lines.append(f'\n-- Recovered prototype {index}; reachability and guards UNRESOLVED\n')
        lines.append(f'prototype_{index} = function({", ".join(args)})\n')
        registers = {regbase + i for i in range(1, nparams + 1)}
        statements = []
        def reg(i):
            if not 0 <= i <= 512:
                raise Unsupported('UNRESOLVED: invalid register index')
            registers.add(i)
            return f'r{i}'
        def closure(child_index):
            if not 1 <= child_index <= len(proto.children):
                return None
            child = proto.children[child_index - 1] - 1
            if not 0 <= child < len(program.prototypes) or program.prototypes[child].upvalues:
                return None
            return f'prototype_{child}'
        for ins in proto.instructions:
            code, unknown = _statement(ins, proto, program.pool, reg, closure)
            unresolved += int(unknown)
            total_statement_bytes += len(code)
            if total_statement_bytes > 8 * 1024 * 1024:
                raise Unsupported('output size limit')
            statements.append(code)
        if len(registers) + nparams <= 170:
            ordered = sorted(registers)
            for start in range(0, len(ordered), 12):
                lines.append('  local ' + ', '.join(f'r{i}' for i in ordered[start:start + 12]) + '\n')
            def name(i): return f'r{i}'
        else:
            import re
            lines.append('  local r = {} -- UNRESOLVED source variable names\n')
            statements = [re.sub(r'\br(\d+)\b', r'r[\1]', code) for code in statements]
            def name(i): return f'r[{i}]'
        for i in range(1, nparams + 1):
            lines.append(f'  {name(regbase + i)} = arg{i}\n')
        labels = {x.jump_target for x in proto.instructions if x.jump_target is not None}
        labels.update(target for _, target in proto.flat if 1 <= target <= len(proto.instructions) + 1)
        for ins, code in zip(proto.instructions, statements):
            if ins.pc in labels:
                lines.append(f'  ::pc_{ins.pc}::\n')
            lines.append(f'  {code}\n')
        if len(proto.instructions) + 1 in labels:
            lines.append(f'  ::pc_{len(proto.instructions) + 1}::\n')
        lines.append('end\n')
    lines.append(f'\n-- UNRESOLVED entry, call bindings, guard behavior and {unresolved} lifted operations.\n')
    output = ''.join(lines)
    if len(output) > 8 * 1024 * 1024:
        raise Unsupported('output size limit')
    try:
        _parse(output)
    except Exception as exc:
        raise Unsupported('generated Lua syntax invalid') from exc
    return output, unresolved


def main(argv=None):
    parser = argparse.ArgumentParser(description='Experimental static ExVM partial Lua lift. Never executes Lua.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        if args.output.suffix.lower() != '.lua':
            raise Unsupported('only .lua output is supported; Luau does not support goto')
        if args.input.resolve() == args.output.resolve() or args.input.stat().st_size > MAX_INPUT:
            raise Unsupported('invalid input or output')
        with _cli_budget():
            program = decode(args.input.read_bytes().decode('utf8'))
            result, unresolved = lift(program)
            with args.output.open('x', encoding='utf8', newline='\n') as output:
                output.write(result)
    except (OSError, UnicodeError, Unsupported, TimeoutError, MemoryError, RecursionError) as exc:
        parser.exit(1, f'Analysis failed: {exc}\n')
    print(f'Partial Lua written: {len(program.prototypes)} prototypes, {unresolved} unresolved operations.')
    print('UNRESOLVED: guards, environment, reachability and equivalence; output stops before execution.')


if __name__ == '__main__':
    main()
