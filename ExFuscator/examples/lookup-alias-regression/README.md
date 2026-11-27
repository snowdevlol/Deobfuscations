# Reused global lookup comparison

`original.lua` is self-authored. It was protected with upstream ExFuscator
commit `642f823da4b9c264c211a27d3a1bd2bade3bee74`, using
`--preset light --seed 2`. Its generated wrapper SHA-256 is
`6d25bec388a5951deff43bb4cc10484ac79cb4f85fdf9bde399de275c1fa4a0e`.
The wrapper is not redistributed because the upstream repository does not state
a license. The original SHA-256 is
`768ebcf4780cdf80282b0f8ec29ca1d069ece276830b82bd4f3098c04cf917aa`.

Before this change the reconstructor stopped at prototype 0 instruction 2,
when copying a pending global lookup. Afterward the real bot sandbox returned
`partial_model_reconstructed`. `reconstructed.lua` is a conditional decoded
model, not proven original or generally equivalent, and requires an explicit
caller-provided environment.

For this self-authored sample only, the original, generated protected script,
and reconstructed function with `{print=print}` were separately run using Lua
5.1 under Landlock and seccomp. Each printed `first` and then `second` on
separate lines. This is one observation, not an equivalence proof. Isolation
is defense in depth, not protection against kernel vulnerabilities. The user's
submitted input was not executed.

To repeat the static bot regression, generate the exact wrapper locally and run
`EXF_LOOKUP_SAMPLE=/path/to/protected.lua EXFUSCATOR_DEPS=/path/to/deps node --test DiscordBot/test/exfuscator-lookup-sample.test.js`.
The test checks the hash and never executes input or output.
