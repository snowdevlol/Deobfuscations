# Hercules decompiler: current state and handoff

The code on this branch improves the **unverified candidate** output. It does
not implement a complete high-level Hercules decompiler and must not be called
one. The bot still treats partial candidates as `.candidate.txt`, not verified
source, and falls back to `.constants.txt` when no root candidate is available.

## Current work

- `vm_reconstruction.py` lifts candidate instructions to statements and CFG
  edges. The optional compact path recognizes acyclic backward-address jumps,
  combines consecutive uncaptured global/member lookups, and uses bounded
  liveness to inline proven-dead literal and register-copy call arguments, remove dead literal
  writes, fold fresh literal-only tables, and skip unobservable open-result
  register mirrors. Zero-capture closures avoid cell wrappers, and bounded
  single-header cycles with terminal exits can be emitted as structured loops
  and branches without removing their effects. Other cycles retain the
  dispatcher. Nested closure indentation is retained.
- `readable_liveness.py` is conservative: unrecognized instructions and open
  call ranges remain barriers unless a validated single-entry chain has a
  conservative summary; conditional result writes never count as definite
  kills. Captured registers are excluded by the caller. A
  bounded may-open cell analysis tracks CLOSE, falling back to the global set.
  Later CLOSURE captures count as reads for liveness.
- `test_readable_preview.py` and `hercules-readable-luau.test.js` exercise
  synthetic calls, side effects, closures, branches, and multiple returns;
  unknown inputs are never executed.
- For the pinned 2142 sample, the candidate still contains explicit
  `__herc_pc`, capture cells and VM bindings. `2142-investigation.md`
  documents a specific known discrepancy between its wrapper and the generic
  candidate translation; the other decompiler's text is not ground truth.

## Remaining work

1. Lift typed expressions, statements and lexical scopes from instructions,
   not by regex over generated Lua. Preserve side-effect and evaluation order.
2. Structure reducible loops and joins while keeping a bounded dispatcher
   fallback for irreducible or unsupported graphs; maintain capture lifetimes,
   short-circuit behavior, varargs, and open/multiple return counts.
3. Verify each wrapper's opcode and constant semantics before emitting claims
   about behavior. The 2142 wrapper appears to overwrite an instruction field
   used by its table handler; the 0122 sample retains four unresolved constant
   references. Do not invent values or rely on Claude's guessed source.
4. Validate using trusted synthetic pairs and behavior comparisons in Lua 5.1
   and Luau, including mutable upvalues, metamethods, errors and nils. Static
   syntax validation alone does not prove equivalence or Roblox compatibility.
5. Keep status, diagnostics, resource limits, constants fallback and unverified
   warnings; do not execute unknown samples or their network payloads.

Example test command, with a locally built Lua 5.1 runtime and optional pinned
inputs configured, is:

```
HERCULES_TEST_LUA51=/path/to/lua HERCULES_TEST_LUAC51=/path/to/luac \
HERCULES_2142_SAMPLE=/path/to/sample.lua HERCULES_0122_SAMPLE=/path/to/0122.lua \
python3 -m unittest discover -s Hercules/tests -q
```

The sample input may be unavailable outside the current session; its SHA-256
and static findings are recorded in `2142-investigation.md`.
