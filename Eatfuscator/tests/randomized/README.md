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

## Current readable run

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
