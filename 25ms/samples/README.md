# 25ms sample pair — Prometheus Fork (`--preset Vmify` / `--preset Strong`)

`demo.lua` is the plain-LuaU source: banner-free, no macros, no helpers. Each
obfuscated file is what the vendored CLI actually writes — the
`discord.gg/25ms` banner and the program, nothing else. No helper preamble is
prepended: native output references the operator macros and expects the
ecosystem's loader to provide them.

## Chain

1. **Obfuscate** with the vendored tool (`artifacts/25ms-obf/`, git-ignored):

   ```sh
   cd artifacts/25ms-obf
   python3 run-obf.py --preset Vmify  --nocolors --out work/weak.raw.lua  work/demo.lua
   python3 run-obf.py --preset Strong --nocolors --out work/strong.raw.lua work/demo.lua
   ```

2. **Normalize the macros** with `25ms/normalize-macros.js` (the same tool
   `reconstruct25ms` runs as its static path): every `_25msXX(...)` call site
   becomes the ordinary operator it stands for.

3. **Recover the source** with the vendored Prometheus engine:

   ```sh
   node WeAreDevs-Deobfuscator/bot-adapter.js <norm> <deob>
   ```

   The engine (`deobfuscate()`) parses, folds, lifts, inlines and re-scopes —
   a fully static pipeline; the payload never executes.

4. **Strong only**: drop the AntiTamper prelude the Strong preset prepends
   (everything up to and including `if not v1 then f1() end`). Vmify has no
   such prelude. The recovered program starts at the first user statement.

Steps 2–4 are exactly what the bot runs: the `.25ms` command and the
`.deobf` button both go through `recoverSourceFile` in
`DiscordBot/src/twentyfive-ms.js` (normalize → engine → AntiTamper strip,
with an honest fallback to the normalized VM if the engine cannot recover),
and `ZigZagV2` dispatches to the same shared runner. When the rewriter has
nothing to work with (missing banner, or a Prometheus generation without the
macro pass), the same function gives the engine one direct attempt before it
refuses with a fixed code — never a silent success and never a broken file.

## Wild and matrix fixtures

Two fixture directories back `DiscordBot/test/real25ms.test.js`:

- `real25ms/` — 19 real uploads: the Prometheus samples from the public
  `terrorlua/obfuscator-samples` repository plus the `cookieys` loader pair.
  Sixteen must come back as an output file through `recoverSourceFile`; the
  other three are known engine limits (two produce decompilations that do not
  parse, one is a prettified render the detector's style gate rejects) and
  must refuse with `TWENTYFIVE_MS_BANNER` instead of writing junk.
- `matrix25ms/` — eight emitter outputs of `demo.lua` covering every macro
  the rewriter consumes (`Strong`, `Vmify`, `Normal`, `Minify`, each in its
  default and `--pretty` render), all of which must deliver an output file.

Garbage inputs (syntax errors, binary bytes) are generated inside the test
and must be refused with one of the fixed codes — a refusal, not a crash.

## Evidence (measured on these files)

| file | bytes | note |
|---|---|---|
| `demo.lua` | 998 | source; runs on the Luau in `Luraph/archive147/runtime/` |
| `weak.25ms.lua` | 4,531 | Vmify preset: 4.54× the source, banner + program |
| `weak.deobfuscated.lua` | 880 | 0.88 of the source |
| `strong.25ms.lua` | 74,102 | Strong preset: 74.25× the source, banner + program |
| `strong.deobfuscated.lua` | 908 | 0.91 of the source, AntiTamper prelude removed |

- Both `.deobfuscated.lua` files run on the shipped Luau and print exactly
  what `demo.lua` prints — pinned by `DiscordBot/test/twentyfive-ms.test.js`.
- Both ratios sit inside the requested 1:0.8 … 1:1 band (same test file).
- Structure kept: the recovered `fib` and `slug` functions, both `ipairs`
  loops, the `repeat/until` accumulator, and every `print`. Names are
  engine-generated (`f1`, `v1`, …); values match the source (`fib(10) = 55`
  survives as a call because `fib` has observable prints).
- No macro calls, no AntiTamper guard, no `getgenv` in either recovered file.

## Not claimed

- `reconstruct25ms` (the DiscordBot static path) still only repairs macros:
  its output is a parseable VM, not source. The `.deobfuscated.lua` files come
  from step 3 and are labeled recovered source, not proven-equivalent.
- The runtime tracer (`ZIGZAG_25MS_RUNTIME=1`, `SAFE_MODE=0`) is unchanged and
  stays opt-in; it receives the standard macro runtime in its sandbox because
  native uploads do not define those macros themselves.
- No API key, no network: every step is local static analysis (the tracer
  executes only behind the explicit opt-in).
