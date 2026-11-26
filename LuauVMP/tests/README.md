# MoonVeil regressions

Run `PYTHONPATH=LuauVMP python3 -m unittest discover -s LuauVMP/tests -v`.
The optional corpus test reads the 30 pinned public v1.4.5 samples in
`moonveil-v145-corpus.json` from `MOONVEIL_CORPUS`; it verifies each Git blob
hash and only statically analyzes them. The samples are not included and must
never be executed. On the current revision 22 yield experimental partial output
and 8 are rejected. Two formerly rejected samples use a constant reader with no
double constants; the test checks their recovered tag types and full payload
consumption. Passing the test does not prove equivalent behavior.

The diagnostic report counts unmapped instructions in all parsed prototypes,
including prototypes not rendered by the decompiler. It separately counts
unresolved string pseudo-operations and emitted unhandled comments. Even zero
counts do not prove complete or correct reconstruction.
