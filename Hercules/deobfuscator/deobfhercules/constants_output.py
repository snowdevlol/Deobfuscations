"""Compact, bounded constants-only output; never executes decoded code."""
from __future__ import annotations

import json
import math

HEADER = 'HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM'
MAX_OUTPUT_BYTES = 6 * 1024 * 1024
MAX_STRING_CHARS = 1024 * 1024


def _value_text(value):
    if value is None:
        return 'nil'
    if value is True:
        return 'true'
    if value is False:
        return 'false'
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        if math.isnan(value): return 'NaN'
        if math.isinf(value): return '-Infinity' if value < 0 else 'Infinity'
        return repr(value)
    if isinstance(value, str):
        if len(value) > MAX_STRING_CHARS:
            return None
        # VM strings are byte-preserving Latin-1. Show real UTF-8 text when
        # reversible; otherwise escape individual bytes rather than guessing.
        try:
            raw = value.encode('latin-1')
        except UnicodeEncodeError:
            return json.dumps(value, ensure_ascii=False)
        try:
            return json.dumps(raw.decode('utf-8'), ensure_ascii=False)
        except UnicodeDecodeError:
            return json.dumps(value, ensure_ascii=True)
    return None


def constants_output(chunk, status, payload_kind='VM'):
    if status not in {'PARTIAL_SUCCESS', 'UNSUPPORTED_OPCODE', 'RECONSTRUCTION_ERROR'}:
        raise ValueError('invalid partial status')
    if chunk is None:
        raise ValueError('no decoded constants')
    pending = [chunk]
    all_chunks = []
    unresolved = 0
    has_empty = False
    while pending:
        current = pending.pop()
        all_chunks.append(current)
        unresolved += sum(len(ins.unresolved) for ins in current.Instructions)
        has_empty |= any(isinstance(value, str) and not value for value in current.Constants)
        pending.extend(reversed(current.Protos))
    warnings = len(getattr(chunk, 'wire_warnings', ()))
    prefix = [HEADER, f'Status: {status}']
    if unresolved or warnings:
        prefix.append(f'Warning: {unresolved} unresolved references; {warnings} inferred boundaries.')
    if has_empty and payload_kind != 'BytecodeEncoder':
        prefix.append('Warning: an empty wire string can represent nil in some VM wrappers.')
    prefix.append('')
    lines = prefix[:]
    used = sum(len(line.encode('utf-8')) + 1 for line in lines)
    seen = set()
    omitted = False
    full = False
    for current in all_chunks:
        for value in current.Constants:
            text = _value_text(value)
            if text is None:
                omitted = True
                continue
            if text in seen:
                continue
            size = len(text.encode('utf-8')) + 1
            if used + size > MAX_OUTPUT_BYTES - 128:
                omitted = full = True
                break
            seen.add(text)
            lines.append(text)
            used += size
        if full:
            break
    if not seen:
        lines.append('(No decoded constants.)')
    if omitted:
        lines.append('(Some constants were omitted because of output limits or unsupported values.)')
    return '\n'.join(lines) + '\n'
