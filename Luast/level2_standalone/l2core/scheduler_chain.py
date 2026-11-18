"""Verify a one-root linear scheduler dependency graph, without running it."""
from __future__ import annotations

from .level2 import Level2Layout, StateRecord, VmInstruction

MAX_RECORDS = 65535


def dependency_chain(layout: Level2Layout) -> tuple[int, ...] | None:
    """Return the only possible dependency order, or None if not a chain.

    This is graph analysis of decoded records, not proof of wrapper reachability,
    queue initialization, successful execution, runtime values, or VM keys.
    Indices are one-based as in the wrapper. No instruction is executed.
    """
    if not isinstance(layout, Level2Layout):
        return None
    records, links = layout.records, layout.dependency_links
    count = len(records)
    if not 2 <= count <= MAX_RECORDS or len(links) != count - 1:
        return None
    if len(layout.instructions) != count:
        return None
    if any(isinstance(n, bool) or not isinstance(n, int) or not 1 <= n <= count for n in links):
        return None
    if len(set(links)) != len(links):
        return None
    roots = set(range(1, count + 1)).difference(links)
    if len(roots) != 1:
        return None
    expected_op, expected_dep = 0, 0
    for row in records:
        if (not isinstance(row, StateRecord)
                or any(type(value) is not int for value in
                       (row.operation_start, row.operation_count, row.dependency_start, row.dependency_count))
                or row.operation_start != expected_op or row.operation_count != 1
                or row.dependency_start != expected_dep or row.dependency_count not in (0, 1)):
            return None
        expected_op += row.operation_count
        expected_dep += row.dependency_count
    if expected_op != count or expected_dep != len(links):
        return None
    current = next(iter(roots))
    seen = set()
    chain = []
    while current not in seen:
        seen.add(current)
        chain.append(current)
        row = records[current - 1]
        if row.dependency_count == 0:
            return tuple(chain) if len(chain) == count else None
        current = links[row.dependency_start]
    return None


def derive_shuffle_permutation(layout: Level2Layout, encrypted_words: tuple[int, ...],
                               left: int, right: int) -> tuple[int, ...]:
    """Calculate one group's scheduler permutation for caller-supplied keys.

    Supports only the observed one-group linear profile with one opcode 2 per
    shuffle step and one opcode 3 at the end. The caller must separately prove
    the words, keys, graph provenance and wrapper compatibility. This does not
    evaluate wrapper code or prove that the result represents source behavior.
    """
    from .level2_cipher import _u32, decode_key_word

    chain = dependency_chain(layout)
    if chain is None:
        raise ValueError("scheduler is not a validated linear graph")
    count = len(chain)
    if not isinstance(encrypted_words, tuple) or len(encrypted_words) != count - 1:
        raise ValueError("expected one encrypted word for each shuffle step")
    words = tuple(_u32(x) for x in encrypted_words)
    left, right = _u32(left), _u32(right)
    operations = [layout.instructions[layout.records[index - 1].operation_start] for index in chain]
    if (type(layout.terminal_instruction) is not int
            or layout.terminal_instruction != layout.records[chain[-1] - 1].operation_start
            or any(not isinstance(op, VmInstruction) or type(op.opcode) is not int
                   or type(op.operand) is not int or type(op.value) is not int for op in operations)
            or any(op.opcode != 2 or op.operand != 1 for op in operations[:-1])
            or operations[-1].opcode != 3 or operations[-1].operand != 1
            or operations[-1].value != 0
            or {op.value for op in operations[:-1]} != set(range(1, count))):
        raise ValueError("unsupported scheduler operation sequence")
    values = list(range(1, count + 1))
    for op in operations[:-1]:
        # Wrapper's af = #Y[group] - av + 1, ar = 1 + aw % af.
        tail = count - op.value
        other = decode_key_word(left, right, words[op.value - 1]) % (tail + 1)
        values[tail], values[other] = values[other], values[tail]
    return tuple(values)


def count_initialization_hints(tree, count: int, root: int) -> int:
    """Find the exact three-statement initial-queue syntax; not runtime proof.

    A lexical match can be shadowed, unreachable, or later mutated. Only
    literal, consecutive statements are considered, never interpreted.
    """
    from . import ast_nodes as A

    def number(node, value):
        return isinstance(node, A.Number) and not isinstance(node.value, bool) and node.value == value

    matches = visited = 0
    for node in A.walk(tree):
        visited += 1
        if visited > 1_000_000:
            return 0
        if not isinstance(node, A.Block):
            continue
        for first, second, third in zip(node.stmts, node.stmts[1:], node.stmts[2:]):
            if not (isinstance(first, A.LocalAssign) and len(first.names) == len(first.values) == 1
                    and isinstance(first.values[0], A.Call)):
                continue
            call = first.values[0]
            if not (isinstance(call.func, A.Index) and isinstance(call.func.obj, A.Name)
                    and call.func.obj.name == "table" and isinstance(call.func.key, A.String)
                    and call.func.key.value == b"create" and len(call.args) == 2
                    and number(call.args[0], count) and number(call.args[1], 1)):
                continue
            if not (isinstance(second, A.Assign) and len(second.targets) == len(second.values) == 1
                    and number(second.values[0], 0) and isinstance(second.targets[0], A.Index)
                    and isinstance(second.targets[0].obj, A.Name)
                    and second.targets[0].obj.name == first.names[0] and number(second.targets[0].key, root)):
                continue
            if not (isinstance(third, A.LocalAssign) and len(third.names) == len(third.values) == 1
                    and isinstance(third.values[0], A.Table) and not third.values[0].hash_items
                    and len(third.values[0].array_items) == 1 and number(third.values[0].array_items[0], root)):
                continue
            matches += 1
            if matches > 1:
                return matches
    return matches


def find_shuffle_literal_hint(tree, count: int):
    """Find one adjacent pair of singleton numeric groups of sizes N and N-1.

    Returns literal tuples only if the pair is unique; it is a syntax hint, not
    proof the wrapper uses those tables as shuffle inputs. Callers must verify
    dataflow and state/key provenance before treating a permutation as valid.
    """
    from . import ast_nodes as A
    if isinstance(count, bool) or not isinstance(count, int) or not 2 <= count <= MAX_RECORDS:
        return None

    def group(value, expected):
        if (not isinstance(value, A.Table) or value.hash_items or len(value.array_items) != 1
                or not isinstance(value.array_items[0], A.Table)):
            return None
        inner = value.array_items[0]
        if inner.hash_items or len(inner.array_items) != expected:
            return None
        result = []
        for item in inner.array_items:
            if (not isinstance(item, A.Number) or isinstance(item.value, bool)
                    or not isinstance(item.value, int) or not 0 <= item.value <= 0xffffffff):
                return None
            result.append(item.value)
        return tuple(result)

    found = []
    visited = 0
    for node in A.walk(tree):
        visited += 1
        if visited > 1_000_000:
            return None
        if not isinstance(node, A.Block):
            continue
        for a, b in zip(node.stmts, node.stmts[1:]):
            if not (isinstance(a, A.LocalAssign) and isinstance(b, A.LocalAssign)
                    and len(a.names) == len(a.values) == len(b.names) == len(b.values) == 1):
                continue
            values, words = group(a.values[0], count), group(b.values[0], count - 1)
            if values is not None and words is not None:
                found.append((values, words))
                if len(found) > 1:
                    return None
    return found[0] if found else None
