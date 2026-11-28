"""Instruction-level emitter for decoded Obscura blocks.

`records()` turns a block into a flat list of records in instruction order — a
statement, a branch, a jump or a return. `render()` prints those records, and
`structure.py` folds the same records into if/while. Only opcodes whose
semantics are anchored in their handler body (semantics.py) produce a record;
anything else stays a numbered comment.
"""

from __future__ import annotations

import handlers
import semantics
import vmops


def records(block, opcode_table, handler_bodies, effects, seed=0):
    """Emit one record per instruction.

    `seed` is the number of values already on the VM stack when the block starts
    (its arguments / frame). A first pass with seed=0 measures how deep the block
    underflows, and the second pass names those slots `arg1..argN`, so the listing
    never contains an unexplained `?`.
    """
    verified, _ = semantics.resolve(opcode_table, handler_bodies)
    out = []
    stack = [f"arg{i}" for i in range(seed, 0, -1)]

    extra = [0]

    def fresh_arg():
        extra[0] += 1
        return f"arg{seed + extra[0]}"

    def pop():
        return stack.pop() if stack else fresh_arg()

    def push(value):
        stack.append(value)

    def statement(ip, text):
        out.append({"ip": ip, "kind": "stmt", "text": text})

    def materialise(ip, expression):
        """Give a table or closure a name, the way source would."""
        name = f"t{ip}"
        statement(ip, f"{name} = {expression}")
        return name

    def branch(ip, condition, target):
        out.append({"ip": ip, "kind": "branch", "condition": condition, "target": target})

    for ip, (op, a, b) in enumerate(block["_instructions"], start=1):
        kind = verified.get(op, ("", 0, 0))[0]
        if kind == "push_nil":
            push("nil")
        elif kind == "push_bool":
            push(f"({a} == 1)")
        elif kind in ("loadk", "getk"):
            push(f"K[{a}]")
        elif kind == "newtable":
            push(materialise(ip, "{}"))
        elif kind == "closure":
            push(materialise(ip, f"closure({a})"))
        elif kind == "gettable":
            key, table = pop(), pop()
            push(f"{table}[{key}]")
        elif kind == "settable":
            value, key, table = pop(), pop(), pop()
            statement(ip, f"{table}[{key}] = {value}")
        elif kind == "settable_keep":
            value, key = pop(), pop()
            table = stack[-1] if stack else fresh_arg()
            statement(ip, f"{table}[{key}] = {value}")
        elif kind == "getglobal":
            push(f"G[{a}]")
        elif kind == "setupval":
            statement(ip, f"U[{a}] = {pop()}")
        elif kind == "newupval":
            statement(ip, f"U[{a}] = {{}}")
        elif kind in ("pop_n", "pop_n_nil"):
            for _ in range(a):
                pop()
            if kind == "pop_n_nil":
                push("nil")
        elif kind == "jump":
            out.append({"ip": ip, "kind": "jump", "target": a + 1})
        elif kind == "call":
            args = [pop() for _ in range(a)][::-1]
            callee = pop()
            statement(ip, f"r{ip} = {callee}({', '.join(args)})")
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
        elif kind == "binop":
            y, x = pop(), pop()
            push(vmops.binary(a, x, y))
        elif kind == "unop":
            push(vmops.unary(a, pop()))
        elif kind == "return_n":
            out.append({"ip": ip, "kind": "return",
                        "text": "return " + ", ".join(
                            [pop() for _ in range(a)][::-1]) if a else "return"})
        elif kind == "drain":
            pass
        elif kind == "push_var":
            push("lad")
        elif kind == "test_jump":
            branch(ip, f"not ({pop()})", a + 1)
        elif kind == "test_jump_peek":
            branch(ip, f"not ({stack[-1] if stack else fresh_arg()})", a + 1)
        elif kind == "test_jump_peek_true":
            branch(ip, f"{stack[-1] if stack else fresh_arg()}", a + 1)
        elif kind == "setk":
            statement(ip, f"K[{a}] = {pop()}")
        elif kind == "setglobal":
            statement(ip, f"G[{a}] = {pop()}")
        elif kind == "dup":
            push(stack[-1] if stack else fresh_arg())
        elif kind == "upval_pair":
            push(f"U[{a}]")
            push(f"U[{b}]")
        elif kind in ("global_table", "upval_nil", "upval_table"):
            if kind == "global_table":
                push(f"G[{a}]")
            else:
                push(f"U[{a}]")
            if kind == "upval_nil":
                push("nil")
            else:
                push(materialise(ip, "{}"))
        elif kind in ("upval_dup",):
            push(f"U[{a}]")
            push(f"U[{a}]")
        elif kind == "global_dup":
            push(f"G[{a}]")
            push(f"G[{a}]")
        elif kind == "frame_collect":
            statement(ip, "-- frame: collect the arguments pushed so far")
        elif kind == "call_frame":
            statement(ip, f"r{ip} = call_frame({a}, {b})")
            push(f"r{ip}")
        elif kind == "call_checked":
            third, second, first = pop(), pop(), pop()
            statement(ip, f"r{ip} = {first}({second}, {third})")
            branch(ip, f"r{ip} == nil", b + 1)
            push(f"r{ip}")
        elif kind == "fornum_init":
            step, limit, index = pop(), pop(), pop()
            statement(ip, f"-- fornum: U[{b}] = {{{index}, {limit}, {step}}}")
            branch(ip, f"not (({step} > 0 and {index} <= {limit}) or "
                       f"({step} <= 0 and {index} >= {limit}))", a + 1)
        elif kind == "fornum_step":
            statement(ip, f"-- fornum step on U[{b}]")
            branch(ip, f"U[{b}] and U[{b}][3] > 0 and U[{b}][1] + U[{b}][3] <= U[{b}][2]",
                   a + 1)
        elif kind == "upval_pair_binop":
            right, left = pop(), pop()
            push(f"op_c({left}, {right})")
        elif kind == "append_frame":
            statement(ip, f"-- append the frame results to {stack[-1] if stack else fresh_arg()}")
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
            statement(ip, f"-- ip {ip}: op{op} (semantics unresolved)")
    return out


def _seed_for(block, opcode_table, handler_bodies, effects):
    """How many values the block expects to find on the stack."""
    verified, _ = semantics.resolve(opcode_table, handler_bodies)
    depth = 0
    lowest = 0
    for op, a, b in block["_instructions"]:
        kind, pops, pushes = (verified.get(op) or ("", 0, 0))
        effect = effects.get(str(op))
        if kind:
            pass
        elif effect:
            pops, pushes = effect["pops"], effect["pushes"]
        depth -= pops
        lowest = min(lowest, depth)
        depth += pushes
    return -lowest


def resolve(records_, target):
    """Index of the first record at or after instruction `target`."""
    for index, record in enumerate(records_):
        if record["ip"] >= target:
            return index
    return len(records_)


def render(records_, label="B0", total=None):
    lines = [f"-- {label}: {total or len(records_)} instructions, partial lift"]
    targets = {resolve(records_, record["target"]) for record in records_
               if record["kind"] in ("jump", "branch")}
    emitted = set()
    for index, record in enumerate(records_):
        ip = record["ip"]
        if index in targets and ip not in emitted:
            emitted.add(ip)
            lines.append(f"::L{ip}::")
        position = resolve(records_, record["target"]) + 1 if record["kind"] in ("jump", "branch") else None
        if record["kind"] == "stmt":
            lines.append(record["text"])
        elif record["kind"] == "jump":
            lines.append(f"goto L{records_[position - 1]['ip'] if position - 1 < len(records_) else record['target']}")
        elif record["kind"] == "branch":
            lines.append(f"if {record['condition']} then goto L{records_[position - 1]['ip'] if position - 1 < len(records_) else record['target']} end")
        elif record["kind"] == "return":
            lines.append(record["text"])
    return "\n".join(lines)


def emit_block(block, opcode_table, handler_bodies, effects, label="B0"):
    seed = _seed_for(block, opcode_table, handler_bodies, effects)
    return render(records(block, opcode_table, handler_bodies, effects, seed=seed),
                  label=label, total=len(block["_instructions"]))
