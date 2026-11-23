# Sample sets: source, protected artifact, and analysis

Each of the ten fixtures has three corresponding files:

- `original/sample_NAME.source.lua` is the **original upstream test input**,
  copied from the `source_fixture` path in `manifest.json`. It was not recovered
  by this tool.
- `sample_NAME.lua` is the corresponding upstream obfuscated artifact. Treat
  it as untrusted executable code; **do not run it** for analysis.
- `analysis/sample_NAME.analysis.json` is the output of static extraction and
  partial decoding with this repository's tool. It includes candidate decoded
  constants in Base64, words, and seed-derived candidate instruction names.
  **It is not the original source, a verified disassembly, or a proof of runtime
  behavior.** It can contain decoys. See the parent README for limitations.

`analysis/sample_escapes.pseudo.txt` additionally illustrates the experimental
Lua-like pseudocode generated from candidate instructions. It is **not**
original or executable Lua, and contains symbolic registers and unlifted code.

The originals, artifacts and format are from
[tienxida112-blip/Eatfuscator](https://github.com/tienxida112-blip/Eatfuscator)
at commit `06e542b4e01e40c21dbb49f2ac9e062359664f0b`, AGPL-3.0-only; see
`../UPSTREAM-LICENSE.txt`. The upstream `Samples/manifest.json` links each
original to its artifact and seed. Our `manifest.json` additionally records
SHA-256 hashes and oracle data.

For example, to regenerate the escapes report **without running the artifact**:

```sh
python3 Eatfuscator/inner_image.py Eatfuscator/samples/sample_escapes.lua \
  --constants --layout 1,2,3,0 --seed 2363405184 --infer-layout \
  > escapes.analysis.json
```

The seed and layout are known from the upstream sample manifest and generator,
not recovered or validated as runtime behavior by the tool. Using a candidate
layout or seed on another input does not establish authenticity. Do not mistake
these analysis reports for decrypted Lua programs.
