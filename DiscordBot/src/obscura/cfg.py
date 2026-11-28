"""Shape of a decoded block, measured instead of assumed.

Structuring a block into `if`/`while` needs the CFG: how many branches there are,
which edges go backwards (loops), and whether a region is entered from outside.
This module reports those numbers. It deliberately does not rewrite code — a
first attempt at folding produced duplicated statements (2,455 -> 10,654 `goto`s
across the sample), so the renderer still prints the flat listing until a
work-list based structurer replaces it.
"""

from __future__ import annotations

import emit


def analyse(records_):
    total = len(records_)
    targets = {}
    flow = {}
    for position, record in enumerate(records_):
        if record["kind"] == "jump":
            targets[position] = emit.resolve(records_, record["target"])
            flow[position] = [targets[position]]
        elif record["kind"] == "branch":
            targets[position] = emit.resolve(records_, record["target"])
            flow[position] = [position + 1, targets[position]]
        elif record["kind"] == "return":
            flow[position] = []
        else:
            flow[position] = [position + 1]
    back_edges = sum(1 for position, target in targets.items() if target <= position)
    forward = sum(1 for position, target in targets.items() if target > position)
    entries = {}
    for position, successors in flow.items():
        for successor in successors:
            entries.setdefault(successor, set()).add(position)
    loop_headers = {target for position, target in targets.items() if target <= position}
    multi_entry = sum(1 for node, preds in entries.items() if len(preds) > 1)
    unconditional = sum(1 for record in records_ if record["kind"] == "jump")
    return {
        "statements": total,
        "branches": sum(1 for record in records_ if record["kind"] == "branch"),
        "jumps": unconditional,
        "returns": sum(1 for record in records_ if record["kind"] == "return"),
        "back_edges": back_edges,
        "forward_edges": forward,
        "loop_headers": len(loop_headers),
        "join_points": multi_entry,
    }


def summarise(report, opcode_table, handler_bodies, effects):
    totals = {}
    worst = None
    for block in report.blocks:
        records_ = emit.records(block, opcode_table, handler_bodies, effects)
        stats = analyse(records_)
        for key, value in stats.items():
            totals[key] = totals.get(key, 0) + value
        if worst is None or stats["back_edges"] > worst[1]["back_edges"]:
            worst = (block.get("index", 0), stats)
    return totals, worst
