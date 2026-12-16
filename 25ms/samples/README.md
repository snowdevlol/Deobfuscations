# 25ms sample pair

A verified obfuscated/deobfuscated pair produced with the repository's
vendored 25ms obfuscator (the Prometheus CLI, `--preset Vmify`).

- `demo.lua` — the plain source.
- `demo.25ms.lua` — the obfuscator's output plus the format's macro helper
  preamble (the CLI writes the `discord.gg/25ms` banner but not the
  `_25ms*` helper definitions the unparser's calls need).
- `demo.deobfuscated.lua` — produced by the runtime tracer
  (`25ms/httplog2.lua`, reached through `ZIGZAG_25MS_RUNTIME=1` with
  `SAFE_MODE=0`).

All three run under a plain Luau CLI and print the same lines:

```
fib(10) =	55
words:	ZIGZAG, DEOBFUSCATION, 25ms
total =	15
```

The pair doubles as the real-sample fixture for
`DiscordBot/test/twentyfive-ms.test.js`.
