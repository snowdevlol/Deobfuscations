# 08f8: bounded path-sensitive capture analysis

Input SHA-256: `08f8c04554780afc1f2d52358ce7781aa2cb96495fa25e97f6f76d779d663ef1`. The public input was parsed as data and was not executed. PCs below identify the decoded, preprocessed root chunk, not original source lines. See also [folded analysis](ironbrew2-08f8-folded-analysis.md).

## Implementation and claims

The optional `--path-sensitive` pass tracks a disjunction of abstract states instead of merging reaching definitions and cell states independently. Each state retains the register's reaching definition site, open capture instruction sites, last close instruction site, whether a write may have occurred since the first open capture, and whether a backedge was crossed while open. An unknown callback or open result may fork write/no-write states. `Close` detaches the tracked current cell and a later capture starts a new tracked lifetime. A Closure writing its own captured register is treated as a post-capture write. For the decoded register-binding model, closures refer to the VM register cell, rather than copying its value at capture; see the pinned upstream `OpClosure.cs` and `OpClose.cs`.

`complete` means bounded exploration of this **abstract** CFG completed. `proven` marks a specified property common to every abstract alternative under the decoded-VM assumptions; `ambiguous` means alternatives differ. Branch predicates are not solved, so paths and callbacks can be infeasible. Capture PCs do not identify dynamic instances; repeated iterations and separate executions of the same Close are not unique epochs. The analysis does not infer detached cell contents, closure escape, table mutations, debug/environment interference or exact original lexical scopes. In particular, a definition site does not prove a value, and instruction-entry definitions do not describe every side effect within closure creation. Unknown flow or limits produce `incomplete` with no partial property verdicts. All outcomes remain `semantic_equivalence: unverified`; none authorize decompiler acceptance.

`settop` remains modeled as changing Top without directly writing a register/cell. Top-dependent consumers still use conservative ranges; decoded operations inside string-fold regions remain in order. This is not a new proof that the renderer's folded output preserves all side effects.

## Static result for register 37

With `--captures-only`, the earlier path-merged may-analysis still finishes and reports captures at 23825, 33327 and 33945. Syntactic relationship analysis lists three child bindings and nine direct child reads. These are not all possible runtime relationships, escapes or indirect writes. The ordinary per-use report still hits its output limit.

The new path-sensitive analysis returns **`incomplete: path state limit`**, with no capture verdicts. Consequently it does not establish all paths, the lifetime of the three captures, whether runtime closures escape or mutate shared cells, or equivalence of any reconstructed candidate. The sample remains rejected with `captured register crosses reconstructed branch scope`; no candidate was emitted and no acceptance rule was changed. A separate unsupported backward-branch reconstruction was found in earlier exploratory work after bypassing guards, and also remains unresolved.

## Evidence and regressions

Four trusted Original/Edited `capture_paths` fixtures have shared mutable cells, nested closures, writes after capture, branch joins and a conditional loop break. For 0, 1 and 3 loop iterations, both branch outcomes matched across source, generated VM and reconstructed output. The prior encrypted-string fixtures also complete the bounded path diagnostic; their behavior was compared in the earlier regression. Synthetic instruction tests additionally cover correlated join alternatives, `Close`/`settop`, closure self-capture, may-write callbacks, backedges and refusal on unsupported input or budget exhaustion. These finite tests do not establish equivalence for public inputs or arbitrary VM programs.
