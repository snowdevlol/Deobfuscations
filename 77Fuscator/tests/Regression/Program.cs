using deobfuscator.Chunk;
using deobfuscator.Lift;
using System.Diagnostics;

var tests = new List<(string Name, Action Run)>
{
    ("cyclic XOR accepts ciphertext longer than key and preserves instruction slots", TestLongCiphertext),
    ("separate keys and empty plaintext are recovered independently", TestVariableKeysAndEmpty),
    ("branch entering the middle of a call setup leaves the site untouched", TestBranchIntoSite),
    ("isolated XOR-shaped calls are left untouched", TestIsolatedSite),
    ("non-destructive hints accept repeated cyclic-key strings", TestHints),
    ("attached sample custom-XOR bytes decode to the commented literal", TestAttachedSample),
};

if (!string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("F77_060_SAMPLE_A"))
    && !string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("F77_060_SAMPLE_B")))
    tests.Add(("0.6.0 base36/LZW raw blob extraction matches two pinned samples", TestVersion060RawBlobExtraction));
if (!string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("F77_060_SAMPLE_B")))
    tests.Add(("0.6.0 build-B sample passes strict lift and emits parseable Lua 5.1", TestVersion060StrictPipeline));
if (!string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("F77_060_SAMPLE_A")))
    tests.Add(("unsupported 0.6.0 sample is rejected rather than misparsed", TestVersion060UnsupportedFixtureRejected));
if (!string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("F77_060_SAMPLE_C")))
    tests.Add(("0.6.0 constants-first sample deserializes with its pinned layout", TestVersion060ConstantsFirstPipeline));

var failed = 0;
foreach (var (name, run) in tests)
{
    try
    {
        run();
        Console.WriteLine($"PASS {name}");
    }
    catch (Exception ex)
    {
        failed++;
        Console.Error.WriteLine($"FAIL {name}: {ex.Message}");
    }
}
Console.WriteLine($"RESULT: {tests.Count - failed} passed, {failed} failed");
return failed == 0 ? 0 : 1;

static void TestLongCiphertext()
{
    const string key = "ab";
    const string plain = "a plaintext that is much longer than its two-byte key";
    var proto = new LiftedProto();
    var call = AddSite(proto, key, plain, 4);
    AddSite(proto, key, "repeated call witness", 10);
    proto.Code.Add(new LiftedIns { Op = LuaOp.Return, A = 0, B = 1, OldPC = 20 });
    var originalCount = proto.Code.Count;
    var originalMove = proto.Code[0];
    var originalArgLoad = proto.Code[2];

    var report = new List<string>();
    var recovered = StringRecovery.Run(proto, report);

    Check(recovered == 2, $"expected two repeated strings, got {recovered}");
    Check(proto.Code.Count == originalCount, "instruction count changed");
    Check(ReferenceEquals(proto.Code[0], originalMove), "function setup instruction was replaced");
    Check(ReferenceEquals(proto.Code[2], originalArgLoad), "argument setup instruction was replaced");
    Check(proto.Code[call].Op == LuaOp.LoadK, "CALL was not replaced with LOADK");
    Check(ConstantString(proto, proto.Code[call].Bx) == plain, "decoded value does not match input");
    Check(proto.Code[^1].OldPC == 20, "later instruction position metadata changed");
}

static void TestVariableKeysAndEmpty()
{
    var proto = new LiftedProto();
    var first = AddSite(proto, "x", "variable key one", 3);
    var second = AddSite(proto, "key", "another value", 8);
    var empty = AddSite(proto, "z", "", 13);
    var count = proto.Code.Count;
    proto.Code.Add(new LiftedIns { Op = LuaOp.Return, A = 0, B = 1, OldPC = 99 });

    var report = new List<string>();
    var recovered = StringRecovery.Run(proto, report);

    Check(recovered == 3, $"expected three independent strings, got {recovered}");
    Check(proto.Code.Count == count + 1, "code slots were compacted");
    Check(ConstantString(proto, proto.Code[first].Bx) == "variable key one", "first key was not decoded");
    Check(ConstantString(proto, proto.Code[second].Bx) == "another value", "second key was not decoded");
    Check(ConstantString(proto, proto.Code[empty].Bx) == "", "empty plaintext was not decoded");
}

static void TestBranchIntoSite()
{
    var proto = new LiftedProto();
    proto.Code.Add(new LiftedIns { Op = LuaOp.Jmp, Target = 5, OldPC = 0 });
    var call = AddSite(proto, "key", "branch-sensitive", 1);
    proto.Code.Add(new LiftedIns { Op = LuaOp.Return, A = 0, B = 1, OldPC = 10 });

    var report = new List<string>();
    var recovered = StringRecovery.Run(proto, report);

    Check(recovered == 0, "site with an interior branch target was rewritten");
    Check(proto.Code[call].Op == LuaOp.Call, "CALL changed despite unsafe branch entry");
    Check(report.Any(line => line.Contains("branch into its setup", StringComparison.Ordinal)),
        "skip reason was not reported");
}

static void TestHints()
{
    const string key = "xy";
    const string firstText = "first text longer than its key";
    const string secondText = "second text also longer than key";
    var proto = new LiftedProto();
    AddSite(proto, key, firstText, 0);
    AddSite(proto, key, secondText, 5);

    var candidates = StringRecovery.FindCandidates(proto);
    Check(candidates.Count == 2, $"expected two hints, got {candidates.Count}");
    Check(candidates.Select(c => c.Value).ToHashSet().SetEquals(new[] { firstText, secondText }),
        "hint plaintexts did not match");
}

static void TestIsolatedSite()
{
    var proto = new LiftedProto();
    var call = AddSite(proto, "key", "single candidate", 0);
    proto.Code.Add(new LiftedIns { Op = LuaOp.Return, A = 0, B = 1, OldPC = 9 });

    var report = new List<string>();
    var recovered = StringRecovery.Run(proto, report);

    Check(recovered == 0, "isolated XOR-shaped call was rewritten");
    Check(proto.Code[call].Op == LuaOp.Call, "isolated CALL changed");
    Check(report.Any(line => line.Contains("isolated XOR-shaped call", StringComparison.Ordinal)),
        "isolated-site reason was not reported");
}

static void TestAttachedSample()
{
    // Key and ciphertext bytes are from the attached Lua sample's custom
    // DecryptString call (comments in that file are not treated as evidence).
    const string keyHex = "9B240AEC504A522E642E8738F7AB10E5B1E27DA3AA7D751F2A06C8CA1245B86A15A6467D45D29FAB7733BD67E38CE8070B9D470DA296114A4FA51322822B71A75A8665D90CD589EF1ADB6F6C65BACEDA18D3731D481F06C11FE1B639";
    const string cipherHex = "CB486B95353821";
    var key = System.Text.Encoding.Latin1.GetString(Convert.FromHexString(keyHex));
    var cipher = System.Text.Encoding.Latin1.GetString(Convert.FromHexString(cipherHex));
    var proto = new LiftedProto();
    var keyIndex = AddStringConstant(proto, key);
    var cipherIndex = AddStringConstant(proto, cipher);
    proto.Constants.Add(new Constant { Type = ConstantKind.Number, Data = (double)key.Length });
    var lenIndex = proto.Constants.Count - 1;
    proto.Code.Add(new LiftedIns { Op = LuaOp.Move, A = 4, B = 200, OldPC = 0 });
    proto.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = 5, Bx = keyIndex, OldPC = 1 });
    proto.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = 6, Bx = cipherIndex, OldPC = 2 });
    proto.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = 7, Bx = lenIndex, OldPC = 3 });
    proto.Code.Add(new LiftedIns { Op = LuaOp.Call, A = 4, B = 4, C = 2, OldPC = 4 });
    proto.Code.Add(new LiftedIns { Op = LuaOp.Move, A = 8, B = 200, OldPC = 5 });
    proto.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = 9, Bx = keyIndex, OldPC = 6 });
    proto.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = 10, Bx = cipherIndex, OldPC = 7 });
    proto.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = 11, Bx = lenIndex, OldPC = 8 });
    proto.Code.Add(new LiftedIns { Op = LuaOp.Call, A = 8, B = 4, C = 2, OldPC = 9 });

    var report = new List<string>();
    Check(StringRecovery.Run(proto, report) == 2, "repeated sample calls were not recovered");
    Check(ConstantString(proto, proto.Code[4].Bx) == "Players", "sample literal disagrees with the static XOR result");
    Check(ConstantString(proto, proto.Code[9].Bx) == "Players", "repeated sample literal disagrees with static XOR result");
}

static void TestVersion060RawBlobExtraction()
{
    var fixtures = new (string Path, string Sha256, int ExpectedLength)[]
    {
        (Environment.GetEnvironmentVariable("F77_060_SAMPLE_A")!,
            "60f04b5dbeec47c1dad1921b6e22b76f2bb14cb289d48defd8832e978e5a1f48", 249),
        (Environment.GetEnvironmentVariable("F77_060_SAMPLE_B")!,
            "f7c21de3efb1ea737d4cd4eb9f99eae68b423d3473b9f90a07f4532b34d9f319", 346),
    };

    foreach (var (path, sha256, expectedLength) in fixtures)
    {
        var input = File.ReadAllBytes(path);
        var actualHash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(input)).ToLowerInvariant();
        Check(actualHash == sha256, $"fixture hash mismatch: {path}");
        var script = deobfuscator.Peel.Layers.Latin1.GetString(input);
        var blob = deobfuscator.Peel.Layers.TryExtractRawCompressedBlob(script);
        Check(blob?.Length == expectedLength, $"expected raw blob length {expectedLength}, got {blob?.Length ?? 0}");
    }
}

static void TestVersion060StrictPipeline()
{
    TestVersion060StrictPipelineForSample(Environment.GetEnvironmentVariable("F77_060_SAMPLE_B")!, "build-B instruction-first");
}

static void TestVersion060ConstantsFirstPipeline()
{
    var input = Environment.GetEnvironmentVariable("F77_060_SAMPLE_C")!;
    var inputBytes = File.ReadAllBytes(input);
    var hash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(inputBytes)).ToLowerInvariant();
    Check(hash == "1da35ba0c49d7382ed49412cf6a1e0c4268135a478aa2c73c01a45742718d735",
        "constants-first 0.6.0 fixture hash mismatch");
    var script = deobfuscator.Peel.Layers.Latin1.GetString(inputBytes);
    var blob = deobfuscator.Peel.Layers.TryExtractRawCompressedBlob(script);
    Check(blob?.Length == 38459, $"expected 38459 raw bytes, got {blob?.Length ?? 0}");
    var parsed = Version060Reader.Deserialize(blob!, deobfuscator.Lua.XorKey.FindCandidateKeys(script));
    Check(parsed.XorKey == 66 && parsed.Layout == "constants-first variant",
        $"unexpected key/layout: {parsed.XorKey}/{parsed.Layout}");
    Check(parsed.Root.Children.Count == 7 && parsed.CandidateCount == 1,
        "constants-first sample did not produce the expected unique fully-consumed parse");
}

static void TestVersion060StrictPipelineForSample(string input, string expectedLayout)
{
    var temp = Directory.CreateTempSubdirectory("f77-060-");
    var bytecode = Path.Combine(temp.FullName, "sample.luac");
    var oldOut = Console.Out;
    var oldError = Console.Error;
    string log;
    int status;
    try
    {
        using var capturedOut = new StringWriter();
        using var capturedError = new StringWriter();
        Console.SetOut(capturedOut);
        Console.SetError(capturedError);
        status = deobfuscator.Program.Main(new[] { input, "--strict", "-o", bytecode });
        log = capturedOut.ToString() + capturedError.ToString();
    }
    finally
    {
        Console.SetOut(oldOut);
        Console.SetError(oldError);
    }

    Check(status == 0, $"strict CLI failed: {log}");
    Check(File.Exists(bytecode) && new FileInfo(bytecode).Length > 100,
        "strict CLI did not produce a non-empty Lua chunk");
    Check(log.Contains(expectedLayout, StringComparison.Ordinal)
          && log.Contains("0.6.0 raw stream", StringComparison.Ordinal)
          && log.Contains("Unliftable instructions (NOP'd): 0", StringComparison.Ordinal),
        $"strict run did not report a fully lifted 0.6.0 {expectedLayout} chunk");

    var luac = Environment.GetEnvironmentVariable("F77_LUAC51");
    if (!string.IsNullOrWhiteSpace(luac))
        RunChecked(luac, "-p", bytecode);

    var unluacJar = Environment.GetEnvironmentVariable("F77_UNLUAC_JAR");
    if (!string.IsNullOrWhiteSpace(unluacJar))
    {
        var source = Path.Combine(temp.FullName, "sample.lua");
        using (var process = StartChecked("java", "-jar", unluacJar, bytecode))
        {
            var sourceText = process.StandardOutput.ReadToEnd();
            var stderr = process.StandardError.ReadToEnd();
            process.WaitForExit();
            Check(process.ExitCode == 0, $"unluac failed: {stderr}");
            File.WriteAllText(source, sourceText);
        }
        Check(new FileInfo(source).Length > 0, "unluac produced an empty source file");
        if (!string.IsNullOrWhiteSpace(luac)) RunChecked(luac, "-p", source);
    }
}

static void TestVersion060UnsupportedFixtureRejected()
{
    var input = Environment.GetEnvironmentVariable("F77_060_SAMPLE_A")!;
    var script = deobfuscator.Peel.Layers.Latin1.GetString(File.ReadAllBytes(input));
    var blob = deobfuscator.Peel.Layers.TryExtractRawCompressedBlob(script)
        ?? throw new InvalidOperationException("raw blob was not extracted");
    var keys = deobfuscator.Lua.XorKey.FindCandidateKeys(script);
    try
    {
        _ = Version060Reader.Deserialize(blob, keys);
    }
    catch (InvalidDataException)
    {
        return;
    }
    throw new InvalidOperationException("unsupported sample unexpectedly parsed; review and pin its separate layout");
}

static void RunChecked(string executable, params string[] args)
{
    using var process = StartChecked(executable, args);
    var stdout = process.StandardOutput.ReadToEnd();
    var stderr = process.StandardError.ReadToEnd();
    process.WaitForExit();
    Check(process.ExitCode == 0, $"{executable} {string.Join(" ", args)} failed: {stdout} {stderr}");
}

static Process StartChecked(string executable, params string[] args)
{
    var start = new ProcessStartInfo(executable) { UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true };
    foreach (var arg in args) start.ArgumentList.Add(arg);
    return Process.Start(start) ?? throw new InvalidOperationException($"could not start {executable}");
}

static int AddSite(LiftedProto proto, string key, string plain, int oldPc)
{
    var keyIndex = AddStringConstant(proto, key);
    var encodedIndex = AddStringConstant(proto, Encrypt(plain, key));
    var lengthIndex = proto.Constants.FindIndex(c => c.Type == ConstantKind.Number
        && c.Data is double value && value == key.Length);
    if (lengthIndex < 0)
    {
        proto.Constants.Add(new Constant { Type = ConstantKind.Number, Data = (double)key.Length });
        lengthIndex = proto.Constants.Count - 1;
    }

    const int functionRegister = 200;
    const int resultRegister = 4;
    proto.Code.Add(new LiftedIns { Op = LuaOp.Move, A = resultRegister, B = functionRegister, OldPC = oldPc });
    proto.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = resultRegister + 1, Bx = keyIndex, OldPC = oldPc + 1 });
    proto.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = resultRegister + 2, Bx = encodedIndex, OldPC = oldPc + 2 });
    proto.Code.Add(new LiftedIns { Op = LuaOp.LoadK, A = resultRegister + 3, Bx = lengthIndex, OldPC = oldPc + 3 });
    var callPosition = proto.Code.Count;
    proto.Code.Add(new LiftedIns
    {
        Op = LuaOp.Call, A = resultRegister, B = 4, C = 2, OldPC = oldPc + 4,
    });
    return callPosition;
}

static int AddStringConstant(LiftedProto proto, string value)
{
    var existing = proto.Constants.FindIndex(c => c.Type == ConstantKind.String
        && !c.Tampered && c.Data is string text && text == value);
    if (existing >= 0) return existing;
    proto.Constants.Add(new Constant { Type = ConstantKind.String, Data = value });
    return proto.Constants.Count - 1;
}

static string Encrypt(string plain, string key)
{
    var chars = new char[plain.Length];
    for (var i = 0; i < plain.Length; i++)
        chars[i] = (char)(plain[i] ^ key[i % key.Length]);
    return new string(chars);
}

static string? ConstantString(LiftedProto proto, int index) =>
    index >= 0 && index < proto.Constants.Count
        && proto.Constants[index] is { Type: ConstantKind.String, Data: string value }
        ? value
        : null;

static void Check(bool condition, string message)
{
    if (!condition) throw new InvalidOperationException(message);
}
