forprep = {
    "String": """local A = Inst[OP_A];
local Index = Stk[A]
local Step = Stk[A + 2];
if (Step > 0) then
if (Index > Stk[A+1]) then
InstrPoint = Inst[OP_B];
else
Stk[A+3] = Index;
end
elseif (Index < Stk[A+1]) then
InstrPoint = Inst[OP_B];
else
Stk[A+3] = Index;
end""",
    "Create": lambda inst: inst.update({"B": inst["B"] - inst["PC"] - 2}) or inst
}

# Original 2.7.0 uses relative program-counter offsets and the Lua 5.1
# prepare operation. Strict binding prevents mistaking a modified handler for
# the real loop instruction.
relative_forprep = {
    "String": """local A = Inst[OP_A];
Stk[A] = Stk[A] - Stk[A + 2];
InstrPoint = InstrPoint + Inst[OP_B]""",
    "Strict": True,
    "Create": lambda inst: inst
}
