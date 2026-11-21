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

The generated raw-lift file produced empty stdout, while
`expected_output.txt` contains the trusted 10-line program output. Therefore the
raw-lift golden comparison **fails**. This is intentionally recorded as a failure;
`golden.lua` and `expected_output.txt` were not copied, edited, or used as output.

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
4. Add a real raw-lift regression that fails unless the generated stdout equals
   `expected_output.txt`; do not replace the raw fixture with the clean reference.
