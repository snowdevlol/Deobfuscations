# Arena Cleaner — Arena Devs

An early static analysis and conservative post-processing workspace for Lua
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
interfaces. No external assets are used. The editor, clean, copy, download,
line comparison, and JSON report controls all operate on the real API. Reports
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
- A conservative symbol analysis counts declarations and renames only a unique,
  generated local with a meaningful hint explicitly present in source. It
  retains closure references, excludes global identifiers, fields, string keys,
  and ambiguous same-name declarations. Reused locals without a single source
  hint stay unchanged. Inferred labels are not recovered original names. Lua
  debug/introspection may observe renamed locals.
- Source-range edits preserve existing formatting and comments. There is no
  formatter, dead-code remover, CFG recovery, VM devirtualizer, inference of
  absent constants, or rewrites to/from `GetService` in this first slice.
  Guards, calls, multiple returns, varargs and table entries are untouched.
- Tables, functions, branches, loops and explicit unresolved identifier
  occurrences are analyzed. The report detects limited *syntactic* table
  repetition but does not infer equal runtime values or delete anything. Counts
  of unresolved markers are lower bounds; the absence of markers does not mean
  the source is complete. Unresolved locations and table details are capped and
  mark truncation explicitly.
- Reports include input/output SHA-256, stats, per-rename source spans (UTF-16
  code-unit offsets, end exclusive) and line/column, all applied transformations,
  removed statement list (currently empty), preserved statement count, unresolved
  marker locations and warnings. `PARTIAL` means explicit unresolved markers
  were detected; otherwise confidence is `UNVERIFIED`. Neither is proof of
  equivalence. `VERIFIED` and `HIGH` are intentionally not emitted.

The long PSU example supplied by the user contains missing arguments and
uninitialized registers; its original URL, original hook, and exact calls
cannot be derived from those lines alone. This tool will not invent a
`Humanoid` argument or replace direct property access with a service call. A
real obfuscated input and raw unluac output are needed to trace whether the PSU
VM decoder omitted information. This implementation is not integrated into the
PSU bot pipeline; its older post-processing stage remains separate.

## Tests

```sh
npm test
```

Tests cover AST parsing, closures, shadowing, collision avoidance, comments,
varargs, large repeated tables, explicit unresolved markers, unsupported Luau
syntax, and the actual HTTP worker API, using synthetic input as data only.
