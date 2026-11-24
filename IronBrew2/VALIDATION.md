# Validation report: advanced reconstruction, incremental stage

## Scope

The original decoder, handler selection and source generator remain in place.
`readable_candidate.py` adds bounded, AST-based post-processing only after a
candidate has passed the existing reconstruction checks. No input supplied to
the deobfuscator is executed. The optional test suite executes only the trusted
synthetic fixtures shipped with the repository.

Implemented in the earlier stage (historical baseline):

- A conservative per-block def/use summary, lexical reads/writes and inferred
  VM-slot names; numeric-loop index roles are named only for the matched shape.
  This is **not** full CFG liveness, lifetime splitting, SSA or original-name
  recovery.
- Three source levels (`raw`, `reconstructed`, `optimized`) and JSON reports
  including refusal reasons. A restricted top-level numeric loop with small
  integral literal bounds, a positive literal step, verified header, no body
  access to the control registers, and no subsequent live control index can
  be rendered as a Lua numeric `for`.
- Adjacent overwritten literal-register writes can be removed in `optimized`.
  Selected immediate global-call setups can be inlined only when their local
  temporary registers are dead or definitely overwritten. The original
  environment lookup, unpack and call remain in order relative to other effects.
- Instruction position and virtual opcode are included when handler
  classification fails; `--handlers` separately exposes unmodified candidate
  handler ASTs for inspection.

## Earlier local results

- `LUA51=/tmp/luadist-5.1/src/lua PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s IronBrew2/tests -q`: **109 tests passed**, no final failures or skips.
- `LUA51=/tmp/luadist-5.1/src/lua PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s Eatfuscator/tests -q`: **114 tests**, passed with 12 skipped.
- The 60-sample synthetic IronBrew validation set contains **57 candidate
  outputs and 3 explicit refusals**. The refusals (15, 27, 45) concern
  superoperator local/VM-role shadowing and are not counted as recovered.
  Byte/profile checks use generator instrumentation; accepted candidates are
  compared against the original and VM over three flag scenarios and against
  the VM with a replaced `unpack`, for all three output levels. Twenty-seven
  accepted corpus samples had a qualifying top-level numeric loop converted.
- Tests additionally cover errors and metamethod scenarios, zero step with a
  timeout, binary literals, input/output aliasing and report refusal handling.
  Observable traces and `pcall` success are compared; error text/debug state,
  allocations and arbitrary environments are not exhaustively compared.

## Remaining limitations

There is no independently implemented VM-instruction interpreter proving
semantic equivalence, no broad generic-for/while/repeat/closure recovery,
no comprehensive optimization or CFG/SSA lifetime analysis, and no support
for many VM variants/settings. For the currently supported restricted pattern, the featured nested loop is
now reconstructed; general nested loops remain unsupported. No optimization assumes that a global, `unpack`, or
metamethod has its standard behavior. Some original and VM traces already
show metamethod differences; the candidate targets the matched VM. All
outputs remain **unverified candidates**, and the synthetic corpus is not a
proof for unrelated, hostile, or unseen IronBrew variants.

## Follow-up: optional Lua bytecode round trip and cleanup

The optional `bytecode_tools.py` invokes a trusted Lua 5.1 compiler and the
existing unluac JAR without running the Lua chunk; the unluac output is a
separate unverified candidate, not IronBrew bytecode decoding or proof of
semantic equivalence. The parsers are not sandboxed.

With Lua 5.1, luac 5.1 and Java 17 configured, the IronBrew suite ran **123
tests successfully**, including trusted-fixture trace checks of the unluac
round trip with custom unpack, loop metamethods and errors. All 57 accepted
fixtures in the 60-sample corpus also matched their VM traces after the
round trip across three scenarios, with and without custom unpack; the three
unsupported fixtures remain refusals. For the featured
example, original/reconstructed/optimized/unluac are 9/54/49/51 lines and
172/1656/1534/1347 bytes respectively. The unluac form is not guaranteed to
be shorter or equivalent in general.

## Follow-up: nested loops and conservative register flow

- The existing AST recovery now recognizes nested fixed-integer numeric loops
  with positive or negative nonzero steps, only after validating the VM header,
  control-register isolation and conservative loop-exit liveness. Optimized
  output can remove loop setup and the visible-index alias when no later use
  is possible. Dynamic/metamethod-capable bounds or uncertain liveness stay
  explicit. Lua 5.1 local and processing budgets are enforced.
- A bounded backwards may-liveness analysis over the structured raw candidate
  reports loop headers and branch joins. Unknown statements are pessimistic;
  budget exhaustion is reported. This is not complete SSA, lifetime splitting,
  exception/debug-flow analysis or an independent VM semantics proof.
- Environment table access is preserved; valid identifier keys may be printed
  using dot syntax. `_unpack` remains explicit: an additional custom unpack
  test changes both nil values and argument count, and the VM and candidates
  retain the same observed behavior.
- With Lua 5.1, luac 5.1 and Java 17, **135 tests passed**. The 60-sample
  synthetic corpus has 57 accepted candidates and three explicit refusals;
  accepted candidates and their optional unluac round trips match selected VM
  traces under three branch scenarios and both custom-unpack behaviors.
  In addition, trusted synthetic raw-candidate mutations cover nested negative
  steps and live control/index values; these mutations are not new independent
  IronBrew-generated VM fixtures.
- The featured original/reconstructed/optimized/unluac outputs are now
  9/42/30/34 lines and 172/1369/945/860 bytes. The raw candidate is unchanged.
  Trace comparisons do not establish equivalence for arbitrary inputs or forks.


## Follow-up: AST cleanup with live-after sets (Lua 5.1)

Structured backwards may-liveness now supplies per-statement live-after sets
for narrow temporary removal. It is recomputed after each such rewrite and
accounts for branches, breaks, and loop backedges; captures, register
shadowing, unknown statements and flow-budget exhaustion cause a raw-output
fallback. Adjacent environment tests and a restricted terminal else can be
simplified; effects, dynamic lookup and `_unpack` remain. The report lists
pipeline stages. Exact nonzero integral decimal literals are normalized only
for the Lua 5.1 number model; this is not a Lua 5.3+ or Luau guarantee.

With Lua 5.1.5, luac 5.1 and Java 17 configured, **146 tests passed, 0 failed**.
These include the separate 60-fixture trusted synthetic corpus (57 accepted,
3 explicitly refused), with selected VM/candidate comparisons under three
branch scenarios and standard or two custom unpack behaviors. Additional
trusted tests cover loop backedges, closure/shadowing fallback, budget
exhaustion, negative zero and effect ordering with nil and custom multiple
returns. These tests do not prove general equivalence or support for unrelated
VM variants. No unknown user-provided sample is executed.

For the nested-break example, the untouched raw candidate is 66 lines / 1367
bytes; reconstructed is 42 / 1369; optimized was 30 / 945 before this phase
and is now 17 / 506; the original is 9 / 172 and the independently generated
unluac candidate is 34 / 860. All candidates remain unverified; the selected
Lua 5.1 traces match the VM for the test scenarios, not all possible inputs.


## Follow-up: bounded reconstruction refinements

- Optimized numeric-loop iterators use globally collision-free inferred `i`,
  `j`, `k`, `n`, or `index` names; these are not recovered original names.
  A collapsed constant step of one is omitted using the Lua 5.1 default.
  Reconstructed output and raw register output remain available.
- Dead literal assignments to VM-register locals are removed only when the
  structured may-liveness result makes the target dead after the assignment;
  calls, lookups, arithmetic and other potentially effectful RHSs are retained.
- Fixed-index local table-reader functions can be inlined in a narrow literal
  table/final-argument pattern. Their exact local body, binding, shadowing and
  reassignment are checked. This does **not** authorize replacing unknown
  `unpack`, `table.unpack`, or the VM's captured `_unpack`; custom unpack may
  change effects, nils, and arity. Dynamic environment/global equivalence is
  likewise not established, so `_env` and its lookups are kept in the example.
- Reparse and lexical break-target checks are bounded and reported as partial
  *structural* validation. Overall VM equivalence remains **not verified**.
  No claim of complete SSA, closure recovery, generic-loop reconstruction,
  general environment proof, or Luau compatibility is made.
- The trusted Lua 5.1 suite passed **160 tests, 0 failed** including the
  separate 60-sample corpus (57 accepted and 3 explicit refusals); the tests
  include selected VM traces and custom unpack as well as synthetic literal
  wrapper/side-effect tests. These do not prove correctness for all inputs.
- Example raw remains 66 lines / 1367 bytes, reconstructed 42 / 1369, and
  optimized changes from 17 / 506 to 17 / 458; the original is 9 / 172.


## Follow-up: conservative post-recovery cleaner

The optimized pipeline runs `source_cleaner.py`: it replaces a nonescaping
literal `_env` table of stable same-named locals with those local bindings only
after rejecting shadowing, mutation, aliases, dynamic keys and escapes. This
is not global-environment restoration; the generated `getfenv` scaffold and
custom/unverified `_unpack` calls remain. A proven local extractor's declaration
is removed only after all its uses were inlined. A trailing empty top-level
return is removed under Lua 5.1 chunk semantics. Raw output is unchanged.

With Lua 5.1, luac 5.1 and Java 17 configured, **169 tests passed, 0 failed**, including
trusted runtime checks for nil/argument arity and table/environment side effects,
and the independent 60-fixture corpus with 57 candidates and 3 explicit refusals.
These observations do not establish general equivalence. The sample optimized
output is now 16 lines / 451 bytes, compared to 17 / 458 before this cleaner.

## Follow-up: scoped arithmetic reconstruction

The optimized AST pipeline recognizes an operand snapshot scope using two
lexical locals or literals followed immediately by one arithmetic assignment to
an uncaptured VM register. It substitutes each operand exactly once in the same
order. Adjacent reconstructed writes to the same register are combined only
when the second right operand is a numeric literal; explicit parentheses keep
the operation tree intact. No algebraic reassociation, calls or metamethod
operations are removed. Unsupported/incomplete flow, register capture and
shadowing retain the raw candidate. Unused single-local declarations are
removed only when the name occurs nowhere and the initializer is absent or a
literal. These checks conservatively conflate names across scopes. Debugger,
local-variable inspection, allocation failure and timing remain outside the
candidate contract.

Optimized arithmetic-result and accumulator names are inferred from syntactic
write roles, not recovered original names or proven lifetime boundaries. The
ordinary `_env`/`_unpack` scaffold is retained unless the existing independent
proofs apply. Raw and reconstructed levels remain unchanged. The new test sample
was generated with the pinned original IronBrew generator and targets this full
pipeline, not a special input-specific rule.

With Lua 5.1, luac 5.1 and Java configured, **180 tests passed, 0 failed**,
including the 60-fixture corpus (57 accepted and three explicit refusals),
selected differential traces with arithmetic metamethod side effects, nested
loops and modified upvalues, and negative tests for calls, globals, shadowing,
reassignment, captures and operand ordering. Targeted bot/UI tests: **43
passed, 0 failed**. These synthetic traces and partial structural checks are
not a proof of general VM equivalence. No untrusted Lua was executed.

## Follow-up: bot-only standard-runtime readable output

At the user's request, the bot applies an additional AST cleanup assuming the
usual Lua 5.1 `getfenv` and `unpack`: recognized `_env` identifier-key lookups
become globals, and fixed array-table final-argument or return unpack calls
become direct values, including explicit nils. Local name conflicts, aliases,
mutation, effectful table expressions, unknown ranges and incomplete register
flow retain the affected scaffolding. The CLI raw/reconstructed/optimized paths
retain their prior conservative behavior. This is not semantic equivalence: replaced
`getfenv` and `unpack` can change output, explicitly demonstrated by tests.

The suite includes trusted comparisons for 57 accepted corpus cases with normal
`unpack`, as well as standard nil/arity tests and negative tests for shadowing,
custom bindings, ranges, calls and environment escape. These traces do not prove
equivalence outside the assumptions. The bot never executes input.

## Follow-up: bot variable roles and loop-local scopes

The final bot AST uses register-role metadata and bounded use/definition checks
to select collision-free names (`total`, `value`, `index`, or neutral `temp`).
A single direct loop-body write can become `local` there only if all uses are
within that body, none precede the write, and the binding is not captured or
shadowed. Otherwise the original wider scope remains. The scan has a hard
budget; exhaustion skips narrowing. The checks intentionally do not claim
recovery of discarded source names or general SSA/lifetime reconstruction.
Diagnostic headers and result warnings are omitted from the bot presentation;
CLI levels and this technical documentation retain their existing limitations.

With Lua 5.1, luac and Java configured, **199 IronBrew tests passed**. The
full bot suite ran **1002 tests: 886 passed and 116 skipped**. New tests cover
actual bot output, nested loops, reads before/after a loop, reassignment,
shadowing, collisions with locals/globals and function parameters, captures,
upvalues, metamethod effects, and the scope-scan budget. Synthetic Lua traces
matched in the tested cases; they do not establish general equivalence.
