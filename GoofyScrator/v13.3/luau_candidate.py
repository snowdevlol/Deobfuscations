#!/usr/bin/env python3
"""Render a disabled, editable Luau-shaped listing from unverified static VM IR.

This is NOT a semantically equivalent decompiler. Never executes input/output.
Unknown instructions, environment bindings, and unresolved values stay explicit.
"""
import argparse
import json
import os
from pathlib import Path
import sys

from constants_v13 import legacy_v11_shape
from inspect_v13 import MAX_INPUT, Unsupported, inspect, resource_limits
from vm_export import MAX_OUTPUT as MAX_JSON, export_document

MAX_OUTPUT = 8 * 1024 * 1024
MAX_BLOCKS = 20000
MAX_EXPR_DEPTH = 80
MAX_EXPR_WORK = 400000
HEADER = '-- GoofyScrator V13.3 BETA - UNVERIFIED LUAU CANDIDATE; NOT A RECOVERED PROGRAM'


def integer(value):
    if type(value) is not int or not 0 <= value <= 2**53 - 1:
        raise Unsupported('invalid VM integer')
    return value


def quote(data):
    if not isinstance(data, bytes) or len(data) > MAX_INPUT:
        raise Unsupported('invalid literal')
    return '"' + ''.join(chr(c) if 32 <= c <= 126 and c not in (34, 92)
                         else ('\\"' if c == 34 else '\\\\' if c == 92 else '\\%03d' % c)
                         for c in data) + '"'


def bytes_value(value):
    if not isinstance(value, dict) or set(value) != {'$bytes_hex'} or not isinstance(value['$bytes_hex'], str):
        raise Unsupported('invalid IR byte string')
    if len(value['$bytes_hex']) > 2 * MAX_INPUT:
        raise Unsupported('IR string too large')
    try:
        return bytes.fromhex(value['$bytes_hex'])
    except ValueError:
        raise Unsupported('invalid IR byte string') from None


def render(document):
    if not isinstance(document, dict) or document.get('schema') != 'goofy-v13-vm-export-v1' or document.get('status') != 'unverified_static_candidates_not_decompiled':
        raise Unsupported('unsupported VM data schema')
    lines, size, blocks_total, work = [], 0, 0, 0

    def add(line=''):
        nonlocal size
        size += len(line) + 1
        if size > MAX_OUTPUT or len(lines) >= 200000:
            raise Unsupported('Luau output limit exceeded')
        lines.append(line)

    def simple(obj):
        # JSON escaping makes every value safe inside one comment line.
        value = json.dumps(obj, ensure_ascii=True, separators=(',', ':'))
        if len(value) > MAX_INPUT:
            raise Unsupported('comment value too large')
        return value

    def expr(node, depth=0, target=False):
        nonlocal work
        work += 1
        if work > MAX_EXPR_WORK or depth > MAX_EXPR_DEPTH or not isinstance(node, dict):
            raise Unsupported('IR expression limit exceeded')
        kind, value, kids = node.get('kind'), node.get('value'), node.get('children')
        if not isinstance(kids, list) or len(kids) > 1024:
            raise Unsupported('invalid IR children')
        def child(n): return expr(kids[n], depth + 1)
        if target and kind not in ('target-register', 'target-cell', 'target-index', 'target-environment'):
            raise Unsupported('invalid assignment target')
        if kind in ('register', 'target-register', 'cell', 'target-cell') and not kids:
            return ('C' if 'cell' in kind else 'R') + '[' + str(integer(value)) + ']' + ('[1]' if 'cell' in kind else '')
        if target and kind == 'target-index' and len(kids) == 2:
            return '(' + child(0) + ')[' + child(1) + ']'
        if target and kind == 'target-environment' and len(kids) == 1:
            return 'E[' + child(0) + ']'
        if target:
            raise Unsupported('invalid assignment target')
        if kind == 'constant-string' and not kids:
            return quote(bytes_value(value))
        if kind in ('constant-number', 'constant-boolean') and not kids:
            return 'unknown(' + quote((kind + ' raw bytes: ' + bytes_value(value).hex()).encode('ascii')) + ')'
        if kind == 'constant-nil' and value is None and not kids:
            return 'unknown("unverified nil")'
        if kind == 'constant-lazy-bytes' and not kids:
            return 'unknown("unresolved lazy constant")'
        if kind == 'register' and not kids:
            return 'R[' + str(integer(value)) + ']'
        if kind == 'varargs' and not kids:
            return '...'
        if kind == 'closure' and not kids:
            return 'closure(' + str(integer(value)) + ', C)'
        if kind == 'single-value' and len(kids) == 1:
            return '(' + child(0) + ')'
        if kind == 'binary' and len(kids) == 2 and value in ('-', '..', '>', '+', '*', '<=', '~=', '/', '>=', '==', '^', '%', 'or', 'and'):
            return '(' + child(0) + ' ' + value + ' ' + child(1) + ')'
        if kind == 'unary' and len(kids) == 1 and value in ('-', '#', 'not'):
            return '(' + value + ' ' + child(0) + ')'
        if kind == 'environment-index' and len(kids) == 1:
            return 'E[' + child(0) + ']'
        if kind == 'index' and len(kids) == 2:
            return '(' + child(0) + ')[' + child(1) + ']'
        if kind == 'call' and kids:
            return '(' + child(0) + ')(' + ', '.join(expr(x, depth + 1) for x in kids[1:]) + ')'
        if kind == 'table':
            fields = []
            for field in kids:
                if not isinstance(field, dict) or not isinstance(field.get('children'), list):
                    raise Unsupported('invalid table field')
                f, k = field.get('kind'), field['children']
                if f == 'keyed-field' and len(k) == 2:
                    fields.append('[' + expr(k[0], depth + 1) + '] = ' + expr(k[1], depth + 1))
                elif f == 'array-field' and len(k) == 1:
                    fields.append(expr(k[0], depth + 1))
                else:
                    raise Unsupported('invalid table field')
            return '{' + ', '.join(fields) + '}'
        # Don't guess evaluation order or semantics for unsupported expressions.
        return 'unknown(' + quote(('expression: ' + str(kind)[:100]).encode('ascii', 'backslashreplace')) + ')'

    def statement(stmt):
        if not isinstance(stmt, dict) or not isinstance(stmt.get('expressions'), list):
            raise Unsupported('invalid statement IR')
        kind, values, count = stmt.get('kind'), stmt['expressions'], stmt.get('value')
        if len(values) > 1024:
            raise Unsupported('statement expression limit exceeded')
        if kind in ('assign', 'assign-initialize') and type(count) is int and 1 <= count <= len(values):
            targets, rhs = values[:count], values[count:]
            if kind == 'assign-initialize' and any(isinstance(x, dict) and x.get('kind') == 'target-cell' for x in targets):
                return 'unknown("cell initialization; see IR below")', False
            return ', '.join(expr(x, target=True) for x in targets) + ' = ' + (', '.join(expr(x) for x in rhs) if rhs else 'unknown("missing assignment values")'), False
        if kind == 'effect' and len(values) == 1 and values[0].get('kind') == 'call':
            return expr(values[0]), False
        if kind in ('return', 'tail-return'):
            return 'do return' + (' ' + ', '.join(expr(x) for x in values) if values else '') + ' end', True
        if kind in ('jump', 'branch'):
            return None, False
        return 'unknown(' + quote(('statement: ' + str(kind)[:100]).encode('ascii', 'backslashreplace')) + ')', False

    add(HEADER)
    add('-- Static reconstruction candidates only. Not runtime-equivalent; do not execute.')
    add('-- pc values are graph labels, not linear execution order. Constants and edges are unverified.')
    add('-- R = candidate registers; C = captured cells; E = unknown environment; unknown() = unresolved.')
    add('do error("Unverified candidate listing: edit and verify before use") end')
    add('local function unknown(...) error("Unresolved VM operation") end')
    add('local function closure(...) return unknown("unresolved closure binding") end')
    add('local functions = {}')
    stages = document.get('vm_stages')
    if not isinstance(stages, dict):
        raise Unsupported('missing VM stages')
    for stage in ('stage_0_candidate', 'stage_1_candidate', 'bootstrap'):
        vm = stages.get(stage, {}).get('vm')
        if not isinstance(vm, dict) or not isinstance(vm.get('prototypes'), list) or len(vm['prototypes']) > 10000:
            raise Unsupported('invalid VM prototypes')
        add('')
        add('-- ===== ' + stage + ' | candidate entry prototype ' + str(integer(vm.get('entry_prototype_id'))) + ' =====')
        add('functions.' + stage + ' = {}')
        seen_protos = set()
        for proto in vm['prototypes']:
            if not isinstance(proto, dict):
                raise Unsupported('invalid prototype')
            pid, entry = integer(proto.get('prototype_id')), integer(proto.get('entry_pc_label'))
            if pid in seen_protos:
                raise Unsupported('duplicate prototype')
            seen_protos.add(pid)
            blocks = proto.get('blocks_sorted_by_label_not_execution_order')
            if not isinstance(blocks, list) or not blocks:
                raise Unsupported('invalid blocks')
            blocks_total += len(blocks)
            if blocks_total > MAX_BLOCKS:
                raise Unsupported('block limit exceeded')
            add('-- prototype ' + str(pid) + '; parameter slots=' + simple(proto.get('parameter_slots'))
                + '; captured cells=' + simple(proto.get('upvalue_cell_ids')) + '; vararg candidate=' + simple(proto.get('vararg_candidate')))
            add('-- child prototype references (candidate): ' + simple(proto.get('child_prototypes_candidate')))
            add('functions.' + stage + '[' + str(pid) + '] = function(...)')
            add('    local R, C, E = {}, {}, nil -- placeholders; actual bindings are not proven')
            add('    local pc = ' + str(entry))
            add('    while true do')
            labels = set()
            for idx, block in enumerate(blocks):
                if not isinstance(block, dict):
                    raise Unsupported('invalid block')
                label, slot = integer(block.get('pc_label')), integer(block.get('instruction_slot'))
                if label in labels:
                    raise Unsupported('duplicate block label')
                labels.add(label)
                successors = block.get('successor_labels_raw')
                if not isinstance(successors, list) or len(successors) > 1024:
                    raise Unsupported('invalid successors')
                successors = [integer(x) for x in successors]
                add(('        if ' if idx == 0 else '        elseif ') + 'pc == ' + str(label) + ' then')
                add('            -- slot=' + str(slot) + '; opcode=' + simple(block.get('opcode_candidate'))
                    + '; compiler symbol=' + simple(block.get('compiler_symbol_candidate')))
                add('            -- operand slot refs=' + simple(block.get('operand_slot_refs'))
                    + '; constant refs=' + simple(block.get('referenced_constant_slots_candidate'))
                    + '; raw metadata=' + simple(block.get('metadata')))
                ir = block.get('statement_ir_candidate')
                stmt = ir.get('statement') if isinstance(ir, dict) and ir.get('status') == 'candidate' else None
                terminated = False
                if stmt is None:
                    add('            unknown("unmodeled instruction at slot ' + str(slot) + '")')
                else:
                    text, terminated = statement(stmt)
                    if text:
                        add('            ' + text)
                    # Preserve IR for instructions whose lowering remains unknown.
                    if text and 'unknown(' in text:
                        add('            -- unresolved candidate IR: ' + simple(stmt))
                if not terminated:
                    if stmt and stmt.get('kind') == 'branch' and len(successors) == 2 and len(stmt['expressions']) == 1:
                        condition = expr(stmt['expressions'][0])
                        if 'unknown(' in condition:
                            add('            -- unresolved candidate IR: ' + simple(stmt))
                        add('            if ' + condition + ' then pc = ' + str(successors[0]) + ' else pc = ' + str(successors[1]) + ' end -- candidate edge ordering')
                    elif len(successors) == 1 and successors[0] != 0:
                        add('            pc = ' + str(successors[0]) + ' -- candidate edge')
                    else:
                        add('            unknown("unresolved control flow; raw successors ' + ','.join(map(str, successors)) + '")')
            add('        else')
            add('            unknown("invalid or unresolved pc")')
            add('        end')
            add('    end')
            add('end')
    add('')
    add('-- Candidate constants: bytes are unverified, numbers/booleans have NOT been converted.')
    add('local candidate_constants = {}')
    for stage, name in (('stage_0_candidate', 'constants_stage_0_candidate'),
                        ('stage_1_candidate', 'constants_stage_1_candidate'),
                        ('bootstrap', 'constants_bootstrap_candidate')):
        records = document.get(name)
        if not isinstance(records, list) or len(records) > 10000:
            raise Unsupported('invalid constants')
        add('candidate_constants.' + stage + ' = {')
        used = set()
        for record in records:
            if not isinstance(record, dict):
                raise Unsupported('invalid constant record')
            slot = integer(record.get('slot'))
            if slot in used:
                raise Unsupported('duplicate constant slot')
            used.add(slot)
            kind = record.get('candidate_type') or 'unresolved'
            if not isinstance(kind, str) or len(kind) > 100:
                raise Unsupported('invalid constant type')
            kind_lua = quote(kind.encode('utf-8'))
            candidate = record.get('candidate_value_hex')
            value = 'nil' if candidate is None else quote(bytes_value({'$bytes_hex': candidate}))
            tag = record.get('tag')
            tag_lua = 'nil' if tag is None else str(integer(tag))
            add('    [' + str(slot) + '] = {kind = ' + kind_lua + ', raw_candidate_bytes = ' + value + ', tag = ' + tag_lua + '},')
        add('}')
    add('-- No entry prototype is invoked. No equivalence, runtime values, or working output is claimed.')
    add('return {functions = functions, candidate_constants = candidate_constants}')
    return '\n'.join(lines) + '\n'


def main(argv=None):
    parser = argparse.ArgumentParser(description='Produce a disabled, unverified Luau-shaped VM candidate listing.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True)
    parser.add_argument('--from-vm-json', action='store_true', help='read a previously exported VM data file instead of source')
    parser.add_argument('--accept-unverified-candidates', action='store_true', required=True)
    parser.add_argument('--bot-probe', action='store_true', help=argparse.SUPPRESS)
    args = parser.parse_args(argv)
    created = False
    try:
        resource_limits()
        if args.output.suffix.lower() not in ('.lua', '.luau'):
            raise Unsupported('output must be .lua or .luau')
        limit = MAX_JSON if args.from_vm_json else MAX_INPUT
        with args.input.open('rb') as source:
            raw = source.read(limit + 1)
        if not raw or len(raw) > limit:
            raise Unsupported('input size limit exceeded')
        if args.from_vm_json:
            document = json.loads(raw)
        else:
            try:
                text = raw.decode('ascii')
            except UnicodeDecodeError:
                if args.bot_probe:
                    try:
                        legacy_text = raw.decode('utf-8')
                    except UnicodeDecodeError:
                        raise Unsupported('unsupported input encoding') from None
                    if legacy_v11_shape(legacy_text):
                        print('GOOFY_V13_UNRECOGNIZED', file=sys.stderr)
                        return 2
                raise Unsupported('non-ASCII input is unsupported') from None
            if args.bot_probe:
                try:
                    inspect(text)
                except Unsupported as exc:
                    if str(exc) == 'inspection time limit exceeded':
                        raise
                    if legacy_v11_shape(text):
                        print('GOOFY_V13_UNRECOGNIZED', file=sys.stderr)
                        return 2
                    raise Unsupported('neither supported v13 nor legacy shape') from None
            document = export_document(text)
        listing = render(document)
        fd = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        created = True
        with os.fdopen(fd, 'w', encoding='ascii', newline='\n') as out:
            out.write(listing)
        print('Wrote disabled, unverified Luau candidate; not recovered source.')
        return 0
    except Exception:
        if created:
            try: args.output.unlink()
            except OSError: pass
        print('Luau candidate failed or is unsupported.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
