# Randomized upstream smoke test

`python3 Eatfuscator/tests/randomized/run.py --upstream /path/to/Eatfuscator --luac /path/to/luac`

Add `--optimize` to test the AST optimizer, or `--readable` to test the
source-like presentation pass. These options are mutually exclusive.

Requires Node, Python 3, the pinned upstream commit recorded in the sample manifest,
and a trusted Lua 5.1 `luac`. The script creates its own temporary directory and
cleans it up. Optional `--workdir PATH` retains inputs, generated artifacts,
upstream bytecode dumps, candidates and results for investigation. Do not run the
artifacts or loader. Upstream is used as a code generator and parser; the Lua
source is interpreted only by a tiny whitelist AST oracle, not executed. `luac`
checks syntax with `-p` only.

The generator uses Python seed 114922 and 130 distinct build seeds. Its 100
straight-line and 30 out-of-subset cases are small templated examples, not an
exhaustive fuzzing campaign. Random strings and seeds are repeatable, but the
upstream generator also uses `Math.random`, so byte-for-byte builds need not be
repeatable; retain artifacts if investigating an error. The field layouts are
read directly from the generator (they happen to be identical in this upstream
code path). The VM's root-path interpretation, globals, and host assumptions
remain unverified; an AST match in this subset is not a proof of equivalence.
The builds use the upstream default Luau target with `compileGuard: false`; no
other targets or guard configurations are covered by this smoke test. The AST
oracle's parser is upstream's `luaparse`, also used by its compiler, and is not
an independent parser. When `--optimize` is supplied, the optimizer itself uses
the separate in-repository Luast parser; the oracle also models parenthesized
call results and dot-style string method lookups.

A subsequent run with `--optimize` likewise matched 130 upstream dumps and all
90 accepted candidates in the restricted AST oracle; 40 cases were rejected.
All 90 parsed with Lua 5.1 `luac -p` and compiled with the pinned upstream's
`luau-compile --null`, without running them. No optimization was skipped in
that run. Separate fixed synthetic runtime fixtures compared observations on
Lua 5.1, Lua 5.4 and Luau, including metamethods and multiple returns. These
results do not establish behavior on arbitrary programs or layouts.

## Compatibility smoke test: upstream 0.50.0

A separate `--readable` run against clean upstream commit
`61beacf29d798bfeb9169a431d7661a1dd3b28f2` (package 0.50.0) produced
130/130 matching decoded instruction dumps (7,402 words); 112 candidates
passed the restricted AST print oracle and Lua 5.1 syntax check, while 18
conditional, loop and closure cases were explicitly rejected. All builds used
layout `1,2,3,0`. The seed and layout were supplied by the generator, not
recovered from the artifact. This does not validate execution, host or
anti-tamper behavior, arbitrary programs, other layouts or configurations,
or prove recovered source equivalence. No generated Lua artifacts were run.

To repeat this compatibility test, use a trusted checkout at that exact commit,
install its dependencies, and pass the explicit revision override:

```sh
python3 Eatfuscator/tests/randomized/run.py --upstream /path/to/Eatfuscator \
  --upstream-revision 61beacf29d798bfeb9169a431d7661a1dd3b28f2 \
  --luac /path/to/luac --readable
```

The revision check compares HEAD only; ensure the trusted checkout and its
dependencies are unmodified. Without the override, the original manifest pin
remains in effect.

### Independent 30-sample run

A second run used a different synthetic random seed, 20 straight-line cases and
10 additional cases. All 30 instruction dumps matched (1,751 words); 24 source
candidates passed the restricted oracle and `luac -p`, and six conditional,
loop and closure cases were explicitly rejected. There were no unexpected
errors in this run. All 30 used layout `1,2,3,0`. These results have the same
limitations above and do not establish full deobfuscation or runtime equivalence.
The [results manifest](results/v050-smoke-30.json) records the input sources,
build seeds, layouts, artifact and dump hashes, and per-sample outcomes; artifacts
are not checked in. Recreate the run with the command above plus
`--random-seed 20261116 --linear-count 20 --outside-count 10`. As the generator
uses `Math.random`, regenerated artifact hashes may differ.

### Explicit 0.51.1 profile smoke test

Against upstream commit `976af8803fe3f5cb11102980044442b1c0c87df4`, 20
synthetic inputs using `--profile 0.51.1` and the generator-provided seeds and
layouts matched 20 upstream opcode/word dumps (1,056 words) and 20 restricted
AST print-oracle candidates; candidates passed Lua 5.1.5 syntax checks. The
first attempt used a Lua compiler shim without `-p` support and failed syntax
checks; the recorded successful run used the real Lua 5.1.5 compiler. This is
not full devirtualization or a runtime equivalence proof. The generated protected
wrapper did not run in the separate simulated Env. Reproduce with:

```sh
python3 Eatfuscator/tests/randomized/run.py --upstream /path/to/Eatfuscator \
  --upstream-revision 976af8803fe3f5cb11102980044442b1c0c87df4 \
  --profile 0.51.1 --luac /path/to/luac --linear-count 20 --outside-count 0 --readable
```

### Fixed-return smoke test

`returns.py` generates ten additional small trusted synthetic programs against
0.50.0 and compares fixed return values, including nil slots and duplicate
values, with a fail-closed AST interpreter. It also checks candidate syntax with
`luac -p`. It does not execute the generated Lua, and the AST parser is the
upstream compiler's parser, not an independent implementation. Ten of ten
passed in the recorded run; this is not a general semantic proof.

```sh
python3 Eatfuscator/tests/randomized/returns.py --upstream /path/to/Eatfuscator \
  --luac /path/to/luac
```

### Constant-branch support

After adding conservative constant-branch selection, a fresh 0.50.0 readable
run of the same 30-input test matched all 30 instruction dumps and 26 restricted
print-oracle candidates; four loop and closure cases were explicitly rejected.
A repeat of the 130-input run matched all instruction dumps and 118 restricted
print-oracle candidates, with 12 loop and closure rejections. All builds used
layout `1,2,3,0`, with seed and layout provided by the generator. The earlier
30-sample manifest records the outcomes before this change.

`branches.py` additionally builds 22 small synthetic branch cases covering six
numeric comparisons with true and false outcomes, plus nil, boolean and zero
truthiness. All 22 passed `luac -p` and a small AST print oracle. It runs no
artifacts and uses the upstream parser, so it is not a general runtime or
independent-parser equivalence test. Reproduce it with:

```sh
python3 Eatfuscator/tests/randomized/branches.py --upstream /path/to/Eatfuscator \
  --luac /path/to/luac
```

### Numeric loop support

After bounded exact-integer numeric loop unrolling was added, the same 30-input
0.50.0 smoke test matched 30 instruction dumps and 28 print-oracle candidates,
with two closure cases explicitly rejected. A fresh run of the 130-input suite
matched 130 instruction dumps and 124 print-oracle candidates, with six closure
rejections. Both runs supplied generator seed and layout; only layout `1,2,3,0`
was observed. These AST checks do not establish general runtime equivalence.

`loops.py` adds 12 small synthetic loop fixtures: ascending and descending,
non-unit steps, zero and one iterations, negative values, nested loops and
print ordering. All 12 passed `luac -p` and the restricted AST print oracle.
A separate trusted handwritten instruction fixture was also compared with a
Lua 5.1 interpreter. No generated protected artifacts or loaders were run.
Run the generator test with:

```sh
python3 Eatfuscator/tests/randomized/loops.py --upstream /path/to/Eatfuscator \
  --luac /path/to/luac
```

### Direct snapshot captures

`capture_closures.py` generates 12 synthetic direct, immutable capture cases
and three unsupported dynamic-flow, child-global or nested capture cases against
each pinned release. The 12 candidates passed Lua 5.1 syntax and a restricted
AST print oracle; the three unsupported cases were explicitly rejected without
partial source.
The small oracle models these selected immutable captures as snapshots and
is not a general model of Lua closure mutation or lexical scope. Upstream's
parser is not independent. Protected artifacts are not executed.

```sh
python3 Eatfuscator/tests/randomized/capture_closures.py \
  --upstream /path/to/Eatfuscator --luac /path/to/luac
# For 0.29.0 also pass:
# --upstream-revision 0d030f89876f7df6242fd4ea23923195a7cb2307
```

### Root-mutated direct cells

`mutable_cells.py` checks nine synthetic programs for each pinned version where
root code updates a direct captured cell and a simple child reads it, including
nil, shared captures and root reads. A restricted AST interpreter tracks lexical
bindings and simple table cells; it does not run Lua artifacts and supports only
the selected constructs. All nine passed the oracle and Lua 5.1 syntax for each
version. A separate handwritten VM-instruction fixture checks cell sharing and
identity with trusted Lua 5.1. The AST parser is upstream's, not independent;
these checks do not prove general equivalence. Dynamic child calls and nested
capture chains are still rejected.

```sh
python3 Eatfuscator/tests/randomized/mutable_cells.py \
  --upstream /path/to/Eatfuscator --luac /path/to/luac
# For 0.29.0 also pass:
# --upstream-revision 0d030f89876f7df6242fd4ea23923195a7cb2307
```

### Child-written direct cells

`child_writes.py` checks 12 small programs per pinned release with simple child
cell reads/writes, arithmetic, repeated calls, shared captures and nil values.
Each candidate passed Lua 5.1 syntax and the restricted AST interpreter; the
upstream parser is not independent and no protected artifacts are executed.
A trusted handwritten VM fixture additionally checks that a cell read is
snapshotted before a later write and that multiple return values are preserved.
This does not establish general equivalence; nested closures and dynamic child
calls remain unsupported.

```sh
python3 Eatfuscator/tests/randomized/child_writes.py \
  --upstream /path/to/Eatfuscator --luac /path/to/luac
# For 0.29.0 also pass:
# --upstream-revision 0d030f89876f7df6242fd4ea23923195a7cb2307
```

### Repeated dynamic-result calls

`repeated_dynamic.py` tests 12 synthetic programs per pinned release that use
multiple dynamic-result calls immediately consumed by outer calls, with changing
captures, repeated calls, nil and fixed arguments. All candidates passed the
restricted AST print oracle and Lua 5.1 syntax. A separate trusted handwritten
instruction fixture tests result counts, nil slots and call ordering in Lua 5.1;
additional tests reject unproven register reads and unsupported dynamic flows.
The upstream parser is not independent, and no protected artifacts are executed.
These tests do not prove general correctness.

```sh
python3 Eatfuscator/tests/randomized/repeated_dynamic.py \
  --upstream /path/to/Eatfuscator --luac /path/to/luac
# For 0.29.0 also pass:
# --upstream-revision 0d030f89876f7df6242fd4ea23923195a7cb2307
```

### Fixed-result calls in child closures

`child_calls.py` tests 12 synthetic programs per pinned release that call
functions passed as parameters or captured from the root. It covers zero- and
one-result calls, arguments and nil values, local VM cells, and call ordering.
All candidates passed the restricted AST print oracle and Lua 5.1 syntax. A
separate trusted handwritten VM-instruction fixture checks callback side effects,
cell snapshots and one-result adjustment. Calls with dynamic argument or result
counts, child global lookups and nested closures are still rejected. Upstream's
parser is not independent and no protected artifact or loader is executed.

```sh
python3 Eatfuscator/tests/randomized/child_calls.py \
  --upstream /path/to/Eatfuscator --luac /path/to/luac
# For 0.29.0 also pass:
# --upstream-revision 0d030f89876f7df6242fd4ea23923195a7cb2307
```

## Earlier readable run (before constant-branch support)

With the expanded root-path lifter and `--readable`, the same 130 synthetic
inputs and distinct seeds yielded 130/130 matching instruction dumps, 112/112
accepted candidates matching the restricted AST print oracle and passing Lua
5.1 syntax, and 18 explicit rejections. The rejections are six conditional,
six loop and six closure examples; these are not claimed to be supported.
See the [v2 corpus](../../../tests/eatfucator/v2/README.md). The oracle covers
only the generated ASCII strings, selected string functions, small numbers,
booleans, nil and basic table contents. It is not a general Lua interpreter.

## Earlier recorded run

Using upstream `06e542b4e01e40c21dbb49f2ac9e062359664f0b`, Lua 5.1.5
`luac`, and the command above:

- 130/130 artifacts were generated and all decoded prototype instructions and
  opcode maps matched the upstream build-time dumps (7,402 words total).
- 90/100 straight-line examples produced source candidates. Each passed
  `luac -p` and matched the original's print arguments in the restricted AST
  interpreter. The interpreter models only these ASCII strings, lengths,
  concatenations, selected string methods, calls and multiple returns.
- The other 10 straight-line examples were explicitly rejected for unsupported
  `LOADBOOL` or `UNM`; 30/30 control-flow, function, table and arithmetic cases
  were explicitly rejected. No silent mismatch, syntax error, or timeout was
  observed.
- All 130 builds used layout `1,2,3,0`, despite different build seeds, so this
  run does not establish coverage of other instruction layouts. Source recovery
  still requires the seed and layout to be supplied; this test obtains both from
  the generator.
- The normal test suite passed 84/84 with the upstream checkout and trusted
  compiler configured. The randomized check is separate from that suite.

Example from build seed `2223298414` (layout `1,2,3,0`):

```lua
-- Input
local a = "21"
print(#a, a:byte(1, #a))
```

```lua
-- Candidate; not proven equivalent
local value_1 = "21"
local global_2 = print
local method_3 = (value_1)["byte"]
local value_4 = 1
global_2(#value_1, method_3(value_1, value_4, #value_1))
return
```

An initial real-generated sample exposed a needless rejection when an
unconditional relocation jump separated a dynamic-result call from its outer
call. The renderer now follows such jumps on its validated linear trace; a unit
regression also checks that a later unsafe register read and a conditional branch
are rejected. This is a limited smoke test, not evidence of general publication
readiness or equivalence across arbitrary inputs and environments.
