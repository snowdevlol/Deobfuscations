using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using XHiderDeobfuscator.Model;

namespace XHiderDeobfuscator.Core;

// Non-executing, bounded source-text evidence for the observed nested-if VM.
// This is not a Lua parser: the source can contain decoys or forged matches.
public static class DispatchEvidence
{
    private const string Id = @"[A-Za-z_][A-Za-z0-9_]{0,63}";
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(2);
    private static readonly Regex Dispatch = new(
        @"\bwhile\s+true\s+do\s+(?<op>" + Id + @")\s*=\s*(?<arr>" + Id + @")\s*\[\s*(?<pc>" + Id + @")\s*\]" +
        @"\s*if\s+not\s+\k<op>\s+then\s+return\s*\{\s*\}\s*end\s+if\s+\k<op>\s*<=",
        RegexOptions.None, Timeout);

    public static string? Collect(string source, XHiderImage image)
    {
        if (source.Length > 4 * 1024 * 1024 || image.Instructions.Count > 100000) return null;
        try
        {
            var heads = Dispatch.Matches(source);
            if (heads.Count != 1) return null;
            var head = heads[0];
            int end = source.IndexOf("XHD:", head.Index + head.Length, StringComparison.Ordinal);
            if (end < 0) return null;
            int start = head.Index + head.Length;
            if (end - start > 1024 * 1024) return null;
            string region = source[start..end];
            var pattern = new Regex(@"\bif\s+" + Regex.Escape(head.Groups["op"].Value) +
                @"\s*==\s*(?<number>0[xX][0-9a-fA-F_]{1,16}|0[bB][01_]{1,16}|[0-9][0-9_]{0,15})\s+then\b",
                RegexOptions.None, Timeout);
            var matches = pattern.Matches(region);
            if (matches.Count == 0 || matches.Count > 256) return null;
            var candidates = new Dictionary<byte, List<string>>();
            foreach (Match match in matches)
            {
                string literal = match.Groups["number"].Value.Replace("_", "", StringComparison.Ordinal);
                int radix = literal.StartsWith("0x", StringComparison.OrdinalIgnoreCase) ? 16 :
                    literal.StartsWith("0b", StringComparison.OrdinalIgnoreCase) ? 2 : 10;
                string digits = radix == 10 ? literal : literal[2..];
                int value;
                if (radix == 10)
                {
                    if (!int.TryParse(digits, NumberStyles.None, CultureInfo.InvariantCulture, out value)) continue;
                }
                else
                {
                    try { value = Convert.ToInt32(digits, radix); }
                    catch (Exception ex) when (ex is FormatException or OverflowException or ArgumentException) { continue; }
                }
                if (value is < 0 or > 255) continue;
                int excerptStart = match.Index + match.Length;
                int length = Math.Min(120, region.Length - excerptStart);
                string excerpt = region.Substring(excerptStart, length);
                if (!candidates.TryGetValue((byte)value, out var list)) candidates[(byte)value] = list = new List<string>();
                list.Add(excerpt);
            }
            var usage = image.Instructions.GroupBy(i => i.Opcode).OrderBy(g => g.Key).ToArray();
            var output = new StringBuilder();
            output.AppendLine("-- Nested dispatch source-text evidence only; NOT verified opcode semantics.");
            output.AppendLine("-- Excerpts are bounded prefixes and can include unrelated branches or forged text.");
            foreach (var group in usage)
            {
                if (!candidates.TryGetValue(group.Key, out var excerpts))
                    output.AppendLine($"-- opcode {group.Key:X2} uses={group.Count()} selector-evidence=none");
                else if (excerpts.Count != 1)
                    output.AppendLine($"-- opcode {group.Key:X2} uses={group.Count()} selector-evidence=ambiguous count={excerpts.Count}");
                else
                    output.AppendLine($"-- opcode {group.Key:X2} uses={group.Count()} selector-evidence=1 excerpt-json={JsonSerializer.Serialize(excerpts[0])}");
            }
            return output.ToString();
        }
        catch (RegexMatchTimeoutException) { return null; }
    }
}
