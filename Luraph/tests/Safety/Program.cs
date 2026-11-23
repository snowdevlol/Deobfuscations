using LuraphDeobfuscator.Deobfuscator.IR;
using LuraphDeobfuscator.Deobfuscator.VM;

static LuraphProto Proto(int op) => new() {
    InstructionCount=1, Opcodes=[0,op], RawA=[0,0], RawB=[0,0], RawC=[0,0],
    ModeA=[0,0], ModeB=[0,0], ModeC=[0,0], RegA=[0,0], RegB=[0,1], RegC=[0,0],
    ConstsA=[null,null], ConstsB=[null,null], ProtoRefs=[null,null],
};
static void Rejected(int op, string reason) {
    try { new LuraphLifter().Lift(Proto(op)); }
    catch (InvalidDataException e) when (e.Message.Contains("UNRESOLVED") && e.Message.Contains(reason)) { return; }
    throw new Exception($"Expected unresolved failure for opcode {op}");
}
Rejected(255, "unmapped");
Rejected(13, "internal");
Rejected(46, "fragment commit fallback");
Rejected(6, "pending VM fragment");
var known = new LuraphLifter().Lift(Proto(12));
if (known.Count != 1 || known[0] is not Move) throw new Exception("Known modeled move failed");
Console.WriteLine("Safety checks passed: unknown/internal/fragment rejection and modeled move.");
