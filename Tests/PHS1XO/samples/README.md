# PHS1XO manual test samples

Upload each file in `encrypted/` to the bot with `.phs`. The matching files in
`original/` are provided for comparison; do not submit them as encrypted
inputs. Sample 03 includes UTF-8 Arabic text.

These three benign synthetic programs were processed using the upstream
[PHS1XO generator](https://github.com/PHS1XO/discord-bot-lua-obfuscator/blob/dd2287dcb64523982c25ef9ace8d89e6bbd2c87b/obfuscate.lua)
(blob `00232e170bd21748922d7e88e8b30d277d529009`) with random seeds
81404, 81405 and 81406. The generator ran in Wasmoon on these trusted inputs;
the generated wrappers and embedded scripts were not executed. Static
extraction with the bot's limited worker was checked byte-for-byte against each
original, plus the generator's `--// Decompiled Code. ` and `--SCRIPT` prefix
and its extra trailing newline. This is not a live Discord test or proof of
runtime equivalence. The generator references a global separator that may alter
runtime behavior; inspect output rather than running unknown files.
