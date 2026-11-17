using deobfuscator.Chunk;
using deobfuscator.Emit;
using deobfuscator.Lift;
using deobfuscator.Vm;

var db = new HandlerDb();
db.Handlers[7] = new HandlerInfo { Kind = HandlerKind.GetTable, KeyA = 1, KeyB = 2, KeyC = 3, CIsConst = true };
var proto = new Proto();
proto.Constants.Add(new Constant { Type = ConstantKind.String, Data = "key" });
var ins = new Instruction { Enum = 7, Fields = new() { [1] = 0, [2] = 0, [3] = 0 } };
proto.Instructions.Add(ins);
var wrong = Lifter.PlausibilityScore(proto, db);
ins.Fields[3] = 1;
if (Lifter.PlausibilityScore(proto, db) <= wrong) throw new Exception("invalid constant field was not penalized");

var lifted = new LiftedProto { MaxStack = 255 };
lifted.Constants.Add(new Constant { Type = ConstantKind.String, Data = "key" });
lifted.Code.Add(new LiftedIns { Op = LuaOp.GetTable, A = 0, B = 0, C = 255 });
try { LuacWriter.Write(lifted); throw new Exception("invalid register 255 was emitted"); }
catch (InvalidDataException) { }
lifted.Code[0].C = 256;
LuacWriter.Write(lifted);
lifted.Code[0].C = 257;
try { LuacWriter.Write(lifted); throw new Exception("out-of-range constant was emitted"); }
catch (InvalidDataException) { }
Console.WriteLine("77Fuscator operand regression tests passed");

// More than 256 constants are valid; RK operands have a smaller encoding
// window. Reordering must remap every load/global reference as well as both
// RK operand positions, without touching jump targets or closure indices.
var wide = new LiftedProto { MaxStack = 8, IsVararg = 2 };
for (var i = 0; i < 300; i++) wide.Constants.Add(new Constant { Type = ConstantKind.String, Data = $"unused-{i}" });
wide.Constants[270] = new Constant { Type = ConstantKind.String, Data = "key" };
wide.Constants[280] = new Constant { Type = ConstantKind.Number, Data = 7.0 };
wide.Constants[290] = new Constant { Type = ConstantKind.String, Data = "print" };
wide.Constants[299] = new Constant { Type = ConstantKind.Number, Data = 5.0 };
wide.Code.Add(new LiftedIns { Op = LuaOp.NewTable, A = 0 });
wide.Code.Add(new LiftedIns { Op = LuaOp.SetTable, A = 0, B = 256 + 270, C = 256 + 280 });
wide.Code.Add(new LiftedIns { Op = LuaOp.GetTable, A = 1, B = 0, C = 256 + 270 });
wide.Code.Add(new LiftedIns { Op = LuaOp.Add, A = 1, B = 1, C = 256 + 299 });
wide.Code.Add(new LiftedIns { Op = LuaOp.GetGlobal, A = 2, Bx = 290 });
wide.Code.Add(new LiftedIns { Op = LuaOp.Move, A = 3, B = 1 });
wide.Code.Add(new LiftedIns { Op = LuaOp.Call, A = 2, B = 2, C = 1 });
wide.Code.Add(new LiftedIns { Op = LuaOp.Return, B = 1 });
RkConstantRemapper.Remap(wide);
if ((string)wide.Constants[wide.Code[1].B - 256].Data! != "key"
    || (double)wide.Constants[wide.Code[1].C - 256].Data! != 7.0
    || (double)wide.Constants[wide.Code[3].C - 256].Data! != 5.0
    || (string)wide.Constants[wide.Code[4].Bx].Data! != "print")
    throw new Exception("RK remapping changed constant references");
var wideBytecode = LuacWriter.Write(wide);
if (Environment.GetEnvironmentVariable("F77_REGRESSION_OUTPUT_DIR") is { } wideDir)
    File.WriteAllBytes(Path.Combine(wideDir, "wide-rk.luac"), wideBytecode);
var fields = new LiftedProto { MaxStack = 8 };
for (var i = 0; i < 300; i++) fields.Constants.Add(new Constant { Type = ConstantKind.String, Data = $"field-{i}" });
fields.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = 0, Bx = 299 });
fields.Code.Add(new LiftedIns { Op = LuaOp.SetGlobal, A = 0, Bx = 270 });
fields.Code.Add(new LiftedIns { Op = LuaOp.Self, A = 1, B = 0, C = 256 + 280 });
fields.Code.Add(new LiftedIns { Op = LuaOp.Eq, B = 256 + 270, C = 256 + 299 });
fields.Code.Add(new LiftedIns { Op = LuaOp.Jmp, Target = 5 });
fields.Code.Add(new LiftedIns { Op = LuaOp.Return, B = 1 });
RkConstantRemapper.Remap(fields);
if ((string)fields.Constants[fields.Code[0].Bx].Data! != "field-299"
    || (string)fields.Constants[fields.Code[1].Bx].Data! != "field-270"
    || (string)fields.Constants[fields.Code[2].C - 256].Data! != "field-280"
    || (string)fields.Constants[fields.Code[3].B - 256].Data! != "field-270"
    || (string)fields.Constants[fields.Code[3].C - 256].Data! != "field-299"
    || fields.Code[4].Target != 5)
    throw new Exception("RK remapping missed an opcode or changed control flow");
var tooMany = new LiftedProto { MaxStack = 2 };
for (var i = 0; i < 257; i++) {
    tooMany.Constants.Add(new Constant { Type = ConstantKind.Number, Data = (double)i });
    tooMany.Code.Add(new LiftedIns { Op = LuaOp.GetTable, A = 0, B = 0, C = 256 + i });
}
try { RkConstantRemapper.Remap(tooMany); throw new Exception("oversized RK window was accepted"); }
catch (InvalidDataException) { }
if (tooMany.Code[256].C != 512) throw new Exception("failed RK remap mutated code");
Console.WriteLine("77Fuscator wide RK remapping tests passed");

// Candidate extraction must not rewrite bytecode or claim arbitrary single calls.
var strings = new LiftedProto { MaxStack = 10 };
strings.Constants.Add(new Constant { Type = ConstantKind.String, Data = "K" });
strings.Constants.Add(new Constant { Type = ConstantKind.String, Data = new string("abc".Select(c => (char)(c ^ 'K')).ToArray()) });
strings.Constants.Add(new Constant { Type = ConstantKind.String, Data = new string("xyz".Select(c => (char)(c ^ 'K')).ToArray()) });
strings.Constants.Add(new Constant { Type = ConstantKind.Number, Data = 1.0 });
void AddCandidate(int encrypted)
{
    strings.Code.Add(new LiftedIns { Op = LuaOp.Move, A = 1, B = 0 });
    strings.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = 2, Bx = 0 });
    strings.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = 3, Bx = encrypted });
    strings.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = 4, Bx = 3 });
    strings.Code.Add(new LiftedIns { Op = LuaOp.Call, A = 1, B = 4, C = 2 });
}
AddCandidate(1);
if (StringRecovery.FindCandidates(strings).Count != 0) throw new Exception("single lookalike should not be reported");
AddCandidate(2);
var before = LuacWriter.Write(strings);
var hints = StringRecovery.FindCandidates(strings);
if (hints.Count != 2 || hints[0].Value != "abc" || hints[1].Value != "xyz") throw new Exception("candidate extraction failed");
if (!before.SequenceEqual(LuacWriter.Write(strings))) throw new Exception("candidate extraction changed bytecode");
Console.WriteLine("77Fuscator passive candidate tests passed");

// Exercise the scheduler directly with controlled CFGs, including a generic
// loop, a conditional loop tail, TESTSET's conditional assignment, and multiple
// returns. These are trusted synthetic nodes, never user-supplied scripts.
var nodeType = typeof(Lifter).GetNestedType("Node", System.Reflection.BindingFlags.NonPublic)!;
var lifter = Activator.CreateInstance(typeof(Lifter), System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic,
    null, new object[] { new HandlerDb(), false }, null)!;
var linearize = typeof(Lifter).GetMethod("Linearize", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic)!;
Array Nodes(int count) => Array.CreateInstance(nodeType, count);
void Node(Array nodes, int pc, int op, params (string, object)[] fields)
{
    var node = Activator.CreateInstance(nodeType, true)!;
    nodeType.GetField("OldPC")!.SetValue(node, pc);
    nodeType.GetField("Op")!.SetValue(node, op);
    foreach (var (name, value) in fields) nodeType.GetField(name)!.SetValue(node, value);
    nodes.SetValue(node, pc);
}
LiftedProto Schedule(Array nodes, int entry, List<Constant>? constants = null)
{
    var result = new LiftedProto { MaxStack = 12, IsVararg = 2, Constants = constants ?? new() };
    var warnings = new List<string>();
    linearize.Invoke(lifter, new object[] { nodes, entry, result, (Action<string>)warnings.Add });
    if (warnings.Count != 0) throw new Exception("scheduler warnings: " + string.Join("; ", warnings));
    return result;
}
var graph = Nodes(18);
Node(graph, 0, LuaOp.LoadK, ("A", 0), ("Bx", 0), ("Flow", 1));
Node(graph, 1, LuaOp.GetGlobal, ("A", 1), ("Bx", 1), ("Flow", 2));
Node(graph, 2, LuaOp.NewTable, ("A", 2), ("Flow", 3));
Node(graph, 3, LuaOp.LoadK, ("A", 3), ("Bx", 2), ("Flow", 4));
Node(graph, 4, LuaOp.SetTable, ("A", 2), ("B", 258), ("C", 3), ("Flow", 5));
Node(graph, 5, LuaOp.LoadK, ("A", 3), ("Bx", 3), ("Flow", 6));
Node(graph, 6, LuaOp.SetTable, ("A", 2), ("B", 259), ("C", 3), ("Flow", 7));
Node(graph, 7, LuaOp.Call, ("A", 1), ("B", 2), ("C", 4), ("Flow", 8));
Node(graph, 8, LuaOp.Jmp, ("JumpTarget", 12), ("Transparent", true));
Node(graph, 9, LuaOp.Add, ("A", 0), ("B", 0), ("C", 5), ("Flow", 10));
Node(graph, 10, LuaOp.Jmp, ("JumpTarget", 12), ("Transparent", true));
Node(graph, 12, LuaOp.TForLoop, ("A", 1), ("C", 2), ("JumpTarget", 9), ("SkipTarget", 14));
Node(graph, 14, LuaOp.GetGlobal, ("A", 1), ("Bx", 4), ("Flow", 15));
Node(graph, 15, LuaOp.Move, ("A", 2), ("B", 0), ("Flow", 16));
Node(graph, 16, LuaOp.Call, ("A", 1), ("B", 2), ("C", 1), ("Flow", 17));
Node(graph, 17, LuaOp.Return, ("B", 1), ("NoFlow", true));
var loopConstants = new List<Constant> {
    new() { Type = ConstantKind.Number, Data = 0.0 }, new() { Type = ConstantKind.String, Data = "ipairs" },
    new() { Type = ConstantKind.Number, Data = 1.0 }, new() { Type = ConstantKind.Number, Data = 2.0 },
    new() { Type = ConstantKind.String, Data = "print" },
};
var loopProto = Schedule(graph, 0, loopConstants);
var bodyIndex = loopProto.Code.FindIndex(x => x.OldPC == 9);
var testIndex = loopProto.Code.FindIndex(x => x.OldPC == 12);
if (bodyIndex < 0 || testIndex <= bodyIndex || loopProto.Code[bodyIndex - 1].Op != LuaOp.Jmp
    || loopProto.Code[bodyIndex - 1].Target != testIndex || loopProto.Code[testIndex + 1].Target != bodyIndex)
    throw new Exception("generic-for body/test placement or edges are wrong");
if (Environment.GetEnvironmentVariable("F77_REGRESSION_OUTPUT_DIR") is { } regressionDir)
    File.WriteAllBytes(Path.Combine(regressionDir, "generic-for.luac"), LuacWriter.Write(loopProto));

var testsetGraph = Nodes(7);
Node(testsetGraph, 0, LuaOp.Test, ("A", 0), ("C", 0), ("JumpTarget", 4), ("SkipTarget", 2), ("Flippable", true));
Node(testsetGraph, 2, LuaOp.LoadBool, ("A", 1), ("Flow", 3));
// Even a mistakenly marked TESTSET must not be inverted: that would change
// which branch writes the destination register.
Node(testsetGraph, 3, LuaOp.TestSet, ("A", 1), ("B", 0), ("C", 0), ("JumpTarget", 6), ("SkipTarget", 2), ("Flippable", true));
Node(testsetGraph, 4, LuaOp.Return, ("B", 1), ("NoFlow", true));
Node(testsetGraph, 6, LuaOp.Return, ("B", 1), ("NoFlow", true));
var testset = Schedule(testsetGraph, 0);
var setIndex = testset.Code.FindIndex(x => x.OldPC == 3);
if (setIndex < 0 || testset.Code[setIndex].C != 0 || testset.Code[setIndex + 1].Op != LuaOp.Jmp
    || testset.Code[setIndex + 2].Op != LuaOp.Jmp)
    throw new Exception("TESTSET was inverted or lost one of its branches");
Console.WriteLine("77Fuscator scheduler CFG tests passed");

// A numeric loop whose conditional either continues at FORLOOP or exits early.
var numeric = Nodes(13);
Node(numeric, 0, LuaOp.LoadK, ("A", 0), ("Bx", 0), ("Flow", 1));
Node(numeric, 1, LuaOp.LoadK, ("A", 1), ("Bx", 2), ("Flow", 2));
Node(numeric, 2, LuaOp.LoadK, ("A", 2), ("Bx", 5), ("Flow", 3));
Node(numeric, 3, LuaOp.LoadK, ("A", 3), ("Bx", 2), ("Flow", 4));
Node(numeric, 4, LuaOp.ForPrep, ("A", 1), ("JumpTarget", 8), ("Flow", 5));
Node(numeric, 5, LuaOp.Add, ("A", 0), ("B", 0), ("C", 4), ("Flow", 6));
Node(numeric, 6, LuaOp.Le, ("A", 0), ("B", 262), ("C", 4), ("JumpTarget", 8), ("SkipTarget", 9), ("Flippable", true));
Node(numeric, 8, LuaOp.ForLoop, ("A", 1), ("JumpTarget", 5), ("Flow", 9));
Node(numeric, 9, LuaOp.GetGlobal, ("A", 1), ("Bx", 4), ("Flow", 10));
Node(numeric, 10, LuaOp.Move, ("A", 2), ("B", 0), ("Flow", 11));
Node(numeric, 11, LuaOp.Call, ("A", 1), ("B", 2), ("C", 1), ("Flow", 12));
Node(numeric, 12, LuaOp.Return, ("B", 1), ("NoFlow", true));
var numConstants = new List<Constant>(loopConstants) {
    new() { Type = ConstantKind.Number, Data = 5.0 }, new() { Type = ConstantKind.Number, Data = 3.0 },
};
var numericProto = Schedule(numeric, 0, numConstants);
var compareIndex = numericProto.Code.FindIndex(x => x.OldPC == 6);
var tailIndex = numericProto.Code.FindIndex(x => x.OldPC == 8);
if (tailIndex != compareIndex + 2 || numericProto.Code[compareIndex].A != 1)
    throw new Exception("numeric-for tail was not placed after the conditional");
if (Environment.GetEnvironmentVariable("F77_REGRESSION_OUTPUT_DIR") is { } outputDir)
    File.WriteAllBytes(Path.Combine(outputDir, "numeric-for.luac"), LuacWriter.Write(numericProto));
Console.WriteLine("77Fuscator numeric-for CFG tests passed");

// Shared return must follow both conditional branches without creating a bogus
// loop or disconnecting an else branch in the source decompiler.
foreach (var condition in new[] { false, true })
{
    var branch = Nodes(10);
    Node(branch, 0, LuaOp.LoadBool, ("A", 0), ("B", condition ? 1 : 0), ("Flow", 1));
    Node(branch, 1, LuaOp.Test, ("A", 0), ("C", 0), ("JumpTarget", 6), ("SkipTarget", 3), ("Flippable", true));
    Node(branch, 3, LuaOp.GetGlobal, ("A", 1), ("Bx", 0), ("Flow", 4));
    Node(branch, 4, LuaOp.LoadK, ("A", 2), ("Bx", 1), ("Flow", 5));
    Node(branch, 5, LuaOp.Call, ("A", 1), ("B", 2), ("C", 1), ("Flow", 9));
    Node(branch, 6, LuaOp.GetGlobal, ("A", 1), ("Bx", 0), ("Flow", 7));
    Node(branch, 7, LuaOp.LoadK, ("A", 2), ("Bx", 2), ("Flow", 8));
    Node(branch, 8, LuaOp.Call, ("A", 1), ("B", 2), ("C", 1), ("Flow", 9));
    Node(branch, 9, LuaOp.Return, ("B", 1), ("NoFlow", true));
    var branchProto = Schedule(branch, 0, new List<Constant> {
        new() { Type = ConstantKind.String, Data = "print" },
        new() { Type = ConstantKind.String, Data = "true-branch" },
        new() { Type = ConstantKind.String, Data = "false-branch" },
    });
    if (branchProto.Code.FindIndex(x => x.OldPC == 9) <= branchProto.Code.FindIndex(x => x.OldPC == 8))
        throw new Exception("shared return was placed before a pending branch");
    if (Environment.GetEnvironmentVariable("F77_REGRESSION_OUTPUT_DIR") is { } outputPath)
        File.WriteAllBytes(Path.Combine(outputPath, $"branch-{condition.ToString().ToLowerInvariant()}.luac"), LuacWriter.Write(branchProto));
}
// The same return may be reached twice while another branch is still pending.
// It must remain deferred both times, without looping or being emitted early.
var repeated = Nodes(10);
Node(repeated, 0, LuaOp.Test, ("A", 0), ("C", 0), ("JumpTarget", 6), ("SkipTarget", 1));
Node(repeated, 1, LuaOp.Test, ("A", 0), ("C", 0), ("JumpTarget", 9), ("SkipTarget", 2));
Node(repeated, 2, LuaOp.Move, ("A", 1), ("B", 0), ("Flow", 8));
Node(repeated, 6, LuaOp.Move, ("A", 1), ("B", 0), ("Flow", 8));
Node(repeated, 9, LuaOp.Move, ("A", 1), ("B", 0), ("Flow", 8));
Node(repeated, 8, LuaOp.Return, ("A", 1), ("B", 2), ("NoFlow", true));
var repeatedResult = Schedule(repeated, 0);
if (repeatedResult.Code.FindIndex(x => x.OldPC == 8) <= repeatedResult.Code.FindIndex(x => x.OldPC == 9)
    || repeatedResult.Code.Count(x => x.OldPC == 8) != 1 || repeatedResult.Code.Count > 30)
    throw new Exception("repeated shared return was not safely deferred");
Console.WriteLine("77Fuscator shared-return CFG tests passed");
