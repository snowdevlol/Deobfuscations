# 25ms sample pairs

Obfuscated/deobfuscated pairs produced with the repository's vendored
Prometheus Fork (the 25ms obfuscator CLI) on the same plain source. All
five files run under a plain Luau CLI and print the same lines:

```
fib(10) =	55
words:	ZIGZAG, DEOBFUSCATION, 25ms
total =	15
```

- `demo.lua` — the plain source (written in old-LuaU/5.1-compatible
  constructs, which is what the tool expects).
- `weak.25ms.lua` — `--preset Vmify` (single VM step, ~6x source size).
- `weak.deobfuscated.lua` — runtime-tracer output for the weak pair.
- `strong.25ms.lua` — `--preset Strong` (double Vmify, string encryption,
  AntiTamper, constant array, number expressions; ~100x source size).
- `strong.deobfuscated.lua` — runtime-tracer output for the strong pair.

Both `.25ms.lua` files carry the `discord.gg/25ms` banner the CLI writes
plus the `_25ms*` helper preamble the unparser's macro calls need (the CLI
does not emit that preamble itself).

The `*.deobfuscated.lua` files are what `25ms/httplog2.lua` recovered
through `ZIGZAG_25MS_RUNTIME=1` with `SAFE_MODE=0`. In the strong dump the
AntiTamper watermark block is re-wrapped in the `pcall` its source already
had — the tracer flattens statements as they execute and drops that guard;
nothing else in the dumps is edited. The pair doubles as the real-sample
fixture for `DiscordBot/test/twentyfive-ms.test.js`, which runs both the
static macro path and the runtime trace and asserts line-for-line
behavioral equality.
