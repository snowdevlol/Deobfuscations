# SPDX-License-Identifier: AGPL-3.0-only
# Lua 5.1 instruction formats and VM behavior studied from PUC-Rio Lua 5.1.5.
"""Conservative, non-executable Lua-like presentation of stock Lua 5.1 chunks.

This is not a decompiler, validator or emulator. Never executes submitted code.
"""
import base64
import binascii
import re
from luac_inspect import InvalidChunk
from pseudo_source import _quote, _clean

MAX_OUTPUT = 8 * 1024 * 1024
MAX_INLINE = 96
ARITH = {'ADD': '+', 'SUB': '-', 'MUL': '*', 'DIV': '/', 'MOD': '%', 'POW': '^'}
COMPARE = {'EQ': '==', 'LT': '<', 'LE': '<='}


def _constant(constants, index):
    if not 0 <= index < len(constants):
        return f'K[{index}] <out-of-range>'
    item = constants[index]
    kind = item['kind']
    if kind == 'nil': return 'nil'
    if kind == 'boolean': return 'true' if item['value'] else 'false'
    if kind == 'number':
        value = item['value']
        if re.fullmatch(r'-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?', value):
            return value
        return 'NUMBER_BITS(' + item['bytes_hex'] + ')'
    if kind == 'string':
        encoded = item['base64']
        if len(encoded) > 4 * ((MAX_INLINE + 2)//3):
            return f'K[{index}] <{item["bytes"]} bytes, omitted>'
        try:
            raw = base64.b64decode(encoded, validate=True)
        except (binascii.Error, ValueError):
            return f'K[{index}] <invalid>'
        return _quote(raw) if len(raw) <= MAX_INLINE else f'K[{index}] <{len(raw)} bytes, omitted>'
    return f'K[{index}] <unknown>'


def _rk(constants, value):
    return _constant(constants, value & 255) if value & 256 else f'r[{value}]'


def _target(instructions, position):
    if not 1 <= position <= len(instructions):
        return f'OUT_OF_RANGE({position})'
    if instructions[position-1]['role'] != 'instruction':
        return f'AUX_WORD({position})'
    return f'L{position}'


def _jump_pair(code, pos):
    # Lua 5.1 conditional instructions read the NEXT word as a jump, then
    # advance past it. Never assume the expected shape on a malformed chunk.
    if pos >= len(code): return None
    nxt = code[pos]
    if nxt['role'] != 'instruction' or nxt.get('name') != 'JMP': return None
    return pos + 2 + nxt['sbx'], pos + 2


def _call(a, b, c, name, pos):
    count = str(b-1) if b else f'top - {a} - 1'
    args = f'unpack(r, {a+1}, {a} + nargs_{pos})'
    call = f'r[{a}]({args})'
    if b and b <= 17:
        call = f'r[{a}](' + ', '.join(f'r[{a+i}]' for i in range(1, b)) + ')'
        prefix = f'top = {a+b}; '
    else:
        prefix = f'local nargs_{pos} = {count}; '
        if b:
            prefix += f'top = {a+b}; '
    if name == 'TAILCALL': return prefix + 'return ' + call
    if c == 1: return prefix + call + '; top = FRAME_TOP'
    if c == 0:
        return prefix + f'local results_{pos} = pack({call}); assign_results(r, {a}, results_{pos}, results_{pos}.count); top = {a} + results_{pos}.count'
    if c <= 17:
        return prefix + ', '.join(f'r[{a+i}]' for i in range(c-1)) + ' = ' + call + '; top = FRAME_TOP'
    return prefix + f'assign_results(r, {a}, pack({call}), {c-1}); top = FRAME_TOP'


def render(report, clean=False):
    lines, used = [], 0
    def emit(s=''):
        nonlocal used
        used += len(s.encode('utf-8')) + 1
        if used > MAX_OUTPUT: raise InvalidChunk('Lua pseudocode exceeds output limit')
        lines.append(s)
    emit('-- UNVERIFIED LUA 5.1 PSEUDOCODE; NOT ORIGINAL OR EXECUTABLE LUA.')
    emit('-- Standard VM semantics assumed; bytecode is not validated or executed.')
    emit('-- Registers are zero-based; env, top, upvalues and helpers are symbolic.')
    emit('-- Labels and jumps may be needed; AUX_WORD and UNLIFTED denote unresolved cases.')
    emit('-- All prototypes and physical words are shown; presence does not establish reachability.')
    for proto in report['prototypes']:
        constants, code = proto['constants'], proto['instructions']
        emit()
        emit(f'-- prototype {proto["index"]}: parameters={proto["parameters"]}, upvalues={proto["upvalue_count"]}, vararg_flags={proto["vararg_flags"]}')
        emit(f'function prototype_{proto["index"]}(...)  -- symbolic only')
        emit('  local r, top = capture_args_zero_based(...), SYMBOLIC_TOP')
        for row in code:
            p = row['position']
            if row['role'] != 'instruction':
                emit(f'  -- AUX_WORD({p}): {row["role"]} {row["word_hex"]} (not assumed executable)')
                continue
            name, a, b, c, bx, d = (row[k] for k in ('name', 'a', 'b', 'c', 'bx', 'sbx'))
            emit(f'  ::L{p}::  -- {name or "UNKNOWN"}, opcode={row["opcode"]}, word={row["word_hex"]}')
            ra, rb, rc = f'r[{a}]', f'r[{b}]', f'r[{c}]'
            kb, kc = _rk(constants, b), _rk(constants, c)
            kx = _constant(constants, bx)
            if name == 'MOVE': emit(f'  {ra} = {rb}')
            elif name == 'LOADK': emit(f'  {ra} = {kx}')
            elif name == 'LOADBOOL':
                emit(f'  {ra} = ' + ('true' if b else 'false'))
                if c: emit(f'  goto {_target(code, p+2)}')
            elif name == 'LOADNIL':
                if b >= a: emit(f'  clear_registers({a}, {b})  -- inclusive')
                else: emit(f'  UNLIFTED_LOADNIL({a}, {b})  -- reversed bounds')
            elif name == 'GETUPVAL': emit(f'  {ra} = upvalues[{b}]')
            elif name == 'SETUPVAL': emit(f'  upvalues[{b}] = {ra}')
            elif name == 'GETGLOBAL': emit(f'  {ra} = env[{kx}]')
            elif name == 'SETGLOBAL': emit(f'  env[{kx}] = {ra}')
            elif name == 'GETTABLE': emit(f'  {ra} = {rb}[{kc}]')
            elif name == 'SETTABLE': emit(f'  {ra}[{kb}] = {kc}')
            elif name == 'NEWTABLE': emit(f'  {ra} = {{}}')
            elif name == 'SELF':
                # Lua 5.1 writes R(A+1) before reading RK(C). This matters for
                # unusual aliasing bytecode even when normal compiler output
                # avoids that combination.
                emit(f'  r[{a+1}] = {rb}; {ra} = {rb}[{kc}]')
            elif name in ARITH: emit(f'  {ra} = {kb} {ARITH[name]} {kc}')
            elif name in ('UNM', 'NOT', 'LEN'):
                emit(f'  {ra} = ' + {'UNM': '-', 'NOT': 'not ', 'LEN': '#'}[name] + rb)
            elif name == 'CONCAT':
                if b < c:
                    emit(f'  {ra} = concat_registers(r, {b}, {c})  -- may modify intermediate registers')
                else:
                    emit(f'  UNLIFTED_CONCAT({a}, {b}, {c})  -- invalid or unsupported range')
            elif name == 'JMP': emit(f'  goto {_target(code, p+1+d)}')
            elif name in ('EQ', 'LT', 'LE', 'TEST', 'TESTSET'):
                pair = _jump_pair(code, p)
                if pair is None:
                    emit(f'  UNLIFTED_CONDITION({name}, a={a}, b={b}, c={c})  -- missing or invalid paired jump')
                else:
                    taken, skip = (_target(code, pair[0]), _target(code, pair[1]))
                    if name in COMPARE:
                        emit(f'  if bool01({kb} {COMPARE[name]} {kc}) == {a} then goto {taken} else goto {skip} end')
                    elif name == 'TEST':
                        emit(f'  if bool01(not {ra}) ~= {c} then goto {taken} else goto {skip} end')
                    else:
                        emit(f'  if bool01(not {rb}) ~= {c} then {ra} = {rb}; goto {taken} else goto {skip} end')
            elif name in ('CALL', 'TAILCALL'): emit('  ' + _call(a, b, c, name, p))
            elif name == 'RETURN':
                emit('  return unpack(r, ' + str(a) + ', ' + ('top - 1' if b == 0 else str(a+b-2)) + ')')
            elif name == 'FORPREP':
                emit(f'  prepare_numeric_for(r, {a})  -- numeric conversions and subtraction')
                emit(f'  goto {_target(code, p+1+d)}')
            elif name == 'FORLOOP':
                emit(f'  if numeric_for_step(r, {a}) then goto {_target(code, p+1+d)} else goto {_target(code, p+1)} end')
            elif name == 'TFORLOOP':
                pair = _jump_pair(code, p)
                if pair:
                    emit(f'  if generic_for_step(r, {a}, {c}) then goto {_target(code, pair[0])} else goto {_target(code, pair[1])} end')
                else: emit(f'  UNLIFTED_TFORLOOP({a}, {c})  -- missing or invalid paired jump')
            elif name == 'SETLIST':
                extra = code[p] if p < len(code) else None
                count = str(b) if b else f'top - {a} - 1'
                if c == 0 and (extra is None or extra['role'] != 'setlist-extra-word' or not 0 < extra['raw_value'] <= 0x7fffffff):
                    emit(f'  UNLIFTED_SETLIST({a}, {b}, {c})  -- missing or invalid extra word')
                else:
                    block = c if c else extra['raw_value']
                    if b == 0:
                        emit(f'  local count_{p} = {count}; top = FRAME_TOP; set_list(r, {a}, count_{p}, {block})  -- 50 entries per block')
                    else:
                        emit(f'  set_list(r, {a}, {count}, {block})  -- 50 entries per block')
            elif name == 'CLOSE': emit(f'  close_upvalues_from({a})')
            elif name == 'CLOSURE':
                if bx >= len(proto['children']):
                    emit(f'  {ra} = UNKNOWN_CLOSURE({bx})')
                else:
                    child = proto['children'][bx]
                    count = report['prototypes'][child]['upvalue_count']
                    capture = code[p:p+count]
                    if len(capture) != count or any(x['role'] != 'closure-capture-word' or x.get('name') not in ('MOVE', 'GETUPVAL') for x in capture):
                        emit(f'  {ra} = UNKNOWN_CLOSURE_CAPTURES(prototype_{child})')
                    elif count <= 16:
                        values = ', '.join(('capture_register(' if x['name'] == 'MOVE' else 'capture_upvalue(') + str(x['b']) + ')' for x in capture)
                        emit(f'  {ra} = closure(prototype_{child}, {{{values}}})')
                    else: emit(f'  {ra} = closure(prototype_{child}, CAPTURES_FROM_WORDS({p+1}, {count}))')
            elif name == 'VARARG':
                if b == 0: emit(f'  assign_varargs(r, {a}, vargs, nvargs); top = {a} + nvargs')
                else: emit(f'  assign_varargs(r, {a}, vargs, {b-1})')
            else:
                emit(f'  UNLIFTED({name or "UNKNOWN"}, opcode={row["opcode"]}, a={a}, b={b}, c={c})  -- continuation not proven')
        emit('end')
    text = '\n'.join(lines) + '\n'
    return _clean(text) if clean else text
