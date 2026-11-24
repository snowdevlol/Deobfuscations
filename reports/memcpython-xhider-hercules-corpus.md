# Public-corpus evaluation: memcpython Hercules and XHider

Static analysis only: none of the public inputs or generated outputs was executed. All tests use upstream `memcpython/lua-deobfuscators` commit `d14f8520a8191a71f0049ea6af82da252d8a7c08`. A local Roslyn compatibility harness compiled the C# sources (replacing GeneratedRegex with equivalent regular Regex constructors for the harness) and used native .NET 10 plus Java; this was not an SDK 8 publish or Docker build. Lua syntax was checked with luaparse, not by running Lua.

## Hercules

15 hash-pinned inputs from `terrorlua/obfuscator-samples` commit `6fe426e556401fe204e704f3d424f0cdc90232dc` were used; exact names and hashes are in `Hercules/reports/corpus-join-fallback.json`. The upstream C# tool produced nonempty files and exit 0 for all 15. All 15 parsed as Lua 5.2/5.3, but not Lua 5.1 (goto/labels). Syntax and exit status do not prove behavioral equivalence.

The upstream C# decoder's `RepairConstants` uses a scoring heuristic and fills missing slots with nil; the existing Python analysis flags ambiguous constants and unsupported semantics in these samples. In particular the 0122 root shows 188 decoded constants against 189 declared. Whether any guessed value matches the VM requires proof; therefore these files must not replace the existing bot's explicitly partial reports as verified source. No .NET 8 self-contained publish was tested here.

## XHider

A public corpus was found in `BlackCatOfficialytb/xhider-deobfuscator` commit `c814dbe0de976d236e553f73157d932e4eff4047`. Of 35 files with `XHD:` after excluding three files named as static-decrypted outputs, the unmodified tool returned exit 0 for only `basic_mode/fibo.lua` (SHA-256 `99464a510b3fa28406bcb8c8221c38e4437f9c240ad019a296d491a871e36c8e`). The other 34 failed: 29 container keys not found and 5 VM runtime shapes not recognized. This is a limited public sample, not a complete survey.

That one apparently successful sample returned `unknown: 0` and 206 bytes of source, but inspection of its trace reveals a decoded instruction with opcode `0xC8` absent from the 19 classified handlers. The unmodified emitter defaults missing opcodes to NOP. It has not been established whether this record is reachable executable code or data; it is not safe to claim the emitted source equivalent. The locally modified version rejects this file with `XHIDER_UNSUPPORTED_OPCODE` and exit 3 before emitting source. The new coverage test also checks synthetic missing, unknown and known handlers. Further format and control-flow analysis is required before relaxing the guard.

## Integration status

Source for both research engines is now stored under `Hercules/memcpython/` and `XHider/memcpython/` with their MIT notices. They are not linked to the bot. The existing `.hec` engine and its conservative partial-report behavior remain unchanged. Obfuscator.io remains unintegrated: it runs input-derived JavaScript and needs a tested fail-closed OS sandbox and separate JavaScript pipeline. The presence of open source alone does not prove correctness or make execution safe.
