# XHider: experimental static inspection

`inspect_xhider.py` is an initial research tool, **not a deobfuscator** and
not connected to the Discord bot. `engine/` separately contains the C# source
from the user's suggested upstream deobfuscator; see the status below. The Python
inspector recognizes one observed `XHD:` container shape, extracts the embedded key and candidate referenced entries, and reports
candidate VM header fields, constants and opcode bytes. It never executes the
input. The result is JSON, not Lua source, and all matches and decoded data are
unverified; the regex-based wrapper match is not a Lua parser and can be forged.
Opcode semantics, control flow, guards and behavior remain unresolved. Other
XHider versions may not use `XHD:` and are rejected.

```sh
python3 XHider/inspect_xhider.py input.lua > inspection.json
python3 -m unittest discover -s XHider/tests -v
```

Input, decoded container, referenced entries, VM header counts and output
candidates are bounded; malformed or ambiguous wrappers fail closed. No Lua
loaders, protected artifacts or decoded bytecode are run. The implementation
studies container and image formats in [memcpython/lua-deobfuscators](https://github.com/memcpython/lua-deobfuscators/tree/d14f8520a8191a71f0049ea6af82da252d8a7c08/xhider/src)
commit `d14f8520a8191a71f0049ea6af82da252d8a7c08`, under MIT; see
`LICENSE-MEMCPYTHON.txt`.

## Upstream decompiler source

`engine/` is based on the C# implementation from that same pinned commit,
including its license in `LICENSE-MEMCPYTHON.txt`. The runtime analysis and image
parser were refactored to allow reuse by the additional static recovery paths;
the provenance test checks these documented changes. The CLI reports counts for missing or
unknown handlers and unknown emitted operations, while retaining partial output.
Our `DirectImageRecovery` adds an experimental, bounded static fallback for
observed direct ASCII85 `XHD:` VM images. When the original decompiler cannot
reconstruct a wrapper, it can produce a comment-only report with raw instruction
bytes, function entries and constant candidates. The bot labels it
`partial_image`, **not recovered source**; opcode semantics and behaviors are
unknown, the wrapper match is heuristic, and a match can be forged. An additional
static heuristic handles one observed quoted ASCII85/XOR container profile and
reports its referenced string entries and VM image. Printable constants and
integers get readable previews alongside their lossless encoded bytes. These are
evidence only, not proof they are executed or of their meaning. Unsupported
inputs still return unchanged. When its runtime pattern is also recognized, the
engine attempts an unverified source-like candidate, reports unresolved
instruction counts separately, and leaves the raw report out of the candidate. The bot applies a conservative AST cleaner in a limited worker;
it infers descriptive names for a narrow set of uniquely declared locals from
visible calls and properties, with collision and shadowing checks. Those names
are guesses, not recovered original identifiers. For parsed candidates, the bot
omits detailed unresolved-opcode comments while retaining counts in the result
message. For CLI diagnostics, `XHIDER_INCLUDE_OPCODE_DETAILS=1` enables those
rows. If parsing or cleanup fails the candidate is kept unchanged. If emission fails
it keeps the partial report. A separate experimental lifter supports one nested-if
runtime profile by matching complete handler bodies and translating them to the
existing emitter; unknown instructions are retained. It is conservative and
falls back to the partial report when handlers or control flow are unsupported.
The emitter does not discard functions or calls merely because they resemble
protection scaffolding: external links and dependency-loading calls can be part
of the input. Reconstruction is still incomplete when instructions are unknown,
so preservation of every original behavior or URL cannot be guaranteed.
For one nested-dispatch shape, the report includes
bounded source-text excerpts and counts near opcode comparisons. These are
heuristic evidence, can include decoys or unrelated branches, and are never used
to infer opcode semantics or emit code. No environment logger or Lua execution is used. If a partial image contains
exactly one standard Lua bytecode string, the bot attempts Unluac, then syntax
checking and the cleaner. This can recover only the embedded chunk, not
necessarily the program; all enclosing VM instructions remain unresolved, and
its recovered constants are retained as comments so other dependencies are not
silently lost. If the result exceeds output limits, or on failure or ambiguity,
the original partial report is preserved. Unluac cannot
directly decompile the custom XHider VM instruction stream.
See `tests/DIRECT_IMAGE.md` for fixture provenance and tests. The
[synthetic samples](Samples/synthetic/README.md) also pair manually constructed
VM payloads with intended statements and recovered candidates. They reuse a
public wrapper and are not output from the official obfuscator.
Upstream's emitter treats missing handlers as NOP, so omitted instructions can
make output incomplete or incorrect. A zero count does not establish correctness
or completeness; handler classification and emitted Lua remain unverified.
The experimental `.xh` bot path and `.deobf` button use time, file and memory
limits and label partial candidates. If the worker fails, times out or is
unavailable, the unchanged input is returned as such. Resource limits are not a
filesystem or network sandbox. Syntax validity is not guaranteed: if the
candidate cleaner cannot parse output, the original candidate is still delivered
with a warning. Do not execute untrusted input or output.

Build with a trusted .NET 8 SDK using
`dotnet build XHider/engine/XHiderDeobfuscator.csproj`. This environment does
not currently have a .NET 8 SDK or Docker, so the production image build remains
untested locally. The `XHider release checks` workflow builds the .NET 8 worker,
runs the real adapter tests and builds the Railway Dockerfile with its smoke
checks; check that workflow's actual result before deployment. A .NET 10 local
test harness compiled the source with ordinary regex
methods replacing `GeneratedRegex` source generation; the real adapter delivered
source-like candidates for `fibo.lua` and the quoted `other_variant.lua`
fixture. Each had one instruction classified as missing/unknown. This is not a
verification of the production .NET 8 binary or behavioral equivalence.
See [the sample catalogue](SAMPLES.md) for the broader test. The checked-in
samples are untrusted and must not be executed. The upstream decompiler analyzes
Lua as data, but that has not yet been independently verified across all code paths.

The `tests/fixtures` samples are untrusted inputs from
[BlackCatOfficialytb/xhider-deobfuscator](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/tree/c814dbe0de976d236e553f73157d932e4eff4047/basic_mode),
commit `c814dbe0de976d236e553f73157d932e4eff4047`; see
`UPSTREAM-SAMPLE-LICENSE.txt` (AGPL-3.0). `fibo.lua` is `basic_mode/fibo.lua`
(SHA-256 `99464a510b3fa28406bcb8c8221c38e4437f9c240ad019a296d491a871e36c8e`).
`other_variant.lua` is `basic_mode/print_hi.lua` (SHA-256
`a295ec6434985a1fb807f5bb5cde5f323cd3ba4a26beeb93bdefeb32d1c28e42`),
which lacks the recognized `XHD:` shape but yields a source-like candidate with
raw evidence through the C# fallback; the standalone Python XHD inspector still
rejects it. Their presence does not prove the decoded image or recovered behavior
is correct.
