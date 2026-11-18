#!/usr/bin/env python3
"""Standalone Luast source decompiler / cleanup pass.

This tool consumes recovered Lua/Luau source. It never executes the input. The
Level 1 recovery pipeline may already have expanded the constant pool; this
pass removes only syntax-safe VM residue, runs the existing readability passes,
and validates the emitted source with the same parser.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "deobfuscator"))

from luastdeob import ast_nodes as A  # noqa: E402
from luastdeob.parser import parse  # noqa: E402
from luastdeob.polish import polish  # noqa: E402
from luastdeob.printer import to_source  # noqa: E402

_GENERATED = re.compile(r"^(?:Arena|v|t|p|q|r|s|x|y|z)\d+$")


def _contains_local(node: A.Node) -> bool:
    return any(isinstance(item, (A.LocalAssign, A.FunctionStat)) for item in A.walk(node))


def _clean_expr(node):
    if isinstance(node, A.Node):
        for field in getattr(node, "__dataclass_fields__", {}):
            value = getattr(node, field)
            if isinstance(value, A.Block):
                setattr(node, field, _clean_block(value))
            elif isinstance(value, list):
                setattr(node, field, [_clean_expr(item) for item in value])
            elif isinstance(value, tuple):
                setattr(node, field, tuple(_clean_expr(item) for item in value))
            elif isinstance(value, A.Node):
                setattr(node, field, _clean_expr(value))
    return node


def _clean_block(block: A.Block) -> A.Block:
    """Remove empty declarations and scope-only VM wrappers conservatively."""
    out = []
    for statement in block.stmts:
        statement = _clean_expr(statement)
        if isinstance(statement, A.Do):
            body = statement.body
            if not body.stmts:
                continue
            # A do-block with no local/function declaration contributes no
            # lexical scope; flattening it removes dispatcher wrappers without
            # changing evaluation order or variable binding.
            if not _contains_local(body):
                out.extend(body.stmts)
                continue
        out.append(statement)
    block.stmts = out
    return block


def _rename_api_exports(tree: A.Block) -> int:
    """Use returned table keys to name generated top-level API bindings."""
    mapping: dict[str, str] = {}
    used = {node.name for node in A.walk(tree) if isinstance(node, A.Name)}
    for node in A.walk(tree):
        if not isinstance(node, A.Return):
            continue
        for value in node.values:
            if not isinstance(value, A.Table):
                continue
            for key, item in value.hash_items:
                if not isinstance(key, A.String) or not isinstance(item, A.Name):
                    continue
                try:
                    label = key.value.decode("ascii")
                except UnicodeDecodeError:
                    continue
                if not label or not label[0].isalpha() or not item.name.startswith("Arena"):
                    continue
                candidate = label[0].lower() + label[1:]
                if candidate in used and candidate != item.name:
                    continue
                mapping[item.name] = candidate
                used.add(candidate)
    if not mapping:
        return 0

    def replace(node):
        if isinstance(node, A.Name) and node.name in mapping:
            node.name = mapping[node.name]
        elif isinstance(node, A.LocalAssign):
            node.names = [mapping.get(name, name) for name in node.names]
        elif isinstance(node, A.NumericFor):
            node.var = mapping.get(node.var, node.var)
        elif isinstance(node, A.GenericFor):
            node.names = [mapping.get(name, name) for name in node.names]
        elif isinstance(node, A.Function):
            node.params = [mapping.get(name, name) for name in node.params]
        return node

    for node in A.walk(tree):
        replace(node)
    return len(mapping)


class _DynamicState(Exception):
    pass


def _constant_value(node, env):
    if isinstance(node, A.Number):
        return node.value
    if isinstance(node, A.TrueLit):
        return True
    if isinstance(node, A.FalseLit):
        return False
    if isinstance(node, A.Name) and node.name in env:
        return env[node.name]
    if isinstance(node, A.UnOp):
        value = _constant_value(node.operand, env)
        if node.op == "-": return -value
        if node.op == "not": return not value
    if isinstance(node, A.BinOp):
        left = _constant_value(node.left, env)
        right = _constant_value(node.right, env)
        operations = {
            "+": lambda: left + right, "-": lambda: left - right,
            "*": lambda: left * right, "/": lambda: left / right,
            "%": lambda: left % right, "<": lambda: left < right,
            "<=": lambda: left <= right, ">": lambda: left > right,
            ">=": lambda: left >= right, "==": lambda: left == right,
            "~=": lambda: left != right,
        }
        if node.op not in operations:
            raise _DynamicState()
        return operations[node.op]()
    if isinstance(node, A.IfExpr):
        for condition, value in node.branches:
            selected = _constant_value(condition, env)
            if not isinstance(selected, bool):
                raise _DynamicState()
            if selected:
                return _constant_value(value, env)
        return _constant_value(node.orelse, env)
    raise _DynamicState()


def _execute_static(statements, env, state_name):
    emitted = []
    for statement in statements:
        if isinstance(statement, A.If):
            chosen = None
            for condition, body in statement.branches:
                selected = _constant_value(condition, env)
                if not isinstance(selected, bool):
                    raise _DynamicState()
                if selected:
                    chosen = body
                    break
            if chosen is None:
                chosen = statement.orelse
            if chosen is not None:
                nested, signal = _execute_static(chosen.stmts, env, state_name)
                emitted.extend(nested)
                if signal:
                    return emitted, signal
            continue
        if isinstance(statement, A.Do):
            nested, signal = _execute_static(statement.body.stmts, env, state_name)
            emitted.extend(nested)
            if signal:
                return emitted, signal
            continue
        if isinstance(statement, A.Break):
            return emitted, "break"
        if isinstance(statement, A.Continue):
            return emitted, "continue"
        if isinstance(statement, A.Return):
            emitted.append(statement)
            return emitted, "return"
        if isinstance(statement, A.CompoundAssign) and isinstance(statement.target, A.Name) \
                and statement.target.name == state_name:
            old = env[state_name]
            value = _constant_value(statement.value, env)
            env[state_name] = old + value if statement.op == "+" else old - value
            continue
        if isinstance(statement, A.Assign) and len(statement.targets) == len(statement.values) == 1 \
                and isinstance(statement.targets[0], A.Name) and statement.targets[0].name == state_name:
            env[state_name] = _constant_value(statement.values[0], env)
            continue
        emitted.append(statement)
    return emitted, None


def _unroll_static_loop(loop, known):
    if not isinstance(loop, A.While) or not isinstance(loop.cond, A.TrueLit):
        return None
    candidates = []
    for item in A.walk(loop.body):
        if isinstance(item, A.CompoundAssign) and isinstance(item.target, A.Name):
            candidates.append(item.target.name)
        elif isinstance(item, A.Assign) and item.targets and isinstance(item.targets[0], A.Name):
            candidates.append(item.targets[0].name)
    for state_name in candidates:
        if state_name not in known:
            continue
        env = dict(known)
        emitted = []
        try:
            for _ in range(256):
                part, signal = _execute_static(loop.body.stmts, env, state_name)
                emitted.extend(part)
                if signal in ("break", "return"):
                    return A.Block(emitted, line=loop.line)
                if signal is None:
                    break
        except (_DynamicState, ZeroDivisionError):
            continue
    return None


def _simplify_state_loops(block: A.Block) -> int:
    changed = 0
    for statement in block.stmts:
        for item in A.walk(statement):
            if isinstance(item, A.Block) and item is not block:
                changed += _simplify_state_loops(item)
    known = {}
    output = []
    for statement in block.stmts:
        if isinstance(statement, A.LocalAssign):
            for name, value in zip(statement.names, statement.values):
                try: known[name] = _constant_value(value, known)
                except _DynamicState: known.pop(name, None)
        elif isinstance(statement, A.Assign) and len(statement.targets) == len(statement.values) == 1 \
                and isinstance(statement.targets[0], A.Name):
            try: known[statement.targets[0].name] = _constant_value(statement.values[0], known)
            except _DynamicState: known.pop(statement.targets[0].name, None)
        replacement = _unroll_static_loop(statement, known)
        if replacement is not None:
            output.extend(replacement.stmts)
            changed += 1
        else:
            output.append(statement)
    block.stmts = output
    return changed


def clean_source(source: str) -> tuple[str, dict[str, int]]:
    tree = parse(source)
    before = {
        "do_blocks": sum(isinstance(n, A.Do) for n in A.walk(tree)),
        "empty_generated_locals": sum(
            isinstance(n, A.LocalAssign) and not n.values
            and all(_GENERATED.match(name) for name in n.names)
            for n in A.walk(tree)
        ),
    }
    tree = _clean_block(tree)
    state_loops_removed = _simplify_state_loops(tree)
    tree = _clean_block(tree)
    # Existing polish passes are intentionally run only after source recovery;
    # they restore obj:method(...) calls, propagate one-use copies, recover
    # simple numeric loops, localize safe assignments, and rename short junk
    # identifiers. No pass evaluates Lua or calls user code.
    tree = polish(tree, set())
    tree = _clean_block(tree)
    renamed_exports = _rename_api_exports(tree)
    text = to_source(tree)
    parse(text)
    after = {
        "do_blocks": sum(isinstance(n, A.Do) for n in A.walk(tree)),
        "empty_generated_locals": sum(
            isinstance(n, A.LocalAssign) and not n.values
            and all(_GENERATED.match(name) for name in n.names)
            for n in A.walk(tree)
        ),
    }
    return text, {
        "do_blocks_removed": max(0, before["do_blocks"] - after["do_blocks"]),
        "empty_generated_locals_removed": max(
            0, before["empty_generated_locals"] - after["empty_generated_locals"]
        ),
        "api_exports_renamed": renamed_exports,
        "state_loops_removed": state_loops_removed,
    }


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description="Clean recovered Luast Lua/Luau source without executing it")
    ap.add_argument("input", type=Path)
    ap.add_argument("output", type=Path)
    args = ap.parse_args(argv)
    try:
        source = args.input.read_text(encoding="utf-8-sig")
        output, stats = clean_source(source)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(output, encoding="utf-8", newline="\n")
        print(f"LUAST_DECOMPILER:MODE=source")
        print(f"LUAST_DECOMPILER:DO_REMOVED={stats['do_blocks_removed']}")
        print(f"LUAST_DECOMPILER:LOCALS_REMOVED={stats['empty_generated_locals_removed']}")
        print(f"LUAST_DECOMPILER:EXPORTS_RENAMED={stats['api_exports_renamed']}")
        print(f"LUAST_DECOMPILER:STATE_LOOPS_REMOVED={stats['state_loops_removed']}")
        print(f"LUAST_DECOMPILER:BYTES={len(output.encode('utf-8'))}")
        return 0
    except Exception as exc:
        try:
            args.output.unlink(missing_ok=True)
        except OSError:
            pass
        print(f"LUAST_DECOMPILER:ERROR={type(exc).__name__}: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
