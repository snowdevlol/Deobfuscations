using System.Text.RegularExpressions;
using deobfuscator.Peel;

namespace deobfuscator.Chunk;

/// <summary>
/// Layer 3: deserialize the XORed bytecode blob into the Proto IR.
///
/// Ground truth: 77main/Bytecode Library/Bytecode/Serializer.cs (writer) and the
/// runtime reader emitted in 77main/Obfuscator/VM Generation/Generator.cs.
///
/// Every blob byte is XORed with the 1-byte PrimaryXorKey. Each chunk (and all
/// nested chunks, in the same per-build shuffled order) consists of 4 real
/// sections: ParameterCount, Constants, Instructions, Functions. The section
/// order and the constant-type tag mapping are per-build random permutations,
/// so both are brute-forced (24 x 24 combos, x 256 keys if layer 2 failed);
/// the winning combination must consume the whole blob exactly.
/// </summary>
public static class BlobReader
{
    public enum Section
    {
        ParameterCount,
        Constants,
        Instructions,
        Functions,
    }

    public sealed class Result
    {
        public required Proto Root;
        public required byte XorKey;
        public required Section[] Order;
        /// <summary>Mapping from ConstantKind (0-3) to written tag byte.</summary>
        public required int[] ConstantMapping;
        /// <summary>How many (key, order, mapping) combos parsed cleanly.</summary>
        public required int CandidateCount;
        public required bool KeyWasBruteForced;
        /// <summary>True when the version-2 uniform-instruction wire format was used.</summary>
        public required bool IsV2;
    }

    private sealed class ParseFail : Exception
    {
        public ParseFail(string what) : base(what) { }
    }

    /// <param name="preferredKeys">
    /// Keys to try first (e.g. recovered by layer 2). Remaining keys 0-255 are
    /// still tried afterwards unless <paramref name="onlyPreferred"/> is set.
    /// </param>
    /// <param name="vmScript">
    /// The VM script (layer-1 output). Only used when no v1 combination parses:
    /// the v2 instruction-record layout is extracted from the script's embedded
    /// runtime deserializer.
    /// </param>
    public static Result Deserialize(byte[] blob, IReadOnlyList<int>? preferredKeys,
        bool onlyPreferred = false, string? vmScript = null)
    {
        var preferred = preferredKeys ?? Array.Empty<int>();
        var keys = onlyPreferred
            ? preferred
            : preferred.Concat(Enumerable.Range(0, 256).Where(k => !preferred.Contains(k)));

        var orders = Permutations(
            new[] { Section.ParameterCount, Section.Constants, Section.Instructions, Section.Functions }).ToList();
        var mappings = Permutations(new[] { 0, 1, 2, 3 }).ToList();

        // Retain compact parse descriptions, not every complete Proto tree.
        // A v2 blob can have 120 cleanly parsed field permutations and each tree
        // may be very large. Keep the first highest-scoring tree only; tied v2
        // trees are re-parsed lazily when the handler scorer needs them.
        var successes = new List<(Candidate Candidate, long Score)>();
        Result? bestResult = null;
        var bestScore = long.MinValue;

        void AddCandidate(Result result, long score, (int Key, bool Is16)[]? fields)
        {
            successes.Add((new Candidate(result.XorKey, result.Order.ToArray(), result.ConstantMapping.ToArray(),
                result.KeyWasBruteForced, result.IsV2, fields?.ToArray()), score));
            // OrderByDescending was stable, so preserve the first candidate on ties.
            if (bestResult == null || score > bestScore)
            {
                bestResult = result;
                bestScore = score;
            }
        }

        var keyList = keys.ToList();
        for (var ki = 0; ki < keyList.Count; ki++)
        {
            // Once a layer-2 key parses cleanly, don't bother brute-forcing the rest.
            if (ki >= preferred.Count && successes.Count > 0)
                break;

            var key = keyList[ki];
            var data = new byte[blob.Length];
            for (var i = 0; i < blob.Length; i++)
                data[i] = (byte)(blob[i] ^ key);

            foreach (var order in orders)
            {
                foreach (var mapping in mappings)
                {
                    try
                    {
                        var reader = new Reader(data, (byte)key);
                        // mapping[type] = tag; invert to tag -> type
                        var typeForTag = new int[4];
                        for (var t = 0; t < 4; t++)
                            typeForTag[mapping[t]] = t;

                        var root = reader.ReadChunk(order, typeForTag, depth: 0);
                        if (reader.Position != data.Length)
                            throw new ParseFail("trailing bytes");

                        var res = new Result
                        {
                            Root = root,
                            XorKey = (byte)key,
                            Order = order,
                            ConstantMapping = mapping,
                            CandidateCount = 0,
                            KeyWasBruteForced = ki >= preferred.Count,
                            IsV2 = false,
                        };
                        AddCandidate(res, Score(root), null);
                    }
                    catch (ParseFail)
                    {
                        // wrong combination
                    }
                }
            }
        }

        // ---- format v2 fallback ------------------------------------------------
        if (successes.Count == 0 && vmScript != null
            && V2Layout.Extract(vmScript) is { } layout)
        {
            // 0.6.1 v2 builds use either three tags (nil omitted) or all four
            // ConstantKinds. Brute-force both layouts because the mappings vary by build.
            // The on-disk order of the 5 payload fields is brute-forced too
            // (the flattener's state machines obscure it in the reader source).
            var v2Mappings = new List<int[]>();
            v2Mappings.AddRange(Permutations(new[]
                { (int)ConstantKind.Boolean, (int)ConstantKind.Number, (int)ConstantKind.String }));
            v2Mappings.AddRange(Permutations(new[]
                { (int)ConstantKind.Nil, (int)ConstantKind.Boolean, (int)ConstantKind.Number, (int)ConstantKind.String }));
            var fieldOrders = Permutations(layout.Fields.ToArray()).ToList();
            for (var ki = 0; ki < keyList.Count; ki++)
            {
                if (ki >= preferred.Count && successes.Count > 0)
                    break;
                var key = keyList[ki];
                var data = new byte[blob.Length];
                for (var i = 0; i < blob.Length; i++)
                    data[i] = (byte)(blob[i] ^ key);

                foreach (var fieldOrder in fieldOrders)
                foreach (var order in orders)
                {
                    foreach (var mapping in v2Mappings)
                    {
                        try
                        {
                            var reader = new Reader(data, (byte)key);
                            // mapping[tag] = ConstantKind, used directly
                            var root = reader.ReadChunkV2(order, mapping, fieldOrder.ToList(), depth: 0);
                            if (reader.Position != data.Length)
                                throw new ParseFail("trailing bytes");
                            AddCandidate(new Result
                            {
                                Root = root,
                                XorKey = (byte)key,
                                Order = order,
                                ConstantMapping = mapping,
                                CandidateCount = 0,
                                KeyWasBruteForced = ki >= preferred.Count,
                                IsV2 = true,
                            }, Score(root), fieldOrder);
                        }
                        catch (ParseFail)
                        {
                            // wrong combination
                        }
                    }
                }
            }
        }

        if (successes.Count == 0)
            throw new InvalidDataException("No (key, section order, constant mapping) combination parsed the blob.");

        bestResult!.CandidateCount = successes.Count;
        Candidates = successes
            .OrderByDescending(s => s.Score)
            .Select(s => (s.Candidate.Key, Order: s.Candidate.Order.ToArray(), Mapping: s.Candidate.Mapping.ToArray(), s.Score))
            .ToList();

        // v2 field orders cannot be distinguished by consumption. Store the
        // tied descriptions and rebuild one tree at a time for semantic scoring.
        var ties = successes.Where(s => s.Score == bestScore).Select(s => s.Candidate).ToList();
        PendingTies = bestResult.IsV2 && ties.Count > 1
            ? new LazyV2Candidates(blob, ties, successes.Count)
            : null;
        return bestResult;
    }

    private sealed record Candidate(byte Key, Section[] Order, int[] Mapping,
        bool KeyWasBruteForced, bool IsV2, (int Key, bool Is16)[]? Fields);

    // Keep the public read-only list interface while rebuilding each candidate
    // independently. In particular, enumerating it for semantic scoring must
    // not hold all candidate trees alive simultaneously.
    private sealed class LazyV2Candidates : IReadOnlyList<Result>
    {
        private readonly byte[] _blob;
        private readonly List<Candidate> _candidates;
        private readonly int _candidateCount;

        public LazyV2Candidates(byte[] blob, List<Candidate> candidates, int candidateCount)
        {
            _blob = (byte[])blob.Clone();
            _candidates = candidates;
            _candidateCount = candidateCount;
        }

        public int Count => _candidates.Count;

        public Result this[int index]
        {
            get
            {
                var candidate = _candidates[index];
                if (!candidate.IsV2 || candidate.Fields == null)
                    throw new InvalidOperationException("expected a v2 candidate");
                var data = new byte[_blob.Length];
                for (var i = 0; i < data.Length; i++) data[i] = (byte)(_blob[i] ^ candidate.Key);
                var reader = new Reader(data, candidate.Key);
                var root = reader.ReadChunkV2(candidate.Order, candidate.Mapping, candidate.Fields.ToList(), depth: 0);
                if (reader.Position != data.Length)
                    throw new InvalidDataException("previously validated v2 candidate no longer parses completely");
                return new Result
                {
                    Root = root, XorKey = candidate.Key, Order = candidate.Order.ToArray(),
                    ConstantMapping = candidate.Mapping.ToArray(), CandidateCount = _candidateCount,
                    KeyWasBruteForced = candidate.KeyWasBruteForced, IsV2 = true,
                };
            }
        }

        public IEnumerator<Result> GetEnumerator()
        {
            for (var i = 0; i < Count; i++) yield return this[i];
        }

        System.Collections.IEnumerator System.Collections.IEnumerable.GetEnumerator() => GetEnumerator();
    }

    /// <summary>
    /// Tied top-scoring candidates from the last Deserialize (v2 field-order
    /// ambiguity), or null when the winner was clear. Candidates are rebuilt
    /// on access, so callers should not retain all of the resulting trees.
    /// </summary>
    public static IReadOnlyList<Result>? PendingTies { get; private set; }

    /// <summary>Re-pick among <see cref="PendingTies"/> using a semantic scorer.</summary>
    public static Result Disambiguate(Func<Proto, long> scorer)
    {
        if (PendingTies is not { Count: > 1 } ties)
            throw new InvalidOperationException("no tied candidates");
        Result? best = null;
        var bestScore = long.MinValue;
        foreach (var candidate in ties)
        {
            var score = scorer(candidate.Root);
            // Preserve stable tie order exactly as the previous OrderByDescending.
            if (best == null || score > bestScore)
            {
                best = candidate;
                bestScore = score;
            }
        }
        PendingTies = null;
        return best!;
    }

    /// <summary>All cleanly-parsing combinations from the last Deserialize call, best score first.</summary>
    public static IReadOnlyList<(byte Key, Section[] Order, int[] Mapping, long Score)> Candidates { get; private set; }
        = Array.Empty<(byte, Section[], int[], long)>();

    /// <summary>
    /// A lossless wire-level representation of the older descriptor format.
    /// It is deliberately separate from Proto: its deferred enum XOR and
    /// constant-reference mask have not yet been lowered to the current IR.
    /// This reader is not evidence that an arbitrary 0.4.7 build uses the same
    /// layout, nor is it a source decompiler.
    /// </summary>
    public sealed class LegacyWireChunk
    {
        public byte ParameterCount;
        public List<LegacyWireConstant> Constants = new();
        public List<LegacyWireInstruction> Instructions = new();
        public List<LegacyWireChunk> Children = new();
    }

    public sealed class LegacyWireConstant
    {
        public ConstantKind Kind;
        public bool Boolean;
        public double Number;
        // The runtime keeps string bytes encrypted in the pool and decodes
        // them only when loading particular instruction fields.
        public byte[]? EncodedString;
    }

    public sealed class LegacyWireInstruction
    {
        public byte Descriptor;
        public bool IsData => (Descriptor & 1) != 0;
        public int Format => (Descriptor >> 1) & 3;
        public int ConstantMask => (Descriptor >> 3) & 7;
        public uint RawEnum, DeferredXorFlag, A;
        public uint? B, C;
    }

    public sealed class LegacyWireResult
    {
        public byte PrimaryKey;
        public ushort EnumXorKey;
        public required LegacyWireChunk Root;
    }

    /// <summary>One wire operand, after the observed VM's constant lookup.</summary>
    public sealed class LegacyResolvedOperand
    {
        /// <summary>The numeric field existed on the wire; a nil lookup can still remove it in Lua.</summary>
        public bool Present;
        /// <summary>The descriptor selects a constant lookup, even when the wire field is absent.</summary>
        public bool FromConstant;
        /// <summary>Original numeric operand after the signed-format bias, before lookup.</summary>
        public long Raw;
        /// <summary>Null for a numeric wire operand; Nil also represents a missing constant-table entry.</summary>
        public ConstantKind? ConstantKind;
        public bool Boolean;
        public double Number;
        /// <summary>Decoded byte string; no text encoding is assumed.</summary>
        public ReadOnlyMemory<byte>? StringBytes;
    }

    public sealed class LegacyResolvedInstruction
    {
        public required LegacyWireInstruction Wire;
        /// <summary>Null for a data slot or when a sparse Lua length makes the deferred XOR uncertain.</summary>
        public uint? Enum;
        public LegacyResolvedOperand? A, B, C;
    }

    public sealed class LegacyResolvedChunk
    {
        public required LegacyWireChunk Wire;
        public List<LegacyResolvedInstruction> Instructions = new();
        public List<LegacyResolvedChunk> Children = new();
    }

    /// <summary>
    /// Materialize the initial instruction operands for the observed legacy VM
    /// layout: descriptor constant lookups, byte-string XOR, signed-format
    /// bias and deferred enum XOR. The bias must be established independently
    /// from the wrapper. The output is not Lua or stock bytecode, does not
    /// classify handlers, and is never used as a successful lift. Lua code is
    /// not executed. Wire objects are retained so raw values are not lost.
    /// </summary>
    public static LegacyResolvedChunk ResolveLegacyOperands(LegacyWireResult wire, long signedBias)
    {
        ArgumentNullException.ThrowIfNull(wire);
        if (wire.Root == null) throw new ArgumentException("missing legacy root", nameof(wire));
        if (signedBias < 0 || signedBias > uint.MaxValue)
            throw new ArgumentOutOfRangeException(nameof(signedBias));
        var seen = new HashSet<LegacyWireChunk>();
        var total = 0;

        LegacyResolvedChunk Resolve(LegacyWireChunk chunk, int depth)
        {
            if (depth > 32 || !seen.Add(chunk))
                throw new InvalidDataException("legacy chunks are nested too deeply or share a chunk");
            if ((long)total + chunk.Instructions.Count + chunk.Constants.Count + chunk.Children.Count > 1_000_000)
                throw new InvalidDataException("too many legacy items");
            total += chunk.Instructions.Count + chunk.Constants.Count + chunk.Children.Count;
            var resolved = new LegacyResolvedChunk { Wire = chunk };
            // Strings are immutable in Lua. Cache one decoded byte sequence per
            // constant instead of copying a large constant for every reference.
            var decodedStrings = new Dictionary<int, byte[]>();
            LegacyResolvedOperand Operand(long? raw, bool constant)
            {
                var operand = new LegacyResolvedOperand { Present = raw.HasValue, FromConstant = constant, Raw = raw ?? 0 };
                if (!raw.HasValue || !constant) return operand;
                // Lua's array entries are one-based, and missing/nil entries
                // resolve to nil; do not fabricate a value or constant index.
                if (raw.Value < 1 || raw.Value > chunk.Constants.Count)
                {
                    operand.ConstantKind = global::deobfuscator.Chunk.ConstantKind.Nil;
                    return operand;
                }
                var value = chunk.Constants[(int)raw.Value - 1];
                operand.ConstantKind = value.Kind;
                switch (value.Kind)
                {
                    case global::deobfuscator.Chunk.ConstantKind.Nil: break;
                    case global::deobfuscator.Chunk.ConstantKind.Boolean: operand.Boolean = value.Boolean; break;
                    case global::deobfuscator.Chunk.ConstantKind.Number: operand.Number = value.Number; break;
                    case global::deobfuscator.Chunk.ConstantKind.String:
                        if (value.EncodedString == null) throw new InvalidDataException("missing encoded legacy string");
                        var index = (int)raw.Value - 1;
                        if (!decodedStrings.TryGetValue(index, out var decoded))
                        {
                            decoded = value.EncodedString.Select(b => (byte)(b ^ wire.PrimaryKey)).ToArray();
                            decodedStrings.Add(index, decoded);
                        }
                        operand.StringBytes = decoded;
                        break;
                    default: throw new InvalidDataException("unknown legacy constant kind");
                }
                return operand;
            }
            // The observed wrapper applies deferred XOR in a 1..#flags loop.
            // A data slot leaves a hole in that Lua table; # is then undefined
            // across implementations, so later deferred enums are uncertain.
            var sawDataHole = false;
            foreach (var ins in chunk.Instructions)
            {
                var item = new LegacyResolvedInstruction { Wire = ins };
                if (ins.IsData) sawDataHole = true;
                else
                {
                    if (!ins.B.HasValue || (ins.Format is 0 or 3) != ins.C.HasValue)
                        throw new InvalidDataException("invalid legacy instruction fields");
                    item.Enum = ins.DeferredXorFlag == 0 || wire.EnumXorKey == 0 ? ins.RawEnum
                        : sawDataHole ? null : ins.RawEnum ^ wire.EnumXorKey;
                    var b = (long)ins.B.Value - (ins.Format is 2 or 3 ? signedBias : 0);
                    item.A = Operand(ins.A, (ins.ConstantMask & 1) != 0);
                    item.B = Operand(b, (ins.ConstantMask & 2) != 0);
                    item.C = Operand(ins.C.HasValue ? (long)ins.C.Value : null, (ins.ConstantMask & 4) != 0);
                }
                resolved.Instructions.Add(item);
            }
            foreach (var child in chunk.Children) resolved.Children.Add(Resolve(child, depth + 1));
            return resolved;
        }
        return Resolve(wire.Root, 0);
    }

    /// <summary>
    /// Read the older wire layout observed in one 0.4.7 sample, with the
    /// bootstrap key, section order and tag mapping supplied by the caller.
    /// This does not infer a layout from a watermark and is not wired into the
    /// lift path. All bytes must be consumed. Input is data only, never executed.
    /// </summary>
    public static LegacyWireResult ReadLegacyWire(byte[] blob, byte bootstrapKey,
        IReadOnlyList<Section> order, IReadOnlyList<ConstantKind> tagToKind)
    {
        ArgumentNullException.ThrowIfNull(blob);
        ArgumentNullException.ThrowIfNull(order);
        ArgumentNullException.ThrowIfNull(tagToKind);
        if (order.Count != 4 || order.Distinct().Count() != 4 ||
            order.Any(section => !Enum.IsDefined(typeof(Section), section)))
            throw new ArgumentException("section order must contain every section once", nameof(order));
        if (tagToKind.Count != 4 || tagToKind.Distinct().Count() != 4 ||
            tagToKind.Any(kind => !Enum.IsDefined(typeof(ConstantKind), kind)))
            throw new ArgumentException("tag mapping must contain every constant kind once", nameof(tagToKind));
        var reader = new LegacyWireReader(blob, bootstrapKey, order.ToArray(), tagToKind.ToArray());
        return reader.Read();
    }

    public sealed class LegacyWireCandidate
    {
        public required byte BootstrapKey;
        public required byte PrimaryKey;
        public required ushort EnumXorKey;
        public required Section[] Order;
        public required ConstantKind[] TagToKind;
        public int Chunks, Instructions, Constants;
    }

    /// <summary>
    /// Enumerate structurally valid hypotheses for the observed legacy layout.
    /// This is an opt-in inspection operation, not format detection or proof
    /// that a candidate matches the VM's semantics. The first u16 is assumed
    /// to encode an 8-bit primary key: its encoded high byte is the bootstrap
    /// XOR key. It tries all section and constant-tag permutations, retaining
    /// only summaries, and bounds input size and per-candidate item counts.
    /// </summary>
    public static IReadOnlyList<LegacyWireCandidate> InspectLegacyWire(byte[] blob)
    {
        ArgumentNullException.ThrowIfNull(blob);
        const int maxBytes = 256 * 1024;
        if (blob.Length < 4 || blob.Length > maxBytes)
            throw new InvalidDataException($"legacy inspection requires a blob of 4..{maxBytes} bytes");
        var bootstrap = blob[1];
        var found = new List<LegacyWireCandidate>();
        foreach (var order in Permutations(Enum.GetValues<Section>()))
        foreach (var mapping in Permutations(Enum.GetValues<ConstantKind>()))
        {
            LegacyWireResult result;
            try { result = ReadLegacyWire(blob, bootstrap, order, mapping); }
            catch (InvalidDataException) { continue; }
            var candidate = new LegacyWireCandidate
            {
                BootstrapKey = bootstrap, PrimaryKey = result.PrimaryKey, EnumXorKey = result.EnumXorKey,
                Order = order, TagToKind = mapping,
            };
            void CountChunks(LegacyWireChunk chunk)
            {
                candidate.Chunks++;
                candidate.Instructions += chunk.Instructions.Count;
                candidate.Constants += chunk.Constants.Count;
                foreach (var child in chunk.Children) CountChunks(child);
            }
            CountChunks(result.Root);
            found.Add(candidate);
        }
        return found;
    }

    private sealed class LegacyWireReader
    {
        private const int MaxDepth = 32;
        private const int MaxItems = 1_000_000;
        private readonly byte[] _blob;
        private readonly byte _bootstrapKey;
        private readonly Section[] _order;
        private readonly ConstantKind[] _tags;
        private int _position;
        private int _items;
        private byte _key;

        public LegacyWireReader(byte[] blob, byte bootstrapKey, Section[] order, ConstantKind[] tags)
            => (_blob, _bootstrapKey, _order, _tags) = (blob, bootstrapKey, order, tags);

        private byte Byte(byte key)
        {
            if (_position >= _blob.Length) throw new InvalidDataException("truncated legacy blob");
            return (byte)(_blob[_position++] ^ key);
        }
        private ushort U16(byte key) => (ushort)(Byte(key) | (Byte(key) << 8));
        private uint U32() => (uint)(Byte(_key) | (Byte(_key) << 8) |
            (Byte(_key) << 16) | (Byte(_key) << 24));

        private int Count()
        {
            var count = U32();
            if (count > _blob.Length - _position || count > MaxItems - _items)
                throw new InvalidDataException("invalid or excessive legacy item count");
            _items += (int)count;
            return (int)count;
        }

        public LegacyWireResult Read()
        {
            var key = U16(_bootstrapKey);
            if (key > byte.MaxValue) throw new InvalidDataException("legacy primary key is not a byte");
            _key = (byte)key;
            var enumKey = U16(_bootstrapKey);
            var root = Chunk(0);
            if (_position != _blob.Length) throw new InvalidDataException("trailing bytes in legacy blob");
            return new LegacyWireResult { PrimaryKey = _key, EnumXorKey = enumKey, Root = root };
        }

        private LegacyWireChunk Chunk(int depth)
        {
            if (depth > MaxDepth) throw new InvalidDataException("legacy chunk nesting too deep");
            var chunk = new LegacyWireChunk();
            foreach (var section in _order)
            {
                switch (section)
                {
                    case Section.ParameterCount:
                        chunk.ParameterCount = Byte(_key);
                        break;
                    case Section.Constants:
                        for (int i = 0, count = Count(); i < count; i++)
                        {
                            var tag = Byte(_key);
                            if (tag >= _tags.Length) throw new InvalidDataException("invalid legacy constant tag");
                            var constant = new LegacyWireConstant { Kind = _tags[tag] };
                            switch (constant.Kind)
                            {
                                case ConstantKind.Nil: break;
                                case ConstantKind.Boolean: constant.Boolean = Byte(_key) != 0; break;
                                case ConstantKind.Number:
                                    var low = U32(); var high = U32();
                                    constant.Number = BitConverter.Int64BitsToDouble(unchecked((long)((ulong)low | ((ulong)high << 32))));
                                    break;
                                case ConstantKind.String:
                                    var length = U32();
                                    if (length > _blob.Length - _position)
                                        throw new InvalidDataException("invalid legacy string length");
                                    constant.EncodedString = _blob.AsSpan(_position, (int)length).ToArray();
                                    _position += (int)length;
                                    break;
                            }
                            chunk.Constants.Add(constant);
                        }
                        break;
                    case Section.Instructions:
                        for (int i = 0, count = Count(); i < count; i++)
                        {
                            var instruction = new LegacyWireInstruction { Descriptor = Byte(_key) };
                            if (!instruction.IsData)
                            {
                                instruction.RawEnum = U32();
                                instruction.DeferredXorFlag = U32();
                                instruction.A = U32();
                                switch (instruction.Format)
                                {
                                    case 0: instruction.B = U16(_key); instruction.C = U16(_key); break;
                                    case 1: case 2: instruction.B = U32(); break;
                                    case 3: instruction.B = U32(); instruction.C = U32(); break;
                                }
                            }
                            chunk.Instructions.Add(instruction);
                        }
                        break;
                    case Section.Functions:
                        for (int i = 0, count = Count(); i < count; i++) chunk.Children.Add(Chunk(depth + 1));
                        break;
                }
            }
            return chunk;
        }
    }

    /// <summary>
    /// Wire-format v2, seen in the wild (watermark "77fuscator 0.6.1 EARLY BUILD",
    /// prefix-less LZW+base36 raw blob). Derived from the variant's own runtime
    /// deserializer embedded in the VM script:
    ///   - every byte is XORed with the primary key (readers XOR on read);
    ///   - chunk sections (this build: Functions -> Instructions -> ParameterCount
    ///     -> Constants; brute-forced like v1);
    ///   - instruction records are UNIFORM (no type branching): descriptor u8
    ///     (bit0 set = data slot, no payload), then enum = ULEB128, then five
    ///     payload fields — four i32 and one i16 — stored under per-build numeric
    ///     instruction-table keys (OP_A/OP_B/OP_C/OP_E/OP_F);
    ///   - constants: i32 count, tags 0=bool(u8) 1=number(f64) 2=string(flag u8;
    ///     1 = tampered crash table, else ULEB128 byte length + XORed bytes);
    ///     no Nil tag in this build;
    ///   - ParameterCount: u16 ^ key (same as v1);
    ///   - Functions: ULEB128 count, recursive, 0-based.
    /// The payload field (key,width) set is recovered from the VM script's
    /// instruction-constructor expression; the on-disk ORDER of the fields is
    /// obscured by the flattener's state machines, so it is brute-forced
    /// (5! = 120 permutations) during parsing.
    /// </summary>
    public sealed class V2Layout
    {
        public required List<(int Key, bool Is16)> Fields;

        /// <summary>
        /// Finds the instruction constructor in the (flattened) runtime
        /// deserializer (`<var>={[kEnum]=<leb>(),[k0]=<i32>()}` plus nearby
        /// `<var>[k]=<reader>()` assignments) and returns the unordered payload
        /// field set. The i16 field is the one whose reader name differs from
        /// the i32 reader used inside the constructor.
        /// </summary>
        public static V2Layout? Extract(string vmScript)
        {
            var ctor = Regex.Match(vmScript,
                @"([A-Za-z_]\w*)\s*=\s*\{\s*\[(\d+)\]\s*=\s*([A-Za-z_]\w*)\(\)\s*,\s*\[(\d+)\]\s*=\s*([A-Za-z_]\w*)\(\)\s*,?\s*\}");
            if (!ctor.Success) return null;
            var tableVar = ctor.Groups[1].Value;
            var i32Reader = ctor.Groups[5].Value;

            var fields = new Dictionary<int, bool> { [int.Parse(ctor.Groups[4].Value)] = false };
            // field assignments may precede or follow the constructor textually
            var from = Math.Max(0, ctor.Index - 300);
            var window = vmScript.Substring(from,
                Math.Min(ctor.Index + ctor.Length + 300, vmScript.Length) - from);
            foreach (Match m in Regex.Matches(window,
                Regex.Escape(tableVar) + @"\s*\[(\d+)\]\s*=\s*([A-Za-z_]\w*)\(\)"))
            {
                var key = int.Parse(m.Groups[1].Value);
                var reader = m.Groups[2].Value;
                if (reader == i32Reader)
                    fields[key] = false;
                else
                    fields[key] = true; // the odd reader out: i16
            }
            return fields.Count == 5
                ? new V2Layout { Fields = fields.Select(kv => (kv.Key, kv.Value)).ToList() }
                : null;
        }
    }

    /// <summary>
    /// Heuristic score used when more than one combination consumes the blob
    /// exactly: prefer parses with more instructions and printable string
    /// constants (a real program), and small parameter counts.
    /// </summary>
    private static long Score(Proto p)
    {
        long score = p.Instructions.Count(i => !i.IsData) * 4L;
        foreach (var c in p.Constants)
        {
            if (c.Type == ConstantKind.String && !c.Tampered && c.Data is string s
                && s.All(ch => ch is >= ' ' and <= '~'))
                score += 20 + s.Length;
            if (c.Type == ConstantKind.Number)
                score += 2;
        }
        if (p.ParamCount > 32)
            score -= 50;
        foreach (var child in p.Children)
            score += Score(child);
        return score;
    }

    private static IEnumerable<T[]> Permutations<T>(T[] items)
    {
        if (items.Length <= 1)
        {
            yield return items;
            yield break;
        }
        for (var i = 0; i < items.Length; i++)
        {
            var rest = items.Where((_, idx) => idx != i).ToArray();
            foreach (var perm in Permutations(rest))
                yield return new[] { items[i] }.Concat(perm).ToArray();
        }
    }

    private sealed class Reader
    {
        private readonly byte[] _data;
        private readonly byte _key;
        public int Position;

        public Reader(byte[] data, byte key)
        {
            _data = data;
            _key = key;
        }

        private int Remaining => _data.Length - Position;

        private byte U8()
        {
            if (Position >= _data.Length) throw new ParseFail("u8 overrun");
            return _data[Position++];
        }

        private ushort U16()
        {
            if (Remaining < 2) throw new ParseFail("u16 overrun");
            var v = (ushort)(_data[Position] | (_data[Position + 1] << 8));
            Position += 2;
            return v;
        }

        private short I16() => unchecked((short)U16());

        private int I32()
        {
            if (Remaining < 4) throw new ParseFail("i32 overrun");
            var v = _data[Position]
                    | (_data[Position + 1] << 8)
                    | (_data[Position + 2] << 16)
                    | (_data[Position + 3] << 24);
            Position += 4;
            return v;
        }

        private double F64()
        {
            if (Remaining < 8) throw new ParseFail("f64 overrun");
            var v = BitConverter.Int64BitsToDouble(
                _data[Position]
                | ((long)_data[Position + 1] << 8)
                | ((long)_data[Position + 2] << 16)
                | ((long)_data[Position + 3] << 24)
                | ((long)_data[Position + 4] << 32)
                | ((long)_data[Position + 5] << 40)
                | ((long)_data[Position + 6] << 48)
                | ((long)_data[Position + 7] << 56));
            Position += 8;
            return v;
        }

        private int U24()
        {
            if (Remaining < 3) throw new ParseFail("u24 overrun");
            var v = _data[Position] | (_data[Position + 1] << 8) | (_data[Position + 2] << 16);
            Position += 3;
            return v;
        }

        private long ULEB128()
        {
            long result = 0;
            var shift = 0;
            for (var i = 0; i < 10; i++)
            {
                var b = U8();
                result |= (long)(b & 0x7F) << shift;
                if ((b & 0x80) == 0)
                    return result;
                shift += 7;
            }
            throw new ParseFail("ULEB128 too long");
        }

        public Proto ReadChunk(Section[] order, int[] typeForTag, int depth)
        {
            if (depth > 32) throw new ParseFail("recursion too deep");

            var proto = new Proto();

            foreach (var section in order)
            {
                switch (section)
                {
                    case Section.ParameterCount:
                        // Written as i16 of (paramCount ^ key); reader XORs again.
                        proto.ParamCount = U16() ^ _key;
                        if (proto.ParamCount > 1024) throw new ParseFail("param count insane");
                        break;

                    case Section.Constants:
                        {
                            var count = I32();
                            if (count < 0 || count > Remaining) throw new ParseFail("constant count insane");
                            for (var i = 0; i < count; i++)
                            {
                                var tag = U8();
                                if (tag > 3) throw new ParseFail("bad constant tag");
                                var constant = new Constant { Type = (ConstantKind)typeForTag[tag] };
                                switch (constant.Type)
                                {
                                    case ConstantKind.Nil:
                                        break;
                                    case ConstantKind.Boolean:
                                        constant.Data = U8() != 0;
                                        break;
                                    case ConstantKind.Number:
                                        constant.Data = F64();
                                        break;
                                    case ConstantKind.String:
                                        {
                                            var flag = U8();
                                            if (flag == 1)
                                            {
                                                constant.Tampered = true;
                                                break;
                                            }
                                            if (flag != 0) throw new ParseFail("bad string flag");
                                            var len = I32();
                                            if (len < 0 || len > Remaining) throw new ParseFail("string length insane");
                                            constant.Data = Layers.Latin1.GetString(_data, Position, len);
                                            Position += len;
                                            break;
                                        }
                                }
                                proto.Constants.Add(constant);
                            }
                            break;
                        }

                    case Section.Instructions:
                        {
                            var count = ULEB128();
                            if (count > Remaining / 4) throw new ParseFail("instruction count insane");
                            for (var i = 0; i < count; i++)
                            {
                                var d = U8();
                                var inst = new Instruction { PC = i };
                                if ((d & 1) != 0)
                                {
                                    inst.IsData = true;
                                    proto.Instructions.Add(inst);
                                    continue;
                                }

                                var type = (d >> 1) & 7;
                                if (type > 3) throw new ParseFail("bad instruction type");
                                inst.Type = (InstructionKind)type;

                                var enumValue = ULEB128();
                                if (enumValue > 4096) throw new ParseFail("enum insane");
                                inst.Enum = (int)enumValue;

                                inst.A = I16();
                                switch (inst.Type)
                                {
                                    case InstructionKind.ABC:
                                        inst.B = U24();
                                        inst.C = U24();
                                        inst.E = I16();
                                        inst.F = I32();
                                        break;
                                    case InstructionKind.ABx:
                                        inst.B = I32();
                                        break;
                                    case InstructionKind.AsBx:
                                        inst.B = I32() - 65536;
                                        break;
                                    case InstructionKind.AsBxC:
                                        inst.B = I32() - 65536;
                                        inst.C = U24();
                                        inst.E = I16();
                                        inst.F = I32();
                                        break;
                                }
                                proto.Instructions.Add(inst);
                            }
                            break;
                        }

                    case Section.Functions:
                        {
                            var count = ULEB128();
                            if (count > Remaining / 8) throw new ParseFail("function count insane");
                            for (var i = 0; i < count; i++)
                                proto.Children.Add(ReadChunk(order, typeForTag, depth + 1));
                            break;
                        }
                }
            }

            return proto;
        }

        /// <summary>
        /// Format v2 chunk reader (see <see cref="V2Layout"/>). mapping[tag] =
        /// ConstantKind for three- or four-tag builds; string constants carry a
        /// flag byte (1 = tampered decoy, else ULEB128 length + bytes).
        /// </summary>
        public Proto ReadChunkV2(Section[] order, int[] tagToKind, List<(int Key, bool Is16)> fieldOrder, int depth)
        {
            if (depth > 32) throw new ParseFail("recursion too deep");

            var proto = new Proto();

            foreach (var section in order)
            {
                switch (section)
                {
                    case Section.ParameterCount:
                        proto.ParamCount = U16() ^ _key;
                        if (proto.ParamCount > 1024) throw new ParseFail("param count insane");
                        break;

                    case Section.Constants:
                        {
                            var count = I32();
                            if (count < 0 || count > Remaining) throw new ParseFail("constant count insane");
                            for (var i = 0; i < count; i++)
                            {
                                var tag = U8();
                                if (tag >= tagToKind.Length) throw new ParseFail("bad constant tag");
                                var constant = new Constant { Type = (ConstantKind)tagToKind[tag] };
                                switch (constant.Type)
                                {
                                    case ConstantKind.Nil:
                                        break;
                                    case ConstantKind.Boolean:
                                        constant.Data = U8() != 0;
                                        break;
                                    case ConstantKind.Number:
                                        constant.Data = F64();
                                        break;
                                    case ConstantKind.String:
                                        {
                                            var flag = U8();
                                            if (flag == 1)
                                            {
                                                constant.Tampered = true;
                                                break;
                                            }
                                            if (flag != 0) throw new ParseFail("bad string flag");
                                            var len = ULEB128();
                                            if (len > Remaining) throw new ParseFail("string length insane");
                                            constant.Data = Layers.Latin1.GetString(_data, Position, (int)len);
                                            Position += (int)len;
                                            break;
                                        }
                                    default:
                                        throw new ParseFail("nil tag in v2 blob");
                                }
                                proto.Constants.Add(constant);
                            }
                            break;
                        }

                    case Section.Instructions:
                        {
                            var count = ULEB128();
                            if (count > Remaining / 8) throw new ParseFail("instruction count insane");
                            for (var i = 0; i < count; i++)
                            {
                                var d = U8();
                                var inst = new Instruction { PC = i, Type = InstructionKind.ABC };
                                if ((d & 1) != 0)
                                {
                                    inst.IsData = true;
                                    proto.Instructions.Add(inst);
                                    continue;
                                }

                                var enumValue = ULEB128();
                                if (enumValue > 4096) throw new ParseFail("enum insane");
                                inst.Enum = (int)enumValue;
                                inst.Fields = new Dictionary<int, int>(fieldOrder.Count);
                                foreach (var (fieldKey, is16) in fieldOrder)
                                    inst.Fields[fieldKey] = is16 ? I16() : I32();
                                proto.Instructions.Add(inst);
                            }
                            break;
                        }

                    case Section.Functions:
                        {
                            var count = ULEB128();
                            if (count > Remaining / 8) throw new ParseFail("function count insane");
                            for (var i = 0; i < count; i++)
                                proto.Children.Add(ReadChunkV2(order, tagToKind, fieldOrder, depth + 1));
                            break;
                        }
                }
            }

            return proto;
        }
    }
}
