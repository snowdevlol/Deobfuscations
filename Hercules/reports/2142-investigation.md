# 2142c9b6896ab6ea: static VM investigation

The user's encrypted input was inspected without execution, as was the user's
separately supplied reconstruction. Its SHA-256 is
`e931ad2b9f3c390c1b71c5852c79ecf3791ee16966622f6bb33b9a3e0a55193f`.
The user reports that the reference text was produced by another decompiler,
not the original; it is not ground truth. Shared strings and the `Default`
setting strongly suggest the same payload, but do not prove equivalence.

The decoded VM contains 15 prototypes and 762 instruction records. There are
no out-of-range constant references or inferred boundaries. Fourteen isolated
candidate functions are produced; root reconstruction is blocked because a
zero-byte string has wrapper-dependent behavior. Candidate counts are neither
source recovery percentages nor semantic validation.

## Wrapper evidence (exact sample only)

The wrapper was parsed as Lua 5.1 syntax, not executed. Its constants reader
reads a 32-bit string length and executes `if (length == zero) then return end`
before reading bytes. The wrapper sets the relevant zero variable to `0` in
its initialization. Consequently, conditional on reaching this reader with
those bindings, a zero-byte string becomes Lua `nil`, not `""`.
The root's zero-based PC 208 has `SETTABLE` with RK key `Default` and a
zero-byte string RK value (index 95). The reference text instead shows
`Default = ""`; neither that text nor the raw byte alone establishes runtime
behavior for other wrappers.

There is a further important mismatch that prevents safely declaring the
candidate equivalent to this particular wrapper. Its instruction reader, when
B is a constant, writes the resolved B constant into the instruction's `A`
field. Its `SETTABLE` handler subsequently reads that same `A` field both as
the constant key and as the register-table index. For example root PC 140 has
wire A=8 and RK B=`Title`; the existing generic reconstructor would write
register 8's table, whereas this wrapper's visible handler indexes the register
array using the replaced A value. This is a static comparison, not evidence that
the original executes successfully: wrapper initialization, control flow and
actual runtime state are not verified. It is not safe to silently switch empty
strings to nil in the general reconstructor or present its output as a faithful
program. A wrapper-specific profile requires verified handling of these and the
other VM operations, plus trusted behavioral fixtures.

The other decompiler's text is also not sufficient proof: its
`deepIntegrityCheck` text returns booleans, but its caller invokes the returned
value as a function. This discrepancy should not be silently repaired or
attributed to the original source.

## Opt-in entry preview

`readable_preview.py` can now produce a compact entry candidate for this sample. It merges straight-line dispatcher blocks and uses an explicit injected binding for the ambiguous zero-byte string rather than inventing its value. Nested closures are included when they pass candidate generation. This is unverified code, not the original source, and it does not solve the wrapper A-field mismatch above. It compiles as Luau without being run; compilation is syntax validation only. If any root or nested prototype has an unresolved constant or unsupported opcode the exporter fails rather than filling it in.
