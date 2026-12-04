# Luraph version survey: what exists, and what is easiest to dump

Surveyed the [`terrorlua/obfuscator-samples` Luraph tree](https://github.com/terrorlua/obfuscator-samples/tree/main/Luraph):
**49 version folders, 4,363 files, v1 → v15.2**. Sizes and counts come from the repository tree; the
right-hand measurements come from running the smallest file of each folder through
`Luraph/capture_loadstring.js` (bounded Luau sandbox, `loadstring` stubbed so nothing decoded is executed).

| version | samples | smallest file | stage-1 chunk captured by `capture_loadstring.js` | design |
|---|---|---|---|---|
| v1 | 2 | 40,148 | — (no loadstring call) | raw container + bytecode VM |
| v2 | 1 | 18,113 | — (no loadstring call) | raw container + bytecode VM |
| v3 | 1 | 113,283 | — (no loadstring call) | raw container + bytecode VM |
| v4 | 1 | 43,035 | — (no loadstring call) | raw container + bytecode VM |
| v5.1 | 1 | 55,358 | — (no loadstring call) | raw container + bytecode VM |
| v6.3 | 1 | 67,827 | — (no loadstring call) | raw container + bytecode VM |
| v7.2.3 | 1 | 273,122 | 283,213 B (100%) | source cipher, no VM |
| v8.0 | 1 | 93,219 | 71,546 B (100%) | source cipher, no VM |
| v9.2 | 1 | 90,615 | 98,305 B (100%) | source cipher, no VM |
| v10.2 | 1 | 33,701 | 32,796 B (100%) | source cipher, no VM |
| v11.1 | 1 | 54,316 | 67,518 B (100%) | source cipher, no VM |
| v11.3 | 1 | 120,468 | — (no loadstring call) | source cipher, no VM |
| v11.5 | 2 | 68,864 | 92,698 B (100%) | LPH container + bytecode VM |
| v11.6 | 1 | 67,150 | — (no loadstring call) | LPH container + bytecode VM |
| v11.8.1 | 1 | 39,060 | — (no loadstring call) | LPH container + bytecode VM |
| v12.2 | 1 | 71,546 | — (no loadstring call) | LPH container + bytecode VM |
| v13.2.1 | 3 | 57,856 | — (no loadstring call) | LPH container + bytecode VM |
| v13.4.3 | 1 | 264,648 | — (no loadstring call) | LPH container + bytecode VM |
| v13.4.5 | 5 | 222,748 | — (no loadstring call) | LPH container + bytecode VM |
| v13.5.3 | 2 | 465,445 | — (no loadstring call) | LPH container + bytecode VM |
| v13.5.4 | 1 | 97,502 | — (no loadstring call) | LPH container + bytecode VM |
| v13.5.6 | 4 | 38,449 | — (no loadstring call) | LPH container + bytecode VM |
| v13.5.8 | 2 | 444,162 | — (no loadstring call) | LPH container + bytecode VM |
| v13.5.9 | 2 | 42,131 | — (no loadstring call) | LPH container + bytecode VM |
| v13.6.6 | 8 | 127,401 | — (no loadstring call) | LPH container + bytecode VM |
| v13.6.7 | 16 | 132,185 | — (no loadstring call) | LPH container + bytecode VM |
| v13.7 | 2 | 36,554 | — (no loadstring call) | LPH container + bytecode VM |
| v13.8 | 2 | 104,135 | — (no loadstring call) | LPH container + bytecode VM |
| v13.8.1 | 11 | 107,267 | — (no loadstring call) | LPH container + bytecode VM |
| v14.0.2 | 11 | 96,654 | — (no loadstring call) | LPH + base85 + zstd/LZMA + VM |
| v14.0.3 | 19 | 44,124 | — (no loadstring call) | LPH + base85 + zstd/LZMA + VM |
| v14.1 | 35 | 53,211 | 2,922 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v14.2 | 83 | 33,652 | 53,592 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v14.3 | 858 | 423 | — (no loadstring call) | LPH + base85 + zstd/LZMA + VM |
| v14.4 | 21 | 39,540 | 75,675 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v14.4.1 | 697 | 40,112 | 78,173 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v14.4.2 | 160 | 4,000 | — (no loadstring call) | LPH + base85 + zstd/LZMA + VM |
| v14.5 | 13 | 73,225 | 2,480 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v14.5.1 | 36 | 65,143 | 2,478 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v14.5.2 | 157 | 53,089 | 92,641 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v14.6 | 1026 | 140 | — (no loadstring call) | LPH + base85 + zstd/LZMA + VM |
| v14.6.0 | 1 | 946,722 | 2,484 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v14.6.2 | 2 | 95,484 | 2,482 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v14.7 | 1123 | 47,332 | 48,084 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v14.8 | 12 | 113,290 | 69,197 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v14.9 | 7 | 212,717 | 73,772 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v15.0 | 12 | 170,950 | — (no loadstring call) | LPH + base85 + zstd/LZMA + VM |
| v15.1 | 7 | 280,360 | 97,174 B (100%) | LPH + base85 + zstd/LZMA + VM |
| v15.2 | 6 | 185,739 | — (no loadstring call) | LPH + base85 + zstd/LZMA + VM |

## v14.6 at runtime (env-logger round)

`Luraph/v146/logger.js` runs a v14.6 sample inside the simulated Roblox environment and records what it
does; the measured round over 13 samples is [v146/report.md](v146/report.md), with a link per sample.
Two results carry evidence: `e45f80fbe0bad64c.lua` (v14.6.2) finishes on its own after passing 2,567
characters to `loadstring` and calls `game:HttpGet("/loader/stage2/?k=")`; `38efd642c16bd672.lua`
(v14.6.0) reaches its capture at the default 30,368,384-step budget for a 946 KB
file (2,000,000 was not enough), and calls
`game:HttpGet("https://raw.githubusercontent.com/Lucent-N/Nexus/refs/heads/a/src/onset")`. Six samples
stopped at the loop budget, two ran past the 45-second wall clock, and three are truncated 20,000-byte
files that do not compile. This is observed behavior in a simulated environment — not decryption, not
the protected program's source, and not a statement about the other v14.6 files.

## What the measurements show

Three different designs, not one product evolving smoothly:

1. **v1 – v6: raw container + bytecode VM.** The payload literal starts with `\x1bLPH` and a version byte,
   and there is no `loadstring` call at all — the file decodes its data and interprets it in place. The
   container is the simplest Luraph ever shipped (no base85, no compression), but the *program* is bytecode.
2. **v7 – v11.5: source cipher, no VM.** The file is a visible decoder that ends in
   `loadstring(<decoded text>)()`. Stubbing `loadstring` returns the text: 71 KB – 283 KB of **valid Luau**
   per sample (v9.2: 98,305 bytes, 100% printable, compiles). This is the only family where the protected
   program's text exists in memory as text.
3. **v11.6 – v15.2: `LPH` container + base85 + zstd/LZMA + VM.** What this repository already decodes for
   v14.7. Capturing `loadstring` here yields the **VM implementation** (`return({...})` or
   `local R=...;return({...})`) — a real result, but not the program.

## Easiest thing to build a dumper for: v7 – v11.5

**Recommended first target: v9.2** (98 KB sample, 98,305-byte chunk) or **v8.0** for a smaller file.

Why this family and not another:

* no VM to reverse: the decoding logic is ordinary, readable Lua in the file itself;
* the result is already source: the captured chunk compiles as Luau, so it can be validated and inspected
  with the tools that already exist here;
* it is fast and cheap: ~100 ms per file, and the same sandbox handles all six versions;
* it isolates the remaining problem honestly — the captured chunk is *stage 1*, a decoder that carries the
  protected program's own data in its tail (binary-escaped string). Stage 2 is a data-format problem, not
  an instruction-set problem, which is a much smaller thing to finish.

## What "easiest" does not mean

The capture is not devirtualization, and it is not the user's source: for v7–v11.5 it is the layer the
protected file was about to execute, with its identifiers still obfuscated. For v11.6+ it is the VM. A
running sample can also fail for reasons unrelated to the encoding (missing Roblox API, a guard, a loop),
and the tool reports that instead of guessing.

## Reproduce

```
node Luraph/capture_loadstring.js <sample.lua> [out.luau]
```

It refuses to overwrite an existing output, and nothing decoded is executed. The survey above came
from running that one command over each sample in a throwaway directory; the numbers are in the
table, not restated here.
