import re
import struct

instructionset = [
    "Move", "LoadK", "LoadBool", "LoadNil", "GetUpval",
    "GetGlobal", "GetTable", "SetGlobal", "SetUpval", "SetTable",
    "NewTable", "Self", "Add", "Sub", "Mul", "Div", "Mod", "Pow",
    "Unm", "Not", "Len", "Concat", "Jmp", "Eq", "Lt", "Le",
    "Test", "TestSet", "Call", "TailCall", "Return", "ForLoop",
    "ForPrep", "TForLoop", "SetList", "Close", "Closure", "VarArg"
]

instructioncategories = [
    "AB",
    "ABx",
    "ABC",
    "AB",
    "AB",
    "ABx",
    "ABC",
    "ABx",
    "AB",
    "ABC",
    "ABC",
    "ABC",
    "ABC",
    "ABC",
    "ABC",
    "ABC",
    "ABC",
    "ABC",
    "AB",
    "AB",
    "AB",
    "ABC",
    "sBx",
    "ABC",
    "ABC",
    "ABC",
    "AC",
    "ABC",
    "ABC",
    "ABC",
    "AB",
    "AsBx",
    "AsBx",
    "AC",
    "ABC",
    "A",
    "ABx",
    "AB"
]

identre = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
luakeywords = frozenset({
    "and", "break", "do", "else", "elseif", "end", "false", "for",
    "function", "if", "in", "local", "nil", "not", "or", "repeat",
    "return", "then", "true", "until", "while"
})


def bisectright(sortedlist, target):
    lo = 0
    hi = len(sortedlist)
    while lo < hi:
        mid = (lo + hi) // 2
        if target < sortedlist[mid]:
            hi = mid
        else:
            lo = mid + 1
    return lo


def isvalidident(s):
    # `re.match` with a trailing `$` also accepts a final newline. Such a key
    # must use bracket notation, not silently lose its last byte as `.name`.
    return isinstance(s, str) and bool(identre.fullmatch(s)) and s not in luakeywords


def escapeluastr(s):
    if not isinstance(s, str):
        s = str(s)
    out = ['"']
    for ch in s:
        c = ord(ch)
        if ch == '"':
            out.append('\\"')
        elif ch == "\\":
            out.append("\\\\")
        elif ch == "\n":
            out.append("\\n")
        elif ch == "\r":
            out.append("\\r")
        elif ch == "\t":
            out.append("\\t")
        elif 32 <= c <= 126:
            out.append(ch)
        else:
            out.append(f"\\{c:03d}")
    out.append('"')
    return "".join(out)


def formatconst(val):
    if val is None:
        return "nil"
    elif isinstance(val, bool):
        return "true" if val else "false"
    elif isinstance(val, (int, float)):
        if isinstance(val, float):
            if val != val:
                return "(0/0)"
            if val == float("inf"):
                return "(1/0)"
            if val == float("-inf"):
                return "(-1/0)"
            if int(val) == val:
                return str(int(val))
        return str(val)
    elif isinstance(val, str):
        return escapeluastr(val)
    return repr(val)


def serializeluac(topchunk):
    buf = bytearray()
    buf.extend(b"\x1bLua")
    buf.extend(bytes([0x51, 0, 1, 4, 4, 4, 8, 0]))

    def writeu8(v):
        buf.append(int(v) & 0xFF)

    def writeu32(v):
        buf.extend(struct.pack("<I", int(v) & 0xFFFFFFFF))

    def writef64(v):
        buf.extend(struct.pack("<d", float(v)))

    def writestr(s):
        raw = s.encode("latin1", errors="replace") + b"\x00"
        writeu32(len(raw))
        buf.extend(raw)

    def masksize(val, bits):
        return int(val) & ((1 << bits) - 1)

    def writechunk(chunk):
        writestr("@deobfuscated" if chunk.get("Top") else "")
        writeu32(0)
        writeu32(0)
        writeu8(chunk.get("Upvalues") or 0)
        writeu8(chunk.get("Parameters") or 0)
        writeu8(3 if chunk.get("VarArg") else 2)

        maxstack = max(2, (chunk.get("Parameters") or 0) + 2)
        for ins in chunk.get("Instructions", []):
            a = ins.get("A") or 0
            b = ins.get("B") or 0
            c = ins.get("C") or 0
            opname = ins.get("OpName", "")
            if a + 2 > maxstack:
                maxstack = a + 2
            if opname not in ("LoadK", "GetGlobal", "SetGlobal", "Closure", "Jmp", "ForLoop", "ForPrep"):
                if 0 <= b < 256 and b + 2 > maxstack:
                    maxstack = b + 2
                if 0 <= c < 256 and c + 2 > maxstack:
                    maxstack = c + 2
            if opname in ("ForLoop", "ForPrep") and a + 5 > maxstack:
                maxstack = a + 5
            elif opname == "TForLoop" and a + 4 + c > maxstack:
                maxstack = a + 4 + c
            elif opname == "Call":
                if b > 1 and a + b + 1 > maxstack:
                    maxstack = a + b + 1
                if c > 1 and a + c > maxstack:
                    maxstack = a + c
        writeu8(min(250, maxstack))

        insts = chunk.get("Instructions", [])
        writeu32(len(insts))
        for ins in insts:
            data = ins["OpCode"]
            itype = ins["Type"]
            a = ins.get("A") or 0
            b = ins.get("B") or 0
            c = ins.get("C") or 0
            if itype == "A":
                data |= masksize(a, 8) << 6
            elif itype == "AB":
                data |= (masksize(a, 8) << 6) | (masksize(b, 9) << 23)
            elif itype == "AC":
                data |= (masksize(a, 8) << 6) | (masksize(c, 9) << 14)
            elif itype == "ABC":
                data |= (masksize(a, 8) << 6) | (masksize(b, 9) << 23) | (masksize(c, 9) << 14)
            elif itype == "ABx":
                data |= (masksize(a, 8) << 6) | (masksize(b, 18) << 14)
            elif itype == "AsBx":
                data |= (masksize(a, 8) << 6) | (masksize(b + 131071, 18) << 14)
            elif itype == "sBx":
                data |= masksize(b + 131071, 18) << 14
            writeu32(data)

        consts = chunk.get("Constants", [])
        writeu32(len(consts))
        for k in consts:
            if k is None:
                writeu8(0)
            elif isinstance(k, bool):
                writeu8(1)
                writeu8(1 if k else 0)
            elif isinstance(k, (int, float)):
                writeu8(3)
                writef64(k)
            elif isinstance(k, str):
                writeu8(4)
                writestr(k)
            else:
                writeu8(0)

        protos = chunk.get("Prototypes", [])
        writeu32(len(protos))
        for p in protos:
            writechunk(p)

        writeu32(0)
        writeu32(0)
        writeu32(0)

    writechunk(topchunk)
    return bytes(buf)


def preprocesschunk(chunk, *, fold_strings=True):
    insts = chunk.get("Instructions", [])
    consts = chunk.get("Constants", [])
    protos = chunk.get("Prototypes", [])
    n = len(insts)

    for idx, ins in enumerate(insts):
        ins["PC"] = idx
        ins.pop("_skip", None)
        ins.pop("_jmp_pc", None)
        ins.pop("_target_pc", None)

    pc = 0
    while pc < n:
        ins = insts[pc]
        if ins["OpName"] == "Closure":
            protoidx = ins.get("B") or 0
            nups = ins.get("UpvalueCount", ins.get("C") or 0)
            bindings = []
            actualnups = 0
            for j in range(1, nups + 1):
                if pc + j < n and insts[pc + j]["OpName"] in ("Move", "GetUpval") and (insts[pc + j].get("A") or 0) == 0:
                    sub = insts[pc + j]
                    sub["_skip"] = True
                    bindings.append(("reg" if sub["OpName"] == "Move" else "upval", sub.get("B") or 0))
                    actualnups += 1
                else:
                    break
            if actualnups == 0 and 0 <= protoidx < len(protos):
                pinsts = protos[protoidx].get("Instructions", [])
                maxu = -1
                for pi in pinsts:
                    if pi["OpName"] in ("GetUpval", "SetUpval"):
                        if (pi.get("B") or 0) > maxu:
                            maxu = pi.get("B") or 0
                if maxu >= 0:
                    for j in range(1, maxu + 2):
                        if pc + j < n and insts[pc + j]["OpName"] in ("Move", "GetUpval") and (insts[pc + j].get("A") or 0) == 0:
                            sub = insts[pc + j]
                            sub["_skip"] = True
                            bindings.append(("reg" if sub["OpName"] == "Move" else "upval", sub.get("B") or 0))
                            actualnups += 1
                        else:
                            break
            ins["_upval_bindings"] = bindings
            if 0 <= protoidx < len(protos):
                protos[protoidx]["_upval_bindings"] = bindings
                protos[protoidx]["Upvalues"] = len(bindings)
            pc += actualnups + 1
        else:
            pc += 1

    # A relative comparison consumes its next instruction as a placeholder.
    # Reject if any other instruction could enter that placeholder.
    rawentries = set()
    for index, item in enumerate(insts):
        if item.get("_skip") or item.get("CustomOp"):
            continue
        op = item["OpName"]
        if "_ib2_target" in item:
            rawentries.add(item["_ib2_target"])
        elif op in ("Jmp", "ForPrep", "ForLoop"):
            rawentries.add(index + 1 + (item.get("B") or 0))
        if op in ("Eq", "Lt", "Le", "Test", "TestSet", "TForLoop") or (op == "LoadBool" and item.get("C")):
            rawentries.add(index + 2)

    pc = 0
    while pc < n:
        ins = insts[pc]
        if ins.get("_skip"):
            pc += 1
            continue
        op = ins["OpName"]
        if op in ("Eq", "Lt", "Le", "Test", "TestSet", "TForLoop"):
            if ins.get("_ib2_relative_branch"):
                target = ins["_ib2_target"]
                if not (pc + 2 < n and 0 <= target < n and target != pc + 1):
                    raise RuntimeError("invalid relative conditional")
                if pc + 1 in rawentries:
                    raise RuntimeError("relative conditional placeholder has another entry")
                insts[pc + 1]["_skip"] = True
                ins["_jmp_pc"] = pc + 1
                ins["_target_pc"] = target
                pc += 2
                continue
            if op in ("Eq", "Lt", "Le", "Test") and pc + 2 < n:
                ins1 = insts[pc + 1]
                ins2 = insts[pc + 2]
                if (
                    not ins1.get("_skip")
                    and not ins2.get("_skip")
                    and ins1["OpName"] == "Jmp"
                    and ins1.get("B") == 1
                    and ins2["OpName"] == "Jmp"
                ):
                    if op in ("Eq", "Lt", "Le"):
                        ins["A"] = 0 if ins.get("A") else 1
                    else:
                        ins["C"] = 0 if ins.get("C") else 1
                    ins1["_skip"] = True
                    ins2["_skip"] = True
                    ins["_jmp_pc"] = pc + 2
                    ins["_target_pc"] = (pc + 2) + 1 + (ins2.get("B") or 0)
                    pc += 3
                    continue
            if pc + 1 < n and not insts[pc + 1].get("_skip") and insts[pc + 1]["OpName"] == "Jmp":
                ins1 = insts[pc + 1]
                ins1["_skip"] = True
                ins["_jmp_pc"] = pc + 1
                ins["_target_pc"] = (pc + 1) + 1 + (ins1.get("B") or 0)
                pc += 2
                continue
            elif "_ib2_target" in ins:
                ins["_target_pc"] = ins["_ib2_target"]
        pc += 1

    # Diagnostics can analyze the decoded instruction stream itself rather
    # than the renderer's string-folding shortcut. The original instructions
    # retain their register effects and branches; the default renderer path is
    # unchanged.
    if not fold_strings:
        return

    pc = 0
    while pc + 30 < n:
        ins0 = insts[pc]
        if (
            not ins0.get("_skip")
            and ins0["OpName"] == "LoadK"
            and 0 <= (ins0.get("B") or 0) < len(consts)
            and isinstance(consts[ins0.get("B") or 0], str)
        ):
            renc = ins0.get("A") or 0
            ins1 = insts[pc + 1]
            ins2 = insts[pc + 2]
            ins3 = insts[pc + 3]
            ins4 = insts[pc + 4]
            ins5 = insts[pc + 5]
            if (
                ins1["OpName"] == "Move" and ins1.get("B") == renc
                and ins2["OpName"] == "Move" and ins2.get("A") == ins1.get("A") and ins2.get("B") == ins1.get("A")
                and ins3["OpName"] == "Move" and ins3.get("A") == ins1.get("A") and ins3.get("B") == ins1.get("A")
                and ins4["OpName"] == "Move" and ins4.get("A") == ins1.get("A") and ins4.get("B") == ins1.get("A")
                and ins5["OpName"] == "LoadK" and 0 <= (ins5.get("B") or 0) < len(consts) and consts[ins5.get("B") or 0] == ""
            ):
                if (
                    pc + 26 < n
                    and insts[pc + 20]["OpName"] == "ForLoop"
                    and insts[pc + 21]["OpName"] == "LoadK"
                    and insts[pc + 25]["OpName"] == "ForPrep"
                ):
                    kkey = insts[pc + 21].get("B") or 0
                    forprepins = insts[pc + 25]
                    forlooppc = (pc + 25) + 1 + (forprepins.get("B") or 0)
                    if (
                        0 <= kkey < len(consts)
                        and isinstance(consts[kkey], str)
                        and len(consts[kkey]) > 0
                        and 0 <= forlooppc < n
                        and insts[forlooppc]["OpName"] == "ForLoop"
                        and forlooppc + 4 < n
                        and insts[forlooppc + 1]["OpName"] == "Move"
                        and insts[forlooppc + 4]["OpName"] == "Jmp"
                    ):
                        encs = consts[ins0.get("B") or 0]
                        keys = consts[kkey]
                        klen = len(keys)
                        decs = "".join(chr(ord(encs[i]) ^ ord(keys[i % klen])) for i in range(len(encs)))
                        knew = len(consts)
                        consts.append(decs)
                        rdst = insts[forlooppc + 1].get("A") or 0
                        ins0["A"] = rdst
                        ins0["B"] = knew
                        for skippc in range(pc + 1, forlooppc + 5):
                            insts[skippc]["_skip"] = True
                        pc = forlooppc + 5
                        continue
        pc += 1


def parameternames(count, upvalnames):
    # Child parameters must not shadow captured names from an outer function.
    used = set(upvalnames.values())
    names = []
    for r in range(count):
        name = f"p{r + 1}"
        while name in used:
            name = "_" + name
        used.add(name)
        names.append(name)
    return names


def canhoistcaptured(insts, regs):
    """Prove a narrow captured-slot hoist without changing cell lifetime.

    If a slot is never closed, all closures in this invocation share one cell.
    A function-scope local can model it, unless another reconstruction pattern
    implicitly rebinds or writes that slot without an explicit assignment.
    Scan even skipped instructions conservatively; a false rejection is safer
    than ignoring a potentially relevant close or implicit write.
    """
    if not regs:
        return True
    ordered = sorted(regs)

    def intersects(low, high=None):
        index = bisectright(ordered, low - 1)
        return index < len(ordered) and (high is None or ordered[index] <= high)

    for ins in insts:
        op = ins.get("OpName")
        a, b, c = ins.get("A") or 0, ins.get("B") or 0, ins.get("C") or 0
        if op == "Close" and intersects(a):
            return False
        if op in ("ForPrep", "ForLoop") and intersects(a, a + 3):
            return False
        if op == "TForLoop" and intersects(a, a + 2 + c):
            return False
        # Open results can write any later slot. Fixed multi-result writes
        # are excluded until their control-flow interactions are verified.
        if op == "Call" and (c == 0 or c > 2) and intersects(a, None if c == 0 else a + c - 2):
            return False
        if op == "VarArg" and (b == 0 or b > 2) and intersects(a, None if b == 0 else a + b - 2):
            return False
    return True


def decompilechunk(chunk, indent=0, upvalnames=None, select_helper=None, unpack_helper=None):
    # Select is captured once at entry, like the VM's result-pack helper.
    # Avoid shadowing any global names even inside nested prototypes.
    isroot = select_helper is None
    if isroot:
        chunks, seen, constants, has_setlist, has_tail_list = [chunk], set(), set(), False, False
        while chunks:
            part = chunks.pop()
            if id(part) in seen:
                continue
            seen.add(id(part))
            constants.update(x for x in part.get("Constants", []) if isinstance(x, str))
            has_setlist |= any(i.get("_edited_setlist_open") or
                               (i.get("_edited_tail_list") and (i.get("B") or 0) == 0)
                               for i in part.get("Instructions", []))
            has_tail_list |= any(i.get("_edited_tail_list") for i in part.get("Instructions", []))
            chunks.extend(part.get("Prototypes", []))
        select_helper = "__ib2_select"
        while select_helper in constants or select_helper in (upvalnames or {}).values():
            select_helper += "_"
        unpack_helper = "__ib2_unpack"
        while unpack_helper in constants or unpack_helper in (upvalnames or {}).values():
            unpack_helper += "_"
    preprocesschunk(chunk)
    insts = chunk.get("Instructions", [])
    consts = chunk.get("Constants", [])
    protos = chunk.get("Prototypes", [])
    numparams = chunk.get("Parameters") or 0
    upvalnames = upvalnames or {}
    n = len(insts)

    jumptargets = set()
    backjumpsto = {}
    incomingjumps = {}
    branchpcs = []
    forwardjumps = []
    for pc, ins in enumerate(insts):
        if ins.get("_skip") or ins.get("CustomOp"):
            continue
        op = ins["OpName"]
        if op == "LoadBool" and ins.get("C"):
            jumptargets.add(pc + 2)
            incomingjumps.setdefault(pc + 2, []).append(pc)
        if op in ("Eq", "Lt", "Le", "Test", "TestSet", "TForLoop"):
            # A conditional's skip edge can enter a loop body just like a jump.
            incomingjumps.setdefault(pc + 2, []).append(pc)
        if op in ("Jmp", "ForPrep", "ForLoop", "TForLoop", "Eq", "Lt", "Le", "Test", "TestSet", "Return", "TailCall"):
            istforprepjmp = (
                op == "Jmp"
                and 0 <= pc + 1 + (ins.get("B") or 0) < n
                and insts[pc + 1 + (ins.get("B") or 0)]["OpName"] == "TForLoop"
            )
            if not istforprepjmp:
                branchpcs.append(pc)
        if "_target_pc" in ins:
            t = ins["_target_pc"]
            jumptargets.add(t)
            incomingjumps.setdefault(t, []).append(pc)
            jpc = ins.get("_jmp_pc") or pc
            if t > jpc + 1:
                forwardjumps.append((pc, t))
        elif op in ("Jmp", "ForLoop", "ForPrep"):
            t = pc + 1 + (ins.get("B") or 0)
            jumptargets.add(t)
            incomingjumps.setdefault(t, []).append(pc)
            if op == "ForPrep":
                jumptargets.add(t + 1)
            if op == "Jmp" and t <= pc:
                backjumpsto.setdefault(t, []).append(pc)
            elif t > pc + 1:
                forwardjumps.append((pc, t))

    for t in backjumpsto:
        backjumpsto[t].sort(reverse=True)
    sortedjumptargets = sorted(jumptargets)
    sortedincomingtargets = sorted(incomingjumps)

    regwritecount = {}
    regreadcount = {}
    regwritepcs = {}
    regreadpcs = {}
    insreads = [set() for idx in range(n)]
    inswrites = [set() for idx in range(n)]
    upvalregs = set()
    capturepcs = {}

    def recordwrite(r, pc):
        if r is not None and 0 <= r < 256:
            regwritecount[r] = regwritecount.get(r, 0) + 1
            regwritepcs.setdefault(r, []).append(pc)
            if 0 <= pc < n:
                inswrites[pc].add(r)

    def recordread(r, pc):
        if r is not None and 0 <= r < 256:
            regreadcount[r] = regreadcount.get(r, 0) + 1
            regreadpcs.setdefault(r, []).append(pc)
            if 0 <= pc < n:
                insreads[pc].add(r)

    for r in range(numparams):
        recordwrite(r, -1)

    lastmultret = 0
    for pc, ins in enumerate(insts):
        if ins.get("_skip"):
            continue
        if ins.get("CustomOp"):
            if ins["CustomOp"] == "SetTop":
                lastmultret = ins.get("OrigA") or 0
            continue
        op = ins["OpName"]
        a = ins.get("A") or 0
        b = ins.get("B") or 0
        c = ins.get("C") or 0
        if op == "Move":
            if a != b:
                recordread(b, pc)
                recordwrite(a, pc)
        elif op in ("LoadK", "LoadBool", "GetUpval", "GetGlobal", "NewTable"):
            recordwrite(a, pc)
        elif op == "LoadNil":
            for r in range(a, b + 1):
                recordwrite(r, pc)
        elif op == "GetTable":
            recordread(b, pc)
            if c < 256:
                recordread(c, pc)
            recordwrite(a, pc)
        elif op in ("SetGlobal", "SetUpval"):
            recordread(a, pc)
        elif op == "SetTable":
            recordread(a, pc)
            if b < 256:
                recordread(b, pc)
            if c < 256:
                recordread(c, pc)
        elif op == "Self":
            recordread(b, pc)
            if c < 256:
                recordread(c, pc)
            recordwrite(a, pc)
            recordwrite(a + 1, pc)
        elif op in ("Add", "Sub", "Mul", "Div", "Mod", "Pow"):
            if b < 256:
                recordread(b, pc)
            if c < 256:
                recordread(c, pc)
            recordwrite(a, pc)
        elif op in ("Unm", "Not", "Len"):
            recordread(b, pc)
            recordwrite(a, pc)
        elif op == "Concat":
            for r in range(b, c + 1):
                recordread(r, pc)
            recordwrite(a, pc)
        elif op in ("Eq", "Lt", "Le"):
            if b < 256:
                recordread(b, pc)
            if c < 256:
                recordread(c, pc)
        elif op == "Test":
            recordread(a, pc)
        elif op == "TestSet":
            recordread(b, pc)
            recordwrite(a, pc)
        elif op in ("Call", "TailCall"):
            recordread(a, pc)
            if b == 0:
                for r in range(a + 1, max(a + 1, lastmultret + 1)):
                    recordread(r, pc)
            elif b > 1:
                for r in range(a + 1, a + b):
                    recordread(r, pc)
            if op == "Call":
                if c == 0:
                    recordwrite(a, pc)
                    lastmultret = a
                elif c == 2:
                    recordwrite(a, pc)
                elif c > 2:
                    for r in range(a, a + c - 1):
                        recordwrite(r, pc)
        elif op == "Return":
            if b == 0:
                for r in range(a, max(a, lastmultret) + 1):
                    recordread(r, pc)
            elif b > 1:
                for r in range(a, a + b - 1):
                    recordread(r, pc)
        elif op == "ForPrep":
            recordread(a, pc)
            recordread(a + 1, pc)
            recordread(a + 2, pc)
            recordwrite(a + 3, pc)
        elif op == "Jmp":
            target = pc + 1 + b
            if 0 <= target < n and insts[target]["OpName"] == "TForLoop":
                tfa = insts[target].get("A") or 0
                recordread(tfa, pc)
                recordread(tfa + 1, pc)
                recordread(tfa + 2, pc)
        elif op == "TForLoop":
            for r in range(a + 3, a + 3 + c):
                recordwrite(r, pc)
        elif op == "SetList":
            recordread(a, pc)
            if b == 0:
                for r in range(a + 1, max(a + 1, lastmultret + 1)):
                    recordread(r, pc)
            elif b > 0:
                for r in range(a + 1, a + b + 1):
                    recordread(r, pc)
        elif op == "Closure":
            for btype, bidx in ins.get("_upval_bindings", []):
                if btype == "reg":
                    upvalregs.add(bidx)
                    capturepcs.setdefault(bidx, []).append(pc)
                    recordread(bidx, pc)
                    recordread(bidx, pc)
            recordwrite(a, pc)
        elif op == "VarArg":
            if b == 0:
                recordwrite(a, pc)
                lastmultret = a
            elif b > 1:
                for r in range(a, a + b - 1):
                    recordwrite(r, pc)
            else:
                recordwrite(a, pc)

    # Captures after a fill may run before it on a later loop iteration.
    last_backedge = max((pc for pc, ins in enumerate(insts)
        if not ins.get("_skip") and not ins.get("CustomOp") and (
            ("_target_pc" in ins and ins["_target_pc"] <= pc)
            or (ins.get("OpName") in ("Jmp", "ForLoop", "ForPrep")
                and pc + 1 + (ins.get("B") or 0) <= pc))), default=-1)
    has_backedge = last_backedge >= 0

    # This Edited no-argument handler assigns Top from a local whose value is
    # not reconstructed. Reject any potentially observing instruction rather
    # than assuming that the unknown value is A or a previous result count.
    if any(ins.get("_edited_unknown_top") and not ins.get("_skip") for ins in insts):
        if any(not ins.get("_skip") and not ins.get("CustomOp")
               and ins.get("OpName") in ("Call", "TailCall", "Return", "SetList")
               and (ins.get("B") or 0) == 0 for ins in insts):
            raise RuntimeError("unknown VM top may be observed")

    def numeric_loop_capture_is_detached(reg, producer_pc):
        # Prove a narrow numeric-loop lifetime: every capture of this slot is
        # inside one loop, and its CLOSE executes before each loop backedge.
        # After loop exit, closures point at detached cells, not the stack slot
        # touched by a later open-result call.
        captures = capturepcs.get(reg, [])
        closes = [i for i, item in enumerate(insts)
                  if not item.get('_skip') and item.get('OpName') == 'Close'
                  and (item.get('A') or 0) <= reg]
        if not captures or len(closes) != 1 or any(x.get('CustomOp') for x in insts):
            return False
        closepc = closes[0]
        loops = []
        for i, item in enumerate(insts):
            if item.get('_skip') or item.get('OpName') != 'ForPrep':
                continue
            end = i + 1 + (item.get('B') or 0)
            if not (0 <= end < n and insts[end].get('OpName') == 'ForLoop'):
                continue
            if ((insts[end].get('A') or 0) == (item.get('A') or 0)
                and end + 1 + (insts[end].get('B') or 0) == i + 1
                and i + 1 <= min(captures) <= max(captures) < closepc < end < producer_pc):
                loops.append((i, end))
        if len(loops) != 1:
            return False
        prep, end = loops[0]
        # No other loop/backedge, external entry into the body, or branch
        # crossing CLOSE. Such paths can bypass detachment or recapture later.
        for dest, sources in incomingjumps.items():
            for source in sources:
                if dest <= source and not (source == end and dest == prep + 1):
                    return False
                if prep < dest < end and not (prep < source <= end):
                    return False
                if prep < source < closepc and dest > closepc:
                    return False
        for i in range(prep + 1, end):
            item = insts[i]
            if not item.get('_skip') and item.get('OpName') in ('Return', 'TailCall', 'ForPrep', 'ForLoop', 'TForLoop'):
                return False
        return True

    def generic_loop_capture_is_detached(reg, producer_pc, after_pc=None):
        # As above, but for an Edited generic-for visible result whose CLOSE
        # is the last body instruction. Lua's loop-local is closed when each
        # iteration exits, before the next iterator call.
        captures = capturepcs.get(reg, [])
        closes = [i for i, item in enumerate(insts)
                  if not item.get('_skip') and item.get('OpName') == 'Close'
                  and (item.get('A') or 0) <= reg]
        if not captures or len(closes) != 1 or any(x.get('CustomOp') for x in insts):
            return False
        closepc = closes[0]
        loops = []
        for i, item in enumerate(insts):
            if item.get('_skip') or item.get('OpName') != 'Jmp':
                continue
            end = i + 1 + (item.get('B') or 0)
            if not (0 <= end < n and insts[end].get('OpName') == 'TForLoop'):
                continue
            tf = insts[end]
            a, c = tf.get('A') or 0, tf.get('C') or 0
            if (tf.get('_edited_tfor_truthy') and a + 3 <= reg < a + 3 + c
                and (after_pc is None or after_pc < i)
                and tf.get('_target_pc') == i + 1 and tf.get('_jmp_pc') == end + 1
                and i + 1 <= min(captures) <= max(captures) < closepc < end
                and end + 1 < producer_pc
                and all(x.get('_skip') for x in insts[closepc + 1:end])):
                loops.append((i, end))
        if len(loops) != 1:
            return False
        prep, end = loops[0]
        for dest, sources in incomingjumps.items():
            for source in sources:
                if dest <= source and not (source == end and dest == prep + 1):
                    return False
                if prep < dest < end and not (prep < source <= end):
                    return False
                if prep < source < closepc and dest > closepc:
                    return False
        for i in range(prep + 1, end):
            item = insts[i]
            if not item.get('_skip') and item.get('OpName') in ('Return', 'TailCall', 'ForPrep', 'ForLoop', 'TForLoop'):
                return False
        return True

    # Open calls are reconstructed as the final expression of an immediately
    # following call/return. Reject other control flow and captured slots.
    edited_calls = any(
        ins.get("_edited_open_call")
        or ins.get("_edited_b0")
        or ins.get("_edited_b0_return")
        or ins.get("_edited_setlist_open")
        for ins in insts
    )
    for pc, ins in enumerate(insts):
        if ins.get("_skip"):
            continue
        op = ins.get("OpName")
        if ins.get("_edited_open_call") or (
            ins.get("_edited_vararg_open")
            and edited_calls
            and pc + 1 < n
            and (
                (insts[pc + 1].get("OpName") in ("Call", "TailCall", "Return", "SetList"))
                and (insts[pc + 1].get("B") or 0) == 0
            )
        ):
            a = ins.get("A") or 0
            if pc + 1 >= n or pc + 1 in jumptargets:
                raise RuntimeError("unsafe open-result call")
            nxt = insts[pc + 1]
            consumer_a = nxt.get("A") or 0
            if nxt.get("_edited_setlist_open"):
                # The table itself may be captured after it is filled; later
                # result slots are not materialized and cannot be captured.
                unsafe_capture = any(r > consumer_a or
                                     (r == consumer_a and (capturepcs[r][0] <= pc or has_backedge))
                                     for r in upvalregs)
            else:
                affected = {r for r in upvalregs if r >= min(a, consumer_a)}
                # A narrow Edited pattern writes an open result into a slot
                # which becomes a captured local only after an unconditional
                # overwrite. The intermediate VM stack value is unobservable.
                safe_before_capture = False
                if (len(affected) == 1 and ins.get('_edited_open_call')
                    and op == 'Call' and (ins.get('B') or 0) > 0
                    and nxt.get('OpName') == 'Call' and nxt.get('_edited_b0')
                    and (nxt.get('B') or 0) == 0 and (nxt.get('C') or 0) == 2
                    and consumer_a < a and pc + 2 < n
                    and not any(k in incomingjumps for k in (pc, pc + 1, pc + 2))):
                    r = next(iter(affected))
                    overwrite = insts[pc + 2]
                    capture = capturepcs[r][0]
                    # A later, disjoint loop is harmless only when none of
                    # its backedges can revisit this producer or its capture.
                    # Keep all incoming edges (including conditional targets)
                    # in the check, regardless of whether a path is reachable.
                    safe_before_capture = (r >= a and capture > pc + 2
                        and not any(dest <= capture and dest <= source and source >= pc
                                    for dest, sources in incomingjumps.items() for source in sources)
                        and not overwrite.get('_skip') and not overwrite.get('CustomOp')
                        and overwrite.get('OpName') == 'LoadK' and overwrite.get('A') == r
                        and not any(source < pc + 2
                                    for dest in sortedincomingtargets
                                    if pc + 2 < dest <= capture
                                    for source in incomingjumps[dest]))
                detached_loop = (bool(affected) and ins.get('_edited_open_call')
                    and op == 'Call' and (ins.get('B') or 0) > 0
                    and nxt.get('OpName') == 'Call' and nxt.get('_edited_b0')
                    and (nxt.get('B') or 0) == 0 and (nxt.get('C') or 0) == 1
                    and consumer_a < a and pc not in incomingjumps
                    and all(numeric_loop_capture_is_detached(r, pc)
                            or generic_loop_capture_is_detached(r, pc) for r in affected))
                unsafe_capture = bool(affected) and not (safe_before_capture or detached_loop)
            if unsafe_capture:
                raise RuntimeError("unsafe open-result call")
            if nxt.get("_skip") or nxt.get("CustomOp"):
                raise RuntimeError("unsafe open-result call")
            if (
                nxt.get("OpName") in ("Call", "TailCall")
                and (nxt.get("B") or 0) == 0
                and (nxt.get("A") or 0) < a
            ):
                pass
            elif (
                nxt.get("OpName") == "Return"
                and (nxt.get("B") or 0) == 0
                and (nxt.get("A") or 0) <= a
            ):
                pass
            elif nxt.get("_edited_setlist_open") and (nxt.get("A") or 0) < a:
                if pc in jumptargets:
                    raise RuntimeError("unsafe open-result table entry")
            else:
                raise RuntimeError("unsafe open-result call")
        if (
            edited_calls
            and (op in ("Call", "TailCall", "Return") or ins.get("_edited_setlist_open"))
            and (ins.get("B") or 0) == 0
        ):
            if pc == 0 or pc in jumptargets:
                raise RuntimeError("unproven open-result consumer")
            prev = insts[pc - 1]
            if op == "Return" and prev.get("OpName") == "TailCall":
                continue
            if not (prev.get("_edited_open_call") or prev.get("_edited_vararg_open")):
                raise RuntimeError("unproven open-result consumer")

    # Preserve the fresh table and fill it in order. Internal keyed writes are
    # allowed, but self-references, escaping aliases, early captures, backedges
    # across captures and unproven control flow are rejected.
    for pc, ins in enumerate(insts):
        if ins.get("_skip") or not (ins.get("_edited_setlist_open") or ins.get("_edited_setlist_fixed")):
            continue
        a = ins.get("A") or 0
        writes = regwritepcs.get(a, [])
        widx = bisectright(writes, pc - 1) - 1
        newpc = writes[widx] if widx >= 0 else -1
        reads = regreadpcs.get(a, [])
        read_start = bisectright(reads, newpc)
        read_end = bisectright(reads, pc - 1)
        between_reads = reads[read_start:read_end]
        keyregs = []

        def unexposed_table_read(readpc):
            prior = insts[readpc]
            return (prior.get("OpName") == "SetTable" and (prior.get("A") or 0) == a
                    and (prior.get("B") or 0) != a and (prior.get("C") or 0) != a)

        def in_range(points, lo, hi):
            idx = bisectright(points, lo)
            return idx < len(points) and points[idx] <= hi
        if (any((r > a and not (ins.get('_edited_setlist_fixed')
                                and capturepcs[r][0] > pc
                                and generic_loop_capture_is_detached(r, n, pc)))
                or (r == a and (capturepcs[r][0] <= pc or has_backedge)) for r in upvalregs)
            or newpc < 0 or insts[newpc].get("OpName") != "NewTable"
            or (ins.get("_edited_setlist_open") and (insts[pc - 1].get("A") or 0) <= a)
            or any(not unexposed_table_read(readpc) for readpc in between_reads)
            or in_range(branchpcs, newpc, pc - 1)
            or in_range(sortedjumptargets, newpc, pc)
            or any(not prior.get("_skip") and (
                       prior.get("CustomOp")
                       or (prior.get("OpName") in ("Call", "TailCall")
                           and (prior.get("B") or 0) == 0 and (prior.get("A") or 0) <= a)
                       or (i != pc - 1 or not ins.get("_edited_setlist_open")) and (
                           (prior.get("OpName") == "Call" and (prior.get("C") or 0) == 0)
                           or (prior.get("OpName") == "VarArg" and (prior.get("B") or 0) == 0)))
                   for i, prior in enumerate(insts[newpc + 1:pc], newpc + 1))):
            raise RuntimeError("unsafe open-result table reconstruction")
        insts[newpc]["_edited_setlist_new"] = True
        for readpc in between_reads:
            prior = insts[readpc]
            for r in (prior.get("B") or 0, prior.get("C") or 0):
                if 0 <= r < 256:
                    keyregs.append(r)
        ins["_edited_setlist_keyregs"] = keyregs

    # A register written on a branch and read after its join must not be
    # declared inside that branch. Lua locals are lexical, unlike VM slots.
    # Conservatively hoist such registers to this function's scope. This is a
    # bounded over-approximation, not recovery of original source variables.
    crossbranch = set()
    for reg, writes in regwritepcs.items():
        if reg < numparams:
            continue
        reads = regreadpcs.get(reg, [])
        for jump_pc, target in forwardjumps:
            if target <= jump_pc or bisectright(reads, target - 1) >= len(reads):
                continue
            first_write = bisectright(writes, jump_pc)
            if first_write < len(writes) and writes[first_write] < target:
                crossbranch.add(reg)
                break
    # Last possible implicit access for each register. Open calls, returns,
    # varargs and list writes can touch a range whose end is not statically
    # known. Prefix maxima keep the terminal-close check bounded for large VMs.
    last_unknown = [-1] * 256
    last_loop_access = [-1] * 256
    last_custom = -1
    for pc, ins in enumerate(insts):
        if ins.get("_skip"):
            continue
        if ins.get("CustomOp"):
            last_custom = pc
            continue
        op = ins.get("OpName")
        a, b, c = ins.get("A") or 0, ins.get("B") or 0, ins.get("C") or 0
        if op in ("ForPrep", "ForLoop", "TForLoop"):
            end = a + (3 if op != "TForLoop" else 2 + c)
            for r in range(max(0, a), min(255, end) + 1):
                last_loop_access[r] = pc
        if ((op == "Call" and c == 0)
            or (op == "VarArg" and b == 0)
            or (op in ("Call", "TailCall", "Return", "SetList") and b == 0)):
            if 0 <= a < len(last_unknown):
                last_unknown[a] = pc
    for reg in range(1, len(last_unknown)):
        last_unknown[reg] = max(last_unknown[reg], last_unknown[reg - 1])

    def unreachable_close(pc):
        # There is no fallthrough from a return. All other possible incoming
        # edges, including conditional skip edges, must also be absent.
        return (pc > 0 and insts[pc].get('OpName') == 'Close'
                and not insts[pc].get('_skip') and not insts[pc].get('CustomOp')
                and not insts[pc - 1].get('_skip') and not insts[pc - 1].get('CustomOp')
                and insts[pc - 1].get('OpName') == 'Return' and pc not in incomingjumps)

    def close_returns_immediately(pc):
        # A close followed solely by unconditional jumps and a zero-result
        # return exits the invocation before the detached slots can be reused.
        # Do not swallow a jump instruction that has another incoming edge.
        probe = pc + 1
        seen = set()
        while 0 <= probe < n and probe not in seen and len(seen) < 4096:
            seen.add(probe)
            ins = insts[probe]
            if ins.get('_skip') or ins.get('CustomOp'):
                return False
            if ins.get('OpName') == 'Return' and ins.get('B') == 1:
                return True
            if ins.get('OpName') != 'Jmp' or probe in incomingjumps:
                return False
            probe += 1 + (ins.get('B') or 0)
        return False

    def terminalclose(reg, pc):
        reads, writes = regreadpcs.get(reg, []), regwritepcs.get(reg, [])
        return (0 <= reg < len(last_unknown) and not has_backedge and last_custom <= pc
                and (not reads or reads[-1] <= pc)
                and (not writes or writes[-1] <= pc)
                and last_unknown[reg] <= pc)

    def reconstructed_fixed_results(pc, ins):
        # Ordinary fixed-result calls/varargs are emitted as assignments to
        # their result registers. Generic-for setup substitutes expressions
        # instead, so it is not a verified write to those registers.
        if ins.get("_skip") or ins.get("CustomOp"):
            return False
        op, a = ins.get("OpName"), ins.get("A") or 0
        b, c = ins.get("B") or 0, ins.get("C") or 0
        if op == "VarArg" and b > 2:
            return True
        if op == "Call" and c > 2:
            if c == 4 and pc + 1 < n and insts[pc + 1].get("OpName") == "Jmp":
                target = pc + 2 + (insts[pc + 1].get("B") or 0)
                if (0 <= target < n and insts[target].get("OpName") == "TForLoop"
                    and (insts[target].get("A") or 0) == a):
                    return False
            return True
        return False

    def loop_control_dead_on_exit(reg, loop_pc):
        if not (0 <= reg < 256 and 0 <= loop_pc < n):
            return False
        reads, writes = regreadpcs.get(reg, []), regwritepcs.get(reg, [])
        ri, wi = bisectright(reads, loop_pc), bisectright(writes, loop_pc)
        next_read = reads[ri] if ri < len(reads) else n
        next_write = writes[wi] if wi < len(writes) else n
        if next_read <= next_write and next_read < n or next_write - loop_pc > 4096:
            return False
        if next_write < n:
            written = insts[next_write]
            op, a, b, c = (written.get("OpName"), written.get("A") or 0,
                           written.get("B") or 0, written.get("C") or 0)
            simple_write = op in (
                "Move", "LoadK", "LoadBool", "LoadNil", "GetUpval", "GetGlobal",
                "GetTable", "NewTable", "Self", "Add", "Sub", "Mul", "Div", "Mod",
                "Pow", "Unm", "Not", "Len", "Concat"
            )
            fixed_result = (reconstructed_fixed_results(next_write, written)
                            or (op == "Call" and c == 2)
                            or (op == "VarArg" and b == 2)
                            or (op == "Closure" and a == reg and reg not in insreads[next_write]))
            if not (simple_write or fixed_result):
                return False
            # Open argument calls can read arbitrarily far up the stack even
            # where the explicit read list has not materialized those slots.
            if op == "Call" and b == 0 and a <= reg:
                return False
        # The overwrite must be reached in a straight line and no break from
        # the loop may skip it. Unknown-size operations may observe the slot.
        branch_index = bisectright(branchpcs, loop_pc)
        if next_write < n and branch_index < len(branchpcs) and branchpcs[branch_index] < next_write:
            return False
        if next_write < n:
            for source, target in forwardjumps:
                if source > loop_pc or target <= next_write:
                    continue
                # A jump that skips the overwrite is harmless only if there
                # can be no explicit or implicit access to this slot from its
                # destination onward. In particular, later loops and open
                # argument/result operations invalidate this proof.
                if ((reads and reads[-1] >= target) or last_unknown[reg] >= target
                    or last_loop_access[reg] >= target or last_custom >= target
                    or last_backedge >= target):
                    return False
        for scanpc in range(loop_pc + 1, next_write):
            ins = insts[scanpc]
            if ins.get("_skip"):
                continue
            op = ins.get("OpName")
            a, b, c = ins.get("A") or 0, ins.get("B") or 0, ins.get("C") or 0
            if (ins.get("CustomOp") or (op in ("ForPrep", "ForLoop") and a <= reg <= a + 3)
                or (op == "TForLoop" and a <= reg <= a + 2 + c)
                or (op in ("Call", "TailCall", "Return", "SetList") and b == 0 and a <= reg)
                or (op == "Call" and c == 0 and a <= reg)
                or (op == "VarArg" and b == 0 and a <= reg)):
                return False
        return True

    def loop_control_consumed_open_before_read(reg, loop_pc):
        # A post-loop open producer supplies the only possible values the next
        # B=0 call can read: Top excludes stale high slots on short results.
        # No branch may bypass the producer or enter its consumer.
        if last_backedge > loop_pc:
            return False
        for pc in range(loop_pc + 1, n - 1):
            item = insts[pc]
            if item.get('_skip'):
                continue
            op, a, b, c = (item.get('OpName'), item.get('A') or 0,
                           item.get('B') or 0, item.get('C') or 0)
            if (item.get('CustomOp') or pc in incomingjumps or
                op in ('Jmp', 'ForPrep', 'ForLoop', 'TForLoop', 'Eq', 'Lt', 'Le',
                       'Test', 'TestSet', 'Return', 'TailCall', 'Close') or
                reg in insreads[pc] or reg in inswrites[pc]):
                return False
            if op == 'Call' and c == 0 and b > 0 and a < reg:
                consumer = insts[pc + 1]
                if (consumer.get('_skip') or consumer.get('CustomOp')
                    or consumer.get('OpName') != 'Call' or (consumer.get('B') or 0) != 0
                    or (consumer.get('C') or 0) not in (1, 2)
                    or (consumer.get('A') or 0) >= a or pc + 1 in incomingjumps
                    or any(source <= loop_pc and dest > pc
                           for dest, sources in incomingjumps.items() for source in sources)):
                    return False
                return loop_control_dead_on_exit(reg, pc + 1)
            if (op == 'Call' and c == 0) or (op == 'VarArg' and b == 0):
                return False
        return False

    # A loop's visible VM slot survives its Lua loop-local. Hoist only when a
    # later read may observe that slot; a proven straight-line overwrite makes
    # later reuse a new lifetime. Unknown flow is deliberately treated as live.
    for pc, ins in enumerate(insts):
        if ins.get("_skip") or ins.get("CustomOp") or ins.get("OpName") != "ForPrep":
            continue
        reg = (ins.get("A") or 0) + 3
        target = pc + 1 + (ins.get("B") or 0)
        if 0 <= target < n and insts[target].get("OpName") != "ForLoop":
            target += 1
        reads = regreadpcs.get(reg, [])
        if bisectright(reads, target) < len(reads) and not loop_control_dead_on_exit(reg, target):
            crossbranch.add(reg)

    captured_hoists = crossbranch & upvalregs

    def root_close_shadow_safe(closepc, reg):
        # A forward-only function can detach a hoisted cell at a CLOSE join
        # only if every path that continues past the join executes CLOSE.
        # The renderer separately requires that CLOSE is emitted at root.
        if (has_backedge or reg < numparams or capturepcs[reg][0] >= closepc
            or any(source < closepc and dest > closepc
                   for dest, sources in incomingjumps.items() for source in sources)):
            return False
        for i, item in enumerate(insts):
            if item.get('CustomOp'):
                return False
            if item.get('_skip'):
                continue
            op, a, b, c = (item.get('OpName'), item.get('A') or 0,
                           item.get('B') or 0, item.get('C') or 0)
            if (op in ('ForPrep', 'ForLoop', 'TForLoop')
                or (op == 'Close' and i != closepc and a <= reg)
                or (a <= reg and ((op in ('Call', 'TailCall', 'Return', 'SetList') and b == 0)
                                  or (op == 'Call' and c == 0)
                                  or (op == 'VarArg' and b == 0)))):
                return False
        return True

    hoist_insts = [
        ins for pc, ins in enumerate(insts)
        if not reconstructed_fixed_results(pc, ins)
        and not (ins.get("OpName") == "Close" and not ins.get("_skip")
                and (unreachable_close(pc) or close_returns_immediately(pc)
                     or all(terminalclose(r, pc) or root_close_shadow_safe(pc, r)
                            for r in captured_hoists if r >= (ins.get("A") or 0))))
    ]
    # Suffix minimum of backedge targets allows each producer to exclude a
    # revisit without scanning every CFG edge for every captured register.
    suffix_backedge_target = [n] * (n + 1)
    for dest, sources in incomingjumps.items():
        for source in sources:
            if 0 <= source < n and dest <= source:
                suffix_backedge_target[source] = min(suffix_backedge_target[source], dest)
    # Keep raw skipped control-flow edges too: a transformation may have
    # hidden one from incomingjumps. This can only cause extra rejection.
    for source, item in enumerate(insts):
        if item.get('_skip') and item.get('OpName') in ('Jmp', 'ForPrep', 'ForLoop'):
            dest = source + 1 + (item.get('B') or 0)
            if dest <= source:
                suffix_backedge_target[source] = min(suffix_backedge_target[source], dest)
    for source in range(n - 1, -1, -1):
        suffix_backedge_target[source] = min(suffix_backedge_target[source], suffix_backedge_target[source + 1])

    def precapture_open_call_is_dead(reg, pc, ins):
        # The legacy open producer is represented by an expression rather
        # than assignments. It can intersect a future captured slot only if
        # no closure can have captured it yet, the immediately following call
        # consumes the open values, and the slot is definitely overwritten
        # before any later observation or capture. Loops elsewhere are safe
        # only if no backedge can revisit this producer; entry edges and Edited
        # handlers remain excluded from this narrow proof.
        if (suffix_backedge_target[pc] <= pc or last_custom >= pc
            or ins.get('_skip') or ins.get('CustomOp')
            or ins.get('_edited_open_call') or ins.get('OpName') != 'Call'
            or (ins.get('C') or 0) != 0 or (ins.get('B') or 0) == 0):
            return False
        a = ins.get('A') or 0
        if reg < a or pc + 1 >= n or pc in incomingjumps or pc + 1 in incomingjumps:
            return False
        nxt = insts[pc + 1]
        if (nxt.get('_skip') or nxt.get('CustomOp') or nxt.get('OpName') != 'Call'
            or (nxt.get('B') or 0) != 0 or (nxt.get('C') or 0) not in (1, 2)
            or (nxt.get('A') or 0) >= a):
            return False
        writes = regwritepcs.get(reg, [])
        index = bisectright(writes, pc + 1)
        if index >= len(writes) or writes[index] >= capturepcs[reg][0]:
            return False
        return loop_control_dead_on_exit(reg, pc + 1)

    if not canhoistcaptured(hoist_insts, captured_hoists):
        hoist_ids = {id(ins) for ins in hoist_insts}
        for reg in captured_hoists:
            if not canhoistcaptured(
                [ins for pc, ins in enumerate(insts)
                 if id(ins) in hoist_ids and not precapture_open_call_is_dead(reg, pc, ins)], {reg}
            ):
                raise RuntimeError("captured register crosses reconstructed branch scope")
    if len(crossbranch) + numparams > 180:
        raise RuntimeError("too many branch-live registers")
    persistentlocals = set(range(numparams)) | crossbranch
    for ins in insts:
        persistentlocals.update(ins.get("_edited_setlist_keyregs", []))
        if ins.get("_edited_setlist_open"):
            producer_pc = ins["PC"] - 1
            a = ins.get("A") or 0
            end = insts[producer_pc].get("A") or 0
            persistentlocals.update(range(a + 1, end))
        elif ins.get("_edited_setlist_fixed"):
            a = ins.get("A") or 0
            persistentlocals.update(range(a + 1, a + (ins.get("B") or 0) + 1))
    usedupvalnames = set(upvalnames.values())

    regnames = dict(enumerate(parameternames(numparams, upvalnames)))

    def getvarname(r):
        if r not in regnames:
            cand = f"v{r}"
            while cand in usedupvalnames or cand in regnames.values():
                cand = "_" + cand
            regnames[r] = cand
        return regnames[r]

    rootdeclared = set(range(numparams)) | crossbranch
    regexpr = {r: regnames[r] for r in range(numparams)}
    selfcallinfo = {}
    tablebuilders = {}
    multretreg = [None]

    def hasinrange(sortedlist, loexclusive, hiinclusive):
        idx = bisectright(sortedlist, loexclusive)
        return idx < len(sortedlist) and sortedlist[idx] <= hiinclusive

    def hasjumpover( r, startpc, targetpc ):
        rlist = regreadpcs.get(r)
        if not rlist:
            return False
        wlist = regwritepcs.get(r, [])
        for jpc, jtarget in forwardjumps:
            if startpc <= jpc < targetpc and jtarget > targetpc:
                ridx = bisectright(rlist, jtarget - 1)
                if ridx < len(rlist):
                    rafter = rlist[ridx]
                    widx = bisectright(wlist, jtarget - 1)
                    wafter = wlist[widx] if widx < len(wlist) else n
                    if rafter <= wafter:
                        return True
        return False

    def caninlinebetween(defpc, usepc):
        if not (0 <= defpc < n):
            return False
        defreads = insreads[defpc]
        for k in range(defpc + 1, usepc):
            kins = insts[k]
            if kins.get("_skip") or kins.get("CustomOp"):
                continue
            kop = kins["OpName"]
            if kins.get("_edited_newtable_unpack") or kop in ("SetGlobal", "SetUpval", "Return", "TailCall", "ForPrep", "ForLoop", "TForLoop", "Close"):
                return False
            # Even a one-result call can mutate captured cells, globals, or
            # tables. Moving an earlier expression past it changes ordering.
            if kop == "Call":
                return False
            if inswrites[k] & defreads:
                return False
        return True

    minclose = min((ins.get("A") or 0 for ins in insts if ins.get("OpName") == "Close"), default=None)

    def issingleusetemp(r, defpc):
        # Once a closure has captured a slot, it may observe the cell between
        # an assignment and its next explicit read, including during a call.
        # Slots that are never closed can also stay captured across backedges.
        if r in persistentlocals:
            return False
        if r in upvalregs and (capturepcs[r][0] <= defpc or minclose is None or minclose > r):
            return False
        wlist = regwritepcs.get(r)
        if wlist:
            widx = bisectright(wlist, defpc)
            nextw = wlist[widx] if widx < len(wlist) else n
        else:
            nextw = n
        rlist = regreadpcs.get(r)
        if not rlist:
            return False
        rstart = bisectright(rlist, defpc)
        rend = bisectright(rlist, nextw)
        if rend - rstart != 1:
            return False
        usepc = rlist[rstart]
        if hasinrange(sortedjumptargets, defpc, usepc):
            return False
        if hasinrange(branchpcs, defpc, usepc - 1):
            return False
        if not caninlinebetween(defpc, usepc):
            return False
        if nextw < n and rend < len(rlist):
            if hasjumpover(r, defpc, nextw):
                return False
        return True

    def isdeadloadnil(r, pc):
        if r in upvalregs:
            return False
        wlist = regwritepcs.get(r)
        if not wlist:
            return False
        widx = bisectright(wlist, pc)
        if widx >= len(wlist):
            return False
        nextw = wlist[widx]
        rlist = regreadpcs.get(r)
        if rlist:
            ridx = bisectright(rlist, pc)
            nextr = rlist[ridx] if ridx < len(rlist) else n
        else:
            nextr = n
        if nextw < nextr and not hasjumpover(r, pc, nextw):
            return True
        return False

    def needsparensasprefix(exprs):
        # Only a bare identifier is certainly a prefix expression. Expressions
        # such as `v .. "x"` can begin with a name yet must be grouped before
        # indexing, method calls, or invocation. Parentheses do not change the
        # single-value receiver/callee evaluation.
        return not isvalidident(exprs)

    def rkexpr(val):
        if val >= 256:
            kidx = val - 256
            if 0 <= kidx < len(consts):
                return formatconst(consts[kidx])
            raise RuntimeError("invalid constant operand")
        return readreg(val)

    def readreg(r):
        # IB2 creates Stk as an empty table. A slot with no possible writes,
        # captured binding, loop access, or unknown-size stack operation is
        # therefore nil rather than a generated global variable.
        if (r not in regexpr and r not in persistentlocals and r not in upvalregs
            and not regwritepcs.get(r) and 0 <= r < 256
            and last_unknown[r] < 0 and last_loop_access[r] < 0 and last_custom < 0):
            return "nil"
        if r in tablebuilders:
            entries = tablebuilders.pop(r)
            expr = "{" + ", ".join(entries) + "}"
            regexpr[r] = expr
        return regexpr.get(r, getvarname(r))

    def assignreg(r, expr, lines, curindent, declaredlocals, parentdeclared, forcestmt=False, nextpc=None):
        selfcallinfo.pop(r, None)
        tablebuilders.pop(r, None)
        defpc = (nextpc - 1) if nextpc is not None else -1
        needlocal = forcestmt or (defpc < 0) or (not issingleusetemp(r, defpc))

        if needlocal:
            vname = getvarname(r)
            pad = "    " * curindent
            if r not in declaredlocals:
                declaredlocals.add(r)
                lines.append(f"{pad}local {vname} = {expr}")
            elif (
                r >= numparams
                and r not in upvalregs
                and r not in parentdeclared
                and not re.search(r"\b" + re.escape(vname) + r"\b", expr)
            ):
                lines.append(f"{pad}local {vname} = {expr}")
            elif vname != expr:
                lines.append(f"{pad}{vname} = {expr}")
            regexpr[r] = vname
        else:
            regexpr[r] = expr

    def buildcondexpr(ins):
        op = ins["OpName"]
        a = ins.get("A") or 0
        b = ins.get("B") or 0
        c = ins.get("C") or 0
        if op in ("Eq", "Lt", "Le") and ins.get("_ib2_cmp"):
            lhs, rhs = rkexpr(b), rkexpr(c)
            expr = f"{lhs} {ins['_ib2_cmp']} {rhs}"
            # Negate the exact comparison, not its opposite: for NaN or
            # custom ordering metamethods, x >= y need not equal not(x < y).
            return expr if a == ins["_ib2_sense"] else f"not ({expr})"
        if op == "Eq":
            lhs = rkexpr(b)
            rhs = rkexpr(c)
            return f"{lhs} ~= {rhs}" if a else f"{lhs} == {rhs}"
        elif op == "Lt":
            lhs = rkexpr(b)
            rhs = rkexpr(c)
            return f"{lhs} >= {rhs}" if a else f"{lhs} < {rhs}"
        elif op == "Le":
            lhs = rkexpr(b)
            rhs = rkexpr(c)
            return f"{lhs} > {rhs}" if a else f"{lhs} <= {rhs}"
        elif op == "Test":
            v = readreg(a)
            return f"not {v}" if c else v
        elif op == "TestSet":
            v = readreg(b)
            return f"not {v}" if c else v
        return "true"

    def decompilerange(startpc, endpc, curindent, declaredlocals, parentdeclared, loopexitpc=None):
        lines = []
        pc = startpc
        pad = "    " * curindent

        while pc < endpc and pc < n:
            ins = insts[pc]
            if ins.get("_skip"):
                pc += 1
                continue
            if ins.get("CustomOp"):
                if ins["CustomOp"] != "SetTop":
                    raise RuntimeError("unsupported custom operation")
                multretreg[0] = ins.get("OrigA", 0)
                pc += 1
                continue

            op = ins["OpName"]
            a = ins.get("A") or 0
            b = ins.get("B") or 0
            c = ins.get("C") or 0

            backjmppc = None
            if pc in backjumpsto:
                for scanpc in backjumpsto[pc]:
                    if pc < scanpc < endpc and not insts[scanpc].get("_skip"):
                        backjmppc = scanpc
                        break
            if backjmppc is not None:
                sins = insts[backjmppc]
                sins["_skip"] = True
                whileexitpc = backjmppc + 1
                childdecl = set(declaredlocals)
                childparent = set(declaredlocals)
                if op in ("Eq", "Lt", "Le", "Test", "TestSet") and ins.get("_target_pc") == whileexitpc:
                    condstr = buildcondexpr(ins)
                    bodystart = (ins.get("_jmp_pc") or pc) + 1
                    lines.append(f"{pad}while {condstr} do")
                    bodylines = decompilerange(bodystart, backjmppc, curindent + 1, childdecl, childparent, loopexitpc=whileexitpc)
                    lines.extend(bodylines)
                    lines.append(f"{pad}end")
                    pc = whileexitpc
                    continue
                else:
                    lines.append(f"{pad}while true do")
                    bodylines = decompilerange(pc, backjmppc, curindent + 1, childdecl, childparent, loopexitpc=whileexitpc)
                    lines.extend(bodylines)
                    lines.append(f"{pad}end")
                    pc = whileexitpc
                    continue

            if op == "Move":
                if a != b:
                    val = readreg(b)
                    assignreg(a, val, lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                pc += 1

            elif op == "LoadK":
                if not 0 <= b < len(consts):
                    raise RuntimeError("invalid constant index")
                val = formatconst(consts[b])
                assignreg(a, val, lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                pc += 1

            elif op == "LoadBool":
                val = "true" if b != 0 else "false"
                assignreg(a, val, lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                if c != 0:
                    pc += 2
                else:
                    pc += 1

            elif op == "LoadNil":
                for r in range(a, b + 1):
                    if isdeadloadnil(r, pc) and r not in declaredlocals:
                        regexpr[r] = "nil"
                        continue
                    assignreg(r, "nil", lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                pc += 1

            elif op == "GetUpval":
                if b not in upvalnames:
                    raise RuntimeError("unresolved upvalue binding")
                uname = upvalnames[b]
                assignreg(a, uname, lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                pc += 1

            elif op == "SetUpval":
                if b not in upvalnames:
                    raise RuntimeError("unresolved upvalue binding")
                uname = upvalnames[b]
                val = readreg(a)
                lines.append(f"{pad}{uname} = {val}")
                pc += 1

            elif op == "GetGlobal":
                gname = consts[b] if 0 <= b < len(consts) else f"_G[{b}]"
                if not isvalidident(gname):
                    gname = f"_G[{formatconst(gname)}]"
                assignreg(a, gname, lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                pc += 1

            elif op == "SetGlobal":
                gname = consts[b] if 0 <= b < len(consts) else f"_G[{b}]"
                val = readreg(a)
                if isvalidident(gname):
                    lines.append(f"{pad}{gname} = {val}")
                else:
                    lines.append(f"{pad}_G[{formatconst(gname)}] = {val}")
                pc += 1

            elif op == "NewTable":
                if ins.get("_edited_setlist_new") or ins.get("_edited_newtable_unpack"):
                    init = f"{{unpack({{}}, 1, {b})}}" if ins.get("_edited_newtable_unpack") else "{}"
                    assignreg(a, init, lines, curindent, declaredlocals, parentdeclared,
                              forcestmt=True, nextpc=pc + 1)
                    pc += 1
                    continue
                if (
                    pc + 2 < n
                    and not insts[pc + 1].get("_skip")
                    and not insts[pc + 2].get("_skip")
                    and insts[pc + 1]["OpName"] == "VarArg"
                    and (insts[pc + 1].get("A") or 0) == a + 1
                    and (insts[pc + 1].get("B") or 0) == 0
                    and insts[pc + 2]["OpName"] == "SetList"
                    and (insts[pc + 2].get("A") or 0) == a
                    and (insts[pc + 2].get("B") or 0) == 0
                ):
                    insts[pc + 1]["_skip"] = True
                    insts[pc + 2]["_skip"] = True
                    assignreg(a, "{...}", lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 3)
                    pc += 3
                    continue
                wlist = regwritepcs.get(a)
                if wlist:
                    widx = bisectright(wlist, pc)
                    nextw = wlist[widx] if widx < len(wlist) else n
                else:
                    nextw = n
                rlist = regreadpcs.get(a, [])
                rstart = bisectright(rlist, pc)
                rend = bisectright(rlist, nextw)
                noninitreads = [
                    rlist[k] for k in range(rstart, rend)
                    if not (insts[rlist[k]]["OpName"] in ("SetTable", "SetList") and (insts[rlist[k]].get("A") or 0) == a)
                ]
                if a not in persistentlocals and len(noninitreads) == 1:
                    tablebuilders[a] = []
                    regexpr[a] = "{}"
                else:
                    assignreg(a, "{}", lines, curindent, declaredlocals, parentdeclared, forcestmt=True, nextpc=pc + 1)
                pc += 1

            elif op == "GetTable":
                tbl = readreg(b)
                if needsparensasprefix(tbl):
                    tbl = f"({tbl})"
                if c >= 256 and 0 <= (c - 256) < len(consts) and isvalidident(consts[c - 256]):
                    expr = f"{tbl}.{consts[c - 256]}"
                else:
                    idx = rkexpr(c)
                    expr = f"{tbl}[{idx}]"
                assignreg(a, expr, lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                pc += 1

            elif op == "SetTable":
                val = rkexpr(c)
                if a in tablebuilders:
                    if b >= 256 and 0 <= (b - 256) < len(consts) and isvalidident(consts[b - 256]):
                        tablebuilders[a].append(f"{consts[b - 256]} = {val}")
                    else:
                        idx = rkexpr(b)
                        tablebuilders[a].append(f"[{idx}] = {val}")
                else:
                    tbl = readreg(a)
                    grouped = needsparensasprefix(tbl)
                    if grouped:
                        tbl = f"({tbl})"
                    if b >= 256 and 0 <= (b - 256) < len(consts) and isvalidident(consts[b - 256]):
                        target = f"{tbl}.{consts[b - 256]}"
                    else:
                        idx = rkexpr(b)
                        target = f"{tbl}[{idx}]"
                    assignment = f"{target} = {val}"
                    # A bare leading semicolon is not legal at the start of a
                    # Lua 5.1 block. `do` also separates a parenthesized target
                    # from any preceding expression statement.
                    lines.append(f"{pad}do {assignment} end" if grouped else f"{pad}{assignment}")
                pc += 1

            elif op == "SetList":
                if ins.get("_edited_setlist_open"):
                    if a in tablebuilders or multretreg[0] is None or multretreg[0] <= a:
                        raise RuntimeError("unsafe open-result table reconstruction")
                    tbl = readreg(a)
                    values = [readreg(r) for r in range(a + 1, multretreg[0] + 1)]
                    lines.append(f'{pad}do (function(t, ...) local values = {{...}}; '
                                 f'for i = 1, {select_helper}("#", ...) do t[i] = values[i] end '
                                 f'end)({tbl}, {", ".join(values)}) end')
                    pc += 1
                    continue
                if ins.get("_edited_setlist_fixed"):
                    if a in tablebuilders:
                        raise RuntimeError("unsafe fixed-result table reconstruction")
                    tbl = readreg(a)
                    for i in range(1, b + 1):
                        lines.append(f"{pad}{tbl}[{i}] = {readreg(a + i)}")
                    pc += 1
                    continue
                if b == 0:
                    topr = multretreg[0] if multretreg[0] is not None else a + 1
                    items = [readreg(r) for r in range(a + 1, topr + 1)]
                else:
                    items = [readreg(r) for r in range(a + 1, a + b + 1)]
                if a in tablebuilders:
                    tablebuilders[a].extend(items)
                else:
                    tbl = readreg(a)
                    for item in items:
                        lines.append(f"{pad}table.insert({tbl}, {item})")
                pc += 1

            elif op == "Self":
                obj = readreg(b)
                if needsparensasprefix(obj):
                    obj = f"({obj})"
                if c >= 256 and 0 <= (c - 256) < len(consts) and isvalidident(consts[c - 256]):
                    mname = consts[c - 256]
                    selfcallinfo[a] = (obj, mname)
                    regexpr[a + 1] = obj
                    regexpr[a] = f"{obj}.{mname}"
                else:
                    idx = rkexpr(c)
                    regexpr[a + 1] = obj
                    regexpr[a] = f"{obj}[{idx}]"
                pc += 1

            elif op in ("Add", "Sub", "Mul", "Div", "Mod", "Pow"):
                sym = {"Add": "+", "Sub": "-", "Mul": "*", "Div": "/", "Mod": "%", "Pow": "^"}[op]
                lhs = rkexpr(b)
                rhs = rkexpr(c)
                assignreg(a, f"({lhs} {sym} {rhs})", lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                pc += 1

            elif op in ("Unm", "Not", "Len"):
                rhs = readreg(b)
                if op == "Unm":
                    expr = f"-{rhs}"
                elif op == "Not":
                    expr = f"not {rhs}"
                else:
                    expr = f"#{rhs}"
                assignreg(a, expr, lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                pc += 1

            elif op == "Concat":
                parts = [readreg(r) for r in range(b, c + 1)]
                assignreg(a, " .. ".join(parts), lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                pc += 1

            elif op in ("Call", "TailCall"):
                if op == "TailCall" and ins.get("_edited_tail_list"):
                    # Reproduce the generator's incremental #Args appends;
                    # Lua array literals/direct calls do not compact nils in
                    # the same way. Only accept a method when its receiver and
                    # lookup can safely move past simple argument loads.
                    if b == 1 or unpack_helper is None:
                        raise RuntimeError("unsafe edited tail call")
                    method = selfcallinfo.get(a)
                    if method:
                        selfpc = pc - 1
                        while selfpc >= 0 and insts[selfpc].get('OpName') in ('LoadK', 'LoadNil', 'LoadBool'):
                            selfpc -= 1
                        if (b == 0 or selfpc < 0 or insts[selfpc].get('OpName') != 'Self'
                            or (insts[selfpc].get('A') or 0) != a
                            or not isvalidident(method[0])
                            or any(k in incomingjumps for k in range(selfpc + 1, pc + 1))):
                            raise RuntimeError("unsafe edited method tail call")
                        loaded = set()
                        for k in range(selfpc + 1, pc):
                            x = insts[k]
                            op2, a2, b2, c2 = (x.get('OpName'), x.get('A') or 0,
                                               x.get('B') or 0, x.get('C') or 0)
                            written = set(range(a2, b2 + 1)) if op2 == 'LoadNil' else {a2}
                            if (x.get('_skip') or x.get('CustomOp') or
                                op2 == 'LoadBool' and c2 != 0 or
                                not written or not written <= set(range(a + 2, a + b)) or
                                (insts[selfpc].get('B') or 0) in written or
                                written & upvalregs):
                                raise RuntimeError("unsafe edited method tail call")
                            loaded.update(written)
                        if loaded != set(range(a + 2, a + b)):
                            raise RuntimeError("unsafe edited method tail call")
                    reserved = set(regnames.values()) | set(upvalnames.values()) | set(
                        item for item in consts if isinstance(item, str))
                    reserved.update((select_helper, unpack_helper))
                    fnname = "__ib2_tail_fn"
                    while fnname in reserved:
                        fnname += "_"
                    reserved.add(fnname)
                    argname = "__ib2_tail_args"
                    while argname in reserved:
                        argname += "_"
                    fnvalue = readreg(a)
                    lines.append(f"{pad}do")
                    if method:
                        reserved.add(argname)
                        recvname = "__ib2_tail_receiver"
                        while recvname in reserved:
                            recvname += "_"
                        lines.append(f"{pad}    local {recvname} = {method[0]}")
                        fnvalue = f"{recvname}.{method[1]}"
                    lines.append(f"{pad}    local {fnname} = {fnvalue}")
                    if b == 0:
                        if multretreg[0] is None or multretreg[0] < a + 1:
                            raise RuntimeError("unsafe edited open tail call")
                        args = [readreg(r) for r in range(a + 1, multretreg[0] + 1)]
                        reserved.add(argname)
                        def fresh(base):
                            while base in reserved:
                                base += "_"
                            reserved.add(base)
                            return base
                        packname = fresh("__ib2_tail_pack")
                        countname = fresh("__ib2_tail_count")
                        indexname = fresh("__ib2_tail_index")
                        lines.append(f"{pad}    local function {packname}(...)")
                        lines.append(f"{pad}        local {argname} = {{}}")
                        lines.append(f"{pad}        local {countname} = {select_helper}(\"#\", ...)")
                        lines.append(f"{pad}        for {indexname} = 1, {countname} do")
                        lines.append(f"{pad}            {argname}[#{argname} + 1] = {select_helper}({indexname}, ...)")
                        lines.append(f"{pad}        end")
                        lines.append(f"{pad}        return {fnname}({unpack_helper}({argname}, 1, {countname}))")
                        lines.append(f"{pad}    end")
                        lines.append(f"{pad}    return {packname}({', '.join(args)})")
                    else:
                        args = ([recvname] + [readreg(r) for r in range(a + 2, a + b)]
                                if method else [readreg(r) for r in range(a + 1, a + b)])
                        lines.append(f"{pad}    local {argname} = {{}}")
                        for arg in args:
                            lines.append(f"{pad}    {argname}[#{argname} + 1] = {arg}")
                        lines.append(f"{pad}    return {fnname}({unpack_helper}({argname}, 1, {b - 1}))")
                    lines.append(f"{pad}end")
                    if pc + 1 < n and insts[pc + 1]["OpName"] == "Return":
                        insts[pc + 1]["_skip"] = True
                    pc += 1
                    continue
                ismethod = a in selfcallinfo
                if ismethod:
                    objexpr, mname = selfcallinfo.pop(a)
                    fnstr = f"{objexpr}:{mname}"
                    argstart = a + 2
                else:
                    fnstr = readreg(a)
                    if needsparensasprefix(fnstr):
                        fnstr = f"({fnstr})"
                    argstart = a + 1

                if b == 0:
                    if (
                        edited_calls
                        and ismethod
                        and (multretreg[0] is None or multretreg[0] < argstart)
                    ):
                        raise RuntimeError("unsafe open-result method call")
                    topr = (
                        multretreg[0]
                        if (multretreg[0] is not None and multretreg[0] >= argstart)
                        else argstart
                    )
                    args = [readreg(r) for r in range(argstart, topr + 1)]
                elif b == 1:
                    args = []
                else:
                    args = [readreg(r) for r in range(argstart, a + b)]

                callstr = f"{fnstr}({', '.join(args)})"

                if op == "TailCall":
                    if pc + 1 < n and insts[pc + 1]["OpName"] == "Return":
                        insts[pc + 1]["_skip"] = True
                    hasmore = any(
                        not insts[k].get("_skip")
                        and not (
                            k == n - 1
                            and insts[k]["OpName"] == "Return"
                            and (insts[k].get("B") or 0) == 1
                        )
                        for k in range(pc + 1, min(endpc, n))
                    )
                    if hasmore:
                        lines.append(f"{pad}do return {callstr} end")
                    else:
                        lines.append(f"{pad}return {callstr}")
                elif c == 1:
                    if callstr.startswith("("):
                        lines.append(f"{pad}do {callstr} end")
                    else:
                        lines.append(f"{pad}{callstr}")
                elif c == 0:
                    regexpr[a] = callstr
                    multretreg[0] = a
                elif c == 2:
                    assignreg(a, callstr, lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                elif (
                    c == 4
                    and pc + 1 < n
                    and insts[pc + 1]["OpName"] == "Jmp"
                    and 0 <= (pc + 1) + 1 + (insts[pc + 1].get("B") or 0) < n
                    and insts[(pc + 1) + 1 + (insts[pc + 1].get("B") or 0)]["OpName"] == "TForLoop"
                    and (insts[(pc + 1) + 1 + (insts[pc + 1].get("B") or 0)].get("A") or 0) == a
                ):
                    regexpr[a] = callstr
                    regexpr[a + 1] = None
                    regexpr[a + 2] = None
                else:
                    lhsvars = []
                    fresh = []
                    newnames = []
                    protected = []
                    for r in range(a, a + c - 1):
                        vname = getvarname(r)
                        if r not in declaredlocals:
                            declaredlocals.add(r)
                            fresh.append(vname)
                            newnames.append(vname)
                        elif r in upvalregs or r in persistentlocals or r in parentdeclared or r < numparams:
                            protected.append(vname)
                        else:
                            fresh.append(vname)
                        regexpr[r] = vname
                        lhsvars.append(vname)
                    if fresh and protected:
                        # 'local x, y = f()' would shadow an existing x cell.
                        # Reuse existing non-captured locals too, because they
                        # can appear in f's expression, and declare only slots
                        # not previously declared in this scope.
                        if any(re.search(r"\b" + re.escape(name) + r"\b", callstr) for name in newnames):
                            raise RuntimeError("multi-result declaration would shadow call expression")
                        if newnames:
                            lines.append(f"{pad}local {', '.join(newnames)}")
                        lines.append(f"{pad}{', '.join(lhsvars)} = {callstr}")
                    else:
                        prefix = "local " if fresh else ""
                        lines.append(f"{pad}{prefix}{', '.join(lhsvars)} = {callstr}")
                pc += 1

            elif op == "Return":
                if b == 1 and pc == n - 1:
                    pc += 1
                    continue
                if pc + 1 < n and insts[pc + 1]["OpName"] == "Return" and (insts[pc + 1].get("B") or 0) == 1:
                    insts[pc + 1]["_skip"] = True
                if b == 0:
                    topr = multretreg[0] if (multretreg[0] is not None and multretreg[0] >= a) else a
                    vals = [readreg(r) for r in range(a, topr + 1)]
                elif b == 1:
                    vals = []
                else:
                    vals = [readreg(r) for r in range(a, a + b - 1)]
                hasmore = any(not insts[k].get("_skip") for k in range(pc + 1, min(endpc, n)))
                retstmt = f"return {', '.join(vals)}" if vals else "return"
                if hasmore:
                    lines.append(f"{pad}do {retstmt} end")
                else:
                    lines.append(f"{pad}{retstmt}")
                pc += 1

            elif op == "VarArg":
                if b == 0:
                    regexpr[a] = "..."
                    multretreg[0] = a
                elif b == 2:
                    assignreg(a, "...", lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                elif b > 2:
                    lhsvars = []
                    fresh = []
                    protected = []
                    for r in range(a, a + b - 1):
                        vname = getvarname(r)
                        if r in declaredlocals and (r in upvalregs or r in persistentlocals or r in parentdeclared or r < numparams):
                            protected.append(vname)
                        else:
                            fresh.append(vname)
                        declaredlocals.add(r)
                        regexpr[r] = vname
                        lhsvars.append(vname)
                    if protected:
                        if fresh:
                            lines.append(f"{pad}local {', '.join(fresh)}")
                        lines.append(f"{pad}{', '.join(lhsvars)} = ...")
                    else:
                        lines.append(f"{pad}local {', '.join(lhsvars)} = ...")
                pc += 1

            elif op == "Close":
                if unreachable_close(pc):
                    pc += 1
                    continue
                # A close followed only by unconditional jumps to a zero-value
                # return is exactly function exit: Lua closes its locals there.
                # Do not replace non-tail closes where execution can resume.
                probe = pc + 1
                visited = set()
                while 0 <= probe < n and probe not in visited:
                    visited.add(probe)
                    after = insts[probe]
                    if after.get("_skip") or after.get("CustomOp"):
                        break
                    if after["OpName"] == "Jmp":
                        probe += 1 + (after.get("B") or 0)
                        continue
                    if after["OpName"] == "Return" and after.get("B") == 1:
                        lines.append(f"{pad}return")
                        return lines
                    break
                # A Lua local already gets a fresh cell on every entry to its
                # lexical block. It implements CLOSE only when that local was
                # declared in this block, and the register is never touched or
                # recaptured after CLOSE before the block ends. Otherwise VM
                # register reuse could mutate a cell that should be detached.
                # On a straight-line root chunk, detach captured cells exactly
                # as the VM does by shadowing each closed local. Existing
                # closures retain the old cell; later register use sees the
                # new local, initialized from the old stack value. Restrict to
                # fixed-width accesses and no incoming or branching flow.
                closed = sorted(r for r in upvalregs if r >= a)
                generic_iteration_end = (curindent > indent and closed and endpc < n
                    and insts[endpc].get('OpName') == 'TForLoop'
                    and all(x.get('_skip') for x in insts[pc + 1:endpc])
                    and all(r in declaredlocals and generic_loop_capture_is_detached(r, n)
                            for r in closed))
                if generic_iteration_end:
                    pc += 1
                    continue
                linear = (curindent == indent and endpc == n and not incomingjumps
                          and all(not x.get('CustomOp') and
                                  (x.get('_skip') or x.get('OpName') not in
                                   ('Jmp', 'ForPrep', 'ForLoop', 'TForLoop',
                                    'Eq', 'Lt', 'Le', 'Test', 'TestSet'))
                                  for x in insts)
                          and all(r in declaredlocals and r not in parentdeclared
                                  and r not in crossbranch and capturepcs[r][0] < pc
                                  for r in closed))
                if linear:
                    for later in range(pc + 1, n):
                        future = insts[later]
                        if future.get('_skip'):
                            continue
                        op2, a2, b2, c2 = (future.get('OpName'), future.get('A') or 0,
                                           future.get('B') or 0, future.get('C') or 0)
                        if any(r >= a2 for r in closed) and (
                            (op2 in ('Call', 'TailCall', 'Return', 'SetList') and b2 == 0)
                            or (op2 == 'Call' and c2 == 0)
                            or (op2 == 'VarArg' and b2 == 0)):
                            linear = False
                            break
                joined = (curindent == indent and endpc == n and closed
                          and all(r in declaredlocals and root_close_shadow_safe(pc, r)
                                  for r in closed))
                if (linear and closed) or joined:
                    for r in closed:
                        name = getvarname(r)
                        lines.append(f"{pad}local {name} = {name}")
                        regexpr[r] = name
                    pc += 1
                    continue
                for r in (r for r in upvalregs if r >= a):
                    if r not in declaredlocals:
                        raise RuntimeError("cannot reconstruct captured-register close")
                    if r in parentdeclared:
                        if r in crossbranch and terminalclose(r, pc):
                            continue
                        raise RuntimeError("cannot reconstruct captured-register close")
                    for later in range(pc + 1, min(endpc, n)):
                        future = insts[later]
                        if future.get("_skip"):
                            continue
                        if r in insreads[later] or r in inswrites[later]:
                            raise RuntimeError("cannot reconstruct captured-register close")
                        if future.get("OpName") == "Closure" and ("reg", r) in future.get("_upval_bindings", []):
                            raise RuntimeError("cannot reconstruct captured-register close")
                pc += 1

            elif op == "Closure":
                if 0 <= b < len(protos):
                    proto = protos[b]
                    # A Lua local is not in scope in its own initializer.
                    # Recursive closures need the cell declared before the
                    # function expression that captures that same register.
                    if ("reg", a) in ins.get("_upval_bindings", []):
                        name = getvarname(a)
                        if a not in declaredlocals:
                            lines.append(f"{pad}local {name}")
                            declaredlocals.add(a)
                        regexpr[a] = name
                    childupvals = {}
                    for uidx, (btype, bidx) in enumerate(ins.get("_upval_bindings", [])):
                        if btype == "reg":
                            childupvals[uidx] = readreg(bidx)
                        else:
                            if bidx not in upvalnames:
                                raise RuntimeError("unresolved inherited upvalue")
                            childupvals[uidx] = upvalnames[bidx]
                    if any(not isvalidident(name) for name in childupvals.values()):
                        raise RuntimeError("captured register is not a stable local")
                    pparams = parameternames(proto.get("Parameters") or 0, childupvals)
                    if proto.get("VarArg"):
                        pparams.append("...")
                    bodystr = decompilechunk(proto, curindent + 1, childupvals, select_helper, unpack_helper)
                    if bodystr.strip():
                        fnexpr = f"function({', '.join(pparams)})\n{bodystr}\n{pad}end"
                    else:
                        fnexpr = f"function({', '.join(pparams)}) end"
                else:
                    raise RuntimeError("invalid closure prototype")
                assignreg(a, fnexpr, lines, curindent, declaredlocals, parentdeclared, nextpc=pc + 1)
                pc += 1

            elif op == "ForPrep":
                startv = readreg(a)
                limitv = readreg(a + 1)
                stepv = readreg(a + 2)
                forlooppc = pc + 1 + b
                if 0 <= forlooppc < n and insts[forlooppc]["OpName"] != "ForLoop" and forlooppc + 1 < n and insts[forlooppc + 1]["OpName"] == "ForLoop":
                    forlooppc += 1
                loopvar = f"i_{a + 3}"
                while loopvar in usedupvalnames or loopvar in regnames.values():
                    loopvar = "_" + loopvar
                visible_reg = a + 3
                escaping = visible_reg in crossbranch
                if escaping:
                    # A captured loop register may need a fresh cell on close;
                    # do not silently turn those lifetimes into one root cell.
                    if visible_reg in upvalregs:
                        raise RuntimeError("captured loop counter escapes its reconstructed scope")
                    # A Lua numeric for snapshots its hidden controls. Only use
                    # it for this new case when the VM's controls cannot be
                    # observed or changed inside/after the loop. Unknown-sized
                    # stack accesses and nonstandard entries also defeat proof.
                    controls = set(range(a, a + 3))
                    if (not (pc + 1 <= forlooppc < n)
                        or insts[forlooppc].get("OpName") != "ForLoop"
                        or (insts[forlooppc].get("A") or 0) != a
                        or forlooppc + 1 + (insts[forlooppc].get("B") or 0) != pc + 1
                        or any(capturepcs[r][0] <= forlooppc or last_backedge > forlooppc
                               for r in controls & upvalregs)
                        or any(not (loop_control_dead_on_exit(r, forlooppc)
                                    or loop_control_consumed_open_before_read(r, forlooppc))
                               for r in controls)):
                        raise RuntimeError("unsafe escaping numeric loop controls")
                    for bodypc in range(pc + 1, forlooppc):
                        bodyins = insts[bodypc]
                        if bodyins.get("_skip"):
                            continue
                        bodyop = bodyins.get("OpName")
                        ba, bb, bc = bodyins.get("A") or 0, bodyins.get("B") or 0, bodyins.get("C") or 0
                        if (bodyins.get("CustomOp") or controls & (insreads[bodypc] | inswrites[bodypc])
                            or (bodyop in ("ForPrep", "ForLoop") and controls & set(range(ba, ba + 4)))
                            or (bodyop == "TForLoop" and controls & set(range(ba, ba + 3 + bc)))
                            # Open stack operations only reach slots at or
                            # above A; later temporaries cannot overwrite or
                            # observe the hidden controls below them.
                            or (bodyop in ("Call", "TailCall", "Return", "SetList") and bb == 0 and ba <= a + 2)
                            or (bodyop == "Call" and bc == 0 and ba <= a + 2)
                            or (bodyop == "VarArg" and bb == 0 and ba <= a + 2)):
                            raise RuntimeError("unsafe escaping numeric loop controls")
                    targets = sortedincomingtargets[bisectright(sortedincomingtargets, pc):
                                                   bisectright(sortedincomingtargets, forlooppc)]
                    if any(source != pc and not (pc < source <= forlooppc)
                           for target in targets for source in incomingjumps.get(target, [])):
                        raise RuntimeError("unsafe entry into numeric loop")
                    visible_name = getvarname(visible_reg)
                    regexpr[visible_reg] = visible_name
                else:
                    regnames[visible_reg] = loopvar
                    regexpr[visible_reg] = loopvar
                childdecl = set(declaredlocals) | {visible_reg}
                childparent = set(declaredlocals) | {visible_reg}
                steppart = "" if stepv == "1" else f", {stepv}"
                lines.append(f"{pad}for {loopvar} = {startv}, {limitv}{steppart} do")
                if pc + 1 <= forlooppc < n:
                    insts[forlooppc]["_skip"] = True
                    if escaping:
                        lines.append(f"{'    ' * (curindent + 1)}{visible_name} = {loopvar}")
                    bodylines = decompilerange(pc + 1, forlooppc, curindent + 1, childdecl, childparent, loopexitpc=forlooppc + 1)
                    lines.extend(bodylines)
                    pc = forlooppc + 1
                else:
                    raise RuntimeError("unresolved numeric loop")
                lines.append(f"{pad}end")

            elif op == "Jmp":
                # Some Edited generators emit an unconditional jump directly
                # after a return in an if/else arm. The jump is unreachable only
                # if no other edge enters at this instruction. Do not generalize
                # this to reachable forward jumps or jumps into the instruction.
                if (pc > 0 and insts[pc - 1].get("OpName") == "Return"
                    and not insts[pc - 1].get("_skip")
                    and not insts[pc - 1].get("CustomOp") and pc not in jumptargets):
                    pc += 1
                    continue
                target = pc + 1 + b
                if target == pc:
                    lines.append(f"{pad}while true do end")
                    return lines
                if pc < target < endpc and target < n and insts[target]["OpName"] == "TForLoop":
                    tforins = insts[target]
                    tfa = tforins.get("A") or 0
                    tfc = tforins.get("C") or 1
                    if tforins.get("_edited_tfor_truthy"):
                        # Generic-for syntax snapshots its hidden controls and
                        # scopes the visible results to the loop. Refuse cases
                        # where those VM registers can be observed differently.
                        controls = set(range(tfa, tfa + 3))
                        results = set(range(tfa + 3, tfa + 3 + tfc))
                        if (tforins.get("_jmp_pc") != target + 1
                            or tforins.get("_target_pc") != pc + 1
                            or target + 1 in incomingjumps
                            or controls & upvalregs
                            or any(not generic_loop_capture_is_detached(r, n) for r in results & upvalregs)
                            or results & crossbranch
                            or any(not loop_control_dead_on_exit(r, target + 1)
                                   for r in controls | results)):
                            raise RuntimeError("unsafe edited generic loop register lifetime")
                        for bodypc in range(pc + 1, target):
                            item = insts[bodypc]
                            if item.get("_skip"):
                                continue
                            op, a, b, c = (item.get("OpName"), item.get("A") or 0,
                                           item.get("B") or 0, item.get("C") or 0)
                            if (item.get("CustomOp") or controls & (insreads[bodypc] | inswrites[bodypc])
                                or (op in ("Call", "TailCall", "Return", "SetList") and b == 0 and a <= tfa + 2)
                                or (op == "Call" and c == 0 and a <= tfa + 2)
                                or (op == "VarArg" and b == 0 and a <= tfa + 2)):
                                raise RuntimeError("unsafe edited generic loop controls")
                        entries = sortedincomingtargets[bisectright(sortedincomingtargets, pc):
                                                        bisectright(sortedincomingtargets, target)]
                        if any(source != pc and not (pc < source <= target + 1)
                               for entry in entries for source in incomingjumps.get(entry, [])):
                            raise RuntimeError("unsafe entry into edited generic loop")
                    if regexpr.get(tfa + 1) is None and regexpr.get(tfa + 2) is None:
                        iterstr = readreg(tfa)
                    else:
                        g0 = readreg(tfa)
                        g1 = readreg(tfa + 1)
                        g2 = readreg(tfa + 2)
                        if g2 == "nil":
                            iterstr = f"{g0}, {g1}"
                        else:
                            iterstr = f"{g0}, {g1}, {g2}"
                    loopvars = []
                    childdecl = set(declaredlocals)
                    # Loop variables are lexical locals. Preserve any outer
                    # register names/expressions so later register reuse does
                    # not accidentally assign to an out-of-scope loop name.
                    old_loop_regs = {}
                    for idxv in range(tfc):
                        rv = tfa + 3 + idxv
                        old_loop_regs[rv] = (regnames.get(rv), regexpr.get(rv))
                    for idxv in range(tfc):
                        rv = tfa + 3 + idxv
                        vname = f"k_{rv}" if idxv == 0 else f"v_{rv}"
                        while vname in usedupvalnames or vname in regnames.values():
                            vname = "_" + vname
                        regnames[rv] = vname
                        childdecl.add(rv)
                        regexpr[rv] = vname
                        loopvars.append(vname)
                    childparent = set(childdecl)
                    lines.append(f"{pad}for {', '.join(loopvars)} in {iterstr} do")
                    if tforins.get("_edited_tfor_truthy"):
                        # The VM tests truthiness; Lua generic for stops only
                        # on nil. In particular false must not enter the body.
                        lines.append(f"{'    ' * (curindent + 1)}if not {loopvars[0]} then break end")
                    tforins["_skip"] = True
                    nextaftertfor = (tforins.get("_jmp_pc") or target) + 1
                    bodylines = decompilerange(pc + 1, target, curindent + 1, childdecl, childparent, loopexitpc=nextaftertfor)
                    lines.extend(bodylines)
                    lines.append(f"{pad}end")
                    for rv, (old_name, old_expr) in old_loop_regs.items():
                        if old_name is None:
                            regnames.pop(rv, None)
                        else:
                            regnames[rv] = old_name
                        if old_expr is None:
                            regexpr.pop(rv, None)
                        else:
                            regexpr[rv] = old_expr
                    pc = nextaftertfor
                    continue
                elif loopexitpc is not None and target == loopexitpc:
                    hasmore = any(not insts[k].get("_skip") for k in range(pc + 1, min(endpc, n)))
                    lines.append(f"{pad}do break end" if hasmore else f"{pad}break")
                else:
                    raise RuntimeError("unresolved jump")
                pc += 1

            elif op in ("Eq", "Lt", "Le", "Test", "TestSet"):
                def flipcondins(cins):
                    res = dict(cins)
                    cop = res["OpName"]
                    if cop in ("Eq", "Lt", "Le"):
                        res["A"] = 0 if res.get("A") else 1
                    else:
                        res["C"] = 0 if res.get("C") else 1
                    return res

                condstr = buildcondexpr(ins)
                thenstart = (ins.get("_jmp_pc") or pc) + 1
                falsetarget = ins.get("_target_pc", thenstart)

                if op in ("Eq", "Lt", "Le", "Test") and thenstart < falsetarget <= endpc:
                    savedregexpr = dict(regexpr)
                    saveddecl = set(declaredlocals)
                    savedself = dict(selfcallinfo)
                    orclauses = [buildcondexpr(flipcondins(ins))]
                    scanpc = thenstart
                    orsuccess = False
                    pureops = (
                        "Move", "LoadK", "LoadBool", "GetUpval", "GetGlobal", "GetTable",
                        "Self", "Add", "Sub", "Mul", "Div", "Mod", "Pow", "Unm", "Not", "Len", "Concat"
                    )
                    while scanpc < falsetarget:
                        bpc = None
                        pureok = True
                        for k in range(scanpc, falsetarget):
                            kins = insts[k]
                            if kins.get("_skip") or kins.get("CustomOp"):
                                continue
                            if kins["OpName"] in ("Eq", "Lt", "Le", "Test"):
                                bpc = k
                                break
                            if kins["OpName"] not in pureops:
                                pureok = False
                                break
                        if not pureok or bpc is None:
                            break
                        sublines = decompilerange(scanpc, bpc, curindent, declaredlocals, parentdeclared, loopexitpc=loopexitpc)
                        if sublines:
                            break
                        bins = insts[bpc]
                        bthen = (bins.get("_jmp_pc") or bpc) + 1
                        bfalse = bins.get("_target_pc", bthen)
                        if bthen < falsetarget and bfalse == falsetarget:
                            orclauses.append(buildcondexpr(flipcondins(bins)))
                            scanpc = bthen
                        elif bthen == falsetarget and bfalse > falsetarget:
                            orclauses.append(buildcondexpr(bins))
                            condstr = " or ".join(orclauses)
                            thenstart = falsetarget
                            falsetarget = bfalse
                            orsuccess = True
                            break
                        else:
                            break
                    if not orsuccess:
                        regexpr.clear()
                        regexpr.update(savedregexpr)
                        declaredlocals.clear()
                        declaredlocals.update(saveddecl)
                        selfcallinfo.clear()
                        selfcallinfo.update(savedself)

                if (
                    falsetarget == thenstart + 1
                    and thenstart + 1 < n
                    and insts[thenstart]["OpName"] == "LoadBool"
                    and insts[thenstart].get("C") == 1
                    and insts[thenstart + 1]["OpName"] == "LoadBool"
                    and insts[thenstart].get("A") == insts[thenstart + 1].get("A")
                ):
                    dstr = insts[thenstart].get("A") or 0
                    boolins = flipcondins(ins) if (insts[thenstart].get("B") or 0) == 0 else dict(ins)
                    bcond = buildcondexpr(boolins)
                    assignreg(dstr, f"({bcond})", lines, curindent, declaredlocals, parentdeclared, nextpc=thenstart + 2)
                    pc = thenstart + 2
                    continue

                if loopexitpc is not None and falsetarget == loopexitpc:
                    lines.append(f"{pad}if not ({condstr}) then")
                    lines.append(f"{pad}    break")
                    lines.append(f"{pad}end")
                    pc = thenstart
                    continue

                if thenstart < falsetarget:
                    if falsetarget <= endpc:
                        lastthenins = insts[falsetarget - 1]
                        if (
                            not lastthenins.get("_skip")
                            and lastthenins["OpName"] == "Jmp"
                            and (falsetarget - 1) + 1 + (lastthenins.get("B") or 0) >= falsetarget
                        ):
                            endifpc = (falsetarget - 1) + 1 + (lastthenins.get("B") or 0)
                            if loopexitpc is not None and endifpc == loopexitpc and falsetarget == thenstart + 1:
                                lines.append(f"{pad}if {condstr} then")
                                lines.append(f"{pad}    break")
                                lines.append(f"{pad}end")
                                pc = falsetarget
                                continue
                            # A straight-line arm ending in the loop-exit
                            # jump is a conditional break, not an if/else join.
                            # Do not fold nested tests, entries or control flow
                            # into it: they can bypass the exit jump.
                            if (loopexitpc is not None and endifpc == loopexitpc
                                and falsetarget == endpc
                                and all(not insts[k].get('_skip') and not insts[k].get('CustomOp')
                                        and insts[k].get('OpName') == 'SetTable'
                                        and (insts[k].get('A') or 0) not in tablebuilders
                                        and isvalidident(regexpr.get(insts[k].get('A') or 0,
                                                                    getvarname(insts[k].get('A') or 0)))
                                        for k in range(thenstart, falsetarget - 1))
                                and not any(k in incomingjumps for k in range(thenstart + 1, falsetarget))):
                                lines.append(f"{pad}if {condstr} then")
                                childdecl = set(declaredlocals)
                                lines.extend(decompilerange(thenstart, falsetarget - 1, curindent + 1,
                                                            childdecl, set(declaredlocals), loopexitpc=loopexitpc))
                                lines.append(f"{pad}    break")
                                lines.append(f"{pad}end")
                                pc = falsetarget
                                continue
                            # An arm jumping outside this recursively rendered
                            # region is not an if/else join. Truncating it at
                            # endpc can erase a break or other escaping flow.
                            if endifpc > endpc:
                                raise RuntimeError("conditional branch escapes reconstructed scope")
                            lastthenins["_skip"] = True
                            lines.append(f"{pad}if {condstr} then")
                            thendecl = set(declaredlocals)
                            thenparent = set(declaredlocals)
                            thenlines = decompilerange(thenstart, falsetarget - 1, curindent + 1, thendecl, thenparent, loopexitpc=loopexitpc)
                            lines.extend(thenlines)
                            if falsetarget < min(endifpc, endpc):
                                lines.append(f"{pad}else")
                                elsedecl = set(declaredlocals)
                                elseparent = set(declaredlocals)
                                elselines = decompilerange(falsetarget, min(endifpc, endpc), curindent + 1, elsedecl, elseparent, loopexitpc=loopexitpc)
                                lines.extend(elselines)
                            lines.append(f"{pad}end")
                            pc = max(falsetarget, min(endifpc, endpc))
                            continue
                        else:
                            lines.append(f"{pad}if {condstr} then")
                            thendecl = set(declaredlocals)
                            thenparent = set(declaredlocals)
                            thenlines = decompilerange(thenstart, falsetarget, curindent + 1, thendecl, thenparent, loopexitpc=loopexitpc)
                            lines.extend(thenlines)
                            lines.append(f"{pad}end")
                            pc = falsetarget
                            continue
                    else:
                        lines.append(f"{pad}if {condstr} then")
                        thendecl = set(declaredlocals)
                        thenparent = set(declaredlocals)
                        thenlines = decompilerange(thenstart, endpc, curindent + 1, thendecl, thenparent, loopexitpc=loopexitpc)
                        lines.extend(thenlines)
                        lines.append(f"{pad}end")
                        pc = endpc
                        continue
                # Lua 5.1 has no continue statement. For a conditional jump
                # directly to this loop body's backedge target, guard the
                # remaining body instead. Only accept the exact structured
                # loop shape; other backward branches remain unsupported.
                if (op in ("Eq", "Lt", "Le", "Test")
                    and 0 <= falsetarget <= startpc and thenstart <= endpc
                    and loopexitpc == endpc + 1 and endpc < n
                    and insts[endpc].get("_skip")
                    and insts[endpc]["OpName"] == "Jmp"
                    and endpc + 1 + (insts[endpc].get("B") or 0) == falsetarget):
                    lines.append(f"{pad}if {condstr} then")
                    childdecl = set(declaredlocals)
                    bodylines = decompilerange(thenstart, endpc, curindent + 1,
                                               childdecl, set(declaredlocals),
                                               loopexitpc=loopexitpc)
                    lines.extend(bodylines)
                    lines.append(f"{pad}end")
                    return lines
                raise RuntimeError("unresolved conditional control flow")

            else:
                raise RuntimeError(f"unsupported instruction in source reconstruction: {op}")

        return lines

    names = [getvarname(r) for r in sorted(crossbranch)]
    outlines = decompilerange(0, n, indent, rootdeclared, set(rootdeclared))
    if names:
        outlines.insert(0, "    " * indent + "local " + ", ".join(names))
    if isroot and has_setlist:
        outlines.insert(0, "    " * indent + f"local {select_helper} = select")
    if isroot and has_tail_list:
        outlines.insert(0, "    " * indent + f"local {unpack_helper} = unpack")
    return "\n".join(outlines)
