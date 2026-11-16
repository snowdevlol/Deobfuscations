# LuaObfuscator Deobfuscator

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
The default CLI passes through a conservative quality gate. If the VM map
contains unknown opcodes, reconstruction removes too much control flow, or the
generated Lua is not parseable, it exits without writing an output file; the
source fallback is still the obfuscated VM and is not presented as a successful
deobfuscation. Use `--json` to inspect the quality assessment,
`--allow-source-fallback` to explicitly export the still-obfuscated source, or
`--unsafe-reconstructed` to inspect the best-effort reconstruction. Neither
explicit option establishes runtime equivalence.

## Notes

This is a source-level VM lifter, not a general-purpose Lua bytecode
decompiler. A syntactically valid file is not enough if control-flow
instructions were dropped. See `DECOMPILER_RESEARCH.md` for the planned CFG,
AST, pretty-printer, and validation improvements based on current Lua/MoonSec
decompiler designs.

MIT licensed → [LICENSE](./LICENSE)
