# LuaObfuscator decompiler research

## What the current implementation does

`LuaObfuscator` is a source-level VM lifter. It detects Chaotic Good/Chaotic Evil wrappers, extracts an embedded bytecode-like representation, infers an opcode map, builds a register IR, reconstructs control flow, and prints Lua. It is not currently a general Lua/Luau bytecode decompiler.

The main correctness risk is in `Utils/out.js`: `cleanCfg()` removes jumps with heuristic passes, `emitSl()` skips `JMP`, `FORPREP`, and `FORLOOP` when structuring fails, and `step()` silently emits no code for `UNKNOWN` and several unsupported operations. Those choices can produce syntactically valid Lua that no longer has the original behavior. The old output path also had no syntax or semantic-loss gate.

The first safety change is now in place. `quality.js` validates the reconstructed source with `luaparse`, records unknown opcode and aggressive jump-removal signals, and falls back to the validated rewritten source when reconstruction is unsafe. The old output remains available explicitly with `--unsafe-reconstructed`, so debugging is still possible without making unsafe output the default.

## What the newer MoonSec/Lua decompiler designs do differently

The current `jte/lua-decompiler` project separates the pipeline into a disassembler/bytecode model, CFG construction and structuring, AST generation, a Lua pretty-printer, and optional deobfuscation passes. It supports Lua 5.1–5.5, LuaJIT, and Luau bytecode. Its important correctness rule is that irreducible control flow is preserved with a state-machine fallback instead of being dropped. See [jte/lua-decompiler](https://github.com/jte/lua-decompiler).

The Prometheus/MoonSec-oriented deobfuscator projects use a separate static-pass pipeline. Their documented passes include wrapper removal, constant/string decoding, proxy-local undo, environment normalization, and initial dispatcher flattening. They also expose snapshots and optional dynamic tracing so each transformation can be inspected rather than applied as one opaque rewrite. See [Prometheus-Deobfuscator](https://github.com/0x251/Prometheus-Deobfuscator) and [Prometheus-DeobfuscatorV2](https://github.com/0x251/Prometheus-DeobfuscatorV2).

Traditional `luadec` is useful for Lua 5.1–5.3 bytecode, but it is not a substitute for Luau support. See [luadec](https://github.com/viruscamp/luadec). The older public [MoonSec source repository](https://github.com/RealSourceLeaks/moonsec-source-code) is useful as historical reference only; it is not a modern, maintained decompiler implementation.

## Build plan

1. **Preserve the VM IR first.** Every opcode must remain represented even when the opcode map is uncertain. Unknown operations should carry their raw opcode and operands into the disassembly/IR rather than becoming an empty statement.
2. **Use a CFG-backed fallback.** When structured `if`/loop recovery fails, emit a valid state-machine loop with explicit program-counter transitions. Do not skip jumps or loop instructions.
3. **Make transformations proof-gated.** Constant folding, dead-code removal, jump cleanup, and CFF flattening should apply only when the target block and side effects are proven. Each pass should report input/output metrics and be independently disableable.
4. **Generate an AST, then print it.** Reconstruction should build a Lua AST first. The pretty-printer should own spacing, commas, indentation, table layout, and parenthesization. Formatting must never be implemented by deleting source lines or collapsing tokens.
5. **Validate twice.** Parse the generated Lua before writing it, then run structural checks for unresolved registers, unknown opcodes, missing function targets, invalid labels, and excessive instruction loss. If a check fails, return the best validated source representation with a visible quality warning.
6. **Add fixtures by obfuscator family.** Each family needs a small source/obfuscated/output corpus covering closures, upvalues, varargs, table constructors, method calls, numeric and generic loops, `break`/`continue`, nested functions, and flattened dispatchers.
7. **Add an optional dynamic trace only in isolation.** The Prometheus-style trace can help resolve opaque runtime constants, but it must be sandboxed and must never be required for the default static decompiler path.

## Current status

- Added `luaparse` as a standalone dependency.
- Added `quality.js` and tests for safe fallback behavior.
- Made safe fallback the default CLI behavior.
- Added `--unsafe-reconstructed` for comparison/debugging.
- The attached sample parses as Lua 5.1, but parsing alone does not establish runtime equivalence; the next required milestone is the lossless CFG/state-machine fallback.
