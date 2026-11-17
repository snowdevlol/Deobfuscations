using deobfuscator.Chunk;
using deobfuscator.Lift;

var tests = new (string Name, Action Run)[]
{
    ("cyclic XOR accepts ciphertext longer than key and preserves instruction slots", TestLongCiphertext),
    ("separate keys and empty plaintext are recovered independently", TestVariableKeysAndEmpty),
    ("branch entering the middle of a call setup leaves the site untouched", TestBranchIntoSite),
    ("isolated XOR-shaped calls are left untouched", TestIsolatedSite),
    ("non-destructive hints accept repeated cyclic-key strings", TestHints),
    ("attached sample custom-XOR bytes decode to the commented literal", TestAttachedSample),
};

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
Console.WriteLine($"RESULT: {tests.Length - failed} passed, {failed} failed");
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
