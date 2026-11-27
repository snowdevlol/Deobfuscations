# Instance name cross-check regression

`original.lua` is self-authored. The locally generated wrapper used upstream
ExFuscator commit `642f823da4b9c264c211a27d3a1bd2bade3bee74` with
`--preset light --seed 2`, SHA-256
`2cf680c745b72e2608b8e45eae21128476a2844c58031eed10a3edb35d975a26`.
The upstream wrapper is not redistributed because its license is unspecified.
`reconstructed.lua` is the conditional static model annotated by the sandbox
cross-check; `cleaned.lua` is the same model after the bot output cleaner. Neither
is the original source or a general equivalence guarantee.

The original, protected wrapper, and cleaned reconstructed function with the simulated
`environment` and `resolve_global` supplied were each run in a separate
ExFuscator Env sandbox. All three recorded `Instance.new("ScreenGui")`, the
`Name` assignment `EvidenceDemo`, and return `EvidenceDemo`. This is evidence
for this sample in this simulation only; it does not validate other programs,
real Roblox behavior, VM dispatch, or arbitrary guards.

To rerun the protected comparison, set `EXF_OBJECT_SAMPLE` to the exact wrapper
and `EXFUSCATOR_DEPS` to the Python dependencies before running
`node --test DiscordBot/test/exfuscator-env-object.test.js`.
