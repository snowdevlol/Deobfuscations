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
    101: ("binop", 2, 1, "local r=lf(a,x,y)"),
    51: ("pop_n", 0, 0, "for _=1,a do ld()end"),
    105: ("getupval", 0, 1, "local lbo=laj[a];local v=lbo and lbo[1]"),
    2: ("getupval", 0, 1, "local lbo=laj[a];local v=lbo and lbo[1]"),
    72: ("getupval", 0, 1, "local lbo=laj[a];local v=lbo and lbo[1]"),
    99: ("swap", 2, 2, "local x=lak[p];lak[p]=lak[p-1];lak[p-1]=x"),
    42: ("return_n", 0, 0, "lal.ret=lbm"),
    60: ("drain", 0, 0, "return lah[laf[_dop]]"),
    90: ("drain", 0, 0, "return lah[laf[_dop]]"),
    36: ("drain", 0, 0, "return lah[laf[_dop]]"),
    4: ("setupval", 1, 0, "local v=ld();if lae==v then v=nil end"),
    49: ("newtable", 0, 1, "lc({})"),
    68: ("test_jump", 1, 0, "if not v then lal.ip=a+1"),
    67: ("getk", 0, 1, "lo[lh(a,ip)]"),
    30: ("settable_keep", 2, 0, "lbi[lbk]=lbl"),
    84: ("getk", 0, 1, "lo[lh(a,ip)]"),
    47: ("gettable", 2, 1, "local lbj=ld()"),
    16: ("gettable", 2, 1, "local v=lbj[lbk];lc(v)"),
    18: ("gettable", 2, 1, "local lbk=ld();local lbj=ld()if lbk~=lae"),
    89: ("getk", 0, 1, "local _wc"),
    98: ("getupval_b", 0, 1, "local lf11bc=laj[b]"),
    102: ("push_var", 0, 1, "lc(lad)"),
    108: ("test_jump_peek", 0, 0, "local v=lak[lal.sp]"),
    41: ("getglobal", 0, 1, "local lbo=lau[a+1];local v=lbo and lbo[1];lc(v)"),
    43: ("getglobal", 0, 1, "local lbo=lau[a+1];local v=lbo and lbo[1];local _bkh"),
    28: ("getglobal", 0, 1, "local lbo=lau[a+1];local v=lbo and lbo[1];lal.sp=lal.sp+1"),
    75: ("getglobal", 0, 1, "local lbo=lau[a+1];local v=lbo and lbo[1];lc(v)"),
    17: ("dup", 1, 2, "(lak[lal.sp])lal.sp=lal.sp+1"),
    79: ("dup", 1, 2, "(lak[lal.sp])lal.sp=lal.sp+1"),
    95: ("dup", 1, 2, "(lak[lal.sp])lal.sp=lal.sp+1"),
    10: ("dup", 1, 2, "(lak[lal.sp])lal.sp=lal.sp+1"),
    40: ("dup", 1, 2, "lc(lak[lal.sp])"),
    11: ("unop", 1, 1, "local r=lg(a,x)"),
    55: ("test_jump_peek_true", 0, 0, "if v then lal.ip=a+1"),
    50: ("setk", 1, 0, "local v=ld();lo"),
    39: ("setglobal", 1, 0, "if lbo then lbo[1]=v end"),
    24: ("return_n", 0, 0, "lal.ret=lbm"),
    6: ("swap", 2, 2, "local lf10bx=lak[lf10bp]"),
    93: ("pop_n_nil", 0, 1, "for lf1ai=1,a do ld()end lc(lae)"),
    58: ("call_frame", 0, 1, "local lbq=lbn.n-1"),
    31: ("upval_pair", 0, 2, "local lf0bc=laj[b]"),
    1: ("frame_collect", 0, 0, "local lbn=le()"),
    92: ("global_table", 0, 2, "local _flt2=({})"),
    46: ("upval_nil", 0, 2, "local _obt2=(lae)"),
    86: ("upval_table", 0, 2, "local _vxj1=({})"),
    88: ("upval_dup", 0, 2, "lc(lak[lal.sp])"),
    103: ("global_dup", 0, 2, "local lf6ac=lau[a+1]"),
    44: ("call_checked", 3, 1, "if lbg[1]==nil then ld();ld();ld()"),
    85: ("fornum_init", 3, 0, "laq[b]={lbb,lbc}"),
    61: ("fornum_step", 0, 0, "local lbd=laq[b]"),
    107: ("upval_pair_binop", 2, 3, "local lq0bc=laj[b]"),
    83: ("append_frame", 0, 0, "lbi[base+i]=v"),
    7: ("push_return", 0, 1, "lar and lar[1]"),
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
