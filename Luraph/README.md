# Luraph

For the experimental Luraph v14.7 Discord `.lph` command and MoonVeil `.mnv`, see [LuauVMP integration](../LuauVMP-INTEGRATION.md). The earlier v15 engine remains in the tree but is not connected to `.lph`.

## Static constant analysis

[`ConstantDumper/`](ConstantDumper/README.md) is the current experimental
static constant-pool reader and the backend for Discord `.lur` / the `.detect`
button. It does not run input Lua and does not recover the original source.
Its v1–v5.1 support is limited to specific fingerprinted wrappers; consult the
README above for supported profiles, sample results, limits and test commands.

The former experimental C# decompiler has been removed from the bot, Docker
image and working tree. Its inferred parses were not established as correct,
and a source candidate must not be confused with an original program. The
historical corpus reports and `tests/run-corpus.py` remain as records of that
previous engine, not results for the new constant dumper. Re-running that old
runner requires an independently supplied compatible C# executable; it is no
longer built or distributed here. Its source was supplied by the repository
owner in `luraph-csharp.zip` at repository commit
`088f103b1ab22f030348ac0e1f440865e5af4e1a` (archive SHA-256
`d4a3239fa8f8ec9f18c7ce3cae0757966fea2efbc45b12dba24eb16f9e9a535f`);
its redistribution rights were never independently established.

The separately supplied dynamic `Luraph_Dumper.zip` is also not integrated: it
executes input, includes an unverified Windows binary, and was not shown to
provide an OS sandbox. No corpus samples are redistributed or executed.
