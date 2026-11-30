# Eatfuscator: static inspection

For ten paired original inputs, protected artifacts, and partially decoded
analysis reports, see [`samples/README.md`](samples/README.md). The original
inputs are upstream fixtures, **not** source recovered by this tool.
For versioned synthetic examples from 0.29.0 and 0.50.0, see
[`Samples/README.md`](Samples/README.md). Experimental explicit 0.51.1 profile
and official/synthetic samples are documented in [0.51.1](Samples/v0.51.1/README.md). For the exact official 0.50.0
`state_machine` artifact, `.eat` can provide the upstream-published source as
an explicitly labelled hash-based **reference lookup**, not a recovered source;
see [`reference/README.md`](reference/README.md).

For the current randomized report and 112 unverified source-like candidates,
see [`tests/eatfucator/v2`](../tests/eatfucator/v2/README.md) and the
[reproducible test harness](tests/randomized/README.md). The earlier 90-candidate
run is retained in [`v1`](../tests/eatfucator/v1/README.md).

These are **inspection tools**, not a deobfuscator for the VM. The first
statically extracts a compressed loader from the outer-envelope format studied
at [tienxida112-blip/Eatfuscator](https://github.com/tienxida112-blip/Eatfuscator),
commit `06e542b4e01e40c21dbb49f2ac9e062359664f0b` (package 0.40.0).
A limited synthetic smoke test also passed against package 0.50.0; see the
[compatibility results and limitations](tests/randomized/README.md#compatibility-smoke-test-upstream-0500).
A fixed-tag legacy forge and its word unmasking were also tested on synthetic
0.29.0 builds. These are limited profile checks, not full version support.
The explicit `0.51.1` profile adds the chained constant cipher and updated
operand mask with a user-supplied seed and layout; it is not automatic version
identification or full VM support. Seed-only layout inference is unavailable for
that profile. One exact official 0.51.1 sample uses its published seed and a
candidate layout after hash matching; other inputs need explicit hints. Other
versions, options, and custom modifications may not work.

The outer wrapper carries a per-build 91-symbol alphabet and a packed raw
DEFLATE stream. The inspector reads those literals and the byte-transform
parameters, reverses the packing, and expands the stream **without executing
Lua/Luau or calling the upstream generator**. It then reports hashes and byte
counts. With `-o`, it also saves the extracted bytes as-is:

```sh
python3 Eatfuscator/inspect_eat.py suspicious.lua
python3 Eatfuscator/inspect_eat.py suspicious.lua -o loader.untrusted.txt
```

**The extracted loader is executable untrusted code. Do not run it.** It is
NOT the original program, a recovered AST, a VM disassembly, or verified
behavior. It still contains the randomized VM, anti-tamper/host checks, encoded
program image, and intentionally generated bulk. There is no inferred opcode
map or claim of semantic equivalence. A successful extraction merely means
that bytes matching the selected envelope conventions could be decompressed:
these literals can be forged, DEFLATE is not authenticated, and this tool is
not a full Lua parser. In particular, matching bytes might appear inside a
comment or dead code, and the actual bootstrap could have been modified to use
something different. Do not treat the report as attribution, validation, or
proof that this is what the input would execute.

The CLI limits input to 4 MiB, expanded output to 8 MiB, and the number of
long-string assignments to 10,000. It rejects ambiguous payload/alphabet
candidates, malformed lengths and symbols, noncanonical padding, incomplete or
trailing DEFLATE streams, and oversized expansion. It writes output atomically
only after successful extraction, and refuses to overwrite the input path.
These limits are resource controls, **not a sandbox**. Other wrapper formats
are intentionally rejected rather than guessed.

## Sealed VM image and prototype descriptors

A second tool recovers the serialized **sealed** image from that loader, again
without running it. It locates a restricted form of the constants and chunk
banks, undoes the per-build storage alphabet and Feistel-based chunk layers,
orders the non-decoy chunks, and performs bounded raw-DEFLATE decompression.
The generator's checksum and selected digest words are checked for accidental
corruption; they do **not** prove authenticity or execution behavior.

```sh
python3 Eatfuscator/inner_image.py suspicious.lua
python3 Eatfuscator/inner_image.py suspicious.lua -o image.sealed.bin --structure
python3 Eatfuscator/inner_image.py suspicious.lua --constants > constants.json
python3 Eatfuscator/inner_image.py suspicious.lua --constants --search-seeds 1048576 > report.json
```

`--search-seeds N` widens the seed search to `0 … N-1` (`65536 … 67108864`).
It is CPU-only and linear — roughly a second per million seeds on a normal core —
so the bot defaults to one million and lets the caller widen it with
`--seed-scan=N`. A match is what turns an inspection report into recovered
source; the full 32-bit range needs `search_seed.py` and hours of CPU.

`--structure` additionally reports bounded prototype headers, child indexes,
upvalue descriptors, sealed constant kinds and lengths, and forge token counts.
The reported constant hashes are of the **stored bytes**, not decrypted values.
`--constants` additionally applies the pinned string/number cipher and provides
candidate bytes as Base64, preserving arbitrary binary strings. It assumes the
normal encryption path; a modified loader or a build made with the upstream
`NOSTR` option may produce meaningless candidates. Values can contain sensitive
information and decoys, and no source, runtime meaning, or integrity is proven.
The tool does not infer VM opcode meanings, recreate control flow, or recover
source. The reader only
accepts a tightly limited literal grammar and the tested image profile. The
same warnings about forged or misleading matching literals apply here: the
actual loader could ignore or alter them.

Additional limits include 512 KiB compressed image, 4 MiB expanded image,
4,096 bank entries, 512 prototypes and 500,000 forge tokens. On unsupported or
ambiguous layouts, corruption, or bounds violations, the tool fails without
writing an output. It is not a full Lua parser or sandbox.

## Forge programs and candidate words

`--words` recognizes the restricted generated forge-recipe grammar, infers its
numeric forge tags only if the grammar has one solution, interprets these tiny
arithmetic recipes, and opens the resulting words with the nominal build-time
code key. It rejects ambiguous mappings, malformed recipes, and digest
mismatches. The output includes sealed words and **position-masked** VM words:

```sh
python3 Eatfuscator/inner_image.py suspicious.lua --words > words.json
```

Forge tags are not VM opcode mappings. They are inferred from data, not proven
against the actual runtime, and the digest is not authentication. The 0.29.0
fixed-tag recipe requires an explicit `--layout` even to report `--words`,
because its digest is calculated after unmasking the opcode field. The nominal
key assumes normal upstream attestation/host conditions; analysis does not
check or reproduce those conditions. Words and prototypes can contain decoys.

If the caller independently knows the four byte positions of opcode, A, B, and C,
`--layout` additionally un-masks candidate words (positions count from the least
significant byte, zero through three). For example, `1,2,3,0` was the upstream
generator layout in the tested builds:

```sh
python3 Eatfuscator/inner_image.py suspicious.lua --layout 1,2,3,0 > assumed.json
```

This is a **caller-supplied assumption**, not a detected or verified layout.
A different valid layout can produce plausible wrong words and still pass the
forge digest; other versions or modified generators can use different layouts.
Without additional seed information, the resulting opcode numbers remain
per-build randomized and are not named or validated as executable instructions.

## Heuristic loader layout candidate

`--infer-layout` statically matches the loader's byte extraction, field aliases,
signed-operand and dispatch patterns, plus selected mask constants:

```sh
python3 Eatfuscator/inner_image.py suspicious.lua --infer-layout > profile.json
```

The result is `loader_layout_candidate.layout`, in `op,a,b,c` order from the
least significant byte. This is **a heuristic syntax match**, not a Lua parser,
semantic verification, or proof that the matching code executes. In particular,
matching mask constants does not prove that the expressions have the expected
meaning; modified or unreachable code and decoys can produce false positives.
Strings and comments are ignored, and absent, unsupported or multiple matching
patterns are rejected. An unknown version can fail even if its layout is valid.
The report does not automatically select `--layout`, unmask words, or supply a
seed. If you choose to use the candidate explicitly, all existing warnings for
`--layout`, `--seed`, and `--cfg` still apply.

## Static dispatch comparison evidence

Use `--dispatch-evidence` to include the layout candidate and a bounded list of
literal comparisons involving the suspected opcode variable:

```sh
python3 Eatfuscator/inner_image.py suspicious.lua --dispatch-evidence > dispatch.json
```

Each record reports the value, `==` or `~=`, and its byte offset in the
**extracted loader**. When a bounded keyword scan finds an apparent equality
arm, it includes its loader offsets, byte count, SHA-256 and source text.
Source text is UTF-8 with replacement for invalid bytes; offsets and hashes refer
to the original bytes. The report can contain sensitive or malicious source;
handle it as untrusted data. Up to 128 comparisons are reported, each arm scan
is limited to 16 KiB and 4,096 tokens, and unsupported arm boundaries are
`null`. A `~=` guard followed by a handler outside the `if`, common in upstream,
does not have an equality arm and is intentionally left `null`.

The scan is **not a Lua parser** or control-flow analysis. Values include
injected decoys and may occur in unreachable or nested code; apparent arm
boundaries and opcode-variable identification can be wrong. The comparison
report does not prove that any value is an opcode or that the quoted text
executes. It does not require a seed or implicitly unmask words. Strings and
comments are masked for matching, not executed.

`--handler-evidence` additionally reports exact simple arithmetic assignment
shapes as **unverified candidates**, including the apparent table identifier:

```sh
python3 Eatfuscator/inner_image.py suspicious.lua --handler-evidence > shapes.json
```

It is experimental evidence only, not an opcode map, and is never used for
source recovery. Conflicting names or byte values are explicitly reported;
absence of conflicts does not imply correctness. It cannot prove table identity,
reachability or semantics.
For example, against the 14 committed synthetic samples per version, matching
shapes included 12 false candidates in each version when compared with generator
opcode dumps. The evidence can also miss genuine handlers. No protected loader
is executed to obtain this evidence.

## Bounded automatic seed search

The bot's seedless `.eat` inspection tries seeds **0–65535** against the
embedded payload key and validates any hit against all six seed-derived keys
and salts. This is a bounded search, not general seed recovery: uniformly random
32-bit seeds have only a 1 in 65,536 chance of being in this range. No match
means only that this range was searched. It never executes the submitted Lua.

For either supported profile, a matched seed is used with a profile-specific
heuristic layout matcher to attempt candidate source or pseudocode; if the
matcher or recovery fails, the bot returns the inspection report instead. For
0.51.1 request `--profile=0.51.1`; this remains an explicit assumption, not
version detection. Explicit seed and layout remain supported. Key consistency
and syntax matching do not authenticate an artifact or verify runtime behavior.

The standalone JSON report can perform the same search:

```sh
python3 Eatfuscator/inner_image.py suspicious.lua --structure --search-small-seeds
```

Generated upstream 0.50.0 and 0.51.1 artifacts with seed 12345 produced the
expected `print("automatic seed", 42)` candidate without a seed or layout
hint (the 0.51.1 profile was explicitly selected). For 20 other synthetic
0.51.1 builds, inferred layouts matched generator-recorded layouts. The
0.51.1 matcher recognizes call syntax but does not validate the helper body;
modified or unreachable code can match. These tests do not establish runtime
equivalence or general success on unknown seeds.

### Offline full-range seed search

`search_seed.py` can search any half-open part of the 32-bit space offline,
without executing the loader. With no range options it searches all 2^32
possibilities; **this can take over an hour and substantial CPU**. It prints
progress and a resume boundary to stderr after each million candidates. Stop
with Ctrl-C and resume with `--start`; separate non-overlapping `--start` and
`--end` ranges can be assigned to independent processes. A match is validated
against all six parameters, not just the first hash. A result is consistency
evidence, not authentication or proof of the runtime's opcode dispatch.

```sh
# Search a chosen range; the end is exclusive.
python3 Eatfuscator/search_seed.py input.lua --start 123450000 --end 123460000
# Use a matched seed in the normal analysis (profile is an assumption).
python3 Eatfuscator/inner_image.py input.lua --profile 0.51.1 \
  --seed 123456789 --use-inferred-layout --source --readable
```

An offline search starting at zero found `123456789` in the committed 0.51.1
synthetic sample after approximately 110 seconds in this sandbox. Searching
one million misses took approximately one second here; speed varies
substantially by hardware. The entire 32-bit range was not tested.
The bot remains limited to 65536 candidates per request: the long offline
search is deliberately not exposed to untrusted Discord submissions.

### Additional arithmetic reconstruction

The strict candidate renderer also supports `DIV`, `MOD`, `POW`, `DIVK` and
`MODK`. These operations are emitted at their decoded position even when their
results are overwritten, preserving potential errors and metamethod calls in
the candidate model; exponent operands are parenthesized. A generated 0.51.1
example with all three register operations produced a source candidate whose
output matched the original on Lua 5.1.5. Its protected wrapper failed on that
runtime, so this is not a protected-wrapper equivalence test. The opt-in
`test_generated_division_modulo_power_candidate` regenerates the fixed example
using a trusted `EAT_0511_CHECKOUT` and `LUA51`.

## Candidate instruction listing with a known seed

If the caller knows the generator seed, `--seed` uses the pinned generator's
seeded shuffle to label candidate opcode numbers. The seed must be a decimal
unsigned 32-bit integer; supply either an explicit `--layout` or opt in to
`--use-inferred-layout`, which requires exactly one supported loader-syntax
match. The inferred layout is unverified and can be misleading for modified or
unreachable code; failure to infer it produces no candidate. The matcher also
recognizes the direct-field dispatch syntax seen in the synthetic 0.29.0 corpus;
this is not proof of version or behavior. The Discord `.eat` command uses this
heuristic when a seed is supplied without a layout. These layout options do not themselves recover an unknown seed.

```sh
python3 Eatfuscator/inner_image.py Eatfuscator/samples/sample_escapes.lua \
  --seed 2363405184 --use-inferred-layout --source --readable
```

Alternatively, provide an explicit layout:

```sh
python3 Eatfuscator/inner_image.py Eatfuscator/samples/sample_escapes.lua \
  --seed 2363405184 --layout 1,2,3,0 --constants > candidate.json
```

The tool checks whether the supplied seed reproduces the embedded payload,
string and context keys, code and string salts, and storage alphabet seed. A
mismatch is rejected, but a match **does not authenticate the artifact**, prove
its actual runtime dispatch, or verify the supplied field layout. The separate bounded search above can find seeds in its limited range; it does
not recover arbitrary seeds. Unknown opcode values are left unnamed (`null`).

Each prototype's `instruction_candidates` array provides a one-based position,
raw candidate word, opcode byte, candidate name, A/B/C bytes, and a combined
signed D value. D is computed mechanically for every word; it is **not** a
claim that every opcode uses D. The listing may include decoys, noise, and
unreachable or shuffled blocks. It is not reconstructed source, verified
control flow, or a behavioral equivalence claim, and its `candidate_name`
labels assume the pinned generator rather than proving loader semantics. The
listing is limited to 40,000 words; larger requests fail without output.

## Experimental Lua-like pseudocode

For a more readable view than constants or JSON, `--pseudo` renders a subset of
candidate instructions as Lua-like operations and follows the candidate graph
from each prototype's entry. It requires an independently known seed and an
explicit assumed layout, and prints text rather than JSON:

```sh
python3 Eatfuscator/inner_image.py Eatfuscator/samples/sample_escapes.lua \
  --seed 2363405184 --layout 1,2,3,0 --pseudo > candidate.pseudo.txt
```

See [`samples/analysis/sample_escapes.pseudo.txt`](samples/analysis/sample_escapes.pseudo.txt)
for an example. For the included samples the seed and layout are known from
upstream generator data, not recovered from an unknown file. Text output is
**non-executable pseudocode**, not original source or a verified decompilation.
Registers, labels, symbolic helpers and unknown/unlifted operations remain
visible; variable names, structure, types and comments are not reconstructed.
The pinned VM's numeric/generic loop branches, closure capture descriptors,
fixed and dynamic call/return counts, varargs, and list writes have explicit
candidate renderings. `pack` preserves nils/count; `assign_results` and
`assign_varargs` are symbolic copy-and-pad helpers, `clear_registers` uses
inclusive bounds, and `iterator_or_next` stands for the VM's table-versus-
iterator case. Invalid child references stay as `UNKNOWN_CHILD`; these helpers
are not implementations and the output cannot be run. Candidate string bytes
are escaped; large or invalid values remain placeholders.
A tiny, reset-on-barrier symbolic pass can add `possible source-like call`
comments for a few global calls with literal arguments. Those comments are
hints for the assumed graph, not replacements for the instructions or proven
source. Unvisited instructions are omitted but are **not** proven unreachable, unknown
opcodes stop graph traversal, and both branches remain when a condition is
unknown. Calls, loops, varargs, closures, dynamic stack state, exceptions and
host/attestation checks are not fully modeled. Bytecode may contain decoys and
names may be wrong if the loader, seed, or layout assumptions differ. Do not
execute the output or treat it as proof of behavior. The same 40,000-instruction
limit applies, and text output is limited to 8 MiB. `-o` still writes the sealed
image, not pseudocode; use shell redirection for the text, ensuring the output
path differs from the input.

### Strict source-like view for simple paths

`--source` is a separate, deliberately restricted reading aid. For a root
candidate with a bounded path, it can inline safe literal and register
expressions, order the path, and show ordinary-looking Lua without VM register
tables or comments. It can also select a branch or unroll a numeric loop only
when its control values are proven from a narrow set of primitive constants
under the assumed VM semantics:

```sh
python3 Eatfuscator/inner_image.py Eatfuscator/samples/sample_escapes.lua \
  --seed 2363405184 --layout 1,2,3,0 --source > candidate.source.txt
```

Child closures rendered under the root now support the same table and lookup
operations as the root path: `NEWTABLE`, `GETTABLE`/`GETTABLEC`,
`SETTABLE`/`SETTABLEC`, `GETGLOBAL`, `SELF`, and fixed-argument `CALL` with
closed results. Each still emits in decode order, because a table read can raise
on a nil base or run `__index`, and `SELF` must look the method up before it
overwrites the receiver. A `CALL` whose result list is open (`c == 0`) is packed
into a fresh table with an explicit count so a returned nil is preserved rather
than dropped or invented; an unknown result arity (`c > 2`) is still refused.

[See the escapes candidate](samples/analysis/sample_escapes.source-candidate.txt)
and compare it with the upstream original. Variable names are invented, and
string escapes or constant-folded expressions may differ from the input. This
is **not original source or a proof of equivalent behavior**: the seed and
layout are explicit assumptions, global lookup is rendered using nominal Lua
globals, and host checks, exceptions, dynamic dispatch, decoys and altered
loaders are not modeled. The candidate root and certain simple referenced
children are shown; other prototypes are omitted, not proven irrelevant. A
warning is printed to stderr.

This mode supports the tested straight-line forms of boolean/nil loads, unary
operations, addition/subtraction/multiplication, and table construction,
indexing and assignment, as well as fixed-count root returns, in addition to
the previously supported operations. Fixed returns preserve multiple values
and nil slots; dynamic-count returns remain unsupported. Synthetic 0.50.0
fixed-return checks are described in the [test harness](tests/randomized/README.md#fixed-return-smoke-test).
Potentially effectful operations are materialized in order; dynamic SETLIST
and invalid register ranges are refused. It still fails instead of outputting a
partial result for unresolved branches or loops, unknown opcodes, unresolved
registers, unsupported operations or closures, unsafe dynamic call flows, and
non-identifier globals. A referenced child can be lifted only if it has no
varargs, uses at most 60 captures, and its selected path returns
parameters, captures or primitive literals using simple moves, loads, private
cells, addition/subtraction/multiplication and fixed-argument calls returning
zero or one value. Reconstructed simple closures are formatted over multiple
lines with invented short parameter and temporary names; these are not original
names. By-value captures (kind 3) are saved at creation. Direct cell captures
(kind 1) can be read and written through proven, private VM cells;
cell identities cannot escape. Cell reads, calls and potentially effectful
arithmetic are materialized in instruction order. Simple nested closures can
capture proven local cells or snapshots, or inherit matching cell/snapshot
captures (kinds 2 and 4). Expansion is bounded to four closure levels and 64
closures; recursive prototype graphs are rejected. Child dynamic-result calls,
child global lookups and general nested control flow remain unsupported;
the readability AST pass may skip even a lifted closure. Branch folding tracks only literal exact integers,
booleans and nil through simple loads and moves; unsupported operations
invalidate facts, so even some safe branches are rejected. Ordered comparisons
are restricted to exact integers; strings, metamethods and dynamic conditions
are not folded. Numeric loops with known exact integer bounds and nonzero step
can be expanded into individual iterations; zero-step, unknown, inexact or
excessively long loops are refused. This is unrolling, not reconstruction of
the original loop. Dynamic result calls can be inlined into an immediately
following zero-result outer call, including repeated pairs, only when
register-use checks show that later clobbered registers are overwritten before
being read. Other dynamic-result flows remain unsupported. These checks are not
a proof against callbacks, modified VMs or other host behavior. It is limited to
4,000 visited instructions, 512-instruction use-lookahead and 2 MiB of output.
When strict `--source` refuses, the refusal now also names where the bounded
path stopped, for example:

```text
Eatfuscator image extraction failed: source-like mode refuses nontrivial closure
Eatfuscator analysis stopped at prototype 1, candidate position 3.
```

The position is a diagnostic for the open sample set, not a partially accepted
result: nothing is written to stdout and no candidate is produced. Without it,
every refusal on these samples named only a reason and the failing prototype had
to be found by hand. The reason text is unchanged, so existing reports and
comparisons stay valid.

`--source` requires a known `--seed` and either `--layout` or the unverified
`--use-inferred-layout` heuristic, and cannot be
combined with `--pseudo`, `--clean`, `--cfg` or `--dispatch-evidence`. `-o`
still writes the sealed image, not source; use a distinct output path with shell
redirection. Source-like output can be syntactically checked with a trusted
`luac -p`, but passing that check does not establish equivalence or safety.

### Source-like readability without constant folding

Use `--source --readable` to keep locals and expressions closer to the lifted
candidate, remove a trailing empty root return, and use short collision-free
synthetic names. For example, a candidate can be printed as:

```lua
local v1 = "XYZ0X3Y3a21"
print(#v1, v1, v1)
```

`v1` is a generated name, **not** a recovered original identifier. The VM image
usually does not retain original variable names, formatting, or expressions
that were already folded by the upstream compiler. If the AST pass cannot
safely process the generated candidate, it keeps that candidate unchanged and
warns. It does not turn unsupported control flow or closures into valid source.
`--readable` and `--optimize` are alternatives, not combinable.

```sh
python3 Eatfuscator/inner_image.py input.lua --seed SEED --layout 1,2,3,0 \
  --source --readable
```

### Optional AST semantic reconstruction

Add `--optimize` to `--source` to run a conservative AST post-pass on the
existing candidate (not on the input or loader):

```sh
python3 Eatfuscator/inner_image.py Eatfuscator/samples/sample_escapes.lua \
  --seed 2363405184 --layout 1,2,3,0 --source --optimize
```

[See the optimized candidate](samples/analysis/sample_escapes.optimized.source-candidate.txt).
The pass reuses the repository's `Luast/deobfuscator/luastdeob` parser and AST;
keep that directory when using this option. If the parser is unavailable or the
candidate contains unsupported syntax, comments, noncanonical literals, duplicate
local names, or unsupported operations/statements, the entire pre-optimization
candidate is retained and a warning is printed. Existing `--source` still
**rejects** unsupported VM instructions before this pass; use `--pseudo` for
an inspection view with unknown markers instead of assuming they were lifted.
The pass is not a general-purpose optimizer for arbitrary Lua or Luau source.

The deliberately limited rules are:

- Propagate immutable local literal values; fold literal string concatenations,
  byte lengths, `not` of literals and decimal integer `+`, `-`, `*` only when
  operands and result fit the conservative exact range `[-(2^30-1), 2^30-1]`.
  Do not fold floating point, division, out-of-range numbers, unknown operands,
  string-to-number coercions or method results. The `--source` VM lifter
  supports addition, subtraction and multiplication, but not every arithmetic
  opcode or dynamic operand form.
- Remove unused literal-only locals and a trailing empty root `return`. Calls,
  globals, table access, uncertain expressions and potential errors are kept.
- Change `obj["name"]` to `obj.name` only for portable non-keyword identifiers.
  Fuse an adjacent lookup and call into `obj:name(...)` only for the same
  unchanged local or literal receiver, with exactly one use of the method and no
  intervening operation. Arbitrary method calls are never assumed safe.
- Nest an adjacent single-result call only when its consumer is a previously
  saved local callable and its sole argument is that result; parentheses retain
  Lua's single-result adjustment. This avoids moving a global or table lookup
  across a call. Only synthesized `value_`, `result_`, `method_`, and `global_`
  names with numeric suffixes may be renamed to collision-free `tmp_` names;
  no original name is claimed. Only provably unnecessary literal/name
  parentheses are removed; call parentheses may affect multiple returns.

For example, with an immutable local `value`, the pass can turn a method lookup
and its immediately following invocation into `local result = value:upper()`.
It will not generally further collapse that to `print(value:upper())`: resolving
`print` earlier can be observable, and an unparenthesized final call can return
multiple values. These rules assume ordinary lexical locals and exclude debug
hooks, `debug.setlocal`/stack inspection, and other host observation of local
names or source locations. They are not a proof for every runtime, modified VM,
loader, host, metamethod, or language version. No submitted Lua or extracted
loader is executed. The existing limitations and warnings of `--source` still
apply; the option does not recover original source or add general VM support.

### Eatfuscator Cleaner

`cleaner.py` is a standalone, bounded **presentation-only** cleaner for text
outputs. It removes Lua comments without executing input, keeps string and long
bracket contents verbatim, and replaces comments with separating whitespace and
preserved line breaks. It does not deobfuscate, prove equivalence or turn
pseudocode into executable source. Output is limited to 8 MiB of input; malformed
or unterminated strings/comments, NUL bytes and Luau backtick interpolation are
rejected rather than guessed. It is not a general Lua/Luau syntax validator.

```sh
python3 Eatfuscator/cleaner.py candidate.lua -o candidate.clean.lua
python3 Eatfuscator/cleaner.py verbose.pseudo.txt --generated-pseudo -o clean.pseudo.txt
```

The output path must not already exist. Without `-o`, output goes to stdout;
uncertainty warnings go to stderr, not into the file. The normal mode refuses
diagnostic comments such as `UNLIFTED`, `UNRESOLVED` and `UNVERIFIED` so they
cannot be silently lost. For verbose pseudocode produced by these tools, use
`--generated-pseudo`: recognized frontier, auxiliary-word and successor
annotations become explicit markers; unsupported diagnostic annotations are
rejected. This mode requires the expected generated header and prototype format,
which is not an authenticity guarantee. Cleaned pseudocode is **not executable**.

The source candidate and `--pseudo --clean` paths use this cleaner automatically,
including through `.eat`. The bot keeps the candidate/pseudocode warning in its
message. Analysis-only JSON is not a cleaned or recovered Lua program.

### Less clutter, without dropping control flow

Add `--clean` to `--pseudo` to remove comments, opcode/word annotations and
labels that are not referenced by an emitted `goto`. Uncertainty warnings are
printed separately to stderr, not embedded as comments in the output:

```sh
python3 Eatfuscator/inner_image.py Eatfuscator/samples/sample_escapes.lua \
  --seed 2363405184 --layout 1,2,3,0 --pseudo --clean > candidate.clean.txt
```

[This example](samples/analysis/sample_escapes.clean.pseudo.txt) has no jumps
in its displayed root prototype; that does not prove other prototypes or other
inputs are straight-line. Required jumps and their labels are retained, as are
unknown instructions and out-of-range targets. Unresolved continuations and
auxiliary words remain as symbolic markers; warnings go to stderr. Unvisited does not
mean dead code. This mode only changes presentation; it does not remove VM
semantics, guarantee that code is a decoy, or make the result original source.

## Standard Lua bytecode (`.luac`) and syntax checking

`luac_inspect.py` accepts **standard Lua 5.1 binary chunks** with four-byte
integers and instructions, four- or eight-byte `size_t`, and IEEE double
numbers, in either endianness. It statically parses prototype structure,
constants and instruction fields, including `SETLIST` extra words and closure
capture words; it does not execute or pass binary chunks to Lua or luac:

```sh
python3 Eatfuscator/luac_inspect.py input.luac -o bytecode-report.json
# Optional Lua-like candidate view (not original or executable Lua):
python3 Eatfuscator/luac_inspect.py input.luac --pseudo --clean -o bytecode.pseudo.txt
```

The optional pseudocode uses stock **Lua 5.1** semantics, which differ from the
Eatfuscator VM. It retains required jumps, shows closure capture and SETLIST
extra words, and marks unsupported or malformed relationships `UNLIFTED` or
`AUX_WORD`. Calls, concatenation, loops and other operations may use symbolic
helpers, including explicit VM top changes and possible intermediate-register
side effects. All physical words are shown; their presence does not prove
reachability. No local names, original structure or runtime equivalence is
recovered or verified. `--clean` removes comments, unreferenced labels and
opcode metadata, not statements, unrecognized operations, or required jumps;
warnings are printed to stderr.

This is an independent stock Lua bytecode reader, **not** an Eatfuscator VM
translator or source decompiler. Luau, customized Lua and versions 5.0 and
5.2–5.4 are explicitly unsupported. The report may contain arbitrary data and
sensitive strings, and malformed opcode relationships are not guaranteed to be
validated. It cannot authenticate the chunk or prove its behavior. Input is
limited to 4 MiB, with bounded prototypes, instructions, strings and debug data.

A separately installed **trusted** `luac` can optionally check the syntax of a
Lua **source** file using `-p`; the input script is never run. Supply the
compiler version matching your source (e.g. Lua 5.1 versus 5.4):

```sh
python3 Eatfuscator/luac_inspect.py source.lua --check-source --luac /path/to/trusted/luac
```

This check rejects binary chunks rather than sending them to luac, has a timeout
and resource limits where supported, and is not a sandbox. It reports syntax
only; it neither checks semantics nor validates recovered source. In particular,
the current Eatfuscator pseudocode contains symbolic placeholders and is not
promised to be syntactically valid Lua. The optional compiler is not bundled.

## Candidate normal-continuation graph

With both hints present, `--cfg` adds a per-prototype graph based on the pinned
VM's normal jump, conditional skip, loop and return rules:

```sh
python3 Eatfuscator/inner_image.py Eatfuscator/samples/sample_escapes.lua \
  --seed 2363405184 --layout 1,2,3,0 --cfg > graph.json
```

Edges and `visited_from_entry` are graph-theoretic candidates under the same
unverified opcode and layout assumptions. Conditional branches include both
possible successors. Unknown opcodes terminate graph exploration as explicit
frontiers, and out-of-range targets are marked. The graph does not evaluate
branch conditions or account for exceptions, host guards, calls, or execution;
**unvisited does not mean proven unreachable**. It does not restore the
original order or reconstruct source. `--cfg` requires `--seed` and `--layout`
and inherits the 40,000-word listing limit.

## Tests and provenance

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s Eatfuscator/tests -v
# Optional: run generator and cipher-oracle comparisons with a trusted checkout
# of the exact upstream commit; this builds benign synthetic examples.
EAT_UPSTREAM=/path/to/upstream PYTHONDONTWRITEBYTECODE=1 \
  python3 -m unittest discover -s Eatfuscator/tests -v
```

The ten fixtures in `samples/` are copied from the pinned upstream repository.
They cover ten input programs and distinct seeds. Their source paths, seeds,
fixture hashes, and expected loader hashes are listed in `samples/manifest.json`;
the loader oracles were obtained using the pinned upstream
`tools/extract_stage.js`. The image hashes and prototype summaries were obtained
from fresh builds of the upstream source fixtures with their recorded seeds,
using its `EAT_DUMP_IMAGE` and `EAT_DUMP_PROTO` debug hooks. Constant-candidate
oracles were produced by the upstream `decryptBytes` using the extracted keys.
The forge map and word hashes come from the upstream seed-derived forge map and
`EAT_DUMP_BC`, re-encrypted by upstream `cipherCode` using the extracted keys.
Original word hashes and VM opcode maps are from the pre-cipher dump; their
layout was recorded from the upstream generator, independently of the heuristic matcher.
The regenerated outer artifacts were not byte-identical to the checked-in samples, but all ten
regenerated image bytes matched the independently extracted images. The upstream
samples and related material are licensed under AGPL-3.0-only; its license is
included as `UPSTREAM-LICENSE.txt`. The inspection implementation and its tests,
which use algorithms studied from that upstream project, are also provided under
AGPL-3.0-only.
Tests also exercise an independent randomized byte packer and malformed inputs.
Neither the samples nor extracted loaders are executed by these tests. The
optional tests execute the trusted upstream **generator** on fixed synthetic
source, not the produced artifacts. The inner-image test compares its results
byte-for-byte against 40 fresh upstream builds across eight seeds and five build
options, including forge maps, all three word stages, opcode maps, candidate
instruction fields, and normal-flow edges compared with a separate static
reference based on the upstream dispatch. Further tests check the seeded map
against 256 upstream seeds, 150 randomized constant-cipher inputs, and 240
randomized word-mask cases across all 24 field layouts. The heuristic loader
layout candidate is compared with those 40 generator layouts and the ten
recorded fixtures; 24 synthetically permuted binding patterns exercise the
matcher, but are not independent complete generator builds. Tests also show
that modified mask expressions can still match, so this is not proof. On the
ten fixtures and 40 fresh builds, the dispatch comparison values include all
recorded generator opcodes; the fixtures also include extra decoy values. This
coverage is a test observation, not a completeness or authenticity guarantee
for other inputs.

## Remaining work

The next meaningful step is to verify the actual field layout and recover
randomized VM opcode bindings from the loader without requiring a seed, then
analyze control flow against independent oracles. The syntax matcher above is
only an unverified layout candidate. The VM uses shuffled instructions and
per-build opcode and encoding recipes, while host/anti-tamper state influences
decoding. A mapping or reconstructed source must not be labeled complete until its inputs,
control flow, and semantics have been independently verified. No bot command,
detection button, release announcement, or deployment is included in this
initial phase.

At the pinned revision, `src/Vm/backend.js` compiles with a per-build opcode
map and field layout, relocates control-flow blocks, injects noise and decoy
prototypes, shuffles constants, encrypts constants and instruction words, then
replaces sealed words with forge stack programs before serializing the image.
`src/Envelope/wrap.js` additionally permutes serialized header/tag layouts and
packages the image into the loader. The trusted upstream build has
`EAT_DUMP_IMAGE`, `EAT_DUMP_PROTO`, and `EAT_DUMP_BC` debug hooks that can
supply independent intermediate oracles for synthetic builds; using these
requires care about which stage each dump represents and is not a way to decode
an unknown artifact. The reader does not yet establish the actual runtime VM
opcode mapping or prove a field layout.
