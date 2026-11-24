# IronBrew 2: experimental static recovery (incomplete)

The Discord bot uses the bundled [AXOM engine](vendor/axom/UPSTREAM.md),
revision `2a98cbbcda5effacb51aee6df76398a6dbf34666`, as requested. It parses
input as data and returns an **unverified candidate**, or rejects unsupported
instructions and uncertain scope cases. It does not run the submitted Lua.
The worker has process limits; these are **not** a filesystem or network sandbox.
The bot additionally checks Lua 5.1 syntax and rejects global identifiers that
look like generated register, parameter or loop names; this can also reject
legitimate globals.

The AXOM engine's reconstruction is not a proof of equivalence. Trusted
synthetic tests cover branches, closures, loops, captured loop locals and
varargs, but many other programs may be unsupported or reconstructed
incorrectly. The pinned public `0391ee1b4c92e0fb` sample produces a Lua 5.1
candidate after static checks, but neither it nor the candidate was executed;
syntax validation is not evidence of behavioral equivalence. Relative-offset
numeric loops from the legacy 2.7.0 generator are recognized with strict
handler matching; 60 trusted synthetic legacy cases matched their VM and source
across five test scenarios. Complex captured register lifetimes and other
unsupported or modified handlers are still rejected. Different environments,
including modified `unpack`, may also change behavior. The bot does not fall
back to the previous engine.

The independent `image.py` CLI described below remains the older experimental
static inspection and narrow recovery implementation, targeting the Original
version of [Obfuscator-Collections/IronBrew2](https://github.com/Obfuscator-Collections/IronBrew2/tree/a66f5bd9871f72176426848b4a7c52d6d99918af/Original%20version)
(commit `a66f5bd9871f72176426848b4a7c52d6d99918af`); its MIT license is retained
in `UPSTREAM-LICENSE.txt`. The following CLI documentation does not describe
the AXOM bot engine.

```sh
# Extract and hash an XOR-masked compressed VM image candidate.
python3 IronBrew2/image.py INPUT.lua
# Infer a candidate profile from the AST and inspect raw VM data / handler ASTs.
python3 IronBrew2/image.py INPUT.lua --infer-profile --handlers
# Write an unverified, narrow Lua 5.1 source candidate, or fail explicitly.
python3 IronBrew2/image.py INPUT.lua --infer-profile --source candidate.lua
# Presentation: raw (default), reconstructed (inferred VM-slot names),
# or optimized (conservative AST cleanup).
python3 IronBrew2/image.py INPUT.lua --infer-profile --source candidate.lua \
  --source-level optimized --recovery-report report.json
# Optional: compile the candidate with Lua 5.1 luac and decompile the resulting
# standard Lua bytecode using the repository's unluac JAR; does not run it.
python3 IronBrew2/bytecode_tools.py candidate.lua --luac /path/to/luac5.1 \
  --java /path/to/java --bytecode-out candidate.luac --unluac-out unluac.lua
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

`--source-level` changes presentation only after the existing matcher accepts
the source. `raw` preserves the register-based output. `reconstructed` names
VM slots and converts matched numeric loops, including nested loops and
negative steps, **only** for small fixed integer bounds and a nonzero fixed
step. It checks the full loop header, rejects body use of control registers,
and requires the hidden counter to be dead or unconditionally overwritten
before a read on loop exit. Other loops remain explicit. `optimized` may remove
numeric setup/visible-index temporaries only when its conservative checks show
they are not needed, and may inline narrowly matched call setups. It retains
all environment lookups, `_unpack`, calls and observable effect order. Valid
ASCII environment keys can use equivalent `_env.name` syntax; keywords and
other strings keep bracket syntax. These are inferred VM roles, not original
names. Optimized output also normalizes a limited set of exact, nonzero
integral decimal literals for **Lua 5.1 double-number semantics**; zero,
negative zero, fractional and large/inexact literals are retained.
Optimized loop counters use collision-free inferred names (`i`, `j`, …), not
recovered originals; a proven constant step of one may be omitted. Dead literal assignments to synthetic register locals
may be removed only when bounded structured liveness proves them dead. On Lua
5.3+ an integer literal can have a different type than a float literal, so
optimized output is not portable to those versions or Luau on this basis.

The report includes bounded structured may-liveness for the generated AST,
per-block def/use links, loop-header live sets, exact checks used for converted
loops, syntactic feature counts and unverified semantic status. Unsupported
liveness statements are treated pessimistically and analysis may stop at its
budget. Per-statement live-after sets now gate narrow call-setup and adjacent
condition-lookup inlining, including loop backedges and breaks. On detected
register captures, shadowing, unsupported statements or flow-budget exhaustion,
readable presentation falls back to the unchanged raw candidate. The report
lists the limited pipeline stages and whether they ran. This is not full SSA,
lifetime splitting, exception/debug-flow analysis,
or a proof of equivalence. Unsupported handler ASTs remain inspectable with
`--handlers`; source generation refuses unsupported reachable instructions.
In particular, the candidate keeps `_unpack`: an environment can replace it
with a function that changes argument count, nil values or side effects, so
replacing it by direct arguments is not generally safe. A separate narrow
AST proof can inline calls in final argument position to an unmodified local
function whose entire body returns fixed numeric indexes of its first table
argument, only for literal table fields and numeric range arguments. This is
not a proof about standard `unpack`, `table.unpack`, arbitrary aliases or the
VM scaffold's dynamic `_unpack`; those calls are retained. `_env` is likewise
not replaced with globals when environment equivalence cannot be established.
The generated example therefore deliberately retains both bindings.

The post-recovery `source_cleaner.py` also removes an `_env` table only when
it is a nonescaping literal table of identically named, already-bound,
unchanged local values, with no mutation, shadowing, dynamic keys or missing
fields. This can yield direct calls to those **local bindings**, not proof that
they are original globals. It also removes a final zero-value chunk return.
For the normal `getfenv` scaffold, no such proof exists; it remains intact.
A proven fixed-index unpack wrapper is deleted only when all uses disappear.
These conservative changes run in optimized presentation; raw and reconstructed
CLI levels remain available. The separate legacy `render_bot_clean` helper
uses runtime assumptions; it is no longer called by the AXOM bot adapter.

Optimized AST reconstruction also eliminates a scoped two-local arithmetic
operand snapshot when its ordered operands are literals or proven in-scope
locals and the only use is a single arithmetic assignment to an uncaptured VM
register. Adjacent proven writes to the same slot can be chained when the next
right operand is a numeric literal; explicit parentheses retain operation order
and metamethod calls are not folded or discarded. Calls, global reads, table
lookups, swapped operands, other uses and intervening statements block these
rewrites. Entirely unreferenced single-local declarations with no initializer or
only a literal initializer can also be removed. Closure captures, shadowing or
incomplete liveness cause the existing raw fallback. Each transformation has a
bounded rewrite count and is reported.

Syntactically stable arithmetic result and zero-initialized additive accumulator
slots can be given collision-free inferred `ib_value_N` and `ib_accumulator_N`
names. Mixed/reused slots retain neutral names. These are usage descriptions,
not original names, type guarantees or lifetime splitting. For the new
[synthetic test](examples/bot-test-new.obfuscated.lua) the conservative CLI
output contains `(i * 7) + 3` and an accumulator update, while preserving the
unknown `_env` and `_unpack` bindings. These details apply to the legacy CLI,
not the AXOM bot adapter.

Source is reparsed and checked for lexically valid break targets with a node
budget. The report labels this `partially-verified-structure`; the overall
semantic equivalence remains **not verified**. These checks are not an
independent VM interpreter or a proof of effects, boundaries or runtime
semantics. `raw` remains available for comparison.

The [initial architecture analysis](ANALYSIS.md) lists current limitations.

### Descriptor-encoded VM inspection (no source recovery)

`--infer-profile` can also recognize and decode a bounded candidate descriptor
format similar to the public DefCon42 generator. The profile is labelled
`descriptor-v1-inspection`, and reports raw virtual opcodes, operands,
constant masks and prototype structure. The descriptor loop is matched against
an AST skeleton; the remaining helper identification is heuristic. A mask
indicates a constant index, not a recovered original opcode. Data slots remain
explicit. `--handlers` selects candidate handler ASTs without executing input.
Neither inspection nor a handler candidate proves semantics or provenance.
The legacy CLI `--source` explicitly rejects this format. The AXOM bot uses a
separate reconstruction path and can accept some descriptor-format fixtures,
but rejects unsupported or uncertain cases.

The untrusted public `0391ee1b4c92e0fb` sample is not redistributed. To run
its pinned static inspection regression, download it separately, verify its
SHA-256 `0391ee1b4c92e0fbe8680212a003bb66781980567f62e2e7f5aab24bf671cc78`,
and set `IB2_PUBLIC_0391` to its path for the unit tests. Four other public
samples can be tested via `IB2_PUBLIC_CORPUS_DIR`; their names and hashes are
pinned in `tests/test_descriptor_inspection.py`. Do not run them as Lua.
The included descriptor fixture is a trusted synthetic program generated
from the pinned DefCon42 source, with the encoded instruction fields checked
against an instrumented serializer oracle. It is not proof of general support.

### Optional luac and unluac

`bytecode_tools.py` is a separate opt-in Lua 5.1 source → standard Lua bytecode
(`luac`) → source (`unluac`) round trip. It reuses the repository's unluac JAR;
install or supply a **trusted** Lua 5.1 `luac` and Java executable separately.
The IronBrew image is not standard Lua bytecode, so the tool accepts a recovered
Lua source candidate, not the VM image. Neither stage executes the Lua chunk.
It enforces output/timeout limits and checks syntax and version, but external
parsers are **not sandboxed**. The unluac result is a separate unverified output:
it may change behavior, fail, or be longer; parsing success is not proof of
semantic equivalence. It never silently replaces the original candidate.

The candidate can be larger than the original because obfuscation/compilation
has discarded original names and structure, and the reconstruction makes VM
registers, control-flow mechanics, environment lookups and unpack behavior
explicit. Shortening them without adequate evidence can change results.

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

The small fixtures under `tests/fixtures` are **development samples**. The
separate [60-sample synthetic validation set](tests/corpus/README.md) also
is not a general or final coverage corpus. Their inputs are synthetic. Outputs use the pinned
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
