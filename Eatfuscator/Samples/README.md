# Versioned synthetic test corpus

Each version directory contains fourteen small inputs authored for this corpus,
the upstream-generated protected artifacts, upstream build-time VM dumps,
and the current static analysis outputs. The `manifest.json` in each folder
records seed, field layout, source/fixture/output hashes and outcome. The
artifact bytes can vary if regenerated because the upstream build also uses
`Math.random`.

- `*.source.lua`: trusted synthetic test input, not recovered from the artifact.
- `*.obfuscated.lua`: protected artifact generated from that input; **do not execute**.
- `*.dump.json`: generator's build-time instruction/opcode oracle, not tool output.
- `*.candidate.lua`: comment-free source-like candidate; not original source or
  proven behaviorally equivalent. It uses the known generator seed and layout.
- `*.pseudo.txt`: comment-free, **non-executable** pseudocode fallback where the
  source-like lifter refuses the input. It is not a recovered program.

The 0.29.0 generator is pinned to commit `0d030f89876f7df6242fd4ea23923195a7cb2307`;
the 0.50.0 generator is pinned to `61beacf29d798bfeb9169a431d7661a1dd3b28f2`.
Both use default Luau targets with `compileGuard: false`. Both corpora contain
fourteen source-like candidates, including a capture-free closure, a by-value
capture, root- and child-mutated cells, repeated dynamic-result calls, a
fixed-result call inside a closure and a simple nested capture. The older nested
pseudocode files are retained as historical output. No full support
or runtime equivalence is claimed. All selected builds use field
layout `1,2,3,0`. The build-time dumps contain decoy prototypes as well as
source-related code; matching all of them does not validate VM execution.

The in-repository test `test_versioned_samples.py` compares all prototype words
and opcode maps to the independent generator dumps, checks file hashes and
reproduces each stored output. Set `LUAC51` to a trusted compiler to add syntax
checks. For a limited print/return semantic oracle, supply trusted checkouts of
both pinned upstream versions with dependencies installed:

```sh
python3 Eatfuscator/tests/randomized/versioned.py \
  --upstream-029 /path/to/0.29.0 --upstream-050 /path/to/0.50.0 \
  --luac /path/to/luac5.1
```

Separately, a 30-input randomized regression for each version matched all
generator instruction dumps and all candidates passed a restricted AST oracle,
including two simple closures per version. A further 12 synthetic closure
cases per version passed the restricted AST print oracle and Lua 5.1 syntax.
The 0.29.0 word unmasker also matched an upstream oracle across all 24 layouts
with 240 synthetic words; the generated corpus itself only uses one layout.
Separate suites of 12 by-value captures, nine root-mutated cells and 12
child-written cell cases, 12 repeated dynamic-result cases and 12 fixed-result
child call cases per version passed restricted AST oracles. Twelve simple nested
closure cases per version also passed a restricted AST oracle and Lua syntax
checking. Unsupported dynamic-result flow and child global lookups are rejected.
These tests do not cover arbitrary inputs or general mutable captures.

The AST oracle is intentionally small and uses the upstream parser, so it is
not independent of the compiler and does not prove equivalence. No protected
artifact, loader, or pseudocode is executed during testing. These limited cases
are not enough to call either version fully supported or publication-ready.
