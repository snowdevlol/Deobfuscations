# IronBrew 2: experimental static recovery (incomplete)

This work targets only the **original IronBrew 2.7.0** generator in
[Obfuscator-Collections/IronBrew2](https://github.com/Obfuscator-Collections/IronBrew2/tree/a66f5bd9871f72176426848b4a7c52d6d99918af/Original%20version), commit
`a66f5bd9871f72176426848b4a7c52d6d99918af`. It does not establish provenance
or support other versions/forks. It never executes the supplied Lua or loader.
The original project's MIT license is retained in `UPSTREAM-LICENSE.txt`.

**This is not a complete deobfuscator.** A source candidate is accepted only
for a deliberately narrow subset; unsupported input is rejected
without writing a partial source file. The result is **unverified**, may differ
from the original or the VM in untested environments, and does not recover
original names, comments or formatting. Forks and arbitrary adversarial
changes cannot be identified reliably from syntactic matching.

```sh
# Extract and hash an XOR-masked compressed VM image candidate.
python3 IronBrew2/image.py INPUT.lua
# Infer a candidate profile from the AST and inspect raw VM data / handler ASTs.
python3 IronBrew2/image.py INPUT.lua --infer-profile --handlers
# Write an unverified, narrow Lua 5.1 source candidate, or fail explicitly.
python3 IronBrew2/image.py INPUT.lua --infer-profile --source candidate.lua
# An instrumented external profile is also accepted for inspection.
python3 IronBrew2/image.py INPUT.lua --profile PROFILE.json --image image.bin
python3 -m unittest discover -s IronBrew2/tests -v
# Optional differential tests run ONLY our trusted synthetic fixtures.
LUA51=/path/to/lua5.1 python3 -m unittest discover -s IronBrew2/tests -v
```

The JSON intentionally labels image, profile and handler information as
candidates. The image is still XOR-masked, not Lua bytecode or source.
`virtual_opcode` values are randomized VM dispatch indices, not Lua opcodes;
some instruction words may be data or part of a superoperator. Handler ASTs
are selected from simple numeric dispatch predicates and are not proof that a
word is executed. Results are not authenticated. Input, output, dictionary,
counts, AST and nesting limits are enforced, but this is not an OS sandbox.

## Source-candidate scope and assumptions

`--source` uses AST matching, not regex: it checks the pinned loader's fixed
helper/deserializer skeleton (with its randomized parameters), the wrapper's
initialization, the executed dispatch branches, and supported handler bodies.
`reference/scaffold.lua` is an AST reference derived from the pinned upstream;
it is parsed as data and never executed. The matcher handles minified and
unminified forms seen in the interim samples. It can still accept unforeseen
or hostile constructions; no semantic proof or authenticity claim is made.

The supported path currently includes moves, constants, global and table
loads/stores, empty tables, boolean/nil loads, arithmetic and unary operators,
fixed-arity calls with either no results or fixed results, fixed returns,
unconditional jumps whose concrete path does not repeat an instruction,
conditional comparisons and truth tests with finite acyclic paths, and a
restricted numeric-for pattern with a verified FORPREP/FORLOOP backedge
and immediate exits from its body.
Some straight-line combinations of these occur in superoperators. Operands
are emitted in order with synthetic register locals; table operations retain
indexing syntax, never a guessed colon call. Calls and metamethod-capable
operations are not dropped or folded. General loops, exits beyond the immediate
enclosing loop, child functions/closures, dynamic argument/result counts, unknown handlers,
line-info wrappers, uncompressed images, and string-encryption variants are
rejected. Some forms of supported operation are still rejected. It does not
support Luau-specific semantics or promise behavior on Lua versions other than
5.1.

The reconstruction removes loader work. Equivalence is therefore **not**
established when standard libraries/globals are missing, replaced or have
side effects, when error/debug/stack-trace behavior is observed, or when an
environment depends on loader execution, instruction timing or allocations.
A modified `unpack` is kept for supported VM calls and returns, but it can make
the VM itself differ from the original program. Literal numbers must be
finite; strings are emitted as fixed-width byte escapes. A supplied profile
is checked against a separate AST inference before source generation. Both
checks remain heuristic. A failure does not modify existing output files.

For a side-by-side inspection of one original, its obfuscated output and the
recovered candidate, see [the synthetic example](examples/README.md).

## Interim fixtures and testing

The small fixtures under `tests/fixtures` are **development samples**, not a
final coverage corpus. Their inputs are synthetic. Outputs use the pinned
original generator's default settings: control flow, compression, mutation
and superoperators enabled, with source-string encryption and line info off.
`lines` explicitly enables line info and `unminified` is the pre-minification
VM (using `simple.lua`); `lines` uses `nested.lua`. The fixtures include
expected serialized image bytes and profiles from
instrumentation, and `unminified.handlers.json` contains the generator's
actual handlers by randomized index.

To run upstream here, a temporary copy was retargeted from .NET Core 2.2 to
3.1, the preview CodePages package reference removed, and executable paths
changed to locally built Lua 5.1 `luac` and LuaJIT. The upstream minifier and
other settings were retained. Instrumentation immediately after
`SerializeLChunk` recorded its `bs`, `PrimaryXorKey`, `IXorKey1`, `IXorKey2`,
`ChunkSteps`, `ConstantMapping`, `PreserveLineInfo` and, for the unminified
sample, each generated handler. Instrumentation does not change serialized
bytes or generation. These temporary build changes are not shipped here.

Tests compare image bytes and inferred profiles with these oracles, compare all
handlers in the unminified fixture against the generator, exercise every
serializer step permutation, check refusals and unrecognized side effects,
and compare synthetic originals, obfuscated programs and candidates in
Lua 5.1. Scenarios include both branch outcomes, nested branches, numeric
loops in both directions, empty and nested loops with immediate breaks, binary strings, fixed
multi-results including nil, custom `unpack`, arithmetic and comparison
metamethods, table access and terminating jumps. For metamethod and replaced
`unpack` scenarios, the candidate is compared with the VM: the upstream VM
can itself differ from the original. A general infinite-loop fixture is
analyzed but never executed; a trusted zero-step numeric loop is run with a
short timeout. These checks do not prove general equivalence or support for
untested opcodes and forks.

Further work includes broader control-flow reconstruction, loops, closures,
remaining handlers and settings, hardening recognition, and only then a
larger independent final corpus and differential testing.
