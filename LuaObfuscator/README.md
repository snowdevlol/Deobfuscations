# LeakD Deobfuscator

Static **LuaObfuscator** deobfuscator.

Supports:
- Chaotic Good
- Chaotic Evil

## Usage

```bash
node index.js <file.lua>
```

```bash
node index.js script.lua --out clean.lua
```

Result goes to `output/<file>/reconstructed.lua` if you don’t pass `--out`.
The default output passes through a conservative quality gate. If the VM map
contains unknown opcodes, reconstruction removes too much control flow, or the
generated Lua is not parseable, the tool keeps the validated rewritten source
instead of silently returning an incomplete `do end` reconstruction. Use
`--unsafe-reconstructed` only to inspect the old best-effort output.

## Notes

This is a source-level VM lifter, not a general-purpose Lua bytecode
decompiler. A syntactically valid file is not enough if control-flow
instructions were dropped. See `DECOMPILER_RESEARCH.md` for the planned CFG,
AST, pretty-printer, and validation improvements based on current Lua/MoonSec
decompiler designs.

MIT licensed → [LICENSE](./LICENSE)

## Discord

LeakD → [discord.gg/qteAQmfJmP](https://discord.gg/qteAQmfJmP)
