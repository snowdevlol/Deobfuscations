# Fixed-arity call comparison

`original.lua` is a self-authored sample. It was protected using upstream
ExFuscator commit `642f823da4b9c264c211a27d3a1bd2bade3bee74`, with
`--preset light --seed 2`. The generated wrapper SHA-256 is
`ab5ff00256d16717fdce4fe777f7fca022430396147a544f954c20a657475f1b`.
The wrapper is not redistributed because the upstream project has no stated
license. The original SHA-256 is
`98fda5643eaf0e87e51fc10187a1d081ade844be50bf11a81ae3fbd506eb1fed`.

Before this change the decoder stopped at prototype 0 instruction 4, CALL2
(opcode 94). Afterward the real bot sandbox returned
`partial_model_reconstructed`. `reconstructed.lua` is the conditional
instruction-model result, not proven original or generally equivalent; it
requires a caller-provided environment.

For this fixed self-authored sample only, the original, generated protected
script, and reconstructed function supplied with `{print=print}` were run
separately using Lua 5.1 under Landlock and seccomp. Each printed
`ExF call\t42`. This single observation does not prove general equivalence;
Landlock and seccomp are defense in depth, not protection against kernel bugs.
The user-submitted input was not executed.

To repeat the static bot regression, generate the exact wrapper locally and run
`EXF_CALL_SAMPLE=/path/to/protected.lua EXFUSCATOR_DEPS=/path/to/deps node --test DiscordBot/test/exfuscator-call-sample.test.js`.
The regression checks the input hash and never executes the input or output.
