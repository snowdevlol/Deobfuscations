# 0122f99ff444ae05: static VM investigation

This is a diagnostic, **not decompiled source**, and the input was never executed.
Input SHA-256: `8e63a2c4aba12de1814ed75853b30f73622796cc4add60fa5af1dd06901db509`.
The `0122-static-trace.json` companion records every decoded prototype, all
constant references and all closure and upvalue records, including reachability
and invalid/unresolved entries. Links are syntactic wire references, not proof
of actual execution or correct upvalue lifetime.

## Findings

* The decoded buffer contains 34,561 bytes, 29 prototypes and 2,027 instruction
  records. The main prototype has 923 records, 188 decoded constants and 21
  direct children. Across the tree: 474 decoded constants, 1,094 constant
  references, 28 CLOSURE records, 103 capture records and 156 ordinary upvalue
  operations. All captured register/upvalue indexes fit the decoded metadata.
  A fitting index is not a proof that a binding has the right runtime lifetime.
  Twenty-five prototypes have isolated candidate functions; four are omitted
  due to unresolved constants. `main.P11.P3` now has an isolated candidate via
  bounded control-flow dispatch after structured expansion exceeded its budget.
  None is certified as recovered original source.
* At main PC 920, `LOADK` uses F=188. The wrapper assigns constants to `D[i-1]`
  and looks up `D[F]` directly, so the documented zero-based lookup is
  consistent with the parser; valid decoded indexes are 0 through 187. Changing
  the index to 187 would invent a different value and is not justified.
* The root wire count is **189**, but conservative boundary inference decodes
  188 constants. At decoded byte offset 15491 the bytes are `15 00 00 00 03`:
  interpreting the first four as the child count gives 21 (matching the parsed
  tree); consuming `15` as an unknown constant tag gives 50,331,648 for the
  following child count. Three other inferred boundaries are 26081, 27643 and
  33196; these are hypotheses, not a verified serialization specification.
  The wrapper ignores unknown tags and a zero-length string returns nil, so
  apparent nil holes, changed counts, corruption, and serializer/wrapper
  mismatches cannot safely be distinguished from this evidence alone.
* Besides `main:920`, unresolved references are `main.P11:132` (41),
  `main.P11.P0:79` (23), and `main.P15:53` (10), all exactly one past their
  inferred decoded tables. Their values are unknown, not assumed nil or false.
* Static parsing of the sample's dispatch `if` (source character range 7853–14899)
  finds no cases for opcode 17 (`POW`), 19 (`NOT`) or 20 (`LEN`); none of
  those opcodes appears in its decoded records either. Therefore the previous
  generic native Lua interpretation cannot be certified for arbitrary wrapper
  profiles. The default generator now rejects these profile-dependent operations;
  an explicit native-profile test option exists for controlled fixtures only.

## What remains

The trace supplies evidence for structural links and isolated candidates, not
connected original source. Four inferred wire boundaries, four constants, VM
profile details, upvalue timing, control flow and observable side effects remain
unproven. The sample remains `PARTIAL_SUCCESS`. No Roblox runtime behavior or
semantic equivalence is claimed, and no automatic cleaner can safely turn this
report into a program.
