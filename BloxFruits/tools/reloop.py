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


def expand_paths(graph, entry):
    """Emit an acyclic graph by walking every path (shared code is duplicated)."""
    out = []
    budget = [0]

    def walk(node, indent, depth):
        if depth > 400:
            raise Unsupported("depth")
        if budget[0] > 200000:
            raise Unsupported("size")
        block = graph.blocks[node]
        pad = "  " * indent
        for stmt in block["stmts"]:
            out.append(pad + stmt)
            budget[0] += 1
        term = block["term"]
        if term[0] == "ret":
            if term[1]:
                out.append(pad + term[1])
            return
        if term[0] in ("jump", "goto"):
            walk(term[1], indent, depth + 1)
            return
        cond, a, b = term[1], term[2], term[3]
        out.append(pad + "if " + cond + " then")
        walk(a, indent + 1, depth + 1)
        out.append(pad + "else")
        walk(b, indent + 1, depth + 1)
        out.append(pad + "end")

    walk(entry, 0, 0)
    return out


def structure(graph, entry):
    dom = dominators(graph, entry)
    exits = [n for n, b in graph.blocks.items() if b["term"][0] == "ret"]
    if not exits:
        raise Unsupported("no exit")
    pdom = postdominators(graph, exits)

    back = []
    for n in graph.blocks:
        for s in graph.succ(n):
            if s in graph.blocks and s in dom[n] and s != n:
                back.append((n, s))
    if not back and False:
        return expand_paths(graph, entry)
    headers = {s for _, s in back}
    if len(headers) > 1:
        raise Unsupported("nested loops")
    if graph.preds(entry):
        raise Unsupported("entry has predecessors")

    em = Emitter(graph, dom, pdom)

    if headers:
        header = headers.pop()
        loop_nodes = {n for n in graph.blocks if header in dom[n]}
        pre = []
        node = entry
        while node != header:
            if node in em.emitted:
                raise Unsupported("pre loop revisit")
            em.emitted.add(node)
            block = graph.blocks[node]
            for stmt in block["stmts"]:
                em.out.append(stmt)
            term = block["term"]
            if term[0] not in ("jump", "goto"):
                raise Unsupported("branch before loop")
            node = term[1]
        em.out.append("while true do")
        em.emitted.add(header)
        em.region(header, 1, None, header, loop_nodes)
        em.out.append("end")
        after = [s for n in loop_nodes for s in graph.succ(n) if s not in loop_nodes]
        after = [a for a in after if a in graph.blocks]
        if after:
            target = after[0]
            if len(set(after)) != 1:
                raise Unsupported("multiple loop exits")
            em.region(target, 0, None)
    else:
        em.region(entry, 0, None)

    if len(em.emitted) != len(graph.blocks):
        raise Unsupported("unreached blocks")
    return em.out


def structure_proto(decls, states, entry):
    graph = Graph()
    state_of = {}
    entries = {}
    for sid in states:
        start = graph.add([], ("goto", None))
        entries[sid] = start
        state_of[sid] = start
    # second pass: lower bodies now that every state has a block
    for sid, body in states.items():
        items, _ = parse_items(body, 0, 0)
        first = lower(items, graph, None, state_of)
        graph.blocks[entries[sid]]["term"] = ("goto", first)
    body = structure(graph, entries[entry])
    for line in body:
        if "__S[" in line:
            raise Unsupported("state reference left")
    return body


def main():
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_IN
    dst = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_OUT
    lines = src.read_text(encoding="utf-8", errors="surrogateescape").split("\n")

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

    limit = int(os.environ.get("RELOOP_LIMIT", "0"))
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
    dst.write_text("\n".join(out), encoding="utf-8", errors="surrogateescape")
    print("converted : %d / %d prototypes" % (ok, len(protos)))
    print("untouched : %d" % len(failed))
    for pid, why in list(failed.items())[:12]:
        print("   %-9s %s" % (pid, why))
    print("output    : %s" % dst)


if __name__ == "__main__":
    main()
