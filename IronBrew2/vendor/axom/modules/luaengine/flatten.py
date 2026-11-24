import os
import sys
from utils import asttools as parser
from utils.codec import instructionset, instructioncategories
from utils.eval import computeunary, computebinary

opcodetemplates = {}

filenametoopcode = {
    "move": "Move",
    "loadk": "LoadK",
    "loadbool": "LoadBool",
    "loadnil": "LoadNil",
    "getupval": "GetUpval",
    "getglobal": "GetGlobal",
    "gettable": "GetTable",
    "setglobal": "SetGlobal",
    "setupval": "SetUpval",
    "settable": "SetTable",
    "newtable": "NewTable",
    "self": "Self",
    "add": "Add",
    "sub": "Sub",
    "mul": "Mul",
    "div": "Div",
    "mod": "Mod",
    "pow": "Pow",
    "unm": "Unm",
    "not": "Not",
    "len": "Len",
    "concat": "Concat",
    "jmp": "Jmp",
    "eq": "Eq",
    "lt": "Lt",
    "le": "Le",
    "test": "Test",
    "testset": "TestSet",
    "call": "Call",
    "tailcall": "TailCall",
    "return": "Return",
    "loop": "ForLoop",
    "forloop": "ForLoop",
    "forprep": "ForPrep",
    "tforloop": "TForLoop",
    "setlist": "SetList",
    "close": "Close",
    "closure": "Closure",
    "vararg": "VarArg",
    "custom": "Move",
}


def buildliteral(n):
    if isinstance(n, float) and int(n) == n:
        n = int(n)
    s = str(n)
    return {
        "Type": "NumberLiteral",
        "Source": s,
        "Token": {"Type": "Number", "LeadingWhite": "", "Source": s},
        "GetFirstToken": lambda: None,
        "GetLastToken": lambda: None,
    }


aliasknown = None
aliasunknown = None
compiledtemplates = []
knowntokenset = frozenset()


def traceflow(enum, tokens, clause=None, parent=None):
    clause = clause or tokens["Clauses"]
    if clause is None:
        return parent
    cond = clause["Condition"]
    elseclauses = clause.get("ElseClauseList", [])
    if cond["Type"] != "BinopExpr" or cond["Lhs"]["Type"] != "VariableExpr":
        return parent
    if cond["Lhs"]["Variable"]["Name"] != tokens["Enum"]:
        return parent
    if cond["Rhs"]["Type"] == "UnopExpr":
        val = computeunary(cond["Rhs"])
        if val is not None:
            cond["Rhs"] = buildliteral(val)
        else:
            return None
    elif cond["Rhs"]["Type"] != "NumberLiteral":
        raise RuntimeError("unhandled comparison")

    def extractbody(c):
        stmts = c["Body"]["StatementList"]
        if stmts and stmts[0]["Type"] == "IfStat":
            return traceflow(enum, tokens, stmts[0], stmts)
        return stmts

    if computebinary(enum, cond["Token_Op"]["Source"], cond["Rhs"]["Token"]["Source"]):
        return extractbody(clause)

    for i in range(len(elseclauses)):
        clause = elseclauses[i]
        cond = clause.get("Condition")
        if clause["ClauseType"] == "elseif":
            if cond["Rhs"]["Type"] == "UnopExpr":
                val = computeunary(cond["Rhs"])
                if val is not None:
                    cond["Rhs"] = buildliteral(val)
                else:
                    return None
            elif cond["Rhs"]["Type"] != "NumberLiteral":
                raise RuntimeError("unhandled comparison")
            if computebinary(enum, cond["Token_Op"]["Source"], cond["Rhs"]["Token"]["Source"]):
                return extractbody(clause)
        elif clause["ClauseType"] == "else":
            return extractbody(clause)
    return None


def matchast(instructions, samplestmts, thorough):
    def match(a, b):
        if a["Type"] != b["Type"]:
            if b["Type"] == "NumberLiteral" and a["Type"] == "UnopExpr":
                val = computeunary(a)
                if val is not None:
                    a = buildliteral(val)
                else:
                    return False
            else:
                return False
        t = a["Type"]
        if t == "AssignmentStat":
            return listmatch(a["Rhs"], b["Rhs"]) and listmatch(a["Lhs"], b["Lhs"])
        elif t == "IndexExpr":
            names = True
            if thorough and "Variable" in a["Base"] and a["Base"]["Variable"] is not None and b["Base"]["Type"] == "VariableExpr":
                names = a["Base"]["Variable"]["Name"] == b["Base"]["Token"]["Source"]
            return names and match(a["Base"], b["Base"]) and match(a["Index"], b["Index"])
        elif t == "VariableExpr":
            # The VM stack and constant tables are not interchangeable. Even
            # a non-thorough template must bind known VM variables correctly;
            # otherwise a constant operand can be emitted as a register.
            if "Token" in b:
                bsrc = b["Token"]["Source"]
                if bsrc in knowntokenset:
                    return (a.get("Variable") or {}).get("Name") == bsrc
            return True
        elif t == "NumberLiteral":
            return a["Token"]["Source"] == b["Token"]["Source"]
        elif t == "LocalVarStat":
            return listmatch(a["ExprList"], b["ExprList"])
        elif t == "CallExprStat":
            e1 = a["Expression"]
            e2 = b["Expression"]
            return match(e1["Base"], e2["Base"]) and listmatch(e1["FunctionArguments"]["ArgList"], e2["FunctionArguments"]["ArgList"])
        elif t == "CallExpr":
            return match(a["Base"], b["Base"]) and listmatch(a["FunctionArguments"]["ArgList"], b["FunctionArguments"]["ArgList"])
        elif t == "BinopExpr":
            t1 = a["Token_Op"]
            t2 = b["Token_Op"]
            return t1["Source"] == t2["Source"] and match(a["Rhs"], b["Rhs"]) and match(a["Lhs"], b["Lhs"])
        elif t == "DoStat":
            return listmatch(a["Body"]["StatementList"], b["Body"]["StatementList"])
        elif t == "ReturnStat":
            return listmatch(a["ExprList"], b["ExprList"])
        elif t in ("NilLiteral", "BreakStat"):
            return True
        elif t == "TableLiteral":
            e1 = a.get("EntryList", a.get("Fields", []))
            e2 = b.get("EntryList", b.get("Fields", []))
            if len(e1) != len(e2):
                return False
            return all(match(x["Value"], y["Value"]) for x, y in zip(e1, e2))
        elif t == "NumericForStat":
            return listmatch(a["RangeList"], b["RangeList"]) and listmatch(a["Body"]["StatementList"], b["Body"]["StatementList"])
        elif t == "ParenExpr":
            return match(a["Expression"], b["Expression"])
        elif t == "UnopExpr":
            return a["Token_Op"]["Source"] == b["Token_Op"]["Source"] and match(a["Rhs"], b["Rhs"])
        elif t == "IfStat":
            if not match(a["Condition"], b["Condition"]):
                return False
            if thorough and not listmatch(a["Body"]["StatementList"], b["Body"]["StatementList"]):
                return False
            o1 = a["ElseClauseList"]
            o2 = b["ElseClauseList"]
            if len(o1) != len(o2):
                return False
            for i in range(len(o1)):
                if o1[i]["ClauseType"] != o2[i]["ClauseType"]:
                    return False
                if o1[i]["ClauseType"] == "elseif" and not match(o1[i]["Condition"], o2[i]["Condition"]):
                    return False
                if not listmatch(o1[i]["Body"]["StatementList"], b["ElseClauseList"][i]["Body"]["StatementList"]):
                    return False
            return listmatch(a["Body"]["StatementList"], b["Body"]["StatementList"])
        return False

    def listmatch(a, b):
        if len(a) != len(b):
            return False
        for i in range(len(a)):
            if not match(a[i], b[i]):
                return False
        return True

    return listmatch(instructions, samplestmts)


def strictloopmatch(instructions, templates, known=None):
    """Match legacy loop handlers with consistent, distinct local bindings.

    Unlike the upstream permissive matcher, this compares both branch
    conditions and binds every temporary to the same identifier throughout.
    Unknown syntax fails closed. Parentheses are insignificant in these
    arithmetic and indexing expressions.
    """
    bindings, reverse = {}, {}
    known = knowntokenset if known is None else known

    def bind(actual, expected):
        if not isinstance(actual, str) or not isinstance(expected, str):
            return False
        if expected in known:
            return actual == expected
        if actual in known:
            return False
        if expected in bindings:
            return bindings[expected] == actual
        if actual in reverse:
            return False
        bindings[expected] = actual
        reverse[actual] = expected
        return True

    def varname(node):
        return (node.get("Variable") or {}).get(
            "Name", (node.get("Token") or {}).get("Source")
        )

    def seq(actual, expected):
        return len(actual) == len(expected) and all(
            same(a, b) for a, b in zip(actual, expected)
        )

    def same(a, b):
        while a.get("Type") == "ParenExpr":
            a = a["Expression"]
        while b.get("Type") == "ParenExpr":
            b = b["Expression"]
        if a.get("Type") != b.get("Type"):
            return False
        typ = a.get("Type")
        if typ == "VariableExpr":
            return bind(varname(a), varname(b))
        if typ == "NumberLiteral":
            return a["Token"]["Source"] == b["Token"]["Source"]
        if typ == "IndexExpr":
            return same(a["Base"], b["Base"]) and same(a["Index"], b["Index"])
        if typ == "UnopExpr":
            return (a["Token_Op"]["Source"] == b["Token_Op"]["Source"]
                    and same(a["Rhs"], b["Rhs"]))
        if typ == "BinopExpr":
            return (
                a["Token_Op"]["Source"] == b["Token_Op"]["Source"]
                and same(a["Lhs"], b["Lhs"])
                and same(a["Rhs"], b["Rhs"])
            )
        if typ == "CallExpr":
            return (
                same(a["Base"], b["Base"])
                and a["FunctionArguments"]["CallType"]
                == b["FunctionArguments"]["CallType"]
                and seq(
                    a["FunctionArguments"].get("ArgList", []),
                    b["FunctionArguments"].get("ArgList", []),
                )
            )
        if typ == "TableLiteral":
            ae, be = a["EntryList"], b["EntryList"]
            return len(ae) == len(be) and all(
                x.get("EntryType") == y.get("EntryType") == "Value"
                and same(x["Value"], y["Value"])
                for x, y in zip(ae, be)
            )
        if typ == "NumericForStat":
            av, bv = a["VarList"], b["VarList"]
            return (
                len(av) == len(bv) == 1
                and bind(av[0]["Source"], bv[0]["Source"])
                and seq(a["RangeList"], b["RangeList"])
                and seq(a["Body"]["StatementList"], b["Body"]["StatementList"])
            )
        if typ == "CallExprStat":
            return same(a["Expression"], b["Expression"])
        if typ == "DoStat":
            return seq(a["Body"]["StatementList"], b["Body"]["StatementList"])
        if typ == "ReturnStat":
            return seq(a["ExprList"], b["ExprList"])
        if typ == "AssignmentStat":
            return seq(a["Lhs"], b["Lhs"]) and seq(a["Rhs"], b["Rhs"])
        if typ == "LocalVarStat":
            av, bv = a["VarList"], b["VarList"]
            return (
                len(av) == len(bv)
                and all(bind(x["Source"], y["Source"]) for x, y in zip(av, bv))
                and seq(a["ExprList"], b["ExprList"])
            )
        if typ == "IfStat":
            if not same(a["Condition"], b["Condition"]) or not seq(
                a["Body"]["StatementList"], b["Body"]["StatementList"]
            ):
                return False
            ac, bc = a["ElseClauseList"], b["ElseClauseList"]
            return len(ac) == len(bc) and all(
                x["ClauseType"] == y["ClauseType"]
                and (x["ClauseType"] == "else" or same(x["Condition"], y["Condition"]))
                and seq(x["Body"]["StatementList"], y["Body"]["StatementList"])
                for x, y in zip(ac, bc)
            )
        return False

    return seq(instructions, templates)


def local_top_source(instructions):
    """The discarded Top assignment may read a local, but not a global."""
    value = instructions[1]["Rhs"][0]
    while value.get("Type") == "ParenExpr":
        value = value["Expression"]
    return (
        value.get("Type") == "VariableExpr"
        and (value.get("Variable") or {}).get("Type") == "Local"
    )


def findmatchingtemplate(instructions, nolocal=False):
    for tmpl in compiledtemplates:
        v = tmpl["variant"]
        if "Match" in v and callable(v["Match"]):
            if v["Match"](instructions):
                return tmpl
        elif "String" in v:
            samplestmts = tmpl["astnolocal"] if nolocal else tmpl["astnormal"]
            if (strictloopmatch(instructions, samplestmts) if v.get("Strict")
                    else matchast(instructions, samplestmts, v.get("Thorough", False))):
                if v.get("StrictCheck") and not v["StrictCheck"](instructions):
                    continue
                return tmpl
    return None


def applytemplate(tmpl, operand, pc):
    inst = dict(operand)
    inst["PC"] = pc
    inst.setdefault("A", 0)
    inst.setdefault("B", 0)
    inst.setdefault("C", 0)
    res = tmpl["variant"]["Create"](inst)
    if isinstance(res, dict):
        inst = res
    opname = tmpl["opname"]
    inst["OpCode"] = instructionset.index(opname)
    inst["OpName"] = instructionset[inst["OpCode"]]
    inst["Type"] = instructioncategories[inst["OpCode"]]
    return inst


def issuperjump(s, tokens):
    if s["Type"] != "AssignmentStat" or not s.get("Rhs") or not s.get("Lhs"):
        return False
    r = s["Rhs"][0]
    l = s["Lhs"][0]
    return (
        r["Type"] == "BinopExpr"
        and r["Lhs"]["Type"] == "VariableExpr"
        and r["Lhs"]["Variable"]["Name"] == tokens["InstrPoint"]
        and r["Rhs"]["Type"] == "NumberLiteral"
        and r["Rhs"]["Token"]["Source"] == "1"
        and l["Type"] == "VariableExpr"
        and l["Variable"]["Name"] == tokens["InstrPoint"]
    )


def resolveinstruction(instructions, operands, pc, tokens, nolocal=False):
    tmpl = findmatchingtemplate(instructions, nolocal)
    if tmpl is not None:
        return applytemplate(tmpl, operands[pc], pc)

    if any(issuperjump(s, tokens) for s in instructions):
        container = {
            "Instructions": [],
            "SuperInstruction": True,
            "MatchedInstructions": [],
            "SubCount": sum(1 for s in instructions if issuperjump(s, tokens)),
        }
        sub = []
        container["Instructions"].append(sub)
        idx = 0
        while idx < len(instructions):
            stmt = instructions[idx]
            if issuperjump(stmt, tokens):
                idx += 2
                sub = []
                container["Instructions"].append(sub)
                continue
            elif stmt["Type"] == "LocalVarStat":
                idx += 1
                continue
            else:
                sub.append(stmt)
                idx += 1
        for i in range(len(container["Instructions"])):
            sublist = container["Instructions"][i]
            matched = resolveinstruction(sublist, operands, pc + i, tokens, True)
            if matched is not None:
                matched["Enum"] = i
                container["MatchedInstructions"].append(matched)
            else:
                container["MatchedInstructions"].append({
                    "PlaceHolder": True,
                    "Enum": i,
                })
        return container
    return None


def flatten(vmstate):
    global opcodetemplates, aliasknown, aliasunknown, compiledtemplates, knowntokenset
    version = vmstate["Version"]
    # Load only the bundled, trusted opcode templates; never use the input's
    # current directory or any filename supplied by the Lua being inspected.
    basedir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    if version == "IronBrew V2.7.0":
        verfolder = "2.7.0"
    elif version in ("IronBrew V2.7.1", "AztupBrew V2.7.2"):
        verfolder = "2.7.1"
    else:
        raise RuntimeError(f"unsupported version: {version}")

    path = os.path.join(basedir, "modules", "luaengine", "opcodes", verfolder)
    opcodetemplates = {}

    for fname in sorted(os.listdir(path)):
        if not fname.endswith(".py") or fname.startswith("__"):
            continue
        stem = fname[:-3]
        opname = filenametoopcode.get(stem.lower(), stem)
        fpath = os.path.join(path, fname)
        modenv = {}
        with open(fpath, "r", encoding="utf-8") as f:
            exec(f.read(), modenv)
        variants = {}
        for k, v in modenv.items():
            if not k.startswith("_") and isinstance(v, dict) and ("String" in v or "Match" in v):
                variants[k] = v
        if opname in opcodetemplates:
            opcodetemplates[opname].update(variants)
        else:
            opcodetemplates[opname] = variants

    tokens = vmstate["Tokens"]
    knowntokenset = frozenset(
        v for k, v in tokens.items() if isinstance(v, str) and v
    )

    def knownsub(s):
        res = s.replace("OP_A", "2").replace("OP_B", "3")
        res = res.replace("InstrPoint", tokens.get("InstrPoint") or "InstrPoint")
        res = res.replace("Upvalues", tokens.get("Upvalues") or "Upvalues")
        res = res.replace("Varargsz", tokens.get("Varargsz") or "Varargsz")
        res = res.replace("Vararg", tokens.get("Vararg") or "Vararg")
        res = res.replace("Unpack", tokens.get("Unpack") or "Unpack")
        res = res.replace("Const", tokens.get("Const") or "Const")
        res = res.replace("Wrap", tokens.get("Wrap") or "Wrap")
        res = res.replace("Inst", tokens.get("Inst") or "Inst")
        res = res.replace("Top", tokens.get("Top") or "Top")
        res = res.replace("Stk", tokens.get("Stk") or "Stk")
        res = res.replace("Env", tokens.get("Env") or "Env")
        if version == "IronBrew V2.7.0":
            res = res.replace("OP_C", "5")
        else:
            res = res.replace("OP_C", "4")
        return res

    def unknownsub(s):
        res = s.replace("[2", "[OP_A").replace("[3", "[OP_B")
        if version == "IronBrew V2.7.0":
            res = res.replace("[5", "[OP_C")
        else:
            res = res.replace("[4", "[OP_C")
        for key in ("InstrPoint", "Upvalues", "Unpack", "Const", "Wrap", "Inst", "Top", "Stk", "Env"):
            tokval = tokens.get(key)
            if tokval:
                res = res.replace(tokval, key)
        return res

    aliasknown = knownsub
    aliasunknown = unknownsub

    compiledtemplates = []
    for opname, variants in opcodetemplates.items():
        for vname, v in variants.items():
            astnormal = None
            astnolocal = None
            if "String" in v:
                snorm = knownsub(v["String"])
                snoloc = knownsub(v["String"].replace("local", ""))
                astnormal = parser.loadast(snorm)["StatementList"]
                astnolocal = parser.loadast(snoloc)["StatementList"]
            compiledtemplates.append({
                "opname": opname,
                "vname": vname,
                "variant": v,
                "astnormal": astnormal,
                "astnolocal": astnolocal,
            })

    if version == "IronBrew V2.7.0":
        # Original/Edited 2.7.0 comparison handlers use relative offsets.
        # Their instruction word holds the left operand in A and the branch
        # offset in B. Match the full handler strictly, including both table
        # identities and the exact comparison operator.
        def add_relative_comparison(opname, symbol, sense, left, right):
            sample = (f"if {left}[Inst[OP_A]] {symbol} {right}[Inst[OP_C]] then "
                      "InstrPoint=InstrPoint+1 else InstrPoint=InstrPoint+Inst[OP_B] end")
            statements = parser.loadast(knownsub(sample))["StatementList"]

            def create(inst):
                offset = inst["B"]
                inst.update({
                    "_ib2_relative_branch": True,
                    "_ib2_cmp": symbol,
                    "_ib2_sense": sense,
                    "_ib2_target": inst["PC"] + 1 + offset,
                    "B": inst["A"] + (255 if left == "Const" else 0),
                    "C": inst["C"] + (255 if right == "Const" else 0),
                    "A": sense,
                })
                return inst

            compiledtemplates.append({
                "opname": opname, "vname": "relative_comparison",
                "variant": {"String": sample, "Strict": True, "Create": create},
                "astnormal": statements, "astnolocal": statements,
            })

        for opname, symbol, sense in (("Eq", "==", 0), ("Eq", "~=", 1),
                                      ("Lt", "<", 0), ("Lt", ">=", 1),
                                      ("Le", "<=", 0), ("Le", ">", 1)):
            for left in ("Stk", "Const"):
                for right in ("Stk", "Const"):
                    add_relative_comparison(opname, symbol, sense, left, right)

    if version == "IronBrew V2.7.0" and tokens.get("ResultPack"):

        def add_open_call(bmode):
            limit = "A+Inst[OP_B]-1" if bmode == "fixed" else "Top"
            pre = (
                "local A=Inst[OP_A];local Args={};local Edx=0;local Lim="
                + limit
                + ";for Idx1=A+1,Lim do Edx=Edx+1;Args[Edx]=Stk[Idx1] end;"
            )
            call = "Stk[A](Unpack(Args,1,Lim-A))"
            if bmode == "none":
                pre = "local A=Inst[OP_A];"
                call = "Stk[A]()"
            tail = "Lim2=Lim2+A-1;Edx=0;for Idx2=A,Lim2 do Edx=Edx+1;Stk[Idx2]=Results[Edx] end;Top=Lim2"
            if bmode == "none":
                normal = (
                    pre
                    + "local Results,Lim2=PackResults("
                    + call
                    + ");Top=A-1;Lim2=Lim2+A-1;local Edx=0;for Idx2=A,Lim2 do Edx=Edx+1;Stk[Idx2]=Results[Edx] end;Top=Lim2"
                )
                supertext = normal.replace("local ", "")
            else:
                normal = pre + "local Results,Lim2=PackResults(" + call + ");" + tail
                supertext = (
                    pre.replace("local ", "")
                    + "Results,Lim=PackResults("
                    + call
                    + ");"
                    + tail.replace("Lim2", "Lim")
                )

            def sub(text):
                return knownsub(text.replace("PackResults", tokens["ResultPack"]))

            def create(inst):
                if bmode == "fixed" and inst["B"] < 1:
                    raise RuntimeError("invalid fixed call argument count")
                inst.update(
                    {
                        "B": (
                            0
                            if bmode == "open"
                            else 1 if bmode == "none" else inst["B"]
                        ),
                        "C": 0,
                        "_edited_open_call": True,
                        "_edited_b0": bmode == "open",
                    }
                )
                return inst

            compiledtemplates.append(
                {
                    "opname": "Call",
                    "vname": "edited_open_" + bmode,
                    "variant": {"String": normal, "Strict": True, "Create": create},
                    "astnormal": parser.loadast(sub(normal))["StatementList"],
                    "astnolocal": parser.loadast(sub(supertext))["StatementList"],
                }
            )

        def add_fixed_call(bmode):
            limit = "A+Inst[OP_B]-1" if bmode == "fixed" else "Top"
            pre = (
                "local A=Inst[OP_A];local Args={};local Edx=0;local Lim="
                + limit
                + ";for Idx1=A+1,Lim do Edx=Edx+1;Args[Edx]=Stk[Idx1] end;"
            )
            call = "Stk[A](Unpack(Args,1,Lim-A))"
            if bmode == "none":
                normal = "local A=Inst[OP_A];local Results,Lim={Stk[A]()};local Lim2=A+Inst[OP_C]-2;local Edx=0;for Idx2=A,Lim2 do Edx=Edx+1;Stk[Idx2]=Results[Edx] end;Top=Lim2"
                supertext = normal.replace("local ", "").replace("Lim2", "Lim")
            else:
                tail = "Edx=0;for Idx2=A,Lim2 do Edx=Edx+1;Stk[Idx2]=Results[Edx] end;Top=Lim2"
                normal = (
                    pre
                    + "local Results={"
                    + call
                    + "};local Lim2=A+Inst[OP_C]-2;"
                    + tail
                )
                supertext = (
                    pre.replace("local ", "")
                    + "Results={"
                    + call
                    + "};Lim=A+Inst[OP_C]-2;"
                    + tail.replace("Lim2", "Lim")
                )

            def create(inst):
                if (bmode == "fixed" and inst["B"] < 1) or inst["C"] < 1:
                    raise RuntimeError("invalid fixed call operand count")
                inst.update(
                    {
                        "B": (
                            0
                            if bmode == "open"
                            else 1 if bmode == "none" else inst["B"]
                        ),
                        "C": inst["C"],
                        "_edited_b0": bmode == "open",
                    }
                )
                return inst

            compiledtemplates.append(
                {
                    "opname": "Call",
                    "vname": "edited_fixed_" + bmode,
                    "variant": {"String": normal, "Strict": True, "Create": create},
                    "astnormal": parser.loadast(knownsub(normal))["StatementList"],
                    "astnolocal": parser.loadast(knownsub(supertext))["StatementList"],
                }
            )

        # Edited's fixed-argument tail call appends through #Args; nil
        # values can shift later arguments. Do not model it as a direct call.
        edited_tail = ("local A=Inst[OP_A];local Args={};local Lim=A+Inst[OP_B]-1;"
                       "for Idx=A+1,Lim do Args[#Args+1]=Stk[Idx] end;"
                       "do return Stk[A](Unpack(Args,1,Lim-A)) end")

        def edited_fixed_tail(inst):
            if inst['B'] < 2:
                raise RuntimeError('invalid fixed tail call argument count')
            inst.update({'C': 0, '_edited_tail_list': True})
            return inst

        compiledtemplates.append({
            'opname': 'TailCall', 'vname': 'edited_fixed_tail_list',
            'variant': {'String': edited_tail, 'Strict': True, 'Create': edited_fixed_tail},
            'astnormal': parser.loadast(knownsub(edited_tail))['StatementList'],
            'astnolocal': parser.loadast(knownsub(edited_tail.replace('local ', '')))['StatementList'],
        })
        edited_open_tail = edited_tail.replace('Lim=A+Inst[OP_B]-1', 'Lim=Top')

        def edited_open_tail_create(inst):
            inst.update({'B': 0, 'C': 0, '_edited_tail_list': True, '_edited_b0': True})
            return inst

        compiledtemplates.append({
            'opname': 'TailCall', 'vname': 'edited_open_tail_list',
            'variant': {'String': edited_open_tail, 'Strict': True, 'Create': edited_open_tail_create},
            'astnormal': parser.loadast(knownsub(edited_open_tail))['StatementList'],
            'astnolocal': parser.loadast(knownsub(edited_open_tail.replace('local ', '')))['StatementList'],
        })
        tailcall = "local A=Inst[OP_A];do return Stk[A]() end"

        def tail_b1(inst):
            inst.update({"B": 1, "C": 0})
            return inst

        compiledtemplates.append(
            {
                "opname": "TailCall",
                "vname": "edited_tail_b1",
                "variant": {"String": tailcall, "Strict": True, "Create": tail_b1},
                "astnormal": parser.loadast(knownsub(tailcall))["StatementList"],
                "astnolocal": parser.loadast(knownsub(tailcall.replace("local ", "")))[
                    "StatementList"
                ],
            }
        )
        for mode in ("fixed", "open", "none"):
            add_fixed_call(mode)

        def add_basic(opname, name, sample, create):
            compiledtemplates.append(
                {
                    "opname": opname,
                    "vname": name,
                    "variant": {"String": sample, "Strict": True, "Create": create},
                    "astnormal": parser.loadast(knownsub(sample))["StatementList"],
                    "astnolocal": parser.loadast(
                        knownsub(sample.replace("local ", ""))
                    )["StatementList"],
                }
            )

        # Edited TForLoop advances past the following jump on a falsey
        # result; unlike Lua's generic for it also stops on boolean false.
        sample = ("local A=Inst[OP_A];local C=Inst[OP_C];local Offset=A+2;"
                  "local Result={Stk[A](Stk[A+1],Stk[Offset])};"
                  "for Idx=1,C do Stk[Offset+Idx]=Result[Idx] end;"
                  "local R=Stk[A+3];if R then Stk[Offset]=R "
                  "else InstrPoint=InstrPoint+1 end")

        def edited_tfor(inst):
            if inst['C'] < 1:
                raise RuntimeError('invalid generic loop result count')
            inst.update({'B': 0, '_edited_tfor_truthy': True})
            return inst

        add_basic('TForLoop', 'edited_tfor', sample, edited_tfor)

        for b0 in (False, True):
            lim = "Top" if b0 else "A+Inst[OP_B]-2"
            sample = (
                "local A=Inst[OP_A];local Lim="
                + lim
                + ";local Out={};local Edx=0;for Idx=A,Lim do Edx=Edx+1;Out[Edx]=Stk[Idx] end;do return Unpack(Out,1,Edx) end"
            )

            def ret(inst, b0=b0):
                if not b0 and inst["B"] < 1:
                    raise RuntimeError("invalid fixed return count")
                inst.update(
                    {"B": 0 if b0 else inst["B"], "C": 0, "_edited_b0_return": b0}
                )
                return inst

            add_basic("Return", "edited_return", sample, ret)
        sample = "local A=Inst[OP_A];local B=Inst[OP_B];for Idx=A,A+B-1 do Stk[Idx]=Vararg[Idx-A] end"

        def vararg(inst):
            inst.update({"B": inst["B"] + 1, "C": 0})
            return inst

        if tokens.get("Vararg"):
            add_basic("VarArg", "edited_vararg", sample, vararg)
        if tokens.get("Vararg") and tokens.get("Varargsz"):
            sample = "local A=Inst[OP_A];Top=A+Varargsz-1;for Idx=A,Top do local VA=Vararg[Idx-A];Stk[Idx]=VA end"

            def vararg_open(inst):
                inst.update({"B": 0, "C": 0, "_edited_vararg_open": True})
                return inst

            add_basic("VarArg", "edited_vararg_open", sample, vararg_open)
        # The original handler reads a surrounding temporary into Top. It
        # must be a local (a global read can have effects), and reconstruction
        # separately ensures no later instruction can observe its value.
        sample = "Stk[Inst[OP_A]]();Top=Temporary"

        def create_noarg(inst):
            inst.update({"B": 1, "C": 1, "_edited_unknown_top": True})
            return inst

        statements = parser.loadast(knownsub(sample))["StatementList"]
        compiledtemplates.append({
            "opname": "Call",
            "vname": "edited_noarg_noresult",
            "variant": {"String": sample, "Strict": True,
                        "StrictCheck": local_top_source, "Create": create_noarg},
            "astnormal": statements,
            "astnolocal": statements,
        })

        # This Edited allocation invokes the global unpack at execution time.
        # Preserve the call, including non-standard globals and its side effects.
        sample = "Stk[Inst[OP_A]]={unpack({},1,Inst[OP_B])}"

        def global_unpack_source(instructions):
            expr = instructions[0]["Rhs"][0]["EntryList"][0]["Value"]
            while expr.get("Type") == "ParenExpr":
                expr = expr["Expression"]
            base = expr.get("Base", {})
            while base.get("Type") == "ParenExpr":
                base = base["Expression"]
            return (base.get("Type") == "VariableExpr"
                    and (base.get("Variable") or {}).get("Name") == "unpack"
                    and (base.get("Variable") or {}).get("Type") == "Global")

        def newtable_unpack(inst):
            inst.update({"C": 0, "_edited_newtable_unpack": True})
            return inst

        statements = parser.loadast(knownsub(sample))["StatementList"]
        compiledtemplates.append({
            "opname": "NewTable",
            "vname": "edited_newtable_unpack",
            "variant": {"String": sample, "Strict": True,
                        "StrictCheck": global_unpack_source, "Create": newtable_unpack},
            "astnormal": statements,
            "astnolocal": statements,
        })

        sample = "local A=Inst[OP_A];local T=Stk[A];local B=Inst[OP_B];for Idx=1,B do T[Idx]=Stk[A+Idx] end"

        def setlist_fixed(inst):
            if inst["B"] <= 0 or inst["A"] + inst["B"] >= 256:
                raise RuntimeError("invalid Edited setlist operand")
            inst.update({"C": 1, "_edited_setlist_fixed": True})
            return inst

        add_basic("SetList", "edited_setlist_fixed", sample, setlist_fixed)

        # Only the C=1 form: other handlers calculate an offset or consume
        # an extra instruction and cannot use this reconstruction.
        sample = "local A=Inst[OP_A];local T=Stk[A];local X=Top-A;for Idx=1,X do T[Idx]=Stk[A+Idx] end"
        def setlist_open(inst):
            inst.update({"B": 0, "C": 1, "_edited_setlist_open": True})
            return inst
        add_basic("SetList", "edited_setlist_open", sample, setlist_open)

        for mode in ("fixed", "open", "none"):
            add_open_call(mode)
        sample = "local A=Inst[OP_A];local Args={};local Edx=0;local Lim=Top;for Idx=A+1,Lim do Edx=Edx+1;Args[Edx]=Stk[Idx] end;Stk[A](Unpack(Args,1,Lim-A));Top=A"

        def create_b0c1(inst):
            inst.update({"B": 0, "C": 1, "_edited_b0": True})
            return inst

        compiledtemplates.append(
            {
                "opname": "Call",
                "vname": "edited_b0c1",
                "variant": {"String": sample, "Strict": True, "Create": create_b0c1},
                "astnormal": parser.loadast(knownsub(sample))["StatementList"],
                "astnolocal": parser.loadast(knownsub(sample.replace("local ", "")))[
                    "StatementList"
                ],
            }
        )

    # Strict matches must run before the upstream permissive variants.
    compiledtemplates.sort(key=lambda tmpl: not tmpl["variant"].get("Strict", False))
    enumcache = {}

    def resolveenumdescriptor(enum):
        if enum in enumcache:
            return enumcache[enum]
        found = traceflow(enum, tokens)
        if found is None:
            enumcache[enum] = None
            return None
        tmpl = findmatchingtemplate(found, False)
        if tmpl is not None:
            desc = {"issuper": False, "tmpl": tmpl}
            enumcache[enum] = desc
            return desc
        if any(issuperjump(s, tokens) for s in found):
            subs = []
            sub = []
            subs.append(sub)
            subcount = 0
            idx = 0
            while idx < len(found):
                stmt = found[idx]
                if issuperjump(stmt, tokens):
                    subcount += 1
                    idx += 2
                    sub = []
                    subs.append(sub)
                    continue
                elif stmt["Type"] == "LocalVarStat":
                    idx += 1
                    continue
                else:
                    sub.append(stmt)
                    idx += 1
            subtmpls = []
            for i, sublist in enumerate(subs):
                st = findmatchingtemplate(sublist, True)
                if st is None:
                    raw = parser.displayast({"Type": "StatList", "StatementList": sublist, "SemicolonList": []})
                    raise RuntimeError(f"unmatched sub-instruction #{i+1} in #{enum}:\n{aliasunknown(raw)}")
                subtmpls.append(st)
            desc = {"issuper": True, "subcount": subcount, "subtmpls": subtmpls}
            enumcache[enum] = desc
            return desc
        raw = parser.displayast({"Type": "StatList", "StatementList": found, "SemicolonList": []})
        raise RuntimeError(f"unmatched instruction #{enum}:\n{aliasunknown(raw)}")

    def parseblock(chunk):
        insts = chunk["Instructions"]
        protos = chunk["Prototypes"]
        matchedinsts = []
        pc = 0
        while pc < len(insts):
            if insts[pc].get("IsData"):
                raise RuntimeError("unresolved instruction data slot")
            enum = insts[pc]["Enum"]
            desc = resolveenumdescriptor(enum)
            if desc is not None:
                if desc["issuper"]:
                    if pc + len(desc["subtmpls"]) > len(insts):
                        raise RuntimeError("truncated superinstruction")
                    for i, st in enumerate(desc["subtmpls"]):
                        if insts[pc + i].get("IsData"):
                            raise RuntimeError("unresolved superinstruction data slot")
                        subinst = applytemplate(st, insts[pc + i], len(matchedinsts))
                        subinst["Enum"] = i
                        matchedinsts.append(subinst)
                    pc += desc["subcount"] + 1
                else:
                    matched = applytemplate(desc["tmpl"], insts[pc], len(matchedinsts))
                    matchedinsts.append(matched)
                    pc += 1
            else:
                raise RuntimeError("unresolved virtual opcode")

        for i in range(len(protos)):
            protos[i] = parseblock(protos[i])
        chunk["Instructions"] = matchedinsts
        return chunk

    devirtualized = parseblock(vmstate["Chunk"])

    def markvararg(chunk):
        for i in range(len(chunk["Instructions"])):
            inst = chunk["Instructions"][i]
            if instructionset[inst["OpCode"]] == "VarArg":
                chunk["VarArg"] = True
            elif instructionset[inst["OpCode"]] == "Closure":
                protoidx = inst["B"]
                if 0 <= protoidx < len(chunk["Prototypes"]):
                    chunk["Prototypes"][protoidx]["Upvalues"] = inst.get("UpvalueCount", inst.get("C") or 0)
        for i in range(len(chunk["Prototypes"])):
            markvararg(chunk["Prototypes"][i])

    markvararg(devirtualized)
    print(" ok")
    return devirtualized


def dummyhelper():
    pass
