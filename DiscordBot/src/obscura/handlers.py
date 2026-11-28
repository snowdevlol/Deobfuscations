"""Resolve the Obscura VM's opcode -> handler map, statically.

The payload dispatches with ``return lah[laf[_dop]], ...``. Two static facts make
that readable without running anything:

* ``laf`` is an array literal: index = decoded opcode, value = handler id
  (``false`` = unused slot);
* handlers are installed as ``lah[<id>]=function ... end``, where ``<id>`` is
  either a number or a local whose value is defined earlier
  (``local lhm=13``).

So a decoded opcode can be tied to the exact Lua body the VM would call.
"""

from __future__ import annotations

import re

_LAF = re.compile(r"local laf=\{([^}]*)\}")
_LOCAL_NUMBER = re.compile(r"local (\w+)=(\d+)\b")
_HANDLER = re.compile(r"lah\[(\w+)\]=function")


def _skip_string(source, index):
    quote = source[index]
    i = index + 1
    while i < len(source):
        if source[i] == "\\":
            i += 2
            continue
        if source[i] == quote:
            return i + 1
        i += 1
    return i


_OPENERS = re.compile(r"(function|if|do|repeat)\b")
_CLOSERS = re.compile(r"(end|until)\b")


def _handler_end(source, index):
    """Index just past the ``end`` that closes the handler starting at *index*."""
    depth = 1
    i = index
    while i < len(source):
        character = source[i]
        if character in "\"'":
            i = _skip_string(source, i)
            continue
        if character == "-" and source.startswith("--", i):
            newline = source.find("\n", i)
            i = len(source) if newline < 0 else newline
            continue
        opener = _OPENERS.match(source, i)
        if opener:
            depth += 1
            i = opener.end()
            continue
        closer = _CLOSERS.match(source, i)
        if closer:
            depth -= 1
            i = closer.end()
            if depth == 0:
                return i
            continue
        i += 1
    return len(source)


def opcode_table(source: str) -> dict[int, int | None]:
    """Decoded opcode -> handler id (``None`` for an unused slot)."""
    match = _LAF.search(source)
    if not match:
        return {}
    table = {}
    for index, value in enumerate(match.group(1).split(","), start=1):
        value = value.strip()
        table[index] = int(value) if value.isdigit() else None
    return table


def handler_bodies(source: str) -> dict[int, str]:
    """Handler id -> the exact ``lah[id]=function ... end`` text."""
    numbers = {name: int(value) for name, value in _LOCAL_NUMBER.findall(source)}
    bodies: dict[int, str] = {}
    for match in _HANDLER.finditer(source):
        key = match.group(1)
        handler_id = int(key) if key.isdigit() else numbers.get(key)
        if handler_id is None:
            continue
        end = _handler_end(source, match.end())
        bodies.setdefault(handler_id, source[match.start():end])
    return bodies


def handler_effects(body: str) -> dict[str, int]:
    """Net stack effect of one handler, counted from its own code."""
    core = body.split(" if lal.ip>lal.N then return nil end")[0]
    pops = core.count("ld()") + core.count("lal.sp=lal.sp-1") + len(re.findall(r"lal\.sp=_\w+-1", core))
    pushes = len(re.findall(r"lal\.sp=lal\.sp\+1", core)) + core.count("lc(")
    # `lc(x)` pushes and an explicit `lal.sp=lal.sp+1` never appear together in
    # the same handler, so summing both cannot double count.
    return {"pops": pops, "pushes": pushes}


def opcode_effects(source: str) -> dict[int, dict[str, int]]:
    """Decoded opcode -> stack effect, through the resolved opcode table."""
    table = opcode_table(source)
    bodies = handler_bodies(source)
    effects = {}
    for opcode, handler_id in table.items():
        body = bodies.get(handler_id) if handler_id is not None else None
        if body:
            effects[opcode] = handler_effects(body)
    return effects


def describe(opcode: int, source: str) -> str:
    """Short, evidence-based label for one opcode."""
    table = opcode_table(source)
    bodies = handler_bodies(source)
    body = bodies.get(table.get(opcode) or -1)
    if not body:
        return "unused"
    core = body.split(" if lal.ip>lal.N then return nil end")[0]
    markers = []
    if "lo[" in core:
        markers.append("pool")
    if "laj[" in core:
        markers.append("upvalue")
    if "lau[" in core:
        markers.append("global")
    if "lal.ip=" in core.replace("lal.ip=lal.ip", ""):
        markers.append("branch")
    if "lf(" in core:
        markers.append("builtin")
    if "[lbk]" in core or "[a]" in core:
        markers.append("index")
    effect = handler_effects(body)
    return f"handlers[{table[opcode]}] pops={effect['pops']} pushes={effect['pushes']} {'/'.join(markers) or 'stack'}"
