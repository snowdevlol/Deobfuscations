# lua-readable — experimental S1 foundation

Standalone Node.js 20+ static Lua reading aid. Install the pinned dependency
with `npm ci`; no network or filesystem access is performed by the library
itself. Input and transformed Lua are data: neither is evaluated or executed.

```js
import { decompile } from './src/index.js';
const result = await decompile('local L0_1 = 1\nreturn L0_1', {target: 'lua51'});
// result.ok, result.code, result.report, result.diagnostics
```

This is **not yet the full S1/S2/S3 specification**. The current foundation
uses luaparse's Lua 5.2 AST and detects unluac-style locals, ExFuscator-style
identifiers, and other parseable Lua. It rejects unsupported syntax rather than
print a guessed program. Plain Luau features not understood by luaparse fail
parsing. A limited structuring pass handles uniquely targeted forward skips,
closed if/else diamonds, and conditional backward loops in the same block when
there are no extra control transfers, local declarations or nested functions in
the affected region. Literal string/number while conditions become `true`.
Unmatched goto is retained for Lua 5.2. For lua51/luau, a fallback can convert
flat same-function labels, direct gotos and single-branch conditional gotos to
a dispatcher loop, if local declarations are safely confined to the function
prelude and no unsupported control transfer occurs. It preserves statements,
including unresolved guards and placeholders; this is not devirtualization or
proof of equivalence. Other goto shapes are rejected. `UNSUPPORTED_SYNTAX` can
include conservative false positives for parentheses affecting multi-return arity.

Implemented: local self-copy removal; narrowly guarded method and global-call
rewrites; adjacent single-use literal propagation for generated locals in a
straight-line chunk; collision-avoiding generic names; and a limited AST printer.
The unresolved pass marks a read of an explicitly uninitialized generated local
in a straight-line chunk with a fresh `unresolved_N` local. The placeholder is
nil like the original Lua local: it does not restore the original value, and its
count identifies potential missing values rather than proving they were lost.
Branches, loops, functions, goto, and duplicate generated declarations are not
analyzed by this pass and keep the unresolved count `unknown`. Existing comments
are stripped. Parser round-trip is checked but is not an equivalence proof.
Call rewrite and local removal assume ordinary Lua semantics (debug hooks and
stack inspection may observe differences). The program does not recover lost
the original values, infer meaningful names, reconstruct general VM CFGs, or
handle the requested hello fixture yet. In unanalysed cases the header reports
`unknown`, intentionally differing from the requested numeric header instead of
claiming a count that has not been established.

`decompile` is asynchronous because analysis is performed in a worker thread.
Options currently implemented: `target: 'lua51' | 'lua52' | 'luau'`,
`names: 'off' | 'safe' | 'aggressive'` (safe and aggressive are currently
identical), and boolean `structure`, `normalize`, `unresolved`, `calls`, `exprs`,
`namesPass` and `dispatcher` flags. The `structure` counter counts transformed regions and constant loops;
`unstructured` counts remaining goto/label nodes, not distinct regions.
Input is bounded at 1 MiB, AST at 100,000 nodes and 30,000 statements, output
at 8 MiB, and worker time at 20 seconds. V8 old-generation worker heap is
limited to 512 MiB, **not** a hard limit on total process memory. Errors contain
fixed codes and at most numeric locations/counts, never input text.

The PSU plugin tries this tool on the already-decompiled Lua and otherwise
uses the previous PSU cleaner. It does not change the PSU engine and cannot fix
unsupported PSU instructions that prevent the production of Lua. The raw
unluac reconstruction is retained by the existing bot integration.

Remaining stages: extend S1's lost-value dataflow beyond straight-line chunks,
expression/call/table and
semantic naming passes; implement S2's proven CFG structuring and safe target
lowering; then S3's CLI, dedicated bot adapter, full limits and comprehensive
fixture/property tests. No user output or sample has been executed.
