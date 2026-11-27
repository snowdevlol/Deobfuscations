# Generated ExFuscator comparison (partial)

`original.lua` is a small program created for this regression. It was protected
using upstream ExFuscator commit `642f823da4b9c264c211a27d3a1bd2bade3bee74`
with `--preset light --seed 777`; the generated wrapper SHA-256 was
`432a1aefc62454a10b979d69f8d796af6f3b5ca5961e3db44a3301a3685c70fc`.
It is not redistributed because the upstream repository does not state a license.
The original SHA-256 is `454cd184f58263e6f45785f1848a038b3b4bf35cdaca9eecb854559015f5172f`.

For this fixed, self-authored example only, original and generated protected
script were run separately using Lua 5.1 under Landlock and seccomp, and both
printed `exf sample\talpha:beta`. This is one observation, not a proof of
correctness. Landlock/seccomp are defense in depth, not a kernel exploit guard.

The bot analyzes the wrapper statically. Before MOD support it stopped at
prototype 0 instruction 34, opcode 22; after MOD support it stops at instruction
39, opcode 209. `conditional-prefix.lua` is the barrier-protected incomplete
prefix from the latter run. It is **not** the full program, equivalent source,
or a runnable result; it has not been executed. The unknown opcode remains in
the separate guarded diagnostic. Wrapper dispatch and environment semantics
remain unverified; the original user-submitted file was not executed.

Optional regression: reproduce the exact wrapper locally, then run
`EXF_GENERATED_SAMPLE=/path/to/protected.lua EXFUSCATOR_DEPS=/path/to/deps node --test DiscordBot/test/exfuscator-generated-sample.test.js`.
The test validates the wrapper hash and checks static output, never executing it.
