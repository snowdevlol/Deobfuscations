# Original IronBrew2Deobfuscator package

This is the source and bundled `tools/unluac.jar` from the user's `IronBrew2-package.zip`. The deobfuscator source is from `memcpython/lua-deobfuscators` at `d14f8520a8191a71f0049ea6af82da252d8a7c08`; the sibling IronBrew2 library is from `Trollicus/ironbrew-2` at `4063f3aa6b24d24c0d3ce44da55dbd9d591c2cfd`. Their MIT notices are included. The origin and license of the bundled unluac binary are not established by those source licenses.

The C# source and jar are byte-identical to the package. Only the sibling project's build configuration is retargeted to .NET 8 and its now-unnecessary CodePages NuGet reference removed. The Docker image publishes the original CLI and includes its own jar next to the executable. The bot copies its source output without formatting or rewriting it; the separate AXOM engine remains in the repository but is not used by `.ib2`.
