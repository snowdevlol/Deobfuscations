using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace XHiderDeobfuscator.Core;

// Static, conservative recognition of one quoted ASCII85/XOR wrapper family.
// These are syntactic heuristics, not a Lua parser or a proof of execution.
public static class QuotedContainerRecovery
{
    private const int MaxSource = 4 * 1024 * 1024;
    private const int MaxEntries = 4096;
    private const int MaxEntryBytes = 1024 * 1024;
    private static readonly TimeSpan RegexTimeout = TimeSpan.FromSeconds(2);
    private const string Id = @"[A-Za-z_][A-Za-z0-9_]{0,63}";
    private const string Number = @"0[xX][0-9a-fA-F]{1,2}";
    private static readonly Regex KeyPattern = new(@"\blocal\s+(?<key>" + Id + @")\s*=\s*\{\s*(?<a>" + Number + @")\s*[,;]\s*(?<b>" + Number + @")\s*[,;]\s*(?<c>" + Number + @")\s*[,;]\s*(?<d>" + Number + @")\s*[,;]?\s*\}", RegexOptions.None, RegexTimeout);
    private static readonly Regex PayloadPattern = new(@"\blocal\s+(?<name>" + Id + @")\s*=\s*""(?<value>(?:[^""\\]|\\.)*)""\s*local\s+(?<bytes>" + Id + @")\s*=\s*(?<decode>" + Id + @")\(\s*\k<name>\s*,\s*0[xX]0\s*\)", RegexOptions.Singleline, RegexTimeout);
    private static readonly Regex FunctionPattern = new(@"\bfunction\s+(?<name>" + Id + @")\s*\(\s*" + Id + @"\s*\)", RegexOptions.None, RegexTimeout);

    public static (string Report, int Instructions, byte[] Image)? TryRecover(string source)
    {
        if (source.Length > MaxSource) return null;
        try
        {
            var keys = KeyPattern.Matches(source).Cast<Match>().Take(9).ToArray();
            var payloads = PayloadPattern.Matches(source).Cast<Match>().Take(9).ToArray();
            if (keys.Length != 1 || payloads.Length != 1) return null;
            var keyMatch = keys[0];
            var payload = payloads[0];
            if (keyMatch.Index > payload.Index) return null;
            byte[] key = new[] { "a", "b", "c", "d" }.Select(n => byte.Parse(keyMatch.Groups[n].Value[2..], NumberStyles.HexNumber, CultureInfo.InvariantCulture)).ToArray();
            string keyName = keyMatch.Groups["key"].Value;
            string bytesName = payload.Groups["bytes"].Value;
            byte[] container = DirectImageRecovery.Decode(Unescape(payload.Groups["value"].Value), true);
            int after = payload.Index + payload.Length;
            var functions = FunctionPattern.Matches(source, after).Cast<Match>().Take(65).ToArray();
            if (functions.Length > 64) return null;
            var candidates = new List<(int Offset, byte[] Value)>();
            var seen = new HashSet<int>();
            int decodedTotal = 0;
            foreach (var function in functions)
            {
                // Require both the byte array and the key in the decoder body.
                int bodyLength = Math.Min(1200, source.Length - function.Index);
                string body = source.Substring(function.Index, bodyLength);
                if (!Regex.IsMatch(body, @"\b" + Regex.Escape(bytesName) + @"\s*\[", RegexOptions.None, RegexTimeout) ||
                    !Regex.IsMatch(body, @"\b" + Regex.Escape(keyName) + @"\s*\[", RegexOptions.None, RegexTimeout)) continue;
                string name = function.Groups["name"].Value;
                var calls = new Regex(@"\b" + Regex.Escape(name) + @"\s*\(\s*0[xX](?<off>[0-9A-Fa-f]{1,8})\s*\)", RegexOptions.None, RegexTimeout);
                foreach (Match call in calls.Matches(source))
                {
                    uint raw = uint.Parse(call.Groups["off"].Value, NumberStyles.HexNumber, CultureInfo.InvariantCulture);
                    if (raw > int.MaxValue || !seen.Add((int)raw)) continue;
                    if (seen.Count > MaxEntries) return null;
                    int off = (int)raw;
                    if (off > container.Length - 4) continue;
                    uint length = 0;
                    for (int i = 0; i < 4; i++) length |= (uint)(container[off + i] ^ key[i]) << (8 * i);
                    if (length > MaxEntryBytes || length > container.Length - off - 4) continue;
                    decodedTotal = checked(decodedTotal + (int)length);
                    if (decodedTotal > 2 * MaxEntryBytes) return null;
                    var value = new byte[(int)length];
                    for (int i = 0; i < value.Length; i++) value[i] = (byte)(container[off + 4 + i] ^ key[i % 4]);
                    candidates.Add((off, value));
                }
            }
            var images = new List<(int Offset, string Report, int Instructions, byte[] Image)>();
            foreach (var candidate in candidates)
            {
                var result = DirectImageRecovery.TryRecoverImage(candidate.Value);
                if (result is { } image) images.Add((candidate.Offset, image.Report, image.Instructions, candidate.Value));
                if (images.Count > 1) return null; // ambiguous, don't guess
            }
            if (images.Count != 1) return null;
            var selected = images[0];
            var report = new StringBuilder();
            report.AppendLine("-- Static quoted-container heuristic; decoded entries and VM image are unverified.");
            report.AppendLine($"-- Candidate image offset: {selected.Offset}; decoded entries: {candidates.Count}");
            int total = 0;
            foreach (var candidate in candidates.OrderBy(c => c.Offset))
            {
                // Keep the image in its decoded report, not duplicated as base64.
                if (candidate.Offset == selected.Offset) continue;
                total += candidate.Value.Length;
                if (total > MaxEntryBytes) return null;
                report.AppendLine($"-- entry offset={candidate.Offset} base64={Convert.ToBase64String(candidate.Value)}");
            }
            report.Append(selected.Report);
            return (report.ToString(), selected.Instructions, selected.Image);
        }
        catch (Exception ex) when (ex is InvalidDataException or FormatException or OverflowException or RegexMatchTimeoutException or ArgumentException)
        {
            return null;
        }
    }

    // A restricted Lua short-string decoder; never evaluates expressions.
    private static string Unescape(string text)
    {
        var result = new StringBuilder(text.Length);
        for (int i = 0; i < text.Length; i++)
        {
            char c = text[i];
            if (c != '\\') { if (c > 127 || c == '\n' || c == '\r') throw new InvalidDataException(); result.Append(c); continue; }
            if (++i >= text.Length) throw new InvalidDataException();
            c = text[i];
            if (c is >= '0' and <= '9')
            {
                int value = c - '0', digits = 1;
                while (digits < 3 && i + 1 < text.Length && text[i + 1] is >= '0' and <= '9')
                { value = value * 10 + text[++i] - '0'; digits++; }
                if (value > 255) throw new InvalidDataException();
                result.Append((char)value);
            }
            else result.Append(c switch
            {
                '\\' => '\\', '"' => '"', '\'' => '\'',
                'a' => '\a', 'b' => '\b', 'f' => '\f', 'n' => '\n', 'r' => '\r', 't' => '\t', 'v' => '\v',
                _ => throw new InvalidDataException()
            });
        }
        return result.ToString();
    }
}
