"""Verified opcode semantics for Obscura builds.

Every entry is anchored to structure that was read out of the handler body for
*this* build, and the anchor is re-checked before it is used. A handler whose
body does not contain its anchor is reported as unresolved — it keeps its number
instead of being guessed.
"""

from __future__ import annotations

# opcode -> (kind, pops, pushes, anchor that must appear in the handler body)
SEMANTICS = {
    100: ("loadk", 0, 1, "lh(a,ip);lc(v)"),
    73: ("getk", 0, 1, "lh(a,ip)"),
    52: ("gettable", 2, 1, "local v=lbj[lbk]"),
    23: ("settable", 3, 0, "lbj[lbk]=lbl"),
    45: ("getglobal", 0, 1, "lau[a+1]"),
    48: ("setupval", 1, 0, "lbo[1]=v"),
    65: ("push_nil", 0, 1, "(lae)lal.sp=lal.sp+1"),
    74: ("push_bool", 0, 1, "(a==1)"),
    22: ("newtable", 0, 1, "({})"),
    13: ("newtable", 0, 1, "({})"),
    15: ("pop_n", 0, 0, "for _=1,a do ld()end"),
    27: ("pop_n", 0, 0, "for _=1,a do ld()end"),
    57: ("newupval", 0, 0, "laj[a]={}"),
    32: ("closure", 0, 1, "lap[a+1]"),
    59: ("jump", 0, 0, "lal.ip=a+1"),
    53: ("call", 0, 0, "law[i]=v"),
}


def resolve(opcode_table, handler_bodies):
    """Return {opcode: (kind, pops, pushes)} for anchors that still hold."""
    out, dropped = {}, []
    for opcode, handler in opcode_table.items():
        if handler is None:
            continue
        entry = SEMANTICS.get(opcode)
        if entry is None:
            continue
        kind, pops, pushes, anchor = entry
        body = handler_bodies.get(handler, "")
        if anchor in body:
            out[opcode] = (kind, pops, pushes)
        else:
            dropped.append(opcode)
    return out, dropped
