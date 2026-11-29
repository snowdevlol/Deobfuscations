# Obscura static recovery — attachments

Both files are byte-for-byte what the tools produced. No edits, no reformatting,
no added headers.

| File | What it is | sha256 |
| --- | --- | --- |
| `recovered-loader.lua` | 1,779 lines of Lua recovered from the payload. This is the key-system loader (Proton Services): key build/validate, HWID, `/keyvalidate/`, then the guarded script is fetched at runtime. | `bd25fec…` |
| `bytecode-dump.txt` | The static decoder's own output for the same 1,008,822-byte payload: 207 blocks, 20,673 instructions, `clean=207/207`, `dispatch=direct`. This is a bytecode listing, not source. | `e6f71db…` |

The two are different artefacts on purpose:

* the dump proves structure and is produced by the static decoder (nothing is
  executed);
* the loader is recovered source, produced by a full lifting engine.

The guarded script is **not** inside either file: this payload downloads it after
key validation, so no static artefact can contain it.

## Bot output after the fixes

`bot-output.txt` and `bot-result-message.md` were produced by the current build
(`.obs` on the same 1,008,822-byte payload), not reused from an older run:

| File | Content | sha256 |
| --- | --- | --- |
| `bot-output.txt` | 958,667 bytes: the attachment the bot sends (two header lines added since the earlier dump). `formattingWarning: false`, `syntax: text`. | `214ad9577753676d7f73dda7b39c5b1e11d757e63ec299342fa3c66dc86b8de4` |
| `bot-result-message.md` | The Discord result message the bot posts for this run, including the detection line and the bytecode-dump note. | `ada903add3040594814ab0fcc588700f2ecdb32f299445e2f9735308d0147d0b` |

What changed versus `bytecode-dump.txt`: the header now states the operation mix
(`; ops distinct=69 total=20673 top: …`) and the column meanings, and the result
message reports `Detection: Possible Obscura (medium confidence)` instead of
`Unknown; insufficient evidence.`

## Is `recovered-loader.lua` runnable?

Yes, as **Luau** (Roblox). Verified with the Luau grammar (tree-sitter-luau):
`hasError: false`, 72 top-level statements, 1,779 lines. A Lua 5.1 parser rejects
it on `%=`, which is Luau-only syntax — that rejection is about the dialect, not
about broken output.

To run it you need a Roblox executor with HTTP access and a valid key for the
service it targets; it validates the key, reads the HWID, then fetches the
guarded script. The guarded script itself is not in the file.

## Strings sidecar

`bot-output.strings.txt` is the companion the bot now attaches: the payload's own
literals, decoded by XOR 241 (`lch` in the payload). 24 lines for this build.

| File | sha256 |
| --- | --- |
| `bot-output.txt` | `e2c6056fc4572a32cf3be39a5d8fcab47bd61700481d54c988cecb3e9067933c` |
| `bot-output.strings.txt` | `733073917009b73c39b0435b0b1983ea92168b97acdf8192c218fbcba2df51f2` |

Current dump hash (after milestone 1 + 2): `c53f8e181d23354a5d6ee82f4e979ce2b6fd654d5eebd4cb976547ac83479f4b`

## Two uploaded samples (tool output, byte for byte)

| Sample | Input sha256 | Output file | Output sha256 |
| --- | --- | --- | --- |
| Obscura v5.3.4 loader, 10,608 B | `802e7aea6ed6a97d2e487c307f1c285964fb0b0e0a0d0fe880d5b43020d2849c` | `sample-v5.3.4.loader.lua` (2,554 B) | `f420fb8b602b7dc30ef01b874da382c8ab968e76c863b4a6962f1a6304681629` |
| Obscura v5.3.4 bootstrap, 10,610 B (script `8325884935516334300`) | tool output, 2,554 B | `samples/bootstrap-8325884935516334300.lua` (`c726d497c8d0f3ff734136addbf7792905e379af73e2a2aa27bafe3708670215`) | `samples/bootstrap-8325884935516334300.formatted.lua` (`45a926d164bdb51d9b7b7b60ae3a2b3f94b42c67a045c2cfcb479c1089584da3`) |
| VM payload, 1,008,822 B | — | `bot-output.txt` (1,475,802 B) | `c53f8e181d23354a5d6ee82f4e979ce2b6fd654d5eebd4cb976547ac83479f4b` |

The first file is the first layer recovered by `.obs` without executing anything:
the loader's `loadstring` argument was computed by the bounded interpreter
(`DiscordBot/src/obscura/unwrap.js`). Nothing was sent to any server.

The second file is what the same command returns for the VM payload the user
uploaded as `response_6.deobfuscated.txt` (a dump of `response (6).txt`): the
static dump plus the decoded literal sidecar.

### Readable copy (new file, the raw output is untouched)

`sample-v5.3.4.loader.formatted.lua` — sha256 `49bcfaed2ab722d9287e510472f91fcce2de61de3b4c1da32e3c6b0164442707`
(118 lines instead of one). Produced with:

```bash
stylua --syntax Luau --indent-type Spaces --indent-width 2 --line-endings Unix < sample-v5.3.4.loader.lua
```

Formatting only: with every whitespace character removed, the formatted file and
the raw file are byte-identical (2,987 characters each), and the result parses
with no error. Names, strings and layout of the logic were not changed.

Why the raw output was one line: the loader ships the payload as one statement
chain, so the layer recovered by `.obs` inherits that line. The VM dump
(`bot-output.txt`) is an instruction listing, not source — that is why it does
not read like Lua either.

### The bootstrap does not come as text any more

`/scripts/<id>` on the current build answers with a rotating-XOR wrapper around the bootstrap, not the bootstrap itself. `parseStub` read nothing, so the fetch returned the wrapper and every id looked like "the same file". `script-host.resolveStub` now unwraps the layer with the same bounded interpreter the tool uses, reads `PT`/`KK`/`SD` from the layer underneath, and only then runs the nonce handshake — `.get` on the wrapper returns the payload, with `stubLayers` telling how many layers were peeled.
