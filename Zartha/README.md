# Zartha research fixtures (no deobfuscator yet)

These are original test programs and actual outputs of [Zartha-Obfuscator](https://github.com/TimOdemchuk/Zartha-Obfuscator) at commit `3973a262adede79a5ba1eda3d2d3a272c167f128`. Upstream is MIT licensed; its notice is retained in `fixtures/UPSTREAM-LICENSE.txt`, because the protected outputs include upstream VM templates. These fixtures do not establish support for other versions or settings.

## Generation

Each input was passed to upstream `Main.lua INPUT OUTPUT --silent` with no other flags, using Lua 5.1.1 (official Lua source tag `v5.1.1`, commit `98194db4295726069137d13b8d24fca8cbf892b6`). Since the official Lua Git checkout lacked the `luac` CLI, a temporary `luac` shim implemented the exact `-o OUTPUT INPUT` invocation used by the upstream pipeline with `loadfile` and `string.dump`. It was used only on these locally authored fixture programs. Zartha is randomized: subsequent protected outputs need not match byte-for-byte.

| Original | Protected | Output of both on Lua 5.1.1 |
| --- | --- | --- |
| `fixtures/hello-original.lua` | `fixtures/hello-protected.lua` | `Hello from Zartha` |
| `fixtures/sum-original.lua` | `fixtures/sum-protected.lua` | `9` |
| `fixtures/original.lua` | `fixtures/protected.lua` | `Hello from Zartha`, tab, `12` |

Both inputs and outputs were executed in separate restricted processes using the repository's Linux Landlock/seccomp sandbox, with no network or external filesystem access; exit status was zero in each case. This demonstrates only the observed outputs on these inputs, not general equivalence. Do not execute arbitrary protected files without appropriate isolation. Upstream constructs a shell command from its input path, so do not expose its CLI to untrusted filenames.

The generated default output contains an interpreter with encrypted constants and per-instruction code; closures, state, control flow and instruction fusion must be recovered. There is currently **no decoder or bot integration for Zartha**, and no recovered-source fixture. These tests do not claim deobfuscation, and upstream flags including `--minify`, `--encryptstrings`, `--controlflowflattening`, `--constantprotection`, `--antitamper`, and `--luau` have not been tested.
