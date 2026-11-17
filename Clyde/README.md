# Clyde deobfuscator

A static deobfuscator for supported Clyde Protection variants. It does not execute the protected input. Coverage is incomplete; unsupported formats can fail with a stage and reason. A successful lift or syntax check does not prove behavioral equivalence.

## Usage

```sh
cd Clyde
npm ci
node cli.js input.lua -o output.luau
node cli.js input.lua -o exact.luau --vm-exact
node cli.js input.lua -o raw.luau --no-restore
npm test
```

The default CLI reviews the lift, attempts source-oriented arithmetic reconstruction and then runs an independent restoration pass. The default can differ from the original VM when metatables or globals are modified. `--vm-exact` retains the verified VM arithmetic helpers; it does not guarantee equivalent behavior for every call or control-flow case. `--no-restore` skips reconstruction and restoration. Review warnings, including `callmeta`, `stack`, `field`, and `native`, are advisories, not proof of correctness or error.

The standalone restorer accepts already-decoded source, independently of the decoder:

```sh
node ClydeDecomplier.js input.lua -o output.lua --safe-clean
node ClydeDecomplier.js input.lua -o layout.lua --preserve-layout
node ClydeDecomplier.js input.lua -o review.lua --preserve-layout --no-rename --annotate
node ClydeDecomplier.js --help
```

The automated pass accepts attached-restorer output only when token identity is preserved; otherwise it uses a checked fallback or retains the prior output. Other standalone options can change behavior. Inferred names and formatting are not recovered originals. Do not remove VM helpers or rewrite false/nil behavior without evidence.

## Decoded V2 instructions

`decompile-ir.js` accepts **already canonicalized** V2 Stack-VM JSON, not a protected script or a Lua bytecode file:

```sh
node decompile-ir.js program.json -o program.luau
```

The input contains `K` (constants) and `code` (canonical words), with optional nested prototype metadata. Opcode shuffling and encoded jumps must already be resolved. Programmatic entry: `require('./decompiler').decompile(program)`.

## Validation and limitations

Supported paths include selected Normal and Maximum stack-VM and register-VM variants. Nested prototypes, closures, loops and arithmetic are covered only where their decoding can be verified. Native calls may differ from VM callable-metatable dispatch; `--vm-exact` addresses arithmetic helpers, not that call protocol. Some stack or control-flow cases remain approximate or unsupported. Luau syntax checks and mocked tests are not proof of Roblox equivalence.

Optional trusted differential tests use `LUAU_EXECUTABLE` and `LUAU_COMPILE_EXECUTABLE`. The separate ProtectH sandbox test executes the fixture and is opt-in with `CLYDE_RUN_PROTECTH_SANDBOX=1`; review it before running. See [ADVANCED_VALIDATION.md](ADVANCED_VALIDATION.md) and the test files for scope.

## License

MIT; see [LICENSE](LICENSE) for the original copyright and license notice. The attached restorer and its source credit remain in `vendor/ClydeDecomplier.js`.
