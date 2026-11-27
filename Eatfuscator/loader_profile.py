# SPDX-License-Identifier: AGPL-3.0-only
# Decoder patterns studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
"""Bounded syntactic profile matcher for candidate VM word-field layout.

This is not a Lua parser and does not execute the loader. Matching syntax does
not prove reachability, runtime values, dispatch semantics or authenticity.
"""
import re
from inner_image import InvalidImage
from inspect_eat import MAX_LOADER

ID = rb'[A-Za-z_][A-Za-z0-9_]{0,63}'
SPACE = rb'\s*'
LOCAL = rb'local\s+'
NUMBER = rb'(?:0[xX][0-9a-fA-F]{1,8}|0[bB][01]{1,32}|[0-9]{1,10})'
EXPR = rb'(?:\('+NUMBER+rb'[+-]'+NUMBER+rb'\)|'+NUMBER+rb')'
VALUE = re.compile(rb'\(('+NUMBER+rb')([+-])('+NUMBER+rb')\)|'+NUMBER)
COMPARISON = re.compile(rb'(?:\bif|\belseif)\s+('+ID+rb')(?:==|~=)('+EXPR+rb')\s*then')
BINDING = re.compile(rb'local\s+('+ID+rb')=('+ID+rb')')

DECODER = re.compile(
    LOCAL+rb'(?P<q0>'+ID+rb')=(?P<st>'+ID+rb')\[(?P<one>'+ID+rb')\]'+SPACE+
    rb'(?P=st)\[(?P=one)\]=(?P=st)\[(?P<two>'+ID+rb')\]%(?P<base>'+ID+rb')'+SPACE+
    rb'(?P=st)\[(?P=two)\]=\((?P=st)\[(?P=two)\]-(?P=st)\[(?P=one)\]\)/(?P=base)'+SPACE+
    LOCAL+rb'(?P<q1>'+ID+rb')=(?P=st)\[(?P=one)\]'+SPACE+
    LOCAL+rb'(?P<q2>'+ID+rb')=(?P=st)\[(?P=two)\]%(?P=base)'+SPACE+
    LOCAL+rb'(?P<q3>'+ID+rb')=\(\((?P=st)\[(?P=two)\]-(?P=q2)\)/(?P=base)\)%(?P=base)'+SPACE+
    rb'(?P<bindings>(?:local\s+'+ID+rb'='+ID+SPACE+rb'){4})')


def code_only(data):
    """Mask quoted/long strings and comments without interpreting Lua code."""
    if not isinstance(data, bytes) or len(data) > MAX_LOADER:
        raise InvalidImage('loader exceeds size limit')
    out = bytearray(data)
    n, i = len(data), 0
    def long_open(start):
        if start >= n or data[start] != 91:
            return None
        j = start + 1
        while j < n and data[j] == 61:
            j += 1
            if j - start > 17:
                raise InvalidImage('unsupported long string delimiter')
        return j if j < n and data[j] == 91 else None
    while i < n:
        start = i
        if data.startswith(b'--', i):
            end_open = long_open(i+2)
            if end_open is not None:
                equals = end_open - (i+3)
                close = b']' + b'=' * equals + b']'
                end = data.find(close, end_open+1)
                if end < 0:
                    raise InvalidImage('unterminated long comment')
                i = end + len(close)
            else:
                end = data.find(b'\n', i+2)
                i = n if end < 0 else end
            out[start:i] = b' ' * (i-start)
        elif data[i] in (34, 39):
            quote = data[i]
            i += 1
            closed = False
            while i < n:
                if data[i] == 92:
                    i += 2
                elif data[i] == quote:
                    i += 1
                    closed = True
                    break
                else:
                    i += 1
            if not closed:
                raise InvalidImage('unterminated quoted string')
            out[start:i] = b' ' * (i-start)
        elif data[i] == 91 and (end_open := long_open(i)) is not None:
            equals = end_open - i - 1
            close = b']' + b'=' * equals + b']'
            end = data.find(close, end_open+1)
            if end < 0:
                raise InvalidImage('unterminated long string')
            i = end + len(close)
            out[start:i] = b' ' * (i-start)
        elif data[i] == 96:
            raise InvalidImage('unsupported backtick syntax')
        else:
            i += 1
    return bytes(out)


def _integer(text):
    return int(text, 16 if text.lower().startswith(b'0x') else 2 if text.lower().startswith(b'0b') else 10)


def _value(match):
    if match.group(1):
        left, right = _integer(match.group(1)), _integer(match.group(3))
        return left + right if match.group(2) == b'+' else left - right
    return _integer(match.group())


def _numbers(data):
    return {_value(m) for m in VALUE.finditer(data)}


def _analyze(code, match, source=None, include_handler_evidence=False, profile='legacy'):
    g = match.groupdict()
    names = [g['q0'], g['q1'], g['q2'], g['q3']]
    if len(set(names)) != 4 or len({g['one'], g['two'], g['base'], g['st']}) != 4:
        raise InvalidImage('ambiguous decoder symbols')
    bindings = dict(BINDING.findall(g['bindings']))
    if len(bindings) != 4 or set(bindings.values()) != set(names):
        raise InvalidImage('ambiguous field bindings')
    # Require the immediately preceding two byte-extraction assignments.
    st, one, two, base = [re.escape(g[k]) for k in ('st', 'one', 'two', 'base')]
    prefix = re.compile(rb'\b'+st+rb'\['+one+rb'\]=(?P<ins>'+ID+rb')%'+base+SPACE+
                        st+rb'\['+two+rb'\]=\((?P=ins)-'+st+rb'\['+one+rb'\]\)/'+base+SPACE+rb'\Z')
    if not prefix.search(code[max(0, match.start()-512):match.start()]):
        raise InvalidImage('byte extraction prefix not found')
    suffix = code[match.end():match.end()+40000]
    ds_pattern = re.compile(LOCAL+rb'('+ID+rb')=('+ID+rb')\+('+ID+rb')\*'+base+rb'-('+ID+rb')')
    ds_matches = list(ds_pattern.finditer(suffix[:4096]))
    if len(ds_matches) != 1:
        raise InvalidImage('ambiguous signed operand expression')
    ds = ds_matches[0]
    b, c = ds.group(2), ds.group(3)
    if b == c or b not in bindings or c not in bindings:
        raise InvalidImage('unsupported operand bindings')
    scores = {}
    for cm in COMPARISON.finditer(suffix):
        if cm.group(1) not in bindings or cm.group(1) in (b, c):
            continue
        number_match = VALUE.fullmatch(cm.group(2))
        number = _value(number_match)
        if 0 <= number <= 255:
            scores.setdefault(cm.group(1), set()).add(number)
    possible = [name for name, values in scores.items() if len(values) >= 40]
    if len(possible) != 1:
        raise InvalidImage('ambiguous opcode dispatch variable')
    op = possible[0]
    others = set(bindings) - {op, b, c}
    if len(others) != 1:
        raise InvalidImage('ambiguous A operand')
    a = others.pop()
    # Older pinned loaders dispatch the extracted fields directly; newer ones
    # unmask in the loop. This is only a syntax distinction, not proof of the
    # underlying image version or that any matched code is reachable.
    direct_dispatch = not suffix[:ds.start()].strip()
    if profile == '0.51.1':
        # Heuristic only: the helper's implementation, reachability and actual
        # dispatch are not verified. Never interpret a match as authentication.
        lead = suffix[:ds.start()]
        parts = []
        for field, name, prior in ((1, a, op), (2, b, a), (3, c, b)):
            pattern = (rb'\b'+re.escape(name)+rb'=\('+re.escape(name)+rb'-'
                       rb'(?P<helper>'+ID+rb')\((?P<proto>'+ID+rb'),'
                       rb'(?P<pc>'+ID+rb'-'+ID+rb'),(?P<field>'+EXPR+rb'),'
                       +re.escape(prior)+rb'\)\)%'+EXPR)
            found = list(re.finditer(pattern, lead))
            if len(found) != 1 or _value(VALUE.fullmatch(found[0]['field'])) != field:
                raise InvalidImage('unsupported 0.51.1 operand-call pattern')
            parts.append(found[0])
        if not (parts[0].end() <= parts[1].start() and parts[1].end() <= parts[2].start()):
            raise InvalidImage('unsupported 0.51.1 operand-call order')
        if any(len({part[key] for part in parts}) != 1 for key in ('helper', 'proto', 'pc')):
            raise InvalidImage('inconsistent 0.51.1 operand-call arguments')
        tail = lead[parts[2].end():]
        opcode = re.search(rb'\b'+re.escape(op)+rb'=\('+re.escape(op)+rb'-\(', tail)
        if not opcode or not {37, 53, 256, 17, 11, 255} <= _numbers(tail[opcode.start():]):
            raise InvalidImage('unrecognized 0.51.1 opcode-mask profile')
    elif not direct_dispatch:
        assignments = []
        for name in (a, b, c, op):
            assignment = re.search(rb'\b'+re.escape(name)+rb'=\('+re.escape(name)+rb'-\(', suffix[:ds.start()])
            if assignment is None:
                raise InvalidImage('unmasking assignment not found')
            assignments.append(assignment.start())
        if assignments != sorted(assignments) or len(set(assignments)) != 4:
            raise InvalidImage('unsupported unmasking order')
        for i, prior in enumerate((op, a, b)):
            part = suffix[assignments[i]:assignments[i+1]]
            if not re.search(rb'\b'+re.escape(prior)+rb'\b', part) or not {41, 67, 79, 3, 256, 13, 29, 47, 5} <= _numbers(part):
                raise InvalidImage('unrecognized operand-mask profile')
        if not {37, 53, 256, 17, 11, 255} <= _numbers(suffix[assignments[3]:ds.start()]):
            raise InvalidImage('unrecognized opcode-mask profile')
    layout = [names.index(bindings[name]) for name in (op, a, b, c)]
    result = {'classification': 'unverified-loader-pattern-layout', 'layout': layout,
              'decoder_offset': match.start(), 'dispatch_values_seen': len(scores[op]),
              'warning': 'Syntactic profile match, not a Lua execution or proof of runtime field layout. Modified, unreachable or forged code can match.'}
    if source is not None:
        from dispatch_evidence import collect
        result['dispatch_evidence'] = collect(code, source, op, match.end())
        if include_handler_evidence:
            from dispatch_evidence import arithmetic_candidates
            result['arithmetic_handler_evidence'] = arithmetic_candidates(code, result['dispatch_evidence'], a, b, c)
    return result


def infer_layout(loader, include_dispatch=False, include_handler_evidence=False, profile='legacy'):
    code = code_only(loader)
    matches, candidates = 0, []
    for match in DECODER.finditer(code):
        matches += 1
        if matches > 8:
            raise InvalidImage('too many decoder pattern candidates')
        try:
            candidates.append(_analyze(code, match, loader if include_dispatch or include_handler_evidence else None, include_handler_evidence, profile))
        except InvalidImage:
            continue
    if len(candidates) != 1:
        raise InvalidImage('expected exactly one supported decoder layout pattern')
    return candidates[0]
