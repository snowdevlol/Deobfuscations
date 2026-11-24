using XHiderDeobfuscator.Core;
using XHiderDeobfuscator.Model;
using XHiderDeobfuscator.Emit;

var image = new XHiderImage(new[] { 1 }, Array.Empty<XHiderConstant>(),
    new[] { new XHiderInstruction(1, 0x42, 0, 0, 0) });
var handlers = new Dictionary<byte, HandlerSemantic>();
if (!HandlerCoverage.HasUnknownInstructions(image, handlers)) throw new Exception("missing opcode accepted");
if (LuaSourceEmitter.Emit(image, handlers).UnknownInstructions == 0) throw new Exception("missing opcode silently emitted");
handlers[0x42] = new HandlerSemantic(SemanticKind.Unknown);
if (!HandlerCoverage.HasUnknownInstructions(image, handlers)) throw new Exception("unclassified handler accepted");
handlers[0x42] = new HandlerSemantic(SemanticKind.ReturnEmpty);
if (HandlerCoverage.HasUnknownInstructions(image, handlers)) throw new Exception("known opcode rejected");
Console.WriteLine("XHider opcode coverage checks passed");
return 0;
