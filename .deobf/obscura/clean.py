"""Tidy a lifted listing: drop the working comments, rename the machine ids.

The lift is written for reading and verification, so it carries comments
(`-- loop back to ...`, `-- frame: ...`, the name legend) and raw operands
(`U[5914389]`, `closure(53)`). This turns that into something that looks like
Lua you could actually read:

    u1 = {}
    f2 = function_2
    k3[k4] = true
    while true do
        v1 = g5[k6](...)
        if not (v1) then
            break
        end
    end

Nothing is inferred here — it only renames and re-indents what the lift proved.
"""

from __future__ import annotations

import re

KINDS = ("stmt", "jump", "branch", "return")

_IDS = {
    "U": "u",
    "G": "g",
    "K": "k",
}


class Renamer:
    def __init__(self):
        self.tables = {kind: {} for kind in _IDS}
        self.prototypes = {}
        self.unresolved = {}
        self.labels = {}
        self.temps = {}

    def object(self, kind, raw):
        table = self.tables[kind]
        if raw not in table:
            table[raw] = f"{_IDS[kind]}{len(table) + 1}"
        return table[raw]

    def prototype(self, raw):
        if raw not in self.prototypes:
            self.prototypes[raw] = f"function_{len(self.prototypes) + 1}"
        return self.prototypes[raw]

    def unknown(self):
        name = f"unresolved_{len(self.unresolved) + 1}"
        self.unresolved[name] = True
        return name

    def temp(self, raw):
        if raw not in self.temps:
            self.temps[raw] = f"t{len(self.temps) + 1}"
        return self.temps[raw]

    def label(self, raw):
        if raw not in self.labels:
            self.labels[raw] = f"label_{len(self.labels) + 1}"
        return self.labels[raw]

    def line(self, text):
        text = _strip_comment(text)
        text = re.sub(r"\b([UGK])\[(\d+)\]", lambda m: self.object(m.group(1), m.group(2)), text)
        text = re.sub(r"closure\((\d+)\)", lambda m: f"{self.prototype(m.group(1))}()", text)
        text = text.replace("lad", "...")
        text = text.replace("(1 == 1)", "true").replace("(0 == 1)", "false")
        text = re.sub(r"\bt(\d+)\b", lambda m: self.temp(m.group(1)), text)
        text = re.sub(r"goto L(\d+)", lambda m: f"goto {self.label(m.group(1))}", text)
        text = re.sub(r"::L(\d+)::", lambda m: f"::{self.label(m.group(1))}::", text)
        if text.strip() == "?":
            return self.unknown()
        text = re.sub(r"(?<![A-Za-z0-9_?])\?(?!\w)", lambda m: self.unknown(), text)
        return text


def _strip_comment(text):
    """Drop a trailing `--` comment without touching quoted text."""
    quote = None
    for index, character in enumerate(text):
        if quote:
            if character == quote and text[index - 1] != "\\":
                quote = None
        elif character in ("'", '"'):
            quote = character
        elif character == "-" and text.startswith("--", index):
            return text[:index].rstrip()
    return text


INLINE = re.compile(r"^(t\d+) = (.+)$")


def _inline_single_use(lines):
    """`t1 = {` ... `t1[k] = v` becomes one statement when t1 is used once."""
    counts = {}
    for line in lines:
        if INLINE.match(line.strip()):
            continue
        for name in re.findall(r"\bt\d+\b", line):
            counts[name] = counts.get(name, 0) + 1
    result = []
    assignment = {}
    for line in lines:
        match = INLINE.match(line.strip())
        if match and counts.get(match.group(1), 0) == 1:
            assignment[match.group(1)] = match.group(2)
            continue
        for name, value in list(assignment.items()):
            if re.search(rf"\b{name}\b", line):
                line = re.sub(rf"\b{name}\b", value, line)
                del assignment[name]
        result.append(line)
    return result + [f"{name} = {value}" for name, value in assignment.items()]


def clean(lines):
    """Return comment-free, re-indented Lua-ish lines."""
    renamer = Renamer()
    out = []
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.startswith("--"):
            continue
        if stripped == "end" or stripped == "else":
            out.append(stripped)
            continue
        text = renamer.line(stripped)
        if text.startswith("if true then goto "):
            out.append(text[len("if true then "):-len(" end")])
            continue
        if text.startswith("if false then"):
            continue
        out.append(text)
    return _indent(_inline_single_use(out))


def _indent(lines):
    result = []
    depth = 0
    for line in lines:
        if line.startswith(("end", "else")):
            depth = max(0, depth - 1)
            result.append("  " * depth + line)
            if line == "else":
                depth += 1
            continue
        result.append("  " * depth + line)
        if line.endswith(("then", "do")) or line.startswith(("while ", "local function ")):
            depth += 1
    return result


def clean_file(source, target):
    with open(source, encoding="utf-8") as handle:
        text = handle.read()
    result = clean(text.splitlines())
    with open(target, "w", encoding="utf-8") as handle:
        handle.write("\n".join(result) + "\n")
    return len(result)
