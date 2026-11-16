# Prometheus Deobfuscator integration

This folder contains the Prometheus deobfuscator source supplied for this bot, reduced to the JavaScript modules used by its parser and reconstruction pipeline. The upstream archive did not include a package manifest or a license file.

The engine parses the input into an AST and reconstructs its VM. For constant-array and encrypted-string recovery, upstream code compiles and calls helper functions extracted from the input with `luau-web` in a WebAssembly Luau state. It does not run the complete input script or the reconstructed output. This is a limited emulation step, not a purely static analysis. The bot invokes the worker as a child process with a timeout, bounded process output, and an 8 MiB input/output limit, then validates and formats the result before returning it.

The `luau-web` dependency is pinned in `DiscordBot/package.json`. The old standalone obfuscator launcher and unused legacy decryption module are intentionally excluded from this integration.

The bot adapter disables the upstream inline/localify passes because representative Strong and WeAreDevs samples produced malformed source with those aggressive rewrites. This conservative mode yielded syntactically valid output for four of five selected samples in the local corpus. The Weak sample still contains a missing right-hand expression (`V or`); the bot rejects it rather than guessing a value or claiming it recovered original source. Syntactic validity is not proof of semantic equivalence or exact original names.

The `advanced/` directory contains the supplied LeakD/Prometheus pipeline as a self-contained fallback. The adapter tries the conservative legacy pipeline first, then runs this fallback with detection disabled because the bot's top-level detector has already classified the request. Empty or unparsable fallback output is discarded. The fallback source and its MIT license are kept isolated so it can be upgraded or removed without changing the legacy modules.
