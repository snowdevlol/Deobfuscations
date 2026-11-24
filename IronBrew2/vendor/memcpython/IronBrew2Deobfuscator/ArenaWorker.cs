using System;
using System.IO;
using System.Linq;
using System.Text;
using IronBrew2.Bytecode_Library.Bytecode;
using IronBrew2.Bytecode_Library.IR;

namespace IronBrew2Deobfuscator;

// Restricted bot protocol. This deliberately accepts only a very small subset;
// it is not a verifier or an assertion of equivalence to the input VM.
internal static class ArenaWorker
{
    public static int Run(string input, string outputDirectory)
    {
        try
        {
            if (new FileInfo(input).Length > 4 * 1024 * 1024)
                throw new InvalidOperationException();
            var source = File.ReadAllText(input, Encoding.GetEncoding(28591));
            var payloads = PayloadExtractor.Extract(source);
            if (payloads.Count != 1) throw new InvalidOperationException();
            var parses = CustomChunkReader.RecoverCandidates(payloads[0].Bytes, limit: 12);
            // The upstream ranks alternatives and guesses numeric XOR keys. Do
            // not use those guesses as a proof of a recovered constant.
            if (parses.Count != 1 || HasNumbersOrData(parses[0].Chunk))
                throw new InvalidOperationException();
            var parse = parses[0];
            var dispatch = DispatchParser.Parse(source, parse.MaxVirtualOpcode);
            var handlers = new OpcodeClassifier(dispatch, exactOnly: true).Classify();
            var result = new Devirtualizer(handlers).Devirtualize(parse.Chunk);
            if (result.Warnings.Count != 0 || result.UnknownInstructionCount != 0 ||
                result.UnsupportedCustomInstructionCount != 0 || !SafeInstructions(result.Chunk))
                throw new InvalidOperationException();
            Directory.CreateDirectory(outputDirectory);
            var bytecode = Path.Combine(outputDirectory, "candidate.luac");
            var output = Path.Combine(outputDirectory, "candidate.lua");
            File.WriteAllBytes(bytecode, LuaBytecodeWriter.Write(result.Chunk));
            var decompiled = ExternalDecompiler.Create().Decompile(bytecode, output, raw: true);
            if (!decompiled.Succeeded || decompiled.Partial || !File.Exists(output))
                throw new InvalidOperationException();
            return 0;
        }
        catch (Exception)
        {
            Console.Error.WriteLine("unsupported or incomplete IronBrew candidate");
            return 2;
        }
    }

    private static bool HasNumbersOrData(RecoveredChunk chunk) =>
        chunk.Constants.Any(c => c.Type == ConstantType.Number) ||
        chunk.Instructions.Any(i => i.IsData) || chunk.Functions.Any(HasNumbersOrData);

    private static bool SafeInstructions(RecoveredChunk chunk)
    {
        // Native Lua registers cannot generally reproduce the VM's table-backed
        // captured cells, open results, Edited iterator and tailcall handlers.
        if (chunk.Functions.Count != 0) return false;
        foreach (var i in chunk.Instructions)
        {
            if (i.OpCode == null || i.IsUnsupportedCustom) return false;
            switch (i.OpCode.Value)
            {
                case Opcode.Move: case Opcode.LoadConst: case Opcode.LoadBool:
                case Opcode.LoadNil: case Opcode.GetGlobal: case Opcode.SetGlobal:
                case Opcode.Return:
                    if (i.OpCode == Opcode.Return && i.B == 0) return false;
                    break;
                default: return false;
            }
        }
        return true;
    }
}
