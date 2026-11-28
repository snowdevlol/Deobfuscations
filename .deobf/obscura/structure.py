"""Fold a block's CFG into nested if/while, keeping source order.

Emission walks instructions in order and every position is written at most once
(`emitted`), so no statement is duplicated and none is reordered. A branch is
folded when its target post-dominates the fall-through; a header with a back edge
becomes `while true do ... end`. What cannot be folded is printed as `goto` plus
a label, exactly as the bytecode says.
"""

from __future__ import annotations

import emit


class Graph:
    def __init__(self, records_):
        self.records = records_
        self.total = len(records_)
        self.target = {}
        self.flow = {}
        for position, record in enumerate(records_):
            if record["kind"] == "jump":
                self.target[position] = emit.resolve(records_, record["target"])
                self.flow[position] = [self.target[position]]
            elif record["kind"] == "branch":
                self.target[position] = emit.resolve(records_, record["target"])
                self.flow[position] = [position + 1, self.target[position]]
            elif record["kind"] == "return":
                self.flow[position] = []
            else:
                self.flow[position] = [position + 1]
        self.flow[self.total] = []
        self.back = {}
        for position, target in self.target.items():
            if target <= position:
                self.back.setdefault(target, []).append(position)
        self.post = self._post_dominators()

    def _post_dominators(self):
        total = self.total
        everything = (1 << (total + 1)) - 1
        post = [everything] * (total + 1)
        post[total] = 1 << total
        changed = True
        while changed:
            changed = False
            for position in range(total - 1, -1, -1):
                successors = self.flow.get(position) or []
                if not successors:
                    new = 1 << position
                else:
                    new = everything
                    for successor in successors:
                        new &= post[successor]
                    new |= 1 << position
                if new != post[position]:
                    post[position] = new
                    changed = True
        return post

    def post_dominates(self, first, second):
        return bool(self.post[first] >> second & 1)


def structure(records_, indent=0):
    """Nested lines for the CFG.

    Run twice: the first pass records which positions are actually reached by a
    `goto`, the second prints a label only for those, so folded branches do not
    leave orphan labels behind.
    """
    if not records_:
        return []
    _, needed = _emit(records_, indent, None)
    lines, _ = _emit(records_, indent, needed)
    return lines


def _emit(records_, indent, needed):
    if not records_:
        return [], set()
    graph = Graph(records_)
    lines = []
    emitted = set()
    base = "  " * indent

    def name(position):
        return records_[position]["ip"] if position < len(records_) else position

    targets = set(graph.target.values())
    used = set()

    def mark(position, pad):
        if position in targets and (needed is None or position in needed):
            lines.append(f"{pad}::L{name(position)}::")

    def walk(start, stop, depth, header=None):
        pad = "  " * depth
        position = start
        while position < stop:
            if position in emitted and not (position == start == header):
                position += 1
                continue
            record = records_[position]
            latches = ([] if position == header else
                       [q for q in graph.back.get(position, []) if position < q < stop])
            if latches:
                end = max(latches) + 1
                lines.append(f"{pad}while true do")
                walk(position, end, depth + 1, header=position)
                lines.append(f"{pad}end")
                position = end
                continue
            emitted.add(position)
            mark(position, pad)
            if record["kind"] == "branch":
                target = graph.target[position]
                if position < target <= stop and graph.post_dominates(position + 1, target):
                    lines.append(f"{pad}if not ({record['condition']}) then")
                    walk(position + 1, target, depth + 1)
                    lines.append(f"{pad}end")
                    position = target
                    continue
                lines.append(f"{pad}if {record['condition']} then goto L{name(target)} end")
                used.add(target)
                position += 1
                continue
            if record["kind"] == "jump":
                target = graph.target[position]
                if position < target <= stop:
                    lines.append(f"{pad}goto L{name(target)}")
                    used.add(target)
                    position += 1
                    continue
                lines.append(f"{pad}-- loop back to L{name(target)}")
                position += 1
                continue
            lines.append(f"{pad}{record['text']}")
            position += 1

    walk(0, len(records_), indent)
    missed = [position for position in range(len(records_)) if position not in emitted]
    if missed:
        lines.append(f"{base}-- {len(missed)} statement(s) not reached in this view:")
        for position in missed:
            record = records_[position]
            mark(position, base)
            lines.append(f"{base}{record.get('text') or record['kind']}")
    return lines, used
