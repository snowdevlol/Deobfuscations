# IronBrew 08f8: folded-instruction analysis

Input SHA-256: `08f8c04554780afc1f2d52358ce7781aa2cb96495fa25e97f6f76d779d663ef1`. This is static analysis; the public input was never executed. PCs below are zero-based preprocessed root-chunk indexes. The prior capture investigation is [here](ironbrew2-08f8-captured-scope.md).

## What the renderer folds

A before/after comparison of this chunk found 346 rewritten string-decryption heads and 29,410 additional `_skip` slots. The first head is PC 3; its underlying operations continue to PC 95. The omitted slots include Move, LoadK, GetGlobal, GetTable, NewTable, SetTable, Call, arithmetic, comparison, numeric ForPrep/ForLoop, conditional and unconditional jumps, Len and Concat. The string-decrypt implementation in the pinned upstream generator embeds an inlined XOR implementation with table setup and two loops; its ordinary operations can affect registers, invoke functions/metamethods, and branch. Folding them to a single LoadK is not a proof that intermediate state or effects are unobservable.

The new diagnostic avoids guessing a summary: it requests the decoded instructions before the string fold, then analyzes the individual operations with the existing bounded CFG, register may-def/use and open-cell analysis. Conditional and closure-binding preprocessing remains active. This does not change the renderer, its folding behavior, or its acceptance guards.

This decoded chunk also contains 692 matched `settop` custom instructions. The vendored handler template and upstream `OpSetTop.cs` specify `Top=Inst[OP_A]`. The diagnostic models fallthrough with no direct stack-register or cell access. It does **not** calculate Top: open calls/returns/sets conservatively use the possible register range. Other unknown custom instructions and unmodeled skips return `incomplete`; even an apparently unreachable unknown instruction is not ignored without a sound reachability proof. Exact effect/escape/Top precision and the equivalence of the renderer's folded form remain unresolved.

## Current bounded result

The default report for register 37 exceeds the per-use report budget, and returns `incomplete: report limit`. With `--captures-only`, the same dataflow finishes as a path-merged **may-overapproximation**, not a path-feasibility or equivalence proof. It reports 1,384 conservative backedges. The three captures at PCs 23825, 33327 and 33945 have respectively 1, 4,223 and 4,511 may-reaching definitions; the only reported definition for the first is PC 5523. Later sets include unknown possible writes through calls and metamethods after the cell may be open. Syntactic upvalue reporting identifies their three child bindings and nine direct child `GetUpval` uses; it does not establish escape, mutations through referenced tables, debug behavior or original lexical lifetimes.

The decompiler still rejects the public sample with `captured register crosses reconstructed branch scope`, without emitting a candidate. This work is diagnostic only; it does not establish that this rejection can safely be lifted.

## Trusted regression scope

Four Original/Edited fixtures in `IronBrew2/tests/fixtures/capture_folded/` were generated from known source with upstream string encryption enabled. The static tests verify the renderer fold is present and analyze its original instruction stream, including loops and `settop`. Source, generated VM and candidate traces agree for both branch outcomes and zero, one and three loop iterations. Additional unit tests cover Top's conservative effects, joins, backedges, shared/nested upvalues, unknown custom operations and limits. These tests are evidence only for the tested cases, not proof for arbitrary programs.
