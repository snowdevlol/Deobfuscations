# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Arena Devs contributors
# Licence scope: see LICENSE at the repository root and BloxFruits/NOTICE.md.

#!/usr/bin/env python3
"""Structural pass over the deobfuscated Blox Fruits build.

Input : BloxFruits.clean.lua       (one function per prototype, one closure per VM state)
Output: BloxFruits.structured.lua

A VM state is a straight line of register moves that ends in a tail call to the
next state.  This pass rebuilds the program's real control flow out of them:

  * a state whose single successor has a single predecessor is inlined after it
  * a two-way branch whose arms reach the same join becomes if / else
  * a back edge to a dominating state becomes a while loop with break
  * anything that cannot be proved safe is left exactly as it was

Statements, their order and the register names are untouched, so behaviour is
identical; only closures and tail calls disappear.
"""

from __future__ import annotations

import os
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_IN = HERE.parent / "BloxFruits.clean.lua"
DEFAULT_OUT = HERE.parent / "BloxFruits.structured.lua"

STATE_HDR = re.compile(r"^  __S\[(\d+)\] = function\(\)$")
JUMP = re.compile(r"^return __S\[(\d+)\]\(\)$")
IF_THEN = re.compile(r"^if (.+) then$")


class Unsupported(Exception):
    pass


# ------------------------------------------------------------------ parse ---
def split_proto(lines):
    decls = []
    i = 1
    while i < len(lines) and lines[i].startswith("  local"):
        decls.append(lines[i])
        i += 1
    states, entry = {}, None
    while i < len(lines):
        m = STATE_HDR.match(lines[i])
        if m:
            sid = m.group(1)
            i += 1
            body = []
            while i < len(lines) and lines[i] != "  end":
                body.append(lines[i][4:] if lines[i].startswith("    ") else lines[i])
                i += 1
            i += 1
            states[sid] = body
            continue
        m = re.match(r"^  return __S\[(\d+)\]\(\)$", lines[i])
        if m:
            entry = m.group(1)
        i += 1
    return decls, states, entry


def parse_items(body, pos=0, indent=0):
    items = []
    while pos < len(body):
        line = body[pos]
        if not line.strip():
            pos += 1
            continue
        lead = len(line) - len(line.lstrip())
        if lead < indent:
            break
        text = line.strip()
        if text in ("end", "else"):
            break
        m = IF_THEN.match(text)
        if m:
            then_items, pos = parse_items(body, pos + 1, lead + 2)
            else_items = []
            if pos < len(body) and body[pos].strip() == "else":
                else_items, pos = parse_items(body, pos + 1, lead + 2)
            if pos < len(body) and body[pos].strip() == "end":
                pos += 1
            items.append(("if", m.group(1), then_items, else_items))
            continue
        items.append(("stmt", text))
        pos += 1
    return items, pos


class Graph:
    def __init__(self):
        self.blocks = {}
        self.n = 0

    def add(self, stmts, term):
        name = "B%d" % self.n
        self.n += 1
        self.blocks[name] = {"stmts": stmts, "term": term}
        return name

    def succ(self, node):
        term = self.blocks[node]["term"]
        if term[0] in ("jump", "goto"):
            return [term[1]]
        if term[0] == "cond":
            return [term[2], term[3]]
        return []

    def preds(self, node):
        return [n for n in self.blocks if node in self.succ(n)]


def lower(items, graph, cont, state_of):
    """Lower an item list into blocks; return the entry block name."""
    stmts = []
    for index, item in enumerate(items):
        if item[0] == "stmt":
            text = item[1]
            m = JUMP.match(text)
            if m:
                target = state_of.get(m.group(1))
                if target is None:
                    raise Unsupported("jump to unknown state %s" % m.group(1))
                return graph.add(stmts, ("jump", target))
            if text.startswith("return"):
                return graph.add(stmts, ("ret", text))
            stmts.append(text)
            continue
        cond, then_items, else_items = item[1], item[2], item[3]
        rest = lower(items[index + 1:], graph, cont, state_of)
        a = lower(then_items, graph, rest, state_of) if then_items else rest
        b = lower(else_items, graph, rest, state_of) if else_items else rest
        return graph.add(stmts, ("cond", cond, a, b))
    if cont is not None:
        return graph.add(stmts, ("goto", cont))
    return graph.add(stmts, ("ret", ""))


# ------------------------------------------------------------- structure ---
def dominators(graph, entry):
    nodes = list(graph.blocks)
    dom = {n: set(nodes) for n in nodes}
    dom[entry] = {entry}
    changed = True
    while changed:
        changed = False
        for n in nodes:
            if n == entry:
                continue
            preds = graph.preds(n)
            inter = None
            for p in preds:
                inter = set(dom[p]) if inter is None else inter & dom[p]
            new = {n} | (inter or set())
            if new != dom[n]:
                dom[n] = new
                changed = True
    return dom


def postdominators(graph, exits):
    nodes = list(graph.blocks)
    pdom = {n: set(nodes) for n in nodes}
    for n in exits:
        pdom[n] = {n}
    changed = True
    while changed:
        changed = False
        for n in nodes:
            if n in exits:
                continue
            succs = [s for s in graph.succ(n) if s in graph.blocks]
            if not succs:
                continue
            inter = None
            for s in succs:
                inter = set(pdom[s]) if inter is None else inter & pdom[s]
            new = {n} | (inter or set())
            if new != pdom[n]:
                pdom[n] = new
                changed = True
    return pdom


class Emitter:
    def __init__(self, graph, dom, pdom):
        self.g = graph
        self.dom = dom
        self.pdom = pdom
        self.out = []
        self.emitted = set()

    def back_edge(self, src, dst):
        return dst in self.dom[src] and dst != src

    def join_of(self, node):
        candidates = self.pdom[node] - {node}
        for c in candidates:
            if all(c in self.pdom[o] for o in candidates):
                return c
        return None

    def region(self, node, indent, stop, loop_header=None, loop_nodes=None):
        """Emit from node until stop.  Returns False when control cannot fall out."""
        pad = "  " * indent
        while node is not None and node != stop:
            if node in self.emitted:
                raise Unsupported("revisit %s" % node)
            self.emitted.add(node)
            block = self.g.blocks[node]
            for stmt in block["stmts"]:
                self.out.append(pad + stmt)
            term = block["term"]

            if term[0] == "ret":
                if term[1]:
                    self.out.append(pad + term[1])
                return False

            if term[0] in ("jump", "goto"):
                nxt = term[1]
                if nxt == stop:
                    return True
                if loop_nodes is not None and nxt not in loop_nodes:
                    self.out.append(pad + "break")
                    return False
                if loop_nodes is not None and nxt == loop_header:
                    self.out.append(pad + "continue")
                    return False
                node = nxt
                continue

            cond, a, b = term[1], term[2], term[3]
            join = self.join_of(node)
            if join is not None and loop_nodes is not None and join not in loop_nodes:
                raise Unsupported("join outside loop")

            self.out.append(pad + "if " + cond + " then")
            falls = []
            for branch, keyword in ((a, "if"), (b, "else")):
                if keyword == "else":
                    self.out.append(pad + "else")
                if loop_nodes is not None and branch not in loop_nodes:
                    self.out.append(pad + "  break")
                    falls.append(False)
                    continue
                if join is not None and branch == join:
                    falls.append(True)
                    continue
                falls.append(self.region(branch, indent + 1, join, loop_header, loop_nodes))
            self.out.append(pad + "end")

            if join is None:
                if any(falls):
                    raise Unsupported("branch without join falls through")
                return False
            if join == stop:
                return True
            node = join
        return True


def expand_paths(graph, entry, max_lines=200000):
    """Emit an acyclic region by walking every path (shared code is duplicated)."""
    out = []
    budget = [0]
    active = set()

    def walk(node, indent, depth):
        if depth > 300:
            raise Unsupported("depth")
        if budget[0] > max_lines:
            raise Unsupported("size")
        if node in active:
            raise Unsupported("cycle")
        active.add(node)
        block = graph.blocks[node]
        pad = "  " * indent
        for stmt in block["stmts"]:
            out.append(pad + stmt)
            budget[0] += 1
        term = block["term"]
        if term[0] == "ret":
            if term[1]:
                out.append(pad + term[1])
        elif term[0] in ("jump", "goto"):
            walk(term[1], indent, depth + 1)
        else:
            cond, a, b = term[1], term[2], term[3]
            out.append(pad + "if " + cond + " then")
            walk(a, indent + 1, depth + 1)
            out.append(pad + "else")
            walk(b, indent + 1, depth + 1)
            out.append(pad + "end")
        active.discard(node)

    walk(entry, 0, 0)
    return out


def loop_info(graph, entry):
    """Map loop header -> (body nodes, unique exit target or None)."""
    dom = dominators(graph, entry)
    headers = {}
    for n in graph.blocks:
        for succ in graph.succ(n):
            if succ in graph.blocks and succ in dom[n] and succ != n:
                body = {m for m in graph.blocks if succ in dom[m]}
                exits = {t for m in body for t in graph.succ(m) if t not in body}
                if len(exits) > 1:
                    continue
                headers[succ] = (body, next(iter(exits)) if exits else None)
    return dom, headers


def structure(graph, entry):
    dom, headers = loop_info(graph, entry)
    exits = [n for n, b in graph.blocks.items() if b["term"][0] == "ret"]
    if not exits:
        raise Unsupported("no exit")
    pdom = postdominators(graph, exits)
    out = []
    emitted = set()

    def back_edge(src, dst):
        return dst in dom[src] and dst != src

    def join_of(node):
        candidates = pdom[node] - {node}
        if not candidates:
            return None
        return max(candidates, key=lambda c: len(pdom[c]))

    def emit_loop(header, indent):
        body, after = headers[header]
        pad = "  " * indent
        out.append(pad + "while true do")
        emit(header, indent + 1, None, header, body)
        out.append(pad + "end")
        return after

    def emit(node, indent, stop, loop_header=None, loop_nodes=None):
        pad = "  " * indent
        while node is not None and node != stop:
            if node in emitted:
                tail = expand_paths(graph, node, max_lines=400)
                for line in tail:
                    out.append(pad + line if line else line)
                return
            if node in headers and node != loop_header and (loop_nodes is None or node in loop_nodes):
                after = emit_loop(node, indent)
                if after is None:
                    return
                if after == stop:
                    return
                node = after
                continue
            emitted.add(node)
            block = graph.blocks[node]
            for stmt in block["stmts"]:
                out.append(pad + stmt)
            term = block["term"]

            if term[0] == "ret":
                if term[1]:
                    out.append(pad + term[1])
                return

            if term[0] in ("jump", "goto"):
                nxt = term[1]
                if nxt == stop:
                    return
                if loop_nodes is not None and nxt not in loop_nodes:
                    out.append(pad + "break")
                    return
                if nxt == loop_header:
                    out.append(pad + "continue")
                    return
                node = nxt
                continue

            cond, a, b = term[1], term[2], term[3]
            join = join_of(node)
            out.append(pad + "if " + cond + " then")
            for branch, keyword in ((a, "if"), (b, "else")):
                if keyword == "else":
                    out.append(pad + "else")
                if loop_nodes is not None and branch not in loop_nodes:
                    out.append(pad + "  break")
                    continue
                if join is not None and branch == join:
                    continue
                emit(branch, indent + 1, join, loop_header, loop_nodes)
            out.append(pad + "end")
            if join is None:
                return
            if join == stop:
                return
            node = join
        return

    emit(entry, 0, None)
    reachable, stack = set(), [entry]
    while stack:
        cur = stack.pop()
        if cur in reachable:
            continue
        reachable.add(cur)
        stack.extend(graph.succ(cur))
    if not reachable <= emitted:
        raise Unsupported("unreached blocks")
    return out


def structure_proto(decls, states, entry):
    graph = Graph()
    state_of = {}
    entries = {}
    for sid in states:
        start = graph.add([], ("goto", None))
        entries[sid] = start
        state_of[sid] = start
    for sid, body in states.items():
        items, _ = parse_items(body, 0, 0)
        first = lower(items, graph, None, state_of)
        graph.blocks[entries[sid]]["term"] = ("goto", first)
    body = structure(graph, entries[entry])
    for line in body:
        if "__S[" in line:
            raise Unsupported("state reference left")
    return body


def _indent(line):
    return len(line) - len(line.lstrip(" "))


def _trim(body):
    while body and not body[0].strip():
        body = body[1:]
    while body and not body[-1].strip():
        body = body[:-1]
    return body


def tidy_conditionals(lines, depth=0):
    """Remove empty if/else arms by inverting the condition (recursive)."""
    out = []
    index = 0
    total = len(lines)
    while index < total:
        line = lines[index]
        stripped = line.strip()
        if not (stripped.startswith("if ") and stripped.endswith(" then")):
            out.append(line)
            index += 1
            continue

        indent = _indent(line)
        cond = stripped[3:-5]

        # locate else / end of this if at the same indentation
        depth = 0
        else_at = None
        end_at = None
        for j in range(index + 1, total):
            text = lines[j].strip()
            level = _indent(lines[j])
            if level == indent:
                if text == "end":
                    end_at = j
                    break
                if text == "else":
                    else_at = j
                    continue
            if text.startswith("if ") and text.endswith(" then"):
                depth += 1
            elif text == "end" and level > indent:
                depth -= 1

        if end_at is None:
            out.append(line)
            index += 1
            continue

        then_body = lines[index + 1:(else_at if else_at is not None else end_at)]
        else_body = lines[else_at + 1:end_at] if else_at is not None else []
        if depth < 24:
            then_body = tidy_conditionals(then_body, depth + 1)
            else_body = tidy_conditionals(else_body, depth + 1)

        has_then = any(l.strip() for l in then_body)
        has_else = any(l.strip() for l in else_body)

        if not has_then and has_else:
            out.append(" " * indent + "if not (" + cond + ") then")
            out.extend(_trim(else_body))
            out.append(" " * indent + "end")
            index = end_at + 1
            continue

        if has_then and not has_else:
            out.append(line)
            out.extend(_trim(then_body))
            out.append(" " * indent + "end")
            index = end_at + 1
            continue

        if not has_then and not has_else:
            index = end_at + 1
            continue

        out.append(line)
        out.extend(_trim(then_body))
        out.append(" " * indent + "else")
        out.extend(_trim(else_body))
        out.append(" " * indent + "end")
        index = end_at + 1
    return out


def inline_literals(lines):
    """Inline a string store into its only later use, then drop the store."""
    out = list(lines)
    index = 0
    removed = 0
    while index < len(out):
        line = out[index]
        m = re.match(r'^(\s*)([A-Za-z_]\w*) = ("(?:[^"\\]|\\.)*")$', line)
        if not m:
            index += 1
            continue
        pad, reg, literal = m.group(1), m.group(2), m.group(3)
        pattern = re.compile(r'(?<![\w.])' + re.escape(reg) + r'(?![\w])')
        hits = []
        for j in range(index + 1, len(out)):
            text = out[j]
            stripped = text.strip()
            if stripped.startswith("local ") or "= function(" in text or stripped.startswith("PROTO["):
                if pattern.search(text):
                    break
                continue
            match = pattern.search(text)
            if match:
                eq = text.find("=")
                if eq != -1 and match.start() < eq:
                    break
                if eq == -1 and re.match(r'^\s*[\w, ]+$', text):
                    break
                hits.append(j)
                if len(hits) > 1:
                    break
        if len(hits) == 1:
            target = hits[0]
            out[target] = pattern.sub(lambda _m: literal, out[target], count=1)
            del out[index]
            removed += 1
            continue
        index += 1
    return out, removed


def process(text, limit=0):
    """Run the structural pass over a whole file and return (text, stats)."""
    lines = text.split("\n")

    first = next(i for i, l in enumerate(lines) if l.startswith("PROTO["))
    prelude = lines[:first]

    protos, cur, tail = [], None, []
    for line in lines[first:]:
        if line.startswith("PROTO["):
            cur = [line]
            protos.append(cur)
            continue
        if cur is None:
            tail.append(line)
            continue
        cur.append(line)
        if line == "end":
            cur = None

    out = list(prelude)
    ok, failed = 0, {}
    for block in protos:
        if block[-1] != "end":
            out.extend(block)
            continue
        decls, states, entry = split_proto(block[:-1] + ["end"])
        pid = re.match(r"PROTO\[(\d+)\]", block[0]).group(1)
        try:
            if limit and ok >= limit:
                raise Unsupported("limit")
            body = structure_proto(decls, states, entry)
            out.append(block[0])
            out.extend(decls)
            out.extend(("  " + l).rstrip() for l in body)
            out.append("end")
            ok += 1
        except Exception as exc:  # noqa: BLE001
            failed[pid] = "%s: %s" % (type(exc).__name__, exc)
            out.extend(block)

    out.extend(tail)
    out = tidy_conditionals(out)
    return "\n".join(out), {"converted": ok, "total": len(protos), "failed": failed}


def main():
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_IN
    dst = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_OUT
    limit = int(os.environ.get("RELOOP_LIMIT", "0"))
    text, stats = process(src.read_text(encoding="utf-8", errors="surrogateescape"), limit)
    dst.write_text(text, encoding="utf-8", errors="surrogateescape")
    print("converted : %d / %d prototypes" % (stats["converted"], stats["total"]))
    print("untouched : %d" % len(stats["failed"]))
    for pid, why in list(stats["failed"].items())[:12]:
        print("   %-9s %s" % (pid, why))
    print("output    : %s" % dst)


if __name__ == "__main__":
    main()
