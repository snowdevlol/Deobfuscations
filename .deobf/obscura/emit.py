"""Lua emitter for decoded Obscura blocks.

Only opcodes whose semantics are anchored in their handler body (semantics.py)
are written out as statements. The listing never claims more than was proven:
anything still open is kept as a numbered comment.
"""

from __future__ import annotations

import handlers
import semantics
import vmops


def emit_block(block, opcode_table, handler_bodies, effects, label="B0"):
    verified, _ = semantics.resolve(opcode_table, handler_bodies)
    instrs = block["_instructions"]
    targets = set()
    for op, a, b in instrs:
        if verified.get(op, ("", 0, 0))[0] in ("jump", "call_checked", "fornum_init",
                                               "fornum_step", "test_jump",
                                               "test_jump_peek", "test_jump_peek_true"):
            targets.add(a + 1)
    stack, out = [], [f"-- {label}: {len(instrs)} instructions, partial lift"]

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
            push(f"K[{a}]")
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
        elif kind == "pop_n_nil":
            for _ in range(a):
                pop()
            push("nil")
        elif kind == "jump":
            out.append(f"goto L{a + 1}")
        elif kind == "call":
            args = [pop() for _ in range(a)][::-1]
            callee = pop()
            out.append(f"r{ip} = {callee}({', '.join(args)})")
            if b != 1:
                push(f"r{ip}")
        elif kind == "getupval":
            push(f"U[{a}]")
        elif kind == "getupval_b":
            push(f"U[{b}]")
        elif kind == "swap":
            top, below = pop(), pop()
            push(top)
            push(below)
            out.append(f"-- swap {below} <-> {top}")
        elif kind == "binop":
            y, x = pop(), pop()
            push(vmops.binary(a, x, y))
        elif kind == "unop":
            push(vmops.unary(a, pop()))
        elif kind == "return_n":
            values = [pop() for _ in range(a)][::-1]
            out.append(f"return {', '.join(values)}")
        elif kind == "drain":
            out.append("-- dispatch next (handler trampoline)")
        elif kind == "getupval_b":
            push(f"U[{b}]")
        elif kind == "push_var":
            push("lad")
        elif kind == "test_jump":
            out.append(f"if not ({pop()}) then goto L{a + 1} end")
        elif kind == "test_jump_peek":
            out.append(f"if not ({stack[-1] if stack else '?'}) then goto L{a + 1} end")
        elif kind == "test_jump_peek_true":
            out.append(f"if ({stack[-1] if stack else '?'}) then goto L{a + 1} end")
        elif kind == "setk":
            out.append(f"K[{a}] = {pop()}")
        elif kind == "setglobal":
            out.append(f"G[{a}] = {pop()}")
        elif kind == "dup":
            push(stack[-1] if stack else "?")
        elif kind == "upval_pair":
            push(f"U[{a}]")
            push(f"U[{b}]")
        elif kind == "global_table":
            push(f"G[{a}]")
            push("{}")
        elif kind == "upval_nil":
            push(f"U[{a}]")
            push("nil")
        elif kind == "upval_table":
            push(f"U[{a}]")
            push("{}")
        elif kind == "upval_dup":
            push(f"U[{a}]")
            push(f"U[{a}]")
        elif kind == "global_dup":
            push(f"G[{a}]")
            push(f"G[{a}]")
        elif kind == "frame_collect":
            out.append("-- frame: collect the arguments pushed so far")
        elif kind == "call_frame":
            out.append(f"r{ip} = call_frame({a}, {b})")
            push(f"r{ip}")
        elif kind == "call_checked":
            third, second, first = pop(), pop(), pop()
            out.append(f"r{ip} = {first}({second}, {third})")
            out.append(f"if r{ip} == nil then goto L{b + 1} end")
            push(f"r{ip}")
        elif kind == "fornum_init":
            step, limit, index = pop(), pop(), pop()
            out.append(f"-- fornum: U[{b}] = {{{index}, {limit}, {step}}}")
            out.append(f"if not (({step} > 0 and {index} <= {limit}) or "
                       f"({step} <= 0 and {index} >= {limit})) then goto L{a + 1} end")
        elif kind == "fornum_step":
            out.append(f"if (U[{b}] and (U[{b}][3] > 0 and U[{b}][1] + U[{b}][3] <= U[{b}][2]) "
                       f"or (U[{b}] and U[{b}][3] <= 0 and U[{b}][1] + U[{b}][3] >= U[{b}][2])) "
                       f"then goto L{a + 1} end")
        elif kind == "upval_pair_binop":
            right, left = pop(), pop()
            out.append(f"-- operands reached through upvalues {a} / {b}")
            push(f"op_c({left}, {right})")
        elif kind == "append_frame":
            out.append(f"-- append the frame results to the table on top ({stack[-1] if stack else '?'})")
        elif kind == "push_return":
            for _ in range(a):
                push("lar[?]")
        else:
            effect = effects.get(str(op))
            pops, pushes = (effect["pops"], effect["pushes"]) if effect else (0, 0)
            for _ in range(pops):
                pop()
            for _ in range(pushes):
                push("?")
            out.append(f"-- ip {ip}: op{op} (semantics unresolved)")
    return "\n".join(out)
