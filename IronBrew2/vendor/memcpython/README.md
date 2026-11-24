# Experimental upstream IronBrew deobfuscator sources

The bot is wired to the restricted `--arena` fallback after the existing engine rejects an input. The fallback rejects ambiguous parses, numeric constants, unknown instructions, warnings, partial unluac output, captured cells, calls and most other opcodes. It bypasses the upstream postprocessor, which can delete live locals. This is a deliberately very limited candidate generator, not proof of equivalence or complete Edited support. The .NET 8 engine and Docker build have not been tested in this environment. See `reports/ironbrew2-memcpython-assessment.md`.

Provenance:

* `IronBrew2Deobfuscator/**/*.cs`: https://github.com/memcpython/lua-deobfuscators at `d14f8520a8191a71f0049ea6af82da252d8a7c08`, MIT; see `DEOBFUSCATOR-LICENSE.txt`.
* `IronBrew2/**/*.cs`: https://github.com/Obfuscator-Collections/IronBrew2 at `a66f5bd9871f72176426848b4a7c52d6d99918af`, **Edited version**, MIT; see `IRONBREW-LICENSE.txt`. This selection is not proof that it is the exact library used in upstream's own build.
* The dependency sources are copied unchanged. The library project is retargeted from .NET Core 2.2 to .NET 8 without its obsolete package reference; the deobfuscator project no longer includes the upstream prebuilt `unluac.jar`. The deobfuscator has a restricted bot worker, exact-only classifier option, and raw unluac output mode. These changes need a .NET 8 build test. The library alone was compiled as a temporary .NET Core 3.1 project, not as the checked-in .NET 8 project.
* No upstream build outputs or JARs are included. The bot image builds unluac from `MoonSec/deps/unluac/source` and provides it using `UNLUAC_JAR`. Compatibility with this deobfuscator has **not** been verified.

The existing IronBrew candidate cleaner is restricted to its own reconstructed source shape. It must not be applied indiscriminately to this alternative engine's output. A safe integration needs separate validation and differential tests for the pipeline and cleanup, preserving the existing watermark and bot interface.
