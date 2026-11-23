# Arena Deobfuscations — Hercules

**Copyright © 2026 Arena Deobfuscations** for the bot integration, adapter, branding, tests, and documentation in this repository.

Hercules is processed with a static Python deobfuscator. The bot never executes the submitted Lua or the recovered output.

## Bot commands

- `.hec` — run the Hercules deobfuscator directly.
- `.deobf` — detect supported Hercules payloads automatically.

## Supported formats

The bundled decoder recognizes certain Hercules **1.6.x, 2.0.0, and 2.0.1** VirtualMachine and Lua 5.4 BytecodeEncoder payloads. Recognition or extraction is not proof of correct reconstruction. The VM path never publishes `SUCCESS` or verified source: even simple bytecode cannot establish the wrapper’s opcode dispatch. It returns a static partial report or an unsupported/reconstruction error instead. For partial results the bot attaches an unverified `.candidate.txt` when an entry candidate can be reconstructed; otherwise it attaches `.constants.txt`. When the bundled decompiler can process an entry candidate, `.hec` and `.deobf` additionally attach a `.readable-candidate.txt` without replacing the raw candidate. On failure only the raw candidate remains; constants are never converted into source. Neither is a verified original program. This deliberately changes the previous behavior, which could publish syntactically valid but incorrect source. BytecodeEncoder embedded-source extraction remains available, but the source field and wrapper execution are not independently verified for arbitrary inputs; structural reconstruction of Lua 5.4 bytecode without embedded source is not yet verified.

## Static VM reconstruction and diagnostics

The VM analyzer retains every decoded instruction and prototype, constructs per-prototype control-flow edges, and recognizes closure-capture and extended `SETLIST` data records. A bounded generator reconstructs acyclic candidates and cyclic control flow using a program-counter dispatcher, with must-defined register data flow. Supported nested prototypes can be connected through mutable shared upvalue cells; `CLOSE` separates later register reuse. Register and upvalue names are synthetic; isolated candidates with upvalues require the stated capture bindings. Candidates in a partial report are **comments, not a connected executable program**.

The report includes instruction and opcode coverage, reconstructed candidate counts, branches and back edges, unresolved constants, AST/codegen status, and wire-format inferences. Structured opcode statistics distinguish all wire records, reachable executable records, non-executable data records, and records translated in isolated candidates; `candidate_handler` does not mean every operand pattern or VM variant is supported. Unknown register values are not replaced by `nil` or `false`. The parser rejects truncated children, unknown record layouts, excessive counts and trailing bytes; the historical off-by-one constant-count recovery is explicitly flagged as an inference. Report text is capped and explicitly marks any truncation; `--mode disassembly` remains available for inspecting decoded records.

VM opcode names, control flow, and translated counts in reports are model assumptions, not verified dispatch mappings. Watermarks and payload shape do not prove a VM identity; a randomized or altered dispatch can interpret the same records differently. Disassembly explicitly labels opcode names unverified. Arithmetic, tables, calls, comparisons, `CONCAT`, numeric/generic loops, `CLOSURE`, `CLOSE` and upvalue cells can be represented in isolated **candidates**, but these are not certified for arbitrary VM/runtime variants. The `CONCAT` candidate follows the observed Hercules VM profile: left-to-right conversion using the wrapper's captured `type`, `tostring` and `string.format` bindings, rather than Lua's native right-associative concatenation. Loop candidates similarly require the VM wrapper's conversion and absolute-value bindings. These external bindings are identified in the report.

Candidate-only support includes fixed-count `VARARG` and adjacent single-entry chains that begin with open `VARARG` or a fixed-argument `CALL` with open results, followed by open-argument calls and ending in a fixed-result call, tail call or return. The candidate `VARARG` profile copies B values when B > 0, following the published Hercules v2 VM; it is not the Lua 5.1 bytecode B-minus-one convention, and is not proven for every Hercules version or wrapper. `Chunk` does not preserve an is-vararg flag. The generated function therefore accepts extra arguments even for a prototype originally declared non-vararg. Both the profile and call-stack/debug/environment differences prevent these candidates from being certified source. Other open-count forms, open `SETLIST`, unresolved wire references, empty-string constants with wrapper-dependent semantics, and some closure/register cases remain unsupported. Lua 5.4 bytecode semantics and runtime-dependent debug/environment behavior are not generally reconstructed. Candidate source cannot be treated as a complete executable program even when its opcode counts are high.

For partial VM or Lua 5.4 structural analysis, the CLI writes the report to the requested output path and exits nonzero with `PARTIAL_SUCCESS`, `UNSUPPORTED_OPCODE`, or `RECONSTRUCTION_ERROR`; parse failures report `PARSE_ERROR`. Use a `.txt` output filename for a partial report. For partial results the bot attaches an explicitly unverified `.candidate.txt` where available, otherwise a `.constants.txt` list and, if available, a separate isolated-candidates diagnostic. Neither is verified Lua. Explicit adapter `--partial-report` remains available for diagnostics. The legacy v1/v2 generator APIs remain in the project for explicit analysis, but they must not be treated as semantically verified output.

### Wrapper-specific semantics and Luau target

`LEN`, `NOT`, and `POW` are not inferred from the opcode number alone: the default VM candidate generator rejects them unless a caller explicitly requests `native_len_not_pow=True` based on independently verified wrapper behavior. That flag is for controlled candidate tests; it does not certify the whole program. The pinned v1.6.2 wrapper does not dispatch these opcodes. `reports/0122-investigation.md` explains this and the zero-based constant evidence; `reports/0122-static-trace.json` inventories every decoded prototype, constant reference, closure capture, and upvalue access. Generate a fresh inventory with `python3 Hercules/tools/trace_vm.py input.lua trace.json`. It does not execute input.

`DiscordBot` callers can request an additional **syntax-only** Luau check with `runTool(..., {herculesRequireLuau: true})`; the regular Lua target remains unchanged. This option does not claim Roblox compatibility or behavioral equivalence. Diagnostics report syntax validation and cleaning as not evaluated/not performed when appropriate. A semantics-aware cleaner and Clean/Readable/Debug Luau output modes are **not implemented**; reports must not be presented as final Luau programs.

`reports/corpus-semantics.json` records the conservative result after rejecting unverified native operator semantics. Compared with `corpus-current.json`, candidate counts decreased for `Maximum/00116618f12e8230` (1769→1428), `Medium/000c87ab6b8e4047` (653→625), and `Minimum/00ab3fe56cfe11d8` (1087→923); other counts did not change. These decreases are deliberate fail-closed behavior, not lost input or proof of source recovery.

### Optional readable candidate preview

For a compact **unverified entry-point candidate** where the root and its nested closures can all be translated, run `python3 Hercules/tools/readable_preview.py original.lua preview.candidate.txt`. Linear dispatcher blocks are fused while retaining control-flow joins and loops; acyclic graphs with backward-address jumps are recognized without mistaking them for loops. Empty wire strings remain an explicitly injected `__herc_ambiguous_empty` parameter, never a guessed value. The resulting factory is not called; synthetic register names (`Arena1`, `Arena2`, etc.) are collision-checked against decoded globals and are not claimed to be original names. Where instruction order and liveness permit, global/field calls and method names are reconstructed from decoded operands (including `object:Method(...)`); unsafe cases retain explicit registers. VM bindings and unresolved semantics mean this is not verified source and must not be executed against unknown input. The exporter refuses unresolved constant indexes or unsupported root/child operations. The bot uses this candidate for partial VM results when available, falling back to constants otherwise. The readability pass works from decoded instruction metadata: it can combine global/member lookups, lift selected calls and safe register-copy arguments, fold fresh literal-only tables, remove proven-dead literal writes, and omit unobservable open-result register mirrors. Bounded CFG liveness and conservative open-cell analysis guard these changes. Proven single-entry open-result chains have conservative read/write summaries; unknown chains, effects or exhausted budgets prevent the rewrite. Zero-capture closures avoid unnecessary cell wrappers. Validated single-header cycles with terminal exits can be structured into explicit loops and branches; unsupported or complex cycles retain the dispatcher. No potentially effectful loops are removed. It does not infer API names or promote candidates to verified source.

For a decoded VM, `python3 Hercules/tools/candidate_source.py original.lua preview.candidate.txt` writes **uncommented isolated function candidates** for manual inspection. When the bot falls back to constants, it may additionally attach these isolated candidates as `.isolated-candidates.txt`. They are not a reconstructed program and not a verified executable; the constants file remains separate. Prototypes with unresolved values are omitted and listed; generated names and supplied upvalue/VM bindings are synthetic. The factories are not called during export. Do not execute previews of unknown code. The generated file can be syntax-checked but syntax validation is not semantic proof.

A bounded dispatcher fallback prevents exponential expansion of acyclic control-flow joins. On the pinned 0122 sample it adds an isolated candidate for `main.P11.P3` (24→25 candidates and 666→809 candidate records); four prototypes still fail because of unresolved constants. `corpus-join-fallback.json` records the corresponding 15-sample static comparison. These counts do not measure recovered source equivalence.

## Input pipeline and failure categories

An attachment or HTTPS URL is downloaded into a private temporary file. `.deobf` detects the family before calling the same Hercules adapter used by `.hec`. The adapter searches for a VM wrapper first and BytecodeEncoder second, decodes and parses without executing Lua, then writes either extracted embedded source or a separately named, header-checked `.candidate.txt` or `.constants.txt`. The bot labels the attachment as partial, never original source, including on `.deobf`. A failed decode sends a message without an attachment. Fixed adapter error codes distinguish report input, unrecognized format, watermark without a supported payload, malformed VM, malformed BytecodeEncoder, truncation, and internal failures without exposing raw source. A watermark without a known payload can indicate a source-only preset such as `--light` **or** an unsupported wrapper; the watermark alone cannot establish which.

The parser retains both the declared constant count and the entries actually decoded. Its compatibility mode can infer one missing final constant only when the ordinary parse fails; the warning is not proof of the wire layout. Out-of-range references are recorded with their PC and are never clamped or filled with a fabricated value, and they prevent certified VM success. `deserialize(data, strict=True)` disables the historical inference and rejects unresolved indexes outright. These policies preserve partial diagnostics rather than claiming that the missing entry is nil. A truncated or malformed stream may be intrinsically ambiguous with an inferred historical boundary; any such inference remains unverified.

For the pinned `0122f99ff444ae05.lua`, static analysis recognizes a VM and yields `PARTIAL_SUCCESS`, not a complete executable. Four inferred-boundary warnings are emitted; `main:920` refers to index 188 outside the 188 decoded constants (valid zero-based indexes 0–187). This observation does not identify a missing constant or prove the historical boundary rule for the sample. A report containing these facts is diagnostic evidence, not a replacement input.

## Tests

```sh
python3 -m unittest discover -s Hercules/tests -v
# Optional isolated synthetic semantic tests, with locally installed runtimes:
HERCULES_TEST_LUA51=/path/to/lua5.1 HERCULES_TEST_LUA54=/path/to/lua5.4 \
  python3 -m unittest discover -s Hercules/tests -v
# Optional static-only regression of the pinned sample; never executed:
HERCULES_0122_SAMPLE=/path/to/0122f99ff444ae05.lua python3 -m unittest discover -s Hercules/tests -v
# Optional pinned public corpus and candidate syntax checks (luac -p only):
HERCULES_CORPUS=/path/to/corpus HERCULES_TEST_LUAC51=/path/to/luac5.1 \
  python3 -m unittest discover -s Hercules/tests -v
# Optional bot pipeline test with the same local corpus:
cd DiscordBot && HERCULES_CORPUS=/path/to/corpus node --test test/hercules.test.js
```

`Hercules/tools/corpus_report.py /path/to/corpus /path/to/report.json` produces per-sample SHA-256, candidate counts, reachable and untranslated reachable records, data records, opcodes without candidate handlers and per-prototype failure reasons. `Hercules/reports/corpus-before.json`, `corpus-loops.json`, `corpus-closures.json`, `corpus-open-calls.json`, `corpus-final.json`, and the newer `corpus-current.json` record the 15 locally analyzed public samples, individually pinned by SHA-256; the public repository revision was `6fe426e556401fe204e704f3d424f0cdc90232dc`. The before/final reports are preserved; the newer current report adds coverage intersections and failure reasons. Translated totals count candidate wire records, including data and unreachable records where present, so they must not be equated with translated reachable instructions. Zero opcodes without a handler does not mean every reachable instruction is translated. In the preserved `corpus-current.json`, five samples have no untranslated reachable records; in the newer `corpus-join-fallback.json`, three do. All 15 remain `PARTIAL_SUCCESS`; reaching every handler does not certify semantics.

The static scan found 22 wire warnings and 23 unresolved constant references across the 15 samples; every unresolved reference indexes exactly one past the currently parsed constant table. These observations do not identify the missing values. The published v2 serializer and VM reader are useful comparison material, not proof of the v1.6.2 sample wrappers' interpretation. In particular nil, false, zero, empty strings and missing references remain distinct; no unresolved reference is fabricated as nil. From `corpus-open-calls.json` to the preserved `corpus-final.json`, `Maximum/012aba7abd587771.lua` fell from 890 to 588 translated candidate records because empty-string constants can represent nil in some wrappers and are conservatively rejected; the other 14 counts were unchanged. `corpus-current.json` has no count regressions or gains relative to `corpus-final.json`; none of these 15 samples contains VARARG records.

The corpus test only reads the samples and runs static analysis, never the Lua. It reports counts of partial reports and validated source files; syntax validation is not a semantic-equivalence proof. The public repository contains many samples, and testing a subset is not evidence of support for every file.

The bundled VM adapter regression checks that `sample_calculator_maximum.lua` yields a partial report rather than a false-success Lua file. The older output discarded a decoder and generated functions with unbound arguments.

**Known limitation:** source-only presets such as `--light` and `-vr -se -cf` do not contain a VM/BytecodeEncoder payload and are not decoded by this engine. Hercules versions or payload formats outside the listed variants may also be unsupported.

## Runtime

Python 3.10+ with no third-party Python dependencies. The Docker image bundles the Python adapter and the Lua 5.4 syntax checker.

## License

The included Hercules deobfuscator distribution is provided with its Apache License 2.0 text in [LICENSE](LICENSE), which is retained. Arena-specific bot integration and other additions are identified above.


## Hercules Toolkit الموحد

أضيف إلى هذا المجلد Decompiler JavaScript المرجعي داخل `decompiler/`، مع الحفاظ على `decompiler/lib/lua-core.js`. الأداة لا تشغّل Lua أو Luau؛ كل المراحل تحليل ساكن فقط.

### التشغيل في Termux

```sh
pkg update -y && pkg install nodejs python unzip -y
node Hercules/toolkit.js input.lua -o output.lua -r
```

الخط الكامل هو: Hercules Deobfuscation الحالي ثم Decompiler. إذا فشلت مرحلة Decompiler يحتفظ الـ Toolkit بناتج المرحلة السابقة ويظهر التحذير في التقرير.

```sh
node Hercules/toolkit.js input.lua                 # full pipeline
node Hercules/toolkit.js input.lua --deobf-only    # deobfuscation فقط
node Hercules/toolkit.js input.lua --decomp-only   # decompiler فقط
node Hercules/toolkit.js decompiler/samples/ -o restored/ -r  # مجلد كامل
```

الخيارات المتاحة: `-o` أو `--out`، و`-r` أو `--report`، و`--keep-tamper`، و`--prefix Arena,Reg,Register`، و`--no-rename`، و`--empty nil|str`، و`--indent 2|tab`.

### مخرجات المقارنة

العينات المرجعية موجودة في `decompiler/samples/`، والمخرجات المتوقعة في `decompiler/examples/`. لتجربتها:

```sh
node Hercules/toolkit.js Hercules/decompiler/samples/sample1.lua -o /tmp/sample1.restored.lua -r --decomp-only
node Hercules/toolkit.js Hercules/decompiler/samples/sample2.lua -o /tmp/sample2.restored.lua -r --decomp-only
```

لا تعتبر المخرجات مطابقة حرفيًا للأصل، وقد تبقى state-machine في الحالات التي لا يمكن إثبات تحويلها بأمان. راجع التقرير قبل استخدام أي كود.

For connected closure candidates, a closure can now capture its own destination
register even when that register was not previously defined (the recursive-local
shape). The generated cell accessors defer the read until after the assignment;
other uninitialized captures are still rejected. Fixed synthetic tests exercise
self-identity and existing shared/closed upvalue behavior. This affects isolated
candidates only and does not promote VM output to verified source.

## Experimental V1.7 sanitized-wrapper wire inspector

`python3 Hercules/tools/inspect_v17.py input.lua` prints a JSON **wire candidate
for inspection**, not decompiled Lua. This independent tool recognizes only the
byte-exact sanitized wrapper from
[`HanzieUWU/Lua-obfuscator-sanitized-outputs` at commit `53162295ef3377f287bdeb55a8bcab6ba4f7c22b`](https://github.com/HanzieUWU/Lua-obfuscator-sanitized-outputs/tree/53162295ef3377f287bdeb55a8bcab6ba4f7c22b)
(file `Hercules V1.7`, blob `f70d6dc9acaa4cc9c9b3c7c6b0243f3d53fb7c7a`,
SHA-256 `26b7e32ebf3c0c506dc6544ff33ac9f30d829389356f9790e1ead39ddbdf128a`).
The public file is renamed/edited, not verified to work by its author, and is
not bundled here. Payload and alphabet string bytes may change, but all other
wrapper bytes must match a fixed SHA-256; whitespace, renamed variables,
dispatch changes and other VMs are rejected. Wrapper and payload are not
executed. This does not support all V1.7 variants or arbitrary randomized VMs.

For that exact sample the static decoder yields 246 wire bytes, one prototype,
six interpreted constants and 12 numerical opcode records. It follows the
observed newline-separated, per-file alphabet and uses the existing strict wire
reader. The output intentionally contains raw opcode numbers rather than names:
a randomized dispatch can assign different meanings to the same number. Neither
those numbers nor a parsed candidate establish runtime behavior, authenticity,
reachability or original source. The strict reader applies the existing wire
layout and operand-reference assumptions; this interpretation may reject valid
variants or differ from the edited runtime. `MAX_INPUT` is 512 KiB, encoded
payload 256 KiB and JSON output 4 MiB; these are not an OS sandbox. Unsupported
inputs produce no JSON. This inspector is not connected to the bot.

Reproduce the hash-pinned external regression after obtaining the file:

```sh
HERCULES_V17_SAMPLE=/path/to/Hercules-V1.7.lua python3 -m unittest discover -s Hercules/tests -p test_v17_inspect.py -v
```

Synthetic tests randomize the encoding alphabet and supply unknown numeric
opcodes; changing the VM dispatch is rejected rather than guessed. These tests
do not validate a random opcode mapping or decompile protected scripts.
