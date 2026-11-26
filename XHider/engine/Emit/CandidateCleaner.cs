using System.Text;
using XHiderDeobfuscator.Model;

namespace XHiderDeobfuscator.Emit;

// Operates only on emitter-owned text. Never rewrites comments from inputs.
public static class CandidateCleaner
{
    private const string UpstreamWatermark = "-- This file was deobfuscated by VX [ https://discord.gg/qa2fwcB7K ]";
    private const int MaxUnknownDetails = 100000;

    public static string Format(string source, XHiderImage image, IReadOnlyDictionary<byte, HandlerSemantic> handlers)
    {
        if (source.StartsWith(UpstreamWatermark, StringComparison.Ordinal))
            source = source[UpstreamWatermark.Length..].TrimStart('\r', '\n');
        var result = new StringBuilder("-- This File Deobfuscation With Arena Devs\n\n");
        result.Append(source.TrimEnd()).Append('\n');
        // Keep source readable by default. Counts are emitted separately by
        // the worker; detailed opcode rows remain opt-in for diagnostics.
        if (Environment.GetEnvironmentVariable("XHIDER_INCLUDE_OPCODE_DETAILS") != "1") return result.ToString();
        int shown = 0, total = 0;
        foreach (var instruction in image.Instructions)
        {
            if (handlers.TryGetValue(instruction.Opcode, out var handler) &&
                handler.Kind is not (SemanticKind.Unknown or SemanticKind.Nop)) continue;
            total++;
            if (shown++ < MaxUnknownDetails)
                result.Append($"-- unresolved pc={instruction.Pc} opcode={instruction.Opcode:X2} operand={instruction.Operand24:X6}\n");
        }
        if (total > MaxUnknownDetails)
            result.Append($"-- {total - MaxUnknownDetails} additional unresolved instructions omitted due to output limit\n");
        return result.ToString();
    }
}
