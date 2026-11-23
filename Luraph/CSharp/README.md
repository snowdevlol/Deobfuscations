> **Integration note:** This user-supplied research engine has been modified to reject unresolved NOPs, preserve incomplete fragments as errors, reject unchanged non-LPH input, and guard any candidate against execution. No Luraph version is confirmed supported. Original project information follows; its referenced `Samples` directory was not in the upload. See `../README.md` for provenance and limitations.

# LuraphDeobfuscator

Lua VM deobfuscator in C#.

## Why we made this

Honestly:
- we were bored
- then we thought maybe we could sell it
- then ego got involved and we made dumb calls

So we are releasing it open source now.

This is for reverse engineering research, debugging, and tooling R&D.

## What this repo is

- code for unpacking and lifting Luraph-style VM blobs
- to help people learn and understand that any obfuscator can be deobfuscated with time.
- not perfect, not magic, sometimes held together with duct tape

## Legal note

This project is published as a general reverse engineering R&D tool, like other analysis tools used by researchers.

It does not ship proprietary vendor binaries, leaked source, or paid signatures.

Use it only where you have legal authorization. You are responsible for how you use it.

## Build

```bash
dotnet build
```

## Run

```bash
dotnet run -- decompile Samples/sample1.lua
```

Use `--help` to see commands.
