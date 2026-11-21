

## State-dispatch readability pass

A separate `states` pass (`--no-states` disables it) recognizes a state register copied into a comparison temporary, a chained set of large-integer state comparisons, and a common dispatcher re-entry. It only rewrites the dispatcher when its cases and return-to-entry transitions can be followed without ambiguous external jumps; otherwise it leaves the source unchanged. It does not key behavior on prototype numbers or particular state constants.

On the current RAW lift it reconstructed two state machines. The `state machines unflattened=2` report count is the number of prototype dispatchers rewritten, not the number of cases. `test_raw_lift_pipeline_matches_expected_output_byte_for_byte` and the state-pass independence/counter test pass after the rewrite.

## Pass status and RAW metrics

| Pass | Status | Notes |
|---|---|---|
| `decoy` | done | Explicit lifter decoy markers only. |
| `opaque` | done | Finite, statically proven register predicates only. |
| `resolve` | done | Supported mechanical wrappers; unknown semantics stay unresolved. |
| `unflatten` | partial | Safe same-block structural rewrites only. |
| `states` | done | Two state dispatchers reconstructed on the RAW lift. |
| `upvalues` | partial | Explicit capture metadata is handled where proven; raw runtime semantics remain unresolved. |
| `loops` | partial | Conservative reconstruction; no full CFG recovery claim. |
| `numeric-loops` | partial | 5 blockers because the loop body is not contiguous after the step. |
| `linear` | done | Only proven standalone/fallthrough gotos. |
| `deadcode` | done | Conservative dead-store and unreachable-junk cleanup. |
| `barrier` | done | Only the explicit lifter barrier is removed. |
| `expressions` | done | Safe literal identifier-style keys only. |
| `format` | partial | Mechanical formatting, not semantic inference. |
| `entry` | partial | Entry wiring only where structure proves it safe. |

RAW lift metrics: lines `1504 -> 695`; gotos `180 -> 70`; labels `241 -> 56`; `rN identifiers` `1786 -> 1102`; `table.pack/unpack` wrappers kept: `36`.

## Known limitations

- State dispatchers still use `while true` with large state constants.
- Numeric loops are not rebuilt: 5 blockers, loop body not contiguous after the step; this needs CFG block reordering.
- `rN` register names are kept; 36 `table.pack/unpack` wrappers are kept.
- A `blocks` pass was tried and reverted: Lua `goto` cannot jump to a label inside a nested block (`no visible label`).
- `bind_upvalues` is pattern-specific; current log/stats evidence covers bindings for `r8` and `r9`, not general capture or lifetime proofs.
- Decoy removal is by marker name; it is not a general dead-code proof.
- `resolve` may wrap supported closures without a full capture proof, so closure identity and capture semantics can remain unresolved.
- Barrier removal removes only the lifter's own explicit `error()` line; other error calls are preserved.
