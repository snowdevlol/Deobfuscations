using XHiderDeobfuscator.Core;
using XHiderDeobfuscator.Emit;
using XHiderDeobfuscator.Model;

if (args.Length is < 1 or > 2)
{
    Console.Error.WriteLine("Usage: XHiderDeobfuscator <input.lua> [output.lua]");
    return 2;
}

var inputPath = Path.GetFullPath(args[0]);
var outputPath = args.Length == 2
    ? Path.GetFullPath(args[1])
    : Path.Combine(
        Path.GetDirectoryName(inputPath) ?? Environment.CurrentDirectory,
        $"{Path.GetFileNameWithoutExtension(inputPath)}.xhider.deobf.lua");

try
{
    var source = await File.ReadAllTextAsync(inputPath);
    var wrapper = WrapperAnalyzer.Analyze(source);
    var image = XHiderDecoder.Decode(source, wrapper);
    var handlers = HandlerSemanticAnalyzer.Classify(wrapper);
    // Keep a separate count of all unresolved instructions, including those
    // the upstream emitter silently treats as NOP. Deliver partial output with
    // a warning; a zero count still does not prove semantic correctness.
    var unresolvedCount = image.Instructions.Count(instruction =>
        !handlers.TryGetValue(instruction.Opcode, out var semantic) ||
        semantic.Kind is SemanticKind.Unknown or SemanticKind.Nop);
    if (Environment.GetEnvironmentVariable("XHIDER_TRACE_HANDLERS") == "1")
    {
        var usage = image.Instructions
            .GroupBy(instruction => instruction.Opcode)
            .ToDictionary(group => group.Key, group => group.Count());
        foreach (var handler in wrapper.Handlers.OrderBy(handler => handler.Opcode))
        {
            var semantic = handlers[handler.Opcode];
            Console.WriteLine(
                $"{handler.Opcode:X2} {semantic.Kind,-24} uses={usage.GetValueOrDefault(handler.Opcode),4} " +
                handler.Body);
        }
    }
    if (Environment.GetEnvironmentVariable("XHIDER_TRACE") == "1")
    {
        foreach (var instruction in image.Instructions)
        {
            var semantic = handlers.TryGetValue(instruction.Opcode, out var handler)
                ? handler.Kind
                : SemanticKind.Nop;
            Console.WriteLine(
                $"{instruction.Pc:D4} {instruction.Opcode:X2} {semantic,-24} " +
                $"u16={instruction.Operand16} u24={instruction.Operand24} byte={instruction.OperandByte}");
        }
    }
    var result = LuaSourceEmitter.Emit(image, handlers);
    Directory.CreateDirectory(Path.GetDirectoryName(outputPath) ?? Environment.CurrentDirectory);
    await File.WriteAllTextAsync(outputPath, CandidateCleaner.Format(result.Source, image, handlers));

    Console.WriteLine($"ok: {outputPath}");
    Console.WriteLine($"functions: {image.FunctionEntries.Count}");
    Console.WriteLine($"constants: {image.Constants.Count}");
    Console.WriteLine($"instructions: {image.Instructions.Count}");
    Console.WriteLine($"handlers: {handlers.Count}");
    Console.WriteLine($"unknown: {result.UnknownInstructions}");
    Console.WriteLine($"XHIDER_MISSING_OR_UNKNOWN={unresolvedCount}");
    Console.WriteLine($"XHIDER_EMIT_UNKNOWN={result.UnknownInstructions}");
    return 0;
}
catch (Exception ex)
{
    // A direct-image profile can provide raw data even when wrapper/handler
    // analysis fails. This is never presented as reconstructed Lua.
    if (ex is InvalidDataException)
    {
        var input = await File.ReadAllTextAsync(inputPath);
        var direct = DirectImageRecovery.TryRecover(input);
        var quoted = direct is null ? QuotedContainerRecovery.TryRecover(input) : null;
        if (direct is not null || quoted is not null)
        {
            string report = direct?.Report ?? quoted!.Value.Report;
            int instructions = direct?.Instructions ?? quoted!.Value.Instructions;
            int unresolved = instructions, emitterUnknown = 0;
            bool sourceCandidate = false;
            XHiderImage? parsedImage = null;
            var recoveredImage = direct?.Image ?? quoted!.Value.Image;
            if (recoveredImage is not null)
            {
                try
                {
                    var image = XHiderDecoder.ParseVmImage(recoveredImage);
                    parsedImage = image;
                    var dispatchEvidence = DispatchEvidence.Collect(input, image);
                    if (dispatchEvidence is not null) report += dispatchEvidence;
                    var wrapper = WrapperAnalyzer.AnalyzeRuntime(input, Array.Empty<byte>(), 0, "");
                    var handlers = HandlerSemanticAnalyzer.Classify(wrapper);
                    unresolved = image.Instructions.Count(instruction =>
                        !handlers.TryGetValue(instruction.Opcode, out var semantic) ||
                        semantic.Kind is SemanticKind.Unknown or SemanticKind.Nop);
                    var result = LuaSourceEmitter.Emit(image, handlers);
                    emitterUnknown = result.UnknownInstructions;
                    // Return readable source, retaining only concise comments
                    // for unknown instructions the emitter may have dropped.
                    report = CandidateCleaner.Format(result.Source, image, handlers);
                    sourceCandidate = true;
                }
                catch (Exception) { unresolved = instructions; }
                if (!sourceCandidate && parsedImage is not null)
                {
                    try
                    {
                        var nested = NestedDispatchLifter.TryLift(input, parsedImage);
                        if (nested is not null)
                        {
                            report = nested.Source;
                            unresolved = nested.Unresolved;
                            emitterUnknown = nested.EmitUnknown;
                            sourceCandidate = true;
                        }
                    }
                    catch (Exception) { /* Preserve the partial report. */ }
                }
            }
            Directory.CreateDirectory(Path.GetDirectoryName(outputPath) ?? Environment.CurrentDirectory);
            await File.WriteAllTextAsync(outputPath, report);
            if (!sourceCandidate) Console.WriteLine("XHIDER_PARTIAL_IMAGE=1");
            Console.WriteLine($"XHIDER_MISSING_OR_UNKNOWN={unresolved}");
            Console.WriteLine($"XHIDER_EMIT_UNKNOWN={emitterUnknown}");
            return 0;
        }
    }
    if (Environment.GetEnvironmentVariable("XHIDER_TRACE") == "1")
    {
        Console.Error.WriteLine(ex);
    }
    else
    {
        // Missing a supported shape is not evidence that the file isn't
        // XHider. Emit only fixed diagnostics, never input or exception text.
        var reason = ex.Message switch
        {
            "XHD payload was not found." => "NO_XHD_CONTAINER",
            "XHider container key was not found." => "KEY_PROFILE_UNSUPPORTED",
            "XHider string container metadata was not found." => "METADATA_UNSUPPORTED",
            "XHider VM runtime was not recognized." => "RUNTIME_UNSUPPORTED",
            "XHider opcode handlers were not found." => "HANDLERS_UNSUPPORTED",
            "XHider VM image was not found in the string container." => "IMAGE_UNSUPPORTED",
            _ => "RECONSTRUCTION_FAILED"
        };
        Console.Error.WriteLine($"XHIDER_REASON={reason}");
    }
    return 1;
}
