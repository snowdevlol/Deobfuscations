using System.Buffers.Binary;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace XHiderDeobfuscator.Core;

// Heuristic for the observed direct XHD ASCII85 VM-image profile. It never
// executes input, and a structurally valid image is not proof of provenance.
public static class DirectImageRecovery
{
    private const int MaxInput = 4 * 1024 * 1024;
    private const int MaxInstructions = 100000;
    private const int MaxConstants = 10000;
    private static readonly Regex Payload = new(@"\[(?<eq>={0,8})\[XHD:(?<data>.*?)\]\k<eq>\]", RegexOptions.Singleline, TimeSpan.FromSeconds(2));

    public static (string Report, int Instructions, byte[] Image)? TryRecover(string source)
    {
        if (source.Length > MaxInput) return null;
        try
        {
            var matches = Payload.Matches(source);
            if (matches.Count != 1) return null;
            var image = Decode(matches[0].Groups["data"].Value);
            var result = TryRecoverImage(image);
            return result is { } recovered ? (recovered.Report, recovered.Instructions, image) : null;
        }
        catch (Exception ex) when (ex is InvalidDataException or OverflowException or RegexMatchTimeoutException or ArgumentException)
        {
            return null;
        }
    }

    // Shared by direct containers and statically decoded quoted-container entries.
    public static (string Report, int Instructions)? TryRecoverImage(byte[] image)
    {
        if (image.Length > MaxInput) return null;
        try
        {
            var pos = 0;
            int Read(int n)
            {
                if (pos > image.Length - n) throw new InvalidDataException();
                int value = 0;
                for (int i = 0; i < n; i++) value |= image[pos++] << (i * 8);
                if (value < 0) throw new InvalidDataException();
                return value;
            }
            int funcs = Read(3);
            if (funcs < 1 || funcs > 1023) return null;
            var entries = new int[funcs];
            for (int i = 0; i < funcs; i++) entries[i] = Read(3);
            int constants = Read(3);
            if (constants > MaxConstants) return null;
            var offsets = new int[constants];
            for (int i = 0; i < constants; i++) offsets[i] = Read(4);
            int count = Read(3);
            if (count < 1 || count > MaxInstructions || entries.Any(e => e < 1 || e > count) || pos > image.Length - count * 4) return null;
            int instructionBase = pos;
            int constantBase = pos + count * 4;
            var builder = new StringBuilder();
            builder.AppendLine("-- Experimental XHider direct-image static analysis; NOT recovered source.");
            builder.AppendLine("-- Opcode meanings, control flow and constants are unverified; do not execute.");
            builder.AppendLine($"-- Functions: {funcs}; constants: {constants}; instructions: {count}");
            builder.AppendLine("-- Function entry candidates: " + string.Join(", ", entries));
            int totalStrings = 0;
            for (int i = 0; i < constants; i++)
            {
                if (offsets[i] > image.Length - constantBase - 1) return null;
                pos = constantBase + offsets[i];
                int type = Read(1);
                if (type == 0)
                {
                    int length = Read(4);
                    if (length > image.Length - pos || (totalStrings += length) > 1024 * 1024) return null;
                    builder.AppendLine($"-- constant[{i + 1}] string base64={Convert.ToBase64String(image, pos, length)}");
                    // A printable preview is supplementary; base64 remains the
                    // lossless representation. Limit it to keep reports bounded.
                    if (length <= 256 && image.AsSpan(pos, length).ToArray().All(b => b is >= 32 and <= 126))
                        builder.AppendLine($"-- constant[{i + 1}] text={JsonSerializer.Serialize(Encoding.ASCII.GetString(image, pos, length))}");
                }
                else if (type == 1 || type == 2)
                {
                    // Preserve the encoded bytes: signed values may not fit int.
                    if (pos > image.Length - 4) return null;
                    builder.AppendLine($"-- constant[{i + 1}] type={type} raw={Convert.ToHexString(image.AsSpan(pos, 4))}");
                    long magnitude = BinaryPrimitives.ReadUInt32LittleEndian(image.AsSpan(pos, 4));
                    builder.AppendLine($"-- constant[{i + 1}] integer={(type == 2 ? -magnitude : magnitude)}");
                }
                else if (type == 3)
                {
                    if (pos > image.Length - 8) return null;
                    builder.AppendLine($"-- constant[{i + 1}] type=3 raw={Convert.ToHexString(image.AsSpan(pos, 8))}");
                }
                else return null;
            }
            builder.AppendLine("-- Unresolved instructions: PC opcode operand-bytes (hex)");
            for (int i = 0; i < count; i++)
            {
                int at = instructionBase + i * 4;
                builder.AppendLine($"-- {i + 1:D5} {image[at]:X2} {image[at + 1]:X2}{image[at + 2]:X2}{image[at + 3]:X2}");
            }
            return (builder.ToString(), count);
        }
        catch (Exception ex) when (ex is InvalidDataException or OverflowException or RegexMatchTimeoutException or ArgumentException)
        {
            return null;
        }
    }

    internal static byte[] Decode(string data, bool fullFinalGroup = false)
    {
        if (data.Length == 0 || data.Length > MaxInput) throw new InvalidDataException();
        var output = new List<byte>(Math.Min(data.Length, MaxInput));
        long value = 0;
        int digits = 0;
        void Write(long group, int count)
        {
            if (group > uint.MaxValue || output.Count > MaxInput - count) throw new InvalidDataException();
            for (int i = 0; i < count; i++) output.Add((byte)(group >> (24 - 8 * i)));
        }
        foreach (char c in data)
        {
            if (c == 'z' && digits == 0) { Write(0, 4); continue; }
            if (c < '!' || c > 'u') throw new InvalidDataException();
            value = value * 85 + c - '!';
            if (++digits == 5) { Write(value, 4); value = 0; digits = 0; }
        }
        if (digits == 1) throw new InvalidDataException();
        if (digits > 0)
        {
            int count = digits - 1;
            while (digits++ < 5) value = value * 85 + 84;
            Write(value, fullFinalGroup ? 4 : count);
        }
        return output.ToArray();
    }
}
