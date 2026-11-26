using System.Globalization;
using System.Text.RegularExpressions;
using XHiderDeobfuscator.Emit;
using XHiderDeobfuscator.Model;

namespace XHiderDeobfuscator.Core;

// Limited static lifter for the observed nested-if direct-image VM. The
// patterns below match entire handler bodies, not just short excerpts. This is
// deliberately conservative and never executes Lua. Source can be forged;
// even a recognized result is a candidate, not proven equivalent.
public static class NestedDispatchLifter
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(2);
    private const string Id = @"[A-Za-z_][A-Za-z0-9_]{0,63}";
    private static readonly Regex Lex = new(@"(?<trivia>\s+|--\[(?<eq>=*)\[.*?\]\k<eq>\]|--[^\r\n]*)|(?<literal>\[(?<leq>=*)\[.*?\]\k<leq>\]|""(?:\\.|[^""\\])*""|'(?:\\.|[^'\\])*')|(?<number>0[xX][0-9a-fA-F_]+|0[bB][01_]+|[0-9][0-9_]*)|(?<id>" + Id + @")|(?<symbol>==|~=|<=|>=|\.\.\.|\.\.|[^\s])", RegexOptions.Singleline, Timeout);
    private static readonly Regex Header = new(
        @"\b(?<vm>" + Id + @") = function \( (?<pc>" + Id + @") , (?<args>" + Id + @") , (?<global>" + Id + @") , (?<parent>" + Id + @") \) " +
        @"local (?<env>" + Id + @") = \{ \[ 0 \] = \k<parent> \} local (?<stack>" + Id + @") = \{ \} local (?<top>" + Id + @") = 0 " +
        @"local (?<ops>" + Id + @") = " + Id + @" local (?<slot>" + Id + @") = " + Id + @" local (?<jump>" + Id + @") = " + Id +
        @" local (?<depth>" + Id + @") = " + Id + @" local (?<const>" + Id + @") = " + Id +
        @" local (?<pool>" + Id + @") = \{ \} local (?<pooltop>" + Id + @") = 0 local (?<unpack>" + Id +
        @") = table and table \. unpack or unpack local (?<op>" + Id + @") , (?<temp>" + Id + @") , (?<level>" + Id +
        @") while true do \k<op> = \k<ops> \[ \k<pc> \]", RegexOptions.None, Timeout);

    public sealed record LiftResult(string Source, int Unresolved, int EmitUnknown);

    public static LiftResult? TryLift(string source, XHiderImage image)
    {
        if (source.Length > 4 * 1024 * 1024 || image.Instructions.Count is < 1 or > 10000 || image.FunctionEntries.Count is < 1 or > 32) return null;
        try
        {
            int marker = source.IndexOf("XHD:", StringComparison.Ordinal);
            if (marker < 0) return null;
            string prefix = source[..marker];
            var tokens = new List<string>();
            foreach (Match token in Lex.Matches(prefix))
            {
                if (token.Groups["trivia"].Success) continue;
                if (tokens.Count >= 150000) return null;
                if (token.Groups["literal"].Success) { tokens.Add("<literal>"); continue; }
                string value = token.Value;
                if (token.Groups["number"].Success) value = NormalizeNumber(value);
                tokens.Add(value);
            }
            string joined = string.Join(' ', tokens);
            var headers = Header.Matches(joined);
            if (headers.Count != 1) return null;
            var header = headers[0];
            var map = new Dictionary<string,string>();
            foreach (var role in new[] { "vm", "pc", "args", "global", "parent", "env", "stack", "top", "ops", "slot", "jump", "depth", "const", "pool", "pooltop", "unpack", "op", "temp", "level" })
            {
                string name = header.Groups[role].Value;
                if (!map.TryAdd(name, "$" + role.ToUpperInvariant())) return null;
            }
            bool closures = BindClosureRoles(joined, header, map);
            var fields = Regex.Matches(joined[header.Index..], @"\b" + Regex.Escape(header.Groups["stack"].Value) +
                @" \. (?<field>" + Id + @") = " + Regex.Escape(header.Groups["top"].Value) + @"\b", RegexOptions.None, Timeout)
                .Cast<Match>().Select(m => m.Groups["field"].Value).Distinct(StringComparer.Ordinal).ToArray();
            if (fields.Length != 1) return null;
            string frameField = fields[0];
            int start = joined[..header.Index].Count(c => c == ' ');
            var semantics = new Dictionary<byte, HandlerSemantic>();
            var globals = new HashSet<byte>();
            var indexes = new HashSet<byte>();
            var duplicate = new HashSet<byte>();
            var seen = new HashSet<byte>();
            for (int i = start; i + 4 < tokens.Count; i++)
            {
                if (tokens[i] != "if" || tokens[i+1] != header.Groups["op"].Value || tokens[i+2] != "==" || tokens[i+4] != "then" ||
                    !byte.TryParse(tokens[i+3], NumberStyles.None, CultureInfo.InvariantCulture, out byte opcode)) continue;
                if (!seen.Add(opcode)) { semantics.Remove(opcode); globals.Remove(opcode); indexes.Remove(opcode); duplicate.Add(opcode); continue; }
                if (duplicate.Contains(opcode)) continue;
                int depth = 0, end = -1;
                for (int j = i+5; j < tokens.Count && j - i <= 4096; j++)
                {
                    string t = tokens[j];
                    if (t is "if" or "for" or "while" or "function" or "repeat") depth++;
                    else if (t == "until") { if (depth == 0) break; depth--; }
                    else if (t == "end") { if (depth == 0) { end = j; break; } depth--; }
                }
                if (end < 0) return null;
                string body = string.Concat(Enumerable.Range(i+5, end-i-5).Select(k =>
                    tokens[k] == frameField && k > i+5 && tokens[k-1] == "." ? "$FRAMEFIELD" : map.GetValueOrDefault(tokens[k], tokens[k])));
                var meaning = Classify(body, closures);
                if (meaning is null) continue;
                semantics[opcode] = meaning.Value.Semantic;
                if (meaning.Value.Expansion == Expansion.Global) globals.Add(opcode);
                if (meaning.Value.Expansion == Expansion.IndexConstant) indexes.Add(opcode);
            }
            // The emitter strips the root function's parameter list when it
            // turns it into a chunk. Do not invent arg1 globals in that case.
            int rootStart = image.FunctionEntries[0];
            int rootEnd = image.FunctionEntries.Where(e => e > rootStart).DefaultIfEmpty(image.Instructions.Count + 1).Min();
            if (image.Instructions.Any(i => semantics.TryGetValue(i.Opcode, out var s) && s.Kind == SemanticKind.PushArgument &&
                (i.Pc >= rootStart && i.Pc < rootEnd || i.Operand16 is < 1 or > 64))) return null;
            var unresolved = image.Instructions.Where(i => !semantics.ContainsKey(i.Opcode)).ToArray();
            // Only tolerate a single unresolved instruction at each function
            // entry. Never silently assume arbitrary unknown operations are NOPs.
            if (unresolved.Length > image.FunctionEntries.Count ||
                unresolved.Any(i => !image.FunctionEntries.Contains(i.Pc)) ||
                unresolved.Select(i => i.Pc).Distinct().Count() != unresolved.Length) return null;
            return Emit(image, semantics, globals, indexes, unresolved.Length);
        }
        catch (Exception ex) when (ex is InvalidDataException or ArgumentException or OverflowException or RegexMatchTimeoutException or InvalidOperationException or IndexOutOfRangeException)
        { return null; }
    }

    private static bool BindClosureRoles(string joined, Match header, Dictionary<string,string> map)
    {
        // Initializers can appear either before or after the VM definition.
        string before = joined;
        string vm = Regex.Escape(header.Groups["vm"].Value);
        string factoryPattern = @"\b(?<factory>" + Id + @") = function \( (?<a>" + Id + @") , (?<b>" + Id + @") , (?<c>" + Id +
            @") \) return function \( \.\.\. \) return " + Id + @" \( " + vm +
            @" \( \k<a> , \{ \.\.\. \} , \k<b> , \k<c> \) \) end end";
        var factories = Regex.Matches(before, factoryPattern, RegexOptions.None, Timeout);
        string tablePattern = @"\b(?<table>" + Id + @") = \{ \} for (?<i>" + Id + @") = 0 , " + Id +
            @" - 1 , 1 do \k<table> \[ \k<i> \+ 1 \] = " + Id + @" \( " + Id + @" \+ \k<i> \* 3 , 3 \) end";
        var tables = Regex.Matches(before, tablePattern, RegexOptions.None, Timeout);
        if (factories.Count != 1 || tables.Count != 1) return false;
        string factory = factories[0].Groups["factory"].Value, table = tables[0].Groups["table"].Value;
        if (factory == table || map.ContainsKey(factory) || map.ContainsKey(table)) return false;
        map.Add(factory, "$FACTORY");map.Add(table, "$FUNCS");
        return true;
    }

    private static string NormalizeNumber(string value)
    {
        value = value.Replace("_", "", StringComparison.Ordinal);
        int radix = value.StartsWith("0x", StringComparison.OrdinalIgnoreCase) ? 16 : value.StartsWith("0b", StringComparison.OrdinalIgnoreCase) ? 2 : 10;
        try { return Convert.ToInt64(radix == 10 ? value : value[2..], radix).ToString(CultureInfo.InvariantCulture); }
        catch (Exception ex) when (ex is OverflowException or FormatException or ArgumentException) { return value; }
    }

    private enum Expansion { None, Global, IndexConstant }

    private static (HandlerSemantic Semantic, Expansion Expansion)? Classify(string b, bool closures)
    {
        SemanticKind? kind = b switch
        {
            "$TOP=$TOP-1" => SemanticKind.Pop,
            "if$STACK[$TOP]then$PC=$JUMP[$PC]-1end$TOP=$TOP-1" => SemanticKind.BranchTruePop,
            "$PC=$JUMP[$PC]-1" => SemanticKind.Jump,
            "if$TOP>0then$TEMP=$STACK[$TOP]else$TEMP=nilend$STACK=$STACK[0]$TOP=$STACK.$FRAMEFIELD+1$STACK[$TOP]=$TEMP" => SemanticKind.FrameRestoreKeepTop,
            "$STACK.$FRAMEFIELD=$TOP$TOP=0$STACK={[0]=$STACK}" => SemanticKind.FramePush,
            "$STACK=$STACK[0]$TOP=$STACK.$FRAMEFIELD" => SemanticKind.FrameRestore,
            "$TOP=$TOP+1$STACK[$TOP]=$ARGS[$SLOT[$PC]]" => SemanticKind.PushArgument,
            "return$STACK[$TOP]" => SemanticKind.ReturnTop,
            "$STACK.$FRAMEFIELD=$TOP$STACK={[0]=$STACK;[1]=$STACK[$TOP]}$TOP=1" => SemanticKind.FrameCaptureTop,
            "$STACK.$FRAMEFIELD=$TOP$STACK={[0]=$STACK,[1]=$STACK[$TOP]}$TOP=1" => SemanticKind.FrameCaptureTop,
            "$STACK[$TOP-2][$STACK[$TOP-1]]=$STACK[$TOP]$TOP=$TOP-2" => SemanticKind.SetTable,
            "$STACK[$TOP]=$STACK[$TOP][1]" => SemanticKind.First,
            "$TEMP=$STACK[$TOP]for$PC=1,#$TEMP,1do$STACK[$TOP]=$TEMP[$PC]$TOP=$TOP+1end$TOP=$TOP-1" => SemanticKind.ExpandResults,
            "$TOP=$TOP+1$STACK[$TOP]={}" => SemanticKind.NewTable,
            "$TOP=$TOP+1$STACK[$TOP]=true" => SemanticKind.PushBoolean,
            "$STACK[$TOP-1]=$STACK[$TOP-1][$STACK[$TOP]]$TOP=$TOP-1" => SemanticKind.GetTable,
            "$STACK[$TOP]=$STACK[$TOP-1][$STACK[$TOP]]" => SemanticKind.GetTableKeepKey,
            "$TEMP=$SLOT[$PC]$STACK[$TOP],$STACK[$TOP-$TEMP]=$STACK[$TOP-$TEMP],$STACK[$TOP]" => SemanticKind.Swap,
            "$STACK[$TOP-1]={$STACK[$TOP-1]($UNPACK($STACK[$TOP]))}$TOP=$TOP-1" => SemanticKind.Call,
            "$TEMP={}for$PC=1,$TOP,1do$TEMP[$PC]=$STACK[$PC]end$TOP=1$STACK={[0]=$STACK[0];[1]=$TEMP}" => SemanticKind.FrameClone,
            "$TEMP={}for$PC=1,$TOP,1do$TEMP[$PC]=$STACK[$PC]end$TOP=1$STACK={[0]=$STACK[0],[1]=$TEMP}" => SemanticKind.FrameClone,
            "local$PCif$POOLTOP>0then$PC=$POOL[$POOLTOP]$POOLTOP=$POOLTOP-1else$PC={}end$PC[0]=$ENV$ENV=$PC" => SemanticKind.EnterEnvironment,
            "$STACK={[0]=$STACK[0]}$TOP=0" => SemanticKind.FrameReset,
            "return{}" => SemanticKind.ReturnEmpty,
            "$TOP=$TOP+1$STACK[$TOP]=$CONST[$PC]" => SemanticKind.PushConstant,
            "$STACK[$TOP]=not$STACK[$TOP]" => SemanticKind.LogicalNot,
            "$POOLTOP=$POOLTOP+1$POOL[$POOLTOP]=$ENV$ENV=$ENV[0]" => SemanticKind.LeaveEnvironment,
            "$LEVEL=$DEPTH[$PC]if$LEVEL==0then$ENV[$SLOT[$PC]]=$STACK[$TOP]else$TEMP=$ENV[0]for$PC=2,$LEVEL,1do$TEMP=$TEMP[0]end$TEMP[$SLOT[$PC]]=$STACK[$TOP]end$TOP=$TOP-1" => SemanticKind.SetEnvironment,
            "$LEVEL=$DEPTH[$PC]if$LEVEL==0then$STACK[$TOP+1]=$ENV[$SLOT[$PC]]else$TEMP=$ENV[0]for$PC=2,$LEVEL,1do$TEMP=$TEMP[0]end$STACK[$TOP+1]=$TEMP[$SLOT[$PC]]end$TOP=$TOP+1" => SemanticKind.PushEnvironment,
            "$LEVEL=$DEPTH[$PC]if$LEVEL==0then$ENV[$SLOT[$PC]]=$STACK[$TOP-1][$STACK[$TOP]]else$TEMP=$ENV[0]for$PC=2,$LEVEL,1do$TEMP=$TEMP[0]end$TEMP[$SLOT[$PC]]=$STACK[$TOP-1][$STACK[$TOP]]end$TOP=$TOP-1" => SemanticKind.SetEnvironmentIndexed,
            _ => null
        };
        if (kind is not null) return (new HandlerSemantic(kind.Value, null, b), Expansion.None);
        if (closures && b == "$TOP=$TOP+1$STACK[$TOP]=$FACTORY($FUNCS[$JUMP[$PC]],$GLOBAL,$ENV)")
            return (new HandlerSemantic(SemanticKind.PushClosure), Expansion.None);
        if (b == "$TOP=$TOP+1$STACK[$TOP]=$GLOBAL[$CONST[$PC]]") return (new HandlerSemantic(SemanticKind.PushConstant), Expansion.Global);
        if (b == "$STACK[$TOP]=$STACK[$TOP][$CONST[$PC]]") return (new HandlerSemantic(SemanticKind.PushConstant), Expansion.IndexConstant);
        foreach (string op in new[] { "+", "-", "*", "/", "%", "^", "..", "==", "~=", "<", "<=", ">", ">=" })
            if (b == $"$STACK[$TOP-1]=$STACK[$TOP-1]{op}$STACK[$TOP]$TOP=$TOP-1")
                return (new HandlerSemantic(SemanticKind.BinaryReduce, op), Expansion.None);
        return null;
    }

    private static LiftResult? Emit(XHiderImage image, Dictionary<byte, HandlerSemantic> handlers, HashSet<byte> globals, HashSet<byte> indexes, int unknown)
    {
        int count = image.Instructions.Count;
        var starts = new int[count+2];
        int next = 1;
        for (int i=0;i<count;i++) { starts[i+1]=next; next+=globals.Contains(image.Instructions[i].Opcode) || indexes.Contains(image.Instructions[i].Opcode) ? 2 : 1; }
        starts[count+1]=next;
        var expanded = new List<XHiderInstruction>(next-1);
        var mapped = new Dictionary<byte, HandlerSemantic>(handlers);
        var spare = Enumerable.Range(0,256).Select(i=>(byte)i).Where(i => !image.Instructions.Any(x => x.Opcode == i)).Take(2).ToArray();
        if (spare.Length < 2) return null;
        byte globalOpcode = spare[0], indexOpcode = spare[1];
        mapped[globalOpcode]=new HandlerSemantic(SemanticKind.GetGlobal);
        mapped[indexOpcode]=new HandlerSemantic(SemanticKind.GetTable);
        foreach (var old in image.Instructions)
        {
            int newPc = expanded.Count+1;
            int operand = old.Operand24;
            if (handlers.TryGetValue(old.Opcode, out var semantic) && semantic.Kind is SemanticKind.Jump or SemanticKind.BranchTruePop)
            {
                if (operand < 1 || operand > count+1) return null;
                operand = starts[operand];
            }
            expanded.Add(new XHiderInstruction(newPc,old.Opcode,old.Operand16,operand,old.OperandByte));
            if (globals.Contains(old.Opcode)) expanded.Add(new XHiderInstruction(newPc+1,globalOpcode,0,0,0));
            if (indexes.Contains(old.Opcode)) expanded.Add(new XHiderInstruction(newPc+1,indexOpcode,0,0,0));
        }
        var synthetic = new XHiderImage(image.FunctionEntries.Select(e => starts[e]).ToArray(), image.Constants, expanded);
        var result = LuaSourceEmitter.Emit(synthetic,mapped);
        // The original raw opcode and operand are retained for unknowns, not
        // the synthetic program counters introduced by expansion.
        return new LiftResult(CandidateCleaner.Format(result.Source,image,handlers), unknown, result.UnknownInstructions);
    }
}
