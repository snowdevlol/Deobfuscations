# Corrected static test of memcpython with the user's package

## Correction

The earlier test used the Edited IronBrew2 library as the missing sibling dependency. That was a mistake: the classifier uses reflection over the sibling library's opcode definitions, so the library changes the results. The user's `IronBrew2-package.zip` supplies the **Original** Trollicus library. With that library, the earlier 1,004 unknown opcodes and partial-unluac result for `00e75195d0d1623c` do **not** apply. The earlier claims of thousands of unknown opcodes for `045a` and `08f8` were also artifacts of that incorrect dependency. The user's claim that the tool produces a result was correct, and the earlier comparison was misleading.

## Setup

The package identifies the deobfuscator as `memcpython/lua-deobfuscators` commit `d14f8520a8191a71f0049ea6af82da252d8a7c08` and the sibling dependency as `Trollicus/ironbrew-2` commit `4063f3aa6b24d24c0d3ce44da55dbd9d591c2cfd`. Its deobfuscator source and `unluac.jar` match the upstream copy used in the earlier test.

The package sources were compiled with Roslyn 5 and run on native .NET 10.0.15 with Java 17 and the package's `unluac.jar`. This was a compatibility harness, not a stock .NET 8 SDK build: generated-regex methods were replaced in memory with equivalent `Regex` constructors and a native entry-point wrapper was added. The package's original library and enum were used without the earlier added enum; the original decompilation/postprocessing logic and real Java process ran. No submitted Lua, generated Lua or bytecode was executed.

## Reproduction and observations

- `Hoa.txt` is byte-for-byte identical to the package's `045a98b481e5b500_deobfuscated.lua`, not an output identified in the package for `00e75195d0d1623c`. The package supplies `045a` and `00917` as inputs.
- For both packaged inputs `045a` and `00917`, the regenerated `.lua`, `.luac` and `.map.txt` match the package artifacts byte-for-byte. The `045a` run reports zero unknown and zero custom placeholders, with two open-result warnings. Its 885,316-byte Lua output passes a Lua 5.2 syntax parse. The `00917` output is 182 bytes and passes through unluac successfully.
- For the public `00e75195d0d1623c` input (SHA-256 `00e75195d0d1623c1148bfcd2b4b311dd103d53329bb6bc07ca2847a9e8227ae`), the corrected run reports successful unluac output, 3,861 instructions, zero unknown and 66 custom VM-only placeholders. Its 14,042-byte source passes a Lua 5.2 syntax parse.
- For public `08f8c04554780afc`, the corrected run reports successful unluac output, 51,730 instructions, zero unknown and 978 custom VM-only placeholders. Its output also passes Lua 5.2 syntax parsing.

Syntax and byte-identical reproduction do not establish behavioral equivalence. Lua 5.1 parsing rejects the `goto` syntax present in these outputs. Open-result warnings, placeholders and source postprocessing remain meaningful limitations; the package's README itself warns that `045a` equivalence is not guaranteed. AXOM still rejects `00e` due to conditional branch scope. Full Edited/Cleaner support remains unfinished.
