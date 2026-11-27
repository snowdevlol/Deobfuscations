# Register-key table comparison

`original.lua` is a self-authored test program. It was protected with upstream
ExFuscator commit `642f823da4b9c264c211a27d3a1bd2bade3bee74`, using
`--preset light --seed 2`. The generated wrapper has SHA-256
`64789be080c6ef2f3f5c63cd296a46b8e5b111e7be99e67753f287600f6a5236`.
It is not redistributed because the upstream repository does not state a
license. The original SHA-256 is
`5cd7b803d687c0cd79e79567e89376646d5b0d4cc25839a118d73f0f068b2e93`.

Before register-key table support the reconstructor returned `unavailable` at
prototype 0 instruction 6, `SETT` (opcode 12). Afterward the real bot sandbox
returned `partial_model_reconstructed`: `reconstructed.lua` is its decoded-model
output, a function requiring an explicit environment. No claim is made that it
recovers original names or is generally equivalent to the wrapper.

For this fixed self-authored sample only, the original, generated protected
script, and reconstructed function with an empty environment were separately
run with Lua 5.1 under Landlock and seccomp. Each returned `42`. This single
observation is not a general equivalence proof; Landlock/seccomp do not protect
against kernel vulnerabilities. The user-submitted input was not executed.

To repeat the static bot regression with a locally generated exact wrapper:
`EXF_TABLE_SAMPLE=/path/to/protected.lua EXFUSCATOR_DEPS=/path/to/deps node --test DiscordBot/test/exfuscator-table-sample.test.js`.
The test checks the hash and never executes the wrapper or output.
