# Goofy static reading aid

The adapter treats input as data, checks size and Lua 5.3 syntax, and returns the source unchanged as `formatted`. Guard deletion, tuple simplification and check inlining are disabled: matching a pattern does not prove that calls, errors, helper bindings or debug observations are unchanged. It does not devirtualize an input. `.gof` consequently delivers the Goofy reconstruction, not a guard-stripped candidate; `.gof --raw` skips the adapter. A delivery banner can shift line numbers. A reconstructed source remains unverified, not the original program.

The optional adapter never evaluates input, but the v11 analyzer itself executes portions of recognized input and is not a security sandbox. Syntax validation does not prove safety or equivalence. The `.decomplier` marker and family-bearing filename are forgeable and are not evidence of provenance. The plugin runs as trusted code with bounded input and a child-process timeout.
