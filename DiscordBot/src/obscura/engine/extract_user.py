"""Extract an independently executable tail region from decoded Obscura IR."""

from __future__ import annotations

import argparse
from copy import deepcopy
import json
from pathlib import Path
import sys

try:
    from lift import A_DECODERS
except ModuleNotFoundError:
    sys.path.insert(0, str(Path(__file__).resolve().parent / "deobf"))
    from lift import A_DECODERS


JUMP_A = {1, 2, 4, 15, 31, 36, 39}
RETURN = {12, 37}


class MissingEntryLocals(ValueError):
    def __init__(self, slots, address):
        self.slots = frozenset(slots)
        super().__init__(f"Entry reads discarded locals {sorted(slots)} at {address}")


def successors(instruction: dict) -> list[int]:
    op = instruction["op"]
    following = instruction["ip"] + 1
    if op in RETURN:
        return []
    if op == 15:
        return [instruction["a"] + 1]
    if op in JUMP_A:
        return [following, instruction["a"] + 1]
    if op == 35:
        return [following, instruction["b"] + 1]
    return [following]


def reachable_instructions(function: dict, entry_ip: int) -> set[int]:
    rows = {instruction["ip"]: instruction for instruction in function["instructions"]}
    if entry_ip not in rows:
        raise ValueError(f"Missing entry instruction {entry_ip}")
    reached = set()
    pending = [entry_ip]
    exit_ip = max(rows) + 1
    while pending:
        address = pending.pop()
        if address == exit_ip or address in reached:
            continue
        if address not in rows:
            raise ValueError(f"Invalid instruction destination {address}")
        reached.add(address)
        pending.extend(successors(rows[address]))
    return reached


def extract(document: dict, entry_ip: int, root_id: int | str | None = None,
            *, _root_only: bool = False) -> dict:
    """Prune to a chosen root entry and the closure tree it can construct.

    The chosen tail must initialize its own locals and start with an empty
    evaluation stack. The caller identifies that source boundary independently.
    No string contents or reference-source text are used during extraction.
    """
    root_id = (
        document.get("entry", document["functions"][0]["id"])
        if root_id is None
        else root_id
    )
    by_id = {function["id"]: function for function in document["functions"]}
    output = []
    pending = [(root_id, entry_ip)]
    visited = set()
    while pending:
        ident, entry = pending.pop(0)
        if ident in visited:
            continue
        visited.add(ident)
        function = deepcopy(by_id[ident])
        output.append(function)
        if function.get("native"):
            continue
        reached = reachable_instructions(function, entry)
        original_rows = function["instructions"]
        kept = [row for row in original_rows if row["ip"] in reached]
        addresses = {row["ip"]: i for i, row in enumerate(kept, 1)}
        addresses[max(row["ip"] for row in original_rows) + 1] = len(kept) + 1
        function["entry_ip"] = addresses[entry]
        function["original_entry_ip"] = entry
        used_children = sorted({row["a"] for row in kept if row["op"] == 28})
        child_indices = {old: new for new, old in enumerate(used_children)}
        original_children = function["children"]
        function["children"] = [original_children[index] for index in used_children]
        if not _root_only:
            pending.extend(
                (child, by_id[child].get("entry_ip", 1)) for child in function["children"]
            )
        for row in kept:
            address = row["ip"]
            row["original_ip"] = row.get("original_ip", address)
            row["ip"] = addresses[address]
            if not document.get("operands_normalized") and row["op"] in A_DECODERS:
                offset, multiplier = A_DECODERS[row["op"]]
                row["a"] = (row["a"] - offset) * multiplier % 16777213
            if row["op"] in JUMP_A:
                row["a"] = addresses[row["a"] + 1] - 1
            if row["op"] == 35:
                row["b"] = addresses[row["b"] + 1] - 1
            if row["op"] == 28:
                row["a"] = child_indices[row["a"]]
        function["instructions"] = kept
        function["reset_ips"] = [
            addresses[ip] for ip in function.get("reset_ips", []) if ip in reached
        ]
    if _root_only:
        # Entry validation reads only the copied root and child capture
        # descriptors. Keep other functions as read-only lookup entries;
        # materialize their pruned bodies only after an entry is proved.
        output.extend(function for function in document["functions"]
                      if function["id"] != root_id)
    return {
        "entry": root_id,
        "operands_normalized": True,
        "extraction": {"root": root_id, "entry_ip": entry_ip},
        "functions": output,
    }


def validate_independent_entry(document: dict) -> dict:
    """Prove that the selected entry needs no discarded locals or stack prefix.

    Markers and variable-length result groups are tracked explicitly. A fixed
    pop cannot consume an unknown-length group until an adjustment operation
    has converted it to a known number of values.
    """
    from collections import deque

    by_id = {function["id"]: function for function in document["functions"]}
    root = by_id[document.get("entry", document["functions"][0]["id"])]
    if root.get("native") or root.get("upvalues"):
        raise ValueError("Extracted entry requires external upvalues")
    if not document.get("operands_normalized"):
        raise ValueError("Entry validation requires normalized operands")
    rows = {row["ip"]: row for row in root["instructions"]}
    initial_defined = frozenset(range(root.get("params", 0))) | frozenset(
        root.get("boxed_locals", [])
    )
    entry = root.get("entry_ip", 1)
    incoming = {entry: ((), initial_defined)}
    pending = deque([entry])
    visited = set()

    effects = {
        1: (1, 0),
        3: (0, 1),
        6: (0, 1),
        8: (0, 0),
        9: (0, 1),
        10: (0, 1),
        13: (0, 1),
        15: (0, 0),
        16: (2, -1),
        17: (1, -1),
        19: (1, 1),
        20: (2, 0),
        22: (0, 1),
        23: (3, -2),
        24: (1, -1),
        26: (0, 1),
        27: (0, 1),
        28: (0, 1),
        29: (1, -1),
        30: (2, -1),
        31: (1, -1),
        32: (3, -3),
        33: (0, 0),
        34: (1, 0),
        36: (1, -1),
        38: (0, 1),
        39: (1, 0),
        40: (0, 1),
        41: (0, 1),
        42: (1, -1),
        43: (1, -1),
        44: (1, -1),
        45: (1, -1),
        46: (0, 1),
        47: (0, 1),
        48: (1, -1),
        49: (2, -1),
        50: (2, -1),
        51: (2, -1),
        52: (2, -1),
        57: (1, 1),
        59: (0, 1),
        60: (0, 1),
        61: (0, 0),
        62: (0, 2),
        63: (0, 2),
        65: (0, 2),
        66: (1, 0),
        67: (0, 0),
        71: (0, 1),
        72: (0, 1),
        73: (2, -1),
        74: (2, -1),
        75: (2, -1),
        76: (2, -1),
        77: (2, -1),
        78: (2, -1),
    }
    while pending:
        address = pending.popleft()
        visited.add(address)
        stack, defined = incoming[address]
        stack = list(stack)
        row = rows[address]
        op, a, b = row["op"], row["a"], row["b"]
        defined = set(defined)
        reads = []
        if op in (6, 10, 40, 41, 62, 63, 68, 71, 72):
            reads.append(a)
        if op in (62, 71):
            reads.append(b)
        if op in (2, 4):
            if op == 2:
                reads.append(b)
        if op == 28:
            child = by_id[root["children"][a]]
            reads.extend(slot for local, slot in child["upvalues"] if local)
        missing = set(reads) - defined
        if missing:
            raise MissingEntryLocals(missing, address)
        if op in (17, 24, 33, 42, 43, 44, 45, 66):
            defined.add(a)
        if op in (64, 67):
            defined.add(b)
        if op in (2, 4):
            defined.add(b)
        if op == 8:
            defined.discard(a)

        def pop_values(count):
            if count < 0 or len(stack) < count:
                raise ValueError(f"Entry needs a preexisting stack prefix at {address}")
            if count and any(value != "value" for value in stack[-count:]):
                raise ValueError(
                    f"Fixed stack operation consumes a variable group or marker at {address}"
                )
            if count:
                del stack[-count:]

        def pop_group():
            marker = len(stack) - 1
            while marker >= 0 and stack[marker] != "marker":
                marker -= 1
            values = stack[marker + 1 :]
            del stack[max(0, marker) :]
            return values

        grouped = True
        if op == 7:
            stack.append("pack" if b == 1 else "value")
        elif op == 9:
            stack.append("marker")
        elif op == 21:
            pop_values(a + 1)
            stack.append("pack" if b == 1 else "value")
        elif op == 5:
            arguments = pop_group()
            if not arguments or arguments[0] != "value":
                raise ValueError(f"Grouped call needs a function value at {address}")
            stack.append("pack" if b == 1 else "value")
        elif op == 12:
            pop_group()
        elif op == 18:
            pop_group()
            if not stack or stack[-1] != "value":
                raise ValueError(
                    f"Table append needs an independent receiver at {address}"
                )
        elif op == 25:
            pop_group()
            stack.extend(["value"] * a)
        elif op == 4:
            pop_values(3)
        elif op == 2:
            pass
        elif op == 35:
            if len(stack) < 3 or any(value != "value" for value in stack[-3:]):
                raise ValueError(
                    f"Iterator needs independent state values at {address}"
                )
        else:
            grouped = False

        if grouped:
            required, change = 0, 0
        elif op in (11, 58):
            required, change = a, -a
        elif op == 64:
            required, change = a + 1, -a - 1
        elif op == 68:
            required, change = max(0, b - 1), 1 - b
        elif op == 69:
            required, change = max(0, b - 1), 1 - b
        elif op == 70:
            required, change = a, 1 - a
        elif op == 37:
            required, change = a, -a
        elif op in effects:
            required, change = effects[op]
        else:
            raise ValueError(
                f"Unsupported boundary-validation operation {op} at {address}"
            )
        if not grouped:
            pop_values(required)
            stack.extend(["value"] * (required + change))
        for target in successors(row):
            if target not in rows:
                continue
            outgoing_stack = stack
            outgoing_defined = defined
            if op == 35 and target == b + 1:
                outgoing_stack = stack[:-3]
            elif op == 35:
                outgoing_defined = defined | set(
                    row.get("decoded_extra", row.get("extra", [])) or []
                )
            outgoing = (tuple(outgoing_stack), frozenset(outgoing_defined))
            old = incoming.get(target)
            if old is None:
                incoming[target] = outgoing
                pending.append(target)
            else:
                if old[0] != outgoing[0]:
                    raise ValueError(f"Inconsistent stack shape at {target}")
                merged = (old[0], old[1] & outgoing[1])
                if merged != old:
                    incoming[target] = merged
                    pending.append(target)
    return {
        "validated_instructions": len(visited),
        "initial_stack_height": 0,
        "external_upvalues": 0,
    }


def _numeric_prefix_values(root: dict) -> dict:
    """Read only a bounded, exact-integer prefix; never invoke VM code.

    Calls, globals, closures, tables, and unknown operations end the scan.
    Restrict intermediates to exactly representable Lua doubles so Python's
    integer arithmetic cannot silently give a different constant.
    """
    import re

    rows = {row["ip"]: row for row in root["instructions"]}
    stack, values, loops, assigned = [], {}, {}, {}
    address = root.get("entry_ip", 1)
    bound = 2 ** 53

    def checked(value):
        if type(value) is not int or abs(value) > bound:
            raise ValueError("Numeric prefix is outside exact integer arithmetic")
        return value

    try:
        for _ in range(100_000):
            row = rows[address]
            op, a, b = row["op"], row["a"], row["b"]
            following = address + 1
            if op == 38:
                literal = row.get("constant", {}).get("lua", "")
                if not isinstance(literal, str) or not re.fullmatch(r"-?\d{1,16}", literal):
                    break
                stack.append(checked(int(literal)))
            elif op in (6, 10, 40, 41):
                stack.append(values[a])
            elif op in (8, 33):
                values.pop(a, None)
                assigned = {key: value for key, value in assigned.items() if key[0] != a}
            elif op in (17, 24, 42, 43, 44, 45):
                values[a] = checked(stack.pop())
                assigned[(a, address)] = values[a]
            elif op == 16:
                right, left = stack.pop(), stack.pop()
                if a == 3:
                    result = left + right
                elif a == 12:
                    result = left - right
                elif a == 7:
                    result = left * right
                elif a == 1 and left >= 0 and right > 0:
                    result = left % right
                else:
                    break
                stack.append(checked(result))
            elif op == 15:
                following = a + 1
            elif op == 4:
                step, limit, value = stack.pop(), stack.pop(), stack.pop()
                if not step:
                    break
                loops[b] = (limit, step)
                values[b] = value
                if not (value <= limit if step > 0 else value >= limit):
                    following = a + 1
            elif op == 2:
                limit, step = loops[b]
                value = checked(values[b] + step)
                if value <= limit if step > 0 else value >= limit:
                    values[b] = value
                    following = a + 1
            elif op in (11, 58):
                if a < 0 or a > len(stack):
                    break
                if a:
                    del stack[-a:]
            elif op != 61:
                break
            address = following
        else:
            return {}
    except (ValueError, KeyError, IndexError):
        return {}
    return assigned


class DependencyExtractionContext:
    """Prepare immutable dependency analysis shared by root-entry candidates."""

    def __init__(self, document: dict, root_id=None):
        from cfg import build_cfg, normalize

        root_id = (
            document.get("entry", document["functions"][0]["id"])
            if root_id is None
            else root_id
        )
        normalized = deepcopy(document)
        for function in normalized["functions"]:
            if not function.get("native"):
                function["instructions"] = normalize(
                    function, document.get("operands_normalized", False)
                )
        normalized["operands_normalized"] = True
        by_id = {function["id"]: function for function in normalized["functions"]}
        root = by_id[root_id]
        graph = build_cfg(root, True)
        owner = {
            row["ip"]: block_id
            for block_id, block in graph["blocks"].items()
            for row in block["instructions"]
        }
        captures = {}

        def capture_bindings(ident, parent_captures):
            captures[ident] = parent_captures
            function = by_id[ident]
            for child_id in function["children"]:
                descriptor = by_id[child_id]["upvalues"]
                capture_bindings(
                    child_id,
                    [
                        (ident, slot) if local else parent_captures[slot]
                        for local, slot in descriptor
                    ],
                )

        capture_bindings(root_id, [])
        mutated = set()
        for ident, function in by_id.items():
            if ident not in captures:
                continue
            if function.get("native"):

                mutated.update(
                    binding for binding in captures[ident] if binding[0] == root_id
                )
            for row in function.get("instructions", []):
                if row["op"] in (14, 55, 56):
                    mutated.add(captures[ident][row["a"]])

        self.document = normalized
        self.root_id = root_id
        self.by_id = by_id
        self.root = root
        self.graph = graph
        self.owner = owner
        self.mutated = frozenset(mutated)
        self.numeric_values = _numeric_prefix_values(root)

    def extract(self, entry_ip: int, *, _proof_only: bool = False) -> dict:
        """Extract one candidate without changing the prepared snapshot."""
        root_id = self.root_id
        by_id = self.by_id
        graph = self.graph
        owner = self.owner
        mutated = self.mutated
        # Only this root container changes when a helper prologue is added.
        # extract() copies every retained function before editing its rows.
        root = dict(self.root)
        normalized = dict(self.document)
        normalized["functions"] = [
            root if function["id"] == root_id else function
            for function in self.document["functions"]
        ]
        if entry_ip not in owner:
            raise ValueError("The selected entry is unreachable from the original root")
        entry_block = owner[entry_ip]
        def initializer(slot):
            if (root_id, slot) in mutated:
                raise ValueError(
                    f"Required helper local {slot} is modified through a capture"
                )
            writes = []
            declarations = []
            for row in root["instructions"]:
                op, a, b = row["op"], row["a"], row["b"]
                if (
                    (op in (8, 17, 24, 33, 42, 43, 44, 45, 66) and a == slot)
                    or (op in (2, 4, 64, 67) and b == slot)
                    or (op == 35 and slot in (row.get("decoded_extra") or []))
                ):
                    (declarations if op == 33 else writes).append(row)
            if (
                len(writes) != 1
                or len(declarations) > 1
                or writes[0]["op"] not in (17, 24, 42, 43, 44, 45)
            ):
                raise ValueError(
                    f"Cannot isolate a single closed initializer for local {slot}"
                )
            assignment = writes[0]
            block_id = owner.get(assignment["ip"])
            if block_id not in graph["dominators"][entry_block]:
                raise ValueError(f"Helper local {slot} does not dominate the user entry")
            block = graph["blocks"][block_id]["instructions"]
            index = next(i for i, row in enumerate(block) if row["ip"] == assignment["ip"])
            if block_id == entry_block and assignment["ip"] >= entry_ip:
                raise ValueError(f"Helper local {slot} is defined after the selected entry")
            if any(block_id in loop["nodes"] for loop in graph["loops"].values()):
                raise ValueError(f"Required helper local {slot} is constructed in a loop")
            numeric = self.numeric_values.get((slot, assignment["ip"]))
            if numeric is not None:
                return [
                    {"op": 33, "a": slot, "b": 0},
                    {"op": 38, "a": 0, "b": 0, "constant": {"lua": str(numeric)}},
                    {"op": 17, "a": slot, "b": 0},
                ], None
            if not index or block[index - 1]["op"] != 28:
                raise ValueError(f"Required local {slot} has an effectful initializer")
            constructor = block[index - 1]
            child_id = root["children"][constructor["a"]]
            child = by_id[child_id]
            for local, captured_slot in child.get("upvalues", []):
                if not local:
                    raise ValueError(f"Required helper local {slot} captures discarded state")
                try:
                    add_dependency(captured_slot)
                except ValueError as error:
                    raise ValueError(
                        f"Required helper local {slot} captures discarded state: {error}"
                    ) from error
            return [
                {"op": 33, "a": slot, "b": 0},
                {**constructor},
                {**assignment},
            ], child_id

        dependencies = {}
        resolving = set()

        def add_dependency(slot):
            if slot in dependencies:
                return
            if slot in resolving:
                raise ValueError("Cyclic captured helper dependencies")
            resolving.add(slot)
            try:
                dependencies[slot] = initializer(slot)
            finally:
                resolving.remove(slot)

        original_rows = root["instructions"]
        original_exit = max(row["ip"] for row in original_rows) + 1
        synthetic_start = original_exit + 1
        selected_entry = entry_ip
        for _ in range(len(root["instructions"]) + 1):
            region = extract(normalized, selected_entry, root_id, _root_only=True)
            try:
                proof = validate_independent_entry(region)
            except MissingEntryLocals as error:
                for slot in sorted(error.slots):
                    if slot in dependencies:
                        raise ValueError(
                            f"Closed initializer did not satisfy local {slot}"
                        ) from error
                    add_dependency(slot)
                prologue = [
                    deepcopy(row)
                    for slot in dependencies
                    for row in dependencies[slot][0]
                ]
                prologue.append({"op": 15, "a": entry_ip - 1, "b": 0})
                for index, row in enumerate(prologue, synthetic_start):
                    row["original_ip"] = row.get("original_ip", row.get("ip", index))
                    row["ip"] = index
                root["instructions"] = (
                    original_rows
                    + [{"ip": original_exit, "op": 37, "a": 0, "b": 0}]
                    + prologue
                )
                selected_entry = synthetic_start
            else:
                if not _proof_only:
                    region = extract(normalized, selected_entry, root_id)
                region["extraction"].update(
                    {
                        "entry_ip": entry_ip,
                        "closed_helpers": [
                            helper for _, helper in dependencies.values()
                            if helper is not None
                        ],
                        "numeric_dependencies": [
                            slot for slot, (_, helper) in dependencies.items()
                            if helper is None
                        ],
                        "proof": proof,
                    }
                )
                return region
        raise ValueError("Too many closed initializer dependencies")



def extract_with_dependencies(document: dict, entry_ip: int, root_id=None) -> dict:
    """Keep closed helper initializers required by an independent user tail.

    A helper must have one dominating constructor assignment. Captures may
    depend only on other proved helpers or exact numeric prefix constants.
    Helper bodies stay uncalled.
    """
    return DependencyExtractionContext(document, root_id).extract(entry_ip)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--entry-ip", required=True, type=int)
    parser.add_argument("-o", "--output", required=True, type=Path)
    args = parser.parse_args()
    result = extract(json.loads(args.input.read_text(encoding="utf-8")), args.entry_ip)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(
        f"Extracted {len(result['functions'])} functions, "
        f"{sum(len(fn.get('instructions', [])) for fn in result['functions'])} instructions"
    )


if __name__ == "__main__":
    main()
