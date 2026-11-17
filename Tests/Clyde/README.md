# Clyde standalone test tool

This directory contains a separate static Clyde Protection deobfuscator and quality-gate tests. It reads the protected input without executing it. Supported sample variants can be lifted, but it is not a complete Clyde decompiler and inferred names are not necessarily the original names.

Requires Node.js 16+; parser dependencies are included in this directory. From `Tests/Clyde/`:

```sh
node clyde-deob.js input.lua -o output.lua
node clyde-deob.js input.lua --strings --all
node clyde-deob.js input.lua --strict
node clyde-deob.js --help
node test/run-tests.js
```

The default output is `<input>.deob.lua`. `--all` also saves the peeled VM stage; `--strings [file]` saves recovered constants. `--quiet` prints only the path, `--json` emits a machine-readable summary, and `--no-verify` disables the quality gate. `--strict` exits nonzero if verification fails. Exit codes: 0 success, 1 deobfuscation failure, 2 usage error, 3 unrecognized input, 4 strict verification failure.

The static quality gate checks syntax, suspicious free names, declaration order, and known VM scaffolding. It cannot establish runtime equivalence. In the current checkout, the test suite reports two failures: inferred Roblox identifiers and the committed golden output differ. Report unsupported inputs with the failure stage and reason; do not assume every Clyde build is covered.

The bundled `deob/vendor/luaparse` retains its own MIT [license](deob/vendor/luaparse/LICENSE).
