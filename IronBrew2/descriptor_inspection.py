# SPDX-License-Identifier: AGPL-3.0-only
"""Bounded, heuristic inspection of the descriptor-encoded IB2 VM family.

This is not source recovery or proof of provenance. The input is parsed, never
executed. Unknown layouts and unsafe counts are rejected. In particular, this
profile is NOT accepted by the existing source lifter.
"""
from __future__ import annotations

import base64
from image import A, InvalidImage, Reader, parse_source, candidate_literal, MAX_DEPTH
from profile_inference import (assignment, local_value, name, number, call, index,
                               unparen, find_reader, function_decls, classify_type_loop)

FORMAT = 'descriptor-v1-inspection'

# Reference to the descriptor instruction block from the public DefCon42
# generator; this is an AST shape, not executable input or an opcode table.
_INSTRUCTION = b'''for I=1,Word() do
 local D=Byte()
 if Bit(D,1,1)==0 then
  local T=Bit(D,2,3)
  local M=Bit(D,4,6)
  local Inst={Half(),Half(),nil,nil}
  if T==0 then Inst[3]=Half(); Inst[4]=Half()
  elseif T==1 then Inst[3]=Word()
  elseif T==2 then Inst[3]=Word()-(2^16)
  elseif T==3 then Inst[3]=Word()-(2^16); Inst[4]=Half() end
  if Bit(M,1,1)==1 then Inst[2]=Consts[Inst[2]] end
  if Bit(M,2,2)==1 then Inst[3]=Consts[Inst[3]] end
  if Bit(M,3,3)==1 then Inst[4]=Consts[Inst[4]] end
  Instrs[I]=Inst
 end
end'''


def infer_descriptor_profile(source: bytes):
    block = parse_source(source)
    imagevar, _ = candidate_literal(block)
    reader_index, byte, word, xor, key, reader_image = find_reader(block.stmts)
    if imagevar != reader_image:
        raise InvalidImage('reader not connected to the image candidate')
    candidates = []
    for i, nm, fn in function_decls(block.stmts):
        body = fn.body.stmts
        if i <= reader_index or fn.params or fn.is_vararg or len(body) < 9:
            continue
        parts = [local_value(s) for s in body[:4]]
        if not all(k for k, _ in parts) or not all(isinstance(v, A.Table) for _, v in parts):
            continue
        instr, funcs, lines, chunk = (p[0] for p in parts)
        table = parts[3][1]
        if (table.hash_items or len(table.array_items) != 4
                or not name(table.array_items[0], instr) or not name(table.array_items[1], funcs)
                or not isinstance(table.array_items[2], A.Nil) or not name(table.array_items[3], lines)):
            continue
        if not isinstance(body[-1], A.Return) or len(body[-1].values) != 1 or not name(body[-1].values[0], chunk):
            continue
        candidates.append((i, nm, fn, instr, funcs, lines, chunk))
    if len(candidates) != 1:
        raise InvalidImage('expected one descriptor deserializer candidate')
    des_index, des, fn, instr, funcs, lines, chunk = candidates[0]
    floats, strings = [], []
    for i, nm, f in function_decls(block.stmts):
        if not reader_index < i < des_index:
            continue
        nums = {n.value for n in A.walk(f.body) if isinstance(n, A.Number)}
        if not f.params and {1023, 2047, 52}.issubset(nums):
            floats.append(nm)
        elif len(f.params) == 1 and any(isinstance(n, A.Call) and call(n, xor, 2)
              and number(n.args[1], key) for n in A.walk(f.body)):
            strings.append(nm)
    if len(floats) != 1 or len(strings) != 1:
        raise InvalidImage('ambiguous descriptor float or string reader')
    body = fn.body.stmts
    count, count_call = local_value(body[4])
    consts, table = local_value(body[5])
    if not (count and call(count_call, word, 0) and consts and isinstance(table, A.Table)
            and isinstance(body[6], A.NumericFor) and name(body[6].stop, count)):
        raise InvalidImage('unsupported descriptor constant table')
    mapping = classify_type_loop(body[6], byte, floats[0], strings[0])
    if mapping is None:
        raise InvalidImage('unrecognized descriptor constant tags')
    # The instruction template needs names of the 16-bit reader and bit helper.
    # Infer these from the block, then verify its complete AST against the
    # upstream skeleton. Other helpers remain heuristically identified only.
    from source_candidate import _match
    template = parse_source(_INSTRUCTION).stmts[0]
    steps, half_name, bit_name = [], None, None
    for st in body[7:-1]:
        t, v = assignment(st)
        if index(t, chunk, 3) and call(v, byte, 0):
            steps.append('ParameterCount'); continue
        if not isinstance(st, A.NumericFor) or not call(st.stop, word, 0):
            raise InvalidImage('unsupported descriptor chunk statement')
        loop = st.body.stmts
        if len(loop) == 1:
            t, v = assignment(loop[0])
            if index(t, funcs) and call(v, des, 0):
                # Require the zero-based prototype index used by the VM.
                k = unparen(t.key)
                if not (isinstance(k, A.BinOp) and k.op == '-' and name(k.left, st.var) and number(k.right, 1)):
                    raise InvalidImage('unsupported descriptor prototype index')
                steps.append('Functions'); continue
            if index(t, lines) and call(v, word, 0) and name(t.key, st.var):
                steps.append('LineInfo'); continue
        if len(loop) != 2 or not isinstance(loop[1], A.If):
            raise InvalidImage('unsupported descriptor instruction loop')
        cond = unparen(loop[1].branches[0][0]) if loop[1].branches else None
        bitcall = unparen(cond.left) if isinstance(cond, A.BinOp) else None
        if not (isinstance(bitcall, A.Call) and name(bitcall.func) and loop[1].branches):
            raise InvalidImage('unsupported descriptor bit helper')
        inner = loop[1].branches[0][1].stmts
        init = local_value(inner[2])[1] if len(inner) >= 3 else None
        if not (isinstance(init, A.Table) and len(init.array_items) == 4
                and call(init.array_items[0], argc=0) and call(init.array_items[1], argc=0)
                and init.array_items[0].func.name == init.array_items[1].func.name):
            raise InvalidImage('unsupported descriptor operand reader')
        half_name, bit_name = init.array_items[0].func.name, bitcall.func.name
        roles = {'Word': word, 'Byte': byte, 'Bit': bit_name, 'Half': half_name,
                 'Consts': consts, 'Instrs': instr}
        if not _match(template, st, roles, set()):
            raise InvalidImage('unsupported descriptor instruction shape')
        steps.append('Instructions')
    if len(steps) != len(set(steps)) or not {'ParameterCount', 'Functions', 'Instructions'}.issubset(steps):
        raise InvalidImage('missing or duplicate descriptor chunk steps')
    return {'format': FORMAT, 'primary_xor_key': key, 'chunk_steps': steps,
            'constant_mapping': mapping, 'preserve_line_info': 'LineInfo' in steps}


class DescriptorReader(Reader):
    def __init__(self, image, profile):
        # Initialize generic bounded reader without assuming the 2.7 packed
        # instruction profile or mutating the caller's profile.
        if not isinstance(image, bytes) or len(image) > 4 * 1024 * 1024 or not isinstance(profile, dict):
            raise InvalidImage('invalid descriptor image or profile')
        steps, mapping, key = profile.get('chunk_steps'), profile.get('constant_mapping'), profile.get('primary_xor_key')
        allowed = {'ParameterCount', 'Functions', 'Instructions', 'LineInfo'}
        if (profile.get('format') != FORMAT or not isinstance(steps, list)
                or any(not isinstance(x, str) for x in steps) or len(steps) != len(set(steps))
                or set(steps) - allowed or not {'ParameterCount', 'Functions', 'Instructions'}.issubset(steps)
                or type(profile.get('preserve_line_info')) is not bool
                or profile['preserve_line_info'] != ('LineInfo' in steps)
                or not isinstance(mapping, list) or len(mapping) != 4 or any(type(x) is not int for x in mapping)
                or sorted(mapping) != [0, 1, 2, 3] or type(key) is not int or not 0 <= key <= 255):
            raise InvalidImage('invalid descriptor profile')
        self.image, self.pos, self.items = image, 0, 0
        self.steps, self.mapping, self.key = steps, mapping, key

    def u16(self):
        return int.from_bytes(self.read(2), 'little')

    def chunk(self, depth=0):
        if depth > MAX_DEPTH:
            raise InvalidImage('prototype nesting limit exceeded')
        chunk = {'parameters': None, 'constants': [], 'instructions': [], 'functions': []}
        # Constants precede randomized chunk steps in this family.
        for _ in range(self.count()):
            tag = self.u8()
            if tag == self.mapping[0]:
                value = {'kind': 'nil'}
            elif tag == self.mapping[1]:
                value = {'kind': 'boolean', 'value': self.u8() != 0}
            elif tag == self.mapping[2]:
                value = {'kind': 'number', 'little_endian_hex': self.read(8).hex()}
            elif tag == self.mapping[3]:
                value = {'kind': 'string', 'base64': base64.b64encode(self.read(self.u32())).decode('ascii')}
            else:
                raise InvalidImage('invalid descriptor constant tag')
            chunk['constants'].append(value)
        for step in self.steps:
            if step == 'ParameterCount':
                chunk['parameters'] = self.u8()
            elif step == 'Functions':
                chunk['functions'] = [self.chunk(depth + 1) for _ in range(self.count())]
            elif step == 'LineInfo':
                chunk['lines'] = [self.u32() for _ in range(self.count())]
            elif step == 'Instructions':
                for _ in range(self.count()):
                    descriptor = self.u8()
                    if descriptor & 0xc0:
                        raise InvalidImage('unsupported descriptor bits')
                    if descriptor & 1:
                        chunk['instructions'].append({'data': True, 'descriptor': descriptor})
                        continue
                    typ, mask = (descriptor >> 1) & 3, (descriptor >> 3) & 7
                    opcode, a = self.u16(), self.u16()
                    b = self.u16() if typ == 0 else self.u32()
                    c = self.u16() if typ in (0, 3) else None
                    if typ in (2, 3): b -= 65536
                    # Keep raw indices and mask; do not claim these words are
                    # executed or resolve dynamic handler semantics.
                    chunk['instructions'].append({'type': typ, 'virtual_opcode': opcode, 'a': a,
                                                  'b': b, 'c': c, 'constant_mask': mask})
        return chunk


def decode_descriptor(image, profile):
    reader = DescriptorReader(image, profile)
    chunk = reader.chunk()
    if reader.pos != len(image):
        raise InvalidImage('trailing descriptor image data or wrong profile')
    return chunk
