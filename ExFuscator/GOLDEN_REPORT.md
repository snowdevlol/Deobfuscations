# ExFuscator golden report

The clean reference is `tests/fixtures/golden.lua`; its exact stdout is
`tests/fixtures/expected_output.txt`. Lua 5.4 execution matches the expected
file byte-for-byte.

The raw input is `tests/fixtures/raw_lift.lua`. Running the current cleanup
pipeline with `--report` produces:

```text
Cleanup: decoys removed=127, opaque predicates removed=17, flattened blocks removed=0, redundant gotos removed=0, dot fields=0, placeholders resolved=60. Verification: not run; input is untrusted.
```

## Pass status

- **decoy**: implemented. Removes only explicit `error("UNRESOLVED: DECOY_N ...")` lifter-marker lines. Golden runtime remains identical.
- **opaque**: implemented for finite register constants and literal one-goto predicates. Golden runtime remains identical. It does not claim to resolve dynamic values.
- **resolve**: implemented for `UNRESOLVED_ENV`, supported `GETGLOBAL`, simple `PACK`/`UNPACK`, and closures targeting known prototypes. Golden runtime remains identical on the clean reference; raw runtime equivalence is not yet proven.
- **unflatten**: not yet proven for `prototype_5`/`prototype_9`; current conservative structural rewrite only removes immediate same-block fallthrough gotos.
- **expressions**: implemented for safe literal identifier keys; no changes are needed in this golden source.
- **format**: intentionally preserves source text; no semantic claim is made.

The cleaned raw lift still fails closed at its unresolved runtime barrier. The
state-machine and closure/upvalue reconstruction passes therefore remain
failed for this sample and must not be reported as equivalent until a runtime
comparison succeeds.
