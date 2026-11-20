"""Partial lexical Luau reconstruction for the researched Goofy VM.

Closures are nested at their creation sites. VM cell slots become lexical locals
only when the slot has one static initialization outside loops and is not a
captured slot being replaced. Unsupported shapes are left as explicit errors.
This remains conditional on the VM/constant/environment assumptions; input and
output are never executed.
"""
from collections import Counter

from inspect_v13 import Unsupported
from vm_model import Expr
from vm_statements import Stmt
from readable_v13 import (ConservativeExpressionModel, LoopRenderer, MAX_DEPTH,
                          MAX_INPUT, MAX_NODES, MAX_OUTPUT, number, quote,
                          loop_graph)
from string_unwrap_v13 import (DECODER_CELL, DECODER_ID, make_candidate_decoder)

HEADER = '-- GoofyScrator V13.3 BETA - UNVERIFIED STRUCTURED LUAU CANDIDATE'
MAX_FUNCTIONS = 500
MAX_CYCLE_WORK = 2_000_000


class Context:
    def __init__(self, root, model, decoder, skip_decoder):
        self.root, self.model, self.decoder = root, model, decoder
        self.skip_decoder = skip_decoder
        self.graphs = {}
        self.function_count = 0
        self.cycle_work = 0

    def graph(self, pid):
        if pid not in self.graphs:
            self.graphs[pid] = loop_graph(self.root, pid, self.model)
        return self.graphs[pid]

    def cyclic(self, graph, start):
        todo = list(graph[start].successors)
        seen = set()
        while todo:
            current = todo.pop()
            self.cycle_work += 1
            if self.cycle_work > MAX_CYCLE_WORK:
                raise Unsupported('closure safety analysis limit exceeded')
            if current == start:
                return True
            if current in seen:
                continue
            if current not in graph:
                raise Unsupported('invalid graph edge')
            seen.add(current)
            todo.extend(graph[current].successors)
        return False

    def function(self, pid, enclosing, stack):
        number(pid)
        if pid in stack or len(stack) >= MAX_DEPTH:
            return 'function(...) return unresolved("recursive prototype ' + number(pid) + '") end'
        self.function_count += 1
        if self.function_count > MAX_FUNCTIONS:
            raise Unsupported('nested closure output limit exceeded')
        proto = self.root[b's'].get(pid)
        if not isinstance(proto, dict):
            return 'function(...) return unresolved("missing prototype ' + number(pid) + '") end'
        try:
            graph = self.graph(pid)
            renderer = LexicalRenderer(proto, graph, self, enclosing, stack + (pid,))
            return renderer.render_function()
        except Unsupported as exc:
            # If a decoder reference survives the speculative decoder removal,
            # retry the entire output without suppressing that binding.
            if str(exc) == 'decoder binding still required':
                raise
            return 'function(...) return unresolved("unsupported prototype ' + number(pid) + '") end'


class LexicalRenderer(LoopRenderer):
    def __init__(self, proto, graph, context, enclosing, stack):
        super().__init__(proto, graph, context.decoder)
        self.context, self.stack = context, stack
        self.local_slots = set()
        self.captured = set(self.captures)
        if context.skip_decoder:
            self.captured.discard(DECODER_CELL)
        if not self.captured.issubset(enclosing):
            raise Unsupported('missing captured local')
        self.analyze_cells()
        self.scope = self.captured | self.local_slots

    def analyze_cells(self):
        initializations = Counter()
        locations = {}
        referenced = set()
        for slot in self.params:
            if self.cell_params.get(slot):
                initializations[slot] += 1
        def expression(expr, depth=0):
            if depth >= MAX_DEPTH:
                raise Unsupported('cell expression too deep')
            if expr.kind in ('cell', 'target-cell'):
                referenced.add(expr.value)
            for child in expr.children:
                expression(child, depth + 1)
        def statement(stmt, label, depth=0):
            if depth >= MAX_DEPTH:
                raise Unsupported('cell statement too deep')
            slots = []
            if stmt.kind == 'assign-initialize':
                slots = [x.value for x in stmt.expressions[:stmt.value] if x.kind == 'target-cell']
            elif stmt.kind == 'initialize-then-assign' and stmt.expressions and stmt.expressions[0].kind == 'target-cell':
                slots = [stmt.expressions[0].value]
            elif stmt.kind == 'fused-write' and stmt.value[0] == 'cell-new':
                slots = [stmt.value[1]]
            elif stmt.kind == 'cached-assignment' and stmt.value[0] == 2:
                slots = [stmt.value[1]]
            for slot in slots:
                initializations[slot] += 1
                locations.setdefault(slot, []).append(label)
            if stmt.kind in ('cached-assignment', 'fused-write'):
                action, slot = stmt.value
                if (stmt.kind == 'cached-assignment' and action in (1, 2)) or (stmt.kind == 'fused-write' and action in ('cell-new', 'cell-write')):
                    referenced.add(slot)
            for expr in stmt.expressions:
                expression(expr)
            for child in stmt.children:
                statement(child, label, depth + 1)
        for label, block in self.graph.items():
            statement(block.statement, label)
        if self.context.skip_decoder:
            initializations.pop(DECODER_CELL, None)
            referenced.discard(DECODER_CELL)
        if self.captured & initializations.keys() or any(n != 1 for n in initializations.values()):
            raise Unsupported('cell replacement cannot be represented as a lexical local')
        if referenced - self.captured - initializations.keys():
            raise Unsupported('uninitialized cell cannot be represented as a lexical local')
        # Initialization in a loop creates a fresh VM cell on each iteration;
        # lexical locals would merge distinct captured cells. Reject that shape.
        for slot, labels in locations.items():
            if self.context.skip_decoder and slot == DECODER_CELL:
                continue
            if any(self.context.cyclic(self.graph, label) for label in labels):
                raise Unsupported('cell initialization in loop is unsupported')
        self.local_slots = set(initializations)
        self.check_definite_initialization()
        for slot in self.local_slots | self.captured:
            number(slot)
        if len(self.local_slots) > 100:
            raise Unsupported('too many lexical locals')

    def check_definite_initialization(self):
        """Reject reads and closure captures before cell allocation on any path."""
        graph = self.graph
        entry = self.proto[b'n']
        initial = self.captured | {x for x in self.params if self.cell_params.get(x)}
        universe = initial | self.local_slots
        predecessors = {label: [] for label in graph}
        for label, block in graph.items():
            for target in block.successors:
                if target not in predecessors:
                    raise Unsupported('invalid flow edge')
                predecessors[target].append(label)

        def generated(stmt):
            result = set()
            if stmt.kind == 'assign-initialize':
                result.update(x.value for x in stmt.expressions[:stmt.value] if x.kind == 'target-cell')
            elif stmt.kind == 'initialize-then-assign' and stmt.expressions and stmt.expressions[0].kind == 'target-cell':
                result.add(stmt.expressions[0].value)
            elif stmt.kind == 'fused-write' and stmt.value[0] == 'cell-new':
                result.add(stmt.value[1])
            elif stmt.kind == 'cached-assignment' and stmt.value[0] == 2:
                result.add(stmt.value[1])
            for child in stmt.children:
                result.update(generated(child))
            if self.context.skip_decoder:
                result.discard(DECODER_CELL)
            return result

        incoming = {label: set(universe) for label in graph}
        outgoing = {label: set(universe) for label in graph}
        work, changed = 0, True
        while changed:
            changed = False
            for label, block in graph.items():
                work += 1
                if work > MAX_CYCLE_WORK:
                    raise Unsupported('cell flow analysis limit exceeded')
                inputs = [outgoing[p] for p in predecessors[label]]
                if label == entry:
                    inputs.append(initial)
                if not inputs:
                    raise Unsupported('unreachable graph block')
                new_in = set.intersection(*inputs)
                new_out = new_in | generated(block.statement)
                if new_in != incoming[label] or new_out != outgoing[label]:
                    incoming[label], outgoing[label], changed = new_in, new_out, True

        def inspect_expr(expr, available, depth=0):
            if depth >= MAX_DEPTH:
                raise Unsupported('cell expression too deep')
            decoder = self.context.decoder
            if decoder:
                before = decoder.work, decoder.replacements
                candidate = decoder.candidate(expr)
                decoder.work, decoder.replacements = before
                if candidate is not None:
                    return
            if expr.kind in ('cell', 'target-cell') and expr.value not in available:
                if self.context.skip_decoder and expr.value == DECODER_CELL:
                    raise Unsupported('decoder binding still required')
                raise Unsupported('cell used before initialization')
            if expr.kind == 'closure':
                child = self.context.root[b's'].get(expr.value)
                if not isinstance(child, dict) or not isinstance(child.get(b'p'), list):
                    raise Unsupported('unknown closure captures')
                captures = set(child[b'p'])
                if self.context.skip_decoder:
                    captures.discard(DECODER_CELL)
                if not captures.issubset(available):
                    raise Unsupported('closure captures uninitialized cell')
            for child in expr.children:
                inspect_expr(child, available, depth + 1)

        def inspect_stmt(stmt, available):
            if (self.context.skip_decoder and stmt.kind == 'cached-assignment' and stmt.value == (2, DECODER_CELL)
                    and stmt.expressions == (Expr('closure', DECODER_ID),)):
                return
            if stmt.kind == 'fused':
                for child in stmt.children:
                    inspect_stmt(child, available)
                return
            if stmt.kind in ('assign', 'assign-initialize'):
                targets, values = stmt.expressions[:stmt.value], stmt.expressions[stmt.value:]
                for target in targets:
                    if target.kind != 'target-cell' or stmt.kind != 'assign-initialize':
                        inspect_expr(target, available)
                for value in values:
                    inspect_expr(value, available)
                if stmt.kind == 'assign-initialize':
                    available.update(x.value for x in targets if x.kind == 'target-cell')
                return
            if stmt.kind == 'initialize-then-assign' and len(stmt.expressions) == 2:
                target, value = stmt.expressions
                if target.kind == 'target-cell':
                    available.add(target.value)
                else:
                    inspect_expr(target, available)
                inspect_expr(value, available)
                return
            if stmt.kind in ('cached-assignment', 'fused-write'):
                action, slot = stmt.value
                is_cell = (stmt.kind == 'cached-assignment' and action in (1, 2)) or (stmt.kind == 'fused-write' and action in ('cell-new', 'cell-write'))
                is_new = (stmt.kind == 'cached-assignment' and action == 2) or (stmt.kind == 'fused-write' and action == 'cell-new')
                if is_cell and not is_new and slot not in available:
                    raise Unsupported('cell written before initialization')
                for expr in stmt.expressions:
                    inspect_expr(expr, available)
                if is_cell and is_new:
                    available.add(slot)
                return
            for expr in stmt.expressions:
                inspect_expr(expr, available)
            for child in stmt.children:
                inspect_stmt(child, available)
        for label, block in graph.items():
            inspect_stmt(block.statement, set(incoming[label]))

    def add(self, depth, text):
        if len(self.lines) >= 12000 or len(text) > MAX_INPUT:
            raise Unsupported('function output limit exceeded')
        prefix = '    ' * depth
        self.lines.append(prefix + text.replace('\n', '\n' + prefix))

    def expression(self, expr, depth=0):
        if self.context.decoder:
            candidate = self.context.decoder.candidate(expr)
            if candidate is not None:
                return quote(candidate)
        if expr.kind in ('cell', 'target-cell') and not expr.children:
            if self.context.skip_decoder and expr.value == DECODER_CELL:
                raise Unsupported('decoder binding still required')
            if expr.value not in self.scope:
                raise Unsupported('missing cell local')
            return 'L_' + number(expr.value)
        if expr.kind == 'closure' and not expr.children:
            return self.context.function(expr.value, self.scope, self.stack)
        if expr.kind == 'environment-index' and len(expr.children) == 1:
            from readable_v13 import index_expression
            return index_expression('environment', self.expression(expr.children[0], depth + 1))
        return super().expression(expr, depth)

    def assignment(self, stmt, depth):
        count, es = stmt.value, stmt.expressions
        if type(count) is not int or not 1 <= count <= 64 or count > len(es):
            raise Unsupported('invalid assignment')
        targets, values = es[:count], es[count:]
        if stmt.kind == 'assign-initialize' and any(t.kind in ('target-index', 'target-environment') for t in targets):
            self.add(depth, 'unresolved("indexed initialization")')
            return
        rhs = ', '.join(self.expression(x) for x in values) if values else 'nil'
        if all(t.kind in ('target-register', 'target-cell') for t in targets) and len({(t.kind, t.value) for t in targets}) == len(targets):
            self.add(depth, ', '.join(self.expression(t) for t in targets) + ' = ' + rhs)
            return
        self.add(depth, 'do')
        for i, target in enumerate(targets, 1):
            if target.kind == 'target-index' and len(target.children) == 2:
                self.add(depth + 1, 'local object_' + str(i) + ' = ' + self.expression(target.children[0]))
                self.add(depth + 1, 'local key_' + str(i) + ' = ' + self.expression(target.children[1]))
            elif target.kind == 'target-environment' and len(target.children) == 1:
                self.add(depth + 1, 'local object_' + str(i) + ' = environment')
                self.add(depth + 1, 'local key_' + str(i) + ' = ' + self.expression(target.children[0]))
            elif target.kind not in ('target-register', 'target-cell'):
                raise Unsupported('unsupported assignment target')
        names = ['value_' + str(i) for i in range(1, count + 1)]
        self.add(depth + 1, 'local ' + ', '.join(names) + ' = ' + rhs)
        for i, (target, name) in enumerate(zip(targets, names), 1):
            lhs = self.expression(target) if target.kind in ('target-register', 'target-cell') else 'object_' + str(i) + '[key_' + str(i) + ']'
            self.add(depth + 1, lhs + ' = ' + name)
        self.add(depth, 'end')

    def statement(self, stmt, depth):
        if stmt.kind == 'fused-write' and len(stmt.expressions) == 1:
            action, slot = stmt.value
            if action not in ('register', 'cell-new', 'cell-write'):
                raise Unsupported('unsupported fused write')
            target = Expr('target-register' if action == 'register' else 'target-cell', slot)
            self.add(depth, self.expression(target) + ' = ' + self.expression(stmt.expressions[0]))
            return
        if stmt.kind == 'cached-assignment' and len(stmt.expressions) == 1:
            mode, slot = stmt.value
            if (self.context.skip_decoder and mode == 2 and slot == DECODER_CELL and
                    stmt.expressions[0] == Expr('closure', DECODER_ID)):
                return
            if mode not in (0, 1, 2):
                raise Unsupported('invalid cache target')
            target = Expr('target-register' if mode == 0 else 'target-cell', slot)
            self.add(depth, self.expression(target) + ' = ' + self.expression(stmt.expressions[0]))
            return
        if stmt.kind == 'initialize-then-assign' and len(stmt.expressions) == 2:
            target, value = stmt.expressions
            if target.kind not in ('target-register', 'target-cell'):
                self.add(depth, 'unresolved("indexed initialization")')
                return
            name = self.expression(target)
            self.add(depth, name + ' = nil')
            self.add(depth, name + ' = ' + self.expression(value))
            return
        if stmt.kind == 'effect' and len(stmt.expressions) == 1:
            expr = stmt.expressions[0]
            if expr.kind in ('call', 'method-call'):
                value = self.expression(expr)
                if value.startswith('unresolved('):
                    self.add(depth, 'unresolved("effect expression")')
                elif value.startswith(('(', '"')):
                    # A lifted decoder call can become a literal, and a
                    # parenthesized call can be ambiguous after another line.
                    self.add(depth, 'do local _discard = ' + value + ' end')
                else:
                    self.add(depth, value)
            else:
                self.add(depth, 'unresolved("effect expression")')
            return
        return super().statement(stmt, depth)

    def render_function(self):
        args = [('L_' if self.cell_params.get(slot) else 'r_') + number(slot) for slot in self.params]
        self.add(0, 'function(' + ', '.join(args + (['...'] if self.mode else [])) + ')')
        parameters = set(self.params)
        names = ['L_' + number(slot) for slot in sorted(self.local_slots - parameters)] + ['r_' + number(slot) for slot in sorted(self.registers - parameters)]
        if names:
            self.add(1, 'local ' + ', '.join(names))
        self.walk(self.graph, depth=1)
        self.add(0, 'end')
        return '\n'.join(self.lines)


def render_lexical(root, original_model, records, details=None):
    if not isinstance(root, dict) or not isinstance(root.get(b's'), dict):
        raise Unsupported('invalid VM root')
    entry = root.get(b'v')
    if entry not in root[b's'] or len(root[b's']) > 10000:
        raise Unsupported('invalid VM entry')
    model = ConservativeExpressionModel(original_model, records)
    decoder = make_candidate_decoder(root, model, details) if details is not None else None
    context = Context(root, model, decoder, bool(decoder))
    try:
        function = context.function(entry, set(), ())
    except Unsupported as exc:
        if str(exc) != 'decoder binding still required':
            raise
        if decoder:
            decoder.work = decoder.replacements = 0
        context = Context(root, model, decoder, False)
        function = context.function(entry, set(), ())
    chunks = [HEADER, '-- PARTIAL: candidate constants, control flow, closure binding and environment are unverified.',
              '-- Do not execute without review. Unsupported operations raise explicit errors.',
              '-- Each L_number is a lexical local replacing an eligible VM cell.',
              '-- Candidate decoded strings use an unverified lookup table.' if decoder else '-- String decoder did not match; encrypted strings may remain.',
              'local function unresolved(reason) error("Unresolved VM operation: " .. reason) end',
              'return function(environment)', '    return ' + function.replace('\n', '\n    '), 'end', '']
    output = '\n'.join(chunks)
    if len(output) > MAX_OUTPUT:
        raise Unsupported('output size limit exceeded')
    return output, context.function_count, output.count('unsupported prototype ')
