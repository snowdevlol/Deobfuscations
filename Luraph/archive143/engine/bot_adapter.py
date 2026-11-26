#!/usr/bin/env python3
"""Bounded bridge for the uploaded v14.3 research scripts; never runs Lua.

Only a single-prototype shape can be rendered; all other shapes fail closed.
The fixed opcode table and generated control flow are unverified hypotheses.
"""
import os
import sys
from luraph_decoder import decode_from_source
from proto_deserializer import Deserializer
from cfg_builder import build_basic_blocks, build_cfg
from structure_cfg import build_preds, compute_dominators, emit_nested


def main():
    if len(sys.argv) != 3:
        return 2
    data = decode_from_source(sys.argv[1])
    if not data or len(data) > 4 * 1024 * 1024:
        return 2
    decoder = Deserializer(data)
    decoder.read_constant_pool()
    # No proven root selection or nested-closure reconstruction is available.
    if decoder.read_upvalue_section() != 1:
        return 2
    proto = decoder.read_proto()
    decoder.apply_patches()
    if not 1 <= len(proto['opcodes']) <= 500:
        return 2
    blocks = build_basic_blocks(proto)
    if not 1 <= len(blocks) <= 500:
        return 2
    edges = build_cfg(proto, blocks)
    dom, reachable = compute_dominators(len(blocks), build_preds(len(blocks), edges), entry=0)
    out = []
    emit_nested(proto, blocks, edges, dom, reachable, 0, 1, out, set())
    text = '\n'.join(out)
    # Refuse known undecoded mnemonics and deliberately incomplete branches.
    if not text or any(marker in text for marker in ('UNKNOWN_', '-- insn ', '-- unresolved', '-- multiple loop exits')):
        return 2
    result = '-- Experimental 14.3 single-prototype candidate; behavior and completeness unverified.\nreturn function(...)\n' + text + '\nend\n'
    if len(result.encode('utf-8')) > 4 * 1024 * 1024:
        return 2
    with open(sys.argv[2], 'x', encoding='utf-8') as f:
        f.write(result)
    print('LURAPH_RESULT_KIND=devirt', file=sys.stderr)
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (ValueError, IndexError, OverflowError, RecursionError, OSError):
        sys.exit(2)
