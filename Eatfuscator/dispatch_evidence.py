# SPDX-License-Identifier: AGPL-3.0-only
# Syntax patterns studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
"""Bounded textual dispatch evidence, not a Lua parser or opcode disassembler."""
import hashlib
import re

from inner_image import InvalidImage
from loader_profile import ID, EXPR, VALUE, _value

COMPARISON = re.compile(rb'\b(if|elseif)\s+('+ID+rb')(==|~=)('+EXPR+rb')\s*then\b')
TOKEN = re.compile(rb'\b[A-Za-z_][A-Za-z0-9_]*\b')
MAX_BRANCH_BYTES = 16384
MAX_TOKENS = 4096
MAX_COMPARISONS = 128


def _equal_body(code, match):
    """Find the equality arm of a simple if using bounded block-keyword matching.

    Neither this token scan nor its result is a proof of Lua syntax or scope.
    `elseif` arms are not parsed; a ~= condition without an ordinary else has
    no extractable equality arm.
    """
    start = match.end()
    limit = min(len(code), start + MAX_BRANCH_BYTES)
    stack = []
    split = None
    for count, token in enumerate(TOKEN.finditer(code, start, limit), 1):
        if count > MAX_TOKENS:
            return None
        word = token.group()
        if word in (b'if', b'function', b'do', b'repeat'):
            stack.append(word)
            if len(stack) > 128:
                return None
        elif word == b'end':
            if stack:
                if stack.pop() == b'repeat':
                    return None
            else:
                if match.group(3) == b'==':
                    return (start, split[0] if split else token.start())
                if split and split[1] == b'else':
                    return (split[2], token.start())
                return None
        elif word == b'until':
            if not stack or stack.pop() != b'repeat':
                return None
        elif word in (b'else', b'elseif') and not stack and split is None:
            split = (token.start(), word, token.end())
    return None


def arithmetic_candidates(code, evidence, a, b, c):
    """Identify exact single-assignment arithmetic shapes, not verified handlers.

    A matching table name might not be the VM register table, and even an
    exact match might be unreachable or injected. Never use this as an opcode
    map or input to recovery without additional control-flow validation.
    """
    slot = lambda name: rb'\[\s*' + re.escape(name) + rb'\s*\]'
    table = rb'(?P<table>' + ID + rb')'
    pattern = re.compile(rb'\s*' + table + slot(a) + rb'\s*=\s*(?P=table)' + slot(b) +
                         rb'\s*(?P<operator>[+*/%\-])\s*(?P=table)' + slot(c) + rb'\s*;?\s*')
    names = {b'+': 'ADD', b'-': 'SUB', b'*': 'MUL', b'/': 'DIV', b'%': 'MOD'}
    found = []
    for row in evidence['comparisons']:
        arm = row['equal_arm']
        if arm is None:
            continue
        match = pattern.fullmatch(code[arm['start']:arm['end']])
        if match:
            found.append({'value': row['value'], 'candidate_name': names[match['operator']],
                          'condition_offset': row['condition_offset'],
                          'register_table_identifier': match['table'].decode('ascii')})
    by_name, by_value = {}, {}
    for row in found:
        by_name.setdefault(row['candidate_name'], set()).add(row['value'])
        by_value.setdefault(row['value'], set()).add(row['candidate_name'])
    conflicts = {
        'names_with_multiple_values': {name: sorted(values) for name, values in sorted(by_name.items()) if len(values) > 1},
        'values_with_multiple_names': {str(value): sorted(names) for value, names in sorted(by_value.items()) if len(names) > 1},
    }
    return {'classification': 'unverified-arithmetic-handler-shapes', 'candidates': found,
            'conflicts': conflicts,
            'warning': 'Exact syntactic shapes only: table identity, branch reachability and opcode semantics are not verified. Decoys and modified loaders may produce false candidates; do not use as an opcode map. Lack of conflicts does not establish correctness.'}


def collect(code, source, opcode_variable, start):
    """Collect comparison and equality-arm evidence within the bounded suffix.

    Values include injected decoys, nested and unreachable comparisons. The
    equality arm is a heuristic textual boundary and is not a resolved handler.
    """
    end = min(len(code), start + 40000)
    found = []
    for match in COMPARISON.finditer(code, start, end):
        if match.group(2) != opcode_variable:
            continue
        number = _value(VALUE.fullmatch(match.group(4)))
        if not 0 <= number <= 255:
            continue
        if len(found) >= MAX_COMPARISONS:
            raise InvalidImage('too many dispatch comparison candidates')
        bounds = _equal_body(code, match)
        record = {'value': number, 'operator': match.group(3).decode('ascii'),
                  'condition_offset': match.start(), 'equal_arm': None}
        if bounds is not None:
            lo, hi = bounds
            raw = source[lo:hi]
            record['equal_arm'] = {'start': lo, 'end': hi, 'bytes': len(raw),
                'sha256': hashlib.sha256(raw).hexdigest(),
                'source': raw.decode('utf-8', 'replace')}
        found.append(record)
    return {'classification': 'unverified-dispatch-text-evidence',
            'comparison_count': len(found), 'comparisons': found,
            'warning': 'Syntactic comparisons and equality-arm boundaries only; may include decoys or unreachable and nested code. Values are not named opcodes and no control flow or semantics is verified.'}
