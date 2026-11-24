using XHiderDeobfuscator.Model;

namespace XHiderDeobfuscator.Core;

// Reject before source emission, even if an instruction would otherwise be
// hidden as scaffold or skipped during control-flow reconstruction.
public static class HandlerCoverage
{
    public static bool HasUnknownInstructions(
        XHiderImage image, IReadOnlyDictionary<byte, HandlerSemantic> handlers) =>
        image.Instructions.Any(instruction =>
            !handlers.TryGetValue(instruction.Opcode, out var semantic) ||
            semantic.Kind == SemanticKind.Unknown);
}
