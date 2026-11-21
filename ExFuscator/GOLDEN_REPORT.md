

## State-dispatch readability pass

A separate `states` pass (`--no-states` disables it) recognizes a state register copied into a comparison temporary, a chained set of large-integer state comparisons, and a common dispatcher re-entry. It only rewrites the dispatcher when its cases and return-to-entry transitions can be followed without ambiguous external jumps; otherwise it leaves the source unchanged. It does not key behavior on prototype numbers or particular state constants.

On the current RAW lift it reconstructed two state machines. The `state machines unflattened=2` report count is the number of prototype dispatchers rewritten, not the number of cases. `test_authorized_golden_fixture_stdout_byte_for_byte` checks the full pipeline against the authorized reference fixture.

## Pass status and RAW metrics

| Pass | Status | Notes |
|---|---|---|
| `decoy` | done | Explicit lifter decoy markers only. |
| `opaque` | done | Finite, statically proven register predicates only. |
| `resolve` | partial | Pattern substitutions; closure captures and environment are not fully proven. |
| `unflatten` | partial | Safe same-block structural rewrites only. |
| `states` | done | Two state dispatchers reconstructed on the RAW lift. |
| `upvalues` | partial | Pattern-specific capture handling; runtime semantics and lifetimes remain unproven. |
| `loops` | partial | Conservative reconstruction; no full CFG recovery claim. |
| `numeric-loops` | partial | 5 blockers because the loop body is not contiguous after the step. |
| `linear` | done | Only proven standalone/fallthrough gotos. |
| `deadcode` | done | Conservative dead-store and unreachable-junk cleanup. |
| `barrier` | done | Only the explicit lifter barrier is removed. |
| `expressions` | done | Safe literal identifier-style keys only. |
| `format` | partial | Inlines literal calls when single-use or bounded goto-flow proves the local values dead. |
| `entry` | partial | Entry wiring only where structure proves it safe. |

Current RAW lift metrics: lines `1504 -> 693`; gotos `180 -> 69`; labels `241 -> 55`; `rN` identifiers `1786 -> 1094`; `table.pack/unpack` wrappers kept: `36`. The `format` pass alone changes `rN` identifiers `1102 -> 1094` and inlines two calls; it preserves warning comments.

## Known limits

The two trusted golden fixtures (`raw_lift.lua` and `raw_lift_rev12.lua`) are tested using the explicitly requested legacy API `cleanup(source, disabled=(), quarantine=frozenset())`. This does not prove equivalence or safety for other inputs. The CLI always protects `barrier`, while `decoy`, `resolve`, `upvalues`, `entry`, and `deadcode` default on only for a deliberately trivial closed shape. When unresolved operations or an unfamiliar program shape are present, the CLI automatically quarantines those five passes as a conservative fallback. The latter is narrower than an unconditional option-b rollout; it is not a general proof that a marker-free program matches its VM. Cleanup never verifies user input by running it.

The `block-constants` pass (`--no-block-constants`) propagates bounded exact integers through a closed register-only CFG, joining facts at merges; it reports `block_conditions_folded`. It refuses the entire prototype for calls, unresolved instructions, unsupported syntax, globals, nonlocal registers or uncertain numeric operations. It does not eliminate unknown operations or unreachable-looking regions of open CFGs.

### Guarded instruction and dispatch assumption

For further static investigation only, assume `pairs`, `next`, `type`, and `rawequal` are the standard environment functions. This assumption is not established for an arbitrary submitted VM or its host, and does not prove absence of aliasing, a handler binding, or equivalence. The report's `guarded_handler_dispatch_chain` is a bounded AST observation: it recognizes same-loop-key variant/base fills, a slot-8 decoder field, and a slot-8 call, but does not prove that all fills and aliases are safe, that the permutations and refresh preserve the same opcode, or that the decoder record reaches the call. It explicitly reports precondition 3 as UNRESOLVED. Candidate guard arithmetic is not an authorization to classify or erase an instruction. The `guarded_nop_checks` report identifies handler-shape or guard failures and may report a conditional NOP candidate, but always leaves it UNRESOLVED because table binding, dispatch and register/metatable effects have not been established. A partial lift contains no handler source. PC15 remains UNRESOLVED; all required proof obligations must hold before MOVE/NOP classification.

- `bind_upvalues` is pattern-specific: it contains `log`/`stats` and `r8`/`r9` handling, and its inferred cells do not prove capture identity, lifetime, sharing, or CLOSE semantics. Some unsupported closure forms remain unresolved.
- Decoy removal is by marker name; the marker alone does not prove that the original VM handler has no effects.
- `resolve` wraps annotated closures without a complete proof of their captures; other placeholder and environment substitutions are not a proof of the runtime environment.
- In the legacy API the `barrier` and `entry` passes may remove the execution stop and add an entry call. The CLI and bot retain a separate stop. Do not execute the result of unknown or untrusted inputs.
- State dispatchers still use `while true` with large state constants.
- Numeric loops are not rebuilt: 5 blockers, loop body not contiguous after the step; this needs CFG block reordering.
- The `format` pass can turn adjacent callee/literal assignments and a call into a direct call (for example, `r1 = print; r2 = "hello"; r1(r2)` becomes `print("hello")`). Reused locals require a bounded over-approximation of goto successors showing every path overwrites them before a read, and captured locals are rejected. Ambiguous nested labels, structured loops, and exhausted budgets block this extension; comments are retained. It does not model debug-hook or local-variable introspection. `--no-format` disables it and the report counts `calls inlined`.
- The checked-in RAW lift has two eligible calls after other passes. It still retains many `rN` names and 36 `table.pack/unpack` wrappers. Original local names cannot be inferred from missing metadata.
- A `blocks` pass was tried and reverted: Lua `goto` cannot jump to a label inside a nested block (`no visible label`).
- `bind_upvalues` is pattern-specific; current log/stats evidence covers bindings for `r8` and `r9`, not general capture or lifetime proofs.
- Decoy removal is by marker name; it is not a general dead-code proof.
- `resolve` may wrap supported closures without a full capture proof, so closure identity and capture semantics can remain unresolved.
- Barrier removal removes only the lifter's own explicit `error()` line; other error calls are preserved.
