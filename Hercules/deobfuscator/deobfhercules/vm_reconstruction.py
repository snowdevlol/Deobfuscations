"""Conservative source recovery from the Hercules VM CFG.

No expression substitution: registers are mutable locals and each instruction
is emitted in order. Only a finite, explicitly checked acyclic subset is
reconstructed. Unknown semantics, open result counts, upvalues, loops, and
malformed operands are reported instead of fabricated. All prototypes and raw
records remain available in the separate static report.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import List, Set

from .deserializer import Chunk, Instruction
from .vm_analysis import ProtoAnalysis


class Unsupported(Exception):
    pass


KEYWORDS = set('and break do else elseif end false for function if in local nil not or repeat return then true until while goto'.split())
BINARY = {'ADD': '+', 'SUB': '-', 'MUL': '*', 'DIV': '/', 'MOD': '%', 'POW': '^'}
UNARY = {'UNM': '-', 'NOT': 'not ', 'LEN': '#'}
SUPPORTED = {'MOVE', 'LOADK', 'LOADBOOL', 'LOADNIL', 'GETGLOBAL', 'SETGLOBAL',
             'GETTABLE', 'SETTABLE', 'NEWTABLE', 'SELF', 'CALL', 'RETURN',
             'JMP', 'EQ', 'LT', 'LE', 'TEST', 'TESTSET', 'SETLIST', 'GETUPVAL', 'SETUPVAL', 'TAILCALL'} | set(BINARY) | set(UNARY)


def literal(value) -> str:
    if value is None: return 'nil'
    if value is True: return 'true'
    if value is False: return 'false'
    if isinstance(value, (int, float)):
        if not math.isfinite(value): raise Unsupported('non-finite constant')
        # Preserve signed zero and floating-point exponent; do not fold.
        return repr(value)
    if isinstance(value, str):
        if any(ord(c) > 255 for c in value): raise Unsupported('non-byte string constant')
        parts = []
        for c in value:
            n = ord(c)
            if c == '"': parts.append('\\"')
            elif c == '\\': parts.append('\\\\')
            elif 32 <= n <= 126: parts.append(c)
            else: parts.append('\\%03d' % n)
        return '"' + ''.join(parts) + '"'
    raise Unsupported('unknown constant type')


def identifier(value) -> bool:
    return (isinstance(value, str) and value.isascii() and value.isidentifier()
            and value not in KEYWORDS and not value.startswith('__herc_'))


@dataclass
class Statement:
    text: str


@dataclass
class If:
    condition: str
    then_body: list
    else_body: list


@dataclass
class Reconstruction:
    source: str = ''
    translated: Set[int] = field(default_factory=set)
    branches: int = 0
    reason: str = ''


def render(nodes: list, depth: int = 1) -> List[str]:
    lines: List[str] = []
    for node in nodes:
        prefix = '    ' * depth
        if isinstance(node, Statement):
            lines.append(prefix + node.text)
        else:
            lines.append(prefix + 'if ' + node.condition + ' then')
            lines.extend(render(node.then_body, depth + 1))
            lines.append(prefix + 'else')
            lines.extend(render(node.else_body, depth + 1))
            lines.append(prefix + 'end')
    return lines


def reconstruct(analysis: ProtoAnalysis, total_work: list | None = None) -> Reconstruction:
    chunk = analysis.chunk
    result = Reconstruction()
    if analysis.issues:
        result.reason = analysis.issues[0]
        return result
    if chunk.MaxStack > 180 or chunk.Parameters > chunk.MaxStack:
        result.reason = 'unsupported register count or parameter count'
        return result
    if not analysis.reachable:
        result.reason = 'empty control flow'
        return result
    # Every reachable opcode must be understood; do not silently ignore a
    # non-terminating or alternate path just because another path returned.
    for pc in sorted(analysis.reachable):
        op = chunk.Instructions[pc]
        if op.opname not in SUPPORTED:
            result.reason = f'pc {pc}: unsupported {op.opname}'
            return result
        if op.unresolved:
            result.reason = f'pc {pc}: {op.unresolved[0]}'
            return result
    if analysis.back_edges:
        result.reason = 'cyclic control flow is not reconstructed'
        return result
    size_budget = [0]
    visited: Set[int] = set()
    branch_sites: Set[int] = set()

    def reg(num, defined):
        if not isinstance(num, int) or not 0 <= num < chunk.MaxStack:
            raise Unsupported(f'invalid register {num}')
        if num not in defined:
            raise Unsupported(f'unresolved register R{num}')
        return f'__herc_r{num}'

    def dst(num):
        if not isinstance(num, int) or not 0 <= num < chunk.MaxStack:
            raise Unsupported(f'invalid register R{num}')
        return f'__herc_r{num}'

    def operand(ins: Instruction, value, is_b: bool, defined):
        if ins.s if is_b else ins.a:
            idx = value - 256 if isinstance(value, int) else -1
            if not 0 <= idx < len(chunk.Constants): raise Unsupported(f'unresolved constant K{idx}')
            return literal(chunk.Constants[idx])
        return reg(value, defined)

    def trace(start: int, defined: Set[int], ancestors: Set[int], depth: int) -> list:
        if depth > 64: raise Unsupported('branch nesting exceeds 64')
        statements = []
        pc = start
        while True:
            if pc in ancestors: raise Unsupported('cyclic control flow')
            if pc not in analysis.edges: raise Unsupported(f'invalid control-flow target {pc}')
            size_budget[0] += 1
            if total_work is not None:
                total_work[0] += 1
                if total_work[0] > 200000:
                    raise Unsupported('aggregate reconstruction work budget exceeded')
            if size_budget[0] > 10000: raise Unsupported('structured output budget exceeded')
            ancestors.add(pc)
            visited.add(pc)
            ins = chunk.Instructions[pc]
            op = ins.opname
            A, B, C = ins.A, ins.B, ins.C
            nexts = analysis.edges[pc]
            if op in ('EQ', 'LT', 'LE', 'TEST', 'TESTSET'):
                if op in ('TEST', 'TESTSET'):
                    if C not in (0, 1): raise Unsupported(f'pc {pc}: invalid {op} flag')
                    val = reg(B if op == 'TESTSET' else A, defined)
                    cond = val if C else 'not ' + val
                else:
                    if A not in (0, 1): raise Unsupported(f'pc {pc}: invalid comparison flag')
                    symbol = {'EQ': '==', 'LT': '<', 'LE': '<='}[op]
                    expr = f'{operand(ins, B, True, defined)} {symbol} {operand(ins, C, False, defined)}'
                    cond = f'({expr})' if A else f'not ({expr})'
                branch_sites.add(pc)
                visited.add(pc + 1)  # branch consumes the paired JMP
                yes_defined = set(defined)
                assign = []
                if op == 'TESTSET':
                    assign = [Statement(f'{dst(A)} = {reg(B, defined)}')]
                    yes_defined.add(A)
                yes = assign + trace(nexts[0], yes_defined, set(ancestors), depth + 1)
                no = trace(nexts[1], set(defined), set(ancestors), depth + 1)
                statements.append(If(cond, yes, no))
                return statements
            if op == 'JMP':
                pc = nexts[0]
                continue
            expr = None
            if op == 'MOVE': expr = reg(B, defined)
            elif op in ('GETUPVAL', 'SETUPVAL'):
                if not isinstance(B, int) or not 0 <= B < chunk.Upvals:
                    raise Unsupported(f'pc {pc}: invalid upvalue U{B}')
                name = f'__herc_u{B}'
                if op == 'GETUPVAL': expr = name
                else: statements.append(Statement(f'{name} = {reg(A, defined)}'))
            elif op == 'LOADK':
                if not ins.g or ins.F is None or not 0 <= ins.F < len(chunk.Constants):
                    raise Unsupported(f'pc {pc}: unresolved LOADK')
                expr = literal(chunk.Constants[ins.F])
            elif op == 'LOADBOOL':
                if B not in (0, 1) or C not in (0, 1): raise Unsupported(f'pc {pc}: invalid LOADBOOL')
                expr = 'true' if B else 'false'
            elif op == 'LOADNIL':
                if B is None or B < A: raise Unsupported(f'pc {pc}: invalid LOADNIL range')
                dests = [dst(i) for i in range(A, B + 1)]
                statements.append(Statement(', '.join(dests) + ' = ' + ', '.join('nil' for _ in dests)))
                defined.update(range(A, B + 1))
            elif op in ('GETGLOBAL', 'SETGLOBAL'):
                if not ins.g or ins.F is None or not 0 <= ins.F < len(chunk.Constants): raise Unsupported(f'pc {pc}: unresolved global')
                name = chunk.Constants[ins.F]
                if not identifier(name): raise Unsupported(f'pc {pc}: non-identifier global')
                if op == 'GETGLOBAL': expr = name
                else: statements.append(Statement(f'{name} = {reg(A, defined)}'))
            elif op == 'NEWTABLE': expr = '{}'
            elif op == 'GETTABLE': expr = f'{reg(B, defined)}[{operand(ins, C, False, defined)}]'
            elif op == 'SETTABLE':
                statements.append(Statement(f'{reg(A, defined)}[{operand(ins, B, True, defined)}] = {operand(ins, C, False, defined)}'))
            elif op == 'SETLIST':
                if B is None or B == 0 or C is None:
                    raise Unsupported(f'pc {pc}: open SETLIST')
                block = C
                if C == 0:
                    block = chunk.Instructions[pc + 1].raw
                    visited.add(pc + 1)
                if block < 1 or block > 0x7fffffff:
                    raise Unsupported(f'pc {pc}: invalid SETLIST block')
                table = reg(A, defined)
                for j in range(1, B + 1):
                    statements.append(Statement(f'{table}[{(block - 1) * 50 + j}] = {reg(A + j, defined)}'))
            elif op == 'SELF':
                key = operand(ins, C, False, defined)
                obj = reg(B, defined)
                statements.append(Statement(f'do local __herc_key = {key}; {dst(A + 1)} = {obj}; {dst(A)} = {reg(B, defined)}[__herc_key] end'))
                defined.update((A, A + 1))
            elif op in BINARY:
                expr = f'({operand(ins, B, True, defined)} {BINARY[op]} {operand(ins, C, False, defined)})'
            elif op in UNARY: expr = f'({UNARY[op]}{reg(B, defined)})'
            elif op == 'CALL':
                if B is None or C is None or B == 0 or C == 0:
                    raise Unsupported(f'pc {pc}: open call arguments/results')
                fn = reg(A, defined)
                args = ', '.join(reg(A + j, defined) for j in range(1, B))
                call = f'{fn}({args})'
                if C == 1: statements.append(Statement(call))
                else:
                    dests = [dst(A + j) for j in range(C - 1)]
                    statements.append(Statement(', '.join(dests) + ' = ' + call))
                    defined.update(range(A, A + C - 1))
            elif op == 'TAILCALL':
                if B is None or B == 0: raise Unsupported(f'pc {pc}: open tail-call arguments')
                fn = reg(A, defined)
                args = ', '.join(reg(A + j, defined) for j in range(1, B))
                statements.append(Statement(f'return {fn}({args})'))
                return statements
            elif op == 'RETURN':
                if B is None or B == 0: raise Unsupported(f'pc {pc}: open return')
                values = ', '.join(reg(A + j, defined) for j in range(B - 1))
                statements.append(Statement('return' + (' ' + values if values else '')))
                return statements
            else: raise Unsupported(f'pc {pc}: unsupported {op}')
            if expr is not None:
                statements.append(Statement(f'{dst(A)} = {expr}'))
                defined.add(A)
            pc = nexts[0]

    try:
        body = trace(0, set(range(chunk.Parameters)), set(), 0)
        params = ', '.join(f'__herc_r{i}' for i in range(chunk.Parameters))
        locals_ = ', '.join(f'__herc_r{i}' for i in range(chunk.Parameters, chunk.MaxStack))
        header = [f'function({params})']
        if locals_: header.append('    local ' + locals_)
        result.source = '\n'.join(header + render(body) + ['end'])
        result.translated = visited
        result.branches = len(branch_sites)
    except (Unsupported, RecursionError) as exc:
        result.reason = str(exc) or 'reconstruction depth exceeded'
    return result
