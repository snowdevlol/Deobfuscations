# AZT public sample reconnaissance (static only)

This is reconnaissance, **not version support**. The user's closed-source AZT
version is not identified by these samples; names in the repository and
watermarks are claims made by the sample author, not verified provenance.
The samples were read as data and were not executed or checked into this repo.
There are no corresponding original programs or behavioral oracles here.

Source: [`aztvn/sample-obf` at `84c9b399d1fad9c667ea4796434b7dc11dddfd39`](https://github.com/aztvn/sample-obf/tree/84c9b399d1fad9c667ea4796434b7dc11dddfd39/AZT).
This revision contains folders called `v3.0.2` and `Moon/v1.0.8`; neither is
necessarily the user's version or the latest available version.

| Sample path | SHA-256 | Header claims |
| --- | --- | --- |
| `AZT/Moon/v1.0.8/1.lua` | `42519f42769ec7adce78c4c1cd2d004a4ed9940677493906b14e54fa76957ebc` | AZT Moon 1.0.8 |
| `AZT/Moon/v1.0.8/2.lua` | `73029ce73c6546951a5a82d0c5370f02a457acca03ecf0bc43e213e6a18bb97c` | AZT Moon 1.0.8 |
| `AZT/Moon/v1.0.8/3.lua` | `53d433a526c352409f3db6cdaa76e4aeebe2550f0381361a1e4959a238f168f1` | AZT Moon 1.0.8 |
| `AZT/v3.0.2/1.txt` | `957c7a226986905a77156fcf5bb72592f6478d19b6e80b1fe2c3270675aa5d60` | AZT Obfuscator V3.0.2 |
| `AZT/v3.0.2/2.txt` | `53c76f4b2d3244ab7e2959ec6c54f25659d55a42bf911656aff1aa6f9a1a23e8` | AZT Obfuscator V3.0.2 |

The existing `AZT/inspect_azt.py` rejects all five with `unsupported wrapper:
payload marker`. The Moon samples contain long bracketed strings starting
`AZT/` and `AZT&` and references to Luau `buffer` functions and
`loadstring or load`. The v3 samples parse as Lua 5.1 using the bot's
`luaparse` dependency, whereas the Moon samples contain syntax that this Lua
parser rejects; that result alone is not a full dialect or semantic analysis.
The two families are structurally different from the exact wrapper profile the
inspector currently supports. A header or a marker is not sufficient evidence
for decoding or trusting a wrapper.

To implement and validate support, obtain the exact failing version and
small, harmless source/output pairs produced by it (multiple examples and
settings), plus the actual error. Reverse the wrapper's serialization and VM
statically, add conservative checks and independently derived test oracles,
and compare behavior only on reviewed synthetic fixtures in an appropriate
trusted environment. Never run arbitrary samples or generated candidates.
