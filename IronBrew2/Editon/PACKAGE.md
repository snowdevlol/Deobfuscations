# Original IronBrew2Deobfuscator package

This is the source and bundled `tools/unluac.jar` from the user's `IronBrew2-package.zip`. The deobfuscator source is from `memcpython/lua-deobfuscators` at `d14f8520a8191a71f0049ea6af82da252d8a7c08`; the sibling IronBrew2 library is from `Trollicus/ironbrew-2` at `4063f3aa6b24d24c0d3ce44da55dbd9d591c2cfd`. Their MIT notices are included. The origin and license of the bundled unluac binary are not established by those source licenses.

The C# source and jar are byte-identical to the package. Only the sibling project's build configuration is retargeted to .NET 8 and its now-unnecessary CodePages NuGet reference removed. The Docker image publishes the CLI and includes its jar next to the executable. The bot tries the separate Original AXOM engine first and falls back to this engine; both may then use the bounded lexical renamer in `../Cleaner/`. Unsupported or invalid output remains unchanged.
