using deobfuscator.Chunk;
using deobfuscator.Peel;

namespace deobfuscator.Lift;

/// <summary>
/// Optional pass for the obfuscator's XOR-encrypted strings.
///
/// The canonical call-site shape is three LOADK arguments followed by
/// CALL f,4,2; a preceding MOVE that loads f is optional. The pass remains
/// opt-in because call-site shape alone does not prove the callee's semantics.
/// Rewrites only the CALL instruction and deliberately retains the setup
/// instructions, preserving code length, jump targets, and argument-register
/// values instead of compacting the proto.
/// </summary>
public static class StringRecovery
{
    private const int MaxKeyLength = 4096;
    private const int MaxHintCipherLength = 512;
    private const int MaxRewriteCipherLength = 1_048_576;

    public sealed record Candidate(string Proto, int Pc, string Value);

    /// <summary>
    /// Report possible plaintext without changing instructions or constants.
    /// The repeated call-site pattern is a hypothesis, not proof of the callee's
    /// semantics. Values are therefore kept separate from program code.
    /// </summary>
    public static List<Candidate> FindCandidates(LiftedProto root)
    {
        const int maxCandidates = 128;
        var found = new List<Candidate>();
        void Visit(LiftedProto p, string path)
        {
            var sites = new List<(int Pc, int KeyIndex, int FunctionRegister, string Key, string Enc)>();
            var code = p.Code;
            string? Str(int index) => index >= 0 && index < p.Constants.Count
                && p.Constants[index] is { Type: ConstantKind.String, Tampered: false, Data: string s } ? s : null;
            double? Num(int index) => index >= 0 && index < p.Constants.Count
                && p.Constants[index] is { Type: ConstantKind.Number, Data: double n } ? n : null;
            for (var i = 1; i + 3 < code.Count; i++)
            {
                var move = code[i - 1]; var a = code[i]; var b = code[i + 1];
                var c = code[i + 2]; var call = code[i + 3];
                if (move.Op != LuaOp.Move || a.Op != LuaOp.LoadK || b.Op != LuaOp.LoadK
                    || c.Op != LuaOp.LoadK || call.Op != LuaOp.Call || move.A != call.A
                    || a.A != call.A + 1 || b.A != call.A + 2 || c.A != call.A + 3
                    || call.B != 4 || call.C != 2) continue;
                var key = Str(a.Bx); var enc = Str(b.Bx); var len = Num(c.Bx);
                if (key == null || enc == null || len == null || len.Value != key.Length
                    || key.Length is < 1 or > MaxKeyLength || enc.Length > MaxHintCipherLength) continue;
                sites.Add((i, a.Bx, move.B, key, enc));
            }

            // Require repeated sites sharing the callee register before reporting
            // hypotheses. The key constant may vary per call; ciphertext may be
            // longer than its key because the decoder cycles over it.
            foreach (var group in sites.GroupBy(s => s.FunctionRegister).Where(g => g.Count() >= 2))
            foreach (var site in group)
            {
                if (found.Count >= maxCandidates) return;
                if (!TryDecodeXor(site.Key, site.Enc, MaxHintCipherLength, out var value)) continue;
                if (value.All(ch => ch is >= ' ' and <= '~'))
                    found.Add(new Candidate(path, site.Pc, value));
            }
            for (var i = 0; i < p.Children.Count && found.Count < maxCandidates; i++)
                Visit(p.Children[i], $"{path}/{i}");
        }
        Visit(root, "main");
        return found;
    }

    /// <summary>
    /// XOR each encoded byte with a cyclic key. Inputs are byte-preserving Latin-1
    /// strings from the chunk reader; other characters are rejected rather than
    /// silently truncated.
    /// </summary>
    private static bool TryDecodeXor(string key, string enc, int maxCipherLength, out string value)
    {
        value = "";
        if (key.Length is < 1 or > MaxKeyLength || enc.Length > maxCipherLength
            || key.Any(ch => ch > byte.MaxValue) || enc.Any(ch => ch > byte.MaxValue))
            return false;

        var bytes = new byte[enc.Length];
        for (var j = 0; j < bytes.Length; j++)
            bytes[j] = (byte)(enc[j] ^ key[j % key.Length]);
        value = Layers.Latin1.GetString(bytes);
        return true;
    }

    public static int Run(LiftedProto root, List<string> report)
    {
        var total = RunProto(root, "main", report);
        report.Add($"string recovery: {total} literal(s) recovered");
        return total;
    }

    private static int RunProto(LiftedProto p, string path, List<string> report)
    {
        var recovered = 0;
        var code = p.Code;

        string? Str(int constIdx) =>
            constIdx >= 0 && constIdx < p.Constants.Count
            && p.Constants[constIdx] is { Type: ConstantKind.String, Tampered: false, Data: string s }
                ? s
                : null;

        double? Num(int constIdx) =>
            constIdx >= 0 && constIdx < p.Constants.Count
            && p.Constants[constIdx] is { Type: ConstantKind.Number, Data: double n }
                ? n
                : null;

        var sites = new List<(int CallPos, int FnReg, int FunctionIdentity, string Plain)>();
        for (var i = 0; i + 3 < code.Count; i++)
        {
            if (code[i].Op != LuaOp.LoadK || code[i + 1].Op != LuaOp.LoadK
                || code[i + 2].Op != LuaOp.LoadK || code[i + 3].Op != LuaOp.Call)
                continue;
            var call = code[i + 3];
            if (call.B != 4 || call.C != 2) continue; // exactly 3 args, 1 result
            if (code[i].A != call.A + 1 || code[i + 1].A != call.A + 2 || code[i + 2].A != call.A + 3)
                continue;
            var key = Str(code[i].Bx);
            var enc = Str(code[i + 1].Bx);
            var len = Num(code[i + 2].Bx);
            if (key == null || enc == null || len is not { } l) continue;
            if (l != Math.Floor(l) || l < 1 || l > MaxKeyLength || (int)l != key.Length) continue;
            if (!TryDecodeXor(key, enc, MaxRewriteCipherLength, out var literal)) continue;

            // A branch that enters after the first setup instruction would skip
            // arguments which were used to compute the plaintext. Leave that site
            // untouched rather than forwarding such a target during compaction.
            var setupStart = i > 0 && code[i - 1].Op == LuaOp.Move && code[i - 1].A == call.A
                ? i - 1
                : i;
            if (HasIncomingControlFlow(code, setupStart, i + 3))
            {
                report.Add($"{path}: call at pc {code[i + 3].OldPC} has a branch into its setup; left untouched");
                continue;
            }
            var functionIdentity = setupStart < i ? code[setupStart].B : call.A;
            sites.Add((i + 3, call.A, functionIdentity, literal));
        }

        foreach (var group in sites.GroupBy(s => s.FunctionIdentity))
        {
            if (group.Count() < 2)
            {
                foreach (var site in group)
                    report.Add($"{path}: isolated XOR-shaped call at pc {code[site.CallPos].OldPC}; left untouched (no repeated callee pattern)");
                continue;
            }

            foreach (var site in group)
            {
                var constIndex = p.Constants.FindIndex(c => c.Type == ConstantKind.String
                    && !c.Tampered && c.Data is string text && text == site.Plain);
                if (constIndex < 0)
                {
                    p.Constants.Add(new Constant { Type = ConstantKind.String, Data = site.Plain });
                    constIndex = p.Constants.Count - 1;
                }

                var call = code[site.CallPos];
                code[site.CallPos] = new LiftedIns
                {
                    Op = LuaOp.LoadK,
                    A = site.FnReg,
                    Bx = constIndex,
                    OldPC = call.OldPC,
                };
                recovered++;
            }
        }

        if (recovered > 0)
            report.Add($"{path}: recovered {recovered} encrypted string literal(s); preserved instruction slots and setup loads");

        for (var i = 0; i < p.Children.Count; i++)
            recovered += RunProto(p.Children[i], $"{path}/{i}", report);
        return recovered;
    }

    private static bool HasIncomingControlFlow(IReadOnlyList<LiftedIns> code, int start, int end)
    {
        for (var source = 0; source < code.Count; source++)
        {
            if (source >= start && source <= end) continue;
            var ins = code[source];
            if (LuaOp.IsAsBx(ins.Op) && ins.Target > start && ins.Target <= end)
                return true;

            var skipsNext = ins.Op is LuaOp.Eq or LuaOp.Lt or LuaOp.Le or LuaOp.Test
                or LuaOp.TestSet or LuaOp.TForLoop || ins.Op == LuaOp.LoadBool && ins.C != 0;
            if (skipsNext && source + 2 > start && source + 2 <= end)
                return true;
        }
        return false;
    }
}
