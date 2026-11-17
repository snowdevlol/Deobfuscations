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
