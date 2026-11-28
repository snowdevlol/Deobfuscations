"""Readable rendering of a lifted program.

The raw emitter works in machine terms (`U[5914389]`, `K[3259]`, `r49`). This
module keeps the same proven statements but gives every referenced object a short
stable name, groups code into one function per block and indents it, so a human
can read the result:

    local function block3(...)
      u1 = {}
      u2 = f1()
      v4 = k7(u3)
      if not (v5 ~= k9) then goto L31 end
    end

The legend at the top maps each short name back to the raw operand.
"""

from __future__ import annotations

import re

import emit

_TOKEN = re.compile(r"\b(U|G|K)\[(\d+)\]")


class Names:
    def __init__(self):
        self.tables = {"U": {}, "G": {}, "K": {}}
        self.prefix = {"U": "u", "G": "g", "K": "k"}

    def get(self, kind, identifier):
        table = self.tables[kind]
        if identifier not in table:
            table[identifier] = f"{self.prefix[kind]}{len(table) + 1}"
        return table[identifier]

    def rewrite(self, text):
        return _TOKEN.sub(lambda m: self.get(m.group(1), int(m.group(2))), text)

    def legend(self):
        counts = {kind: len(self.tables[kind]) for kind in self.tables}
        return [f"-- named objects: {counts['K']} constants (k1...), "
                f"{counts['U']} upvalues (u1...), {counts['G']} globals (g1...).",
                "-- names are assigned in order of first use; `raw` ids are in the"
                " dump header" if False else
                "-- names are assigned in order of first use, so k1 is the first"
                " constant the code touches."]

    def mapping(self):
        lines = []
        for kind, title in (("K", "constants"), ("U", "upvalues"), ("G", "globals")):
            table = self.tables[kind]
            if table:
                pairs = ", ".join(f"{name}={raw}" for raw, name in list(table.items())[:12])
                more = "" if len(table) <= 12 else f", ... (+{len(table) - 12})"
                lines.append(f"-- {title}: {pairs}{more}")
        return lines


_CONSTANTS = {"(1 == 1)": "true", "(0 == 1)": "false", "(true)": "true", "(false)": "false"}


def _simplify(line):
    for source, target in _CONSTANTS.items():
        line = line.replace(source, target)
    line = line.replace("not (not ", "not (not ")  # keep stable for the rule below
    while "not (not " in line:
        head, _, rest = line.partition("not (not ")
        depth, index = 1, 0
        while index < len(rest) and depth:
            if rest[index] == "(":
                depth += 1
            elif rest[index] == ")":
                depth -= 1
                if depth == 0:
                    break
            index += 1
        inner, tail = rest[:index], rest[index + 1:]
        line = head + inner + tail
    if "not (" in line and "~=" in line:
        line = re.sub(r"not \(([^()]*?) ~= ([^()]*)\)", r"(\1 == \2)", line)
    return line


def _tidy(body_lines):
    out, previous = [], None
    for line in body_lines:
        if line == previous:
            continue
        out.append(_simplify(line))
        previous = line
    # `r<ip>` temporaries become v1..vN in order of appearance
    temporaries = {}
    tidy = []
    for line in out:
        def swap(match):
            key = match.group(1)
            if key not in temporaries:
                temporaries[key] = f"v{len(temporaries) + 1}"
            return temporaries[key]
        tidy.append(re.sub(r"\br(\d+)\b", swap, line))
    return tidy


def render(report, opcode_table, handler_bodies, effects, limit=None):
    names = Names()
    blocks = []
    for index, block in enumerate(report.blocks):
        if limit is not None and index >= limit:
            break
        body = emit.emit_block(block, opcode_table, handler_bodies, effects, label=f"block{index}")
        lines = body.splitlines()[1:]
        blocks.append((index, len(block["_instructions"]), _tidy(lines)))
    rendered = []
    for index, count, lines in blocks:
        finished = [names.rewrite(line) for line in lines]
        rendered.append((index, count, finished))
    header = ["-- Intermediate listing, lifted with wYnFuscate Deobfuscator (static).",
              "-- One function per decoded block. Statement order, and the operation each",
              "-- statement performs, come from the handler bodies; *which stack slot feeds",
              "-- which operand* is only exact for single-effect handlers, so treat this as",
              "-- an IL listing, not as runnable Lua.",
              "--"]
    header += names.legend()
    header += names.mapping()
    header.append("--")
    out = list(header)
    for index, count, lines in rendered:
        out.append("")
        out.append(f"-- block {index}: {count} instructions")
        out.append(f"local function block{index}(...)")
        loops = any(line.startswith("goto L") for line in lines) and any(
            line.startswith("::L") for line in lines)
        if loops:
            out.append("  while true do")
            out.extend("    " + line for line in lines)
            out.append("    break")
            out.append("  end")
        else:
            out.extend("  " + line for line in lines)
        out.append("end")
    return "\n".join(out) + "\n"
