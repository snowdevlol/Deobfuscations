# Advanced decompiler validation

This report concerns Clyde V2 only, not arbitrary protectors or Lua bytecode.
Execution is evidence for the tested inputs, not a proof of general equivalence.
All programs in `test/advanced_validation_test.js` are trusted synthetic inputs;
this suite does not execute a protected payload.

## Findings and corrections

* Nested functions formerly reused `p0`, so a child parameter could shadow an
  ancestor parameter captured as an upvalue. Parameters are now unique across a
  lift, including multiple nesting levels.
* A child assigning an upvalue could lose its write as an apparently dead local
  store. Captured bindings are now excluded from dead-store elimination and
  literal propagation, including bindings created by straight-line close.
* The verified fixture's upvalue read handler is `box and box[1] or nil`:
  a stored `false` reads as `nil`. Writes still store the actual value. This is
  an observable VM behavior, not the usual Lua lexical-variable semantics.
* Empty conditions cannot be removed merely because their operands look like
  expressions: indexing and operators can call metamethods or raise. The purity
  check now removes only expressions guaranteed not to do either.
* A statement beginning with a parenthesized expression can attach to the
  previous statement. The emitter inserts a separator where necessary, without
  generating an empty first statement, which Luau rejects.

## Three reproducible before/after samples

The JSON inputs and actual emitted snapshots are in `test/fixtures/advanced/`.
The `before` files were produced with commit `a20bd42`; `after` files are checked
against the current decompiler by the advanced test. The following checks were
executed on both Luau 0.747 and Lua 5.4.8:

| Sample | Check | Before | After | Reconstruction |
| --- | --- | --- | --- | --- |
| `nested` | capture 11, pass 22 to child, return both | **fails** (22, 22) | passes (11, 22) | unique parameter names preserve binding identity |
| `shared` | old closure observes 2; closure after close observes 3 | passes | passes | still explicit locals; upvalue reads now reproduce false-to-nil behavior |
| `branch` | constant true chooses return 1 | passes | passes | reduced to `return 1`; no claimed new improvement |

These are narrow comparisons, not performance metrics or coverage of every
branch/closure shape. The advanced suite additionally executes a three-level
capture, sibling getter/setter mutations including false and nil, mutations
across close, mixed ordinary and superop variants, protected `__index`, `__add`
and `__unm`, raised errors, and parenthesized statement emission. Its box model
is independent handwritten reference code matching the fixture's verified
handler; it is not a complete VM interpreter. Existing arithmetic tests execute
isolated original helper bodies against lifted code with protected/custom
metatables; numeric/generic loop suites contain additional differential cases.

## Support and remaining limits

| Feature | Status / evidence |
| --- | --- |
| Nested prototypes and lexical capture | Tested through three closure levels, with parameter shadowing and forwarded upvalues; depth and closure limits still apply. Not an exhaustive proof. |
| Shared mutable upvalues | Tested getter/setter and straight-line close on selected cases, including false/nil. Path-dependent closing is rejected. |
| Mixed opcode variants | Tested ordinary loads/stores and several superops in the same synthetic program, including a metamethod; not every handler combination. |
| Metatables and observable errors | Several protected/custom cases tested here and in arithmetic suite; not all Lua/Luau metatable behavior. |
| Control flow / loops | Selected branches and existing sealed numeric/generic loops tested; unsupported branching or nested loop forms can be rejected. |
| Naming, temporaries, tables | Existing conservative service/counter naming, selected temporary folding and adjacent literal table merging; no recovery of unavailable original names, and not all patterns are optimized. |
| Lua compatibility | Advanced synthetic suite executed on Lua 5.4.8 and Luau 0.747. The full suite and ProtectH mock were executed on Luau only. Generated constructs outside this tested subset are not proven portable to all Lua versions; Luau-specific `continue` remains possible. |
| ProtectH | Original versus lift matches recorded UI/event trace under the bounded offline mock. It does not prove general equivalence, real Roblox behavior, or arbitrary input safety. |
| Hashed CTX in non-masked paths | Rejected explicitly in the structured lifter until word-offset versus instruction-ordinal behavior is validated for those dispatchers. The separately verified masked decoder is unchanged. |

Reproduce full Luau tests with `CLYDE_RUN_PROTECTH_SANDBOX=1`,
`LUAU_EXECUTABLE` and `LUAU_COMPILE_EXECUTABLE` set to the local Luau binaries,
then `npm test` from `Clyde/`. To additionally run the portable advanced subset,
set `LUA_EXECUTABLE` to a Lua 5.4 binary. Without a runtime the advanced suite
prints an explicit execution skip.
