"""Recover structured Lua expressions and statements from decoded stack IR."""

from __future__ import annotations

import argparse
from dataclasses import dataclass, field
import json
from pathlib import Path
import re

from cfg import build_cfg, normalize
from lift import BINARY
from progress import emit


@dataclass(eq=False)
class Expr:
    kind: str
    value: object = None
    args: list = field(default_factory=list)


def name(value):
    return Expr("name", value)


def quoted_bytes(raw):
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        return (
            '"'
            + "".join(
                chr(c) if 32 <= c < 127 and c not in (34, 92) else f"\\{c:03}"
                for c in raw
            )
            + '"'
        )
    escapes = {'"': '\\"', "\\": "\\\\", "\n": "\\n", "\r": "\\r", "\t": "\\t"}
    return (
        '"'
        + "".join(
            escapes.get(c, f"\\{ord(c):03}" if ord(c) < 32 or ord(c) == 127 else c)
            for c in text
        )
        + '"'
    )


def literal(value):
    text = value["lua"]
    if text.startswith('"'):

        raw = re.sub(
            rb"\\([0-9]{3})", lambda m: bytes([int(m[1])]), text[1:-1].encode("ascii")
        )
        return Expr("literal", quoted_bytes(raw))
    if re.fullmatch(r"-?\d+\.0", text):
        text = text[:-2]
    return Expr("literal", text)


PRECEDENCE = {
    "or": 1,
    "and": 2,
    "<": 3,
    ">": 3,
    "<=": 3,
    ">=": 3,
    "~=": 3,
    "==": 3,
    "..": 4,
    "+": 5,
    "-": 5,
    "*": 6,
    "/": 6,
    "//": 6,
    "%": 6,
    "^": 8,
}
UNARY_PRECEDENCE = 7
ATOMIC_PRECEDENCE = 9
LUA_KEYWORDS = {
    "and",
    "break",
    "do",
    "else",
    "elseif",
    "end",
    "false",
    "for",
    "function",
    "if",
    "in",
    "local",
    "nil",
    "not",
    "or",
    "repeat",
    "return",
    "then",
    "true",
    "until",
    "while",
}


def expression_precedence(expr):
    if expr.kind == "binary":
        return PRECEDENCE[expr.value]
    if expr.kind == "unary" or (
        expr.kind == "literal"
        and re.fullmatch(r"-\d+(?:\.\d+)?(?:[eE][+-]?\d+)?", str(expr.value))
    ):
        return UNARY_PRECEDENCE
    return ATOMIC_PRECEDENCE


def binary_operand(child, operator, right):
    text = expression(child)
    priority = PRECEDENCE[operator]
    child_priority = expression_precedence(child)


    if operator == "^" and right and child.kind == "unary":
        return text
    if child_priority < priority:
        return "(" + text + ")"
    if child_priority > priority:
        return text
    if operator in ("and", "or"):
        return text
    if operator in ("^", ".."):
        return text if right else "(" + text + ")"


    return "(" + text + ")" if right else text


def identifier_key(expr):
    if expr.kind != "literal":
        return None
    text = expression(expr)
    if not re.fullmatch(r'"[A-Za-z_]\w*"', text):
        return None
    value = text[1:-1]
    return value if value not in LUA_KEYWORDS else None


def table_expression(entries):
    fields = []
    for index, (key, value) in enumerate(entries):
        if key is None:
            fields.append(
                scalar_tail(value) if index == len(entries) - 1 else expression(value)
            )
        else:
            identifier = identifier_key(key)
            label = (
                identifier if identifier is not None else "[" + expression(key) + "]"
            )
            fields.append(label + " = " + expression(value))
    if any("\n" in field for field in fields):
        lines = ["{"]
        for field in fields:
            parts = field.splitlines()
            lines.extend("    " + part for part in parts[:-1])
            lines.append("    " + parts[-1] + ",")
        lines.append("}")
        return "\n".join(lines)
    return "{" + ", ".join(fields) + "}"


def expression(expr):
    k, v, a = expr.kind, expr.value, expr.args
    if k in ("literal", "name", "raw"):
        return str(v)
    if k == "index":
        key = identifier_key(a[1])
        if key is not None:
            return prefix(a[0]) + "." + key
        return prefix(a[0]) + "[" + expression(a[1]) + "]"
    if k == "binary":
        return (
            binary_operand(a[0], v, False)
            + " "
            + v
            + " "
            + binary_operand(a[1], v, True)
        )
    if k == "unary":
        operand = expression(a[0])
        if expression_precedence(a[0]) < UNARY_PRECEDENCE or (
            v == "-" and operand.startswith("-")
        ):
            operand = "(" + operand + ")"
        return v + operand
    if k == "call":
        fn, arguments = a[0], a[1:]
        if fn.kind == "index" and arguments and equal(fn.args[0], arguments[0]):
            key = identifier_key(fn.args[1])
            if key is not None:
                return (
                    prefix(fn.args[0])
                    + ":"
                    + key
                    + "("
                    + expression_list(arguments[1:])
                    + ")"
                )
        return prefix(fn) + "(" + expression_list(arguments) + ")"
    if k == "multi":
        return expression(a[0])
    if k == "table":
        return table_expression(a)
    if k == "closure":
        return str(v)
    raise ValueError(f"Unknown expression kind {k}")


def prefix(expr):
    text = expression(expr)
    if expr.kind in ("name", "index", "call"):
        return text
    return "(" + text + ")"


def scalar_tail(expr):
    text = expression(expr)
    return (
        "(" + text + ")"
        if expr.kind == "call" or (expr.kind == "raw" and expr.value == "...")
        else text
    )


def expression_list(values):
    return ", ".join(
        scalar_tail(value) if index == len(values) - 1 else expression(value)
        for index, value in enumerate(values)
    )


def equal(left, right):
    if left is right:
        return True
    if left.kind != right.kind or left.kind in ("call", "table", "closure"):
        return False
    return (
        left.value == right.value
        and len(left.args) == len(right.args)
        and all(equal(x, y) for x, y in zip(left.args, right.args))
    )


def negate(expr):
    opposites = {"==": "~=", "~=": "=="}
    if expr.kind == "binary" and expr.value in opposites:
        return Expr("binary", opposites[expr.value], expr.args)
    if expr.kind == "unary" and expr.value == "not ":
        return expr.args[0]
    return Expr("unary", "not ", [expr])


MARKER = Expr("marker")


@dataclass
class State:
    stack: list = field(default_factory=list)

    def copy(self):
        return State(self.stack.copy())


class Decompiler:
    def __init__(self, document):
        self.document = document
        self.by_id = {fn["id"]: fn for fn in document["functions"]}
        self.normalized = document.get("operands_normalized", False)
        self.depth = 0
        self.completed_functions = set()
        self.immutable_bindings = immutable_bindings(document)

    def completed(self, ident):
        self.completed_functions.add(ident)
        emit("source", len(self.completed_functions), len(self.by_id))

    def function(self, ident, upvalues=(), main=False):
        fn = self.by_id[ident]
        if fn.get("native"):
            from native_source import native_function

            if main:
                raise ValueError("A native closure cannot be the decoded VM entry")
            result = native_function(fn, [expression(value) for value in upvalues])
            self.completed(ident)
            return result
        scope = Function(self, fn, list(upvalues))
        cfg = scope.cfg
        nodes, state, end = scope.run(cfg["entry"], State())
        if state.stack:
            raise ValueError(
                f"Function {ident} leaves {len(state.stack)} symbolic values"
            )
        nodes = polish_control_flow(
            optimize(nodes, stable_bindings=self.immutable_bindings)
        )
        used = used_names(nodes)
        params = [scope.local(i, original=True).value for i in range(fn.get("params", 0))]
        local_names = (scope.binding_names - set(params)) & used
        if scope.temps:
            temps = sorted(set(scope.temps) & used)
            local_names.update(temps)
        lines = render(place_declarations(nodes, local_names, scope.binding_loop_depths))
        self.completed(ident)
        if main:
            return "\n".join(lines) + "\n"
        if fn.get("vararg"):
            params.append("...")
        return (
            "function("
            + ", ".join(params)
            + ")\n"
            + "\n".join("    " + line for line in lines)
            + "\nend"
        )


class Function:
    def __init__(self, parent, function, upvalues):
        self.parent = parent
        self.function = function
        self.upvalues = upvalues
        self.cfg = build_cfg(function, parent.normalized)
        self.check_capture_lifetimes()
        self.locals = set()
        self.binding_names = set()
        self.binding_loop_depths = {}
        self.current_ip = None
        self.temps = []
        self.calls = 0
        self.active_loops = set()
        self.processed = set()
        self.evaluated = set()

    def check_capture_lifetimes(self):
        """Give fresh captured cells distinct bindings using reaching declarations.

        A declaration kills the previous cell, including on a loop back edge.
        Reads after an ambiguous merge remain unsupported: choosing either cell
        would silently change which value a closure captures.
        """
        incoming = {address: set() for address in self.cfg["blocks"]}
        reused = set()
        changed = True
        while changed:
            changed = False
            for address, block in self.cfg["blocks"].items():
                captures = incoming[address].copy()
                for row in block["instructions"]:
                    if row["op"] == 33 and row["a"] in captures:
                        reused.add(row["a"])
                    if row["op"] == 28:
                        child_id = self.function["children"][row["a"]]
                        child = self.parent.by_id[child_id]
                        captures.update(
                            slot for local, slot in child["upvalues"] if local
                        )
                for target in block["successors"]:
                    if target and not captures.issubset(incoming[target]):
                        incoming[target].update(captures)
                        changed = True
        self.slot_versions = {}
        for slot in reused:
            reaching = {address: set() for address in self.cfg["blocks"]}
            reaching[self.cfg["entry"]].add(0)
            changed = True
            while changed:
                changed = False
                for address, block in self.cfg["blocks"].items():
                    versions = reaching[address].copy()
                    if not versions:
                        continue
                    for row in block["instructions"]:
                        if row["op"] == 33 and row["a"] == slot:
                            versions = {row["ip"]}
                    for target in block["successors"]:
                        if target and not versions.issubset(reaching[target]):
                            reaching[target].update(versions)
                            changed = True
            for address, block in self.cfg["blocks"].items():
                versions = reaching[address].copy()
                for row in block["instructions"]:
                    if row["op"] == 33 and row["a"] == slot:
                        versions = {row["ip"]}
                    self.slot_versions.setdefault(row["ip"], {})[slot] = frozenset(versions)

    def require_balanced_loop(self, initial, final):
        if len(initial.stack) != len(final.stack) or any(
            not equal(left, right) for left, right in zip(initial.stack, final.stack)
        ):
            raise ValueError(
                f"Function {self.function['id']} requires loop stack phi recovery"
            )

    def exits_only_return(self, exits, loop_nodes):
        """Check whether every path from loop exits terminates in a return."""
        visiting = set()
        proven = set()

        def reaches_return(address):
            if address in loop_nodes or address == 0 or address not in self.cfg["blocks"]:
                return False
            if address in proven:
                return True
            if address in visiting:
                return False
            visiting.add(address)
            block = self.cfg["blocks"][address]
            last = block["instructions"][-1]
            if last["op"] in (12, 37):
                result = True
            else:
                successors = [target for target in block["successors"] if target]
                result = bool(successors) and all(reaches_return(target) for target in successors)
            visiting.remove(address)
            if result:
                proven.add(address)
            return result

        return bool(exits) and all(reaches_return(target) for target in exits)

    def local(self, slot, *, original=False):
        self.locals.add(slot)
        suffix = ""
        if not original:
            versions = self.slot_versions.get(self.current_ip, {}).get(slot, {0})
            if len(versions) != 1:
                raise ValueError(
                    f"Function {self.function['id']} has ambiguous captured local "
                    f"slot {slot} at {self.current_ip}; lexical scope recovery is required"
                )
            declaration = next(iter(versions))
            if declaration:
                suffix = f"_d{declaration}"
        variable = f"v{self.function['id']}_{slot}{suffix}"
        self.binding_names.add(variable)
        if suffix:
            self.binding_loop_depths[variable] = sum(
                any(
                    row["ip"] == declaration
                    for address in loop["nodes"]
                    for row in self.cfg["blocks"][address]["instructions"]
                )
                for loop in self.cfg["loops"].values()
            )
        return name(variable)

    def local_at(self, slot, ip):
        previous = self.current_ip
        self.current_ip = ip
        try:
            return self.local(slot)
        finally:
            self.current_ip = previous

    def upvalue(self, slot):
        if slot >= len(self.upvalues):
            raise ValueError(f"Function {self.function['id']} missing upvalue {slot}")
        return self.upvalues[slot]

    def temp(self):
        result = name(f"t{self.function['id']}_{len(self.temps)}")
        self.temps.append(result.value)
        return result

    def closure(self, child_index):
        ident = self.function["children"][child_index]
        child = self.parent.by_id[ident]
        captures = [
            self.local(slot) if local else self.upvalue(slot)
            for local, slot in child["upvalues"]
        ]
        return Expr("closure", self.parent.function(ident, captures))

    def pop(self, state):
        if not state.stack:
            raise ValueError(f"Function {self.function['id']} symbolic stack underflow")
        return state.stack.pop()

    def group(self, state):
        values = []
        while state.stack and state.stack[-1] is not MARKER:
            values.append(state.stack.pop())
        if state.stack:
            state.stack.pop()
        return list(reversed(values))

    def discard(self, value, nodes):
        if value in self.evaluated:
            return
        if value.kind == "call":
            nodes.append(("call", value))
        elif value.kind in ("index", "binary", "unary") and has_effect(value):
            nodes.append(("assign", [self.temp()], [value]))

    def instruction(self, row, state, nodes):
        self.current_ip = row["ip"]
        op, a, b = row["op"], row.get("a", 0), row.get("b", 0)
        push = state.stack.append
        pop = lambda: self.pop(state)
        if op == 3:
            push(Expr("literal", "nil"))
        elif op in (6, 10, 40, 41):
            push(self.local(a))
        elif op == 7:
            push(
                Expr("tuple", "...", [Expr("raw", "...")])
                if b == 1
                else Expr("raw", "(...)")
            )
        elif op == 33:




            pass
        elif op in (8, 61):
            pass
        elif op == 9:
            push(MARKER)
        elif op in (11, 58):
            values = [pop() for _ in range(a)]
            for value in reversed(values):
                self.discard(value, nodes)
        elif op == 12:
            values = self.group(state)
            nodes.append(
                (
                    "return",
                    [
                        (
                            Expr("multi", args=[value.args[0]])
                            if value.kind == "tuple"
                            else value
                        )
                        for value in values
                    ],
                )
            )
        elif op in (13, 46, 47):
            lit = literal(row["constant"])
            key = expression(lit)
            push(
                name(key[1:-1])
                if re.fullmatch(r'"[A-Za-z_]\w*"', key)
                else Expr("index", args=[name("_G"), lit])
            )
        elif op in (14, 55, 56):
            nodes.append(("assign", [self.upvalue(a)], [pop()]))
        elif op in (17, 24, 42, 43, 44, 45):
            nodes.append(("assign", [self.local(a)], [pop()]))
        elif op == 16:
            right, left = pop(), pop()
            push(Expr("binary", BINARY[a], [left, right]))
        elif op == 18:
            values = self.group(state)
            table = state.stack[-1]
            if table.kind != "table":
                raise ValueError("Append group to an already materialized table")
            for value in values:
                if value.kind == "tuple":
                    table.args.append((None, Expr("multi", args=[value.args[0]])))
                else:
                    table.args.append((None, value))
        elif op in (19, 57):
            push(state.stack[-1])
        elif op == 20:
            state.stack[-1], state.stack[-2] = state.stack[-2], state.stack[-1]
        elif op in (5, 21):
            if op == 5:
                values = self.group(state)
                fn, arguments = values[0], values[1:]
            else:
                arguments = [pop() for _ in range(a)][::-1]
                fn = pop()
            arguments = [
                Expr("multi", args=[arg.args[0]]) if arg.kind == "tuple" else arg
                for arg in arguments
            ]
            call = Expr("call", args=[fn, *arguments])
            push(Expr("tuple", args=[call]) if b == 1 else call)
        elif op in (22, 59, 60):
            push(Expr("table"))
        elif op == 23:
            value, key = pop(), pop()
            table = state.stack[-1]
            if table.kind == "table":
                table.args.append((key, value))
            else:
                nodes.append(("assign", [Expr("index", args=[table, key])], [value]))
        elif op == 25:
            values = self.group(state)
            expanded = []
            for value in values:
                if value.kind == "tuple":
                    count = max(0, a - len(expanded))
                    targets = [self.temp() for _ in range(count)]
                    nodes.append(
                        ("assign", targets, [Expr("multi", args=[value.args[0]])])
                    )
                    expanded.extend(targets)
                else:
                    expanded.append(value)
            expanded += [Expr("literal", "nil")] * (a - len(expanded))
            state.stack.extend(expanded[:a])
        elif op in (26, 53, 54):
            push(self.upvalue(a))
        elif op == 27:
            push(Expr("literal", "true" if a == 1 else "false"))
        elif op == 28:
            push(self.closure(a))
        elif op in (29, 48):
            key = expression(literal(row["constant"]))
            target = (
                name(key[1:-1])
                if re.fullmatch(r'"[A-Za-z_]\w*"', key)
                else Expr("index", args=[name("_G"), literal(row["constant"])])
            )
            nodes.append(("assign", [target], [pop()]))
        elif op in (30, 49, 50, 51, 52):
            key, target = pop(), pop()
            push(Expr("index", args=[target, key]))
        elif op == 32:
            value, key, target = pop(), pop(), pop()
            nodes.append(("assign", [Expr("index", args=[target, key])], [value]))
        elif op == 34:
            push(Expr("unary", {1: "not ", 2: "-", 3: "#"}[a], [pop()]))
        elif op == 37:
            nodes.append(("return", [pop() for _ in range(a)][::-1]))
        elif op == 38:
            push(literal(row["constant"]))
        elif op == 62:
            push(self.local(a))
            push(self.local(b))
        elif op == 63:
            push(self.local(a))
            push(self.upvalue(b))
        elif op == 64:
            for _ in range(a):
                self.discard(pop(), nodes)
            nodes.append(("assign", [self.local(b)], [pop()]))
        elif op == 65:
            push(self.upvalue(a))
            push(Expr("literal", "nil"))
        elif op == 66:
            nodes.append(("assign", [self.local(a)], [pop()]))
            push(Expr("table"))
        elif op == 67:
            nodes.append(("assign", [self.local(b)], [self.upvalue(a)]))
        elif op == 68:
            push(self.local(a))
            for _ in range(b):
                self.discard(pop(), nodes)
        elif op == 69:
            push(Expr("literal", "nil"))
            for _ in range(b):
                self.discard(pop(), nodes)
        elif op == 70:
            for _ in range(a):
                self.discard(pop(), nodes)
            push(self.upvalue(b))
        elif op in (71, 72):
            push(
                Expr(
                    "binary",
                    BINARY[row["binary_subcode"]],
                    [self.local(a), self.local(b) if op == 71 else self.upvalue(b)],
                )
            )
        elif op in (73, 74, 75, 76, 77, 78):
            right, left = pop(), pop()
            push(
                Expr(
                    "binary",
                    {73: "+", 74: "<", 75: "~=", 76: "%", 77: "..", 78: ">="}[op],
                    [left, right],
                )
            )
        else:
            raise ValueError(
                f"Function {self.function['id']} unsupported op {op} at {row['ip']}"
            )

    def numeric_for_step(self, prepare, body, exits, slot):
        """Pair a numeric loop by its edges, including inert first-entry noise.

        Register slots can be reused by unrelated loops. Some profiles also
        insert discarded literals/tables before the actual backedge header.
        Such a balanced prefix has no emitted effects and may be traversed
        during reconstruction without mistaking that header for a while loop.
        """
        def inert_path(address, target):
            visited, depth = set(), 0
            while address != target:
                if address in visited or address not in self.cfg["blocks"]:
                    return False
                visited.add(address)
                prefix = self.cfg["blocks"][address]
                if len(prefix["successors"]) != 1:
                    return False
                for row in prefix["instructions"]:
                    op = row["op"]
                    if op in (3, 22, 27, 38, 59, 60):
                        depth += 1
                    elif op in (19, 57) and depth:
                        depth += 1
                    elif op == 20 and depth >= 2:
                        pass
                    elif op in (11, 58) and 0 <= row["a"] <= depth:
                        depth -= row["a"]
                    elif op != 61:
                        return False
                address = prefix["successors"][0]
            return depth == 0

        candidates = []
        for ident, block in self.cfg["blocks"].items():
            last = block["instructions"][-1]
            if (last["op"] != 2 or last["b"] != slot
                    or prepare not in self.cfg["dominators"][ident]):
                continue
            header = block["successors"][1]
            if (inert_path(body, header)
                    and inert_path(block["successors"][0], exits)):
                candidates.append((ident, header))
        if len(candidates) != 1:
            raise ValueError(
                f"Function {self.function['id']} numeric for at block {prepare} "
                f"has no unique matching step for local {slot}"
            )
        return candidates[0]

    def run(self, start, state, stop=frozenset(), context=None):
        nodes = []
        address = start
        visited = set()
        while address and (
            address not in stop or (context and address == context["exit"])
        ):
            if context and address == context["exit"]:
                nodes.append(("break",))
                return nodes, state, address
            if address in visited:
                raise ValueError(
                    f"Unstructured cycle function {self.function['id']} block {address}"
                )
            visited.add(address)
            if address in self.cfg["loops"] and address not in self.active_loops:
                loop = self.cfg["loops"][address]
                block = self.cfg["blocks"][address]
                row = block["instructions"][-1]
                if row["op"] == 35:
                    for item in block["instructions"][:-1]:
                        self.instruction(item, state, nodes)
                    if len(state.stack) < 3:
                        raise ValueError(
                            "Generic iterator has no iterator/state/control tuple"
                        )
                    iterator = state.stack[-3:]
                    remaining = State(state.stack[:-3])
                    self.current_ip = row["ip"]
                    variables = [
                        self.local(slot)
                        for slot in row.get("decoded_extra", row.get("extra", []))
                    ]
                    if len(variables) != row["a"]:
                        raise ValueError(
                            "Generic iterator result slots disagree with its result count"
                        )
                    body, exits = block["successors"]
                    self.active_loops.add(address)
                    body_nodes, body_state, body_end = self.run(
                        body, state.copy(), set(stop) | {address}, {"exit": exits}
                    )
                    self.active_loops.remove(address)
                    if body_end == address:
                        self.require_balanced_loop(state, body_state)
                    nodes.append(("generic_for", variables, iterator, body_nodes))
                    state = remaining
                    address = exits
                    continue
                statement_operations = {
                    5,
                    11,
                    12,
                    14,
                    17,
                    18,
                    21,
                    23,
                    24,
                    25,
                    29,
                    32,
                    37,
                    42,
                    43,
                    44,
                    45,
                    48,
                    55,
                    56,
                    58,
                    64,
                    66,
                    67,
                    68,
                    69,
                    70,
                }
                has_header_statements = any(
                    item["op"] in statement_operations
                    for item in block["instructions"][:-1]
                )
                if row["op"] not in (31, 36) or has_header_statements:


                    normal_exits = [
                        target
                        for node in loop["nodes"]
                        for target in self.cfg["blocks"][node]["successors"]
                        if target not in loop["nodes"]
                    ]
                    exits = set(normal_exits)
                    if not exits:
                        raise ValueError(
                            f"Unrecognized post-test loop in function "
                            f"{self.function['id']} at block {address}"
                        )
                    terminal_return_exits = (
                        len(exits) > 1
                        and self.exits_only_return(exits, loop["nodes"])
                    )
                    if len(exits) > 1 and not terminal_return_exits:
                        raise ValueError(
                            f"Unrecognized post-test loop in function "
                            f"{self.function['id']} at block {address}"
                        )
                    exit_target = next(iter(exits))
                    self.active_loops.add(address)
                    body_nodes, body_state, body_end = self.run_loop_body(
                        address,
                        state.copy(),
                        None if terminal_return_exits else exit_target,
                        stop,
                    )
                    self.active_loops.remove(address)
                    if body_end == address:
                        self.require_balanced_loop(state, body_state)
                    if (
                        body_nodes
                        and body_nodes[-1][0] == "if"
                        and body_nodes[-1][2] == [("break",)]
                        and not body_nodes[-1][3]
                    ):
                        condition = body_nodes.pop()[1]
                        nodes.append(("repeat", body_nodes, condition))
                    else:
                        nodes.append(("while", Expr("literal", "true"), body_nodes))
                    if terminal_return_exits:
                        return nodes, State(), 0
                    address = exit_target
                    continue
                previous_count = len(nodes)
                for item in block["instructions"][:-1]:
                    self.instruction(item, state, nodes)
                if len(nodes) != previous_count:
                    raise ValueError(
                        f"Function {self.function['id']} requires a loop header with statements"
                    )
                condition = self.pop(state)
                outside = [
                    target
                    for target in block["successors"]
                    if target not in loop["nodes"]
                ]
                if len(outside) != 1:
                    raise ValueError(
                        f"While loop {address} has no unique exhaustion exit"
                    )
                exits = outside[0]
                true, false = self.targets(block, row)
                body = true if true != exits else false
                if true == exits:
                    condition = negate(condition)
                self.active_loops.add(address)
                body_nodes, body_state, body_end = self.run(
                    body, state.copy(), {address}, {"exit": exits}
                )
                if body_end == address:
                    self.require_balanced_loop(state, body_state)
                self.active_loops.remove(address)
                nodes.append(("while", condition, body_nodes))
                address = exits
                continue
            block = self.cfg["blocks"][address]
            rows = block["instructions"]
            last = rows[-1]
            conditional = last["op"] in (1, 2, 4, 31, 35, 36, 39)
            for row in rows[:-1] if conditional else rows:
                self.instruction(row, state, nodes)
            if not conditional:
                if last["op"] in (12, 37):
                    return nodes, State(), 0
                address = block["successors"][0]
                continue
            op = last["op"]
            if op == 4:
                step, limit, initial = self.pop(state), self.pop(state), self.pop(state)
                body, exits = block["successors"]
                step_block, header = self.numeric_for_step(
                    address, body, exits, last["b"]
                )
                active = {body, header} - self.active_loops
                self.active_loops.update(active)
                try:
                    body_nodes, body_state, _ = self.run(
                        body, state.copy(), {step_block}, {"exit": exits}
                    )
                    self.require_balanced_loop(state, body_state)
                finally:
                    self.active_loops.difference_update(active)
                nodes.append(
                    ("for", self.local_at(last["b"], last["ip"]), initial, limit, step, body_nodes)
                )
                address = exits
                continue
            if op in (2, 35):
                raise ValueError(f"Unexpected loop opcode {op}")
            cond = state.stack[-1] if op in (1, 39) else self.pop(state)
            self.evaluated.add(cond)
            true, false = self.targets(block, last)
            join = self.cfg["ipdom"][address]
            if join is None:
                raise ValueError("Branch has no postdominator")
            left, ls, left_end = self.run(
                true, state.copy(), set(stop) | {join}, context
            )
            right, rs, right_end = self.run(
                false, state.copy(), set(stop) | {join}, context
            )
            left_terminal = terminates(left)
            right_terminal = terminates(right)
            if left_terminal or right_terminal:
                if left or right:
                    nodes.append(("if", cond, left, right))
                if left_terminal and right_terminal:
                    return nodes, State(), 0
                state, end = (rs, right_end) if left_terminal else (ls, left_end)
                if end != join:
                    return nodes, state, end
                address = join
                continue
            if len(ls.stack) != len(rs.stack):
                raise ValueError(
                    f"Stack merge mismatch {self.function['id']} block {address}: {len(ls.stack)} vs {len(rs.stack)}"
                )
            merged = []
            for lv, rv in zip(ls.stack, rs.stack):
                if equal(lv, rv):
                    merged.append(lv)
                elif not left and not right and op == 1 and equal(rv, cond):
                    merged.append(Expr("binary", "and", [cond, lv]))
                elif not left and not right and op == 39 and equal(lv, cond):
                    merged.append(Expr("binary", "or", [cond, rv]))
                else:
                    target = self.temp()
                    left.append(("assign", [target], [lv]))
                    right.append(("assign", [target], [rv]))
                    merged.append(target)
            state = State(merged)
            if left or right:
                if left:
                    nodes.append(("if", cond, left, right))
                else:
                    nodes.append(("if", negate(cond), right, []))
            address = join
        return nodes, state, address

    def run_loop_body(self, address, state, exits, stop):
        """Enter an active post-test header once, then stop at its next visit."""
        marker = -1
        while marker in self.cfg["blocks"]:
            marker -= 1
        original = self.cfg["blocks"][address]
        self.cfg["blocks"][marker] = original
        self.cfg["ipdom"][marker] = self.cfg["ipdom"][address]
        try:
            context = {"exit": exits} if exits is not None else None
            return self.run(marker, state, set(stop) | {address}, context)
        finally:
            del self.cfg["blocks"][marker]
            del self.cfg["ipdom"][marker]

    @staticmethod
    def targets(block, row):
        fall, taken = block["successors"]
        return (fall, taken) if row["op"] in (1, 36) else (taken, fall)


def terminates(nodes):
    if not nodes:
        return False
    last = nodes[-1]
    if last[0] in ("return", "break", "continue"):
        return True
    return last[0] == "if" and terminates(last[2]) and terminates(last[3])


def has_effect(expr):
    if expr.kind in ("call", "index"):
        return True
    if expr.kind in ("binary", "unary") and expr.value not in ("and", "or", "not "):
        if not all(
            arg.kind == "literal"
            and re.fullmatch(r"-?\d+(?:\.\d+)?(?:e[+-]?\d+)?", str(arg.value), re.I)
            for arg in expr.args
        ):
            return True
    return any(has_effect(arg) for arg in expr.args if isinstance(arg, Expr))


def expr_names(expr):
    if expr.kind == "name":
        return {expr.value}
    if expr.kind == "closure":
        return set(re.findall(r"\bv\d+_\d+(?:_d\d+)?\b", expr.value))
    if expr.kind == "table":
        return set().union(
            *(expr_names(v) | (expr_names(k) if k else set()) for k, v in expr.args),
            set(),
        )
    return set().union(
        *(expr_names(x) for x in expr.args if isinstance(x, Expr)), set()
    )


def used_names(nodes):
    names = set()
    for node in nodes:
        k = node[0]
        if k == "assign":
            names.update(*(expr_names(x) for x in node[1] + node[2]))
        elif k in ("call", "return"):
            for x in ([node[1]] if k == "call" else node[1]):
                names.update(expr_names(x))
        elif k == "if":
            names.update(expr_names(node[1]), used_names(node[2]), used_names(node[3]))
        elif k == "while":
            names.update(expr_names(node[1]), used_names(node[2]))
        elif k == "for":
            names.update(*(expr_names(x) for x in node[1:5]), used_names(node[5]))
        elif k == "generic_for":
            names.update(
                *(expr_names(x) for x in node[1] + node[2]), used_names(node[3])
            )
        elif k == "repeat":
            names.update(used_names(node[1]), expr_names(node[2]))
    return names


def immutable_bindings(document):
    """Find single-initialization bindings unaffected by writes through captures."""
    functions = {function["id"]: function for function in document["functions"]}
    captured_bindings = {}

    def bind(ident, captures):
        captured_bindings[ident] = captures
        function = functions[ident]
        for child_id in function["children"]:
            child_captures = [
                (ident, slot) if local else captures[slot]
                for local, slot in functions[child_id]["upvalues"]
            ]
            bind(child_id, child_captures)

    bind(document.get("entry", document["functions"][0]["id"]), [])
    candidates = set()
    mutated_captures = set()
    normalized = document.get("operands_normalized", False)
    for ident, function in functions.items():
        if function.get("native"):
            mutated_captures.update(captured_bindings.get(ident, []))
            continue
        graph = build_cfg(function, normalized)
        loop_addresses = {
            row["ip"]
            for loop in graph["loops"].values()
            for block in loop["nodes"]
            for row in graph["blocks"][block]["instructions"]
        }
        writes = {}
        for row in normalize(function, normalized):
            op, a, b = row["op"], row["a"], row["b"]
            if op in (14, 55, 56):
                mutated_captures.add(captured_bindings[ident][a])
            slots = []
            if op in (8, 17, 24, 33, 42, 43, 44, 45, 66):
                slots.append(a)
            elif op in (2, 4, 64, 67):
                slots.append(b)
            elif op == 35:
                slots.extend(row.get("decoded_extra", []))
            for slot in slots:
                writes.setdefault(slot, []).append(row)
        for slot, assignments in writes.items():
            if slot < function.get("params", 0):
                continue
            initializations = [row for row in assignments if row["op"] != 33]
            declarations = [row for row in assignments if row["op"] == 33]
            if len(initializations) != 1 or len(declarations) > 1:
                continue
            initialization = initializations[0]
            if initialization["op"] not in (17, 24, 42, 43, 44, 45):
                continue
            if any(row["ip"] in loop_addresses for row in assignments):
                continue
            if declarations and declarations[0]["ip"] + 1 != initialization["ip"]:
                continue
            candidates.add((ident, slot))
    return {f"v{ident}_{slot}" for ident, slot in candidates - mutated_captures}


def count_references(nodes):
    """Count generated bindings, including captures referenced by child functions."""
    counts = {}

    def visit_expression(value):
        if value.kind == "name":
            counts[value.value] = counts.get(value.value, 0) + 1
        elif value.kind == "closure":
            for binding in re.findall(r"\b[vt]\d+_\d+(?:_d\d+)?\b", value.value):
                counts[binding] = counts.get(binding, 0) + 1
        elif value.kind == "table":
            for key, item in value.args:
                if key is not None:
                    visit_expression(key)
                visit_expression(item)
        else:
            for item in value.args:
                if isinstance(item, Expr):
                    visit_expression(item)

    def visit_block(block):
        for statement in block:
            kind = statement[0]
            if kind == "assign":
                for value in statement[1] + statement[2]:
                    visit_expression(value)
            elif kind == "call":
                visit_expression(statement[1])
            elif kind == "return":
                for value in statement[1]:
                    visit_expression(value)
            elif kind in ("if", "while"):
                visit_expression(statement[1])
                visit_block(statement[2])
                if kind == "if":
                    visit_block(statement[3])
            elif kind == "for":
                for value in statement[1:5]:
                    visit_expression(value)
                visit_block(statement[5])
            elif kind == "generic_for":
                for value in statement[1] + statement[2]:
                    visit_expression(value)
                visit_block(statement[3])
            elif kind == "repeat":
                visit_block(statement[1])
                visit_expression(statement[2])

    visit_block(nodes)
    return counts


def collapse_table_update(statements, counts, stable_bindings):
    """Remove private receiver/key aliases introduced by compound assignment."""
    if len(statements) != 3 or any(node[0] != "assign" for node in statements):
        return None
    first, second, update = statements
    if any(len(node[1]) != 1 or len(node[2]) != 1 for node in statements):
        return None
    definitions = {}
    for definition in (first, second):
        target, value = definition[1][0], definition[2][0]
        if target.kind != "name" or counts.get(target.value) != 3:
            return None
        definitions[target.value] = value
    target, value = update[1][0], update[2][0]
    if (
        target.kind != "index"
        or value.kind != "binary"
        or value.value not in ("+", "-", "*", "/", "%", "^", "..")
        or not equal(target, value.args[0])
        or any(item.kind != "name" for item in target.args)
    ):
        return None
    receiver = definitions.get(target.args[0].value)
    key = definitions.get(target.args[1].value)
    if (
        receiver is None
        or key is None
        or receiver.kind != "name"
        or key.kind != "literal"
    ):
        return None
    if receiver.value not in stable_bindings:
        return None
    if set(definitions) & expr_names(value.args[1]):
        return None
    direct = Expr("index", args=[receiver, key])
    return ("assign", [direct], [Expr("binary", value.value, [direct, value.args[1]])])


def optimize(nodes, reference_counts=None, stable_bindings=frozenset()):
    if reference_counts is None:
        reference_counts = count_references(nodes)
    result = []
    for node in nodes:
        if node[0] == "if":
            condition = constant_boolean(node[1])
            if condition is not None:
                selected = node[2] if condition else node[3]
                result.extend(optimize(selected, reference_counts, stable_bindings))
                continue
            node = (
                "if",
                node[1],
                optimize(node[2], reference_counts, stable_bindings),
                optimize(node[3], reference_counts, stable_bindings),
            )
        elif node[0] == "while":
            node = (
                "while",
                node[1],
                optimize(node[2], reference_counts, stable_bindings),
            )
        elif node[0] == "for":
            node = (*node[:5], optimize(node[5], reference_counts, stable_bindings))
        elif node[0] == "generic_for":
            node = (*node[:3], optimize(node[3], reference_counts, stable_bindings))
        elif node[0] == "repeat":
            node = (
                "repeat",
                optimize(node[1], reference_counts, stable_bindings),
                node[2],
            )
        result.append(node)
    combined = []
    offset = 0
    while offset < len(result):
        node = result[offset]
        update = collapse_table_update(
            result[offset : offset + 3], reference_counts, stable_bindings
        )
        if update is not None:
            combined.append(update)
            offset += 3
            continue
        if node[0] == "assign" and all(
            target.kind == "name" and str(target.value).startswith("t")
            for target in node[1]
        ):
            temporaries = node[1]
            count = len(temporaries)
            following = result[offset + 1 : offset + 1 + count]
            destinations = {}
            for assignment in following:
                if (
                    assignment[0] != "assign"
                    or len(assignment[1]) != 1
                    or len(assignment[2]) != 1
                ):
                    break
                source = assignment[2][0]
                if source.kind != "name" or source.value not in {
                    temp.value for temp in temporaries
                }:
                    break
                destinations[source.value] = assignment[1][0]
            if len(destinations) == count:
                combined.append(
                    (
                        "assign",
                        [destinations[temp.value] for temp in temporaries],
                        node[2],
                    )
                )
                offset += 1 + count
                continue
        combined.append(node)
        offset += 1
    result = combined
    if result and result[-1] == ("return", []):
        result.pop()
    return result


def constant_boolean(expr):
    """Fold only side-effect-free boolean literals and their direct negation."""
    if expr.kind == "literal" and expr.value in ("true", "false"):
        return expr.value == "true"
    if expr.kind == "unary" and expr.value == "not ":
        value = constant_boolean(expr.args[0])
        return None if value is None else not value
    return None


def polish_control_flow(nodes):
    """Recover loop guards and elseif chains without moving lexical bodies."""
    result = []
    for node in nodes:
        kind = node[0]
        if kind == "if":
            node = (
                "if",
                node[1],
                polish_control_flow(node[2]),
                polish_control_flow(node[3]),
            )
        elif kind in ("while", "for", "generic_for", "repeat"):
            body_index = {"while": 2, "for": 5, "generic_for": 3, "repeat": 1}[kind]
            body = polish_control_flow(node[body_index])
            if body:
                tail = body[-1]
                nested_guard = (
                    tail[0] == "if"
                    and not tail[3]
                    and len(tail[2]) == 1
                    and tail[2][0][0] == "if"
                )
                if nested_guard:


                    body[-1] = (
                        "if",
                        negate(tail[1]),
                        [("continue",)],
                        tail[2],
                    )
            node = (*node[:body_index], body, *node[body_index + 1 :])
        result.append(node)
    return result


def place_declarations(nodes, local_names, binding_loop_depths=None):
    """Declare each generated binding in the narrowest shared lexical block.

    References inside closure source count at the closure's creation point.
    This keeps forward captures and recursive functions on the same bindings.
    """
    local_names = set(local_names)
    binding_loop_depths = binding_loop_depths or {}
    blocks = {}
    occurrences = {variable: [] for variable in local_names}
    loop_bindings = []
    repeated_blocks = {}

    def record(expressions, path, index):
        names = set().union(*(expr_names(value) for value in expressions), set())
        for variable in names & local_names:
            occurrences[variable].append((path, index))

    def visit(body, path):
        blocks[path] = body
        for index, node in enumerate(body):
            kind = node[0]
            if kind == "assign":
                record(node[1] + node[2], path, index)
            elif kind == "call":
                record([node[1]], path, index)
            elif kind == "return":
                record(node[1], path, index)
            elif kind == "if":
                record([node[1]], path, index)
                visit(node[2], path + (index, 0))
                visit(node[3], path + (index, 1))
            elif kind == "while":
                record([node[1]], path, index)
                body_path = path + (index, 0)
                repeated_blocks[body_path] = path
                visit(node[2], body_path)
            elif kind == "for":
                record(list(node[2:5]), path, index)
                body_path = path + (index, 0)
                repeated_blocks[body_path] = path
                if node[1].kind == "name":
                    loop_bindings.append((node[1].value, body_path))
                visit(node[5], body_path)
            elif kind == "generic_for":
                record(node[2], path, index)
                body_path = path + (index, 0)
                repeated_blocks[body_path] = path
                for variable in node[1]:
                    loop_bindings.append((variable.value, body_path))
                visit(node[3], body_path)
            elif kind == "repeat":
                record([node[2]], path, index)
                body_path = path + (index, 0)
                repeated_blocks[body_path] = path
                visit(node[1], body_path)

    visit(nodes, ())
    binding_scopes = {}
    for variable, body_path in loop_bindings:
        binding_scopes.setdefault(variable, []).append(body_path)
    for variable, body_paths in binding_scopes.items():
        uses = occurrences.get(variable, [])
        if all(
            any(path[: len(body_path)] == body_path for body_path in body_paths)
            for path, _ in uses
        ):
            occurrences.pop(variable, None)
        elif variable in local_names:
            outside = [
                (path, index)
                for path, index in uses
                if not any(
                    path[: len(body_path)] == body_path for body_path in body_paths
                )
            ]




            def precedes_loop(path, index, body_path):
                location = path + (index,)
                boundary = body_path[:-1]
                shared = 0
                while (
                    shared < min(len(location), len(boundary))
                    and location[shared] == boundary[shared]
                ):
                    shared += 1
                return (
                    shared < min(len(location), len(boundary))
                    and location[shared] < boundary[shared]
                )

            if all(
                any(precedes_loop(path, index, body_path) for body_path in body_paths)
                for path, index in outside
            ):
                occurrences[variable] = outside
            else:
                raise ValueError(
                    f"Loop binding {variable} escapes its recovered lexical scope"
                )

    declarations = {}
    for variable, uses in occurrences.items():
        if not uses:
            continue
        path = uses[0][0]
        for other, _ in uses[1:]:
            shared = 0
            while shared < min(len(path), len(other)) and path[shared] == other[shared]:
                shared += 1
            path = path[:shared]
        while path not in blocks:
            path = path[:-1]


        enclosing = sorted(
            ((body_path, parent_path) for body_path, parent_path in repeated_blocks.items()
             if path[: len(body_path)] == body_path),
            key=lambda item: len(item[0]),
        )
        depth = binding_loop_depths.get(variable, 0)
        if depth > len(enclosing):
            raise ValueError(f"Fresh captured binding {variable} escapes its loop scope")
        for body_path, parent_path in reversed(enclosing[depth:]):
            if path[: len(body_path)] == body_path:
                path = parent_path
        index = min(
            position if other == path else other[len(path)] for other, position in uses
        )
        declarations.setdefault((path, index), set()).add(variable)

    def declaration_names(names):
        return [name(variable) for variable in sorted(names)]

    def rewrite(body, path):
        result = []
        for index, original in enumerate(body):
            node = original
            kind = node[0]
            if kind == "if":
                node = (
                    kind,
                    node[1],
                    rewrite(node[2], path + (index, 0)),
                    rewrite(node[3], path + (index, 1)),
                )
            elif kind == "while":
                node = (kind, node[1], rewrite(node[2], path + (index, 0)))
            elif kind == "for":
                node = (*node[:5], rewrite(node[5], path + (index, 0)))
            elif kind == "generic_for":
                node = (*node[:3], rewrite(node[3], path + (index, 0)))
            elif kind == "repeat":
                node = (kind, rewrite(node[1], path + (index, 0)), node[2])
            introduced = declarations.get((path, index), set()).copy()
            if kind == "assign":
                targets, values = node[1], node[2]
                target_names = {
                    target.value for target in targets if target.kind == "name"
                }
                is_named_function = (
                    len(targets) == len(values) == 1
                    and targets[0].kind == "name"
                    and values[0].kind == "closure"
                )
                if is_named_function:
                    variable = targets[0].value
                    fresh = variable in introduced
                    introduced.discard(variable)
                    if introduced:
                        result.append(("declare", declaration_names(introduced)))
                    result.append(
                        (
                            "local_function" if fresh else "function",
                            targets[0],
                            values[0],
                        )
                    )
                    continue
                initializer_reads = set().union(
                    *(expr_names(value) for value in values), set()
                )
                if (
                    targets
                    and all(target.kind == "name" for target in targets)
                    and target_names.issubset(introduced)
                    and not target_names & initializer_reads
                ):
                    introduced.difference_update(target_names)
                    if introduced:
                        result.append(("declare", declaration_names(introduced)))
                    result.append(("local_assign", targets, values))
                    continue
            if introduced:
                result.append(("declare", declaration_names(introduced)))
            result.append(node)
        return result

    return rewrite(nodes, ())


def compound_assignment(target, value):
    if value.kind != "binary" or value.value not in (
        "+",
        "-",
        "*",
        "/",
        "%",
        "^",
        "..",
    ):
        return None
    if not equal(target, value.args[0]):
        return None
    stable = target.kind == "name" or (
        target.kind == "index"
        and target.args[0].kind == "name"
        and target.args[1].kind == "literal"
    )
    if not stable:
        return None
    return expression(target) + " " + value.value + "= " + expression(value.args[1])


def render(nodes):
    lines = []
    for node in nodes:
        k = node[0]
        if k == "declare":
            lines.append("local " + ", ".join(expression(value) for value in node[1]))
        elif k in ("local_function", "function"):
            if lines and lines[-1]:
                lines.append("")
            closure = expression(node[2])
            prefix_text = "local function " if k == "local_function" else "function "
            lines.extend(
                (
                    prefix_text + expression(node[1]) + closure[len("function") :]
                ).splitlines()
            )
            lines.append("")
        elif k in ("assign", "local_assign"):
            compound = (
                compound_assignment(node[1][0], node[2][0])
                if k == "assign" and len(node[1]) == len(node[2]) == 1
                else None
            )
            if compound:
                lines.append(compound)
            else:
                lines.extend(
                    (
                        ("local " if k == "local_assign" else "")
                        + ", ".join(expression(x) for x in node[1])
                        + " = "
                        + ", ".join(expression(x) for x in node[2])
                    ).splitlines()
                )
        elif k == "call":
            call_text = expression(node[1])
            if call_text.startswith("("):
                lines.append("do")
                lines.append("    " + call_text)
                lines.append("end")
            else:
                lines.append(call_text)
        elif k == "return":
            lines.append("return" + (" " + expression_list(node[1]) if node[1] else ""))
        elif k in ("break", "continue"):
            lines.append(k)
        elif k == "if":
            branch = node
            keyword = "if"
            while True:
                lines.append(keyword + " " + expression(branch[1]) + " then")
                lines.extend("    " + line for line in render(branch[2]))
                alternative = branch[3]
                if len(alternative) == 1 and alternative[0][0] == "if":
                    branch = alternative[0]
                    keyword = "elseif"
                    continue
                if alternative:
                    lines.append("else")
                    lines.extend("    " + line for line in render(alternative))
                break
            lines.append("end")
        elif k == "while":
            lines.append("while " + expression(node[1]) + " do")
            lines.extend("    " + line for line in render(node[2]))
            lines.append("end")
        elif k == "for":
            args = node[2:5] if expression(node[4]) != "1" else node[2:4]
            lines.append(
                "for "
                + expression(node[1])
                + " = "
                + ", ".join(expression(x) for x in args)
                + " do"
            )
            lines.extend("    " + line for line in render(node[5]))
            lines.append("end")
        elif k == "generic_for":
            lines.append(
                "for "
                + ", ".join(expression(value) for value in node[1])
                + " in "
                + ", ".join(expression(value) for value in node[2])
                + " do"
            )
            lines.extend("    " + line for line in render(node[3]))
            lines.append("end")
        elif k == "repeat":
            lines.append("repeat")
            lines.extend("    " + line for line in render(node[1]))
            lines.append("until " + expression(node[2]))
    while lines and not lines[-1]:
        lines.pop()
    return [part for line in lines for part in (line.splitlines() if line else [""])]


def format_multiline_strings(source):
    """Use long brackets after indentation so literal content stays unchanged."""
    from clean import decode_string, tokenize

    parts = []
    position = 0
    for token in tokenize(source):
        if token.kind != "string":
            continue
        data = decode_string(token.text)
        if data.count(b"\n") < 2 or b"\r" in data:
            continue
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            continue
        if any(ord(character) < 32 and character not in "\n\t" for character in text):
            continue
        equals = ""
        while "]" + equals + "]" in text:
            equals += "="

        replacement = "[" + equals + "[\n" + text + "]" + equals + "]"
        parts.extend((source[position : token.start], replacement))
        position = token.start + len(token.text)
    parts.append(source[position:])
    return "".join(parts)


def decompile(document):
    source = Decompiler(document).function(
        document.get("entry", document["functions"][0]["id"]), main=True
    )
    source = "\n".join(line.rstrip() for line in source.splitlines()) + "\n"
    return format_multiline_strings(source)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.write_text(
        decompile(json.loads(args.input.read_text(encoding="utf-8"))), encoding="utf-8"
    )


if __name__ == "__main__":
    main()
