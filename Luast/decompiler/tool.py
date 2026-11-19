import argparse
import base64
import binascii
import copy
import json
import math
import re
import sys
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'deobfuscator'))
from luastdeob import ast_nodes as A
from luastdeob.lexer import KEYWORDS, LuaSyntaxError, tokenize
from luastdeob.parser import parse
from luastdeob.printer import Printer, to_source
from luastdeob.level1_dispatch import _factor_suffix


class Unsupported(Exception):
    pass


def checked_tree(source):
    tree = parse(source, strict=True)
    printed = to_source(tree)
    original_tokens = tokenize(source)
    printed_tokens = tokenize(printed)
    for original_token, printed_token in zip(original_tokens, printed_tokens):
        if (original_token.kind, original_token.value) != (printed_token.kind, printed_token.value):
            raise Unsupported(f'Input contains syntax that cannot be safely round-tripped at line {original_token.line}')
    if len(original_tokens) != len(printed_tokens):
        line = original_tokens[min(len(printed_tokens), len(original_tokens) - 1)].line
        raise Unsupported(f'Input contains syntax that cannot be safely round-tripped at line {line}')
    parse(printed, strict=True)
    return tree


def number(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise Unsupported()
    result = float(value)
    if not math.isfinite(result) or abs(result) > 2**53:
        raise Unsupported()
    return result


def const(node, name=None, state=None):
    if isinstance(node, A.Paren):
        return const(node.inner, name, state)
    if isinstance(node, A.Number):
        return number(node.value)
    if isinstance(node, A.TrueLit):
        return True
    if isinstance(node, A.FalseLit):
        return False
    if isinstance(node, A.Name) and node.name == name and state is not None:
        return number(state)
    if isinstance(node, A.IfExpr):
        for condition, value in node.branches:
            selected = const(condition, name, state)
            if not isinstance(selected, bool):
                raise Unsupported()
            if selected:
                return const(value, name, state)
        return const(node.orelse, name, state)
    if isinstance(node, A.UnOp):
        value = const(node.operand, name, state)
        if node.op == '-':
            return number(-number(value))
        if node.op == 'not' and isinstance(value, bool):
            return not value
        raise Unsupported()
    if isinstance(node, A.BinOp):
        left = const(node.left, name, state)
        right = const(node.right, name, state)
        if node.op in ('==', '~='):
            result = type(left) is type(right) and left == right
            return result if node.op == '==' else not result
        a, b = number(left), number(right)
        if node.op == '+': result = a + b
        elif node.op == '-': result = a - b
        elif node.op == '*': result = a * b
        elif node.op == '/' and b != 0: result = a / b
        elif node.op == '//' and b != 0: result = math.floor(a / b)
        elif node.op == '%' and b != 0:
            result = math.fmod(a, b)
            if result != 0 and (result < 0) != (b < 0):
                result += b
        elif node.op == '<': return a < b
        elif node.op == '<=': return a <= b
        elif node.op == '>': return a > b
        elif node.op == '>=': return a >= b
        else: raise Unsupported()
        return number(result)
    raise Unsupported()


def statement_state(statement):
    if isinstance(statement, A.Assign) and len(statement.targets) == len(statement.values) == 1:
        target = statement.targets[0]
        if isinstance(target, A.Name):
            return target.name, '=', statement.values[0]
    if isinstance(statement, A.CompoundAssign) and isinstance(statement.target, A.Name):
        return statement.target.name, statement.op + '=', statement.value
    return None


def mentions(node, name):
    for item in A.walk(node):
        if isinstance(item, A.Name) and item.name == name:
            return True
        if isinstance(item, A.LocalAssign) and name in item.names:
            return True
        if isinstance(item, A.Function) and name in item.params:
            return True
        if isinstance(item, A.NumericFor) and name == item.var:
            return True
        if isinstance(item, A.GenericFor) and name in item.names:
            return True
    return False


def escapes_dispatch(node, depth=0):
    if isinstance(node, (A.Break, A.Continue)):
        return depth == 0
    if isinstance(node, A.Function):
        return False
    if isinstance(node, (A.While, A.Repeat, A.NumericFor, A.GenericFor)):
        for field in getattr(node, '__dataclass_fields__', {}):
            if field == 'line':
                continue
            if escapes_dispatch(getattr(node, field), depth + (field == 'body')):
                return True
        return False
    if isinstance(node, A.Node):
        return any(escapes_dispatch(getattr(node, field), depth)
                   for field in getattr(node, '__dataclass_fields__', {}) if field != 'line')
    if isinstance(node, (list, tuple)):
        return any(escapes_dispatch(item, depth) for item in node)
    return False


def select(statement, name, state):
    for condition, block in statement.branches:
        value = const(condition, name, state)
        if not isinstance(value, bool):
            raise Unsupported()
        if value:
            return block
    if statement.orelse is None:
        raise Unsupported()
    return statement.orelse


def integer(value):
    value = number(value)
    if not value.is_integer():
        raise Unsupported()
    return int(value)


def true_loop(node):
    if not isinstance(node, A.While):
        return False
    condition = node.cond
    while isinstance(condition, A.Paren):
        condition = condition.inner
    if isinstance(condition, (A.String, A.Number)):
        return True
    try:
        value = const(condition)
    except (Unsupported, ArithmeticError, OverflowError):
        return False
    return value is True or (isinstance(value, (int, float)) and not isinstance(value, bool))


def rewrite_dispatch(loop, state_name, initial, fresh, allow_bit32=False, factor_joins=False):
    if not true_loop(loop):
        raise Unsupported()
    body = loop.body.stmts
    if len(body) == 1:
        remap = None
        dispatch = body[0]
    elif len(body) == 2:
        remap, dispatch = body
    else:
        raise Unsupported()
    if not isinstance(dispatch, A.If):
        raise Unsupported()
    update = statement_state(remap) if remap else None
    if remap and (not update or update[0] != state_name or update[1] not in ('=', '+=', '-=')):
        raise Unsupported()
    steps = [0]
    total = [0]
    controls = set()
    condition_names = set()
    # Factoring keeps the output small, but tracing still visits join paths.
    # Keep explicit limits for untrusted inputs; the experimental mode allows
    # a larger bounded graph than the legacy output mode.
    max_visits = 12000 if factor_joins else 256
    max_nodes = 1500000 if factor_joins else 50000

    def mark(node):
        controls.add(id(node))
        return node

    def read_step(value):
        mapped = value
        if update:
            expression = update[2]
            fn = expression.func if isinstance(expression, A.Call) else None
            is_xor = (allow_bit32 and update[1] == '=' and isinstance(fn, A.Index)
                      and isinstance(fn.obj, A.Name) and fn.obj.name == 'bit32'
                      and isinstance(fn.key, A.String) and fn.key.value == b'bxor'
                      and len(expression.args) == 2 and isinstance(expression.args[0], A.Name)
                      and expression.args[0].name == state_name)
            if is_xor:
                mask = integer(const(expression.args[1])) & 0xffffffff
                mapped = (value & 0xffffffff) ^ mask
            else:
                mapped = integer(const(expression, state_name, value))
                if update[1] == '+=': mapped = integer(value + mapped)
                elif update[1] == '-=': mapped = integer(value - mapped)
        block = select(dispatch, state_name, mapped)
        while len(block.stmts) == 1 and isinstance(block.stmts[0], (A.If, A.Do)):
            item = block.stmts[0]
            block = item.body if isinstance(item, A.Do) else select(item, state_name, mapped)
        sequence = list(block.stmts)
        if not sequence:
            raise Unsupported()
        if isinstance(sequence[-1], A.Continue):
            sequence.pop()
        if not sequence:
            raise Unsupported()
        tail = sequence[-1]
        transition = statement_state(tail)
        if transition and transition[0] == state_name and transition[1] == '=':
            statements = sequence[:-1]
        elif isinstance(tail, (A.Break, A.Return)):
            transition = None
            statements = sequence[:-1]
        else:
            raise Unsupported()
        for statement in statements:
            if mentions(statement, state_name) or escapes_dispatch(statement):
                raise Unsupported()
        if isinstance(tail, A.Return) and mentions(tail, state_name):
            raise Unsupported()
        output = copy.deepcopy(statements)
        if isinstance(tail, A.Return):
            output.append(copy.deepcopy(tail))
        return mapped, tail, transition, output

    def transition_value(mapped, transition):
        node = transition[2]
        while isinstance(node, A.Paren):
            node = node.inner
        if not isinstance(node, A.IfExpr):
            return integer(const(node, state_name, mapped))
        if len(node.branches) != 1:
            raise Unsupported()
        condition, yes = node.branches[0]
        try:
            selected = const(condition, state_name, mapped)
        except (Unsupported, ArithmeticError, OverflowError):
            selected = None
        if isinstance(selected, bool):
            return integer(const(yes if selected else node.orelse, state_name, mapped))
        if mentions(condition, state_name):
            raise Unsupported()
        return (condition, integer(const(yes, state_name, mapped)),
                integer(const(node.orelse, state_name, mapped)))

    def chase(value, header, forbidden):
        path = []
        seen = set(forbidden)
        for _ in range(48):
            if value == header:
                return path
            if value in seen:
                return None
            seen.add(value)
            try:
                mapped, _, transition, output = read_step(value)
                if transition is None:
                    return None
                target = transition_value(mapped, transition)
            except (Unsupported, ArithmeticError, OverflowError):
                return None
            if not isinstance(target, int):
                return None
            path.append((value, output))
            value = target
        return None

    def linear_cycle(header, visited, depth):
        path = []
        seen = set(visited)
        current = header
        for _ in range(48 - depth):
            if current in seen:
                return None
            seen.add(current)
            try:
                mapped, tail, transition, output = read_step(current)
                if transition is None:
                    return None
                target = transition_value(mapped, transition)
            except (Unsupported, ArithmeticError, OverflowError):
                return None
            if isinstance(target, int):
                path.append((current, output))
                if target == header:
                    body = [mark(A.Do(A.Block(block), line=loop.line)) for _, block in path if block]
                    return [mark(A.Repeat(A.Block(body), A.FalseLit(line=tail.line), line=loop.line))]
                current = target
                continue
            condition, yes, no = target
            yes_path = chase(yes, header, seen)
            no_path = chase(no, header, seen)
            if (yes_path is None) == (no_path is None):
                return None
            continues = yes_path if yes_path is not None else no_path
            exit_value = no if yes_path is not None else yes
            exit_condition = A.UnOp('not', copy.deepcopy(condition), line=tail.line) if yes_path is not None else copy.deepcopy(condition)
            stop = A.If([(exit_condition, A.Block([A.Break(line=tail.line)]))], None, line=tail.line)
            path.append((current, output + [stop]))
            path.extend(continues)
            cycle_states = {state for state, _ in path}
            if depth + len(cycle_states) > 48:
                raise Unsupported()
            suffix = trace(exit_value, visited | cycle_states, depth + len(cycle_states))
            body = [mark(A.Do(A.Block(block), line=loop.line)) for _, block in path if block]
            return [mark(A.Repeat(A.Block(body), A.FalseLit(line=tail.line), line=loop.line))] + suffix
        return None

    def trace(value, visited, depth):
        steps[0] += 1
        if steps[0] > max_visits or depth > 48 or value in visited:
            raise Unsupported()
        cycle = linear_cycle(value, visited, depth)
        if cycle is not None:
            total[0] += sum(1 for node in A.walk(cycle))
            if total[0] > max_nodes:
                raise Unsupported()
            return cycle
        visited = visited | {value}
        mapped, tail, transition, output = read_step(value)
        result = []
        if transition:
            value_node = transition[2]
            if isinstance(value_node, A.IfExpr):
                if len(value_node.branches) != 1:
                    raise Unsupported()
                condition, yes = value_node.branches[0]
                try:
                    selected = const(condition, state_name, mapped)
                except (Unsupported, ArithmeticError, OverflowError):
                    selected = None
                if isinstance(selected, bool):
                    target = integer(const(yes if selected else value_node.orelse, state_name, mapped))
                    if target == value:
                        result.append(mark(A.Repeat(A.Block(output), A.FalseLit(line=tail.line), line=loop.line)))
                    else:
                        if output:
                            result.append(mark(A.Do(A.Block(output), line=loop.line)))
                        result.extend(trace(target, visited, depth + 1))
                else:
                    if mentions(condition, state_name):
                        raise Unsupported()
                    a = integer(const(yes, state_name, mapped))
                    b = integer(const(value_node.orelse, state_name, mapped))
                    if a == value or b == value:
                        if a == value and b == value:
                            done = A.BinOp('and', copy.deepcopy(condition), A.FalseLit(line=tail.line), line=tail.line)
                            suffix = []
                        elif a == value:
                            done = A.UnOp('not', copy.deepcopy(condition), line=tail.line)
                            suffix = trace(b, visited, depth + 1)
                        else:
                            done = copy.deepcopy(condition)
                            suffix = trace(a, visited, depth + 1)
                        result.append(mark(A.Repeat(A.Block(output), done, line=loop.line)))
                        result.extend(suffix)
                    else:
                        left = trace(a, visited, depth + 1)
                        right = trace(b, visited, depth + 1)
                        shared = []
                        if factor_joins:
                            left, right, shared = _factor_suffix(left, right, condition_names)
                        # In this candidate, the temporary is unnecessary when
                        # the state body introduces no local scope that the
                        # condition could depend on. Evaluate the condition once,
                        # immediately after the same payload as before.
                        scoped = any(isinstance(item, (A.LocalAssign, A.FunctionStat, A.NumericFor, A.GenericFor))
                                     for statement in output for item in A.walk(statement))
                        if factor_joins and not scoped:
                            if output:
                                result.append(mark(A.Do(A.Block(output), line=loop.line)))
                            result.append(mark(A.If([(copy.deepcopy(condition), A.Block(left))], A.Block(right), line=tail.line)))
                        else:
                            decision = fresh()
                            condition_names.add(decision)
                            output.append(A.Assign([A.Name(decision, line=tail.line)], [copy.deepcopy(condition)], line=tail.line))
                            result.append(A.LocalAssign([decision], [], line=tail.line))
                            result.append(mark(A.Do(A.Block(output), line=loop.line)))
                            result.append(mark(A.If([(A.Name(decision, line=tail.line), A.Block(left))], A.Block(right), line=tail.line)))
                        result.extend(shared)
            else:
                target = integer(const(value_node, state_name, mapped))
                if target == value:
                    result.append(mark(A.Repeat(A.Block(output), A.FalseLit(line=tail.line), line=loop.line)))
                else:
                    if output:
                        result.append(mark(A.Do(A.Block(output), line=loop.line)))
                    result.extend(trace(target, visited, depth + 1))
        elif output:
            result.append(mark(A.Do(A.Block(output), line=loop.line)))
        total[0] += sum(1 for node in A.walk(result))
        if total[0] > max_nodes:
            raise Unsupported()
        return result

    def input_paths():
        graph = {}
        pending = [initial]
        while pending:
            value = pending.pop()
            if value in graph:
                continue
            if len(graph) >= 256:
                raise Unsupported('CFG exceeds state limit')
            mapped, _, transition, _ = read_step(value)
            if transition is None:
                targets = []
            else:
                target = transition_value(mapped, transition)
                targets = [target] if isinstance(target, int) else [target[1], target[2]]
            graph[value] = targets
            pending.extend(targets)
        cache = {}
        active = set()

        def count(value):
            if value in active:
                return math.inf
            if value in cache:
                return cache[value]
            active.add(value)
            targets = graph[value]
            paths = sum(count(target) for target in targets) if targets else 1
            active.remove(value)
            cache[value] = paths
            return paths

        return count(initial)

    def output_paths(statements):
        paths = 1
        for node in statements:
            if id(node) not in controls:
                continue
            if isinstance(node, A.Repeat):
                return math.inf
            if isinstance(node, A.Do):
                paths *= output_paths(node.body.stmts)
            elif isinstance(node, A.If):
                alternatives = sum(output_paths(block.stmts) for _, block in node.branches)
                alternatives += output_paths(node.orelse.stmts) if node.orelse is not None else 1
                paths *= alternatives
        return paths

    before_paths = input_paths()
    lifted = trace(initial, set(), 0)
    after_paths = output_paths(lifted)
    return lifted, before_paths, after_paths


def transform_blocks(node, action):
    if isinstance(node, A.Node):
        for field in getattr(node, '__dataclass_fields__', {}):
            value = getattr(node, field)
            if field != 'line':
                transform_blocks(value, action)
        if isinstance(node, A.Block):
            action(node)
    elif isinstance(node, (list, tuple)):
        for item in node:
            transform_blocks(item, action)


def fold_expressions(node):
    if isinstance(node, A.Node):
        for field in getattr(node, '__dataclass_fields__', {}):
            if field != 'line':
                setattr(node, field, fold_expressions(getattr(node, field)))
        if isinstance(node, A.IfExpr):
            branches = []
            other = node.orelse
            for condition, value in node.branches:
                try:
                    result = const(condition)
                except (Unsupported, ArithmeticError, OverflowError):
                    branches.append((condition, value))
                    continue
                if result is False:
                    continue
                if result is True:
                    other = value
                    break
                branches.append((condition, value))
            if not branches:
                return A.Paren(other, line=node.line)
            node.branches = branches
            node.orelse = other
        return node
    if isinstance(node, list):
        return [fold_expressions(item) for item in node]
    if isinstance(node, tuple):
        return tuple(fold_expressions(item) for item in node)
    return node


def fold_block(block):
    output = []
    for stmt in block.stmts:
        if not isinstance(stmt, A.If):
            output.append(stmt)
            continue
        branches = []
        other = stmt.orelse
        for condition, body in stmt.branches:
            try:
                result = const(condition)
            except (Unsupported, ArithmeticError, OverflowError):
                branches.append((condition, body))
                continue
            if result is False:
                continue
            if result is True:
                other = body
                break
            branches.append((condition, body))
        if branches:
            output.append(A.If(branches, other, line=stmt.line))
        elif other is not None:
            output.append(A.Do(other, line=stmt.line))
    block.stmts = output


def constant_with_bindings(node, bindings):
    def substitute(value):
        if isinstance(value, A.Name):
            if value.name not in bindings:
                raise Unsupported()
            item = bindings[value.name]
            if isinstance(item, bool):
                return A.TrueLit(line=value.line) if item else A.FalseLit(line=value.line)
            return A.Number(item, line=value.line)
        if isinstance(value, A.Node):
            result = copy.copy(value)
            for field in getattr(value, '__dataclass_fields__', {}):
                if field not in ('line', 'raw'):
                    setattr(result, field, substitute(getattr(value, field)))
            return result
        if isinstance(value, list):
            return [substitute(item) for item in value]
        if isinstance(value, tuple):
            return tuple(substitute(item) for item in value)
        return value
    return const(substitute(node))


def fold_known_do(block, records=None):
    declared = set()
    for index, statement in enumerate(block.stmts):
        if isinstance(statement, A.LocalAssign):
            declared.update(statement.names)
            continue
        if not isinstance(statement, A.Do) or index + 1 >= len(block.stmts):
            continue
        following = block.stmts[index + 1]
        if not isinstance(following, A.If) or len(following.branches) != 1:
            continue
        condition, then = following.branches[0]
        if not isinstance(condition, A.Name) or condition.name not in declared:
            continue
        known, outer, inner = {}, {}, set()
        try:
            for item in statement.body.stmts:
                if isinstance(item, A.LocalAssign) and len(item.names) == len(item.values) == 1:
                    value = constant_with_bindings(item.values[0], known)
                    inner.add(item.names[0])
                    known[item.names[0]] = value
                elif (isinstance(item, A.Assign) and len(item.targets) == len(item.values) == 1
                      and isinstance(item.targets[0], A.Name)):
                    name = item.targets[0].name
                    if name not in declared and name not in inner:
                        raise Unsupported()
                    value = constant_with_bindings(item.values[0], known)
                    known[name] = value
                    if name not in inner:
                        outer[name] = value
                else:
                    raise Unsupported()
            value = outer.get(condition.name)
            if not isinstance(value, bool):
                continue
        except (Unsupported, ArithmeticError, OverflowError, ValueError):
            continue
        selected = then if value else following.orelse
        dead = following.orelse if value else then
        if records is not None:
            dead_loops = [node.line for node in A.walk(dead) if true_loop(node)] if dead else []
            records.append((following.line, value, dead_loops))
        block.stmts[index + 1] = A.Do(selected or A.Block([]), line=following.line)


@dataclass(frozen=True)
class _BinaryChoice:
    root: object
    yes: object
    no: object


def fold_straight_line_conditions(block, records=None):
    """Fold only proven local numeric/boolean branches, retaining all writes.

    Unknown operations invalidate every known value. Unique binding tokens keep
    a nested `do` local distinct from an outer variable with the same name.
    This is a readability pass, not a proof of equivalence for the full file.
    """
    def visit(scope_block, inherited, known):
        bindings = dict(inherited)

        def evaluate(expression):
            referenced = {item.name for item in A.walk(expression) if isinstance(item, A.Name)}
            values = {name: known[token] for name, token in bindings.items()
                      if name in referenced and token in known}
            roots = {value.root for value in values.values() if isinstance(value, _BinaryChoice)}
            if not roots:
                return constant_with_bindings(expression, values)
            if len(roots) != 1:
                raise Unsupported()
            root = next(iter(roots))
            yes = {name: value.yes if isinstance(value, _BinaryChoice) else value for name, value in values.items()}
            no = {name: value.no if isinstance(value, _BinaryChoice) else value for name, value in values.items()}
            left = constant_with_bindings(expression, yes)
            right = constant_with_bindings(expression, no)
            if type(left) is type(right) and left == right:
                return left
            return _BinaryChoice(root, left, right)

        def predicate(value, line):
            if not (isinstance(value, _BinaryChoice) and isinstance(value.yes, bool)
                    and isinstance(value.no, bool) and value.yes != value.no):
                return None
            root_value = known.get(value.root)
            if not (isinstance(root_value, _BinaryChoice) and root_value.root is value.root
                    and isinstance(root_value.yes, (int, float)) and not isinstance(root_value.yes, bool)
                    and isinstance(root_value.no, (int, float)) and not isinstance(root_value.no, bool)
                    and root_value.yes != root_value.no):
                return None
            name = next((name for name, token in bindings.items() if token is value.root), None)
            if name is None:
                return None
            target = root_value.yes if value.yes else root_value.no
            literal = A.UnOp('-', A.Number(-target, line=line), line=line) if target < 0 else A.Number(target, line=line)
            return A.BinOp('==', A.Name(name, line=line), literal, line=line)

        def invalidate_root(token):
            for key, value in list(known.items()):
                if isinstance(value, _BinaryChoice) and value.root is token:
                    del known[key]

        for index, statement in enumerate(scope_block.stmts):
            if isinstance(statement, A.LocalAssign):
                values = []
                if statement.values:
                    try:
                        if len(statement.names) != len(statement.values):
                            raise Unsupported()
                        values = [evaluate(value) for value in statement.values]
                    except (Unsupported, ArithmeticError, OverflowError, ValueError):
                        known.clear()
                        values = []
                for position, name in enumerate(statement.names):
                    token = object()
                    bindings[name] = token
                    if values:
                        known[token] = values[position]
            elif (isinstance(statement, A.Assign) and len(statement.targets) == len(statement.values) == 1
                  and isinstance(statement.targets[0], A.Name) and statement.targets[0].name in bindings):
                token = bindings[statement.targets[0].name]
                expression = statement.values[0]
                try:
                    value = evaluate(expression)
                    simplified = predicate(value, statement.line)
                    if simplified is not None and value.root is not token:
                        statement.values[0] = simplified
                    invalidate_root(token)
                    # A newly assigned root no longer represents its old value.
                    if not isinstance(value, _BinaryChoice) or value.root is not token:
                        known[token] = value
                except (Unsupported, ArithmeticError, OverflowError, ValueError):
                    known.clear()
                    # Capture the numeric alternatives without evaluating or
                    # duplicating the runtime condition, which may have effects.
                    if isinstance(expression, A.IfExpr) and len(expression.branches) == 1:
                        try:
                            yes = const(expression.branches[0][1])
                            no = const(expression.orelse)
                            if (isinstance(yes, (int, float)) and not isinstance(yes, bool)
                                    and isinstance(no, (int, float)) and not isinstance(no, bool)
                                    and yes != no):
                                known[token] = _BinaryChoice(token, yes, no)
                        except (Unsupported, ArithmeticError, OverflowError, ValueError):
                            pass
            elif (isinstance(statement, A.FunctionStat) and statement.is_local
                  and isinstance(statement.target, A.Name)):
                known.clear()
                # `local function x` introduces a new binding just like
                # `local x`; never confuse it with an outer name in a do block.
                bindings[statement.target.name] = object()
            elif isinstance(statement, A.Do):
                visit(statement.body, bindings, known)
            elif isinstance(statement, A.If) and len(statement.branches) == 1:
                condition, body = statement.branches[0]
                try:
                    value = evaluate(condition)
                    if isinstance(value, _BinaryChoice):
                        simplified = predicate(value, statement.line)
                        if simplified is not None:
                            statement.branches[0] = (simplified, body)
                        known.clear()
                        continue
                    if not isinstance(value, bool):
                        raise Unsupported()
                except (Unsupported, ArithmeticError, OverflowError, ValueError):
                    known.clear()
                    continue
                selected = body if value else statement.orelse
                dead = statement.orelse if value else body
                if records is not None:
                    dead_loops = [node.line for node in A.walk(dead) if true_loop(node)] if dead else []
                    records.append((statement.line, value, dead_loops))
                selected = selected or A.Block([])
                scope_block.stmts[index] = A.Do(selected, line=statement.line)
                visit(selected, bindings, known)
            else:
                # Calls, loops, dynamic branches, global/property writes, and
                # unknown syntax may mutate captured locals or invoke effects.
                known.clear()

    visit(block, {}, {})


def annotate_possible_base64(block):
    """Annotate plausible table literals without changing executable strings.

    Base64-looking data can be intentional text or decoded by custom logic;
    the annotations are explicitly hypotheses, not substitutions.
    """
    output = []
    for statement in block.stmts:
        values = statement.values if isinstance(statement, (A.LocalAssign, A.Assign)) else []
        for value in values:
            if not isinstance(value, A.Table):
                continue
            decoded = []
            for key, item in value.hash_items:
                if not isinstance(key, A.String) or not isinstance(item, A.String):
                    continue
                raw = item.value
                if not 8 <= len(raw) <= 256 or not re.fullmatch(rb'[A-Za-z0-9+/]+={0,2}', raw):
                    continue
                try:
                    if b'=' in raw and len(raw) % 4:
                        continue
                    # Trailing unused bits can be non-canonical in otherwise
                    # decodable data; this is an annotation, never a rewrite.
                    result = base64.b64decode(raw + b'=' * (-len(raw) % 4), validate=True)
                    text = result.decode('ascii')
                    label = key.value.decode('ascii')
                    if not text or not all(32 <= ord(c) <= 126 for c in text):
                        continue
                    if not label or not all(32 <= ord(c) <= 126 for c in label):
                        continue
                except (ValueError, binascii.Error, UnicodeError):
                    continue
                decoded.append(f'{json.dumps(label)}: {json.dumps(text)}')
                if len(decoded) >= 32:
                    break
            if len(decoded) >= 2:
                output.append(A.Comment('Possible Base64 text (unverified; encoded values unchanged): '
                                        + ', '.join(decoded), line=statement.line))
        output.append(statement)
    block.stmts = output


def unflatten_block(block, fresh, allow_bit32=False, cfg_records=None, factor_joins=False):
    result = []
    i = 0
    while i < len(block.stmts):
        local = block.stmts[i]
        if not isinstance(local, A.LocalAssign) or len(local.names) != 1:
            result.append(local)
            i += 1
            continue
        name = local.names[0]
        if not re.fullmatch(r'Arena\d+', name):
            result.append(local)
            i += 1
            continue
        loop_index = i + 1
        value = local.values[0] if len(local.values) == 1 else None
        if isinstance(value, A.Nil) and loop_index < len(block.stmts):
            item = statement_state(block.stmts[loop_index])
            if item and item[0] == name and item[1] == '=':
                value = item[2]
                loop_index += 1
        if loop_index >= len(block.stmts) or not isinstance(block.stmts[loop_index], A.While):
            result.append(local)
            i += 1
            continue
        loop = block.stmts[loop_index]
        if any(mentions(x, name) for x in block.stmts[loop_index + 1:]):
            result.append(local)
            i += 1
            continue
        try:
            initial = integer(const(value))
            lifted, before_paths, after_paths = rewrite_dispatch(loop, name, initial, fresh, allow_bit32, factor_joins)
        except (Unsupported, ArithmeticError, OverflowError, RecursionError):
            result.append(local)
            i += 1
            continue
        if cfg_records is not None:
            cfg_records.append((loop.line, before_paths, after_paths, before_paths == after_paths))
        if before_paths != after_paths:
            result.append(local)
            i += 1
            continue
        result.extend(lifted)
        i = loop_index + 1
    block.stmts = result


def prune_dispatch_block(block, records=None):
    """Specialize a finite dispatcher graph while retaining its runtime loop.

    This does not claim the loop terminates or reconstruct its original source.
    The local state must not escape into closures or outside the loop.
    """
    result = []
    i = 0
    while i < len(block.stmts):
        local = block.stmts[i]
        if not isinstance(local, A.LocalAssign) or len(local.names) != 1:
            result.append(local)
            i += 1
            continue
        name = local.names[0]
        loop_index = i + 1
        value = local.values[0] if len(local.values) == 1 else None
        if (value is None or isinstance(value, A.Nil)) and loop_index < len(block.stmts):
            item = statement_state(block.stmts[loop_index])
            if item and item[0] == name and item[1] == '=':
                value = item[2]
                loop_index += 1
        if (loop_index >= len(block.stmts) or not isinstance(block.stmts[loop_index], A.While)
                or any(mentions(x, name) for x in block.stmts[loop_index + 1:])
                or any(mentions(item, name) for item in A.walk(block) if isinstance(item, A.Function))
                or any(isinstance(item, A.Name) and item.name in {'debug', 'getfenv', 'setfenv'} for item in A.walk(block))):
            result.append(local)
            i += 1
            continue
        loop = block.stmts[loop_index]
        try:
            initial = integer(const(value))
            if not true_loop(loop) or len(loop.body.stmts) != 2:
                raise Unsupported()
            remap, dispatch = loop.body.stmts
            update = statement_state(remap)
            if not update or update[0] != name or update[1] not in ('=', '+=', '-=') or not isinstance(dispatch, A.If):
                raise Unsupported()
            graph = {}
            pending = [initial]
            node_count = 0
            while pending:
                state = pending.pop()
                if state in graph:
                    continue
                if len(graph) >= 128:
                    raise Unsupported()
                mapped = integer(const(update[2], name, state))
                if update[1] == '+=':
                    mapped = integer(state + mapped)
                elif update[1] == '-=':
                    mapped = integer(state - mapped)
                selected = select(dispatch, name, mapped)
                while len(selected.stmts) == 1 and isinstance(selected.stmts[0], (A.If, A.Do)):
                    item = selected.stmts[0]
                    selected = item.body if isinstance(item, A.Do) else select(item, name, mapped)
                sequence = list(selected.stmts)
                if sequence and isinstance(sequence[-1], A.Continue):
                    sequence.pop()
                if not sequence:
                    raise Unsupported()
                tail = sequence[-1]
                transition = statement_state(tail)
                if transition and transition[0] == name and transition[1] == '=':
                    if mentions(transition[2], name):
                        raise Unsupported()
                    expression = transition[2]
                    while isinstance(expression, A.Paren):
                        expression = expression.inner
                    if isinstance(expression, A.IfExpr):
                        if len(expression.branches) != 1:
                            raise Unsupported()
                        targets = [integer(const(expression.branches[0][1])), integer(const(expression.orelse))]
                    else:
                        targets = [integer(const(expression))]
                    pending.extend(targets)
                elif isinstance(tail, (A.Break, A.Return)):
                    if isinstance(tail, A.Return) and mentions(tail, name):
                        raise Unsupported()
                else:
                    raise Unsupported()
                for statement in sequence[:-1]:
                    if mentions(statement, name) or escapes_dispatch(statement):
                        raise Unsupported()
                node_count += sum(sum(1 for _ in A.walk(statement)) for statement in sequence)
                if node_count > 100000:
                    raise Unsupported()
                graph[state] = copy.deepcopy(sequence)
            branches = [(A.BinOp('==', A.Name(name), A.Number(state)), A.Block(graph[state]))
                        for state in sorted(graph)]
            # Every possible entry state is included, and no closure may
            # capture the state. The default is unreachable under this proof.
            replacement = A.While(A.TrueLit(), A.Block([A.If(
                branches, A.Block([A.Break(line=loop.line)]))]), line=loop.line)
            if len(to_source(A.Block([replacement]))) >= len(to_source(A.Block([loop]))):
                raise Unsupported()
            result.extend(block.stmts[i:loop_index])
            result.append(replacement)
            if records is not None:
                records.append((loop.line, len(graph)))
            i = loop_index + 1
        except (Unsupported, ArithmeticError, OverflowError, RecursionError, ValueError):
            result.append(local)
            i += 1
    block.stmts = result


def cleanup_block(block):
    for stmt in block.stmts:
        if isinstance(stmt, A.LocalAssign) and stmt.values and all(isinstance(x, A.Nil) for x in stmt.values):
            stmt.values = []


def tidy_factored_candidate(block):
    """Simplify wrappers without dropping evaluation or changing local scope."""
    result = []
    for statement in block.stmts:
        if isinstance(statement, A.Do):
            has_local = any(isinstance(item, (A.LocalAssign, A.FunctionStat))
                            for item in A.walk(statement.body))
            has_terminal = any(isinstance(item, (A.Return, A.Break, A.Continue))
                               for item in statement.body.stmts)
            if not has_local and not has_terminal:
                result.extend(statement.body.stmts)
                continue
        if isinstance(statement, A.If) and len(statement.branches) == 1:
            condition, body = statement.branches[0]
            if not body.stmts and statement.orelse and statement.orelse.stmts:
                statement.branches = [(A.UnOp('not', condition, line=condition.line), statement.orelse)]
                statement.orelse = None
            elif statement.orelse and not statement.orelse.stmts:
                statement.orelse = None
        result.append(statement)
    block.stmts = result


def preferred_name(expr, default='value'):
    while isinstance(expr, A.Paren):
        expr = expr.inner
    if isinstance(expr, A.Function):
        return 'callback'
    if isinstance(expr, A.Table):
        return 'data'
    if isinstance(expr, A.String):
        return 'text'
    if isinstance(expr, A.Number):
        return 'number'
    if isinstance(expr, (A.TrueLit, A.FalseLit)):
        return 'flag'
    if isinstance(expr, A.Name) and not re.fullmatch(r'Arena\d+', expr.name):
        return expr.name[0].lower() + expr.name[1:] + 'Ref'
    if isinstance(expr, A.Index) and isinstance(expr.key, A.String):
        try:
            name = expr.key.value.decode('ascii')
        except UnicodeDecodeError:
            return default
        if re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', name):
            return name[0].lower() + name[1:]
    if isinstance(expr, A.MethodCall) and expr.method == 'GetService' and len(expr.args) == 1:
        arg = expr.args[0]
        if isinstance(arg, A.String):
            try:
                name = arg.value.decode('ascii')
            except UnicodeDecodeError:
                return default
            if re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', name):
                return name[0].lower() + name[1:] + 'Service'
    if isinstance(expr, A.Call) and isinstance(expr.func, A.Index) and isinstance(expr.func.key, A.String):
        if expr.func.key.value == b'new' and isinstance(expr.func.obj, A.Name):
            name = expr.func.obj.name
            if not re.fullmatch(r'Arena\d+', name):
                return name[0].lower() + name[1:]
        try:
            name = expr.func.key.value.decode('ascii')
        except UnicodeDecodeError:
            return default
        if re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', name):
            return name[0].lower() + name[1:] + 'Result'
    if isinstance(expr, A.Call) and isinstance(expr.func, A.Name) and not re.fullmatch(r'Arena\d+', expr.func.name):
        name = expr.func.name
        return name[0].lower() + name[1:] + 'Result'
    if isinstance(expr, A.MethodCall):
        return expr.method[0].lower() + expr.method[1:] + 'Result'
    return default


class Renamer:
    def __init__(self, source):
        self.used = {t.value for t in tokenize(source) if t.kind == 'name'}
        self.used.update(KEYWORDS)
        self.used.update(('continue', 'export', 'type', 'game', 'workspace', 'script', 'shared', '_G', '_ENV',
                          'math', 'string', 'table', 'buffer', 'bit32', 'type', 'pairs', 'ipairs', 'print',
                          'warn', 'task', 'coroutine', 'assert', 'error', 'pcall', 'xpcall', 'select',
                          'getmetatable', 'setmetatable', 'rawget', 'rawset', 'rawequal', 'tostring',
                          'tonumber', 'next', 'unpack', 'debug', 'utf8', 'os', 'self'))
        self.scopes = [{}]
        self.unresolved = set()

    def fresh(self, preferred):
        if not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', preferred):
            preferred = 'value'
        candidate, suffix = preferred, 2
        while candidate in self.used:
            candidate = preferred + str(suffix)
            suffix += 1
        self.used.add(candidate)
        return candidate

    def declare(self, name, preferred):
        replacement = self.fresh(preferred) if re.fullmatch(r'Arena\d+', name) else name
        self.scopes[-1][name] = replacement
        return replacement

    def resolve(self, name, line):
        for scope in reversed(self.scopes):
            if name in scope:
                return scope[name]
        if re.fullmatch(r'Arena\d+', name):
            self.unresolved.add((line, name))
        return name

    def expression(self, node):
        if node is None:
            return
        if isinstance(node, A.Name):
            node.name = self.resolve(node.name, node.line)
        elif isinstance(node, A.Function):
            self.function(node)
        elif isinstance(node, A.Node):
            for field in getattr(node, '__dataclass_fields__', {}):
                if field != 'line':
                    self.expression(getattr(node, field))
        elif isinstance(node, (list, tuple)):
            for item in node:
                self.expression(item)

    def function(self, node):
        self.scopes.append({})
        node.params = [self.declare(name, 'argument') for name in node.params]
        self.block(node.body, False)
        self.scopes.pop()

    def block(self, node, nested=True):
        if nested:
            self.scopes.append({})
        for index, statement in enumerate(node.stmts):
            hints = {}
            if isinstance(statement, A.LocalAssign):
                for position, name in enumerate(statement.names):
                    if position < len(statement.values) and not isinstance(statement.values[position], A.Nil):
                        continue
                    for later in node.stmts[index + 1:]:
                        if isinstance(later, A.LocalAssign) and name in later.names:
                            break
                        if isinstance(later, A.FunctionStat) and later.is_local and isinstance(later.target, A.Name) and later.target.name == name:
                            break
                        if isinstance(later, A.Assign) and len(later.targets) == len(later.values):
                            for target, value in zip(later.targets, later.values):
                                if isinstance(target, A.Name) and target.name == name:
                                    hints[name] = preferred_name(value)
                                    break
                            if name in hints:
                                break
            self.statement(statement, hints)
        if nested:
            self.scopes.pop()

    def statement(self, node, hints=None):
        if isinstance(node, A.LocalAssign):
            hints = hints or {}
            preferred = [preferred_name(node.values[i]) if i < len(node.values) and not isinstance(node.values[i], A.Nil)
                         else hints.get(name, 'value') for i, name in enumerate(node.names)]
            self.expression(node.values)
            node.names = [self.declare(name, preferred[i]) for i, name in enumerate(node.names)]
        elif isinstance(node, A.FunctionStat):
            if node.is_local and isinstance(node.target, A.Name):
                node.target.name = self.declare(node.target.name, 'callback')
            else:
                self.expression(node.target)
            self.function(node.func)
        elif isinstance(node, A.If):
            for condition, body in node.branches:
                self.expression(condition)
                self.block(body)
            if node.orelse is not None:
                self.block(node.orelse)
        elif isinstance(node, A.While):
            self.expression(node.cond)
            self.block(node.body)
        elif isinstance(node, A.Repeat):
            self.scopes.append({})
            self.block(node.body, False)
            self.expression(node.cond)
            self.scopes.pop()
        elif isinstance(node, A.Do):
            self.block(node.body)
        elif isinstance(node, A.NumericFor):
            self.expression((node.start, node.stop, node.step))
            self.scopes.append({})
            node.var = self.declare(node.var, 'index')
            self.block(node.body, False)
            self.scopes.pop()
        elif isinstance(node, A.GenericFor):
            child = any(isinstance(item, A.MethodCall) and item.method == 'GetChildren'
                        for expr in node.exprs for item in A.walk(expr))
            self.expression(node.exprs)
            self.scopes.append({})
            node.names = [self.declare(name, 'child' if child and i == 1 else 'index' if i == 0 else 'item')
                          for i, name in enumerate(node.names)]
            self.block(node.body, False)
            self.scopes.pop()
        else:
            self.expression(node)


def rename_locals(tree, source):
    renamer = Renamer(source)
    renamer.block(tree, False)
    return renamer.unresolved


HASH_TEMPLATE = '''local check = function(value, length, expected, literal)
  if type(value) ~= "string" then return false end
  if #value ~= length then return false end
  local hash = 5381
  local data = buffer.fromstring(value)
  local index = 0
  while true do
    if index <= length - 4 then
      local word = buffer.readu32(data, index)
      hash = bit32.bxor(hash, word)
      hash = bit32.band(hash * 33, 4294967295)
      index = index + 4
    else
      break
    end
  end
  while true do
    if index < length then
      local byte = buffer.readu8(data, index)
      hash = bit32.bxor(hash, byte)
      hash = bit32.band(hash * 33, 4294967295)
      index = index + 1
    else
      break
    end
  end
  if hash ~= expected then return false end
  return value == literal
end
'''


def function_hash_shape(node, params, locals_count):
    if not isinstance(node, A.Function) or len(node.params) != params or node.is_vararg:
        return None
    locals_ = [name for item in A.walk(node.body) if isinstance(item, A.LocalAssign) for name in item.names]
    names = node.params + locals_
    if len(locals_) != locals_count or len(set(names)) != len(names) or set(names) & {'type', 'buffer', 'bit32'}:
        return None
    mapping = {name: f'__hash_local_{index}' for index, name in enumerate(names)}

    def shape(value):
        if isinstance(value, A.Name):
            return ('Name', mapping.get(value.name, value.name))
        if isinstance(value, A.Node):
            fields = []
            for field in getattr(value, '__dataclass_fields__', {}):
                if field in ('line', 'raw'):
                    continue
                item = getattr(value, field)
                if isinstance(value, A.Function) and field == 'params':
                    item = [mapping.get(name, name) for name in item]
                elif isinstance(value, A.LocalAssign) and field == 'names':
                    item = [mapping.get(name, name) for name in item]
                fields.append((field, shape(item)))
            return (type(value).__name__, tuple(fields))
        if isinstance(value, (list, tuple)):
            return tuple(shape(item) for item in value)
        return value

    return shape(node)


def hash_shape(node):
    return function_hash_shape(node, 4, 5)


# Exact numeric predicate emitted in some Level 1 output. The multiplier is
# odd modulo 2^32, so the xor/shift/multiply sequence is a permutation; it is
# safe to invert only when the entire function shape and constant match.
INTEGER_HASH_TEMPLATE = '''local check = function(value, expected)
  if type(value) ~= "number" then return false end
  if value % 1 ~= 0 then return false end
  local outside = value < -2147483648
  if not outside then outside = value > 2147483647 end
  if outside then return false end
  local hash = value
  hash = bit32.bxor(hash, 1540483477)
  hash = bit32.band(hash * 403 + bit32.lshift(hash, 24), 4294967295)
  hash = bit32.bxor(hash, bit32.rshift(hash, 13))
  return hash == expected
end
'''


def integer_hash_shape(node):
    return function_hash_shape(node, 2, 2)


def integer_hash_inverse(expected):
    if not 0 <= expected <= 0xffffffff:
        raise Unsupported()
    mixed = expected ^ (expected >> 13) ^ (expected >> 26)
    multiplier = 403 + (1 << 24)
    unsigned = ((mixed * pow(multiplier, -1, 1 << 32)) & 0xffffffff) ^ 1540483477
    return unsigned if unsigned < 2**31 else unsigned - 2**32


def integer_hash_candidate(call, template_shape):
    if not isinstance(call, A.Call) or len(call.args) != 2:
        return None
    function = call.func
    while isinstance(function, A.Paren):
        function = function.inner
    if integer_hash_shape(function) not in template_shape:
        return None
    try:
        expected = integer(const(call.args[1]))
        return integer_hash_inverse(expected)
    except (Unsupported, ArithmeticError, OverflowError, ValueError):
        return None


def fold_integer_hashes(node, template_shape, stats):
    if isinstance(node, A.Node):
        for field in getattr(node, '__dataclass_fields__', {}):
            if field != 'line':
                setattr(node, field, fold_integer_hashes(getattr(node, field), template_shape, stats))
        value = integer_hash_candidate(node, template_shape)
        if value is not None:
            stats['integer_folded'] += 1
            # Keep the type guard and evaluate the original argument once, even
            # when it has side effects or returns multiple values.
            name = '__luast_integer_value'
            number = A.Number(abs(value), line=node.line)
            literal = A.UnOp('-', number, line=node.line) if value < 0 else number
            typed = A.BinOp('==', A.Call(A.Name('type'), [A.Name(name)]), A.String(b'number'))
            equal = A.BinOp('==', A.Name(name), literal)
            function = A.Function([name], False, A.Block([A.Return([A.BinOp('and', typed, equal)])]))
            # Parentheses retain the single-result adjustment of the original
            # first argument, which was followed by the hash constant.
            return A.Call(function, [A.Paren(node.args[0])], line=node.line)
        return node
    if isinstance(node, list):
        return [fold_integer_hashes(item, template_shape, stats) for item in node]
    if isinstance(node, tuple):
        return tuple(fold_integer_hashes(item, template_shape, stats) for item in node)
    return node


def string_hash(data):
    value = 5381
    cutoff = len(data) - len(data) % 4
    for offset in range(0, cutoff, 4):
        word = int.from_bytes(data[offset:offset + 4], 'little')
        value = ((value ^ word) * 33) & 0xffffffff
    for byte in data[cutoff:]:
        value = ((value ^ byte) * 33) & 0xffffffff
    return value


def hash_candidate(call, template_shape):
    if not isinstance(call, A.Call) or len(call.args) != 4:
        return None
    function = call.func
    while isinstance(function, A.Paren):
        function = function.inner
    if hash_shape(function) != template_shape:
        return None
    argument, length, expected, literal = call.args
    if not isinstance(literal, A.String):
        return None
    try:
        length_value = integer(const(length))
        hash_value = integer(const(expected))
    except (Unsupported, ArithmeticError, OverflowError):
        return None
    computed = string_hash(literal.value)
    matches = length_value == len(literal.value) and hash_value == computed
    typed = isinstance(argument, A.Call) and isinstance(argument.func, A.Name) and argument.func.name == 'type' and len(argument.args) == 1
    return matches, typed


def standard_library_candidates(tree):
    names = {'type', 'buffer', 'bit32'}
    allowed_tables = {id(item.obj) for item in A.walk(tree)
                      if isinstance(item, A.Index) and isinstance(item.obj, A.Name)
                      and item.obj.name in {'buffer', 'bit32'} and isinstance(item.key, A.String)}
    for item in A.walk(tree):
        if isinstance(item, A.Name) and item.name in {'buffer', 'bit32'} and id(item) not in allowed_tables:
            return False
        if isinstance(item, A.Name) and item.name in {'_G', '_ENV', 'getfenv'}:
            return False
        if isinstance(item, (A.LocalAssign, A.GenericFor)) and names.intersection(item.names):
            return False
        if isinstance(item, A.Function) and names.intersection(item.params):
            return False
        if isinstance(item, A.NumericFor) and item.var in names:
            return False
        if isinstance(item, A.FunctionStat) and item.is_local and isinstance(item.target, A.Name) and item.target.name in names:
            return False
        targets = []
        if isinstance(item, A.Assign):
            targets = item.targets
        elif isinstance(item, A.CompoundAssign):
            targets = [item.target]
        elif isinstance(item, A.FunctionStat) and not item.is_local:
            targets = [item.target]
        for target in targets:
            while isinstance(target, (A.Paren, A.Index)):
                target = target.inner if isinstance(target, A.Paren) else target.obj
            if isinstance(target, A.Name) and target.name in names:
                return False
        if isinstance(item, A.Call) and isinstance(item.func, A.Name) and item.func.name in {'setfenv', 'rawset', 'setmetatable'}:
            return False
    return True


def type_scope_blocked(tree):
    for item in A.walk(tree):
        if isinstance(item, (A.LocalAssign, A.GenericFor)) and 'type' in item.names:
            return True
        if isinstance(item, A.Function) and 'type' in item.params:
            return True
        if isinstance(item, A.NumericFor) and item.var == 'type':
            return True
        if isinstance(item, A.FunctionStat) and isinstance(item.target, A.Name) and item.target.name == 'type':
            return True
        targets = item.targets if isinstance(item, A.Assign) else [item.target] if isinstance(item, A.CompoundAssign) else []
        if any(isinstance(target, A.Name) and target.name == 'type' for target in targets):
            return True
    return False


def fold_hashes(node, template_shape, stats):
    if isinstance(node, A.Node):
        for field in getattr(node, '__dataclass_fields__', {}):
            if field != 'line':
                setattr(node, field, fold_hashes(getattr(node, field), template_shape, stats))
        candidate = hash_candidate(node, template_shape)
        if candidate is not None:
            stats['folded'] += 1
            function = node.func
            while isinstance(function, A.Paren):
                function = function.inner
            stats['hash_loop_lines'].extend(item.line for item in A.walk(function) if isinstance(item, A.While))
            matches, _ = candidate
            argument, _, _, literal = node.args
            if matches:
                return A.BinOp('==', argument, literal, line=node.line)
            if isinstance(argument, A.LITERALS):
                return A.FalseLit(line=node.line)
            evaluated = A.UnOp('not', A.UnOp('not', argument, line=node.line), line=node.line)
            return A.BinOp('and', evaluated, A.FalseLit(line=node.line), line=node.line)
        return node
    if isinstance(node, list):
        return [fold_hashes(item, template_shape, stats) for item in node]
    if isinstance(node, tuple):
        return tuple(fold_hashes(item, template_shape, stats) for item in node)
    return node


class AssignmentAnalysis:
    def __init__(self):
        self.scopes = [{}]
        self.assigned = set()
        self.counter = 0
        self.reads = set()
        self.captured_reads = set()
        self.function_depth = 0
        self.binding_depth = {}
        self.global_reads = set()

    def declare(self, name, line, assigned=False):
        self.counter += 1
        binding = (self.counter, name, line)
        self.binding_depth[binding] = self.function_depth
        self.scopes[-1][name] = binding
        if assigned:
            self.assigned.add(binding)
        return binding

    def resolve(self, name):
        for scope in reversed(self.scopes):
            if name in scope:
                return scope[name]
        return None

    def read(self, node):
        binding = self.resolve(node.name)
        if binding is None:
            if re.fullmatch(r'Arena\d+', node.name):
                self.global_reads.add((node.line, node.name))
        elif binding not in self.assigned:
            read = (node.line, node.name, binding[2])
            self.reads.add(read)
            if self.binding_depth[binding] < self.function_depth:
                self.captured_reads.add(read)

    def expression(self, node):
        if isinstance(node, A.Name):
            self.read(node)
        elif isinstance(node, A.Function):
            self.function(node)
        elif isinstance(node, A.Node):
            for field in getattr(node, '__dataclass_fields__', {}):
                if field != 'line':
                    self.expression(getattr(node, field))
        elif isinstance(node, (list, tuple)):
            for item in node:
                self.expression(item)

    def function(self, node):
        initial = self.assigned.copy()
        self.function_depth += 1
        self.scopes.append({})
        for name in node.params:
            self.declare(name, node.line, True)
        self.block(node.body, False)
        self.scopes.pop()
        self.function_depth -= 1
        self.assigned = initial

    def block(self, node, nested=True):
        if nested:
            self.scopes.append({})
        for statement in node.stmts:
            self.statement(statement)
        if nested:
            self.scopes.pop()

    def target(self, node, reading=False):
        if isinstance(node, A.Name):
            if reading:
                self.read(node)
        else:
            self.expression(node)

    def write(self, node):
        if isinstance(node, A.Name):
            binding = self.resolve(node.name)
            if binding is not None:
                self.assigned.add(binding)

    def statement(self, node):
        if isinstance(node, A.LocalAssign):
            self.expression(node.values)
            for index, name in enumerate(node.names):
                assigned = index < len(node.values) and not isinstance(node.values[index], A.Nil)
                if index >= len(node.values) and node.values:
                    assigned = isinstance(node.values[-1], (A.Call, A.MethodCall, A.VarArg))
                self.declare(name, node.line, assigned)
        elif isinstance(node, A.Assign):
            for target in node.targets:
                self.target(target)
            self.expression(node.values)
            for target in node.targets:
                self.write(target)
        elif isinstance(node, A.CompoundAssign):
            self.target(node.target, True)
            self.expression(node.value)
            self.write(node.target)
        elif isinstance(node, A.FunctionStat):
            if node.is_local and isinstance(node.target, A.Name):
                self.declare(node.target.name, node.line, True)
            else:
                self.target(node.target)
                self.write(node.target)
            self.function(node.func)
        elif isinstance(node, A.Do):
            self.block(node.body)
        elif isinstance(node, A.If):
            initial = self.assigned.copy()
            paths = []
            for condition, body in node.branches:
                self.assigned = initial.copy()
                self.expression(condition)
                self.block(body)
                paths.append(self.assigned.copy())
            self.assigned = initial.copy()
            if node.orelse is not None:
                self.block(node.orelse)
            paths.append(self.assigned.copy())
            self.assigned = set.intersection(*paths)
        elif isinstance(node, A.While):
            self.expression(node.cond)
            initial = self.assigned.copy()
            self.block(node.body)
            self.assigned = initial
        elif isinstance(node, A.Repeat):
            initial = self.assigned.copy()
            self.scopes.append({})
            self.block(node.body, False)
            outer = {binding for scope in self.scopes[:-1] for binding in scope.values()}
            self.assigned.difference_update(outer - initial)
            self.expression(node.cond)
            self.scopes.pop()
            self.assigned = initial
        elif isinstance(node, A.NumericFor):
            self.expression((node.start, node.stop, node.step))
            initial = self.assigned.copy()
            self.scopes.append({})
            self.declare(node.var, node.line, True)
            self.block(node.body, False)
            self.scopes.pop()
            self.assigned = initial
        elif isinstance(node, A.GenericFor):
            self.expression(node.exprs)
            initial = self.assigned.copy()
            self.scopes.append({})
            for name in node.names:
                self.declare(name, node.line, True)
            self.block(node.body, False)
            self.scopes.pop()
            self.assigned = initial
        else:
            self.expression(node)


class LocalBindingDetails(AssignmentAnalysis):
    def __init__(self):
        super().__init__()
        self.details = {}
        self.declarations = []

    def declare(self, name, line, assigned=False):
        binding = super().declare(name, line, assigned)
        self.declarations.append(binding)
        self.details[binding] = {'initial': '<parameter or loop variable>' if assigned else '<implicit nil>', 'writes': []}
        return binding

    def render(self, node):
        return Printer().expr(node).replace('\n', '\\n')

    def statement(self, node):
        if isinstance(node, A.Assign):
            for index, target in enumerate(node.targets):
                if isinstance(target, A.Name):
                    binding = self.resolve(target.name)
                    if binding in self.details:
                        value = self.render(node.values[index]) if index < len(node.values) else '<implicit nil or additional return>'
                        self.details[binding]['writes'].append((node.line, value))
        elif isinstance(node, A.CompoundAssign) and isinstance(node.target, A.Name):
            binding = self.resolve(node.target.name)
            if binding in self.details:
                self.details[binding]['writes'].append((node.line, node.op + '= ' + self.render(node.value)))
        super().statement(node)
        if isinstance(node, A.LocalAssign):
            bindings = self.declarations[-len(node.names):]
            for index, binding in enumerate(bindings):
                if binding in self.details:
                    initial = self.render(node.values[index]) if index < len(node.values) else '<implicit nil or additional return>'
                    self.details[binding]['initial'] = initial
        elif isinstance(node, A.FunctionStat) and node.is_local and isinstance(node.target, A.Name):
            binding = self.resolve(node.target.name)
            if binding in self.details:
                self.details[binding]['initial'] = self.render(node.func)


def loop_details(original, loop, standard_libraries):
    source = loop
    initial = None
    for block in (item for item in A.walk(original) if isinstance(item, A.Block)):
        for index, item in enumerate(block.stmts):
            if isinstance(item, A.While) and item.line == loop.line:
                source = item
                previous = block.stmts[:index]
                break
        else:
            continue
        break
    else:
        previous = []
    state = None
    if source.body.stmts:
        first = statement_state(source.body.stmts[0])
        if first:
            state = first[0]
    if state is None:
        updates = [statement_state(node) for node in A.walk(source.body)]
        assigned = {update[0] for update in updates if update}
        conditioned = {item.name for node in A.walk(source.body) if isinstance(node, A.If)
                       for condition, _ in node.branches for item in A.walk(condition) if isinstance(item, A.Name)}
        candidates = assigned & conditioned
        if len(candidates) == 1:
            state = next(iter(candidates))
    if state:
        for stmt in reversed(previous):
            update = statement_state(stmt)
            if update and update[0] == state and update[1] == '=':
                try:
                    initial = integer(const(update[2]))
                except (Unsupported, ArithmeticError, OverflowError):
                    pass
                break
            if isinstance(stmt, A.LocalAssign) and state in stmt.names:
                index = stmt.names.index(state)
                if index < len(stmt.values):
                    try:
                        initial = integer(const(stmt.values[index]))
                    except (Unsupported, ArithmeticError, OverflowError):
                        pass
                break
    values = set()
    if initial is not None:
        values.add(initial)
    if state:
        for item in A.walk(source.body):
            update = statement_state(item)
            if not update or update[0] != state or update[1] != '=':
                continue
            value = update[2]
            options = [branch for _, branch in value.branches] + [value.orelse] if isinstance(value, A.IfExpr) else [value]
            for option in options:
                try:
                    values.add(integer(const(option)))
                except (Unsupported, ArithmeticError, OverflowError):
                    pass
    first = statement_state(source.body.stmts[0]) if source.body.stmts else None
    if first and isinstance(first[2], A.Call):
        fn = first[2].func
        supported = (standard_libraries and isinstance(fn, A.Index) and isinstance(fn.obj, A.Name)
                     and fn.obj.name == 'bit32' and isinstance(fn.key, A.String) and fn.key.value == b'bxor')
        reason = 'state update pattern unsupported or builtins not proven' if not supported else 'state or exits not proven'
    else:
        reason = 'state or exits not proven'
    return state, initial, sorted(values), reason


def report(original, output, unresolved):
    before = list(A.walk(original))
    remaining = list(A.walk(output))
    loops = [x for x in remaining if true_loop(x)]
    identifiers = set()
    for item in remaining:
        if isinstance(item, A.Name) and re.fullmatch(r'Arena\d+', item.name):
            identifiers.add((item.line, item.name))
        elif isinstance(item, A.LocalAssign):
            identifiers.update((item.line, name) for name in item.names if re.fullmatch(r'Arena\d+', name))
        elif isinstance(item, A.Function):
            identifiers.update((item.line, name) for name in item.params if re.fullmatch(r'Arena\d+', name))
        elif isinstance(item, A.NumericFor) and re.fullmatch(r'Arena\d+', item.var):
            identifiers.add((item.line, item.var))
        elif isinstance(item, A.GenericFor):
            identifiers.update((item.line, name) for name in item.names if re.fullmatch(r'Arena\d+', name))
        elif isinstance(item, A.MethodCall) and re.fullmatch(r'Arena\d+', item.method):
            identifiers.add((item.line, item.method))
        elif isinstance(item, A.Index) and isinstance(item.key, A.String) and re.fullmatch(rb'Arena\d+', item.key.value):
            identifiers.add((item.key.line, item.key.value.decode('ascii')))
        elif isinstance(item, A.Table):
            identifiers.update((key.line, key.value.decode('ascii')) for key, _ in item.hash_items
                               if isinstance(key, A.String) and re.fullmatch(rb'Arena\d+', key.value))
    predicates = [x for x in remaining if isinstance(x, A.Call) and isinstance(x.func, (A.Function, A.Paren))
                  and any(isinstance(n, A.Function) for n in A.walk(x.func))]
    template = parse(HASH_TEMPLATE).stmts[0].values[0]
    template_shape = hash_shape(template)
    hash_candidates = [(item.line, result) for item in predicates
                       if (result := hash_candidate(item, template_shape)) is not None]
    stats = getattr(output, 'hash_stats', {'folded': 0, 'type_scope_rejected': 0, 'environment_rejected': 0,
                                          'disabled': True, 'hash_loop_lines': []})
    lines = ['Parser: existing Lua/Luau subset, not full Luau.',
             'Hash folding and bit32 state recovery assume standard globals; external mutation is not verified.',
             f'Hash predicates folded: {stats["folded"]}; rejected by conservative type scope check: {stats["type_scope_rejected"]}; '
             f'rejected by other environment checks: {stats["environment_rejected"]}; disabled: {stats["disabled"]}.',
             f'Integer hash predicates folded: {stats.get("integer_folded", 0)}.',
             'Type scope check conservatively scans the entire input, including unrelated scopes.',
             'Control-flow recovery: bounded acyclic dispatchers and limited linear cycles only.',
             'Cleanup and name recovery: limited; observable behavior is not proven.',
             'Unstructured while-true loops:']
    if getattr(output, 'factor_joins', False):
        lines.insert(-1, 'Common branch tails factored experimentally; runtime equivalence is not established.')
    standard_libraries = standard_library_candidates(original)
    for item in loops:
        state, initial, values, reason = loop_details(original, item, standard_libraries)
        lines.append(f'line {item.line}')
        lines.append(f'  state: {state or "unknown"}; initial: {initial if initial is not None else "unknown"}; '
                     f'observed literal values: {values}; reachable values may be incomplete')
        lines.append(f'  reason: {reason}')
    lines.append('Branches folded from consecutive constant local assignments:')
    for line, value, dead_loops in getattr(output, 'constant_records', []):
        lines.append(f'line {line}: {str(value).lower()}; discarded branch while-true loops: {dead_loops}')
    lines.append('Hash-function loops removed with folded predicates (CFG path counts not computed):')
    lines.extend(f'line {line}: before=unknown; after=unknown; independent per-branch side-effect equivalence: not established' for line in stats['hash_loop_lines'])
    lines.append('Dispatcher CFG path checks (state-graph paths; payload control flow and branch feasibility are not counted):')
    for line, before_paths, after_paths, accepted in getattr(output, 'cfg_records', []):
        before_count = 'unbounded' if before_paths == math.inf else str(before_paths)
        after_count = 'unbounded' if after_paths == math.inf else str(after_paths)
        lines.append(f'line {line}: before={before_count}; after={after_count}; '
                     f'{"accepted" if accepted else "rejected: path count mismatch"}')
        lines.append('  independent per-branch side-effect equivalence: not established')
    pruned = getattr(output, 'pruned_records', [])
    if pruned:
        lines.append('Dispatcher graphs specialized; runtime loops retained:')
        lines.extend(f'line {line}: states={states}; pruned' for line, states in pruned)
    lines.append('Remaining Arena identifiers:')
    lines.extend(f'line {line}: {name}' for line, name in sorted(identifiers))
    lines.append('Unresolved global Arena references:')
    lines.extend(f'line {line}: {name}' for line, name in sorted(unresolved))
    details = LocalBindingDetails()
    details.block(output, False)
    lines.append('Remaining local Arena bindings (input declaration and write lines):')
    for binding, detail in sorted(details.details.items(), key=lambda pair: (pair[0][2], pair[0][0])):
        if not re.fullmatch(r'Arena\d+', binding[1]):
            continue
        lines.append(f'line {binding[2]}: {binding[1]}; initial value: {detail["initial"]}; '
                     'reason: local identifier was not renamed')
        lines.extend(f'  assignment line {line}: {value}' for line, value in detail['writes'])
    lines.append('Unresolved global values:')
    for name in sorted({name for _, name in unresolved}):
        fields = set()
        for item in before:
            if (isinstance(item, A.Index) and isinstance(item.obj, A.Name)
                    and (item.obj.line, item.obj.name) in unresolved and item.obj.name == name
                    and isinstance(item.key, A.String)):
                fields.add(item.key.value.decode('ascii', errors='backslashreplace'))
        detail = ', '.join(sorted(fields)) if fields else 'none identified'
        inferred = None
        if {'EasingStyle', 'EasingDirection'} <= fields:
            inferred = 'Enum (field signature)'
        elif 'new' in fields:
            for function in (item for item in before if isinstance(item, A.Function)):
                parts = list(A.walk(function))
                has_name = any(isinstance(item, A.Name) and (item.line, item.name) in unresolved
                               and item.name == name for item in parts)
                has_create = any(isinstance(item, A.MethodCall) and item.method == 'Create' for item in parts)
                if has_name and has_create:
                    inferred = 'TweenInfo (new and Create in same function)'
                    break
        suffix = f'; inferred candidate: {inferred}; not substituted or proven' if inferred else '; no proven binding in input'
        lines.append(f'{name}: unknown global; observed fields: {detail}{suffix}')
    occurrences = [(line, match.start() + 1, match.group())
                   for line, text in enumerate(to_source(output).splitlines(), 1)
                   for match in re.finditer(r'Arena[0-9]+', text)]
    counts = Counter(name for _, _, name in occurrences)
    lines.append(f'Output regex Arena[0-9]+ occurrences: {len(occurrences)}')
    lines.append('Output regex counts by name:')
    lines.extend(f'{name}: {counts[name]}' for name in sorted(counts))
    lines.append('Output regex occurrence locations (includes strings and substrings):')
    lines.extend(f'output line {line}, column {column}: {name}' for line, column, name in occurrences)
    lines.append('Input read-before-assignment diagnostics below refer to original names and input lines, not output identifiers.')
    lines.append('Recognized unresolved hash predicates:')
    lines.extend(f'line {line}: {"matching" if matches else "mismatching"} length and hash; '
                 f'{"type call" if typed else "other argument"}'
                 for line, (matches, typed) in hash_candidates)
    lines.append('Unresolved inline function predicates:')
    lines.extend(f'line {x.line}' for x in predicates)
    analysis = LocalBindingDetails()
    analysis.block(original, False)
    forward_bindings = {(binding[1], binding[2]) for binding, detail in analysis.details.items()
                        if detail['initial'] in ('nil', '<implicit nil>', '<implicit nil or additional return>')
                        and any(line > binding[2] for line, _ in detail['writes'])}
    forward_reads = {read for read in analysis.captured_reads if (read[1], read[2]) in forward_bindings}
    lines.append(f'Captured forward-declaration reads (invocation order unknown): {len(forward_reads)}')
    lines.append('Other potential reads before definite assignment (may include infeasible paths):')
    lines.extend(f'line {line}: {name} (declared line {declared})'
                 for line, name, declared in sorted(analysis.reads - forward_reads))
    lines.append('Unresolved global Arena reads in input (may be intentional globals):')
    lines.extend(f'line {line}: {name}' for line, name in sorted(analysis.global_reads))
    lines.append('Assignment analysis is conservative and does not establish closure invocation order or full control flow.')
    lines.append(f'Input while-true loops: {sum(true_loop(x) for x in before)}')
    lines.append(f'Remaining while-true loops: {len(loops)}')
    lines.append('Input and output were not executed by this tool; behavioral equivalence has not been established.')
    return '\n'.join(lines) + '\n'


def transform(source, args):
    if re.search(r'^\s*--!', source, re.MULTILINE):
        raise Unsupported('Luau directives cannot be safely round-tripped')
    original = checked_tree(source)
    result = copy.deepcopy(original)
    standard_libraries = standard_library_candidates(original)
    stats = {'folded': 0, 'integer_folded': 0, 'type_scope_rejected': 0, 'environment_rejected': 0,
             'disabled': args.no_fold, 'hash_loop_lines': []}
    constant_records = []
    if not args.no_fold:
        template = parse(HASH_TEMPLATE).stmts[0].values[0]
        template_shape = hash_shape(template)
        if standard_libraries:
            result = fold_hashes(result, template_shape, stats)
            # The dispatcher cleaner can emit either equivalent branch form.
            templates = [INTEGER_HASH_TEMPLATE, INTEGER_HASH_TEMPLATE.replace(
                'if not outside then outside = value > 2147483647 end',
                'if outside then else outside = value > 2147483647 end')]
            integer_shapes = {integer_hash_shape(parse(text).stmts[0].values[0]) for text in templates}
            result = fold_integer_hashes(result, integer_shapes, stats)
        else:
            candidates = sum(hash_candidate(item, template_shape) is not None for item in A.walk(result))
            reason = 'type_scope_rejected' if type_scope_blocked(original) else 'environment_rejected'
            stats[reason] = candidates
        result = fold_expressions(result)
        transform_blocks(result, fold_block)
        transform_blocks(result, lambda block: fold_known_do(block, constant_records))
    cfg_records = []
    pruned_records = []
    if not args.no_unflatten:
        used = {t.value for t in tokenize(source) if t.kind == 'name'}
        counter = [0]
        def fresh():
            while True:
                counter[0] += 1
                name = '__luast_condition_' + str(counter[0])
                if name not in used:
                    used.add(name)
                    return name
        transform_blocks(result, lambda block: unflatten_block(
            block, fresh, standard_libraries, cfg_records, getattr(args, 'factor_joins', False)))
        if getattr(args, 'factor_joins', False):
            transform_blocks(result, lambda block: prune_dispatch_block(block, pruned_records))
    if getattr(args, 'factor_joins', False) and not args.no_fold:
        transform_blocks(result, lambda block: fold_straight_line_conditions(block, constant_records))
    if not args.no_cleanup:
        transform_blocks(result, cleanup_block)
        if getattr(args, 'factor_joins', False):
            transform_blocks(result, tidy_factored_candidate)
    unresolved = rename_locals(result if not args.no_rename else copy.deepcopy(result), source)
    if getattr(args, 'factor_joins', False) and not args.no_fold:
        transform_blocks(result, annotate_possible_base64)
    result.hash_stats = stats
    result.factor_joins = getattr(args, 'factor_joins', False)
    result.cfg_records = cfg_records
    result.pruned_records = pruned_records
    result.constant_records = constant_records
    return original, result, unresolved


def run(source, args):
    original, result, unresolved = transform(source, args)
    text = to_source(result)
    checked_tree(text)
    return text, report(original, result, unresolved)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', required=True, type=Path)
    parser.add_argument('--report', required=True, type=Path)
    parser.add_argument('--no-fold', action='store_true')
    parser.add_argument('--no-unflatten', action='store_true')
    parser.add_argument('--no-cleanup', action='store_true')
    parser.add_argument('--no-rename', action='store_true')
    parser.add_argument('--factor-joins', action='store_true',
                        help='factor common branch tails in the unverified source-level candidate')
    args = parser.parse_args()
    paths = [p.resolve() for p in (args.input, args.output, args.report)]
    if len(set(paths)) != 3:
        parser.error('Input, output, and report must be different files')
    try:
        source = args.input.read_text(encoding='utf-8')
        text, summary = run(source, args)
        args.output.write_text(text, encoding='utf-8')
        args.report.write_text(summary, encoding='utf-8')
    except (OSError, UnicodeError, LuaSyntaxError, Unsupported) as exc:
        print(str(exc), file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
