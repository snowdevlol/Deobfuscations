# Direct-image fixtures and tests

`direct_basic_1.lua` and `direct_basic_b1.lua` are untrusted test inputs from
[BlackCatOfficialytb/xhider-deobfuscator](https://github.com/BlackCatOfficialytb/xhider-deobfuscator/tree/c814dbe0de976d236e553f73157d932e4eff4047),
commit `c814dbe0de976d236e553f73157d932e4eff4047`, respectively
`basic_1_mode/fibo.lua` and `basic_b1_mode/fibo.lua`. Their SHA-256 hashes are
`05fa5d64af0b9e565a135f0a878c0188cf3718b583a0bc1e2dabddf9a8a34d93` and
`f268bce500aceeaace9df3d56694ba15562ec285224e74a38bd9da2984dc0f1b`.
The upstream license is AGPL-3.0: see `../UPSTREAM-SAMPLE-LICENSE.txt`.
These are input data, never executed.

`test_direct_image.py` tests an already-built worker when
`XHIDER_TEST_EXECUTABLE` points to it. It independently decodes both payloads
using Python's standard ASCII85 and compares all emitted instruction bytes and
constants, forcing the partial path for both supported fixtures. It verifies that
external dependency calls and changed URL constants survive recovery and cleaning.
It also checks lexical renaming, a modified binary operator and constant, plus
fallback when a used handler is unrecognized. It generates 15 synthetic images, including zero groups and
partial ASCII85 groups. It also independently decodes the quoted container in
`other_variant.lua`; a modified input forces the partial path to verify all
instruction bytes and referenced entries. It checks the clean source-like
candidate contains `print("hi")` and its unresolved instruction, and checks
corrupted or ambiguous inputs fail without a guessed report. If handler
recognition fails, it verifies that the partial report is retained. Structural
agreement is not proof of opcode semantics or Lua behavioral equivalence.
