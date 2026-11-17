using deobfuscator.Chunk;
using deobfuscator.Emit;
using deobfuscator.Lift;
using deobfuscator.Lua;
using deobfuscator.Peel;
using deobfuscator.Vm;
using System.ComponentModel;
using System.Diagnostics;

namespace deobfuscator;

/// <summary>
/// 77fuscator static deobfuscator.
///
///   deobfuscator &lt;input.lua&gt; [-o output.luac] [--dump-protos]
///
/// Pipeline:
///   Layer 1 (Peel.Layers)      - undo ExtraCompression (LZW+base36) and extract
///                                the hex bytecode blob ("77FUS|...").
///   Layer 2 (Lua.XorKey)       - statically evaluate `local XOR_KEY = ...` to
///                                recover PrimaryXorKey (falls back to brute force).
///   Layer 3 (Chunk.BlobReader) - brute-force section order / constant mapping and
///                                deserialize the blob into the Proto IR.
/// </summary>
public static class Program
{
    public static int Main(string[] args)
    {
        if (args.Length == 0)
        {
            Console.Error.WriteLine("usage: deobfuscator <input.lua> [-o output.luac] [--strings] [--dump-protos] [--dump-handlers] [--dump-lifted] [--strict] [--string-hints file] [--auto-decompile --decompile-threshold bytes --decompiler path] | <input.lua> --inspect-legacy-wire");
            return 2;
        }

        string? input = null;
        string? output = null;
        string? stringHintsPath = null;
        var dumpProtos = false;
        var dumpHandlers = false;
        var dumpLifted = false;
        var strings = false;
        var strict = false;
        var inspectLegacyWire = false;
        var autoDecompile = false;
        var decompilerPath = Path.Combine(AppContext.BaseDirectory, "tools", "f77-decompiler.js");
        var decompileThreshold = 20_000;

        for (var i = 0; i < args.Length; i++)
        {
            switch (args[i])
            {
                case "-o" or "--output":
                    if (++i >= args.Length)
                    {
                        Console.Error.WriteLine("missing value for -o");
                        return 2;
                    }
                    output = args[i];
                    break;
                case "--string-hints":
                    if (++i >= args.Length)
                    {
                        Console.Error.WriteLine("missing value for --string-hints");
                        return 2;
                    }
                    stringHintsPath = args[i];
                    break;
                case "--dump-protos":
                    dumpProtos = true;
                    break;
                case "--dump-handlers":
                    dumpHandlers = true;
                    break;
                case "--dump-lifted":
                    dumpLifted = true;
                    break;
                case "--strict":
                    strict = true;
                    break;
                case "--strings":
                    strings = true;
                    break;
                case "--inspect-legacy-wire":
                    inspectLegacyWire = true;
                    break;
                case "--auto-decompile" or "--decompile":
                    autoDecompile = true;
                    break;
                case "--decompiler":
                    if (++i >= args.Length)
                    {
                        Console.Error.WriteLine("missing value for --decompiler");
                        return 2;
                    }
                    decompilerPath = args[i];
                    break;
                case "--decompile-threshold":
                    if (++i >= args.Length || !int.TryParse(args[i], out decompileThreshold) || decompileThreshold < 0)
                    {
                        Console.Error.WriteLine("--decompile-threshold requires a non-negative integer");
                        return 2;
                    }
                    break;
                default:
                    input ??= args[i];
                    break;
            }
        }

        if (input == null || !File.Exists(input))
        {
            Console.Error.WriteLine($"input file not found: {input ?? "(none)"}");
            return 2;
        }
        if (stringHintsPath != null && (output == null
            || Path.GetFullPath(stringHintsPath) == Path.GetFullPath(output)
            || Path.GetFullPath(stringHintsPath) == Path.GetFullPath(input)))
        {
            Console.Error.WriteLine("--string-hints requires a distinct output file and hint path");
            return 2;
        }

        if (inspectLegacyWire && (output != null || stringHintsPath != null || dumpProtos || dumpHandlers || dumpLifted || strings || strict || autoDecompile))
        {
            Console.Error.WriteLine("--inspect-legacy-wire is inspection only; it cannot be combined with output or lift options");
            return 2;
        }

        try
        {
            if (inspectLegacyWire) return InspectLegacyWire(input);
            return Run(input, output, dumpProtos, dumpHandlers, dumpLifted, strings, strict, stringHintsPath, autoDecompile, decompilerPath, decompileThreshold);
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"error: {ex.Message}");
            return 1;
        }
    }

    private static int InspectLegacyWire(string input)
    {
        // Only the raw compressed-blob wrapper is supported here. Bound both
        // the wrapper and decompression before attempting candidate parsing.
        const int maxWrapperBytes = 1024 * 1024, maxBlobBytes = 256 * 1024;
        using var stream = File.OpenRead(input);
        if (stream.Length > maxWrapperBytes) throw new InvalidDataException("legacy inspection wrapper exceeds 1 MiB");
        var bytes = new byte[(int)stream.Length];
        stream.ReadExactly(bytes);
        var script = Layers.Latin1.GetString(bytes);
        var blob = Layers.TryExtractRawCompressedBlob(script, maxBlobBytes)
            ?? throw new InvalidDataException("no bounded raw compressed legacy blob found");
        var candidates = BlobReader.InspectLegacyWire(blob);
        Console.WriteLine("Legacy wire inspection only: hypotheses, not deobfuscated source or semantic validation.");
        Console.WriteLine($"Structural candidates: {candidates.Count}");
        foreach (var c in candidates)
            Console.WriteLine($"  bootstrap={c.BootstrapKey} primary={c.PrimaryKey} enum-xor={c.EnumXorKey} " +
                $"order=[{string.Join(",", c.Order)}] tags=[{string.Join(",", c.TagToKind)}] " +
                $"chunks={c.Chunks} instructions={c.Instructions} constants={c.Constants}");
        if (candidates.Count == 0) throw new InvalidDataException("no legacy wire hypothesis parsed the entire blob");
        return 0;
    }

    private static int Run(string input, string? output, bool dumpProtos, bool dumpHandlers,
        bool dumpLifted, bool strings, bool strict, string? stringHintsPath, bool autoDecompile, string decompilerPath, int decompileThreshold)
    {
        // Read as Latin-1 so byte values survive the round trip into strings.
        var inputBytes = File.ReadAllBytes(input);
        var script = Layers.Latin1.GetString(inputBytes);

        // Optional source cleanup. This is deliberately opt-in and only wins
        // when the external tool produces credible text; otherwise the normal
        // bytecode pipeline below is left completely unchanged.
        if (autoDecompile && output != null && ShouldAutoDecompile(script, decompileThreshold))
        {
            if (TryRunSourceDecompiler(input, output, decompilerPath))
                return 0;
            Console.Error.WriteLine("auto-decompile did not produce valid source; continuing with the standard .luac pipeline.");
        }

        // ---- Layer 1: unwrap -------------------------------------------------
        var vmScript = Layers.DecompressIfNeeded(script, out var wasCompressed);
        if (Environment.GetEnvironmentVariable("DEOB_DUMP_VM") is { } dumpPath)
            File.WriteAllText(dumpPath, vmScript);
        byte[] blob;
        var rawCompressedBlob = false;
        try
        {
            blob = Layers.ExtractBlob(vmScript);
        }
        catch (InvalidDataException) when
            (Layers.TryExtractRawCompressedBlob(vmScript) is { } raw)
        {
            // Variant: uncompressed VM wrapper, blob slot holds LZW+base36 of
            // the raw (still XOR-encrypted) blob instead of prefixed hex.
            blob = raw;
            rawCompressedBlob = true;
        }

        Console.WriteLine($"Input:            {input}");
        Console.WriteLine($"Compressed:       {(wasCompressed ? "yes (LZW+base36, decoded)" : rawCompressedBlob ? "blob only (LZW+base36 raw blob variant)" : "no")}");
        Console.WriteLine($"VM script length: {vmScript.Length} chars");
        Console.WriteLine($"Blob length:      {blob.Length} bytes");

        // ---- Layer 2: XOR key -------------------------------------------------
        var key = XorKey.TryRecover(vmScript);
        IReadOnlyList<int> candidateKeys;
        if (key is { } k)
        {
            Console.WriteLine($"XOR key:          {k} (0x{k:X2}, recovered statically from local XOR_KEY)");
            candidateKeys = new[] { k };
        }
        else
        {
            // The Flattener renames all locals, so `XOR_KEY` usually does not
            // survive; evaluate every NumberObfuscation-shaped IIFE instead.
            candidateKeys = XorKey.FindCandidateKeys(vmScript);
            Console.WriteLine(candidateKeys.Count > 0
                ? $"XOR key:          no literal XOR_KEY local (renamed); {candidateKeys.Count} candidate(s) " +
                  $"from static IIFE evaluation: {string.Join(", ", candidateKeys)}"
                : "XOR key:          not recovered; brute-forcing all 256");
        }

        // ---- Layer 3: deserialize ---------------------------------------------
        BlobReader.Result result;
        var isVersion060 = rawCompressedBlob && vmScript.Contains("77fuscator 0.6.0", StringComparison.OrdinalIgnoreCase);
        if (isVersion060)
        {
            var parsed = Version060Reader.Deserialize(blob, candidateKeys);
            result = new BlobReader.Result
            {
                Root = parsed.Root,
                XorKey = parsed.XorKey,
                Order = Array.Empty<BlobReader.Section>(),
                ConstantMapping = Array.Empty<int>(),
                CandidateCount = parsed.CandidateCount,
                KeyWasBruteForced = parsed.KeyWasBruteForced,
                IsV2 = false,
            };
            Console.WriteLine("Wire format:      0.6.0 raw stream (build-specific layout)");
            Console.WriteLine($"XOR key used:     {result.XorKey} (0x{result.XorKey:X2})" +
                              (result.KeyWasBruteForced ? " (brute-forced)" : " (recovered statically)"));
            Console.WriteLine($"Clean parses:     {result.CandidateCount} complete bounded parse");
        }
        else
        {
            result = BlobReader.Deserialize(blob, candidateKeys, vmScript: vmScript);
            Console.WriteLine($"XOR key used:     {result.XorKey} (0x{result.XorKey:X2})" +
                              (result.KeyWasBruteForced ? " (brute-forced)" : ""));
            Console.WriteLine($"Section order:    {string.Join(" -> ", result.Order)}");
            Console.WriteLine(!result.IsV2
                ? $"Constant mapping: Nil={result.ConstantMapping[0]} " +
                  $"Boolean={result.ConstantMapping[1]} " +
                  $"Number={result.ConstantMapping[2]} " +
                  $"String={result.ConstantMapping[3]}"
                : $"Constant mapping (v2 tags): nil={Array.IndexOf(result.ConstantMapping, 0)} " +
                  $"bool={Array.IndexOf(result.ConstantMapping, 1)} " +
                  $"number={Array.IndexOf(result.ConstantMapping, 2)} " +
                  $"string={Array.IndexOf(result.ConstantMapping, 3)}");
            Console.WriteLine($"Clean parses:     {result.CandidateCount} candidate(s); best scored parse shown");
            foreach (var (cKey, cOrder, cMapping, cScore) in BlobReader.Candidates)
                Console.WriteLine($"  candidate: key={cKey} order=[{string.Join(",", cOrder)}] " +
                                  $"mapping=[{string.Join(",", cMapping)}] score={cScore}");
        }

        // ---- Report ------------------------------------------------------------
        Console.WriteLine();
        DumpProto(result.Root, 0, verbose: dumpProtos);

        // ---- Layer 4: dispatch tree + handler classification --------------------
        DispatchInfo? dispatch = null;
        HandlerDb? db = null;
        if (dumpHandlers || dumpLifted || output != null)
        {
            dispatch = DispatchTree.Extract(vmScript);
            if (isVersion060)
            {
                if (Version060Reader.FindBitwiseHelperAliases(vmScript) is { } aliases)
                {
                    dispatch.LibAliases[aliases.AndHelper] = "BitBAND";
                    dispatch.LibAliases[aliases.XorHelper] = "BitXOR";
                }
                NormalizeDispatchEnums(result.Root, dispatch);
            }
            db = HandlerDb.Classify(dispatch);

            // v2 blobs: all field orders consume the blob identically, so the
            // correct one is chosen semantically now that handlers are classified.
            if (!isVersion060 && BlobReader.PendingTies != null)
            {
                var before = result;
                result = BlobReader.Disambiguate(p => Lifter.PlausibilityScore(p, db));
                Console.WriteLine($"v2 field order:   disambiguated semantically " +
                                  $"(score {Lifter.PlausibilityScore(result.Root, db)} vs {Lifter.PlausibilityScore(before.Root, db)} first-seen)");
                Console.WriteLine();
                DumpProto(result.Root, 0, verbose: dumpProtos);
            }
        }
        if (dumpHandlers)
        {
            Console.WriteLine();
            DumpHandlers(dispatch!, db!, result.Root);
        }

        // ---- Layer 5/6: lift + .luac writer -------------------------------------
        if (output != null || dumpLifted)
        {
            var lift = Lifter.Lift(result.Root, db!, preDump: dumpLifted);
            var stringHints = stringHintsPath != null ? StringRecovery.FindCandidates(lift.Root) : null;

            // optional: recover encrypted string literals (see Lift/StringRecovery.cs)
            if (strings)
                StringRecovery.Run(lift.Root, lift.Report);

            Console.WriteLine();
            Console.WriteLine("==== Lift report ====");
            foreach (var line in lift.Report)
                Console.WriteLine($"  {line}");
            var totalUnliftable = CountUnliftable(lift.Root);
            Console.WriteLine($"Unliftable instructions (NOP'd): {totalUnliftable}");
            // Refuse output instead of silently changing program behavior when
            // the caller requires every instruction to be liftable.
            if (strict && totalUnliftable != 0)
            {
                Console.Error.WriteLine("Strict mode: refusing bytecode with unliftable instructions.");
                return 1;
            }
            if (lift.Root.UnliftableCount > 0)
                Console.WriteLine($"WARNING: main proto contains {lift.Root.UnliftableCount} unliftable instruction(s)!");

            if (dumpLifted)
            {
                Console.WriteLine();
                DumpLifted(lift.Root, 0);
            }

            if (output != null)
            {
                var bytes = LuacWriter.Write(lift.Root);
                File.WriteAllBytes(output, bytes);
                if (stringHintsPath != null)
                    File.WriteAllText(stringHintsPath, System.Text.Json.JsonSerializer.Serialize(stringHints));
                Console.WriteLine();
                Console.WriteLine($"Wrote {bytes.Length} bytes to {output}");
            }
        }

        return 0;
    }

    private static bool ShouldAutoDecompile(string script, int threshold)
    {
        if (script.Length >= threshold)
            return true;
        var registerCount = 0;
        var at = 0;
        while ((at = script.IndexOf("Register", at, StringComparison.Ordinal)) >= 0)
        {
            registerCount++;
            at += 8;
            if (registerCount >= 100) return true;
        }
        return script.Contains("__f77_shared_string", StringComparison.Ordinal)
            || script.Contains("StringTransform", StringComparison.Ordinal)
            || script.Contains("77FUS|", StringComparison.Ordinal);
    }

    private static bool TryRunSourceDecompiler(string input, string output, string configuredTool)
    {
        var tool = Path.GetFullPath(configuredTool);
        if (!File.Exists(tool))
        {
            var repoTool = Path.Combine(Directory.GetCurrentDirectory(), "tools", "f77-decompiler.js");
            if (File.Exists(repoTool)) tool = repoTool;
        }
        if (!File.Exists(tool))
        {
            Console.Error.WriteLine($"auto-decompile skipped: tool not found at {configuredTool}");
            return false;
        }

        var outputDir = Path.GetDirectoryName(Path.GetFullPath(output));
        if (!string.IsNullOrEmpty(outputDir)) Directory.CreateDirectory(outputDir);
        var temp = Path.Combine(outputDir ?? Directory.GetCurrentDirectory(), $".{Path.GetFileName(output)}.{Guid.NewGuid():N}.tmp");
        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = "node",
                WorkingDirectory = Path.GetDirectoryName(tool) ?? Directory.GetCurrentDirectory(),
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false,
                CreateNoWindow = true,
            };
            psi.ArgumentList.Add(tool);
            psi.ArgumentList.Add(input);
            psi.ArgumentList.Add("-o");
            psi.ArgumentList.Add(temp);
            using var process = Process.Start(psi);
            if (process == null) return false;
            var stdout = process.StandardOutput.ReadToEndAsync();
            var stderr = process.StandardError.ReadToEndAsync();
            process.WaitForExit();
            _ = stdout.GetAwaiter().GetResult();
            var error = stderr.GetAwaiter().GetResult();
            if (process.ExitCode != 0 || !File.Exists(temp))
            {
                if (!string.IsNullOrWhiteSpace(error)) Console.Error.WriteLine($"auto-decompile skipped: {error.Trim().Split('\n')[0]}");
                return false;
            }
            var bytes = File.ReadAllBytes(temp);
            if (!LooksLikeLuaSource(bytes)) return false;
            File.Move(temp, output, true);
            Console.WriteLine($"Auto-decompiler: wrote readable source to {output} ({bytes.Length} bytes)");
            return true;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or Win32Exception)
        {
            Console.Error.WriteLine($"auto-decompile skipped: {ex.Message}");
            return false;
        }
        finally
        {
            try { if (File.Exists(temp)) File.Delete(temp); } catch { /* best effort */ }
        }
    }

    private static bool LooksLikeLuaSource(byte[] bytes)
    {
        if (bytes.Length == 0 || bytes.Contains((byte)0)) return false;
        var bad = 0;
        foreach (var b in bytes)
            if (b < 9 || (b > 13 && b < 32) || b == 127) bad++;
        return bad * 100 <= bytes.Length;
    }

    private static void NormalizeDispatchEnums(Proto proto, DispatchInfo dispatch)
    {
        foreach (var ins in proto.Instructions)
        {
            if (ins.IsData) continue;
            if (!dispatch.TryResolveEnum(ins.Enum, out var canonical))
                throw new InvalidDataException($"0.6.0 instruction at pc {ins.PC} has no unique dispatch branch for enum {ins.Enum}");
            ins.Enum = canonical;
            if (ins.Fields != null) ins.Fields[dispatch.EnumKey] = canonical;
        }
        foreach (var child in proto.Children)
            NormalizeDispatchEnums(child, dispatch);
    }

    private static int CountUnliftable(LiftedProto p) =>
        p.UnliftableCount + p.Children.Sum(CountUnliftable);

    private static void DumpLifted(LiftedProto p, int depth)
    {
        var indent = new string(' ', depth * 2);
        Console.WriteLine($"{indent}Proto: params={p.ParamCount} nups={p.NumUpvalues} " +
                          $"vararg={p.IsVararg} maxstack={p.MaxStack} consts={p.Constants.Count} " +
                          $"children={p.Children.Count} unliftable={p.UnliftableCount}");
        if (p.PreDump != null)
        {
            Console.WriteLine($"{indent}-- pre-linearization nodes:");
            foreach (var line in p.PreDump.Split('\n', StringSplitOptions.RemoveEmptyEntries))
                Console.WriteLine($"{indent}  {line}");
        }
        for (var i = 0; i < p.Code.Count; i++)
        {
            var ci = p.Code[i];
            var extra = "";
            if (ci.Op is LuaOp.LoadK or LuaOp.GetGlobal or LuaOp.SetGlobal or LuaOp.Closure
                && ci.Bx >= 0 && ci.Bx < p.Constants.Count
                && ci.Op != LuaOp.Closure)
                extra = $"  ; {p.Constants[ci.Bx]}";
            Console.WriteLine($"{indent}[{i,4}] (old {ci.OldPC,4}) {ci}{extra}");
        }
        foreach (var child in p.Children)
            DumpLifted(child, depth + 1);
    }

    private static void DumpHandlers(DispatchInfo dispatch, HandlerDb db, Proto root)
    {
        Console.WriteLine("==== Dispatch / handler analysis ====");
        Console.WriteLine($"Handlers in tree: {dispatch.Leaves.Count} (enum ids 0..{dispatch.Leaves.Keys.Max()})");
        Console.WriteLine($"Renamed roles:    Instr={dispatch.InstrName} Inst={dispatch.InstName} " +
                          $"InstrPoint={dispatch.InstrPointName} EnumTemp={dispatch.EnumName}");
        Console.WriteLine($"Field keys:       OP_ENUM={db.KeyEnum} OP_A={db.KeyA} OP_B={db.KeyB} OP_C={db.KeyC}");
        Console.WriteLine($"Roles:            {string.Join(", ", db.Roles.OrderBy(kv => kv.Key).Select(kv => $"{kv.Key}={kv.Value}"))}");

        foreach (var line in db.Log)
            Console.WriteLine(line);

        // enum density check
        var dense = Enumerable.Range(0, dispatch.Leaves.Count).All(dispatch.Leaves.ContainsKey);
        Console.WriteLine($"check {(dense ? "OK" : "FAIL")}: enum ids dense 0..{dispatch.Leaves.Count - 1}");

        // used-enum coverage check
        var used = new HashSet<int>();
        CollectUsedEnums(root, used);
        var uncovered = used.Where(e =>
            !db.Handlers.TryGetValue(e, out var h) || h.Kind == HandlerKind.Unknown).ToList();
        Console.WriteLine(uncovered.Count == 0
            ? $"check OK: all {used.Count} enum ids used by the blob are classified"
            : $"check FAIL: used but unclassified enums: {string.Join(", ", uncovered)}");
        foreach (var e in uncovered)
            foreach (var inst in EnumerateInstructions(root).Where(i => i.Enum == e).Take(5))
                Console.WriteLine($"    usage: {inst}");

        // stats per kind
        Console.WriteLine();
        Console.WriteLine("Handler kind stats (all tree handlers / blob-used only):");
        var usedByKind = db.Handlers.Values
            .GroupBy(h => h.Kind)
            .OrderByDescending(g => g.Count())
            .Select(g => $"  {g.Key,-20} {g.Count(),3} / {g.Count(h => used.Contains(h.EnumId))}");
        foreach (var line in usedByKind)
            Console.WriteLine(line);

        Console.WriteLine();
        Console.WriteLine("Enum -> HandlerInfo:");
        foreach (var id in db.Handlers.Keys.OrderBy(x => x))
            Console.WriteLine($"  {db.Handlers[id]}");
    }

    private static void CollectUsedEnums(Proto proto, HashSet<int> used)
    {
        foreach (var inst in proto.Instructions)
            if (!inst.IsData)
                used.Add(inst.Enum);
        foreach (var child in proto.Children)
            CollectUsedEnums(child, used);
    }

    private static IEnumerable<Instruction> EnumerateInstructions(Proto proto)
    {
        foreach (var inst in proto.Instructions)
            if (!inst.IsData)
                yield return inst;
        foreach (var child in proto.Children)
            foreach (var inst in EnumerateInstructions(child))
                yield return inst;
    }

    private static void DumpProto(Proto proto, int depth, bool verbose)
    {
        var indent = new string(' ', depth * 2);
        var strings = proto.Constants
            .Where(c => c.Type == ConstantKind.String && !c.Tampered)
            .Select(c => (string)c.Data!)
            .Take(5)
            .Select(s => s.Length > 60 ? s[..60] + "..." : s)
            .ToList();
        var tampered = proto.Constants.Count(c => c.Tampered);

        Console.WriteLine($"{indent}Proto: params={proto.ParamCount} " +
                          $"constants={proto.Constants.Count} " +
                          $"instructions={proto.Instructions.Count} " +
                          $"(data slots: {proto.Instructions.Count(i => i.IsData)}) " +
                          $"children={proto.Children.Count}" +
                          (tampered > 0 ? $" tamperedStrings={tampered}" : ""));
        if (strings.Count > 0)
            Console.WriteLine($"{indent}  first strings: {string.Join(", ", strings.Select(s => $"\"{s}\""))}");

        if (verbose)
        {
            var allStrings = proto.Constants
                .Where(c => c.Type == ConstantKind.String && !c.Tampered)
                .Select(c => (string)c.Data!)
                .ToList();
            if (allStrings.Count > 0)
                Console.WriteLine($"{indent}  strings: {string.Join(", ", allStrings.Select(s => $"\"{s}\""))}");
            foreach (var inst in proto.Instructions.Take(40))
                Console.WriteLine($"{indent}  {inst}");
            if (proto.Instructions.Count > 40)
                Console.WriteLine($"{indent}  ... ({proto.Instructions.Count - 40} more instructions)");
        }

        foreach (var child in proto.Children)
            DumpProto(child, depth + 1, verbose);
    }
}
