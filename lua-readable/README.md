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
flat same-function labels, direct gotos and conditional branches with
terminal gotos to a dispatcher loop, if local declarations are safely confined to the function
prelude, the conservative local-count bound allows a state variable, and no
unsupported control transfer occurs. It preserves statements,
including unresolved guards and placeholders; this is not devirtualization or
proof of equivalence. Other goto shapes are rejected. `UNSUPPORTED_SYNTAX` can
include conservative false positives for parentheses affecting multi-return arity.

Implemented: local self-copy removal; narrowly guarded method and global-call
rewrites; adjacent fresh-table field assembly with literal/local values; adjacent
single-use literal propagation for generated locals in a straight-line chunk;
separate literal propagation inside eligible straight-line blocks; collision-avoiding generic and limited semantic names; and a limited AST printer.
For an adjacent `tmp = receiver; receiver = receiver.method; receiver =
receiver(tmp, ...)` sequence inside a function, the call pass can emit
`receiver:method(...)` only when the local declarations and uses are
unambiguous, the temporary has no other uses, and the receiver is not captured
by a nested function. Other arguments are left unchanged; the tool does not
infer a missing `WaitForChild` argument. Repeated generated callback parameters
can receive distinct collision-safe positional labels or an inferred label from
a sole property assignment (for example, `walkSpeed`), including when that
parameter name is unique. Readable names can also be inferred from explicit
`Character`/`Humanoid` member accesses and literal `WaitForChild`,
`FindFirstChild`, or `FindFirstChildOfClass` arguments. Such labels describe
usage, not recovered original names; shadowing and captures are conservatively
excluded. The `values` pass propagates only literals already explicitly present
in the input, keeps their assignments, and invalidates facts at control-flow
boundaries or writes. It excludes captured, shadowed, non-dominating and upvalue
bindings; it cannot reconstruct a constant absent from the input. An adjacent
local register assignment of a global function followed
by a call back into the same register can also be combined when the register
is not captured or read by the arguments; no statements are reordered. The same
rule supports an adjacent field or indexed callable assigned back to the same
register, provided the lookup does not read that register. Lookup remains
before argument evaluation, and shadowed or captured registers are excluded.
Fresh-table assembly reports `table_iteration_order`: it assumes consumers do
not depend on a particular iteration order, which Lua does not guarantee.
The unresolved pass marks a read of an explicitly uninitialized generated-style
local (including `v` followed by digits) with a fresh `unresolved_N` local in a
straight-line chunk or function. It also handles simple if/do blocks when no
nested local declarations or unsupported control transfers occur; after a
branch, a value is marked only if it is uninitialized on every analyzed path.
For while/repeat loops it marks only locals with no possible writes in any
iteration. Numeric/generic for loops are opaque: their possible writes are
tracked conservatively but their bodies and iterators are not rewritten.
The placeholder is nil like the original Lua local: it does not restore the
original value, and its count identifies potential missing values rather than
proving they were lost. Goto, nested captures, nested local declarations, and
ambiguous shadowing are not analyzed. The overall unresolved count remains `unknown` if full-chunk
analysis is incomplete, even when the pass found some placeholders in a
function; the pass counter records those partial findings. Existing comments
are stripped. The formatted AST is reparsed and structurally compared with the
transformed AST, including identifier binding flags, with equivalent call-sugar
and generated negative-literal normalization. This detects many printing errors
but is not proof that the transformations preserve behavior.
Call rewrite and local removal assume ordinary Lua semantics (debug hooks and
stack inspection may observe differences). The program does not recover lost original values, reconstruct general VM CFGs,
or produce the requested exact `hello_lift.lua` result. Its dispatcher can
render the fixture without goto, but preserves its unresolved guard, calls and
other placeholders. In unanalysed cases the header reports
`unknown`, intentionally differing from the requested numeric header instead of
claiming a count that has not been established.

`decompile` is asynchronous because analysis is performed in a worker thread.
Options currently implemented: `target: 'lua51' | 'lua52' | 'luau'`,
`names: 'off' | 'safe' | 'aggressive'` (safe and aggressive are currently
identical), and boolean `structure`, `normalize`, `unresolved`, `calls`, `exprs`,
`namesPass`, `values`, `dispatcher`, and `header` flags. Setting `header: false`
emits Lua without the three tool-generated header lines; the report remains
available through the API. The default keeps the header. The `structure` counter counts transformed regions and constant loops;
`unstructured` counts remaining goto/label nodes, not distinct regions.
Input is bounded at 1 MiB, AST at 100,000 nodes and 30,000 statements, output
at 8 MiB, and worker time at 20 seconds. V8 old-generation worker heap is
limited to 512 MiB, **not** a hard limit on total process memory. Errors contain
fixed codes and at most numeric locations/counts, never input text.

CLI (the report is JSON on stderr; errors use fixed codes and optional numeric
line/column only):

```sh
node bin/lua-readable.js input.lua -o output.lua --target lua51 --names safe --report
```

Implemented switches include `--no-structure`, `--no-dispatcher`,
`--no-normalize`, `--no-unresolved`, `--no-exprs`, `--no-values`,
`--no-calls`, and `--no-names`. Other switches/passes are rejected rather than silently ignored.
The CLI rejects identical paths, symlink outputs and output hardlinks to input.
It checks an open output file before truncation, but output writes are not atomic:
a write error can leave a partial output. It is not a sandbox against hostile
concurrent changes to directories or the filesystem.
The exported async `forDiscord(source, options)` in `src/bot-adapter.js`
returns either a fixed filename and buffer with a fixed numeric status, or a
fixed error status; it does not access files or the network.

The PSU plugin uses the adapter on the already-decompiled Lua and otherwise
uses the previous PSU cleaner. It does not change the PSU engine and cannot fix
unsupported PSU instructions that prevent the production of Lua. The PSU bot
returns one headerless source attachment with a Discord result message on success. A marked raw unluac result
is retained internally for the duration of the job, but is not attached in the
Discord response. The source remains an unverified candidate; removing the
header does not recover missing values or prove equivalence. When the unluac
source contains comments, the PSU plugin keeps that source unchanged (apart
from removing its internal marker) and skips formatting to preserve the comments.

Remaining work: extend lost-value dataflow to more control-flow and captured
scopes, expression/call/table and semantic naming passes, CFG structuring and safe target
lowering. The CLI and adapter exist but the requested full limits and
comprehensive fixture/property tests are not complete. Luau-specific syntax is
not supported by luaparse, and the memory guard is not an OS sandbox. No user output or sample has been executed.
