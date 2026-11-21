from dataclasses import dataclass
import re

@dataclass
class Block:
    label: str | None
    statements: list
    successors: list[str]

def build(prototype):
    blocks, current, label = [], [], None
    for stmt in prototype.statements:
        text = stmt.text
        m = re.match(r"::(pc_\d+)::", text)
        if m:
            if current or label is not None: blocks.append(Block(label, current, []))
            label, current = m.group(1), []
        else: current.append(stmt)
    if current or label is not None: blocks.append(Block(label, current, []))
    by = {b.label: b for b in blocks if b.label}
    for n, block in enumerate(blocks):
        joined = "\n".join(s.text for s in block.statements)
        targets = re.findall(r"goto\s+(pc_\d+)", joined)
        block.successors = targets or ([blocks[n + 1].label] if n + 1 < len(blocks) and blocks[n + 1].label else [])
    return blocks

def analyze(prototype):
    blocks = build(prototype)
    reachable, todo = set(), [blocks[0].label if blocks else None]
    by = {b.label: b for b in blocks}
    while todo:
        label = todo.pop()
        if label in reachable or label is None: continue
        reachable.add(label)
        todo.extend(by.get(label, Block(None, [], [])).successors)
    return {"blocks": blocks, "reachable": reachable, "unreachable": len(blocks) - len(reachable)}
