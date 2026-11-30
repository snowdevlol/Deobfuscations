# MoonVeil deobfuscator

- Licence: MIT, see `LICENSE`

Source only (`bin/`, `obj/` excluded), with the changes this repository makes
listed below.

## Local changes

1. `MoonVeil/Cli/Program.cs` reads `MOONVEIL_WORKDIR` and falls back to
   `<binary dir>/work`. The CLI used to write its dump scratch space next to the
   binary, which a multi-tenant bot cannot allow: concurrent submissions would
   share one directory. `DiscordBot/src/moonveil-engine.js` sets that variable to
   a fresh per-run directory and deletes it afterwards.
2. `EntryRe` in `Bytecode/Dump.cs` and `Verify/Trace.cs` tolerates whitespace
   inside the loader entry it hooks. The entry had to be written
   with no spaces at all (`=(function(E,fc)E=Ha(E)`), so an obfuscator run that
   emitted `=(function(Wa,sb)\n    Wa=Tb(Wa)` was reported as `no entry` even
   though the construct is the same one. The pattern still requires the same
   shape — two parameters, the first reassigned from a call of itself — so the
   hook lands on the same statement it always did.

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

## Coverage, measured

All 709 samples in `terrorlua/obfuscator-samples` (`MoonVeil/`, 18 versions) were
run through `Split`/`EntryRe`/`Patch` and `dump_prelude.luau` under `luau` 0.747
on 2026-11-16:

| | files |
|---|---|
| dump captured | 529 (75%) |
| `no entry` | 180 |
| per-layer budget of 60 s exceeded | 2 |

By version: 1.3.1–1.3.3 and 1.4.1–1.4.2 are 100%, 1.4.0 23/25, 1.4.3 10/11,
1.4.4 18/19, 1.4.5 391/471, 1.3.0 48/106, 1.2.x 4/30, 1.0.x and 2.0.x 0/15.

The remainder is not a matching problem that a wider regex fixes. Two shapes
account for it, and both would need new code, not a new pattern:

- **Flattened loaders.** 42 of the failing v1.4.5 files keep the whole loader in
  one state machine and their only two-parameter functions are string decoders
  (`(function(Jh,fv) … Ya[1]=Ya[1]..Ko(ti(Vh(…`). Hooking one of those dumps the
  decoder's input, not the VM program.
- **Other formats.** MoonVeil 2.0.x has a different prologue and no entry
  construct at all; 1.0.x and 1.2.x are older layouts. MoonVeil 1.4.5 does not
  claim them.

Extraction is also not decompilation: this table counts dumps, not recovered
source. The .NET stage is what consumes the dump, and it was not exercised here.

## MoonVeil 2.x is a different machine

`2.0.x` files carry `-- This script was generated using MoonVeil 2.0.x-beta` and
open with `return({v=…, r=…, a=bit32.bxor, …}):H(…)`: a table of single-letter
functions, one per handler, called through `H`. There is no loader entry of the
`a = f(a)` shape and no program table, so `Dump.Patch` has nothing to hook and
`VmSpecBuilder` has no spec to build — the 1.4.x decompiler cannot read it, and
the same file run under `luau` with the 1.4.5 prelude produces no `@@MVDUMP`
layer because the hook never lands.

### What the bot does with 2.x instead

The 1.4.x decompiler still cannot read it, and a wider 1.x pattern does not
help. What 2.x does expose is its operands: in the older builds every one is
fetched through `a.i[k] or a:j(x, y, k)`, and `j`, `k`, `l`, `E`, `F`, `G` are
pure functions of their literal arguments — `a.i[d] = bxor(b, K1) - bxor(c, K2)`
and the like. `DiscordBot/src/moonveil-v2.js` parses the chunk, collects every
such site, generates a `luau` probe that asks the chunk's **own** decoders for
each value, writes each value back as a literal, and cuts the `:H(...)` call off
before the probe runs: the decoder closures are called, the program body is not.

Measured over the four published 2.x builds:

| build | files | operands read | what comes back |
|---|---|---|---|
| `2.0.5-beta` | 1 | 924 / 924 | rewritten, one statement per line |
| `2.0.12-beta` | 1 | 0 (literals already) | refused: no layout could be proved |
| `2.0.15-beta` | 2 | 319 / 319, 331 / 331 | rewritten in its original line, no reflow |
| `2.0.26` | 3 | 0 (literals already) | all three laid out and proved |

The later builds stopped hiding operands — `{[0b11]=0b10}` is already a
literal — so for them the pass has nothing to decode and only the layout is on
offer. The layout is a real Luau parse (`tree-sitter-luau`), so every
statement of every `block` gets its own line and `end`/`else`/`elseif`/`until`
come back out to the level of the construct that owns them; nothing inside an
expression is ever broken.

Neither layout nor rewrite is trusted on inspection. `luau` compiles the same
tokens to the same bytecode for `2.0.15-beta` whether the file is one line or
four thousand, and the two still decode their payload differently, which is the
whole problem: some of these builds number their lines as part of the program,
so a reflow is a semantic edit. The rule that follows is behavioural — the
upload and the candidate are each run once under `luau` and must match on
stdout, stderr and exit status after the file name and line numbers are
stripped. The operand rewrite is checked the same way before anything is laid
out, the layout is tried (parse tree first, block breaks second) and kept only
if it also matches, and a layout-only build that cannot be proved is refused
with `MNV_V2_UNSUPPORTED` and its version rather than shipped. `2.0.15-beta`
therefore arrives with its operands decoded and its original line structure
intact, and `2.0.12-beta` — which decodes its payload flat and fails with
`unpack: data string too short` once the same tokens are broken across lines —
is refused.

What that is: readable operands, one statement per line where that can be
proved, and a file that still runs. What it is not: a decompilation. The generated
handlers, the boxed values (`{[1]=3,[3]=v}`), the flattened dispatch and the
string pool stay as they are. `.detect` reports `MoonVeil 2.x` as its own family
and offers `.mnv` for it, since that command is what reads it.
