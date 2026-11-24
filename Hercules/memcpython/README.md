# Alternative Hercules research engine

This directory contains the Hercules .NET source and the bundled unluac from `memcpython/lua-deobfuscators` commit `d14f8520a8191a71f0049ea6af82da252d8a7c08`. MIT license is included for the deobfuscator. The bundled unluac has the same SHA-256 as the jar supplied with the IronBrew package; its independent origin/license is not established by the MIT notice. The upstream Lua obfuscator sources and generated build outputs are not copied.

This is a research engine, **not wired to `.hec`**. Static tests on 15 public samples produced Lua 5.2-parseable outputs, but its constant repair inserts guessed nil values, and no behavioral equivalence is established. The existing bot engine retains its conservative partial-report behavior. See `reports/memcpython-xhider-hercules-corpus.md`.
