# SPDX-License-Identifier: AGPL-3.0-only
# Candidate VM semantics studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
"""Render a conservative, non-executable Lua-like view of candidate VM code.

Not a decompiler: registers, labels, unknown operations and decoys are retained.
The input is a locally produced analysis report, not Lua, and is never run.
"""
import base64
import binascii
import re

from inner_image import InvalidImage
from candidate_flow import analyze

MAX_OUTPUT = 8 * 1024 * 1024
MAX_INLINE = 96
MAX_ARGS = 16
OPS = {'ADD': '+', 'SUB': '-', 'MUL': '*', 'DIV': '/', 'MOD': '%',
       'POW': '^', 'CONCAT': '..', 'ADDK': '+', 'SUBK': '-', 'MULK': '*', 'DIVK': '/', 'MODK': '%'}
COMPARE = {'EQ': '==', 'NE': '~=', 'LT': '<', 'LE': '<=', 'GT': '>', 'GE': '>='}


def _quote(data):
    # Decimal byte escapes, always three digits, avoid escape-boundary ambiguity.
    return '"' + ''.join(chr(c) if 32 <= c <= 126 and c not in (34, 92)
                         else '\\"' if c == 34 else '\\\\' if c == 92
                         else f'\\{c:03d}' for c in data) + '"'


def _constant(constants, index):
    if not 0 <= index < len(constants):
        return f'K[{index}] <out-of-range>'
    entry = constants[index]
    kind = entry.get('kind')
    if kind in ('nil', 'false', 'true'):
        return kind
    if kind not in ('string', 'number') or 'candidate_base64' not in entry:
        return f'K[{index}] <unknown>'
    encoded = entry['candidate_base64']
    if len(encoded) > 4 * ((MAX_INLINE + 2) // 3):
        return f'K[{index}] <{entry.get("stored_bytes", "large")} bytes, omitted>'
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        return f'K[{index}] <invalid>'
    if len(raw) > MAX_INLINE:
        return f'K[{index}] <{len(raw)} bytes, omitted>'
    if kind == 'string':
        return _quote(raw)
    # Render only decimal numeric grammar as a literal; preserve others as data.
    if re.fullmatch(rb'-?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?', raw):
        return raw.decode('ascii')
    return 'number_bytes(' + _quote(raw) + ')'


def _label(target, size):
    return f'L{target}' if 1 <= target <= size else f'OUT_OF_RANGE({target})'


def _statement(ins, constants, proto, prototypes):
    """Translate a small subset, never substituting unknown values with guesses."""
    name, a, b, c, d = (ins['candidate_name'], ins['a'], ins['b'], ins['c'], ins['combined_signed_d'])
    ra, rb, rc = f'r[{a}]', f'r[{b}]', f'r[{c}]'
    k = lambda i: _constant(constants, i)
    if name == 'MOVE': return f'{ra} = {rb}'
    if name == 'LOADK': return f'{ra} = {k(d)}'
    if name == 'GETGLOBAL': return f'{ra} = env[{k(d)}]'
    if name == 'SETGLOBAL': return f'env[{k(d)}] = {ra}'
    if name == 'LOADBOOL': return f'{ra} = ' + ('false' if b == 0 else 'true')
    if name == 'LOADNIL': return f'clear_registers({a}, {a+d})  -- inclusive; candidate LOADNIL'
    if name == 'GETTABLE': return f'{ra} = {rb}[{rc}]'
    if name == 'SETTABLE': return f'{ra}[{rb}] = {rc}'
    if name == 'GETTABLEC': return f'{ra} = {rb}[{k(c)}]'
    if name == 'SETTABLEC': return f'{ra}[{k(c)}] = {rb}'
    if name in OPS:
        right = k(c) if name.endswith('K') else rc
        return f'{ra} = {rb} {OPS[name]} {right}'
    if name in ('UNM', 'NOT', 'LEN'):
        return f'{ra} = ' + {'UNM': '-', 'NOT': 'not ', 'LEN': '#'}[name] + rb
    if name == 'NEWTABLE': return f'{ra} = {{}}'
    if name == 'SELF':
        pos = ins['position']
        return f'local obj_{pos}, key_{pos} = {rb}, {rc}; r[{a+1}] = obj_{pos}; {ra} = obj_{pos}[key_{pos}]'
    if name == 'BOXGET': return f'{ra} = {rb}[CELL]'
    if name == 'BOXSET': return f'{ra}[CELL] = {rb}'
    if name == 'BOX': return f'{ra} = box({ra})'
    if name == 'GETUPVAL': return f'{ra} = upvalues[{b}][CELL]'
    if name == 'GETUPVALV': return f'{ra} = upvalues[{b}]'
    if name == 'SETUPVAL': return f'upvalues[{b}][CELL] = {ra}'
    if name == 'CLOSURE':
        children = proto['children']
        if not 0 <= d < len(children) or not 0 <= children[d] < len(prototypes):
            return f'{ra} = closure(UNKNOWN_CHILD({d}), UNKNOWN_CAPTURES)'
        child = children[d]
        captures = prototypes[child]['upvalues']
        if len(captures) > MAX_ARGS:
            capture_text = f'CAPTURES_FROM_DESCRIPTORS({child})'
        else:
            capture_text = '{' + ', '.join(
                f'r[{index}]' if kind in (1, 3) else f'upvalues[{index}]'
                for kind, index in captures) + '}'
        return f'{ra} = closure(prototype_{child}, {capture_text})  -- symbolic captures'
    if name == 'VARARG':
        if b == 0:
            return f'assign_varargs(r, {a}, vargs, nvargs); top = {a} + nvargs'
        return f'assign_varargs(r, {a}, vargs, {b-1})  -- pads missing values with nil'
    if name == 'SETLIST':
        count = str(b) if b else f'top - {a} - 1'
        pos = ins['position']
        return f'local list_{pos} = {ra}; for j = 1, {count} do list_{pos}[{c} + j] = r[{a} + j] end'
    if name == 'TFORCALL':
        pos = ins['position']
        return (f'local iterator_{pos} = {ra}; local values_{pos} = iterator_or_next(iterator_{pos}, '
                f'r[{a+1}], r[{a+2}]); for j = 1, {b} do r[{a+2} + j] = box(values_{pos}[j]) end')
    if name in ('CALL', 'TAILCALL') and 1 <= b <= MAX_ARGS+1:
        args = ', '.join(f'r[{a+i}]' for i in range(1, b))
        call = f'{ra}({args})'
        if name == 'TAILCALL': return f'return {call}'
        if c == 1: return call
        if 2 <= c <= MAX_ARGS+1:
            targets = ', '.join(f'r[{a+i}]' for i in range(c-1))
            return f'{targets} = {call}'
        pos = ins['position']
        if c == 0:
            return (f'local results_{pos} = pack({call}); top = {a} + results_{pos}.count; '
                    f'assign_results(r, {a}, results_{pos}, results_{pos}.count); '
                    f'clear_registers({a} + results_{pos}.count, {a+b-1})')
        return f'assign_results(r, {a}, pack({call}), {c-1})  -- fixed result count'
    if name in ('CALL', 'TAILCALL'):
        # b==0 reads through the previous top; large fixed argument lists stay
        # symbolic. The count must be captured before a dynamic-result call.
        pos = ins['position']
        count = f'top - {a} - 1' if b == 0 else str(b-1)
        args = f'unpack(r, {a+1}, {a} + nargs_{pos})'
        call = f'{ra}({args})'
        if name == 'TAILCALL':
            return f'local nargs_{pos} = {count}; return {call}'
        if c == 0:
            return (f'local nargs_{pos} = {count}; local results_{pos} = pack({call}); '
                    f'top = {a} + results_{pos}.count; assign_results(r, {a}, results_{pos}, results_{pos}.count); '
                    f'clear_registers({a} + results_{pos}.count, {a} + nargs_{pos})')
        if c == 1:
            return f'local nargs_{pos} = {count}; {call}'
        return f'local nargs_{pos} = {count}; assign_results(r, {a}, pack({call}), {c-1})'
    if name == 'RETURN' and 1 <= b <= MAX_ARGS+1:
        return 'return' + (' ' + ', '.join(f'r[{a+i}]' for i in range(b-1)) if b > 1 else '')
    if name == 'RETURN':
        return f'return unpack(r, {a}, ' + ('top - 1' if b == 0 else str(a+b-2)) + ')'
    if name in ('JMP', 'TFORPREP', 'TEST', 'TESTSET', 'FORPREP', 'FORLOOP', 'TFORLOOP') or name in COMPARE: return None
    return f'UNLIFTED({name or "UNKNOWN"}, a={a}, b={b}, c={c}, d={d}, opcode={ins["opcode"]})'


def _order(graph):
    # Follow fallthrough where possible; jump destinations come next rather than
    # displaying randomized physical order. Branches retain both successors.
    nodes, seen, order = graph['nodes'], set(), []
    pending = [1] if nodes else []
    while pending:
        pos = pending.pop()
        if pos in seen or not 1 <= pos <= len(nodes):
            continue
        seen.add(pos)
        order.append(pos)
        edges = nodes[pos-1]['successors']
        pending.extend(e['target'] for e in reversed(edges) if e['in_range'] and e['target'] not in seen)
    return order


def _hint(ins, constants, state):
    """Track only a tiny side-effect-free subset to suggest readable calls.

    This is not a sound symbolic executor. Hints are never used to construct
    control flow or omit VM instructions, and state is cleared at barriers.
    """
    name, a, b, c, d = ins['candidate_name'], ins['a'], ins['b'], ins['c'], ins['combined_signed_d']
    if name == 'LOADK':
        value = _constant(constants, d)
        if 0 <= d < len(constants) and constants[d].get('kind') in ('string', 'number', 'nil', 'false', 'true') and not (value.startswith('K[') or value.startswith('number_bytes(')):
            state[a] = (value, 'literal')
        else:
            state.pop(a, None)
    elif name == 'GETGLOBAL':
        value = _constant(constants, d)
        if 0 <= d < len(constants) and constants[d].get('kind') == 'string' and value.startswith('"'):
            state[a] = (f'env[{value}]', 'global')
        else:
            state.pop(a, None)
    elif name == 'MOVE':
        if b in state:
            state[a] = state[b]
        else:
            state.pop(a, None)
    elif name == 'LEN':
        item = state.get(b)
        if item and item[1] == 'literal' and item[0].startswith('"'):
            state[a] = ('#' + item[0], 'literal')
        else:
            state.pop(a, None)
    elif name in ('JMP', 'TFORPREP'):
        pass
    elif name == 'CALL' and 1 <= b <= MAX_ARGS+1:
        function = state.get(a)
        args = [state.get(a+i) for i in range(1, b)]
        hint = None
        if function and function[1] == 'global' and all(item and item[1] == 'literal' for item in args):
            hint = function[0] + '(' + ', '.join(item[0] for item in args) + ')'
        state.clear()
        return hint
    else:
        state.clear()
    return None


def _without_comment(line):
    """Strip generated line comments only; preserve dashes in quoted data."""
    quote, escaped = None, False
    for i, char in enumerate(line):
        if quote:
            if escaped:
                escaped = False
            elif char == '\\':
                escaped = True
            elif char == quote:
                quote = None
        elif char in ('"', "'"):
            quote = char
        elif char == '-' and line[i:i+2] == '--':
            return line[:i].rstrip()
    return line.rstrip('\r\n')


def _clean(text):
    """Remove comments and unreferenced labels, preserving unresolved markers.

    Input is our own generated, line-oriented pseudocode, not arbitrary Lua.
    CLI callers emit the non-executable/uncertainty warning separately on stderr.
    """
    from cleaner import strip_comments, validate_pseudocode_diagnostics, CleanError
    try:
        validate_pseudocode_diagnostics(text.encode('utf-8'))
    except CleanError as error:
        raise InvalidImage(f'pseudocode cleaner refused diagnostics: {error}') from error
    sections = re.split(r'(?=^-- prototype \d+:)', text, flags=re.MULTILINE)
    cleaned = []
    for section in sections[1:]:
        targets = set(re.findall(r'\bgoto L(\d+)\b', section))
        for line in section.splitlines():
            m = re.match(r'^  ::L(\d+)::  -- .*$', line)
            if m:
                if m.group(1) in targets:
                    cleaned.append(f'  ::L{m.group(1)}::')
                continue
            m = re.fullmatch(r'  -- AUX_WORD\((\d+)\): ([a-z-]+) ([0-9a-f]{8}) \(not assumed executable\)', line)
            if m:
                cleaned.append(f'  AUX_WORD({m.group(1)}, "{m.group(2)}", "{m.group(3)}")')
                continue
            if line == '  -- unknown frontier: continuation not inferred':
                cleaned.append('  UNRESOLVED_CONTINUATION()')
                continue
            prefix = '  -- UNRESOLVED successors: '
            if line.startswith(prefix):
                targets_text = line[len(prefix):]
                cleaned.append('  UNRESOLVED_SUCCESSORS(' + _quote(targets_text.encode('ascii')) + ')')
                continue
            plain = _without_comment(line)
            if plain.strip():
                cleaned.append(plain)
    result = '\n'.join(cleaned) + '\n'
    # Apply the shared lexical cleaner after converting uncertainty annotations
    # to explicit markers, so no comments can leak into delivered output.
    try:
        result, _ = strip_comments(result.encode('utf-8'))
    except CleanError as error:
        raise InvalidImage(f'pseudocode cleaner refused output: {error}') from error
    return result.decode('utf-8')


def render(prototypes, clean=False):
    if sum(len(p['instruction_candidates']) for p in prototypes) > 40000:
        raise InvalidImage('pseudo-source exceeds instruction limit')
    lines, size = [], 0
    def emit(line=''):
        nonlocal size
        size += len(line.encode('utf-8')) + 1
        if size > MAX_OUTPUT:
            raise InvalidImage('pseudo-source exceeds output limit')
        lines.append(line)
    emit('-- UNVERIFIED CANDIDATE PSEUDOCODE, NOT ORIGINAL OR EXECUTABLE LUA.')
    emit('-- Seed/layout/VM semantics assumed; code may be shuffled, modified, or decoy.')
    emit('-- Unvisited instructions are omitted, not proven unreachable; unknown opcodes stop traversal.')
    emit('-- r[] are VM registers, env is a symbolic environment, CELL/box and helpers are symbolic.')
    emit('-- pack preserves nils/count; assign_results/assign_varargs copy and pad nils.')
    emit('-- clear_registers endpoints are inclusive; iterator_or_next selects table-next or iterator call.')
    emit('-- Guards, errors, calls and host behavior are not fully modeled. Do not execute.')
    for proto in prototypes:
        instructions = proto['instruction_candidates']
        graph = analyze(instructions)
        order = _order(graph)
        constants = proto['constants']
        emit()
        emit(f'-- prototype {proto["index"]}: parameters={proto["parameters"]}, vararg={str(proto["vararg"]).lower()}, children={proto["children"]}')
        emit(f'-- upvalue descriptors [kind, index]: {proto["upvalues"]}')
        emit(f'-- displayed {len(order)}/{len(instructions)} candidate instructions; unknown frontier: {graph["unknown_frontier"]}')
        emit(f'function prototype_{proto["index"]}(...)  -- symbolic only')
        emit('  local r, nargs = capture_arguments(...)  -- one-based registers, including nil values')
        emit('  local top = 0  -- VM dynamic-result boundary')
        if proto['vararg']:
            emit(f'  local vargs, nvargs = capture_varargs({proto["parameters"]}, ...)  -- symbolic')
        else:
            emit('  local vargs, nvargs = nil, 0')
        incoming = [0] * (len(instructions) + 1)
        # Only the assumed graph is considered; omitted nodes may still matter
        # at runtime, hence every expression here remains a trace hint.
        for pos in order:
            node = graph['nodes'][pos-1]
            for edge in node['successors']:
                if edge['in_range']:
                    incoming[edge['target']] += 1
        state, previous_edges = {}, []
        for index, pos in enumerate(order):
            ins, node = instructions[pos-1], graph['nodes'][pos-1]
            next_shown = order[index+1] if index+1 < len(order) else None
            name = ins['candidate_name']
            emit(f'  ::L{pos}::  -- {name or "UNKNOWN"}, opcode={ins["opcode"]}, word={ins["word"]}')
            if len(previous_edges) != 1 or previous_edges[0]['target'] != pos or incoming[pos] != 1:
                state.clear()
            hint = _hint(ins, constants, state)
            if hint is not None:
                emit('  -- possible source-like call (unverified): ' + hint)
            statement = _statement(ins, constants, proto, prototypes)
            if statement is not None:
                emit('  ' + statement)
            edges = node['successors']
            previous_edges = edges
            if name in COMPARE and len(edges) == 2:
                expr = f'r[{ins["b"]}] {COMPARE[name]} r[{ins["c"]}]'
                emit(f'  if bool01({expr}) ~= {ins["a"]} then goto {_label(edges[1]["target"], len(instructions))} else goto {_label(edges[0]["target"], len(instructions))} end')
            elif name == 'TEST' and len(edges) == 2:
                emit(f'  if bool01(not r[{ins["a"]}]) == {ins["c"]} then goto {_label(edges[1]["target"], len(instructions))} else goto {_label(edges[0]["target"], len(instructions))} end')
            elif name == 'TESTSET' and len(edges) == 2:
                emit(f'  if bool01(r[{ins["b"]}]) == {ins["c"]} then r[{ins["a"]}] = r[{ins["b"]}]; goto {_label(edges[0]["target"], len(instructions))} else goto {_label(edges[1]["target"], len(instructions))} end')
            elif name in ('FORPREP', 'FORLOOP') and len(edges) == 2:
                a = ins['a']
                take, fall = (_label(edges[1]['target'], len(instructions)), _label(edges[0]['target'], len(instructions)))
                if name == 'FORPREP':
                    emit(f'  local init_{pos}, limit_{pos}, step_{pos} = r[{a}], r[{a+1}], r[{a+2}]')
                    emit(f'  local positive_{pos} = step_{pos} > 0')
                    emit(f'  local skip_{pos} = (positive_{pos} and init_{pos} > limit_{pos}) or (not positive_{pos} and init_{pos} < limit_{pos})')
                    emit(f'  if skip_{pos} then goto {take} else r[{a}] = init_{pos}; r[{a+3}] = init_{pos}; goto {fall} end')
                else:
                    emit(f'  local step_{pos} = r[{a+2}]; local idx_{pos} = r[{a}] + step_{pos}; local limit_{pos} = r[{a+1}]')
                    emit(f'  local positive_{pos} = step_{pos} > 0')
                    emit(f'  local again_{pos} = (positive_{pos} and idx_{pos} <= limit_{pos}) or (not positive_{pos} and idx_{pos} >= limit_{pos})')
                    emit(f'  if again_{pos} then r[{a}] = idx_{pos}; r[{a+3}] = idx_{pos}; goto {take} else goto {fall} end')
            elif name == 'TFORLOOP' and len(edges) == 2:
                a = ins['a']
                take, fall = (_label(edges[1]['target'], len(instructions)), _label(edges[0]['target'], len(instructions)))
                emit(f'  local value_{pos} = r[{a+3}][CELL]')
                emit(f'  if value_{pos} ~= nil then r[{a+2}] = value_{pos}; goto {take} else goto {fall} end')
            elif len(edges) == 1:
                target = edges[0]['target']
                if target != next_shown:
                    emit(f'  goto {_label(target, len(instructions))}')
                elif name in ('JMP', 'TFORPREP'):
                    emit(f'  -- candidate jump to L{target}')
            elif len(edges) > 1:
                emit('  -- UNRESOLVED successors: ' + ', '.join(_label(e['target'], len(instructions)) for e in edges))
            elif node['status'] == 'unknown-opcode':
                emit('  -- unknown frontier: continuation not inferred')
        emit('end')
    text = '\n'.join(lines) + '\n'
    return _clean(text) if clean else text
