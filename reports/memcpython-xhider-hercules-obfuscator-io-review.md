# Review: Xhider, Hercules and obfuscator.io

Upstream: `memcpython/lua-deobfuscators`, commit `d14f8520a8191a71f0049ea6af82da252d8a7c08`, MIT license. This review is static; no user or public sample code was executed.

## Hercules

The existing bot has a separate static Python engine. Its BytecodeEncoder source-extraction path works on the repository's `sample_BE.lua`; the new bot integration test checks the actual adapter and parses the output. The bundled maximum VM sample returns a partial report rather than recovered Lua. This is an existing limitation, not proof all Hercules files work. The upstream C# tool is a different implementation; it reads payloads and invokes unluac, but is not integrated or validated here. Upstream source postprocessing and resulting source would require independent behavioral validation on trusted generated fixtures before changing the bot's output contract.

Static regression against the 15 pinned samples from `terrorlua/obfuscator-samples` commit `6fe426e556401fe204e704f3d424f0cdc90232dc`: Python suite 129 tests, 121 passed, 8 skipped; bot Hercules suite before the new test 44 tests, 40 passed, 4 skipped. The corpus tests validate hashes, analysis results and candidate syntax only; they do not execute those public scripts or prove behavioral equivalence. Skips concern unconfigured optional samples or runtimes.

## Xhider

The upstream .NET 8 tool statically parses one wrapper shape and emits candidate Lua. Its emitter defaults an unrecognized instruction opcode to `SemanticKind.Nop` in both `Emit/LuaSourceEmitter.cs` lookup sites, without incrementing `Unknown`. Consequently an exit code of zero / `unknown: 0` alone does not establish complete recovery. No Xhider input or trusted generator was supplied in the upstream folder. A later public-corpus evaluation found an actual unclassified record, and a guarded research copy was added; see `reports/memcpython-xhider-hercules-corpus.md`. Do not wire this as a successful source decoder without addressing variants, limits, output validation and deployment build.

## obfuscator.io

This is a JavaScript deobfuscator, not LuaObfuscator. Upstream `string-decoder.js` executes extracted snippets using Node `vm`; VM recovery uses `vm.runInContext` and `Function(...)`. Node `vm` is not a security boundary. Running these on submitted input in the bot process or merely with `prlimit` would be unsafe. A fail-closed OS sandbox with no network, isolated filesystem, bounded subprocesses/resources and an explicit unavailable error is needed before enabling this tool. Behavior verification based on probes is also not a proof of equivalence. The bot's Lua output validation and branding cannot be applied blindly to JavaScript.

## Next steps

Obtain Xhider and failing Hercules examples and their expected result or version. Test only statically unless a synthetic fixture is known to be safe. Develop and test an isolated JavaScript worker for obfuscator.io, including sandbox escape/timeout regression tests and separate `.js` handling. Do not mark these two tools as supported until those pieces are complete.
