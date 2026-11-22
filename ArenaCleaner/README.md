# Arena Cleaner — Arena Devs

A static analysis and conservative post-processing workspace for Lua
decompiler output. **Not a deobfuscator, complete source reconstruction, or
semantic-equivalence verifier.** No Lua source is executed, loaded as code, or
sent to URLs contained in it. The HTTP service accepts source sent by its user;
run it in a trusted environment and do not expose it publicly without adding
authentication, TLS, rate limits and operating-system isolation.

## Run

Requires Node.js 20+. From this directory:

```sh
npm ci
npm start
```

Open the listed port. `PORT` selects the port; the server listens on all
interfaces. No external assets are used. The editor, clean, copy, download, line comparison, progress indicator, AST,
variable mapping, unresolved, flow, transformation and JSON report viewers all
operate on the actual API response. Viewer output is capped; report download
retains the complete (bounded) response. Reports
are held in memory in the browser and downloaded only on request; the server
does not persist source files.

```js
import {clean} from './src/cleaner.js';
const result = clean('local v1 = game:GetService("Players")\nreturn v1', {dialect:'lua51'});
// result.ok, result.code, result.report
```

`clean` is synchronous and meant for trusted embedding. The UI uses a worker
with a 15-second deadline, 1 MiB input limit, AST limits, and a V8 old-heap
limit (not a hard total-memory limit). The worker is not a security sandbox.

## Current behavior

- A real luaparse AST and scope flags support Lua 5.1, 5.2 and 5.3 syntax as
  implemented by luaparse. Luau mode parses a Lua 5.2-compatible subset, rejects
  goto/labels, and **does not validate complete Luau syntax**. Type annotations,
  compound assignment, Lua 5.4 attributes and other unsupported forms fail
  closed. Lua 5.4 is not supported. Successful subset parsing is not a full
  dialect conformance check.
- Lexical scope analysis records declarations, reads, writes, captures and
  upvalues, including `repeat` condition scope, for-loop iterators, initializers,
  closures and implicit method `self`. Renaming is still deliberately more
  conservative: only a globally unique generated spelling with a single explicit
  hint is renamed, and bindings are cross-checked. Ambiguous shadowed names and
  reused registers are retained; the engine does not yet rename distinct
  shadowed bindings independently. Inferred labels are not original names. Lua
  debug/introspection may observe renaming.
- Source-range edits preserve existing formatting and comments. There is no
  formatter, dead-code remover, control-flow rewriting, VM devirtualizer,
  inference of absent constants, or rewrites to/from `GetService` currently.
  Guards, calls, multiple returns, varargs and table entries are untouched.
- Reports include bounded lexical scopes, captures, AST node types and original
  spans, syntactic PSU-style indicators, table literal types, simple numeric
  sequence/period analysis and lexical table references. Repeated expressions
  are not assumed equal at runtime or removed. Syntactic table bindings do not
  prove which object a later reference observes.
- Explicit unresolved markers are bound to their lexical definitions where
  possible. The graph records syntactic possible assignment dependencies and
  call/return impacts. It does **not** model reaching definitions, runtime taint,
  parameters, heap mutation or interprocedural flow; missing edges are not proof
  of safety. Candidates are empty rather than invented. Marker counts are lower
  bounds and are occurrence counts, not distinct unknown values.
- A bounded intraprocedural structured CFG represents branches, loops, breaks
  and returns. Only literal truth is used to prune edges. Goto/labels cause
  reachability to be reported as unknown; exceptional exits and interprocedural
  calls are not modeled. The separate dead-code report identifies structurally
  unreachable statements but classifies the rest as unknown; it never removes
  anything. CFG, AST, table, scope and unresolved details have explicit caps.
- Reports include input/output SHA-256, stats, per-rename source spans (UTF-16
  code-unit offsets, end exclusive) and line/column, all applied transformations,
  removed statement list (currently empty), preserved statement count, unresolved
  marker locations, per-edit evidence, limitations and warnings. A reparse and
  structural comparison confirms only intended identifier edits, not runtime
  equivalence. `PARTIAL` means explicit unresolved markers were detected;
  otherwise confidence is `UNVERIFIED`. Neither is proof of equivalence.
  `VERIFIED` and `HIGH` are intentionally not emitted.

The long PSU example supplied by the user contains missing arguments and
uninitialized registers; its original URL, original hook, and exact calls
cannot be derived from those lines alone. This tool will not invent a
`Humanoid` argument or replace direct property access with a service call. A
real obfuscated input and raw unluac output are needed to trace whether the PSU
VM decoder omitted information.

The PSU bot now runs this cleaner on the candidate *after* the existing PSU
cleanup/formatter. It sends one source file and a Discord result component with
only Arena Cleaner rename counts, unresolved marker occurrences and confidence.
The count does not cover the older cleanup. If this stage fails or is missing,
the validated previous candidate is retained and the component says the analysis
was unavailable. It does not execute the input. Packaging was updated but a
Docker image build and real PSU end-to-end run have not been verified here.

## Tests

```sh
npm test
```

Tests cover AST parsing, closures, shadowing, collision avoidance, comments,
varargs, large repeated tables, dependency graph, conservative CFG, unsupported
Luau syntax, and the real HTTP/PSU worker paths, using synthetic input as data.
There is no streaming/incremental parser or cache yet. Inputs remain capped at
1 MiB (512 KiB in PSU), the AST at 100,000 nodes/30,000 statements, and analysis
has explicit report caps; limits are not an OS sandbox. The original and output
are parsed separately to verify edits, so parsing is not incremental.
