forloop = {
    "String": """local A = Inst[OP_A];
local Step = Stk[A + 2];
local Index = Stk[A] + Step;
Stk[A] = Index;
if (Step > 0) then
if (Index <= Stk[A+1]) then
InstrPoint = Inst[OP_B];
Stk[A+3] = Index;
end
elseif (Index >= Stk[A+1]) then
InstrPoint = Inst[OP_B];
Stk[A+3] = Index;
end""",
    "Create": lambda inst: inst.update({"B": inst["B"] - inst["PC"] - 1}) or inst
}

# Original 2.7.0 increments the program counter by a relative offset.
relative_forloop = {
    "String": """local A = Inst[OP_A];
local Step = Stk[A + 2];
local Index = Stk[A] + Step;
Stk[A] = Index;
if (Step > 0) then
if (Index <= Stk[A+1]) then
InstrPoint = InstrPoint + Inst[OP_B];
Stk[A+3] = Index;
end
elseif (Index >= Stk[A+1]) then
InstrPoint = InstrPoint + Inst[OP_B];
Stk[A+3] = Index;
end""",
    "Strict": True,
    "Create": lambda inst: inst
}
