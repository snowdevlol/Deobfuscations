# Luast v1.1.3 Level 2: investigation and stage gates

This is a static research path, **not** a Level 2 decompiler. It neither executes
an input nor invokes the Hercules engine. `analyze_v113.py` accepts a bounded
UTF-8 input and emits a JSON report, not reconstructed code. A diagnostic exit
code 0 means a recognized Level 1 result; exit code 3 means incomplete
analysis, and exit code 1 means an unrecognized or invalid input. No exit code
implies that Level 2 was decompiled. The existing source-only bot protocol stays
`LUAST_V1:ERROR=PARTIAL`, with no artifact for this Level 2 result.

```sh
python3 Luast/deobfuscator/analyze_v113.py path/to/sample.lua
python3 -m unittest discover -s Luast/deobfuscator/tests -p 'test_research.py'
python3 -m unittest discover -s Luast/deobfuscator/tests -p 'test_level2_material.py'
python3 -m unittest discover -s Luast/deobfuscator/tests -p 'test_scheduler_chain.py'
```

## Scope and architecture

The current `pipeline.py` parses an input and attempts `recover_level1`; if that
does not match, it attempts known Level 2 layout extractors. **There is no
proved Level 1 decode prerequisite for Level 2**: they are alternative
recognized forms, not a demonstrated two-step cipher. The research report
therefore records Level 1 as `not_applicable` for a recognized Level 2 layout.
Level 1 processing itself is unchanged. This opt-in API accepts only the
v1.1.3 banner; it explicitly refuses 1.1.2 and all other versions rather than
assuming their compatibility. A banner is a hint, not authentication.

`Hercules/deobfuscator` is an independent Hercules 1.6.x/2.x engine. No
compatible Luast bytecode format or opcode mapping has been established; the
Luast scheduler arrays are **not** fed to its deserializer/decompiler.

## Observed format, not a general specification

For the recognized v1.1.3 variants, `level2.py` statically parses the wrapper's
constant pool and supported shuffle operations, locates a custom Base85
alphabet and three encoded pool strings, and decodes bounded little-endian
32-bit Base85 groups. The observed intermediate scheduler consists of N
15-byte records, N four-byte entries, and N-1 little-endian u16 dependency
links. Static inspection of the wrapper shows the 15-byte record is:
`operation_start:u16, operation_count:u8, dependency_start:u16,
dependency_count:u8, seed:u32, mix:u32, rotation:u8` (little-endian). Older
`StateRecord` fields `state`, `instruction_start`, and `instruction_count`
are preserved for API compatibility but mean operation start, dependency start,
and dependency count respectively. The previously ignored operation-count byte
is now retained and checked: this known profile requires one operation per
record. Entry opcodes 2 and 3 are scheduler operations, not Luau instructions.
`validate_metadata` checks references, array lengths and uniqueness, then
re-parses and compares this narrow profile; it does not independently prove
Base85 decoding, VM semantics, or post-entry pool mutations. The parser is
bounded but this profile can reject genuine other variants.

`scheduler_chain.py` verifies whether the decoded dependency graph is a single
linear chain. On the supplied files the chains contain 671 records (root 573,
terminal 494) and 408 records (root 319, terminal 205), respectively. In both
wrappers the literal root is also present in adjacent queue-initialization
statements. This is a lexical correspondence, not proof the wrapper executes or
that its queue is not mutated. It reduces scheduler ordering ambiguity but does
not recover VM keys. The same module can calculate the one-group shuffle
permutation if the caller independently supplies the two 32-bit key words and
the per-step encrypted words; it rejects unsupported opcodes, malformed graphs,
duplicates, and missing key material. A literal-table extractor supplies only a
syntactic hint for the word array, not proof of dataflow. Synthetic tests compare
the permutation against independent trusted Lua arithmetic, never user code.

`level2_material.py` implements the observed composition of key-word decoding,
a seven-step eight-element Fisher-Yates permutation, four combined key words,
the seed derivation and the caller-supplied mix operations. Inputs are supplied
by the caller and are *not* recovered or verified by this function. The separate
`validate_derived_material` compares the resulting candidate with a
caller-asserted independent digest and reports only a limited string match;
this cannot establish VM-state provenance or program equivalence. Randomized
synthetic reference tests use a trusted Lua implementation, not user inputs.

The known lazy-string cipher in `level2_cipher.py` accepts already supplied
key words and state mix; 22-round key-word decoding, seed derivation and
27-round keystream are tested on synthetic vectors. In the wrapper these values
are tied to mutable VM/environment state and a shuffled pool. The constants and
Base85-decoded arrays are intermediate data; a lazy-string buffer remains
ciphertext until the correct key and state are independently established.

## Auditable stage outcomes and transition requirements

The JSON contains an ordered entry for every requested stage. `passed` means
only the specifically described limited check, **not** semantic success.
`blocked`, `unresolved`, and `not_applicable` are distinct. The following are
requirements, not claims that later stages are implemented:

1. **Payload Detection:** banner and bounded input; this alone cannot establish
   a valid payload. `INPUT_INVALID` / `INPUT_UNRECOGNIZED` fail closed.
2. **Version Detection:** only an explicit 1.1.3 banner proceeds;
   `UNSUPPORTED_VERSION` otherwise.
3. **Level 1 Processing:** established separate source form produces
   `LEVEL1_SUCCESS`, or is not applicable to the recognized Level 2 layout.
4. **Level 1 Validation:** reconstructed Level 1 text must parse using the
   bundled Lua subset parser. This is not official Luau syntax validation or a
   proof of behavior. It is not a prerequisite fabricated for Level 2.
5. **Level 2 Structure Analysis:** recognized wrapper and scheduler profile
   yields `LEVEL2_DETECTED`; an unknown or damaged shape is
   `VM_METADATA_UNRESOLVED`, since these cases cannot always be distinguished.
6. **VM Metadata Analysis:** bounded re-parse and internal consistency checks.
   `VM_METADATA_PARSED` applies only to the scheduler profile, not VM behavior;
   failures are `VM_METADATA_UNRESOLVED`.
7. **Key Validation:** blocked for both real samples. A candidate needs all
   key words, seed, trailer, traceable provenance, and independent evidence.
   `key_validation.py` is a separate lazy-string experiment: missing evidence
   is `LEVEL2_ANALYSIS_INCOMPLETE`, an invalid or mismatching candidate is
   `VM_KEY_VALIDATION_FAILED`, malformed/too-short input is
   `INVALID_LEVEL2_PAYLOAD`. Caller-supplied SHA-256 and length can match one
   plaintext as `PARTIAL_SUCCESS`, but the tool cannot authenticate caller
   provenance, establish VM key derivation, or validate any other buffer.
   Printability, a plausible length, constants and user-provided expectations
   are never treated as independent evidence. No candidate values or plaintext
   are returned by this check. There are no hardcoded sample keys.
8. **Level 2 Payload Validation:** blocked. A future implementation must show
   exactly which cipher and layout are decoded, prove key/state provenance,
   check boundaries and integrity against independent evidence, and preserve
   unknown bytes. `INVALID_LEVEL2_PAYLOAD` must not be inferred from a merely
   unrecognized wrapper.
9. **Bytecode Parsing:** blocked; no bytecode format or instruction semantics is
   established. `BYTECODE_PARSE_FAILED` is not emitted because no bytecode
   parser was reached. Scheduler entries must never be called bytecode.
10. **Prototype Reconstruction:** blocked until validated instruction and
    constant encodings, prototypes, registers, upvalues and closures are known.
11. **Luau Decompilation:** blocked until control flow, calls, multiple returns,
    functions and observable semantics can be reconstructed without guessing.
12. **Output Cleaning:** blocked until there is a valid recovered output;
    cleaning cannot invent or delete potentially observable operations.
13. **Luau Syntax Validation:** blocked. Future generated output requires an
    actual Luau parser; syntax acceptance alone would not establish equivalence
    or Roblox compatibility. `SUCCESS` is deliberately not emitted today.

`LEVEL2_ANALYSIS_INCOMPLETE` is the top-level outcome for recognized Level 2
layouts, not `SUCCESS`. Bytecode/decompilation tests currently check that these
stages are blocked; no actual Level 2 bytecode parser or Luau generator exists
here to exercise on positive fixtures. A future implementation must add positive
and malformed/truncated bytecode fixtures and real Luau syntax tests before
removing these gates.

## Results for the two user-provided files

Analyzed statically only; input files were not executed. SHA-256 refers to the
raw inputs, not a recovered source. No output code is produced. The user's
`print("67")` expectation is a future behavioral test oracle, not a key,
plaintext reference for this API, or evidence of recovery.

| Input SHA-256 | Snapshot | Records / entries / links | Outcome |
| --- | --- | --- | --- |
| `eca135e3873117f0fac5dd852fc1dfd33c6fcb0b70ab9913b5a61171176f1571` | guarded entry-prefix, 4,220 pool entries; 6 shuffles | 671 / 671 / 670 | keys and later VM state unresolved |
| `38e931244472238d191ff9eede3847f3e3dc45a5acf2b0d85835ce4c3f7cf946` | post-shuffle, 1,768 pool entries; 6 shuffles | 408 / 408 / 407 | keys and lazy-string value unresolved |

The optional `lazy_sites.py` pass looks for the syntactic shape of a
`buffer.fromstring` / `buffer.readu16` loop in direct outer-state statements,
and follows bounded simple name bindings to a pool-index hint. It never calls
the input, validates a key, or emits the encrypted data or plaintext. It is not
a dataflow proof: shadowing, calls, branches and mutations can invalidate its
lexical linkage, and this pass does not prove the state is reachable. On the
second input it reports state 14651, pool-index hint 1227 and 24 snapshot bytes
(SHA-256 `324f0c084b414e4ee98507b5ac1990a740d77406485fd02306ff7fb952689982`).
The inlined loop's seed and four key words depend on mutable VM state; several
prior wrapper states also read through `buffer` and other runtime values. These
observations do not establish the loop's plaintext or program behavior. The
scan is not applied to the guarded-entry profile of the first input. The
outer-state path also contains an `HttpService:JSONEncode` of a table including
`0/0`, later read as buffer data used in the state mixing. It is unsafe to
substitute arbitrary JSON serialization: Roblox announced a change to the
encoding of NaN and infinities in 2026, see
[Roblox announcement](https://devforum.roblox.com/t/changes-to-httpservicejsonencode-and-httpservicejsondecode/4400205).
Other states refer to Roblox values such as `Font` and `Vector2int16`.
Their exact effects and the complete path still require independent evidence;
no runtime profile or value is assumed here.

The first snapshot does not prove later dispatcher mutations. The second has
410 identified wrapper states and 407 reachable according to the existing
static wrapper analysis, separate from its 408 scheduler records. Neither
sample has independently verified VM keys, a validated Level 2 payload,
identified bytecode, reconstructed prototypes, or generated Luau.

## Code reviewed

The Luast input and output routes (`pipeline.py`, `bot_adapter.py`), Level 1 and
Level 2 analyzers (`level1.py`, `level2.py`), lazy-string cipher
(`level2_cipher.py`), interpreter and structural helpers (`analysis.py`,
`devirt.py`, `structure.py`, `crypto.py`), parser/AST/printing modules, Luast
README/tests and Discord bot routing were reviewed. Hercules README and its
separate payload/deserializer/decompiler interfaces were considered for
compatibility; none is proven for these arrays. Previous commit `61719c0`
adds known-key primitives and synthetic tests only, not key recovery.
