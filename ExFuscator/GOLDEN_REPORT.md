

## State-dispatch readability pass

A separate `states` pass (`--no-states` disables it) recognizes a state register copied into a comparison temporary, a chained set of large-integer state comparisons, and a common dispatcher re-entry. It only rewrites the dispatcher when its cases and return-to-entry transitions can be followed without ambiguous external jumps; otherwise it leaves the source unchanged. It does not key behavior on prototype numbers or particular state constants.

On the current RAW lift it reconstructed two state machines. The `state machines unflattened=2` report count is the number of prototype dispatchers rewritten, not the number of cases. `test_raw_lift_pipeline_matches_expected_output_byte_for_byte` and the state-pass independence/counter test pass after the rewrite.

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
| `format` | partial | Inlines narrowly proven single-use literal calls; otherwise leaves registers intact. |
| `entry` | partial | Entry wiring only where structure proves it safe. |

RAW lift metrics: lines `1504 -> 695`; gotos `180 -> 70`; labels `241 -> 56`; `rN identifiers` `1786 -> 1102`; `table.pack/unpack` wrappers kept: `36`.

## Known limits

The current default pipeline passed the checked-in `raw_lift.lua` fixture under Lua 5.4.8 with stdout matching `expected_output.txt` byte-for-byte. This is one observed fixture, not a proof of equivalence or safety for other inputs. Cleanup is static and does not verify user input by running it. Passes run by default; use `--no-NAME` or `--quarantine=NAME,...` to skip particular passes.

- `bind_upvalues` is pattern-specific: it contains `log`/`stats` and `r8`/`r9` handling, and its inferred cells do not prove capture identity, lifetime, sharing, or CLOSE semantics. Some unsupported closure forms remain unresolved.
- Decoy removal is by marker name; the marker alone does not prove that the original VM handler has no effects.
- `resolve` wraps annotated closures without a complete proof of their captures; other placeholder and environment substitutions are not a proof of the runtime environment.
- The default `barrier` and `entry` passes may remove the execution stop and add an entry call. Do not execute the result of unknown or untrusted inputs. The bot adds a separate reading-candidate stop after cleanup.
- State dispatchers still use `while true` with large state constants.
- Numeric loops are not rebuilt: 5 blockers, loop body not contiguous after the step; this needs CFG block reordering.
- The `format` pass can turn a straight-line single-use callee and literal arguments into a direct call (for example, `r1 = print; r2 = "hello"; r1(r2)` becomes `print("hello")`). It requires one local declaration, one write, and one use per temporary; it does not cross comments, labels, calls or other effectful expressions. It does not model debug-hook or local-variable introspection. `--no-format` disables it and the report counts `calls inlined`.
- The checked-in RAW lift currently has **zero** such eligible calls after other passes. It retains `rN` names and 36 `table.pack/unpack` wrappers. Original local names cannot be inferred from missing metadata.
- A `blocks` pass was tried and reverted: Lua `goto` cannot jump to a label inside a nested block (`no visible label`).
