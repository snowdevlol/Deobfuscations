These synthetic sources and bytecode are regression fixtures. The `.luauc` files
were generated without executing the sources using official Luau `luau-compile`
0.747: `luau-compile --binary source.luau > source.luauc`. They use bytecode
version 14. Tests execute only these trusted synthetic sources/candidates to check
observed behavior; production decompilation never executes submitted bytecode.
