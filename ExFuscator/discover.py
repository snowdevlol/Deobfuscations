"""Static discovery of ExVM transport parameters from a narrow wrapper shape.

Uses exact AST fragments and bounded numeric interpretation, never executes
Lua. Results are candidates: library/helper bindings, tamper checks, dispatch,
and runtime reachability are not established by this analysis.
"""
from dataclasses import dataclass
from luaparser import astnodes as N

from exfuscator import _parse, _walk, Unsupported, MAX_INPUT
from exvm_transport import BuildParameters, CheckParameters, decode_blob, split_sections, verify_sections, decode_opcode_table, OpcodeTable
from transport import InvalidData

_LM = '''local function generator(k)
 local a = ((k % 32768)*C_MULTIPLIER + ((floor(k/32768)*C_MULTIPLIER)%2147483647)*32768)%2147483647
 a=xor32(a,floor(a/128))
 a=(a+C_INCREMENT)%2147483647
 if a<1 then a=a+2147483646 end
 return a
end'''
_MIX = '''local function mixer(k,i)
 local imm=C_MIXMULT%4294967296
 local a=(k%4294967296+(floor(i/65536)*imm)%4294967296*65536+(i%65536)*imm)%4294967296
 a=a-(a%256)+xor8(a%256,floor(a/16777216))
 a=xor32(a,floor(a/8192))
 a=(a+C_MIXINC)%2147483647
 if a<1 then a=a+2147483646 end
 return a
end'''

_CHECK = """local function check(data,salt)
 local h=salt%4294967296
 for i=1,#data do
  h=(h+byte(data,i)*(i%C_PERIOD+C_WEIGHT)+i)%4294967296
  if i%16==0 then h=xor32(h,(floor(h/65536)+i)%4294967296) end
 end
 h=xor32(h,floor(h/32768))
 h=(h*C_FACTOR1+C_ADD1)%4294967296
 h=xor32(h,floor(h/8192))
 h=(h*C_FACTOR2+C_ADD2)%4294967296
 h=xor32(h,floor(h/65536))
 return h
end"""
_AGG = """for i=1,#sections do
 aggregate=(aggregate*C_FACTOR1+check(sections[i][3],(key[1]+i*C_SECTIONMULT)%4294967296)+i)%4294967296
end"""

_STREAM = """for i=1,#data do
 state=generator(state)
 output[i]=xor8(byte(data,i),state%256)
end"""


@dataclass(frozen=True)
class TransportCandidate:
    build_seed: int
    blob_salt: int
    build: BuildParameters
    check: CheckParameters
    blob: bytes
    sections: tuple
    opcodes: OpcodeTable | None = None
    decoder: str = ""
    generator: str = ""
    mixer: str = ""


def _id(node):
    return node.id if isinstance(node, N.Name) else None


def _number(node, constants, xor_name=None, depth=0):
    """Interpret only bounded constant arithmetic and an explicit XOR hypothesis."""
    if depth > 32:
        return None
    if isinstance(node, N.Number):
        n = node.n
        return n if isinstance(n, int) and not isinstance(n, bool) and abs(n) <= 2**53 else None
    if isinstance(node, N.Name):
        return constants.get(node.id)
    if isinstance(node, N.UMinusOp):
        x = _number(node.operand, constants, xor_name, depth + 1)
        return None if x is None else -x
    if isinstance(node, N.Call):
        if not xor_name or _id(node.func) != xor_name or len(node.args) != 2:
            return None
        a = _number(node.args[0], constants, xor_name, depth + 1)
        b = _number(node.args[1], constants, xor_name, depth + 1)
        if a is None or b is None or not 0 <= a <= 0xffffffff or not 0 <= b <= 0xffffffff:
            return None
        return a ^ b
    if type(node) not in (N.AddOp, N.SubOp, N.MultOp, N.ModOp, N.ExpoOp, N.FloatDivOp):
        return None
    a = _number(node.left, constants, xor_name, depth + 1)
    b = _number(node.right, constants, xor_name, depth + 1)
    if a is None or b is None:
        return None
    if isinstance(node, N.AddOp):
        out = a + b
    elif isinstance(node, N.SubOp):
        out = a - b
    elif isinstance(node, N.MultOp):
        out = a * b
    elif isinstance(node, N.ModOp):
        if b <= 0:
            return None
        out = a % b
    elif isinstance(node, N.FloatDivOp):
        if b == 0 or a % b:
            return None
        out = a // b
    else:
        if not 0 <= b <= 52 or abs(a) > 2**32:
            return None
        out = a ** b
    return out if abs(out) <= 2**53 else None


def _match(pattern, node, names, reverse, constants, params):
    if isinstance(pattern, N.Name) and pattern.id.startswith('C_'):
        n = _number(node, constants)
        if n is None or not 0 <= n <= 0xffffffff:
            return False
        previous = params.get(pattern.id)
        if previous is not None:
            return previous == n
        params[pattern.id] = n
        return True
    if isinstance(pattern, N.Number):
        return _number(node, constants) == pattern.n
    if type(pattern) is not type(node):
        return False
    if isinstance(pattern, N.Name):
        p, q = pattern.id, node.id
        if p in names:
            return names[p] == q
        if q in reverse:
            return False
        names[p], reverse[q] = q, p
        return True
    if isinstance(pattern, N.Node):
        return all(_match(value, getattr(node, key), names, reverse, constants, params)
                   for key, value in vars(pattern).items()
                   if not key.startswith('_') and key not in ('comments', 'wrapped'))
    if isinstance(pattern, list):
        a = [x for x in pattern if not isinstance(x, N.SemiColon)]
        b = [x for x in node if not isinstance(x, N.SemiColon)]
        return len(a) == len(b) and all(_match(x, y, names, reverse, constants, params)
                                         for x, y in zip(a, b))
    return pattern == node


def _constant_environment(statements):
    constants = {}
    blocked = set()
    for statement in statements:
        if not isinstance(statement, N.LocalAssign) or len(statement.targets) != len(statement.values):
            continue
        for target, value in zip(statement.targets, statement.values):
            name = _id(target)
            if name is None:
                continue
            if name in constants or name in blocked:
                constants.pop(name, None)
                blocked.add(name)
                continue
            n = _number(value, constants)
            if n is not None:
                constants[name] = n
    return constants


def _field_index(node, owner, index):
    return (isinstance(node, N.Index) and _id(node.value) == owner
            and isinstance(node.idx, N.Number) and node.idx.n == index)


def _read_table(node, constants, xor_name):
    if not isinstance(node, N.Table) or len(node.fields) != 5 or any(f.key is not None for f in node.fields):
        return None
    result = tuple(_number(field.value, constants, xor_name) for field in node.fields)
    return result if all(isinstance(x, int) and 0 <= x <= 0xffffffff for x in result) else None


def _block_candidate(block, lm_pattern, mix_pattern, check_pattern, agg_pattern, stream_pattern):
    statements = [x for x in block.body if not isinstance(x, N.SemiColon)]
    constants = _constant_environment(statements)
    lms, mixers, checks = [], [], []
    for statement in statements:
        if not isinstance(statement, N.LocalFunction):
            continue
        for pattern, output in ((lm_pattern, lms), (mix_pattern, mixers), (check_pattern, checks)):
            names, reverse, params = {}, {}, {}
            if _match(pattern, statement, names, reverse, constants, params):
                output.append((names, params))
    result = []
    for lm_names, lp in lms:
        for mix_names, mp in mixers:
            if lm_names['floor'] != mix_names['floor'] or lm_names['xor32'] != mix_names['xor32']:
                continue
            build = BuildParameters(lp['C_MULTIPLIER'], lp['C_INCREMENT'], mp['C_MIXMULT'], mp['C_MIXINC'])
            for i, stmt in enumerate(statements):
                if (not isinstance(stmt, N.LocalAssign) or len(stmt.targets) != 1 or len(stmt.values) != 1
                        or not isinstance(stmt.values[0], N.Call) or _id(stmt.values[0].func) != mix_names['mixer']
                        or len(stmt.values[0].args) != 2 or _number(stmt.values[0].args[1], constants) != 404):
                    continue
                key_expr = stmt.values[0].args[0]
                if not isinstance(key_expr, N.Index) or not isinstance(key_expr.idx, N.Number) or key_expr.idx.n != 3:
                    continue
                key_name = _id(key_expr.value)
                if not key_name:
                    continue
                keytables = [_read_table(v, constants, lm_names['xor32'])
                             for x in statements[:i] if isinstance(x, N.LocalAssign)
                             for t, v in zip(x.targets, x.values) if _id(t) == key_name]
                if len(keytables) != 1 or keytables[0] is None:
                    continue
                salt, _, seed, _, _ = keytables[0]
                if not 1 <= seed < 2147483647:
                    continue
                # The canonical output follows this call by the shuffle loop,
                # alphabet assembly, lookup loop and a local decoder function.
                following = statements[i + 1:i + 8]
                if len(following) != 7 or not isinstance(following[0], N.Fornum) or not isinstance(following[1], N.Fornum):
                    continue
                if not isinstance(following[3], N.Fornum) or not isinstance(following[4], N.LocalFunction):
                    continue
                decoder = _id(following[4].name)
                blob_stmt = following[5]
                if (not isinstance(blob_stmt, N.LocalAssign) or len(blob_stmt.values) != 1
                        or not isinstance(blob_stmt.values[0], N.Call)
                        or _id(blob_stmt.values[0].func) != decoder or len(blob_stmt.values[0].args) != 1
                        or not isinstance(blob_stmt.values[0].args[0], N.String)
                        or not isinstance(following[6], N.If)):
                    continue
                encoded = blob_stmt.values[0].args[0].s
                try:
                    blob = decode_blob(encoded, seed, build)
                    sections = split_sections(blob, salt, build)
                except InvalidData:
                    continue
                if len(sections) < 2 or len(sections[0].payload) != 20:
                    continue
                verified = set()
                for ck_names, cp in checks:
                    if ck_names['floor'] != lm_names['floor'] or ck_names['xor32'] != lm_names['xor32']:
                        continue
                    for loop in statements:
                        if not isinstance(loop, N.Fornum):
                            continue
                        an, rev, ap = {}, {}, {}
                        if not _match(agg_pattern, loop, an, rev, constants, ap):
                            continue
                        if (an['check'] != ck_names['check'] or an['key'] != key_name
                                or ap['C_FACTOR1'] != cp['C_FACTOR1']):
                            continue
                        check = CheckParameters(ap['C_SECTIONMULT'], cp['C_PERIOD'], cp['C_WEIGHT'],
                                                cp['C_FACTOR1'], cp['C_ADD1'], cp['C_FACTOR2'], cp['C_ADD2'])
                        try:
                            verify_sections(sections, salt, check)
                        except InvalidData:
                            continue
                        verified.add(check)
                if len(verified) == 1:
                    tables = []
                    for at in range(2, len(statements) - 1):
                        mask, raw, guard, body = statements[at], statements[at-2], statements[at-1], statements[at+1]
                        if (not isinstance(mask, N.LocalAssign) or len(mask.targets) != 1 or len(mask.values) != 1
                                or not isinstance(mask.values[0], N.Call) or _id(mask.values[0].func) != mix_names['mixer']
                                or len(mask.values[0].args) != 2 or _number(mask.values[0].args[1], constants) != 60
                                or not isinstance(raw, N.LocalAssign) or len(raw.targets) != 1 or len(raw.values) != 1
                                or not isinstance(raw.values[0], N.Call) or _id(raw.values[0].func) != decoder
                                or len(raw.values[0].args) != 1 or not isinstance(raw.values[0].args[0], N.String)
                                or not isinstance(guard, N.If) or not isinstance(body, N.Do)):
                            continue
                        arg = mask.values[0].args[0]
                        if not (isinstance(arg, N.ModOp) and _number(arg.right, constants) == 2147483647
                                and isinstance(arg.left, N.AddOp)
                                and _field_index(arg.left.left, key_name, 1)
                                and _field_index(arg.left.right, key_name, 3)):
                            continue
                        loops = []
                        for loop in body.body.body:
                            if not isinstance(loop, N.Fornum):
                                continue
                            names, reverse, params = {}, {}, {}
                            if (_match(stream_pattern, loop, names, reverse, constants, params)
                                    and names['generator'] == lm_names['generator']
                                    and names['state'] == _id(mask.targets[0])
                                    and names['data'] == _id(raw.targets[0])
                                    and names['xor8'] == mix_names['xor8']):
                                loops.append(loop)
                        if len(loops) != 1:
                            continue
                        try:
                            tables.append(decode_opcode_table(raw.values[0].args[0].s, seed, salt, build))
                        except InvalidData:
                            continue
                    table = tables[0] if len(tables) == 1 else None
                    result.append(TransportCandidate(seed, salt, build, next(iter(verified)), blob, sections, table, decoder, lm_names['generator'], mix_names['mixer']))
    return result


def discover_transport(text, *, tree=None):
    """Discover one structural candidate and split its encrypted sections.

    Section checksums are validated, but Ed25519 signature, XOR-helper
    implementation, control flow, environment and VM semantics remain unverified. Never treat successful
    framing as proof that a file is authentic or that recovered code executes.
    """
    if not isinstance(text, str) or len(text.encode('utf8')) > MAX_INPUT:
        raise Unsupported('source limit')
    try:
        if tree is None:
            tree = _parse(text)
        lm_pattern = _parse(_LM).body.body[0]
        mix_pattern = _parse(_MIX).body.body[0]
        check_pattern = _parse(_CHECK).body.body[0]
        agg_pattern = _parse(_AGG).body.body[0]
        stream_pattern = _parse(_STREAM).body.body[0]
        matches = []
        for node in _walk(tree):
            if isinstance(node, N.Block):
                matches.extend(_block_candidate(node, lm_pattern, mix_pattern, check_pattern, agg_pattern, stream_pattern))
        if len(matches) != 1:
            raise Unsupported('no unique supported transport candidate')
        return matches[0]
    except Unsupported:
        raise
    except Exception as exc:
        raise Unsupported('invalid or unsupported transport') from exc
