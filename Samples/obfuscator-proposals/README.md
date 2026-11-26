# Samples for the proposed obfuscators

All original files contain the same locally authored Lua program, to make the outputs comparable. These are **protected files**, not deobfuscated outputs. Run unknown protected files only in an appropriate sandbox.

## Zenfus

`zenfus/protected.lua` was generated from `zenfus/original.lua` with [Zenfus](https://github.com/Zaenalos/Zenfus) at commit `94d4ae19edfc388e6badce3d2bd44126945c6e11`, using Lua 5.4.8 and `luac5.4`:

```
lua cli.lua -V 5.4 -i Inputs/arena.lua -o Output/arena.lua --no-color
```

Upstream is MIT licensed; the copyright notice is retained in the fixture folder. Original and output each printed `Hello from sample\t12` and exited successfully in separate restricted Lua 5.4.8 processes. This is one observed case, not a general equivalence claim.

## fxip/luaobfus and birthdates/Lua-Obfuscator

Both repositories have exactly the same `obfuscator.h` (SHA-256 `07b8cf775ec237469b4ce57a95fc33588df73008720d48dc24d89d4badf1415b`) containing the same embedded Lua encoder, and their C++ frontends use the same output wrapper. The protected examples are consequently identical; they are **not two independent encryption schemes**. The repositories advertise different licenses (MIT and GPL-3.0, respectively); their provenance and licensing relationship is unclear. No upstream source code is included in these two output files.

The upstream Windows executables were **not** run. Instead, the embedded Lua string was extracted verbatim from the shared C++ header using a compiler, executed in a restricted Lua 5.1.1 process with `codeTable` set to the locally authored original, and the exact C++ output wrapper was applied. The sample input has no blank lines, so the C++ frontend's blank-line filtering does not change it. Upstream revisions: [fxip/luaobfus](https://github.com/fxip/luaobfus/tree/653ada08c097216160f30bc73a42609ae7e14739) `653ada08c097216160f30bc73a42609ae7e14739`; [birthdates/Lua-Obfuscator](https://github.com/birthdates/Lua-Obfuscator/tree/cecde2edb445af212d427a140ab18f61b0ca93b2) `cecde2edb445af212d427a140ab18f61b0ca93b2`.

Original and generated output each printed `Hello from sample\t12` and exited successfully in separate restricted Lua 5.4.8 processes. The emitted `load or loadstring` wrapper does not work as written on standard Lua 5.1, where `load` expects a reader function. This sample demonstrates the transformation but does not prove the complete Windows programs were built or run.

## FusGato v1

No sample generated yet. The upstream [FusGato v1](https://github.com/adzwang/fusgato-v1/tree/fa8c93d6c13e5cadaa26b0477a319eef697e373a) at `fa8c93d6c13e5cadaa26b0477a319eef697e373a` requires Luvit; it is not installed in this environment, and fetching a prebuilt runtime was blocked. Upstream describes this version as half-working. No substitute or synthetic protected file is presented as its output.
