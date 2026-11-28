"""Abstract interpreter for the VM's handler bodies.

The bodies are tiny Lua functions written against a fixed API (`ld` pops, `lc`
pushes, `lak`/`lal.sp` are the stack, `laj` upvalues, `lau` globals, `lo` the
pool, `lf`/`lg` the operator tables). Counting `ld()`/`lc(` occurrences guesses
the effect; this module instead *runs* the body with unknown operands and
reports the stack effects of every reachable path, so a handler that branches on
its data shows up as more than one effect instead of a silent guess.
"""

from __future__ import annotations

import itertools

from luaparser import ast, astnodes


class Sym:
    __slots__ = ("text",)

    def __init__(self, text):
        self.text = text

    def __repr__(self):
        return self.text

    def __eq__(self, other):
        return isinstance(other, Sym) and other.text == self.text

    def __hash__(self):
        return hash(self.text)

    def _binary(self, symbol, other):
        return Sym(f"({self.text}{symbol}{other})")

    def __add__(self, other):
        return self._binary("+", other)

    def __radd__(self, other):
        return Sym(f"({other}+{self.text})")

    def __sub__(self, other):
        return self._binary("-", other)

    def __rsub__(self, other):
        return Sym(f"({other}-{self.text})")

    def __mul__(self, other):
        return self._binary("*", other)

    def __rmul__(self, other):
        return Sym(f"({other}*{self.text})")


class Unknown:
    def __repr__(self):
        return "<unknown>"


class Slot:
    __slots__ = ("index",)

    def __init__(self, index):
        self.index = index

    def __repr__(self):
        return f"slot{self.index}"


class Frame:
    __slots__ = ("values",)

    def __init__(self, values):
        self.values = values


NIL_MARKER = Sym("nil-marker")


def _num(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


class Interpreter:
    def __init__(self, values, max_states=48, max_loop=8):
        self.values = values           # handler parameters: a, b, c, ip, lcn...
        self.max_states = max_states
        self.max_loop = max_loop

    # -- stack events -----------------------------------------------------
    def run(self, body):
        state = {"sp": 0, "pops": 0, "pushes": 0, "locals": {}, "upval": {},
                 "global": {}, "pool": {}, "ret": None, "events": []}
        for name, value in self.values.items():
            state["locals"][name] = value
        outcomes = self._exec_body(body, [state], scope=[{}])
        effects = set()
        for out in outcomes:
            effects.add((out["pops"], out["pushes"]))
        return sorted(effects), outcomes

    # -- statements -------------------------------------------------------
    def _exec_body(self, body, states, scope):
        finished = []
        active = states
        for statement in getattr(body, "body", []):
            if not active:
                break
            produced = self._exec_statement(statement, active, scope)
            active, done = [], []
            for item in produced:
                (done if item.get("done") else active).append(item)
            finished.extend(done)
        return finished + active

    def _clone(self, state):
        copy = dict(state)
        copy["locals"] = dict(state["locals"])
        copy["upval"] = dict(state["upval"])
        copy["global"] = dict(state["global"])
        copy["pool"] = dict(state["pool"])
        copy["events"] = list(state["events"])
        if state.get("slots"):
            copy["slots"] = dict(state["slots"])
        return copy

    def _exec_statement(self, statement, states, scope):
        kind = type(statement).__name__
        handler = getattr(self, "_st_" + kind, None)
        if handler is None:
            return states          # unmodelled statement: no stack effect
        return handler(statement, states, scope)

    def _st_SemiColon(self, statement, states, scope):
        return states

    def _st_LocalFunction(self, statement, states, scope):
        for state in states:
            state["locals"][statement.name.id] = Sym(f"function {statement.name.id}")
        return states

    def _st_LocalAssign(self, statement, states, scope):
        for state in states:
            values = self._eval_list(statement.values, state)
            for target, value in zip(statement.targets, values):
                if isinstance(target, astnodes.Name):
                    state["locals"][target.id] = value
        return states

    def _st_Assign(self, statement, states, scope):
        for state in states:
            values = self._eval_list(statement.values, state)
            for target, value in zip(statement.targets, values):
                self._assign(target, value, state)
        return states

    def _assign(self, target, value, state):
        if isinstance(target, astnodes.Name):
            name = target.id
            if target.id in state["locals"]:
                state["locals"][name] = value
            elif "." in name:
                state["locals"][name] = value
            else:
                state["locals"][name] = value
            return
        if isinstance(target, astnodes.Index):
            container = self._eval(target.value, state)
            key = self._eval(target.idx, state)
            if _is_name(target.value, "lak"):
                index = key if _num(key) else Sym(f"lak[{key}]")
                if _num(index):
                    slots = state.setdefault("slots", {})
                    if _num(state["sp"]) and index > state["sp"]:
                        state["pushes"] += index - state["sp"]
                        state["sp"] = index
                    slots[index] = value
                else:
                    state["sp"] += 1
                    state["pushes"] += 1
                return
            if _is_name(target.value, "laj"):
                state["upval"][repr(key)] = value
                return
            if _is_name(target.value, "lau"):
                state["global"][repr(key)] = value
                return
            if _is_name(target.value, "lo"):
                state["pool"][repr(key)] = value
                return
            if _is_name(target.value, "lal") and _is_name(target.idx, "sp"):
                if _num(value) and _num(state["sp"]):
                    delta = value - state["sp"]
                    if delta > 0:
                        state["pushes"] += delta
                    elif delta < 0:
                        state["pops"] += -delta
                    state["sp"] = value
                else:
                    text = str(value)
                    if text.endswith("-1)"):
                        state["pops"] += 1
                        state["sp"] = Sym("sp-1")
                    elif text.endswith("+1)"):
                        state["pushes"] += 1
                        state["sp"] = Sym("sp+1")
                    else:
                        state["sp"] = Sym("sp")
                return
            if _is_name(target.value, "lar"):
                state["locals"]["lar"] = Sym("lar")
                return
            return

    def _st_If(self, statement, states, scope):
        results = []
        for state in states:
            condition = self._eval(statement.test, state)
            taken = results_branch = None
            if condition is True:
                results.extend(self._exec_body(statement.body, [self._clone(state)], scope))
                continue
            if condition is False:
                if statement.orelse:
                    if isinstance(statement.orelse, astnodes.Block):
                        results.extend(self._exec_body(statement.orelse, [self._clone(state)], scope))
                    else:
                        results.extend(self._exec_statement(statement.orelse, [self._clone(state)], scope))
                else:
                    results.append(state)
                continue
            left = self._exec_body(statement.body, [self._clone(state)], scope)
            right = ([]
                     if statement.orelse is None else
                     self._exec_body(statement.orelse, [self._clone(state)], scope)
                     if isinstance(statement.orelse, astnodes.Block) else
                     self._exec_statement(statement.orelse, [self._clone(state)], scope))
            results.extend(left + right)
        return results[: self.max_states]

    def _st_While(self, statement, states, scope):
        results = []
        for state in states:
            current = [state]
            for _ in range(self.max_loop):
                next_round, exited = [], []
                for item in current:
                    condition = self._eval(statement.test, item)
                    if condition is False:
                        exited.append(item)
                        continue
                    body_states = self._exec_body(statement.body, [self._clone(item)], scope)
                    for body_state in body_states:
                        if body_state.get("broke"):
                            body_state["broke"] = False
                            exited.append(body_state)
                        else:
                            next_round.append(body_state)
                    if condition is True and not body_states:
                        continue
                results.extend(exited)
                if not next_round:
                    break
                current = next_round
            results.extend(current)
        return results[: self.max_states]

    def _st_Fornum(self, statement, states, scope):
        results = []
        for state in states:
            start = self._eval(statement.start, state)
            stop = self._eval(statement.stop, state)
            step = self._eval(statement.step, state) if statement.step else 1
            if not all(_num(x) for x in (start, stop, step)) or step == 0:
                body_states = self._exec_body(statement.body, [self._clone(state)], scope)
                results.extend(body_states or [state])
                continue
            value = start
            current = [state]
            count = 0
            while (step > 0 and value <= stop) or (step < 0 and value >= stop):
                count += 1
                if count > 4096:
                    break
                nxt = []
                for item in current:
                    item["locals"][statement.target.id] = value
                    nxt.extend(self._exec_body(statement.body, [self._clone(item)], scope))
                current = nxt
                if not current:
                    break
                value += step
            results.extend(current or [state])
        return results[: self.max_states]

    def _st_Do(self, statement, states, scope):
        return self._exec_body(statement.body, states, scope)

    def _st_Return(self, statement, states, scope):
        for state in states:
            state["ret"] = self._eval_list(statement.values, state)
            state["done"] = True
        return list(states)

    def _st_Break(self, statement, states, scope):
        for state in states:
            state["broke"] = True
        return []

    def _st_Call(self, statement, states, scope):
        for state in states:
            self._call(statement, state)
        return states

    # -- expressions ------------------------------------------------------
    def _eval_list(self, expressions, state):
        return [self._eval(expression, state) for expression in expressions]

    def _eval(self, node, state, call_args=None):
        kind = type(node).__name__
        if kind == "Name":
            name = node.id
            if name in state["locals"]:
                return state["locals"][name]
            return Sym(name)
        if kind == "Nil":
            return NIL_MARKER
        if kind == "TrueExpr":
            return True
        if kind == "FalseExpr":
            return False
        if kind == "Number":
            value = node.n
            try:
                return int(value)
            except Exception:
                return float(value)
        if kind == "String":
            return node.s
        if kind == "Index":
            return self._eval_index(node, state)
        if kind == "Call":
            return self._call(node, state)
        if kind == "Table":
            return Sym("{...}")
        if kind in ("AddOp", "SubOp", "MultOp", "ModOp", "PowOp", "Concat"):
            left = self._eval(node.left, state)
            right = self._eval(node.right, state)
            symbol = {"AddOp": "+", "SubOp": "-", "MultOp": "*", "ModOp": "%",
                      "PowOp": "^", "Concat": ".."}[kind]
            if _num(left) and _num(right):
                try:
                    return {"AddOp": left + right, "SubOp": left - right,
                            "MultOp": left * right, "ModOp": left % right,
                            "PowOp": left ** right, "Concat": f"{left}{right}"}[kind]
                except Exception:
                    return Sym(f"({left}{symbol}{right})")
            return Sym(f"({left}{symbol}{right})")
        if kind in ("EqToOp", "NotEqToOp", "LessThanOp", "GreaterThanOp",
                    "LessOrEqThanOp", "GreaterOrEqThanOp"):
            left = self._eval(node.left, state)
            right = self._eval(node.right, state)
            if _num(left) and _num(right):
                return {"EqToOp": left == right, "NotEqToOp": left != right,
                        "LessThanOp": left < right, "GreaterThanOp": left > right,
                        "LessOrEqThanOp": left <= right,
                        "GreaterOrEqThanOp": left >= right}[kind]
            if isinstance(left, (bool, int, float)) and isinstance(right, (bool, int, float)) \
                    and not isinstance(left, Sym) and not isinstance(right, Sym):
                return {"EqToOp": left == right, "NotEqToOp": left != right,
                        "LessThanOp": left < right, "GreaterThanOp": left > right,
                        "LessOrEqThanOp": left <= right,
                        "GreaterOrEqThanOp": left >= right}[kind]
            return Sym(f"({left} {kind} {right})")
        if kind == "ULNotOp":
            value = self._eval(node.operand, state)
            if value is True:
                return False
            if value is False or value is NIL_MARKER:
                return True
            return Sym(f"not {value}")
        if kind == "UMinusOp":
            value = self._eval(node.operand, state)
            return -value if _num(value) else Sym(f"-{value}")
        if kind == "ULengthOP":
            value = self._eval(node.operand, state)
            return Sym(f"#{value}")
        if kind == "AndLoOp":
            left = self._eval(node.left, state)
            if left is False or left is NIL_MARKER:
                return False
            right = self._eval(node.right, state)
            if left is True:
                return right
            return Sym(f"({left} and {right})")
        if kind == "OrLoOp":
            left = self._eval(node.left, state)
            if left is True:
                return True
            if left is False or left is NIL_MARKER:
                return self._eval(node.right, state)
            return Sym(f"({left} or {self._eval(node.right, state)})")
        if kind == "Varargs":
            return Sym("...")
        if kind == "AnonymousFunction":
            return Sym("anonymous-function")
        return Sym(kind)

    def _eval_index(self, node, state):
        container = self._eval(node.value, state)
        key = self._eval(node.idx, state)
        if isinstance(node.value, astnodes.Name):
            name = node.value.id
            if name == "lal":
                if isinstance(node.idx, astnodes.Name) and node.idx.id == "sp":
                    return state["sp"]
                return Sym(f"lal.{getattr(node.idx, 'id', '?')}")
            if name == "lak":
                slots = state.get("slots", {})
                if _num(key) and key in slots:
                    return slots[key]
                return Slot(key) if _num(key) else Sym(f"lak[{key}]")
            if name == "laj":
                return state["upval"].get(repr(key), Sym(f"laj[{key}]"))
            if name == "lau":
                return state["global"].get(repr(key), Sym(f"lau[{key}]"))
            if name == "lo":
                return state["pool"].get(repr(key), Sym(f"lo[{key}]"))
        if isinstance(container, Frame):
            return Sym("frame-value")
        if isinstance(container, Sym) and container.text.endswith("].n"):
            return Sym("frame-count")
        return Sym("index")

    def _call(self, node, state):
        arguments = [self._eval(arg, state) for arg in node.args]
        name = node.func.id if isinstance(node.func, astnodes.Name) else None
        if name in ("ld", "leo"):
            if _num(state["sp"]) and state["sp"] > 0:
                state["sp"] -= 1
                state["pops"] += 1
                return state.setdefault("slots", {}).get(state["sp"] + 1, Slot(state["sp"] + 1))
            state["pops"] += 1
            return Slot(0)
        if name == "lc":
            state["sp"] = (state["sp"] + 1) if _num(state["sp"]) else Sym("sp")
            state["pushes"] += 1
            if _num(state["sp"]) and arguments:
                state.setdefault("slots", {})[state["sp"]] = arguments[0]
            return NIL_MARKER
        if name == "le":
            return Frame([Slot(i) for i in range(len(state.get("slots", {})))])
        if name == "ln":
            return Sym("multi")
        if name in ("lf", "lg"):
            identifier = arguments[0] if arguments else Sym("id")
            rest = ", ".join(str(arg) for arg in arguments[1:])
            return Sym(f"{name}({identifier}{', ' if rest else ''}{rest})")
        if name == "lh":
            return Sym("constant")
        return Sym(name or "call")

    # -- driver -----------------------------------------------------------
    def analyse(self, chunk):
        body = chunk.body.body[0]
        function = None
        if isinstance(body, astnodes.LocalFunction):
            function = body.body
        elif isinstance(body, astnodes.Assign):
            value = body.values[0]
            if isinstance(value, astnodes.AnonymousFunction):
                function = value.body
        if function is None:
            return []
        effects, _ = self.run(function)
        return effects


def _is_name(node, name):
    return isinstance(node, astnodes.Name) and node.id == name


def handler_effects(body, values):
    interpreter = Interpreter(values)
    try:
        chunk = ast.parse(body)
    except Exception:
        return None
    return interpreter.analyse(chunk)
