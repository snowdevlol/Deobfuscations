# AZT randomized test samples

Three distinct synthetic Luau inputs in `original/` were processed with the
actual AZT generator at commit `0e9deef928aee9db388ea72f3ce5e7b8661876e2`.
Each sample uses an independent 32-bit seed from `crypto.randomBytes`; the
chosen seed, original and encrypted SHA-256, decoded AST hash, and independent
constant-pool oracle are recorded in `manifest.json`. The generator's root
`lph_vm_template.lua` was copied to the expected `assets/` path in the temporary
upstream checkout before generation. The generated wrapper contains upstream
MIT-licensed template text; see `../tests/fixtures/UPSTREAM-LICENSE.txt`.

| Sample | Seed | Coverage |
|---|---:|---|
| `sample-01.lua` | 3299636004 | numeric loop, table, local function, multiple returns |
| `sample-02.lua` | 2283738977 | method, generic loop, compound assignment, Luau if expression |
| `sample-03.lua` | 1658930735 | varargs, table, repeat loop, conditional break |

Example from the repository root:

```sh
python3 AZT/candidate.py AZT/samples/encrypted/sample-01.lua -o sample-01.candidate.txt
python3 AZT/inspect_azt.py AZT/samples/encrypted/sample-01.lua -o sample-01.analysis.json
```

Tests parse/decrypt statically and compare against generator oracles. An optional
trusted Luau compiler checks syntax only. An additional opt-in test executes
only the three hash-pinned synthetic originals and the corresponding exact,
hash-pinned candidates and compares their observed output and return values.
The encrypted wrappers and arbitrary inputs are never executed. The candidate
omits wrapper effects and is not a verified equivalent of the original.
