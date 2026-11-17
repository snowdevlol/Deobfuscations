# 77fuscator 0.6.1 Early Build Deobfuscator

By Arena Deobfuscations
Credit To MooNard

Original project copyright and MIT license: Bytecode1337 (see LICENSE).

A static deobfuscator for scripts obfuscated with **77fuscator** (a Lua 5.1 VM
obfuscator). It takes an obfuscated `.lua` script and reconstructs a **standard
Lua 5.1 binary chunk** (`.luac`) that loads and runs under a stock Lua 5.1
interpreter, intended to recover the original program. Results are experimental and not guaranteed to preserve behavior.

**Older versions:** 0.4.7 source reconstruction is not yet supported. An
experimental, parameterized `BlobReader.ReadLegacyWire` reads the descriptor
layout observed in one 0.4.7 fixture without running its wrapper. It retains
raw instruction flags and encrypted string bytes; it does not infer layout
parameters from a version banner or feed the result into the lift pipeline.
`BlobReader.ResolveLegacyOperands` can model the observed VM's initial operand
lookups and deferred enum XOR when supplied the independently verified signed
bias. It preserves raw records, marks deferred XOR after a sparse instruction
hole as uncertain, and does not classify handlers or execute the program.
Other builds may use different layouts. Dispatch/handler analysis and safe
lowering are still required before this can produce source. To inspect a raw
compressed-blob wrapper, run `deobfuscator input.lua --inspect-legacy-wire`.
It tries the observed wire layout with every section and tag order and reports
all full-consumption hypotheses, not decompiled code or proof of equivalence.
The opt-in inspector limits wrappers to 1 MiB and decoded blobs to 256 KiB;
rejecting a larger input does not imply it is invalid. It cannot be combined
with output or lifting options.

## Usage

```
deobfuscator <input.lua> [-o output.luac] [--strings] [--dump-protos] [--dump-handlers] [--dump-lifted] [--strict]

# Optional readable-source cleanup
deobfuscator <input.lua> -o output.lua --auto-decompile [--decompile-threshold 20000]
```

- `--auto-decompile` — for large/complex 77Fuscator inputs, try the bundled `tools/f77-decompiler.js` and write readable source only if its output passes a text sanity check; on any failure, continue with the normal `.luac` pipeline.
- `--decompiler <path>` — override the Node.js decompiler path.
- `--decompile-threshold <bytes>` — size threshold for the automatic attempt (default 20000; signature markers also trigger it).
- `--strict` — fail without writing output if any lifted instruction is unliftable.
- `-o <file>` — write the recovered stock Lua 5.1 binary chunk.
- `--string-hints <file>` — write a bounded JSON list of possible XOR string
  literals from repeated call-site patterns. These are unverified hypotheses;
  unlike `--strings`, this does not rewrite instructions or constants. The
  file is written only after bytecode emission succeeds.
- `--strings` — experimental, opt-in: decodes structurally matching XOR call
  sites, including ciphertext longer than the cyclic key, empty strings, and
  sites using different key constants. It rewrites only when at least two
  matching sites share a statically visible callee-source register; an isolated
  candidate is left untouched. It replaces only the `CALL` at its existing
  instruction position and retains the setup loads, so it does not compact code
  or retarget jumps. Sites with a branch into the middle of their setup are left
  unchanged. The repeated shape is still not proof of the callee's semantics;
  the Discord bot does not enable this experimental pass. Use `--string-hints`
  for non-destructive hypotheses.
- `--dump-protos` — dump the deserialized blob proto tree.
- `--dump-handlers` — dump the dispatch-tree analysis and per-enum handler
  classification.
- `--dump-lifted` — dump the lifted code (pre-linearization node graph and
  final stock disassembly).

Verification: `bash tests/run-e2e.sh` obfuscates every `tests/t*.lua` with the
original obfuscator CLI, deobfuscates (both modes), runs the results under the
bundled stock `lua5.1.exe`, and diffs stdout against the original script.
`dotnet run --project tests/Regression/Regression.csproj --configuration Release`
runs focused XOR recovery regressions without executing Lua input.

## Pipeline

- **Layer 1 — Peel (`src/Peel/Layers.cs`).** The outer script is either the VM
  script itself or its LZW+base36-compressed form (`ExtraCompression`); both are
  unwrapped and the hex bytecode blob (`77FUS|<HEX>`) is extracted.
- **Layer 2 — XOR key (`src/Lua/XorKey.cs`).** The per-build `PrimaryXorKey` is
  recovered by statically evaluating the `NumberObfuscation`-shaped IIFE that
  produces it (tree-walking evaluator over Loretta syntax), with brute force as
  fallback.
- **Layer 3 — Blob deserialization (`src/Chunk/IR.cs`,
  `src/Chunk/BlobReader.cs`).** Section order (4! permutations) and the
  constant-type tag mapping are per-build random; all combinations are tried and
  the one consuming the blob exactly wins. Produces `Proto` trees with
  instructions `{ PC, Type, Enum, A, B, C, E, F }` where `Enum` is a per-build
  virtual opcode id. A **format v2** variant seen in the wild (prefix-less
  LZW+base36 raw blob, watermark "77fuscator 0.6.1 EARLY BUILD") is supported
  too: its uniform instruction records (descriptor + ULEB enum + four i32 + one
  i16 payload fields under per-build numeric keys), per-build constant-tag
  mappings (including builds that write a Nil tag), and ULEB-length strings are
  derived from each sample's embedded runtime deserializer; the on-disk field
  order (obscured by the flattener) is brute-forced and disambiguated
  semantically after handler classification (including jump targets, register
  operands, and RK constant references). Tied candidates are stored as compact
  descriptions and re-parsed one at a time for semantic scoring, rather than
  retaining every full proto tree. This reduces peak memory at the cost of
  extra parsing; it is not a fixed memory bound. Selection remains heuristic,
  not proof of equivalence. Invalid emitted RK operands are rejected rather
  than encoded as invalid bytecode.

An additional, build-specific 0.6.0 raw-stream reader is enabled for the
layout pinned by `f7c21de3efb1ea73.lua`: instruction-first records, per-word
XOR masks, nested protos, and that build's constant tags. The fixture passes
`--strict`, emits a stock Lua 5.1 chunk, and its output was parsed by `luac5.1`
and decompiled back to syntactically valid source with `unluac`. This does not
establish support for every 0.6.0 build. The sample
`1da35ba0c49d7382.lua` has a separate constants-first layout; its bounded raw
blob parser is pinned by a regression fixture, but its handler roles/fixup
patterns are not yet fully lifted. `--strict` correctly refuses that sample
rather than emit a known-incomplete result. Other unrecognized layouts are
also rejected rather than guessed.
- **Layer 4 — Handler classification (`src/Vm/DispatchTree.cs`,
  `src/Vm/LuaIR.cs`, `src/Vm/HandlerDb.cs`).** The binary-search dispatch tree
  is extracted from the VM script and every handler body is matched against
  structural templates of the obfuscator's `Op*.cs` semantics, recovering the
  per-build instruction field keys, const/register variants, and operand
  permutations (shuffle clones). CFRewriter loop/expression mutations are
  canonicalized back first (`LuaIR`); ambiguous template matches are deferred
  until self-anchoring handlers (e.g. `NewStack`) bind the shared roles, so a
  wrong early guess can't poison the rest.
- **Layer 5 — Lifting (`src/Lift/Lifter.cs`).** Per proto: polymorphic-enum
  resolution (field offsets undone), `GetInstruction` fixup-pattern repair
  (Redirect / RegisterReload / ResetOpcodeData), fake-global name recovery
  (EnhancedSecurity renames the 10 library globals; the anti-tamper block's
  `{[fake]=_G[real]}` constructor gives the mapping back), prologue stripping
  (Prep* + anti-tamper block, delimited by the `LoadNil A=0` / `PrepStackArgs`
  marker), operand decode (every `Serializer.Mutate` inverted to stock Lua 5.1
  operand meaning), then CFG recovery: junk JMP-connector threading,
  reachability, trace-scheduling linearization with safe cond-flag flipping,
  generic/numeric loop-tail placement and deferred shared returns, and sBx
  recomputation. TESTSET is never inverted because its register assignment is
  conditional. Unreferenced child protos (anti-tamper callbacks) are pruned
  and CLOSURE Bx remapped.
- **Layer 6 — Emission (`src/Emit/LuacWriter.cs`).** Standard Lua 5.1 binary
  chunk (ESC"Lua" 0x51, LE, int=4, size_t=8, Instruction=4, number=f64).
  Tampered decoy constants are emitted as nil; debug sections are empty.
- **String recovery (`src/Lift/StringRecovery.cs`, `--strings`).** StringToLocal
  + ConstantEncryption moved literals into `DecryptStringForm(key, enc, L)`
  calls with `plain[j] = enc[j] ^ key[j % L]`. The pass recognizes the lifted
  setup/call shape, checks `L == #key`, and statically evaluates the cyclic XOR.
  Rewriting requires at least two matches with the same statically visible
  callee-source register, while the key may differ at each site. It replaces
  the `CALL` with `LOADK` at the same PC while keeping the argument setup
  instructions, preserving instruction count and branch destinations. Repeated
  call-site shape is not proof that a function is a pure decryptor, so this
  remains an opt-in experimental rewrite.

## Verification

`tests/run-e2e.sh`: 13 test programs (arithmetic/RK, control flow, numeric +
generic for, closures/shared upvalues, varargs, table constructors incl.
SETLIST batches, method calls, multiple returns/tailcalls, string ops, all
comparisons, a mixed stress test, a string-encryption canary test) plus the
`hello`/`benchmark` fixtures — each obfuscated fresh (new randomness every run),
deobfuscated in both modes, run under the bundled stock `lua5.1.exe`, and
diffed against the original's stdout. The `--strings` mode is additionally
verified by checking the canary literal appears as a plaintext constant inside
the `.luac` binary. These are upstream-reported results, not a guarantee for other inputs; the script requires the original Windows tools and paths.

The target Lua build's loader contains a bytecode verifier; the emitted chunks
satisfy it (cond ops followed by JMP, FORLOOP jumps backward, CLOSURE pseudo
instructions, dead `RETURN 0 0` after TAILCALL, proto ends with RETURN,
`is_vararg` ∈ {0,2,3}).

## Known limitations

- Obfuscator-side information loss is unrecoverable: `const % register` computes
  `Const % Const[reg]` (its `OpModB` body is copy-pasted from `OpModBC`), and
  its constant folder mis-folds `%` with negative operands (C semantics). Where
  the obfuscator breaks behavior, output matches the *obfuscated* program.
- `error("msg")` position prefixes (`file:line:`) and all debug info are absent
  (the blob carries none).
- `NEWTABLE` size hints are lost (emitted as 0,0 — semantically inert).
- `SETLIST` with C=0 (table constructors over 25550 elements) is unliftable —
  the Data-slot payload is never serialized into the blob.
- Nested vararg protos get `is_vararg=2`; the legacy `arg` table (NEEDSARG) is
  not reconstructed (never produced by the obfuscator's minify pipeline).
- Genuinely unliftable instructions (none encountered in any test) are
  substituted with verifier-safe NOPs and counted in the lift report.
- `--strings` requires repeated known-shaped call sites but does not verify the
  callee's semantics. It is not enabled by default; do not assume rewritten
  output is equivalent for arbitrary hand-crafted Lua input.

## Leaked 77fuscator 0.6.1 Early Build Source
[Leaked source](https://github.com/dunnerulz/77fuscator-fork)

# Made by @bytecode1337 | @bytecoded1337 on discord
