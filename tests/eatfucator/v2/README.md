# Eatfuscator randomized source candidates — v2

This reruns the 130 synthetic inputs used by [v1](../v1/README.md) with the
expanded root-path lifter and the optional `--source --readable` AST presentation.
Originals remain in [`v1/original`](../v1/original); compare each with the same
number in [`recovered`](recovered). The names `v1`, `v2`, etc. are synthetic;
the original local names are not recorded by the protected image.

The run produced **112 candidates** and **18 explicit rejections** (six branch,
six loop, six closure cases). The [manifest](manifest.json) gives all 130 seeds,
layouts, original hashes, artifact hashes, candidate hashes and rejection
reasons. The obfuscated artifacts and build dumps are not committed; upstream's
additional randomness means regeneration may produce different hashes.

All 130 decoded instruction sets matched upstream build dumps. The 112 candidates
passed Lua 5.1 syntax checks and matched original print arguments in the
restricted AST oracle. That oracle covers only this synthetic subset and does
not execute artifacts or establish general equivalence. The test used one
instruction layout and the known build seeds. The 18 cases remain unsupported;
a missing candidate is not evidence that the original program was empty.

Candidates omit non-root VM prototypes and depend on nominal global/environment,
seed, layout and flow assumptions. Do not execute untrusted loaders or treat any
candidate as proven original source or equivalent behavior. Run the reproducible
harness described in [`Eatfuscator/tests/randomized`](../../../Eatfuscator/tests/randomized/README.md).
