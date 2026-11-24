# Experimental upstream IronBrew deobfuscator sources

These sources are staged for integration, **not wired to the bot**. They have not yet been built or tested together here and must not be treated as a production deobfuscation engine. In particular, upstream can emit placeholder instructions, partial unluac output, or IR fallback while reporting success; its postprocessor can delete live local declarations. See `reports/ironbrew2-memcpython-assessment.md`. Do not route user input to this program until those issues and the remaining classification/VM-semantic differences are addressed and tested.

Provenance:

* `IronBrew2Deobfuscator/**/*.cs`: https://github.com/memcpython/lua-deobfuscators at `d14f8520a8191a71f0049ea6af82da252d8a7c08`, MIT; see `DEOBFUSCATOR-LICENSE.txt`.
* `IronBrew2/**/*.cs`: https://github.com/Obfuscator-Collections/IronBrew2 at `a66f5bd9871f72176426848b4a7c52d6d99918af`, **Edited version**, MIT; see `IRONBREW-LICENSE.txt`. This selection is not proof that it is the exact library used in upstream's own build.
* Both source sets above are copied unchanged. The local project files differ: the library is retargeted from .NET Core 2.2 to .NET 8 without its obsolete package reference; the deobfuscator project no longer includes the upstream prebuilt `unluac.jar`. These changes need a .NET 8 build test. The library alone was compiled as a temporary .NET Core 3.1 project, not as the checked-in .NET 8 project.
* No upstream build outputs or JARs are included. The bot image already builds its own unluac from `MoonSec/deps/unluac/source` and provides Java. Compatibility with this deobfuscator has **not** been verified. Upstream's current jar discovery still expects `tools/unluac.jar`; wiring and process limits must be addressed before use.

The existing IronBrew candidate cleaner is restricted to its own reconstructed source shape. It must not be applied indiscriminately to this alternative engine's output. A safe integration needs separate validation and differential tests for the pipeline and cleanup, preserving the existing watermark and bot interface.
