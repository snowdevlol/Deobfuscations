# SPDX-License-Identifier: AGPL-3.0-only
"""Experimental, deliberately narrow linear-path Lua reconstruction.

Only exact AST handler shapes listed below are supported. Unknown instructions,
closures, branches and dynamic result counts fail closed. The VM and wrapper
identification remains heuristic, so output is a candidate, not a proof.
"""
from __future__ import annotations

import base64
import dataclasses
import math
import struct
from pathlib import Path

from image import A, InvalidImage, parse_source
from profile_inference import assignment, local_value, name, number, index, unparen, call, infer_profile
from dispatch import find_dispatch, select_handler

MAX_INSTRUCTIONS = 4000
MAX_OUTPUT = 1024 * 1024

# These templates describe a limited subset of original 2.7.0 handler bodies.
# They are parsed as Lua AST, not matched by regex or executed.
TEMPLATES = {
    'LOADK': 'Stk[Inst[2]]=Const[Inst[3]]',
    'GETGLOBAL': 'Stk[Inst[2]]=Env[Const[Inst[3]]]',
    'SETGLOBAL': 'Env[Const[Inst[3]]]=Stk[Inst[2]]',
    'NEWTABLE': 'Stk[Inst[2]]={}',
    'MOVE': 'Stk[Inst[2]]=Stk[Inst[3]]',
    'LOADBOOL': 'Stk[Inst[2]]=(Inst[3]~=0)',
    'LOADNIL': 'for Idx=Inst[2],Inst[3] do Stk[Idx]=nil end',
    'JMP': 'InstrPoint=InstrPoint+Inst[3]',
    'RETURN0': 'do return end',
    'RETURN_FIXED': '''local A=Inst[2]; local Limit=A+Inst[3]-2; local Output={};local Edx=0;
        for Idx=A,Limit do Edx=Edx+1;Output[Edx]=Stk[Idx] end;
        do return Unpack(Output,1,Edx) end''',
    'CALL_FIXED': '''local A=Inst[2];local Args={};local Edx=0;local Limit=A+Inst[3]-1;
        for Idx=A+1,Limit do Edx=Edx+1;Args[Edx]=Stk[Idx] end;
        local Results={Stk[A](Unpack(Args,1,Limit-A))}; local Limit=A+Inst[5]-2;Edx=0;
        for Idx=A,Limit do Edx=Edx+1;Stk[Idx]=Results[Edx] end;Top=Limit''',
    'CALL_ZEROARGS_FIXED': '''local A=Inst[2];local Results,Limit={Stk[A]()};
        local Limit=A+Inst[5]-2;local Edx=0;
        for Idx=A,Limit do Edx=Edx+1;Stk[Idx]=Results[Edx] end;Top=Limit''',
    'CALL_NORESULT': '''local A=Inst[2];local Args={};local Edx=0;local Limit=A+Inst[3]-1;
        for Idx=A+1,Limit do Edx=Edx+1;Args[Edx]=Stk[Idx] end;
        Stk[A](Unpack(Args,1,Limit-A));Top=A''',
}
BINARY = {'ADD': '+', 'SUB': '-', 'MUL': '*', 'DIV': '/', 'MOD': '%', 'POW': '^'}
UNARY = {'UNM': '-', 'NOT': 'not ', 'LEN': '#'}
for op, symbol in BINARY.items():
    for left in ('R', 'K'):
        for right in ('R', 'K'):
            b = 'Stk' if left == 'R' else 'Const'
            c = 'Stk' if right == 'R' else 'Const'
            TEMPLATES[f'{op}_{left}{right}'] = f'Stk[Inst[2]]={b}[Inst[3]]{symbol}{c}[Inst[5]]'
for op, symbol in UNARY.items():
    TEMPLATES[op] = f'Stk[Inst[2]]={symbol}Stk[Inst[3]]'
for key in ('R', 'K'):
    table = 'Stk' if key == 'R' else 'Const'
    TEMPLATES[f'GETTABLE_{key}'] = f'Stk[Inst[2]]=Stk[Inst[3]][{table}[Inst[5]]]'
for key in ('R', 'K'):
    for val in ('R', 'K'):
        b = 'Stk' if key == 'R' else 'Const'
        c = 'Stk' if val == 'R' else 'Const'
        TEMPLATES[f'SETTABLE_{key}{val}'] = f'Stk[Inst[2]][{b}[Inst[3]]]={c}[Inst[5]]'
TEMPLATE_AST = {k: parse_source(v.encode()) for k, v in TEMPLATES.items()}
PRELUDE = parse_source(b"""
local Instr=OuterInstr; local Const=OuterConst; local Proto=OuterProto; local Params=OuterParams;
local R=OuterR; local InstrPoint=1; local Top=-1; local Vararg={}; local Args={...};
local PCount=Select('#',...)-1; local Lupvals={}; local Stk={};
for Idx=0,PCount do
    if Idx>=Params then Vararg[Idx-Params]=Args[Idx+1] else Stk[Idx]=Args[Idx+1] end
end
local Varargsz=PCount-Params+1; local Inst; local Enum;
""")


def api_alias(stmt, lib, member):
    n, val = local_value(stmt)
    return n if (n and isinstance(val, A.Index) and name(val.obj, lib) and
                 isinstance(val.key, A.String) and val.key.value == member.encode()) else None


def validate_top_level(block):
    """Reject extra outer statements and require the original wrapper wiring.

    This is a shape check, not verification of every helper body or of global
    library implementations. The candidate remains explicitly unverified.
    """
    s = block.stmts
    if len(s) != 25:
        raise InvalidImage('unsupported top-level VM scaffold')
    for i, lib, field in ((0,'string','byte'), (1,'string','char'), (2,'string','sub'),
                          (3,'table','concat'), (4,'math','ldexp')):
        if not api_alias(s[i], lib, field):
            raise InvalidImage('unsupported VM library alias')
    env_name, env = local_value(s[5])
    if not (env_name and isinstance(env, A.BinOp) and env.op == 'or' and name(env.left, 'getfenv')
            and isinstance(env.right, A.Function) and not env.right.params and not env.right.is_vararg
            and len(env.right.body.stmts) == 1 and isinstance(env.right.body.stmts[0], A.Return)
            and len(env.right.body.stmts[0].values) == 1 and name(env.right.body.stmts[0].values[0], '_ENV')):
        raise InvalidImage('unsupported environment resolver')
    for i, global_name in ((6,'setmetatable'),(7,'select'),(8,'unpack'),(9,'tonumber')):
        n, val = local_value(s[i])
        if not n or not name(val, global_name):
            raise InvalidImage('unsupported VM global alias')
    functions = (10, 13, 15, 16, 17, 19, 21, 22, 23)
    if any(not isinstance(s[i], A.FunctionStat) or not s[i].is_local or not name(s[i].target) for i in functions):
        raise InvalidImage('unsupported VM helper declarations')
    image_name, image_value = local_value(s[11])
    if not (image_name and call(image_value, s[10].target.name, 1) and isinstance(image_value.args[0], A.String)):
        raise InvalidImage('unsupported VM image declaration')
    if not all(isinstance(s[i], A.LocalAssign) for i in (12, 14, 18, 20)):
        raise InvalidImage('unsupported VM helper setup')
    ret = s[24]
    if not isinstance(ret, A.Return) or len(ret.values) != 1:
        raise InvalidImage('unsupported VM entrypoint')
    invoke = unparen(ret.values[0])
    if not (isinstance(invoke, A.Call) and not invoke.args and isinstance(invoke.func, A.Call)):
        raise InvalidImage('unsupported VM entrypoint')
    wrap = invoke.func
    if not (name(wrap.func, s[23].target.name) and len(wrap.args) == 3 and call(wrap.args[0], s[22].target.name, 0)
            and isinstance(wrap.args[1], A.Table) and not wrap.args[1].array_items and not wrap.args[1].hash_items
            and call(wrap.args[2], env_name, 0)):
        raise InvalidImage('unsupported VM entrypoint wiring')
    return s[23], s[21].target.name, local_value(s[7])[0]


def _zero_table(stmt):
    _, value = local_value(stmt)
    return (isinstance(value, A.Table) and not value.hash_items and
            all(number(item, 0) for item in value.array_items))


def verify_scaffold(block, profile):
    """Match fixed upstream helper ASTs, then its parameterized deserializer.

    This checks syntax, not library/global behavior or mathematical
    equivalence. Unknown versions and scaffolds are rejected.
    """
    reference = parse_source((Path(__file__).parent / 'reference' / 'scaffold.lua').read_bytes())
    if len(reference.stmts) != 23 or len(block.stmts) != 25:
        raise InvalidImage('unexpected scaffold layout')
    r, a = reference.stmts, block.stmts
    # The compressed literal is compared by the extraction phase, not its bytes.
    r[11].values[0].args[0] = a[11].values[0].args[0]
    replaced = 0
    for i in (15, 16, 19):
        for node in A.walk(r[i]):
            if call(node, 'BitXOR', 2) and number(node.args[1], 82):
                node.args[1].value = profile['primary_xor_key']; replaced += 1
    if replaced != 6:
        raise InvalidImage('invalid scaffold reference')
    bindings = {x: x for x in ('string','table','math','getfenv','setmetatable','select','unpack','tonumber','bit','_ENV')}
    for expected, actual in zip(r[:22], a[:22]):
        if not _match(expected, actual, bindings, set()):
            raise InvalidImage('modified or unsupported VM helper scaffold')

    expected = r[22]
    if not isinstance(a[22], A.FunctionStat):
        raise InvalidImage('missing deserializer')
    refbody = expected.func.body.stmts
    realbody = a[22].func.body.stmts
    if len(refbody) != 12 or len(realbody) != 12:
        raise InvalidImage('modified or unsupported deserializer scaffold')
    # Upstream preallocates tables to randomized-program-dependent sizes.
    for idx in (0, 1):
        if not _zero_table(realbody[idx]):
            raise InvalidImage('unsupported deserializer preallocation')
        refbody[idx].values[0] = realbody[idx].values[0]
    chunks = {'ParameterCount': [refbody[4]], 'Constants': refbody[5:9],
              'Functions': [refbody[9]], 'Instructions': [refbody[10]]}
    branches = chunks['Constants'][2].body.stmts[2].branches
    if len(branches) != 3:
        raise InvalidImage('invalid scaffold reference')
    for kind, (condition, _) in enumerate(branches, 1):
        cond = unparen(condition)
        cond.right.value = profile['constant_mapping'][kind]
    instruction_loop = chunks['Instructions'][0]
    for idx, keyname in enumerate(('instruction_xor_key1', 'instruction_xor_key2')):
        instruction_loop.body.stmts[idx].values[0].args[1].value = profile[keyname]
    newbody = list(refbody[:4])
    cursor = 4
    for step in profile['chunk_steps']:
        if step in ('StringTable', 'LineInfo'):
            continue
        if step == 'Constants':
            if cursor + 1 >= len(realbody) or not _zero_table(realbody[cursor + 1]):
                raise InvalidImage('unsupported constant preallocation')
            chunks[step][1].values[0] = realbody[cursor + 1].values[0]
        newbody.extend(chunks[step]); cursor += len(chunks[step])
    newbody.append(refbody[-1])
    expected.func.body.stmts = newbody
    if not _match(expected, a[22], bindings, set()):
        raise InvalidImage('modified or unsupported deserializer body')


def roles_for(block):
    wrapper, pack_name, select_name = validate_top_level(block)
    matches = []
    for f in block.stmts:
        if f is not wrapper or not isinstance(f, A.FunctionStat) or not f.is_local or len(f.func.params) != 3:
            continue
        outer = f.func.body.stmts
        if len(outer) != 5:
            continue
        names = []
        for idx, stmt in enumerate(outer[:4], 1):
            n, value = local_value(stmt)
            if not n or not index(value, f.func.params[0], idx):
                break
            names.append(n)
        if len(names) != 4 or not isinstance(outer[4], A.Return) or len(outer[4].values) != 1 or not isinstance(outer[4].values[0], A.Function):
            continue
        inner = outer[4].values[0]
        if not inner.is_vararg or inner.params or len(inner.body.stmts) < 13:
            continue
        inside = inner.body.stmts
        aliases = []
        for expected, stmt in zip(names, inside[:4]):
            n, value = local_value(stmt)
            if not n or not name(value, expected):
                break
            aliases.append(n)
        if len(aliases) != 4:
            continue
        loop_candidates = [x for x in inside if isinstance(x, A.While) and isinstance(unparen(x.cond), A.TrueLit)]
        if len(loop_candidates) != 1:
            continue
        loop = loop_candidates[0]
        if inside[-1] is not loop or not _match(PRELUDE, A.Block(inside[:-1]), {
                'OuterInstr': names[0], 'OuterConst': names[1], 'OuterProto': names[2],
                'OuterParams': names[3], 'OuterR': pack_name, 'Select': select_name}, set()):
            continue
        if len(loop.body.stmts) != 4:
            continue
        inst, fetch = assignment(loop.body.stmts[0]); enum, op = assignment(loop.body.stmts[1])
        pc, advance = assignment(loop.body.stmts[3])
        if not (name(inst) and isinstance(fetch, A.Index) and name(fetch.obj, aliases[0]) and name(fetch.key)
                and name(enum) and index(op, inst.name, 1) and name(pc, fetch.key.name)
                and isinstance(advance, A.BinOp) and advance.op == '+' and name(advance.left, pc.name) and number(advance.right, 1)):
            continue
        # The generated argument setup puts positional parameters into Stk in
        # the else branch; infer Stk only from this exact control-flow shape.
        stacks = []
        for setup in inside:
            if not isinstance(setup, A.NumericFor) or not number(setup.start, 0) or len(setup.body.stmts) != 1:
                continue
            cond = setup.body.stmts[0]
            if not isinstance(cond, A.If) or len(cond.branches) != 1 or cond.orelse is None or len(cond.orelse.stmts) != 1:
                continue
            cmp = unparen(cond.branches[0][0])
            target, value = assignment(cond.orelse.stmts[0])
            if (isinstance(cmp, A.BinOp) and cmp.op == '>=' and name(cmp.left, setup.var) and name(cmp.right, aliases[3])
                    and isinstance(target, A.Index) and name(target.obj) and name(target.key, setup.var)
                    and isinstance(value, A.Index) and name(value.obj)):
                stacks.append(target.obj.name)
        tops = []
        for stmt in inside:
            n, value = local_value(stmt)
            if n and isinstance(value, A.UnOp) and value.op == '-' and number(value.operand, 1):
                tops.append(n)
        unpack_names = []
        for stmt in block.stmts:
            n, value = local_value(stmt)
            if n and name(value, 'unpack'):
                unpack_names.append(n)
        if len(stacks) != 1 or len(tops) != 1 or len(unpack_names) != 1:
            continue
        roles = {'Instr': aliases[0], 'Const': aliases[1], 'Stk': stacks[0], 'Env': f.func.params[2],
                 'Inst': inst.name, 'Top': tops[0], 'Unpack': unpack_names[0], 'InstrPoint': pc.name}
        # A collision between live VM roles would make binding resolution uncertain.
        if len(set(roles.values())) != len(roles):
            continue
        matches.append((roles, loop.body.stmts[2]))
    if len(matches) != 1:
        raise InvalidImage('unsupported or ambiguous VM wrapper')
    return matches[0]


def _match(template, actual, bindings, hoisted):
    template, actual = unparen(template), unparen(actual)
    if isinstance(template, A.Name):
        return isinstance(actual, A.Name) and template.name in bindings and bindings[template.name] == actual.name
    if isinstance(template, A.Block):
        if not isinstance(actual, A.Block) or len(template.stmts) != len(actual.stmts):
            return False
        local = dict(bindings)
        return all(_match(t, a, local, hoisted) for t, a in zip(template.stmts, actual.stmts))
    if isinstance(template, A.LocalAssign):
        if isinstance(actual, A.LocalAssign):
            actual_names, vals = actual.names, actual.values
        elif isinstance(actual, A.Assign) and all(isinstance(t, A.Name) and t.name in hoisted for t in actual.targets):
            actual_names, vals = [t.name for t in actual.targets], actual.values
        else:
            return False
        if len(template.names) != len(actual_names) or not _match(template.values, vals, bindings, hoisted):
            return False
        # This name now shadows any earlier actual binding in the same scope.
        for t, a in zip(template.names, actual_names):
            for old in [k for k, v in bindings.items() if v == a]:
                del bindings[old]
            bindings[t] = a
        return True
    if isinstance(template, A.FunctionStat):
        if not isinstance(actual, A.FunctionStat) or not template.is_local or not actual.is_local or template.is_method != actual.is_method or not isinstance(template.target, A.Name) or not isinstance(actual.target, A.Name):
            return False
        for old in [k for k, v in bindings.items() if v == actual.target.name]:
            del bindings[old]
        bindings[template.target.name] = actual.target.name
        return _match(template.func, actual.func, bindings, hoisted)
    if isinstance(template, A.Function):
        if not isinstance(actual, A.Function) or template.is_vararg != actual.is_vararg or len(template.params) != len(actual.params):
            return False
        inner = dict(bindings)
        for t, a in zip(template.params, actual.params):
            for old in [k for k, v in inner.items() if v == a]:
                del inner[old]
            inner[t] = a
        return _match(template.body, actual.body, inner, hoisted)
    if isinstance(template, A.NumericFor):
        if not isinstance(actual, A.NumericFor) or not all(_match(t, a, bindings, hoisted) for t, a in
                ((template.start, actual.start), (template.stop, actual.stop), (template.step, actual.step))):
            return False
        inner = {k: v for k, v in bindings.items() if v != actual.var}
        inner[template.var] = actual.var
        return _match(template.body, actual.body, inner, hoisted)
    if isinstance(template, list):
        return isinstance(actual, list) and len(template) == len(actual) and all(_match(t, a, bindings, hoisted) for t, a in zip(template, actual))
    if isinstance(template, tuple):
        return isinstance(actual, tuple) and len(template) == len(actual) and all(_match(t, a, bindings, hoisted) for t, a in zip(template, actual))
    if isinstance(template, A.Node):
        if type(template) is not type(actual):
            return False
        for field in dataclasses.fields(template):
            if field.name in ('line', 'raw'):
                continue
            if not _match(getattr(template, field.name), getattr(actual, field.name), bindings, hoisted):
                return False
        return True
    return type(template) is type(actual) and template == actual


def classify(stmts, roles, hoisted):
    block = A.Block(stmts)
    matches = [kind for kind, template in TEMPLATE_AST.items() if _match(template, block, dict(roles), hoisted)]
    if len(matches) != 1:
        raise InvalidImage('unsupported or ambiguous handler segment')
    return matches[0]


def split_superoperator(block, roles):
    statements = list(block.stmts)
    hoisted = set()
    while statements and isinstance(statements[0], A.LocalAssign) and not statements[0].values:
        hoisted.update(statements.pop(0).names)
    if hoisted.intersection(roles.values()):
        raise InvalidImage('superoperator locals shadow a VM role')
    result, segment = [], []
    i = 0
    while i < len(statements):
        t, v = assignment(statements[i])
        advance = (name(t, roles['InstrPoint']) and isinstance(v, A.BinOp) and v.op == '+'
                   and name(v.left, roles['InstrPoint']) and number(v.right, 1))
        if advance:
            if i + 1 >= len(statements):
                raise InvalidImage('incomplete superoperator advance')
            target, value = assignment(statements[i + 1])
            if not (name(target, roles['Inst']) and isinstance(value, A.Index) and name(value.obj, roles['Instr']) and name(value.key, roles['InstrPoint'])):
                raise InvalidImage('invalid superoperator fetch')
            if not segment:
                raise InvalidImage('empty superoperator segment')
            result.append(classify(segment, roles, hoisted)); segment = []; i += 2
        else:
            segment.append(statements[i]); i += 1
    if not segment:
        raise InvalidImage('empty final superoperator segment')
    result.append(classify(segment, roles, hoisted))
    return result


def lua_string(value):
    return '"' + ''.join(chr(c) if 32 <= c <= 126 and c not in (34, 92) else f'\\{c:03d}' for c in value) + '"'


def literal(entry):
    if entry['kind'] == 'string':
        return lua_string(base64.b64decode(entry['base64'], validate=True))
    if entry['kind'] == 'boolean':
        return 'true' if entry['value'] else 'false'
    if entry['kind'] == 'number':
        value = struct.unpack('<d', bytes.fromhex(entry['little_endian_hex']))[0]
        if not math.isfinite(value):
            raise InvalidImage('nonfinite constant is not safely representable')
        return repr(value)
    raise InvalidImage('unsupported constant')


def recover(source, profile, chunk):
    if profile['preserve_line_info'] or chunk['functions'] or chunk['parameters'] != 0:
        raise InvalidImage('source candidate refuses line-info wrapper, child functions or parameters')
    if len(chunk['instructions']) > MAX_INSTRUCTIONS:
        raise InvalidImage('instruction limit exceeded')
    inferred = infer_profile(source)
    ignored = {'StringTable', 'LineInfo'}
    if any(profile[k] != inferred[k] for k in ('primary_xor_key', 'instruction_xor_key1', 'instruction_xor_key2', 'constant_mapping', 'preserve_line_info')) or [x for x in profile['chunk_steps'] if x not in ignored] != [x for x in inferred['chunk_steps'] if x not in ignored]:
        raise InvalidImage('profile does not match the source candidate')
    from image import decode_image, extract_candidate
    if decode_image(extract_candidate(source), inferred) != chunk:
        raise InvalidImage('prototype does not match the source candidate')
    tree = parse_source(source)
    roles, root = roles_for(tree)
    verify_scaffold(tree, inferred)
    enum, dispatch_root = find_dispatch(tree)
    if root is not dispatch_root:
        raise InvalidImage('dispatch loop does not belong to candidate wrapper')
    lines, regs = [], set()
    pc = 0
    instructions = chunk['instructions']
    done = False
    visited = set()
    while pc < len(instructions) and not done:
        handler = select_handler(root, enum, instructions[pc]['virtual_opcode'])
        kinds = split_superoperator(handler, roles)
        if pc + len(kinds) > len(instructions):
            raise InvalidImage('superoperator exceeds instruction stream')
        for position, kind in enumerate(kinds):
            if pc in visited:
                raise InvalidImage('source candidate refuses loops or repeated instruction words')
            visited.add(pc)
            ins = instructions[pc]; pc += 1
            a, b = ins['a'], ins['b']
            if kind == 'JMP':
                if position != len(kinds) - 1:
                    raise InvalidImage('jump inside a superoperator is not its last segment')
                pc += b
                if not 0 <= pc < len(instructions):
                    raise InvalidImage('jump target out of range')
                break
            if kind == 'RETURN0':
                done = True; lines.append('return'); break
            if kind == 'RETURN_FIXED':
                if not (0 <= a <= 255 and 2 <= b <= 256 and a + b - 2 <= 255):
                    raise InvalidImage('unsupported return register range')
                result_regs = list(range(a, a + b - 1)); regs.update(result_regs)
                lines.append(f'return _unpack({{{", ".join("r" + str(r) for r in result_regs)}}}, 1, {len(result_regs)})')
                done = True; break
            if not 0 <= a <= 255:
                raise InvalidImage('register index exceeds Lua 5.1 limit')
            regs.add(a)
            if kind in ('LOADK', 'GETGLOBAL', 'SETGLOBAL'):
                if not 1 <= b <= len(chunk['constants']):
                    raise InvalidImage('constant index out of range')
                entry = chunk['constants'][b - 1]
                if kind in ('GETGLOBAL', 'SETGLOBAL') and entry['kind'] != 'string':
                    raise InvalidImage('global name is not a string')
                value = literal(entry)
                if kind == 'SETGLOBAL':
                    lines.append(f'_env[{value}] = r{a}')
                else:
                    lines.append(f'r{a} = ' + (f'_env[{value}]' if kind == 'GETGLOBAL' else value))
            elif kind == 'MOVE':
                if not 0 <= b <= 255: raise InvalidImage('register index out of range')
                regs.add(b); lines.append(f'r{a} = r{b}')
            elif kind == 'LOADBOOL':
                lines.append(f'r{a} = ' + ('true' if b != 0 else 'false'))
            elif kind == 'LOADNIL':
                if not 0 <= b <= 255: raise InvalidImage('register index out of range')
                for reg in range(a, b + 1):
                    regs.add(reg); lines.append(f'r{reg} = nil')
            elif kind == 'NEWTABLE':
                lines.append(f'r{a} = {{}}')
            elif kind in UNARY:
                if not 0 <= b <= 255: raise InvalidImage('register index out of range')
                regs.add(b); lines.append(f'r{a} = {UNARY[kind]}r{b}')
            elif '_' in kind and kind.split('_')[0] in BINARY:
                op, kinds = kind.split('_')
                c = ins['c']
                if c is None: raise InvalidImage('missing C operand')
                def operand(which, idx):
                    if which == 'R':
                        if not 0 <= idx <= 255: raise InvalidImage('register index out of range')
                        regs.add(idx); return f'r{idx}'
                    if not 1 <= idx <= len(chunk['constants']): raise InvalidImage('constant index out of range')
                    return literal(chunk['constants'][idx - 1])
                left, right = operand(kinds[0], b), operand(kinds[1], c)
                # Temporaries prevent a Lua compiler from folding literal-only
                # operations or reordering observable metamethod invocation.
                lines.append(f'do local _left, _right = {left}, {right}; r{a} = _left {BINARY[op]} _right end')
            elif kind.startswith(('GETTABLE_', 'SETTABLE_')):
                c = ins['c']
                if c is None: raise InvalidImage('missing C operand')
                def operand(which, idx):
                    if which == 'R':
                        if not 0 <= idx <= 255: raise InvalidImage('register index out of range')
                        regs.add(idx); return f'r{idx}'
                    if not 1 <= idx <= len(chunk['constants']): raise InvalidImage('constant index out of range')
                    return literal(chunk['constants'][idx - 1])
                op, kinds = kind.split('_')
                if op == 'GETTABLE':
                    if not 0 <= b <= 255: raise InvalidImage('register index out of range')
                    regs.add(b); lines.append(f'r{a} = r{b}[{operand(kinds, c)}]')
                else:
                    lines.append(f'r{a}[{operand(kinds[0], b)}] = {operand(kinds[1], c)}')
            elif kind in ('CALL_NORESULT', 'CALL_FIXED', 'CALL_ZEROARGS_FIXED'):
                if kind == 'CALL_ZEROARGS_FIXED':
                    if b != 1: raise InvalidImage('unsupported zero-argument call')
                    expr = f'r{a}()'
                else:
                    if not 2 <= b <= 256 or a + b - 1 > 255:
                        raise InvalidImage('unsupported call argument range')
                    args = list(range(a + 1, a + b)); regs.update(args)
                    expr = f'r{a}(_unpack({{{", ".join("r"+str(r) for r in args)}}}, 1, {len(args)}))'
                if kind == 'CALL_NORESULT':
                    lines.append(expr)
                else:
                    c = ins['c']
                    if c is None or not 2 <= c <= 256 or a + c - 2 > 255:
                        raise InvalidImage('unsupported call result range')
                    results = list(range(a, a + c - 1)); regs.update(results)
                    assigns = '; '.join(f'r{reg} = _results[{i}]' for i, reg in enumerate(results, 1))
                    lines.append(f'do local _results = {{{expr}}}; {assigns} end')
    if not done:
        raise InvalidImage('source candidate requires a fixed return')
    # Fixed number of synthetic local registers; emit declarations in groups to
    # avoid Lua's per-statement grammar and local limits. Lua 5.1 allows 200.
    if len(regs) > 180:
        raise InvalidImage('too many registers for Lua local-variable limit')
    prefix = ['-- Unverified source candidate; synthetic register names.', 'local _unpack = unpack', 'local _env = (getfenv or function() return _ENV end)()']
    if regs:
        prefix.append('local ' + ', '.join('r' + str(r) for r in sorted(regs)))
    result = '\n'.join(prefix + lines) + '\n'
    if len(result.encode()) > MAX_OUTPUT:
        raise InvalidImage('source candidate exceeds output limit')
    return result
