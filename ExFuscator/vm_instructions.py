"""Bounded inverse of the inspected ExVM instruction serialization.

Decoded records are not source; checksums do not establish authenticity,
reachability, or preserve effects of runtime guards.
"""
from dataclasses import dataclass
from itertools import permutations
from luaparser import astnodes as N
from exfuscator import _parse, _walk, Unsupported, MAX_INPUT
from discover import _constant_environment, _match, _number, discover_transport
from exvm_transport import MOD31, MASK32
from transport import InvalidData
from vm_decode import Reader, recover_vault, ENV_FOLD
from vm_constants import _parameters, _pool, _prototype
from wrapper_evidence import analyze_wrapper
from guarded_handler import guarded_copy_observations

_P = '''local k=mix(key,C_I)
local q={} for v=1,214 do q[v]=v end
local state=k
for v=214,2,-1 do state=step(state) local j=1+state%v q[v],q[j]=q[j],q[v] end
local inv={} for v=1,214 do inv[q[v]]=v end'''
_F = '''local order=mix(key,C_ORDER)%6
local isa=0
if C_ENABLED==1 then isa=mix(key,C_ISA)%2 end'''
_C = '''local order={}
local state=mix(key,C_SHUFFLE)
for i=1,count do order[i]=i end
for i=count,2,-1 do state=step(state) local j=1+state%i order[i],order[j]=order[j],order[i] end'''
_V = '''local v=(key*C_INC+C_VEIL+env)%2147483647
if v<1 then v=v+2147483646 end
local pre=pretable[id] or 0
for a=1,pre do
 local la=3+step(mix(key,C_V1+a))%246
 local lb=2+step(mix(key,C_V2+a))%2147483644
 v=(v*la+lb)%2147483647
 if v<1 then v=v+2147483646 end
end'''
_B = '''key2=(key+keys[1]*C_SB+C_SC)%2147483647'''



OP_NAMES = ("MOVE LOADNIL LOADTRUE LOADFALSE LOADINT LOADK GETGLOBAL SETGLOBAL GETUPVAL SETUPVAL "
            "GETT GETT_K SETT SETT_K NEWTABLE SETLIST SELF CONCAT ADD SUB MUL DIV MOD POW "
            "ADDK SUBK MULK DIVK MODK POWK UNM NOT LEN JMP IFEQ IFNE IFLT IFLE IFGT IFGE "
            "JIFF JIFT IFEK IFNK FLEQ FLNE FLLT FLLE FLGT FLGE CALL CALLM TAILCALL RET RETM "
            "VARARG VARARG1 SPILL CLOSURE CLOSE FORPREP FORLOOP TFOR DISPATCH GETGF SCALL RETK "
            "MCALL GCALL MTAIL GTAIL KRET CRET SCT CRTM TSETK TGET2 KARITH MVSETK RSUBK RDIVK "
            "RPOWK ADDI SUBI MULI IFLTK IFLEK IFGTK IFGEK IFKLT IFKLE IFKGT IFKGE CALL1 CALL2 "
            "CALL3 RET0 RET1 GETTK GETTRK SETTRK NEWTAB_LIST LOAD2K MOVE2 CONCAT2 CONCAT3 CONCATK "
            "GETT_I SETT_I FORPREP1 FORLOOP1 STATEJMP TGETC TADDK").split()

_JUMPS = set(range(33, 50)) | {60, 61, 62, 109, 110} | set(range(85, 93))


@dataclass(frozen=True)
class Instruction:
    pc: int
    canonical: int
    opid: int
    a: int
    b: int
    c: int
    s: int
    k: int
    jump_target: int | None


@dataclass(frozen=True)
class DecodedPrototype:
    header: tuple
    upvalues: tuple
    constants: tuple
    children: tuple
    instructions: tuple[Instruction, ...]
    flat: tuple


@dataclass(frozen=True)
class Program:
    transport: object
    vault: object
    pool: tuple
    prototypes: tuple[DecodedPrototype, ...]
    decoy_writes: tuple = ()
    wrapper_evidence: object = None
    guarded_handler_evidence: object = None


def _decoy_write_candidates(tree, opcodes):
    """Find a narrow syntactic write in uniquely keyed handler-like tables.

    The keyed function is only a candidate: dispatch binding, guards, local
    rebinding, conditional effects and the remainder of the body are not
    established. No part of the observed handler is executed or substituted.
    """
    entries = {e.randomized_id: e for e in opcodes.entries if e.canonical >= 114}
    found = {}
    for field in _walk(tree):
        if not (isinstance(field, N.Field) and isinstance(field.key, N.Number)
                and isinstance(field.key.n, int) and field.key.n in entries
                and isinstance(field.value, N.AnonymousFunction)):
            continue
        opid, fn = field.key.n, field.value
        if len(fn.args) != 5 or any(not isinstance(x, N.Name) for x in fn.args):
            continue
        names = [x.id for x in fn.args]
        if len(set(names)) != 5: continue
        # An ambiguous numeric key is never assigned a candidate, even when
        # one of its bodies happens to match our narrow expression grammar.
        found.setdefault(opid, []).append(fn)
    result = []
    for opid, funcs in found.items():
        if len(funcs) != 1: continue
        fn = funcs[0]
        _, regs, mapping, instruction, pc = (arg.id for arg in fn.args)
        statements = [x for x in fn.body.body if not isinstance(x, N.SemiColon)]
        if not statements or not isinstance(statements[-1], N.Return): continue
        ret = statements[-1].values
        if len(ret) != 1 or not isinstance(ret[0], N.Name) or ret[0].id != pc: continue
        entry = entries[opid]
        slot_to_operand = {slot: operand for slot, operand in zip(entry.slots[:3], 'abc')}
        def reg_operand(node):
            # r[m[ins[slot]]], where slot is one of the A/B/C operands.
            if not isinstance(node, N.Index) or not isinstance(node.value, N.Name) or node.value.id != regs: return None
            index = node.idx
            if not isinstance(index, N.Index) or not isinstance(index.value, N.Name) or index.value.id != mapping: return None
            index = index.idx
            if not isinstance(index, N.Index) or not isinstance(index.value, N.Name) or index.value.id != instruction: return None
            if not isinstance(index.idx, N.Number) or not isinstance(index.idx.n, int): return None
            return slot_to_operand.get(index.idx.n)
        writes = []
        for stmt in statements[:-1]:
            if not isinstance(stmt, N.Assign) or len(stmt.targets) != 1 or len(stmt.values) != 1: continue
            dst = reg_operand(stmt.targets[0])
            value = stmt.values[0]
            kind = 'copy'
            if isinstance(value, N.ULNotOp): kind, value = 'not', value.operand
            if isinstance(value, N.Nil):
                kind, src = 'nil', ''
            else:
                src = reg_operand(value)
            if dst is not None and src is not None:
                writes.append((kind, dst, src))
        if len(writes) == 1:
            result.append((opid, *writes[0]))
    return tuple(sorted(result))


def _extract(tree, transport, sc, sb):
    blocks = [x for x in _walk(tree) if isinstance(x, N.Block)]
    constants = {}
    for block in blocks:
        for name, value in _constant_environment(block.body).items():
            if name not in constants:
                constants[name] = value
            elif constants[name] != value:
                constants[name] = None
    patterns = [_parse(p).body.body for p in (_P, _F, _C, _V, _B)]
    matches = [[] for _ in patterns]
    for block in blocks:
        st = [x for x in block.body if not isinstance(x, N.SemiColon)]
        for p, (pattern, results) in enumerate(zip(patterns, matches)):
            for i in range(len(st) - len(pattern) + 1):
                if not isinstance(st[i], N.LocalAssign if p != 4 else N.Assign):
                    continue
                names, reverse, params = {}, {}, {}
                if not _match(pattern, st[i:i + len(pattern)], names, reverse, constants, params):
                    continue
                if ('mix' in names and names['mix'] != transport.mixer) or ('step' in names and names['step'] != transport.generator):
                    continue
                results.append((block, i, names, params))
    possibilities = []
    for flag in matches[1]:
        for code in matches[2]:
            for veil in matches[3]:
                ps = [p for p in matches[0] if p[0] is flag[0] and p[1] < flag[1] and p[2]['key'] == flag[2]['key']]
                if not (len(ps) == 3 and code[0] is flag[0] and veil[0] is flag[0]
                        and code[2]['key'] == flag[2]['key'] == veil[2]['key']
                        and veil[3]['C_INC'] == transport.build.mix_increment):
                    continue
                bs = []
                for node in _walk(flag[0]):
                    if not isinstance(node, N.If) or node.orelse is not None:
                        continue
                    if not isinstance(node.test, N.EqToOp):
                        continue
                    enabled, one = _number(node.test.left, constants), _number(node.test.right, constants)
                    if enabled not in (0, 1) or one != 1:
                        continue
                    for b in matches[4]:
                        if (b[0] is node.body and b[1] == 0 and b[2]['key'] == flag[2]['key']
                                and b[3]['C_SC'] == sc and b[3]['C_SB'] == sb):
                            bs.append(enabled)
                if len(bs) != 1:
                    continue
                fp, cp, vp = flag[3], code[3], veil[3]
                if fp['C_ENABLED'] not in (0, 1):
                    continue
                possibilities.append((tuple(p[3]['C_I'] for p in ps), fp['C_ORDER'], fp['C_ENABLED'],
                                      fp['C_ISA'], cp['C_SHUFFLE'], vp['C_VEIL'], vp['C_V1'], vp['C_V2'], bs[0]))
    if len(set(possibilities)) != 1:
        raise Unsupported('UNRESOLVED: instruction parameters')
    return possibilities[0]


def _shuffle(key, n, build):
    values = list(range(n + 1))
    state = key
    for i in range(n, 1, -1):
        state = build.step(state)
        j = 1 + state % i
        values[i], values[j] = values[j], values[i]
    return values


def _mask(build, key, index):
    a = build.step(build.mix(key, index))
    b = build.step(a)
    return a.to_bytes(4, 'little') + b.to_bytes(4, 'little'), build.step(b)


def _decode(proto, parsed, transport, params, sc, sb):
    build = transport.build
    (iks, order_index, isa_enabled, isa_index, shuffle_index, veil_k, v1, v2, layer) = params
    key, ni, nf = proto.key, parsed.header[7], parsed.header[8]
    r = Reader(proto.data)
    r.pos = parsed.code_offset
    rawlens = r.take((ni + 1) // 2)
    lens = [(rawlens[i // 2] >> (4 * (i % 2))) & 15 for i in range(ni)]
    if any(length < 2 or length > 8 for length in lens):
        raise InvalidData('invalid instruction length')
    ordering = _shuffle(build.mix(key, shuffle_index), ni, build)[1:]
    raw = r.take(sum(lens))
    offset = 0
    records = [None] * ni
    for position in ordering:
        size = lens[position - 1]
        records[position - 1] = raw[offset:offset + size]
        offset += size
    nj = r.uint(2)
    if nj > ni:
        raise InvalidData('jump table limit')
    jumps = {}
    for _ in range(nj):
        pc, val = r.uint(2), r.uint(3)
        if not 1 <= pc <= ni or pc in jumps:
            raise InvalidData('invalid jump table')
        jumps[pc] = val
    flat = tuple((r.uint(4), r.uint(4)) for _ in range(nf))
    if r.pos != len(proto.data):
        raise InvalidData('trailing prototype data')
    key2 = (key + transport.blob_salt * sb + sc) % MOD31 or MOD31 - 1
    key3 = (key + sb * build.mix_multiplier + sc + build.increment) % MOD31 or MOD31 - 1
    maps = [_shuffle(key, 214, build)]
    if layer:
        maps += [_shuffle(key2, 214, build), _shuffle(key3, 214, build)]
    maps += [_shuffle(build.mix(key, ik), 214, build) for ik in iks]
    triples = maps[-3:]
    order = tuple(permutations(range(3)))[build.mix(key, order_index) % 6]
    isa = bool(isa_enabled and build.mix(key, isa_index) % 2)
    affine = (key + sc) % MOD31
    mul = 3 + build.step(affine) % 247
    add = build.step(affine + build.increment) % 251
    reverse = {}
    for opid in range(1, 215):
        value = maps[0][opid]
        if layer:
            choice = (1 + proto.pre_veil) % 3
            if choice:
                value = maps[choice][value]
        for i in order:
            value = triples[i][value]
        value = (value * mul + add) % 251
        reverse[value] = opid
    opentries = {e.randomized_id: e for e in transport.opcodes.entries}
    layouts = {}
    st = key
    for opid in range(1, 215):
        st = build.step(st)
        layout = opentries[opid].layout
        if layout in (0, 5): layout = 5 if st % 2 else 0
        elif layout in (1, 6): layout = 6 if st % 2 else 1
        elif layout in (3, 7): layout = 7 if st % 2 else 3
        layouts[opid] = layout
    veil = (key * build.mix_increment + veil_k + ENV_FOLD) % MOD31 or MOD31 - 1
    for i in range(1, proto.pre_veil + 1):
        aa = 3 + build.step(build.mix(key, v1 + i)) % 246
        bb = 2 + build.step(build.mix(key, v2 + i)) % 2147483644
        veil = (veil * aa + bb) % MOD31 or MOD31 - 1
    acc = 0
    out = []
    km = build.mix(key, 1008) % 65536
    for pc, record in enumerate(records, 1):
        size = len(record)
        wbase = (veil + parsed.constant_state * transport.check.section_multiplier) % MOD31 or MOD31 - 1
        veilmask, _ = _mask(build, wbase, pc)
        stage = bytes(byte ^ veilmask[i] for i, byte in enumerate(record))
        for b in stage:
            acc = (acc * transport.check.factor1 + b) & MASK32
        mask, salt_state = _mask(build, key, pc)
        mask2 = _mask(build, key2, pc)[0] if layer else bytes(8)
        perm_seed = build.step(salt_state)
        perm = list(range(size))
        if isa:
            state = build.step(perm_seed)
            for i in range(size - 1, 0, -1):
                state = build.step(state)
                j = state % (i + 1)
                perm[i], perm[j] = perm[j], perm[i]
        else:
            state = perm_seed
            for i in range(size - 1, 1, -1):
                state = build.step(state)
                j = 1 + state % i
                perm[i], perm[j] = perm[j], perm[i]
        original = bytearray(size)
        for i in range(size):
            pos = perm[i]
            if i == 0:
                original[i] = stage[pos] ^ mask[0]
            else:
                original[i] = stage[pos] ^ mask[pos] ^ (mask2[pos - 1] if layer and pos >= 1 else 0)
        opcode = reverse.get((original[0] - salt_state % 251) % 251)
        if opcode is None:
            raise InvalidData('invalid opcode')
        layout = layouts[opcode]
        minimum = (4, 3, 2, 4, 5, 4, 3, 4, 5, 6, 5, 6, 7, 8, 7, 6, 6)[layout]
        if size < minimum:
            raise InvalidData('short instruction')
        a = b = c = s = k = 0
        by = original
        endian = 'little' if isa else 'big'
        def u2(pos): return int.from_bytes(by[pos:pos+2], endian) ^ km
        def signed24(pos):
            val = (int.from_bytes(by[pos:pos+3], endian) - build.mix(key, pc*4+1)) % (1 << 24)
            return val if val < (1 << 23) else val - (1 << 24)
        if layout == 0: a,b,c = by[1:4]
        elif layout == 1: a,b = by[1:3]
        elif layout == 2: a = by[1]
        elif layout == 3: a,k = by[1],u2(2)
        elif layout == 4: a = by[1]; s = 0 if opcode in transport.opcodes.jumps else signed24(2)
        elif layout == 5: b,a,c = by[1:4]
        elif layout == 6: b,a = by[1:3]
        elif layout == 7: k,a = u2(1),by[3]
        elif layout == 8: a,b,k = by[1],by[2],u2(3)
        elif layout == 9: a,k,b = by[1],u2(2),u2(4)
        elif layout == 10: a,c = by[1:3]
        elif layout == 11: a,b = by[1:3]
        elif layout == 12: a,b,c,s,k = by[1],by[2],by[3],by[4],u2(5)
        elif layout == 13: a,b,c,s,k = by[1],u2(2),by[4],by[5],u2(6)
        elif layout == 14: a,k = by[1],u2(5)
        elif layout == 15: a,b = by[1:3]; s = 0 if opcode in transport.opcodes.jumps else signed24(3)
        elif layout == 16: a,k,b = by[1],u2(2),u2(4)
        canonical = opentries[opcode].canonical
        if canonical != 58 and layout in (3, 7, 8, 9, 12, 13, 14, 16):
            k ^= build.mix(key, pc * 131 + opcode) % 65536
        target = None
        if canonical in _JUMPS:
            if pc not in jumps:
                raise InvalidData('missing jump target')
            st = build.mix(key, pc * 4 + 3)
            for _ in range(3): st = build.step(st)
            jm = jumps[pc] ^ ((st & 255) << 16) ^ (((st >> 8) & 255) << 8) ^ ((st >> 16) & 255)
            delta = (jm - build.mix(key, (pc*4+2)*97 + opcode*13)
                     - build.mix(key, (pc*4+3)*97 + opcode*29)) % (1 << 24)
            if delta >= 1 << 23: delta -= 1 << 24
            target = pc + 1 + delta
            if not 1 <= target <= ni + 1:
                raise InvalidData('invalid jump destination')
        out.append(Instruction(pc, canonical, opcode, a, b, c, s, k, target))
    acc ^= acc >> 11
    acc = (acc * transport.check.factor2 + transport.check.add2) & MASK32
    if acc != proto.checksum:
        raise InvalidData('prototype instruction checksum mismatch')
    return DecodedPrototype(parsed.header, parsed.upvalues, parsed.constants, parsed.children, tuple(out), flat)


def decode(text, *, collect_wrapper_evidence=False):
    if not isinstance(text, str) or len(text.encode('utf8')) > MAX_INPUT:
        raise Unsupported('source limit')
    try:
        tree = _parse(text)
        trans = discover_transport(text, tree=tree)
        if trans.opcodes is None:
            raise Unsupported('UNRESOLVED: opcode inventory')
        vault = recover_vault(tree, trans)
        sc, sb = _parameters(tree, trans)
        pool = _pool(trans, vault)
        params = _extract(tree, trans, sc, sb)
        protos = []
        for proto in vault.prototypes:
            parsed = _prototype(proto, trans.build, sc, sb, pool)
            protos.append(_decode(proto, parsed, trans, params, sc, sb))
        return Program(trans, vault, pool, tuple(protos), _decoy_write_candidates(tree, trans.opcodes),
                       analyze_wrapper(tree) if collect_wrapper_evidence else None,
                       guarded_copy_observations(tree, trans.opcodes, protos) if collect_wrapper_evidence else None)
    except Unsupported:
        raise
    except Exception as exc:
        raise Unsupported('UNRESOLVED: instruction decoding failed') from exc
