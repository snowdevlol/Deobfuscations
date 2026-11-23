# Validation report: advanced reconstruction, incremental stage

## Scope

The original decoder, handler selection and source generator remain in place.
`readable_candidate.py` adds bounded, AST-based post-processing only after a
candidate has passed the existing reconstruction checks. No input supplied to
the deobfuscator is executed. The optional test suite executes only the trusted
synthetic fixtures shipped with the repository.

Implemented in this stage:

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

## Local results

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
for many VM variants/settings. The inner loop in the featured example remains
an explicit `while`. No optimization assumes that a global, `unpack`, or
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
