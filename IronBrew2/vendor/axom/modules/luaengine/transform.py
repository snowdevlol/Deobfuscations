import re
import struct
from utils.eval import decompress, decode, gbit, bxor
from utils.codec import decompilechunk, serializeluac


def unwrapexpr(node):
    while isinstance(node, dict) and node.get("Type") == "ParenExpr":
        node = node["Expression"]
    return node


def extractbytestring(strnode):
    src = strnode["Token"]["Source"]
    m = re.search(r"[A-Za-z0-9\\]+=*", src)
    return m.group(0) if m else src


def verifiedunpack(statements, alias):
    """Accept only a stable local alias of standard Lua unpack."""
    definition = next(
        (
            stat
            for stat in statements
            if stat.get("Type") == "LocalVarStat"
            and len(stat.get("VarList", [])) == len(stat.get("ExprList", [])) == 1
            and stat["VarList"][0]["Source"] == alias
        ),
        None,
    )
    if definition is None:
        return False

    def isglobal(node, name):
        node = unwrapexpr(node)
        return (
            node.get("Type") == "VariableExpr"
            and node.get("Variable", {}).get("Name") == name
            and node.get("Variable", {}).get("Type") == "Global"
        )

    expr = unwrapexpr(definition["ExprList"][0])
    valid = isglobal(expr, "unpack")
    if expr.get("Type") == "BinopExpr" and expr["Token_Op"]["Source"] == "or":
        right = unwrapexpr(expr["Rhs"])
        valid = (
            isglobal(expr["Lhs"], "unpack")
            and right.get("Type") == "FieldExpr"
            and isglobal(right["Base"], "table")
            and right["Field"]["Source"] == "unpack"
        )
    if not valid:
        return False
    stack, seen = [statements], set()
    while stack:
        node = stack.pop()
        if not isinstance(node, (dict, list)) or id(node) in seen:
            continue
        seen.add(id(node))
        if isinstance(node, list):
            for stat in node:
                if (
                    isinstance(stat, dict)
                    and stat.get("Type") == "FunctionStat"
                    and stat.get("NameChain")
                    and stat["NameChain"][0].get("Source") == alias
                ):
                    return False
            stack.extend(node)
            continue
        if node.get("Type") == "AssignmentStat":
            for lhs in node.get("Lhs", []):
                lhs = unwrapexpr(lhs)
                if (
                    lhs.get("Type") == "VariableExpr"
                    and lhs.get("Variable", {}).get("Name") == alias
                ):
                    return False
        stack.extend(node.values())
    return True


def identifyresultpack(statements, wbody):
    def var(node):
        node = unwrapexpr(node)
        return (
            node.get("Variable", {}).get("Name")
            if node.get("Type") == "VariableExpr"
            else None
        )

    selects = set()
    for stat in statements:
        if (
            stat.get("Type") == "LocalVarStat"
            and len(stat.get("VarList", [])) == len(stat.get("ExprList", [])) == 1
            and var(stat["ExprList"][0]) == "select"
        ):
            selects.add(stat["VarList"][0]["Source"])
    packs = set()
    for stat in statements:
        if stat.get("Type") != "LocalFunctionStat":
            continue
        fn = stat["FunctionStat"]
        if [x["Source"] for x in fn.get("ArgList", [])] != ["..."]:
            continue
        body = fn["Body"]["StatementList"]
        if len(body) != 1 or body[0].get("Type") != "ReturnStat":
            continue
        vals = body[0].get("ExprList", [])
        if len(vals) != 2:
            continue
        table, call = map(unwrapexpr, vals)
        entries = (
            table.get("EntryList", []) if table.get("Type") == "TableLiteral" else []
        )
        if (
            len(entries) != 1
            or entries[0].get("EntryType") != "Value"
            or unwrapexpr(entries[0]["Value"]).get("Type") != "DotsExpr"
        ):
            continue
        if call.get("Type") != "CallExpr" or var(call["Base"]) not in selects:
            continue
        args = call["FunctionArguments"].get("ArgList", [])
        if (
            len(args) != 2
            or unwrapexpr(args[0]).get("Type") != "StringLiteral"
            or unwrapexpr(args[0]).get("Source") != "#"
            or unwrapexpr(args[1]).get("Type") != "DotsExpr"
        ):
            continue
        packs.add(fn["NameChain"][0]["Source"])
    aliases = {
        s["VarList"][0]["Source"]: var(s["ExprList"][0])
        for s in wbody
        if s.get("Type") == "LocalVarStat"
        and len(s.get("VarList", [])) == len(s.get("ExprList", [])) == 1
        and var(s["ExprList"][0]) in packs
    }
    if not aliases:
        return None
    # Renaming gives each local a unique identity. Reject any assignment to
    # the pack helper, its alias, or the saved select binding.
    watched = selects | packs | set(aliases)
    stack = [statements]
    seen = set()
    mutated = set()
    while stack:
        node = stack.pop()
        if not isinstance(node, (dict, list)) or id(node) in seen:
            continue
        seen.add(id(node))
        if isinstance(node, list):
            for stat in node:
                if isinstance(stat, dict) and stat.get("Type") == "FunctionStat":
                    chain = stat.get("NameChain", [])
                    if chain and chain[0].get("Source") in watched:
                        mutated.add(chain[0]["Source"])
            stack.extend(node)
            continue
        if node.get("Type") == "AssignmentStat":
            mutated.update(var(x) for x in node.get("Lhs", []) if var(x) in watched)
        stack.extend(node.values())
    good = [
        alias
        for alias, pack in aliases.items()
        if not ({alias, pack} & mutated) and not (selects & mutated)
    ]
    return good[0] if len(good) == 1 else None


def identifyvarargstate(
    statements, wbody, wrap, pcountloop, varargvar, stkvar, resultpack
):
    """Identify the unmodified VM vararg table and count, or fail closed."""
    if not resultpack or not varargvar:
        return None, None
    varargsz = None
    idx = wbody.index(pcountloop)
    if idx + 1 < len(wbody):
        stat = wbody[idx + 1]
        if (
            stat.get("Type") == "LocalVarStat"
            and len(stat.get("VarList", [])) == len(stat.get("ExprList", [])) == 1
        ):
            expr = unwrapexpr(stat["ExprList"][0])
            condition = unwrapexpr(pcountloop["Body"]["StatementList"][0]["Condition"])
            hi = unwrapexpr(pcountloop["RangeList"][1])
            left = unwrapexpr(expr.get("Lhs", {}))
            one = unwrapexpr(expr.get("Rhs", {}))

            def getvar(n):
                return (
                    n.get("Variable", {}).get("Name")
                    if n.get("Type") == "VariableExpr"
                    else None
                )

            if (
                expr.get("Type") == "BinopExpr"
                and expr["Token_Op"]["Source"] == "+"
                and left.get("Type") == "BinopExpr"
                and left["Token_Op"]["Source"] == "-"
                and getvar(unwrapexpr(left["Lhs"])) == getvar(hi)
                and getvar(hi)
                and getvar(unwrapexpr(left["Rhs"]))
                == getvar(unwrapexpr(condition.get("Rhs", {})))
                and getvar(unwrapexpr(left["Rhs"]))
                and one.get("Type") == "NumberLiteral"
                and one["Token"]["Source"] == "1"
            ):
                varargsz = stat["VarList"][0]["Source"]
    if varargsz and varargvar and resultpack:
        # Prove the exact argument split and count instead of trusting an
        # arbitrary table/size expression found near the interpreter loop.
        from modules.luaengine.flatten import strictloopmatch
        from utils import asttools as parser

        def variable(node):
            node = unwrapexpr(node)
            return (
                node.get("Variable", {}).get("Name")
                if node.get("Type") == "VariableExpr"
                else None
            )

        def definition(body, name):
            return next(
                (
                    s
                    for s in body
                    if s.get("Type") == "LocalVarStat"
                    and len(s.get("VarList", [])) == len(s.get("ExprList", [])) == 1
                    and s["VarList"][0]["Source"] == name
                ),
                None,
            )

        try:
            loopif = pcountloop["Body"]["StatementList"][0]
            loopidx = pcountloop["VarList"][0]["Source"]
            count = variable(pcountloop["RangeList"][1])
            params = variable(unwrapexpr(loopif["Condition"])["Rhs"])
            initwrite = loopif["Body"]["StatementList"][0]
            args = variable(unwrapexpr(initwrite["Rhs"][0])["Base"])
            if not all((loopidx, count, params, args)):
                raise ValueError("missing vararg binding")
            example = (
                f"for {loopidx}=0,{count} do if {loopidx}>={params} then "
                f"{varargvar}[{loopidx}-{params}]={args}[{loopidx}+1] else "
                f"{stkvar}[{loopidx}]={args}[{loopidx}+1] end end"
            )
            known = frozenset((loopidx, count, params, args, varargvar, stkvar))
            if not strictloopmatch(
                [pcountloop], parser.loadast(example)["StatementList"], known
            ):
                raise ValueError("unproven vararg split")
            vardef, argdef, countdef, paramdef = (
                definition(wbody, x) for x in (varargvar, args, count, params)
            )
            if not all((vardef, argdef, countdef, paramdef)):
                raise ValueError("unproven vararg declarations")
            varvalue = unwrapexpr(vardef["ExprList"][0])
            argvalue = unwrapexpr(argdef["ExprList"][0])
            entries = (
                argvalue.get("EntryList", [])
                if argvalue.get("Type") == "TableLiteral"
                else []
            )
            if (
                varvalue.get("Type") != "TableLiteral"
                or varvalue.get("EntryList")
                or len(entries) != 1
                or entries[0].get("EntryType") != "Value"
                or unwrapexpr(entries[0]["Value"]).get("Type") != "DotsExpr"
            ):
                raise ValueError("unproven vararg tables")
            countvalue = unwrapexpr(countdef["ExprList"][0])
            selcall = unwrapexpr(countvalue["Lhs"])
            selargs = selcall["FunctionArguments"]["ArgList"]
            selectnames = {
                s["VarList"][0]["Source"]
                for s in statements
                if s.get("Type") == "LocalVarStat"
                and len(s.get("VarList", [])) == len(s.get("ExprList", [])) == 1
                and variable(s["ExprList"][0]) == "select"
            }
            if (
                countvalue.get("Type") != "BinopExpr"
                or countvalue["Token_Op"]["Source"] != "-"
                or unwrapexpr(countvalue["Rhs"]).get("Source") != "1"
                or selcall.get("Type") != "CallExpr"
                or variable(selcall["Base"]) not in selectnames
                or len(selargs) != 2
                or unwrapexpr(selargs[0]).get("Type") != "StringLiteral"
                or unwrapexpr(selargs[0]).get("Source") != "#"
                or unwrapexpr(selargs[1]).get("Type") != "DotsExpr"
            ):
                raise ValueError("unproven argument count")
            rawparam = variable(paramdef["ExprList"][0])
            outerdef = definition(
                wrap["FunctionStat"]["Body"]["StatementList"], rawparam
            )
            outerexpr = unwrapexpr(outerdef["ExprList"][0])
            if (
                outerexpr.get("Type") != "IndexExpr"
                or variable(outerexpr["Base"])
                != wrap["FunctionStat"]["ArgList"][0]["Source"]
                or unwrapexpr(outerexpr["Index"]).get("Source") != "4"
            ):
                raise ValueError("unproven parameter count")
        except (KeyError, IndexError, TypeError, StopIteration, ValueError):
            varargsz = None
    if varargsz and varargvar and resultpack:
        watched_values = {varargvar, varargsz, args, count, params, rawparam}
        tables = {varargvar, args}
        stack = [(statements, None, None)]
        seen = set()
        invalid = False
        while stack:
            node, parent, key = stack.pop()
            if not isinstance(node, (list, dict)) or id(node) in seen:
                continue
            seen.add(id(node))
            if isinstance(node, list):
                for item in node:
                    if (
                        isinstance(item, dict)
                        and item.get("Type") == "FunctionStat"
                        and item.get("NameChain")
                        and item["NameChain"][0].get("Source") in watched_values
                    ):
                        invalid = True
                    stack.append((item, node, None))
                continue
            if (
                node.get("Type") == "VariableExpr"
                and node.get("Variable", {}).get("Name") in tables
            ):
                if not (
                    isinstance(parent, dict)
                    and parent.get("Type") == "IndexExpr"
                    and key == "Base"
                ):
                    invalid = True
            if node.get("Type") == "AssignmentStat":
                for lhs in node.get("Lhs", []):
                    lhs = unwrapexpr(lhs)
                    if (
                        lhs.get("Type") == "VariableExpr"
                        and lhs.get("Variable", {}).get("Name") in watched_values
                    ):
                        invalid = True
                    if (
                        lhs.get("Type") == "IndexExpr"
                        and variable(lhs["Base"]) in tables
                    ):
                        if not (
                            variable(lhs["Base"]) == varargvar and node is initwrite
                        ):
                            invalid = True
            stack.extend((v, node, k) for k, v in node.items())
        if invalid:
            varargsz = None
            varargvar = None

    return (varargvar, varargsz) if varargvar and varargsz else (None, None)


def extractcontext(statements, flag=True):
    isaztup = len(statements) > 0 and statements[0].get("Type") == "ReturnStat"

    if isaztup:
        expr = statements[0]["ExprList"][0]
        base = expr.get("Base", expr)
        base = unwrapexpr(base)
        statements = base["Body"]["StatementList"]

    functions = [s for s in statements if s.get("Type") == "LocalFunctionStat"]
    variables = [s for s in statements if s.get("Type") == "LocalVarStat"]

    gbits16 = None
    for s in functions:
        bodystmts = s["FunctionStat"]["Body"]["StatementList"]
        for x in bodystmts:
            if x.get("Type") == "AssignmentStat" and x.get("Rhs"):
                rhs0 = x["Rhs"][0]
                if rhs0.get("Type") == "BinopExpr" and rhs0["Rhs"].get("Type") == "NumberLiteral" and rhs0["Rhs"]["Token"]["Source"] == "2":
                    gbits16 = s
                    break
        if gbits16 is not None:
            break

    version = f"{'AztupBrew' if isaztup else 'IronBrew'} V2.7.{2 if isaztup else (1 if gbits16 else 0)}"

    gbits32 = None
    for s in functions:
        bodystmts = s["FunctionStat"]["Body"]["StatementList"]
        if len(bodystmts) > 1 and bodystmts[1].get("Type") == "AssignmentStat":
            rhs0 = bodystmts[1]["Rhs"][0]
            if rhs0.get("Type") == "CallExpr" and len(rhs0["FunctionArguments"].get("ArgList", [])) >= 2:
                gbits32 = s
                break

    xorkey = int(gbits32["FunctionStat"]["Body"]["StatementList"][1]["Rhs"][0]["FunctionArguments"]["ArgList"][1]["Token"]["Source"])

    compression = len(functions[0]["FunctionStat"]["Body"]["StatementList"]) >= 3

    bytestring = ""
    if compression:
        for s in variables:
            if s.get("ExprList") and s["ExprList"][0].get("Type") == "CallExpr":
                args = s["ExprList"][0]["FunctionArguments"].get("ArgList", [])
                if args and args[0].get("Type") == "StringLiteral":
                    bytestring = extractbytestring(args[0])
                    break
    if not bytestring:
        for s in variables:
            if s.get("ExprList") and s["ExprList"][0].get("Type") == "StringLiteral":
                literal = s["ExprList"][0]
                # Long-bracket strings do not interpret backslash escapes. The
                # uncompressed generator uses short quoted byte literals only.
                if literal.get("StringStyle") != "short":
                    raise ValueError("unsupported uncompressed byte-string literal")
                bytestring = literal["Token"]["Source"]
                compression = False
                break

    bytecode = decompress(bytestring, xorkey) if compression else decode(bytestring, xorkey)

    deserializefn = None
    for s in functions:
        bodystmts = s["FunctionStat"]["Body"]["StatementList"]
        forcount = sum(1 for st in bodystmts if st.get("Type") == "NumericForStat")
        if forcount > 1:
            deserializefn = s
            break

    dbody = deserializefn["FunctionStat"]["Body"]["StatementList"]
    dname = deserializefn["FunctionStat"]["NameChain"][0]["Source"]

    bformat = []
    cformat = {}
    primary = xorkey
    secondary = 0
    tertiary = 0

    for operation in dbody:
        typ = operation.get("Type")
        if typ == "NumericForStat" and operation["RangeList"][1].get("Type") == "VariableExpr":
            bformat.append("Constants")
            ifstats = [st for st in operation["Body"]["StatementList"] if st.get("Type") == "IfStat"]
            if len(ifstats) > 1:
                cformat["Bool"] = int(unwrapexpr(ifstats[0]["Condition"])["Rhs"]["Token"]["Source"])
                cformat["Float"] = int(unwrapexpr(ifstats[1]["Condition"])["Rhs"]["Token"]["Source"])
                cformat["String"] = int(unwrapexpr(ifstats[2]["Condition"])["Rhs"]["Token"]["Source"])
            else:
                checks = ifstats[0]
                clauses = checks.get("ElseClauseList", [])
                cformat["Bool"] = int(unwrapexpr(checks["Condition"])["Rhs"]["Token"]["Source"])
                cformat["Float"] = int(unwrapexpr(clauses[0]["Condition"])["Rhs"]["Token"]["Source"])
                cformat["String"] = int(unwrapexpr(clauses[1]["Condition"])["Rhs"]["Token"]["Source"])
        elif typ == "NumericForStat" and operation["Body"]["StatementList"] and operation["Body"]["StatementList"][0].get("Type") == "LocalVarStat":
            bformat.append("Instructions")
            if version == "IronBrew V2.7.0":
                callvars = [
                    st for st in operation["Body"]["StatementList"]
                    if st.get("Type") == "LocalVarStat" and st.get("ExprList") and st["ExprList"][0].get("Type") == "CallExpr"
                ]
                if len(callvars) >= 2:
                    secondary = int(callvars[0]["ExprList"][0]["FunctionArguments"]["ArgList"][1]["Token"]["Source"])
                    tertiary = int(callvars[1]["ExprList"][0]["FunctionArguments"]["ArgList"][1]["Token"]["Source"])
        elif (
            typ == "NumericForStat"
            and operation["Body"]["StatementList"]
            and operation["Body"]["StatementList"][0].get("Type") == "AssignmentStat"
            and operation["Body"]["StatementList"][0]["Rhs"][0].get("Type") == "CallExpr"
            and operation["Body"]["StatementList"][0]["Rhs"][0]["Base"]["Token"]["Source"] == dname
        ):
            bformat.append("Prototypes")
        elif typ == "NumericForStat":
            bformat.append("Debug")
        elif typ == "AssignmentStat":
            rhstype = operation["Rhs"][0].get("Type")
            if rhstype == "CallExpr":
                bformat.append("Parameters")
            elif rhstype == "VariableExpr":
                continue

    wrap = None
    for s in functions:
        bodystmts = s["FunctionStat"]["Body"]["StatementList"]
        if bodystmts and bodystmts[-1].get("Type") == "ReturnStat" and bodystmts[-1].get("ExprList"):
            retexpr = unwrapexpr(bodystmts[-1]["ExprList"][0])
            if retexpr.get("Type") == "FunctionLiteral":
                wrap = s
                break
    if wrap is None:
        for s in functions:
            if len(s["FunctionStat"].get("ArgList", [])) == 3:
                wrap = s
                break

    retfn = unwrapexpr(wrap["FunctionStat"]["Body"]["StatementList"][-1]["ExprList"][0])
    wbody = retfn["Body"]["StatementList"]

    whilestat = next((s for s in wbody if s.get("Type") == "WhileStat"), None)
    if whilestat is None:
        for s in wbody:
            if s.get("Type") == "LocalFunctionStat":
                innerstmts = s["FunctionStat"]["Body"]["StatementList"]
                whilestat = next((x for x in innerstmts if x.get("Type") == "WhileStat"), None)
                if whilestat is not None:
                    wbody = wbody + innerstmts
                    break

    interpreter = whilestat["Body"]["StatementList"]
    pcountloop = next(s for s in wbody if s.get("Type") == "NumericForStat")

    pcvar = next(
        s["VarList"][0]["Source"]
        for s in wbody
        if s.get("Type") == "LocalVarStat"
        and s.get("ExprList")
        and s["ExprList"][0].get("Type") == "NumberLiteral"
        and s["ExprList"][0]["Token"]["Source"] == "1"
    )
    topvar = next(
        s["VarList"][0]["Source"]
        for s in wbody
        if s.get("Type") == "LocalVarStat"
        and s.get("ExprList")
        and (
            (s["ExprList"][0].get("Type") == "UnopExpr" and s["ExprList"][0]["Rhs"]["Token"]["Source"] == "1")
            or (s["ExprList"][0].get("Type") == "NumberLiteral" and s["ExprList"][0]["Token"]["Source"] == "-1")
        )
    )
    stkvar = pcountloop["Body"]["StatementList"][0]["ElseClauseList"][0]["Body"]["StatementList"][0]["Lhs"][0]["Base"]["Token"]["Source"]
    try:
        varargvar = pcountloop["Body"]["StatementList"][0]["Body"]["StatementList"][0]["Lhs"][0]["Base"]["Token"]["Source"]
    except (KeyError, IndexError, TypeError):
        varargvar = None

    constvar = None
    if version == "IronBrew V2.7.0":
        firstdef = next(
            (
                s for s in wrap["FunctionStat"]["Body"]["StatementList"]
                if s.get("Type") == "LocalVarStat"
                and s.get("ExprList")
                and s["ExprList"][0].get("Type") == "IndexExpr"
                and s["ExprList"][0]["Index"]["Token"]["Source"] == "2"
            ),
            None,
        )
        if firstdef is not None:
            firstname = firstdef["VarList"][0]["Source"]
            seconddef = next(
                (
                    s for s in wbody
                    if s.get("Type") == "LocalVarStat"
                    and s.get("ExprList")
                    and s["ExprList"][0].get("Type") == "VariableExpr"
                    and s["ExprList"][0]["Variable"]["Name"] == firstname
                ),
                None,
            )
            if seconddef is not None:
                constvar = seconddef["VarList"][0]["Source"]

    unpackvar = "unpack"
    for s in variables:
        if s.get("ExprList"):
            e0 = s["ExprList"][0]
            if (
                e0.get("Type") == "BinopExpr"
                and e0["Rhs"].get("Type") == "FieldExpr"
                and e0["Token_Op"]["Source"] == "or"
            ) or (
                e0.get("Type") == "VariableExpr"
                and e0["Variable"]["Name"].lower() == "unpack"
            ):
                unpackvar = s["VarList"][0]["Source"]
                break

    resultpack = (
        identifyresultpack(statements, wbody)
        if version == "IronBrew V2.7.0" and verifiedunpack(statements, unpackvar)
        else None
    )
    varargvar, varargsz = identifyvarargstate(
        statements, wbody, wrap, pcountloop, varargvar, stkvar, resultpack)

    print(" ok")
    return {
        "Version": version,
        "BytecodeFormat": bformat,
        "ConstantFormat": cformat,
        "Bytecode": bytecode,
        "Tokens": {
            "Clauses": next((s for s in interpreter if s.get("Type") == "IfStat"), None),
            "Top": topvar,
            "Stk": stkvar,
            "Env": wrap["FunctionStat"]["ArgList"][2]["Source"],
            "Wrap": wrap["FunctionStat"]["NameChain"][0]["Source"],
            "Enum": interpreter[1]["Lhs"][0]["Variable"]["Name"],
            "Inst": interpreter[0]["Lhs"][0]["Variable"]["Name"],
            "Const": constvar,
            "Chunk": wrap["FunctionStat"]["ArgList"][0]["Source"],
            "Unpack": unpackvar,
            "ResultPack": resultpack,
            "Vararg": varargvar,
            "Varargsz": varargsz,
            "Upvalues": wrap["FunctionStat"]["ArgList"][1]["Source"],
            "InstrPoint": pcvar,
        },
        "Keys": {
            "Primary": primary,
            "Secondary": secondary,
            "Tertiary": tertiary,
        },
    }


def parsebytecode(vmstate, flag=True):
    buf = vmstate["Bytecode"]
    bformat = vmstate["BytecodeFormat"]
    cformat = vmstate["ConstantFormat"]
    version = vmstate["Version"]
    pos = 0
    curchunk = 0

    def readu8():
        nonlocal pos
        val = buf[pos]
        pos += 1
        return val

    def readu16():
        nonlocal pos
        val = struct.unpack("<H", buf[pos:pos + 2])[0]
        pos += 2
        return val

    def readu32():
        nonlocal pos
        val = struct.unpack("<I", buf[pos:pos + 4])[0]
        pos += 4
        return val

    def readf64():
        nonlocal pos
        val = struct.unpack("<d", buf[pos:pos + 8])[0]
        pos += 8
        return val

    def readstr(length):
        nonlocal pos
        raw = buf[pos:pos + length]
        pos += length
        return raw.decode("latin1")

    def deserializechunk():
        nonlocal curchunk
        constants = []
        instructions = []
        prototypes = []
        lineinfo = []
        top = (curchunk == 0)
        parameters = 0
        registers = set()
        curchunk += 1

        def addreg(r):
            if r is not None and abs(r) < 256:
                registers.add(abs(r))

        for step in bformat:
            if step == "Constants":
                count = readu32()
                for idx in range(count):
                    t = readu8()
                    if t == cformat.get("Bool"):
                        constants.append(bool(readu8() != 0))
                    elif t == cformat.get("Float"):
                        constants.append(readf64())
                    elif t == cformat.get("String"):
                        slen = readu32()
                        constants.append(readstr(slen))
                    else:
                        constants.append(None)
            elif step == "Instructions":
                count = readu32()
                for idx in range(count):
                    if version == "IronBrew V2.7.0":
                        data1 = bxor(readu32(), vmstate["Keys"]["Secondary"])
                        data2 = bxor(readu32(), vmstate["Keys"]["Tertiary"])
                        itype = gbit(data1, 1, 2)
                        opco = gbit(data2, 1, 11)
                        inst = {
                            "Enum": opco,
                            "Data": data2,
                            "A": gbit(data1, 3, 11),
                            "B": 0,
                            "C": 0,
                        }
                        if itype == 0:
                            inst["B"] = gbit(data1, 12, 20)
                            inst["C"] = gbit(data1, 21, 29)
                        elif itype == 1:
                            inst["B"] = gbit(data2, 12, 33)
                        elif itype == 2:
                            inst["B"] = gbit(data2, 12, 32) - 1048575
                        elif itype == 3:
                            inst["B"] = gbit(data2, 12, 32) - 1048575
                            inst["C"] = gbit(data1, 21, 29)
                        addreg(inst["A"])
                        addreg(inst["B"])
                        addreg(inst["C"])
                        instructions.append(inst)
                    else:
                        descriptor = readu8()
                        if (descriptor & 1) == 0:
                            inst = {
                                "Enum": readu16(),
                                "A": readu16(),
                                "B": 0,
                                "C": 0,
                                "Mask": (descriptor >> 3) & 7,
                            }
                            itype = (descriptor >> 1) & 3
                            if itype == 0:
                                inst["B"] = readu16()
                                inst["C"] = readu16()
                            elif itype == 1:
                                inst["B"] = readu32()
                            elif itype == 2:
                                inst["B"] = readu32() - 65536
                            elif itype == 3:
                                inst["B"] = readu32() - 65536
                                inst["C"] = readu16()
                            addreg(inst["A"])
                            addreg(inst["B"])
                            addreg(inst["C"])
                            instructions.append(inst)
                        else:
                            instructions.append({"Enum": -1, "A": 0, "B": 0, "C": 0, "IsData": True})
            elif step == "Prototypes":
                count = readu32()
                for idx in range(count):
                    prototypes.append(deserializechunk())
            elif step == "Parameters":
                parameters = readu8()
            elif step == "Debug":
                count = readu32()
                for idx in range(count):
                    lineinfo.append(readu32())

        return {
            "Constants": constants,
            "Instructions": instructions,
            "Prototypes": prototypes,
            "Parameters": parameters,
            "Registers": len(registers) + parameters,
            "LineInfo": lineinfo,
            "Top": top,
        }

    topchunk = deserializechunk()
    print(" ok")
    return {
        "Chunk": topchunk,
        "Tokens": vmstate["Tokens"],
        "Version": vmstate["Version"],
    }


def emitcode(vmstate):
    chunk = vmstate["Chunk"] if isinstance(vmstate, dict) and "Chunk" in vmstate else vmstate
    return decompilechunk(chunk)
