# Vendored MoonVeil deobfuscator

- Upstream: https://github.com/prostone4/Moonveil-1.4.5-Deobfuscator
- Commit: `6a20a2463bc2e789010e62b55bb6a8d73784bcbc` (2026-11-28)
- Licence: MIT, retained in `LICENSE` (author: LeakD, https://leakd.fr)

Vendored source only (`bin/`, `obj/` excluded), with the single local change
listed below.

## Local changes

1. `MoonVeil/Cli/Program.cs` reads `MOONVEIL_WORKDIR` and falls back to
   `<binary dir>/work`. Upstream always wrote its dump scratch space next to the
   binary, which a multi-tenant bot cannot allow: concurrent submissions would
   share one directory. `DiscordBot/src/moonveil-engine.js` sets that variable to
   a fresh per-run directory and deletes it afterwards.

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

## It is the only `.mnv` engine

`DiscordBot/src/luauvmp.js` used to hold a static LuauVMP worker that tried to
lift the VM without running it. Its output named no opcodes it had not proved
and left whole ranges as `unhandled OP228`, which is why `.mnv` files looked
like failures. `.mnv` now delegates straight to this project: if the CLI or
`luau` is missing the command says which one, and if the CLI rejects an input it
repeats the CLI's own `FAILED: …` line. Nothing else answers to `.mnv`.

## How the image ships it

`DiscordBot/Dockerfile` builds this project in a `mcr.microsoft.com/dotnet/sdk:10.0`
stage (`dotnet publish -c Release -r linux-x64 --self-contained true`,
single file), copies the published tree to `/app/tools/moonveil/`, and ships
`luau` as `/usr/local/bin/luau`. The interpreter is built from the pinned tag
(`codeload.github.com/luau-lang/luau/tar.gz/refs/tags/0.747`, target
`Luau.Repl.CLI`) rather than taken from the release archive: the archive's
contents are not contractual, and a missing `luau` used to break the whole
deobfuscator silently. The runtime stage then sets:

```sh
MOONVEIL_EXECUTABLE=/app/tools/moonveil/MoonVeil
MOONVEIL_CS_ENABLED=1
LUAU_BIN=/usr/local/bin/luau
```

`dump_prelude.luau` and `mock.luau` are `CopyToOutputDirectory` items, so they
land next to the published binary where the CLI expects them. The image also
creates `<binary dir>/work` as `node` for anyone running the CLI by hand; the bot
does not use it, because it sets `MOONVEIL_WORKDIR` to a per-run directory and
serialises runs so two submissions cannot read each other's dump.

The image also refuses to build quietly into a broken state: it checks the
published binary, both `.luau` files, the interpreter, the CLI's usage exit code,
and finally `moonveil-engine.availability()` inside the finished stage.

To run MoonVeil outside this image, build it yourself and point
`MOONVEIL_EXECUTABLE`/`MOONVEIL_DLL` and `LUAU_BIN` at the results. Without those
`.mnv` says which piece is missing; there is no second engine behind the command,
so an unbuilt host has nothing to fall back to.

## What the dump stage can and cannot do

`Dump.Run` executes the submission in a bare `luau` interpreter whose only
concession to Roblox is `require` being disabled (`dump_prelude.luau`). A file
that touches `game`, `Instance` or `workspace` while it loads therefore raises a
Lua error. That is harmless when the VM entry has already been hooked — the dump
is captured first and the error arrives afterwards, which is why a genuine
v1.4.5 sample still yields one layer of `@@MVDUMP_*` output — but a file whose
load-time path dies before the entry produces `VM program extraction failed:
<lua error>` and nothing else. The bot reports that as a missing environment
rather than as a broken input.
