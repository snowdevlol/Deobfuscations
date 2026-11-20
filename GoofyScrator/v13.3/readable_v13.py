#!/usr/bin/env python3
"""Best-effort structured Luau candidate for the researched Goofy VM.

This is explicitly conditional: decoder bindings, environment, literals and VM
semantics are not proved. Unsupported functions/expressions are left as errors,
never silently replaced by guessed behavior. The input and output are not run.
"""
import argparse
import contextlib
import io
from pathlib import Path
import os
import re
import sys

from candidate_listing import extract_candidate_data
from cfg_structurer import FlatBlock, structure_acyclic
from vm_cache import resolve_caches
from vm_statements import StatementModel
from constants_v13 import legacy_v11_shape
from inspect_v13 import MAX_INPUT, Unsupported, inspect, resource_limits
from vm_model import Expr, ExpressionModel
from vm_statements import Stmt
from string_unwrap_v13 import _int_constant, make_candidate_decoder

HEADER = '-- GoofyScrator V13.3 BETA - UNVERIFIED STRUCTURED LUAU CANDIDATE'
MAX_OUTPUT = 8 * 1024 * 1024
MAX_FUNCTION_LINES = 12000
MAX_NODES = 30000
MAX_DEPTH = 100
LUA_KEYWORDS = frozenset('and break do else elseif end false for function if in local nil not or repeat return then true until while continue type export'.split())


def number(value):
    if type(value) is not int or not 0 <= value <= 2**53 - 1:
        raise Unsupported('invalid identifier')
    return str(value)


def quote(data):
    if not isinstance(data, bytes) or len(data) > MAX_INPUT // 2:
        raise Unsupported('unsupported literal')
    return '"' + ''.join(chr(x) if 32 <= x <= 126 and x not in (34, 92)
                         else ('\\"' if x == 34 else '\\\\' if x == 92 else '\\%03d' % x)
                         for x in data) + '"'


def identifier_literal(value):
    match = re.fullmatch(r'"([A-Za-z_][A-Za-z_0-9]*)"', value)
    return match.group(1) if match and match.group(1) not in LUA_KEYWORDS else None


def base_expression(value):
    if re.fullmatch(r'(?:r_[0-9]+|L_[0-9]+|environment|cells\[[0-9]+\]\[1\]|environment_cell\[1\])', value):
        return value
    return '(' + value + ')'


def index_expression(base, key):
    name = identifier_literal(key)
    return base_expression(base) + ('.' + name if name else '[' + key + ']')


class ConservativeExpressionModel(ExpressionModel):
    """Keep unknown tags symbolic rather than converting them to nil."""
    def __init__(self, original, records):
        self.unresolved = {slot for slot, record in records.items()
                           if record[0] in ('unknown-tag', 'unresolved-lazy')}
        mapping = {name: opcode for opcode, name in original.names.items()}
        super().__init__(original.slots, original.operands, original.metadata,
                         mapping, original.constants)

    def _model(self, index):
        if index in self.unresolved and self.operation(index) == 'J':
            self.args(index, 0)
            return Expr('unresolved-constant', index)
        return super()._model(index)


class Renderer:
    def __init__(self, prototype, graph, decoder=None, used_factories=None):
        self.proto = prototype
        self.decoder = decoder
        self.used_factories = used_factories
        self.graph = graph
        self.lines = []
        self.visits = 0
        self.registers = set()
        self.mode = prototype.get(b'j')
        if type(self.mode) is not int or self.mode not in (0, 1):
            raise Unsupported('invalid vararg mode')
        params, captures, cell_params = prototype.get(b'X'), prototype.get(b'p'), prototype.get(b'J')
        if not isinstance(params, list) or len(params) > 64 or len(set(params)) != len(params):
            raise Unsupported('invalid parameters')
        if not isinstance(captures, list) or len(captures) > 1000 or len(set(captures)) != len(captures):
            raise Unsupported('invalid captures')
        if cell_params == []:
            cell_params = {}
        if not isinstance(cell_params, dict) or any(type(v) is not bool for v in cell_params.values()):
            raise Unsupported('invalid parameter cells')
        for x in params + captures + list(cell_params):
            number(x)
        self.params, self.captures, self.cell_params = params, captures, cell_params
        for param in params:
            if not cell_params.get(param):
                self.registers.add(param)
        if isinstance(graph, dict):
            for block in graph.values():
                self.collect_stmt(block.statement)
        else:
            self.collect(graph, set())
        if len(self.registers) > 100:
            raise Unsupported('too many register locals')

    def add(self, depth, text):
        if len(self.lines) >= MAX_FUNCTION_LINES or len(text) > MAX_INPUT:
            raise Unsupported('function output limit exceeded')
        self.lines.append('    ' * depth + text)

    def collect_expr(self, e, depth=0):
        if depth > MAX_DEPTH or not isinstance(e, Expr):
            raise Unsupported('invalid expression')
        if e.kind in ('register', 'target-register'):
            number(e.value)
            self.registers.add(e.value)
        for c in e.children:
            self.collect_expr(c, depth + 1)

    def collect_stmt(self, stmt, depth=0):
        if depth > MAX_DEPTH or not isinstance(stmt, Stmt):
            raise Unsupported('invalid statement')
        if stmt.kind == 'fused-write' and stmt.value[0] == 'register':
            number(stmt.value[1])
            self.registers.add(stmt.value[1])
        if stmt.kind == 'cached-assignment' and stmt.value[0] == 0:
            number(stmt.value[1])
            self.registers.add(stmt.value[1])
        for e in stmt.expressions:
            self.collect_expr(e)
        for s in stmt.children:
            self.collect_stmt(s, depth + 1)

    def collect(self, graph, seen):
        stack = [graph]
        while stack:
            node = stack.pop()
            ident = id(node)
            if ident in seen:
                continue
            seen.add(ident)
            if len(seen) > MAX_NODES:
                raise Unsupported('graph limit exceeded')
            self.collect_stmt(node.statement)
            stack.extend(node.successors)

    def expression(self, e, depth=0):
        if depth >= MAX_DEPTH or not isinstance(e, Expr):
            raise Unsupported('expression depth exceeded')
        if self.decoder is not None:
            candidate = self.decoder.candidate(e)
            if candidate is not None:
                return quote(candidate)
        kind, v, c = e.kind, e.value, e.children
        def child(i): return self.expression(c[i], depth + 1)
        if kind in ('register', 'target-register') and not c:
            return 'r_' + number(v)
        if kind in ('cell', 'target-cell') and not c:
            return 'cells[' + number(v) + '][1]'
        if kind == 'constant-string' and not c:
            return quote(v)
        if kind == 'constant-number' and not c and isinstance(v, bytes):
            if 1 <= len(v) <= 16 and v.isdigit() and int(v) <= 2**53 - 1:
                return str(int(v))
            return 'unresolved("numeric constant")'
        if kind in ('constant-boolean', 'constant-lazy-bytes', 'constant-nil'):
            return 'unresolved(' + quote(('unverified ' + kind).encode()) + ')'
        if kind == 'unresolved-constant' and not c:
            return 'unresolved("constant slot ' + number(v) + '")'
        if kind == 'varargs' and not c:
            return '...' if self.mode == 1 else 'unresolved("unexpected varargs")'
        if kind == 'loop-variable' and not c and isinstance(v, tuple) and len(v) == 2:
            return 'loop_' + number(v[0]) + '_' + number(v[1])
        if kind == 'closure' and not c:
            if self.used_factories is not None:
                self.used_factories.add(v)
            return 'factories[' + number(v) + '](cells, environment_cell[1])'
        if kind == 'single-value' and len(c) == 1:
            result = child(0)
            if re.fullmatch(r'(?:[0-9]+|"(?:\\.|[^"\\])*")', result):
                return result  # literals cannot expand to multiple results
            return '(' + result + ')'
        if kind == 'binary' and len(c) == 2 and v in ('-', '..', '>', '+', '*', '<=', '~=', '/', '>=', '==', '^', '%', 'or', 'and'):
            try:
                return str(_int_constant(e))
            except Unsupported:
                return '(' + child(0) + ' ' + v + ' ' + child(1) + ')'
        if kind == 'unary' and len(c) == 1 and v in ('-', '#', 'not'):
            return '(' + v + ' ' + child(0) + ')'
        if kind == 'index' and len(c) == 2:
            return index_expression(child(0), child(1))
        if kind == 'environment-index' and len(c) == 1:
            return index_expression('environment_cell[1]', child(0))
        if kind == 'call' and c:
            return base_expression(child(0)) + '(' + ', '.join(self.expression(x, depth + 1) for x in c[1:]) + ')'
        if kind == 'method-call' and len(c) >= 2 and c[1].kind == 'constant-string':
            try:
                method = c[1].value.decode('ascii')
            except (UnicodeError, AttributeError):
                method = ''
            if re.fullmatch(r'[A-Za-z_][A-Za-z_0-9]*', method) and method not in LUA_KEYWORDS:
                return base_expression(child(0)) + ':' + method + '(' + ', '.join(self.expression(x, depth + 1) for x in c[2:]) + ')'
        if kind == 'table':
            fields = []
            for f in c:
                if f.kind == 'keyed-field' and len(f.children) == 2:
                    key = self.expression(f.children[0], depth + 1)
                    name = identifier_literal(key)
                    fields.append((name if name else '[' + key + ']') + ' = ' + self.expression(f.children[1], depth + 1))
                elif f.kind == 'array-field' and len(f.children) == 1:
                    fields.append(self.expression(f.children[0], depth + 1))
                else:
                    raise Unsupported('invalid table expression')
            return '{' + ', '.join(fields) + '}'
        # Deliberately do not guess evaluation order for methods/conditionals.
        return 'unresolved(' + quote(('expression ' + str(kind)[:80]).encode('ascii', 'backslashreplace')) + ')'

    def assignment(self, stmt, depth):
        count, es = stmt.value, stmt.expressions
        if type(count) is not int or not 1 <= count <= 64 or count > len(es):
            raise Unsupported('invalid assignment')
        targets, values = es[:count], es[count:]
        if stmt.kind == 'assign-initialize' and any(t.kind in ('target-index', 'target-environment') for t in targets):
            self.add(depth, 'unresolved("indexed initialization")')
            return
        # The general VM assignment handler indexes an empty result packet,
        # producing nil for each target. This follows the audited VM shape.
        rhs = ', '.join(self.expression(e) for e in values) if values else 'nil'
        if all(t.kind == 'target-register' for t in targets) and len({t.value for t in targets}) == len(targets):
            self.add(depth, ', '.join(self.expression(t) for t in targets) + ' = ' + rhs)
            return
        self.add(depth, 'do')
        for i, target in enumerate(targets, 1):
            if target.kind == 'target-index' and len(target.children) == 2:
                self.add(depth + 1, 'local object_' + str(i) + ' = ' + self.expression(target.children[0]))
                self.add(depth + 1, 'local key_' + str(i) + ' = ' + self.expression(target.children[1]))
            elif target.kind == 'target-environment' and len(target.children) == 1:
                self.add(depth + 1, 'local object_' + str(i) + ' = environment_cell[1]')
                self.add(depth + 1, 'local key_' + str(i) + ' = ' + self.expression(target.children[0]))
            elif target.kind not in ('target-register', 'target-cell'):
                raise Unsupported('unsupported assignment target')
        single_cell = stmt.kind == 'assign' and count == 1 and len(values) == 1 and targets[0].kind == 'target-cell'
        if single_cell:
            self.add(depth + 1, 'local original_cell = cells[' + number(targets[0].value) + ']')
        values_names = ['value_' + str(i) for i in range(1, count + 1)]
        self.add(depth + 1, 'local ' + ', '.join(values_names) + ' = ' + rhs)
        for i, (target, name) in enumerate(zip(targets, values_names), 1):
            if target.kind == 'target-register':
                lhs = self.expression(target)
            elif target.kind == 'target-cell':
                if stmt.kind == 'assign-initialize':
                    lhs, name = 'cells[' + number(target.value) + ']', '{' + name + '}'
                else:
                    lhs = 'original_cell[1]' if single_cell else 'cells[' + number(target.value) + '][1]'
            else:
                lhs = 'object_' + str(i) + '[key_' + str(i) + ']'
            self.add(depth + 1, lhs + ' = ' + name)
        self.add(depth, 'end')

    def statement(self, stmt, depth):
        kind = stmt.kind
        if kind in ('jump', 'branch', 'cache-setup'):
            return
        if kind in ('assign', 'assign-initialize'):
            self.assignment(stmt, depth)
        elif kind == 'fused':
            for item in stmt.children:
                self.statement(item, depth)
        elif kind == 'fused-write' and len(stmt.expressions) == 1:
            action, slot = stmt.value
            value = self.expression(stmt.expressions[0])
            if action == 'register':
                self.add(depth, 'r_' + number(slot) + ' = ' + value)
            elif action == 'cell-new':
                self.add(depth, 'cells[' + number(slot) + '] = {' + value + '}')
            elif action == 'cell-write':
                # Preserve the cell reference across RHS evaluation.
                self.add(depth, 'do')
                self.add(depth + 1, 'local target_cell = cells[' + number(slot) + ']')
                self.add(depth + 1, 'local value = ' + value)
                self.add(depth + 1, 'target_cell[1] = value')
                self.add(depth, 'end')
            else:
                raise Unsupported('unsupported fused write')
        elif kind == 'cached-assignment' and len(stmt.expressions) == 1:
            mode, slot = stmt.value
            if mode not in (0, 1, 2):
                raise Unsupported('invalid cache target')
            value = self.expression(stmt.expressions[0])
            self.add(depth, 'do')
            self.add(depth + 1, 'local value = ' + value)
            target = 'r_' + number(slot) if mode == 0 else 'cells[' + number(slot) + ']' + ('[1]' if mode == 1 else '')
            self.add(depth + 1, target + ' = ' + ('{value}' if mode == 2 else 'value'))
            self.add(depth, 'end')
        elif kind == 'initialize-then-assign' and len(stmt.expressions) == 2:
            target, value = stmt.expressions
            if target.kind == 'target-register':
                name = self.expression(target)
                self.add(depth, name + ' = nil')
                self.add(depth, name + ' = ' + self.expression(value))
            elif target.kind == 'target-cell':
                name = 'cells[' + number(target.value) + ']'
                self.add(depth, name + ' = {nil}')
                self.add(depth, 'do')
                self.add(depth + 1, 'local value = ' + self.expression(value))
                self.add(depth + 1, name + '[1] = value')
                self.add(depth, 'end')
            else:
                self.add(depth, 'unresolved("initialize then assign target")')
        elif kind == 'effect' and len(stmt.expressions) == 1:
            expr = stmt.expressions[0]
            if expr.kind in ('call', 'method-call') and not self.expression(expr).startswith('unresolved('):
                self.add(depth, "do local _discard = " + self.expression(expr) + " end")
            else:
                self.add(depth, 'unresolved("effect expression")')
        elif kind in ('return', 'tail-return'):
            self.add(depth, 'return' + (' ' + ', '.join(self.expression(e) for e in stmt.expressions) if stmt.expressions else ''))
        else:
            self.add(depth, 'unresolved(' + quote(('statement ' + kind).encode('ascii')) + ')')

    def walk(self, graph, depth=2):
        self.visits += 1
        if self.visits > MAX_NODES or depth >= MAX_DEPTH:
            raise Unsupported('structured rendering limit exceeded')
        stmt = graph.statement
        if stmt.kind == 'branch':
            if len(stmt.expressions) != 1 or len(graph.successors) != 2:
                raise Unsupported('invalid branch')
            self.add(depth, 'if ' + self.expression(stmt.expressions[0]) + ' then')
            self.walk(graph.successors[0], depth + 1)
            self.add(depth, 'else')
            self.walk(graph.successors[1], depth + 1)
            self.add(depth, 'end')
            return
        self.statement(stmt, depth)
        if stmt.kind in ('return', 'tail-return'):
            return
        if len(graph.successors) != 1:
            raise Unsupported('invalid statement continuation')
        self.walk(graph.successors[0], depth)

    def render(self, pid):
        self.add(0, 'factories[' + number(pid) + '] = function(parent_cells, inherited_environment)')
        self.add(1, 'local captured_cells = {}')
        for slot in self.captures:
            self.add(1, 'captured_cells[' + number(slot) + '] = parent_cells[' + number(slot) + ']')
        self.add(1, 'local environment_cell = {inherited_environment}')
        args = ['arg_' + str(i) for i in range(1, len(self.params) + 1)]
        self.add(1, 'return function(' + ', '.join(args + (['...'] if self.mode else [])) + ')')
        self.add(2, 'local cells = {}')
        for slot in self.captures:
            self.add(2, 'cells[' + number(slot) + '] = captured_cells[' + number(slot) + ']')
        if self.registers:
            self.add(2, 'local ' + ', '.join('r_' + number(slot) for slot in sorted(self.registers)))
        for slot, arg in zip(self.params, args):
            if self.cell_params.get(slot):
                self.add(2, 'cells[' + number(slot) + '] = {' + arg + '}')
            else:
                self.add(2, 'r_' + number(slot) + ' = ' + arg)
        self.walk(self.graph)
        self.add(1, 'end')
        self.add(0, 'end')
        return '\n'.join(self.lines) + '\n'


def loop_graph(root, pid, model):
    """Validate a reachable graph, retaining loop operations and cycles."""
    proto, transitions = root[b's'][pid], root[b'h']
    blocks, entry = proto.get(b'G'), proto.get(b'n')
    if not isinstance(blocks, dict) or entry not in blocks or len(blocks) > 10000:
        raise Unsupported('invalid loop graph')
    native = proto.get(b'H')
    if native is not None and native is not False:
        raise Unsupported('native prototype is unsupported')
    cache, _ = resolve_caches({b's': {pid: proto}, b'h': transitions}, model, verified_fused=True)
    builder = StatementModel(model, verified_fused=True)
    graph, pending = {}, [entry]
    while pending:
        label = pending.pop()
        if label in graph:
            continue
        if len(graph) >= MAX_NODES:
            raise Unsupported('loop graph limit exceeded')
        block = blocks.get(label)
        if not isinstance(block, list) or len(block) != 4 or any(type(x) is not int for x in block):
            raise Unsupported('invalid loop block')
        slot, mode, direct, _ = block
        stmt = builder.statement(slot)
        if stmt.kind == 'unresolved-cache-setup':
            stmt = Stmt('cache-setup')
        elif stmt.kind == 'unresolved-cached-assignment':
            stmt = cache.get((pid, label))
            if stmt is None:
                raise Unsupported('unresolved cache assignment')
        if mode == 27:
            successors = [direct]
        elif mode == 189:
            successors = transitions.get(slot)
            if not isinstance(successors, list):
                raise Unsupported('invalid loop successors')
        else:
            raise Unsupported('invalid loop block mode')
        if any(type(x) is not int or x not in blocks or x <= 0 for x in successors):
            raise Unsupported('unsupported loop exit')
        if stmt.kind in ('branch', 'numeric-loop-check', 'generic-loop-check'):
            if mode != 189 or len(successors) != 2:
                raise Unsupported('invalid loop branch')
        elif stmt.kind in ('return', 'tail-return'):
            if mode != 189 or successors:
                raise Unsupported('invalid loop return')
        elif stmt.kind == 'jump':
            if mode != 189 or len(successors) != 1:
                raise Unsupported('invalid loop jump')
        elif stmt.kind in ('numeric-loop-init', 'numeric-loop-advance', 'generic-loop-init'):
            if mode != 189 or len(successors) != 1:
                raise Unsupported('invalid loop operation')
        elif stmt.kind in ('assign', 'assign-initialize', 'initialize-then-assign', 'effect', 'fused', 'cache-setup', 'cached-assignment'):
            if mode != 27 or len(successors) != 1:
                raise Unsupported('invalid loop statement')
        else:
            raise Unsupported('unsupported loop statement')
        graph[label] = FlatBlock(stmt, tuple(successors))
        pending.extend(successors)
    return graph


class LoopRenderer(Renderer):
    def reachable(self, start, target, blocked=()):
        todo, seen = [start], set(blocked)
        while todo:
            label = todo.pop()
            if label == target:
                return True
            if label in seen:
                continue
            seen.add(label)
            if len(seen) > MAX_NODES or label not in self.graph:
                raise Unsupported('loop search limit exceeded')
            todo.extend(self.graph[label].successors)
        return False

    def walk(self, graph, depth=2):
        self.path(self.proto[b'n'], depth, frozenset(), frozenset())

    def path(self, label, depth, active, stops):
        self.visits += 1
        if self.visits > MAX_NODES or depth >= MAX_DEPTH or len(active) > 256:
            raise Unsupported('structured loop limit exceeded')
        if label in stops:
            self.add(depth, 'break')  # exits the inner repeat, not the loop
            return
        if label in active or label not in self.graph:
            raise Unsupported('unsupported cyclic control flow')
        block = self.graph[label]
        stmt, successors = block.statement, block.successors
        active = active | {label}
        if stmt.kind == 'numeric-loop-init':
            loop_id = stmt.value
            number(loop_id)
            if len(stmt.expressions) != 3 or len(successors) != 1:
                raise Unsupported('invalid numeric loop')
            header = successors[0]
            check = self.graph.get(header)
            if not check or check.statement.kind != 'numeric-loop-check' or check.statement.value != loop_id or len(check.statement.expressions) != 1:
                raise Unsupported('unsupported numeric loop header')
            target = check.statement.expressions[0]
            if target.kind not in ('target-register', 'target-cell'):
                raise Unsupported('unsupported numeric loop target')
            advances = [pc for pc, node in self.graph.items() if node.statement.kind == 'numeric-loop-advance'
                        and node.statement.value == loop_id and node.successors == (header,)]
            if len(advances) != 1:
                raise Unsupported('ambiguous numeric loop advance')
            advance = advances[0]
            body, after = check.successors
            if self.reachable(body, after, (header, *stops)):
                raise Unsupported('numeric loop has unsupported side exit')
            counter = 'loop_' + number(loop_id) + '_1'
            limit, step = 'limit_' + number(loop_id), 'step_' + number(loop_id)
            self.add(depth, 'do')
            self.add(depth + 1, 'local ' + counter + ', ' + limit + ', ' + step + ' = ' + ', '.join(self.expression(x) for x in stmt.expressions))
            self.add(depth + 1, 'while (' + step + ' > 0 and ' + counter + ' <= ' + limit + ') or (' + step + ' <= 0 and ' + counter + ' >= ' + limit + ') do')
            self.assignment(Stmt('assign', 1, (target, Expr('loop-variable', (loop_id, 1)))), depth + 2)
            self.add(depth + 2, 'repeat')
            self.path(body, depth + 3, active | {header}, frozenset({advance}))
            self.add(depth + 2, 'until true')
            self.add(depth + 2, counter + ' = ' + counter + ' + ' + step)
            self.add(depth + 1, 'end')
            self.add(depth, 'end')
            self.path(after, depth, active, stops)
            return
        if stmt.kind == 'generic-loop-init':
            loop_id = stmt.value
            number(loop_id)
            if not stmt.expressions or len(successors) != 1:
                raise Unsupported('invalid generic loop')
            header = successors[0]
            check = self.graph.get(header)
            if not check or check.statement.kind != 'generic-loop-check' or check.statement.value != loop_id:
                raise Unsupported('invalid generic loop header')
            targets = check.statement.expressions
            if not targets or len(targets) > 64 or any(t.kind not in ('target-register', 'target-cell') for t in targets):
                raise Unsupported('unsupported generic loop targets')
            variables = [Expr('loop-variable', (loop_id, i)) for i in range(1, len(targets) + 1)]
            body, after = check.successors
            if self.reachable(body, after, (header, *stops)):
                raise Unsupported('generic loop has unsupported side exit')
            self.add(depth, 'for ' + ', '.join(self.expression(x) for x in variables) + ' in ' + ', '.join(self.expression(x) for x in stmt.expressions) + ' do')
            self.assignment(Stmt('assign', len(targets), targets + tuple(variables)), depth + 1)
            self.add(depth + 1, 'repeat')
            self.path(body, depth + 2, active | {header}, frozenset({header}))
            self.add(depth + 1, 'until true')
            self.add(depth, 'end')
            self.path(after, depth, active, stops)
            return
        if stmt.kind == 'branch':
            if len(stmt.expressions) != 1 or len(successors) != 2:
                raise Unsupported('invalid branch')
            left, right = successors
            left_back = self.reachable(left, label, (right, *stops))
            right_back = self.reachable(right, label, (left, *stops))
            if left_back != right_back:
                body, after = (left, right) if left_back else (right, left)
                if self.reachable(body, after, (label, *stops)):
                    raise Unsupported('loop body exits without header')
                condition = self.expression(stmt.expressions[0])
                if right_back:
                    condition = 'not (' + condition + ')'
                self.add(depth, 'while ' + condition + ' do')
                self.add(depth + 1, 'repeat')
                self.path(body, depth + 2, active, frozenset({label}))
                self.add(depth + 1, 'until true')
                self.add(depth, 'end')
                self.path(after, depth, active, stops)
                return
            self.add(depth, 'if ' + self.expression(stmt.expressions[0]) + ' then')
            self.path(left, depth + 1, active, stops)
            self.add(depth, 'else')
            self.path(right, depth + 1, active, stops)
            self.add(depth, 'end')
            return
        if stmt.kind in ('numeric-loop-check', 'numeric-loop-advance', 'generic-loop-check'):
            raise Unsupported('loop operation outside recognized loop')
        self.statement(stmt, depth)
        if stmt.kind in ('return', 'tail-return'):
            return
        if len(successors) != 1:
            raise Unsupported('invalid loop continuation')
        self.path(successors[0], depth, active, stops)


def render_candidate(root, original_model, records, details=None):
    if not isinstance(root, dict) or not isinstance(root.get(b's'), dict):
        raise Unsupported('invalid VM root')
    protos = root[b's']
    entry = root.get(b'v')
    if entry not in protos or len(protos) > 10000:
        raise Unsupported('invalid VM entry')
    model = ConservativeExpressionModel(original_model, records)
    decoder = make_candidate_decoder(root, model, details) if details is not None else None
    used_factories = set()
    blocks = []
    chunks = [HEADER + '\n',
              '-- Partial reconstruction under unverified decoder, control-flow and environment assumptions.\n',
              '-- Not equivalent or complete. Do not execute without review; unresolved operations raise errors.\n',
              '-- Candidate numeric/string literals, including decoded strings, are hypotheses, not verified runtime values.\n',
              '-- ' + ('Some encrypted strings were statically replaced using an unverified candidate lookup table.' if decoder else 'String decoder was not matched; encrypted strings remain.') + '\n',
              'local function unresolved(reason) error("Unresolved VM operation: " .. reason) end\n',
              'local factories = {}\n\n']
    size, rendered, missing = sum(map(len, chunks)), 0, 0
    for pid, proto in sorted(protos.items()):
        number(pid)
        local_used = set()
        previous = (decoder.work, decoder.replacements) if decoder else None
        try:
            graph = structure_acyclic(root, pid, model, verified_compiler=True, verified_cache=True)
            block = Renderer(proto, graph, decoder, local_used).render(pid)
            rendered += 1
        except Unsupported:
            local_used.clear()
            if decoder:
                decoder.work, decoder.replacements = previous
            try:
                graph = loop_graph(root, pid, model)
                block = LoopRenderer(proto, graph, decoder, local_used).render(pid)
                rendered += 1
            except Unsupported:
                local_used.clear()
                if decoder:
                    decoder.work, decoder.replacements = previous
                missing += 1
                block = ('-- Prototype ' + number(pid) + ': unsupported loop, control flow, or expression.\n'
                         'factories[' + number(pid) + '] = function(...)\n'
                         '    return function(...) return unresolved("prototype ' + number(pid) + '") end\n'
                         'end\n')
        used_factories.update(local_used)
        size += len(block) + 1
        if size > MAX_OUTPUT:
            raise Unsupported('output size limit exceeded')
        blocks.append((pid, block))
    if decoder and decoder.replacements and not any('cells[293][1]' in block for _, block in blocks):
        # If every decoder call became a candidate literal, this local capture
        # and the sole statically identified cache assignment are no longer read.
        # Exact-line checks fail closed if the expected lowering ever changes.
        cleaned = []
        removed = 0
        cache_pattern = re.compile(r'(?m)^([ ]*)do\n\1    local value = factories\[12825\]\(cells, environment_cell\[1\]\)\n\1    cells\[293\] = \{value\}\n\1end\n')
        for pid, block in blocks:
            block, n = cache_pattern.subn('', block)
            removed += n
            cleaned.append((pid, block))
        if removed == 1:
            blocks = [(pid, block.replace('    captured_cells[293] = parent_cells[293]\n', '')
                                  .replace('        cells[293] = captured_cells[293]\n', ''))
                      for pid, block in cleaned]
            # The decoder factory can be removed only if no other emitted
            # expression references it; source literals may conservatively keep it.
            if entry != 12825 and not any('factories[12825]' in block for pid, block in blocks if pid != 12825):
                blocks = [(pid, block) for pid, block in blocks if pid != 12825]
    for pid, block in blocks:
        # Verified-shape forwarding wrappers are dropped only if no remaining
        # emitted expression references them. They were never externally exposed.
        if decoder and pid in decoder.wrappers and pid not in used_factories and pid != entry:
            continue
        for local_name, line in (
                ('captured_cells', '    local captured_cells = {}\n'),
                ('environment_cell', '    local environment_cell = {inherited_environment}\n'),
                ('cells', '        local cells = {}\n')):
            if len(re.findall(r'\b' + local_name + r'\b', block)) == 1:
                block = block.replace(line, '', 1)
        chunks.append(block + '\n')
    chunks.append('-- Candidate entry; pass the actual environment explicitly.\n')
    chunks.append('return function(initial_environment)\n    return factories[' + number(entry) + ']({}, initial_environment)\nend\n')
    output = ''.join(chunks)
    if len(output) > MAX_OUTPUT:
        raise Unsupported('output size limit exceeded')
    return output, rendered, missing


def main(argv=None):
    parser = argparse.ArgumentParser(description='Generate a conditional, partially structured Luau candidate without executing input.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True)
    parser.add_argument('--accept-unverified-candidates', action='store_true', required=True)
    parser.add_argument('--bot-probe', action='store_true', help=argparse.SUPPRESS)
    args = parser.parse_args(argv)
    created = False
    try:
        resource_limits()
        if args.output.suffix.lower() not in ('.lua', '.luau'):
            raise Unsupported('output must be Lua or Luau')
        with args.input.open('rb') as source:
            raw = source.read(MAX_INPUT + 1)
        if not raw or len(raw) > MAX_INPUT:
            raise Unsupported('input limit exceeded')
        try:
            text = raw.decode('ascii')
        except UnicodeDecodeError:
            if args.bot_probe:
                try:
                    legacy = raw.decode('utf-8')
                except UnicodeDecodeError:
                    raise Unsupported('invalid encoding') from None
                if legacy_v11_shape(legacy):
                    print('GOOFY_V13_UNRECOGNIZED', file=sys.stderr)
                    return 2
            raise Unsupported('non-ASCII input unsupported') from None
        if args.bot_probe:
            try:
                inspect(text)
            except Unsupported as exc:
                if str(exc) == 'inspection time limit exceeded':
                    raise
                if legacy_v11_shape(text):
                    print('GOOFY_V13_UNRECOGNIZED', file=sys.stderr)
                    return 2
                raise Unsupported('unsupported input') from None
        try:
            root, model, records, details = extract_candidate_data(text, include_details=True)
        except Unsupported as exc:
            if str(exc) == 'inspection time limit exceeded':
                raise
            # The extra experimental lazy analysis is optional; never invent a
            # LUT when its assumptions don't apply to this recognized schema.
            root, model, records = extract_candidate_data(text)
            details = None
        from lexical_v13 import render_lexical
        output, _, _ = render_lexical(root, model, records, details)
        # Syntax parsing only: never execute the input or generated source.
        from luaparser import ast
        try:
            with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
                ast.parse(output)
        except Exception:
            raise Unsupported('generated candidate did not pass syntax parsing') from None
        fd = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        created = True
        with os.fdopen(fd, 'w', encoding='ascii', newline='\n') as f:
            f.write(output)
        print('Wrote an unverified partial structured Luau candidate; not a recovered program.')
        return 0
    except Exception:
        if created:
            try: args.output.unlink()
            except OSError: pass
        print('Structured candidate failed or is unsupported.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
