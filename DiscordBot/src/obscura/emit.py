"""Partial Lua emitter for decoded Obscura blocks.

The emitter is deliberately literal: it only writes statements for opcodes whose
semantics are anchored in the handler body (see semantics.py). Anything else is
kept as a numbered comment so the listing never claims more than was proven.
"""

from __future__ import annotations

import handlers
import semantics


def _arg(x):
    return f"K[{x}]"


def emit_block(block, opcode_table, handler_bodies, effects, label="B0"):
    verified, _ = semantics.resolve(opcode_table, handler_bodies)
    instrs = block["_instructions"]
    targets = set()
    for op, a, b in instrs:
        if verified.get(op, ("", 0, 0))[0] == "jump":
            targets.add(a + 1)
    stack, out = [], []
    out.append(f"-- {label}: {len(instrs)} instructions, partial lift")
    cache = {}

    def pop():
        return stack.pop() if stack else "?"

    def push(value):
        stack.append(value)

    for ip, (op, a, b) in enumerate(instrs, start=1):
        if ip in targets:
            out.append(f"::L{ip}::")
        kind = verified.get(op, ("", 0, 0))[0]
        if kind == "push_nil":
            push("nil")
        elif kind == "push_bool":
            push(f"({a} == 1)")
        elif kind == "loadk":
            push(_arg(a))
        elif kind == "getk":
            push(f"K[{a}]")
        elif kind == "newtable":
            push("{}")
        elif kind == "closure":
            push(f"closure({a})")
        elif kind == "gettable":
            key, table = pop(), pop()
            push(f"{table}[{key}]")
        elif kind == "settable":
            value, key, table = pop(), pop(), pop()
            out.append(f"{table}[{key}] = {value}")
        elif kind == "getglobal":
            push(f"G[{a}]")
        elif kind == "setupval":
            out.append(f"U[{a}] = {pop()}")
        elif kind == "newupval":
            out.append(f"U[{a}] = {{}}")
        elif kind == "pop_n":
            for _ in range(a):
                pop()
        elif kind == "jump":
            out.append(f"goto L{a + 1}")
        elif kind == "call":
            argc = a
            args = [pop() for _ in range(argc)][::-1]
            callee = pop()
            tmp = f"r{ip}"
            out.append(f"{tmp} = {callee}({', '.join(args)})")
            if b != 1:
                push(tmp)
        elif kind == "getupval":
            push(f"U[{a}]")
        elif kind == "swap":
            top, below = pop(), pop()
            push(top)
            push(below)
            out.append(f"-- swap {below} <-> {top}")
        elif kind == "binop":
            y, x = pop(), pop()
            push(f"builtin[{a}]({x}, {y})")
        elif kind == "return_n":
            values = [pop() for _ in range(a)][::-1]
            out.append(f"return {', '.join(values) if values else ''}")
        elif kind == "dup":
            push(stack[-1] if stack else "?")
        elif kind == "unop":
            push(f"builtin[{a}]({pop()})")
        elif kind == "test_jump_peek_true":
            out.append(f"if {stack[-1] if stack else '?'} then goto L{a + 1} end")
        elif kind == "setk":
            out.append(f"K[{a}] = {pop()}")
        elif kind == "setglobal":
            out.append(f"G[{a}] = {pop()}")
        elif kind == "pop_n_nil":
            for _ in range(a):
                pop()
            push("nil")
        elif kind == "getupval_b":
            push(f"U[{b}]")
        elif kind == "push_var":
            push("lad")
        elif kind == "test_jump_peek":
            out.append(f"if not {stack[-1] if stack else '?'} then goto L{a + 1} end")
        elif kind == "test_jump":
            value = pop()
            out.append(f"if not {value} then goto L{a + 1} end")
        elif kind == "drain":
            out.append("-- dispatch next (handler trampoline)")
        else:
            effect = effects.get(str(op))
            pops, pushes = (effect["pops"], effect["pushes"]) if effect else (0, 0)
            for _ in enumerate(range(pops)):
                pop()
            for _ in enumerate(range(pushes)):
                push(f"?r{len(stack) + 1}")
            out.append(f"-- ip {ip}: op{op} (semantics unresolved)")
    return "\n".join(out)
