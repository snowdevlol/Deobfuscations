"""Recover constant tables for one version of the statically decoded ExVM.

Values can include decoys; this module neither proves reachability nor removes
integrity checks. Lua or its output is never executed.
"""
from dataclasses import dataclass
import struct
from luaparser import astnodes as N
from exfuscator import _parse, _walk, Unsupported, MAX_INPUT
from discover import _match, _constant_environment, discover_transport
from exvm_transport import MOD31, verify_sections, inverse_sbox
from vm_decode import Reader, recover_vault
from transport import InvalidData

_HEADER = '''local order={1,2,3,4,5,6,7,8,9}
local state=(key*C_SD+C_SC)%2147483647
if state<1 then state=state+2147483646 end
for i=9,2,-1 do state=step(state) local j=1+state%i order[i],order[j]=order[j],order[i] end'''
_TAGS = '''local order={[0]=0,1,2,3,4,5,6}
local state=(key+C_SB)%2147483647
if state<1 then state=state+2147483646 end
for i=6,1,-1 do state=step(state) local j=state%(i+1) order[i],order[j]=order[j],order[i] end'''


@dataclass(frozen=True)
class PoolRef:
    index: int


@dataclass(frozen=True)
class ParsedPrototype:
    header: tuple[int, ...]
    upvalues: tuple
    constants: tuple
    children: tuple[int, ...]
    code_offset: int
    constant_state: int


@dataclass(frozen=True)
class ConstantsResult:
    transport: object
    vault: object
    pool: tuple[bytes, ...]
    prototypes: tuple[ParsedPrototype, ...]


def _parameters(tree, transport):
    blocks = [b for b in _walk(tree) if isinstance(b, N.Block)]
    constants = {}
    for block in blocks:
        for name, value in _constant_environment(block.body).items():
            if name not in constants:
                constants[name] = value
            elif constants[name] != value:
                constants[name] = None
    result = []
    for pattern in (_HEADER, _TAGS):
        expected = _parse(pattern).body.body
        matches = []
        for block in blocks:
            stmts = [x for x in block.body if not isinstance(x, N.SemiColon)]
            for i in range(len(stmts) - 3):
                if not isinstance(stmts[i], N.LocalAssign):
                    continue
                names, reverse, params = {}, {}, {}
                if (_match(expected, stmts[i:i + 4], names, reverse, constants, params)
                        and names['step'] == transport.generator):
                    matches.append((names, params))
        result.append(matches)
    pairs = [(h[1]['C_SC'], t[1]['C_SB']) for h in result[0] for t in result[1]
             if h[0]['key'] == t[0]['key'] and h[1]['C_SD'] == transport.build.increment]
    if len(set(pairs)) != 1:
        raise Unsupported('UNRESOLVED: header or constant tag parameters')
    return pairs[0]


def _pool(transport, vault):
    build = transport.build
    checks = verify_sections(transport.sections, transport.blob_salt, transport.check)
    previous = ((transport.blob_salt + 3 * transport.build_seed) % MOD31 or MOD31 - 1
                if vault.pool_section == 2 else checks[vault.pool_section - 2])
    base = (transport.build_seed + (len(vault.prototypes) + 1) * build.mix_multiplier) % MOD31 or MOD31 - 1
    key = (base + vault.pool_delta) % MOD31 or MOD31 - 1
    key = (key + previous) % MOD31 or MOD31 - 1
    phase = [p for p in vault.kvm_constants if len(p) >= 8 and p[:2] == (MOD31, MOD31 - 1)
             and p[5:8] == (1, build.multiplier, build.increment)]
    if len(phase) != 1:
        raise Unsupported('UNRESOLVED: string key schedule')
    me, s4a, s4b = phase[0][2:5]
    inverse = inverse_sbox(vault.key, build)
    encrypted = transport.sections[vault.pool_section - 1].payload
    decoded = bytearray()
    for i, byte in enumerate(encrypted):
        st = build.mix(key, i + 1)
        s1 = build.step(st)
        s2 = build.step(s1)
        mask = ((s1 & 255), (s1 >> 8) & 255, (s1 >> 16) & 255, (s1 >> 24) & 255, s2 & 255)[i % 5]
        decoded.append(inverse[byte] ^ mask)
    r = Reader(decoded)
    count = r.uint(2)
    if count > 65535 or count * 2 > len(decoded) - 2:
        raise InvalidData('invalid pool count')
    lengths = [r.uint(2) for _ in range(count)]
    strings = []
    for i, length in enumerate(lengths, 1):
        cipher = r.take(length & 0x7fff)
        st = (key + i * me) % (MOD31 - 1)
        st = build.step(st)
        st = (st * s4a + s4b) % (MOD31 - 1)
        st = build.step(st)
        st = ((st ^ (st >> 7)) % (MOD31 - 1)) + 1
        out = bytearray()
        for b in cipher:
            st = build.step(st)
            out.append(b ^ (st & 255))
        strings.append(bytes(out))
    if r.pos != len(decoded):
        raise InvalidData('trailing pool bytes')
    # Fragment flags refer to the next physical fragment; references can also
    # point directly at either fragment, so preserve all indexes.
    for i, length in enumerate(lengths):
        if length & 0x8000:
            if i + 1 >= len(strings) or lengths[i + 1] & 0x8000:
                raise InvalidData('invalid string fragment')
            strings[i] += strings[i + 1]
    return tuple(strings)


def _prototype(proto, build, sc, sb, pool):
    key = proto.key
    order = list(range(10))
    st = (key * build.increment + sc) % MOD31 or MOD31 - 1
    for i in range(9, 1, -1):
        st = build.step(st)
        j = 1 + st % i
        order[i], order[j] = order[j], order[i]
    r = Reader(proto.data)
    header = [0] * 10
    for field in order[1:]:
        header[field] = r.uint(1 if field in (2, 3) else 2)
    np, va, rb, nu, nr, nk, nc, ni, nf = header[1:]
    if va not in (0, 1) or nu > 255 or nk > 65535 or nc > 65535:
        raise InvalidData('invalid prototype header')
    upvalues = []
    for i in range(1, nu + 1):
        kind = r.uint(1)
        idx = r.uint(2) ^ (build.mix(key, 400 + i) >> 16)
        upvalues.append((kind, idx))
    tags = list(range(7))
    st = (key + sb) % MOD31 or MOD31 - 1
    for i in range(6, 0, -1):
        st = build.step(st)
        j = st % (i + 1)
        tags[i], tags[j] = tags[j], tags[i]
    inverse = {v: i for i, v in enumerate(tags)}
    constants = []
    chain = key
    for i in range(1, nk + 1):
        tag = inverse.get(r.uint(1))
        if tag is None:
            raise InvalidData('invalid constant tag')
        if tag == 0:
            value = None
        elif tag == 1:
            value = True
        elif tag == 2:
            value = False
        elif tag == 3:
            raw = r.take(r.uint(1))
            try:
                value = float(raw.decode('ascii'))
            except ValueError as exc:
                raise InvalidData('invalid numeric constant') from exc
        elif tag == 5:
            ix = r.uint(2)
            if not 1 <= ix <= len(pool):
                raise InvalidData('invalid string index')
            value = PoolRef(ix)
        elif tag == 6:
            ci = build.mix(chain, i)
            c2 = build.step(ci)
            mask = ci.to_bytes(4, 'big') + c2.to_bytes(4, 'big')
            value = struct.unpack('>d', bytes(x ^ y for x, y in zip(r.take(8), mask)))[0]
        else:
            sign = r.uint(1)
            if sign not in (0, 1):
                raise InvalidData('unknown integer constant variant')
            u = shift = 0
            for _ in range(8):
                b = r.uint(1)
                u += (b & 127) << shift
                if b < 128:
                    break
                shift += 7
            else:
                raise InvalidData('integer overflow')
            if sign:
                value = -u
                chain = (chain + (u % MOD31) * build.mix_increment) % MOD31 or MOD31 - 1
            else:
                u ^= build.mix(chain, i)
                if u > 0xffffffff:
                    raise InvalidData('integer constant overflow')
                chain = (chain + (u % MOD31) * build.mix_increment) % MOD31 or MOD31 - 1
                value = u if u < 0x80000000 else u - 0x100000000
        if tag != 4:
            chain = build.step(chain)
        constants.append(value)
    children = tuple(r.uint(2) for _ in range(nc))
    return ParsedPrototype(tuple(header[1:]), tuple(upvalues), tuple(constants), children, r.pos, chain)


def analyze(text):
    if not isinstance(text, str) or len(text.encode("utf8")) > MAX_INPUT:
        raise Unsupported("source limit")
    try:
        tree = _parse(text)
        transport = discover_transport(text, tree=tree)
        vault = recover_vault(tree, transport)
        sc, sb = _parameters(tree, transport)
        pool = _pool(transport, vault)
        prototypes = tuple(_prototype(p, transport.build, sc, sb, pool) for p in vault.prototypes)
        return ConstantsResult(transport, vault, pool, prototypes)
    except Unsupported:
        raise
    except Exception as exc:
        raise Unsupported('UNRESOLVED: unsupported constant or prototype format') from exc
