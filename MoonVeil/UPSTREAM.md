# Vendored MoonVeil deobfuscator

- Upstream: https://github.com/prostone4/Moonveil-1.4.5-Deobfuscator
- Commit: `6a20a2463bc2e789010e62b55bb6a8d73784bcbc` (2026-11-28)
- Licence: MIT, retained in `LICENSE` (author: LeakD, https://leakd.fr)

Vendored unmodified, source only (`bin/`, `obj/` excluded).

## Why it is opt-in

The CLI reaches the VM program by **executing the submitted script** with a
standalone `luau` interpreter and hooking the VM entry (`Dump.Run`), then
decompiling the dump it captured. Every other engine in `DiscordBot/` analyses
statically, so this one is gated behind `MOONVEIL_CS_ENABLED=1` and labelled as a
runtime result in the reply.

## Building it

Requires the .NET 10 SDK and `luau` on PATH:

```sh
cd MoonVeil && dotnet build MoonVeil.slnx -c Release
```

The bot finds `MoonVeil/bin/<Configuration>/net*/MoonVeil.dll` (or
`MoonVeil/MoonVeil/bin/...`), or an explicit `MOONVEIL_EXECUTABLE` /
`MOONVEIL_DLL`, and needs `luau` on PATH or `LUAU_BIN` set.
