# Eatfuscator randomized samples — v1

These are the synthetic originals and **90 unverified source-like candidates**
from the 130-sample test described in
[`Eatfuscator/tests/randomized/README.md`](../../../Eatfuscator/tests/randomized/README.md).
The path spelling `eatfucator` is intentional. Open a candidate in `recovered/`
and compare it with the identically numbered input in `original/`.

[`manifest.json`](manifest.json) lists every input, build seed, assumed layout,
status, hashes and (where applicable) explicit rejection reason. The 40 rejected
cases have no candidate file. The upstream obfuscated artifacts and bytecode
oracle dumps are not committed; their SHA-256 hashes identify the tested files.
The test harness can regenerate the input corpus, but upstream uses additional
randomness so regenerated artifacts need not have identical hashes.

The candidates are inspection aids, not proven equivalent to the originals;
the reconstruction omits other VM prototypes and assumes nominal globals,
known seed and layout, and ordinary VM flow. Do not run obfuscated artifacts or
untrusted loaders. See the test report for coverage and limitations; this is
not evidence of support for arbitrary Eatfuscator inputs.
