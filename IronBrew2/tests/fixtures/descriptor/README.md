# Descriptor inspection fixture

`trusted.lua` is an original synthetic test program. `trusted.obfuscated.lua`
and `trusted.unminified.lua` were generated from it with the public MIT-licensed
`Obfuscator-Archives/IronBrew2-DefCon42` source at commit
`368a36a73285644576e0e4918aa8d5a570190721`. A temporary copy was retargeted to
.NET Core 3.1 and local Lua 5.1 tools. No obfuscator algorithm was changed.

The serializer in that temporary generator was instrumented to record each
non-data instruction after register updates and opcode mutation, immediately
before it was written. `instructions.json` rows are
`[virtual_opcode, a, b, c, type, constant_mask]`. The decoder checks serialized
fields against this independent trace. The `c` field is absent from ABx/AsBx
wire instructions and is not compared for those types.

The trusted original and its VM were run under Lua 5.1 and both printed
`total 120`. This validates only the synthetic program. The public sample is
never executed or redistributed; its optional regression requires a separate,
SHA-256-pinned file. This fixture is not evidence of general source reconstruction of the descriptor
family. The separate legacy CLI rejects recovery; the AXOM bot supports some
fixtures but not all descriptor variants.
