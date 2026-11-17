using System.Buffers.Binary;
using System.Text;

namespace deobfuscator.Chunk;

/// <summary>
/// Reader for the 0.6.0 raw-stream build observed in the public sample
/// 0.6.0-f7c21de3efb1ea73.lua. This is intentionally separate from the v1/v2
/// section reader: its record layout, XOR masks, field keys and constant tags
/// differ. The caller must still classify VM handlers and validate the lift.
/// </summary>
public static class Version060Reader
{
    private const int MaxBlobBytes = 256 * 1024;
    private const int MaxDepth = 64;
    private const int MaxItems = 1_000_000;
    private const int MaxStringBytes = 256 * 1024;

    public sealed class Result
    {
        public required Proto Root;
        public required byte XorKey;
        public required int CandidateCount;
        public required bool KeyWasBruteForced;
        public required string Layout;
    }

    /// <summary>
    /// Parse the observed 0.6.0 stream. Preferred keys are tested first; when
    /// none parses the complete bounded blob, the remaining byte keys are tried.
    /// Multiple successful keys are rejected as ambiguous.
    /// </summary>
    public static Result Deserialize(byte[] blob, IReadOnlyList<int>? preferredKeys = null)
    {
        ArgumentNullException.ThrowIfNull(blob);
        if (blob.Length is < 1 or > MaxBlobBytes)
            throw new InvalidDataException($"0.6.0 raw stream must be 1..{MaxBlobBytes} bytes");

        var preferred = (preferredKeys ?? Array.Empty<int>())
            .Where(k => k is >= 0 and <= 255).Distinct().ToArray();
        var ordered = preferred.Concat(Enumerable.Range(0, 256).Where(k => !preferred.Contains(k)));
        var successes = new List<(Proto Root, int Key, bool BruteForced, string Layout)>();
        foreach (var key in ordered)
        {
            try
            {
                var reader = new Reader(blob, (byte)key);
                var root = reader.ReadProto(0);
                if (reader.Position != blob.Length)
                    throw new InvalidDataException("trailing bytes after 0.6.0 root proto");
                successes.Add((root, key, !preferred.Contains(key), "build-B instruction-first"));
            }
            catch (InvalidDataException)
            {
                // Try the next candidate key. The reader is bounded and never
                // executes Lua strings, chunks, or proxy constants.
            }
            catch (OverflowException)
            {
                // Malformed counts/lengths are a failed candidate, not a crash.
            }

            try
            {
                var reader = new ConstantsFirstReader(blob, (byte)key);
                var root = reader.ReadProto(0);
                if (reader.Position != blob.Length)
                    throw new InvalidDataException("trailing bytes after constants-first 0.6.0 root proto");
                successes.Add((root, key, !preferred.Contains(key), "constants-first variant"));
            }
            catch (InvalidDataException)
            {
                // Each observed wire layout is parsed independently and bounded.
            }
            catch (OverflowException)
            {
                // Malformed counts/lengths are a failed candidate, not a crash.
            }

            // A statically recovered key that completely matches a layout is
            // authoritative; still test all layouts for that key for ambiguity.
            if (preferred.Contains(key) && successes.Any(s => s.Key == key)) break;
        }

        if (successes.Count == 0)
            throw new InvalidDataException("No 0.6.0 raw-stream key/layout consumed the complete blob.");
        if (successes.Count > 1)
            throw new InvalidDataException($"0.6.0 raw stream is ambiguous: {successes.Count} keys parsed it completely.");

        var hit = successes[0];
        return new Result
        {
            Root = hit.Root,
            XorKey = (byte)hit.Key,
            CandidateCount = successes.Count,
            KeyWasBruteForced = hit.BruteForced,
            Layout = hit.Layout,
        };
    }

    /// <summary>
    /// Recognize the 32-bit helper identity f&amp;g = (f+g-XOR(f,g))/2 used by
    /// the observed 0.6.0 VM. Returns its locally renamed function name only
    /// after the referenced helper has the expected 32-bit XOR bit-loop shape.
    /// </summary>
    public static (string AndHelper, string XorHelper)? FindBitwiseHelperAliases(string vmScript)
    {
        var and = System.Text.RegularExpressions.Regex.Match(vmScript,
            @"(?<fn>[A-Za-z_][A-Za-z0-9_]*)\s*=\s*function\s*\(\s*(?<a>[A-Za-z_][A-Za-z0-9_]*)\s*,\s*(?<b>[A-Za-z_][A-Za-z0-9_]*)\s*\)\s*return\s*\(\(\k<a>\s*\+\s*\k<b>\s*\)\s*-\s*(?<xor>[A-Za-z_][A-Za-z0-9_]*)\s*\(\s*\k<a>\s*,\s*\k<b>\s*\)\s*\)\s*/\s*2\s*;?\s*end",
            System.Text.RegularExpressions.RegexOptions.Compiled | System.Text.RegularExpressions.RegexOptions.Singleline);
        if (!and.Success) return null;

        var xorName = and.Groups["xor"].Value;
        var decl = System.Text.RegularExpressions.Regex.Match(vmScript,
            $@"(?<![A-Za-z0-9_]){System.Text.RegularExpressions.Regex.Escape(xorName)}\s*=\s*function\s*\(",
            System.Text.RegularExpressions.RegexOptions.Compiled);
        if (!decl.Success) return null;
        var body = vmScript[decl.Index..Math.Min(vmScript.Length, decl.Index + 1600)];
        var has32BitLoop = System.Text.RegularExpressions.Regex.IsMatch(body,
            @"for\s+[A-Za-z_][A-Za-z0-9_]*\s*=\s*0\s*,\s*31\s+do", System.Text.RegularExpressions.RegexOptions.Singleline);
        var hasXorBitPattern = body.Contains("~=", StringComparison.Ordinal)
            && System.Text.RegularExpressions.Regex.IsMatch(body,
                @"[A-Za-z_][A-Za-z0-9_]*\s*=\s*[A-Za-z_][A-Za-z0-9_]*\s*\+\s*2\s*\^\s*[A-Za-z_][A-Za-z0-9_]*")
            && System.Text.RegularExpressions.Regex.IsMatch(body,
                @"return\s+[A-Za-z_][A-Za-z0-9_]*\s*;");
        return has32BitLoop && hasXorBitPattern
            ? (and.Groups["fn"].Value, xorName)
            : null;
    }

    private sealed class Reader
    {
        private readonly byte[] _data;
        private readonly byte _key;
        private int _items;
        private int _stringBytes;

        public Reader(byte[] data, byte key) => (_data, _key) = (data, key);
        public int Position { get; private set; }

        private byte Byte()
        {
            if (Position >= _data.Length) throw new InvalidDataException("truncated 0.6.0 stream");
            return (byte)(_data[Position++] ^ _key);
        }

        private uint UInt32()
        {
            Span<byte> b = stackalloc byte[4];
            for (var i = 0; i < b.Length; i++) b[i] = Byte();
            return BinaryPrimitives.ReadUInt32LittleEndian(b);
        }

        private int Count(string what, int minimumBytes = 0)
        {
            var value = UInt32();
            if (value > MaxItems - _items || value > int.MaxValue)
                throw new InvalidDataException($"invalid or excessive 0.6.0 {what} count");
            if (minimumBytes > 0 && value > (uint)((_data.Length - Position) / minimumBytes))
                throw new InvalidDataException($"0.6.0 {what} count exceeds remaining bytes");
            _items += (int)value;
            return (int)value;
        }

        public Proto ReadProto(int depth)
        {
            if (depth > MaxDepth) throw new InvalidDataException("0.6.0 proto nesting is too deep");
            var proto = new Proto();

            // This build writes instruction records first, then child count and
            // children, then the parameter byte, followed by constant count/data.
            var instructionCount = Count("instruction", minimumBytes: 8);
            for (var pc = 0; pc < instructionCount; pc++)
                proto.Instructions.Add(ReadInstruction(pc));

            var childCount = Count("child", minimumBytes: 1);
            for (var i = 0; i < childCount; i++)
                proto.Children.Add(ReadProto(depth + 1));

            proto.ParamCount = Byte();
            var constantCount = Count("constant", minimumBytes: 1);
            for (var i = 0; i < constantCount; i++)
                proto.Constants.Add(ReadConstant());

            return proto;
        }

        private Instruction ReadInstruction(int pc)
        {
            // In this build the first wire word is the format/A-B-C word, then
            // the opcode/packed-operand word. Each word has its own fixed XOR mask.
            var packed = UInt32() ^ 188u;
            var opWord = UInt32() ^ 55u;
            var format = (int)Bits(packed, 1, 2);
            var opcode = (int)Bits(opWord, 1, 11);
            var a = (int)Bits(packed, 3, 11);
            int b, c;
            InstructionKind type;
            switch (format)
            {
                case 0:
                    type = InstructionKind.ABC;
                    b = (int)Bits(packed, 12, 20);
                    c = (int)Bits(packed, 21, 29);
                    break;
                case 1:
                    type = InstructionKind.ABx;
                    b = (int)Bits(opWord, 12, 33);
                    c = 0;
                    break;
                case 2:
                    type = InstructionKind.AsBx;
                    b = (int)Bits(opWord, 12, 32) - 1_048_575;
                    c = 0;
                    break;
                case 3:
                    type = InstructionKind.AsBxC;
                    b = (int)Bits(opWord, 12, 32) - 1_048_575;
                    c = (int)Bits(packed, 21, 29);
                    break;
                default:
                    throw new InvalidDataException("invalid 0.6.0 instruction format");
            }

            var fields = new Dictionary<int, int>
            {
                [137] = opcode,
                [140] = a,
            };
            if (format is 0 or 1 or 2 or 3) fields[246] = b;
            if (format is 0 or 3) fields[12] = c;
            return new Instruction
            {
                PC = pc,
                Type = type,
                Enum = opcode,
                A = a,
                B = b,
                C = c,
                Fields = fields,
            };
        }

        private Constant ReadConstant()
        {
            var tag = Byte();
            switch (tag)
            {
                case 0:
                    return new Constant { Type = ConstantKind.Boolean, Data = Byte() != 0 };
                case 2:
                    Span<byte> raw = stackalloc byte[8];
                    for (var i = 0; i < raw.Length; i++) raw[i] = Byte();
                    var bits = BinaryPrimitives.ReadInt64LittleEndian(raw);
                    return new Constant { Type = ConstantKind.Number, Data = BitConverter.Int64BitsToDouble(bits) };
                case 1:
                    if (Byte() == 1)
                        return new Constant { Type = ConstantKind.String, Data = null, Tampered = true };
                    var length = UInt32();
                    if (length > MaxStringBytes - _stringBytes || length > int.MaxValue || length > _data.Length - Position)
                        throw new InvalidDataException("invalid or excessive 0.6.0 string length");
                    _stringBytes += (int)length;
                    var bytes = new byte[(int)length];
                    for (var i = 0; i < bytes.Length; i++) bytes[i] = Byte();
                    return new Constant { Type = ConstantKind.String, Data = Encoding.Latin1.GetString(bytes) };
                default:
                    throw new InvalidDataException($"unsupported 0.6.0 constant tag {tag}");
            }
        }

        private static uint Bits(uint value, int start, int end)
        {
            if (start is < 1 or > 32 || end < start || end > 33)
                throw new ArgumentOutOfRangeException(nameof(start));
            var shift = start - 1;
            var width = Math.Min(end - start + 1, 32 - shift);
            var mask = width == 32 ? uint.MaxValue : (1u << width) - 1u;
            return (value >> shift) & mask;
        }
    }

    /// <summary>
    /// Constants-first variant observed in sample 1da35ba0c49d7382. Its stream
    /// order and opcode/A-word masks differ from build-B; do not merge these
    /// assumptions into the other reader without a matching wrapper signature.
    /// </summary>
    private sealed class ConstantsFirstReader
    {
        private readonly byte[] _data;
        private readonly byte _key;
        private int _items;
        private int _stringBytes;

        public ConstantsFirstReader(byte[] data, byte key) => (_data, _key) = (data, key);
        public int Position { get; private set; }

        private byte Byte()
        {
            if (Position >= _data.Length) throw new InvalidDataException("truncated constants-first 0.6.0 stream");
            return (byte)(_data[Position++] ^ _key);
        }

        private uint UInt32()
        {
            Span<byte> b = stackalloc byte[4];
            for (var i = 0; i < b.Length; i++) b[i] = Byte();
            return BinaryPrimitives.ReadUInt32LittleEndian(b);
        }

        private int Count(string what, int minimumBytes = 0)
        {
            var value = UInt32();
            if (value > MaxItems - _items || value > int.MaxValue)
                throw new InvalidDataException($"invalid or excessive constants-first 0.6.0 {what} count");
            if (minimumBytes > 0 && value > (uint)((_data.Length - Position) / minimumBytes))
                throw new InvalidDataException($"constants-first 0.6.0 {what} count exceeds remaining bytes");
            _items += (int)value;
            return (int)value;
        }

        public Proto ReadProto(int depth)
        {
            if (depth > MaxDepth) throw new InvalidDataException("constants-first 0.6.0 proto nesting is too deep");
            var proto = new Proto();

            var constantCount = Count("constant", minimumBytes: 1);
            for (var i = 0; i < constantCount; i++) proto.Constants.Add(ReadConstant());

            proto.ParamCount = Byte();
            var instructionCount = Count("instruction", minimumBytes: 8);
            for (var pc = 0; pc < instructionCount; pc++)
                proto.Instructions.Add(ReadInstruction(pc));

            var childCount = Count("child", minimumBytes: 1);
            for (var i = 0; i < childCount; i++) proto.Children.Add(ReadProto(depth + 1));
            return proto;
        }

        private Constant ReadConstant()
        {
            var tag = Byte();
            switch (tag)
            {
                case 3:
                    return new Constant { Type = ConstantKind.Boolean, Data = Byte() != 0 };
                case 2:
                    Span<byte> raw = stackalloc byte[8];
                    for (var i = 0; i < raw.Length; i++) raw[i] = Byte();
                    return new Constant
                    {
                        Type = ConstantKind.Number,
                        Data = BitConverter.Int64BitsToDouble(BinaryPrimitives.ReadInt64LittleEndian(raw)),
                    };
                case 0:
                    if (Byte() == 1)
                        return new Constant { Type = ConstantKind.String, Data = null, Tampered = true };
                    var length = UInt32();
                    if (length > MaxStringBytes - _stringBytes || length > int.MaxValue || length > _data.Length - Position)
                        throw new InvalidDataException("invalid or excessive constants-first 0.6.0 string length");
                    _stringBytes += (int)length;
                    var bytes = new byte[(int)length];
                    for (var i = 0; i < bytes.Length; i++) bytes[i] = Byte();
                    return new Constant { Type = ConstantKind.String, Data = Encoding.Latin1.GetString(bytes) };
                default:
                    throw new InvalidDataException($"unsupported constants-first 0.6.0 constant tag {tag}");
            }
        }

        private Instruction ReadInstruction(int pc)
        {
            var packed = UInt32() ^ 242u;
            var opWord = UInt32() ^ 195u;
            var format = (int)Bits(packed, 1, 2);
            var opcode = (int)Bits(opWord, 1, 11);
            var a = (int)Bits(packed, 3, 11);
            int b, c;
            InstructionKind type;
            switch (format)
            {
                case 0:
                    type = InstructionKind.ABC;
                    b = (int)Bits(packed, 12, 20);
                    c = (int)Bits(packed, 21, 29);
                    break;
                case 1:
                    type = InstructionKind.ABx;
                    b = (int)Bits(opWord, 12, 33);
                    c = 0;
                    break;
                case 2:
                    type = InstructionKind.AsBx;
                    b = (int)Bits(opWord, 12, 32) - 1_048_575;
                    c = 0;
                    break;
                case 3:
                    type = InstructionKind.AsBxC;
                    b = (int)Bits(opWord, 12, 32) - 1_048_575;
                    c = (int)Bits(packed, 21, 29);
                    break;
                default:
                    throw new InvalidDataException("invalid constants-first 0.6.0 instruction format");
            }

            var fields = new Dictionary<int, int>
            {
                [89] = opcode,
                [71] = a,
                [248] = (int)opWord,
                [62] = b,
            };
            if (format is 0 or 3) fields[21] = c;
            return new Instruction { PC = pc, Type = type, Enum = opcode, A = a, B = b, C = c, Fields = fields };
        }

        private static uint Bits(uint value, int start, int end)
        {
            if (start is < 1 or > 32 || end < start || end > 33)
                throw new ArgumentOutOfRangeException(nameof(start));
            var shift = start - 1;
            var width = Math.Min(end - start + 1, 32 - shift);
            var mask = width == 32 ? uint.MaxValue : (1u << width) - 1u;
            return (value >> shift) & mask;
        }
    }
}
