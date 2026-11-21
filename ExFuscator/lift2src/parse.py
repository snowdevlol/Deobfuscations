from __future__ import annotations
from dataclasses import dataclass, field
import re

@dataclass
class Statement:
    text: str
    line: int = 0
    kind: str = "raw"

@dataclass
class Prototype:
    number: int
    params: str
    statements: list[Statement] = field(default_factory=list)

@dataclass
class Program:
    source: str
    prototypes: list[Prototype]
    top_level: list[str]
    assumptions: list[str] = field(default_factory=list)
    counters: dict[str, int] = field(default_factory=dict)

_PROTO = re.compile(r"^prototype_(\d+)\s*=\s*function\(([^)]*)\)\s*$")

def _depth(line: str) -> int:
    # This is only a boundary guard; Lua strings/comments are not executed.
    code = re.sub(r"--.*$", "", line)
    return len(re.findall(r"\b(function|if|for|while|repeat|do)\b", code)) - len(re.findall(r"\bend\b|\buntil\b", code))

def parse(source: str) -> Program:
    lines = source.splitlines()
    prototypes, top = [], []
    starts = [(i, _PROTO.match(lines[i].strip())) for i in range(len(lines))]
    starts = [(i, m) for i, m in starts if m]
    if not starts: raise ValueError("no prototype_N functions found")
    top.extend(lines[:starts[0][0]])
    for index, (start, match) in enumerate(starts):
        stop = starts[index + 1][0] if index + 1 < len(starts) else len(lines)
        end = next((j for j in range(stop - 1, start, -1) if lines[j].strip() == 'end'), None)
        if end is None: raise ValueError(f"unterminated prototype_{match.group(1)}")
        number, params = int(match.group(1)), match.group(2).strip()
        body = [Statement(lines[j].strip(), j + 1) for j in range(start + 1, end)]
        prototypes.append(Prototype(number, params, body))
        if index + 1 < len(starts):
            top.extend(lines[end + 1:stop])
        else:
            top.extend(lines[end + 1:])
    if not prototypes:
        raise ValueError("no prototype_N functions found")
    return Program(source, sorted(prototypes, key=lambda p: p.number), top)
