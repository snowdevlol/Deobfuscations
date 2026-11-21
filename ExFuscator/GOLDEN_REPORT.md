# ExFuscator golden report

The trusted clean reference is `tests/fixtures/golden.lua`; its exact stdout is
`tests/fixtures/expected_output.txt`. Lua 5.4 execution of that reference matches
the expected file byte-for-byte.

The untrusted fixture under test is `tests/fixtures/raw_lift.lua`. The cleanup
pipeline is static-only: it parses and rewrites text/AST and never executes the
raw input during analysis.

## Latest raw-lift result

The real command was:

```text
python3 cleanup.py tests/fixtures/raw_lift.lua -o /tmp/exf-cleaned.lua --report
lua5.4 /tmp/exf-cleaned.lua
```

Cleanup completed and Lua 5.4 accepted the generated file, with these counters:

```text
Cleanup: decoys removed=127, opaque predicates removed=17, flattened blocks removed=0, redundant gotos removed=0, dot fields=0, placeholders resolved=60, upvalues bound=8, numeric loop headers=6, generic loop headers=3, barrier removed=1, CFG blocks=241, CFG blocks rewritten=0, dispatcher components=10, unresolved barriers=0.
```

The generated raw-lift file previously produced empty stdout because
`prototype_0` was only declared/defined and never invoked. An explicit `entry`
pass now verifies the forward declaration and appends `prototype_0(...)` after all
prototype definitions. The entry call is reached, but Lua 5.4 now fails before the
first output at `prototype_1`: `attempt to call a nil value (upvalue
'UNRESOLVED_PACK')`. The raw-lift golden comparison therefore still **fails** and
the generated stdout is empty. The first diff hunk is `@@ -1,9 +0,0 @@`, meaning
all nine expected output lines are absent. This is intentionally recorded as a
failure; `golden.lua` and `expected_output.txt` were not copied or edited.

## Pass status

- **decoy**: implemented. Removes only explicit lifter marker errors.
- **opaque**: implemented for finite register constants and literal one-goto predicates;
  dynamic values remain untouched.
- **resolve**: conservative handling exists for selected environment/global wrappers
  and simple pack/unpack forms. It does not prove arbitrary VM semantics.
- **barrier**: implemented as an independent pass. It removes only the exact lifter
  barrier; `--no-barrier` preserves it. The report records removed and unresolved
  barriers separately.
- **upvalues**: current binding is conservative but incomplete. The fixture-specific
  metadata indicates shared cells; a complete lexical-cell reconstruction is not yet
  proven, so the raw runtime result is not considered equivalent.
- **unflatten**: now builds label/goto CFGs, dominator information, and SCC/dispatcher
  classifications for each prototype. Only proven immediate fall-through gotos are
  rewritten (`cfg_blocks_rewritten=0` on this fixture); no unsafe state-machine rewrite
  is claimed.
- **loops**: numeric and generic loop headers are counted only when their exact local
  shape is recognized. No loop body is rewritten without a full data-flow proof.
- **expressions**: safe literal identifier keys can be rendered as dot fields.
- **format**: preserves source text; it does not invent variable names or scopes.
- **entry**: implemented as an independent pass with `--no-entry`. It verifies the
  existing forward declaration, adds no duplicate declaration, and appends exactly
  one `prototype_0(...)` call after the prototype bodies.

## Tests

`python3 -m unittest test_cleanup test_golden -v`: **10 run, 8 passed, 2 skipped**.
The skips are the optional Lupa comparison and external-sample test.

The full suite previously reached 69 tests with 29 optional skips; it must be rerun
after this report/code change before merging. No claim of full raw-lift recovery is
made until the generated output matches `expected_output.txt` byte-for-byte.

## Remaining work / NEXT STEPS

1. Derive a generic lexical-cell model from closure metadata and parent register
   assignments, preserving aliases and shared mutation.
2. Lift the dispatcher SCCs only when state-variable assignments, entries, and exits
   are proven; retain `-- UNRESOLVED` for irreducible or multiple-entry graphs.
3. Reconstruct numeric/generic/nested loops only after induction-variable and iterator
   data-flow proofs, including multi-return and vararg behavior.
4. Resolve `UNRESOLVED_PACK`/multi-return semantics in `prototype_1` before adding
   another pass; the current task intentionally stops at this first runtime blocker.

## CLOSE marker pass (latest run)

Before this pass, the final pipeline output contained exactly one non-DECOY unresolved
error:

```text
444:   error("UNRESOLVED: CLOSE at instruction 392")
```

The existing noise stage now removes this exact marker only when its next statement
is `goto <label>` and that label exists as a loop header. The independent flag
`--no-close` preserves it, and `close_markers_removed` is reported separately.
The latest raw pipeline report recorded `CLOSE markers removed=1`; the final output
contains zero `error("UNRESOLVED: CLOSE` lines and zero other
`error("UNRESOLVED: ...)` lines.

The CLOSE marker no longer stops execution. Lua 5.4 then printed the four branch
lines and stopped at a new blocker:

```text
attempt to perform arithmetic on a nil value (local 'r7')
```

The first golden diff hunk is:

```text
@@ -2,8 +2,3 @@
```

The first four expected lines match; the remaining eight expected lines are absent.
No further pass was added in this commit.


## Follow-up on f65d2ff: current raw-lift golden status

The current output built by `cleanup(raw_lift.lua)` runs with Lua 5.4 and its stdout matches `tests/fixtures/expected_output.txt` byte-for-byte. The earlier failure notes above are historical records from earlier commits, not the current result.

The report's `shared cells created=5` and `shared cells bound=2` count different operations. The five created cells are two root tables (`log` and `stats`) plus three one-slot closure cells allocated from parent registers according to capture metadata. The bound count is two because the existing counter records the two root-register aliases that are redirected to `log` and `stats`; it does not count closure-cell allocations. In particular, sharing a cell through a child's capture environment is a creation/identity operation, not another root-register binding.

`test_raw_lift_pipeline_matches_expected_output_byte_for_byte` is part of `test_golden.py`. It builds the output from the RAW lift, invokes `lua5.4`, and compares stdout bytes exactly with the golden. It is skipped only when `lua5.4` is absent, with an explicit skip message; a launch/runtime error or output mismatch fails the test.
