# Arena Env — runtime audit

Measured on the repository at `e4c2ee8` (2026-11-16), Node `v22.22.3`, from
`/home/user/Deobfuscations`. Every claim below has a command next to it or is a
value printed by the runtime itself. Nothing here is a target of a change yet:
this is the audit the implementation is planned from.

## 1. What actually runs the input

| Layer | Implementation |
| --- | --- |
| Primary Luau runtime | `luau-web@1.5.1` (WASM Luau via `luau-interop`), not Lune |
| Secondary runtime | `wasmoon@1.16.0` = Lua 5.4 in WASM (the `--legacy` backend, `ArenaEnv.lua`) |
| Isolation | `fork` → `luau-child.js` → `worker_threads` (`luau-worker.js`) → WASM state |
| Prelude | `Env/luau-runtime.luau` (2,201 lines) builds the simulated environment |
| Host glue | `Env/luau-dumper.js` (attempts, bounds, trace JSON), `Env/run.js` (CLI) |

There is **no Lune dependency** in this repository:

```sh
grep -rin "lune" --include=*.json --include=*.js --include=*.md . | grep -v node_modules
# DiscordBot/src/hostile-source.js, DiscordBot/test/hostile-source.test.js,
# DiscordBot/test/security-audit.test.js, SECURITY.md — all of them *detect*
# scripts that `require("fs")` under Lune; none of them require Lune.
```

`luau-web` exposes no numeric Luau revision, so its exact language revision cannot
be read from the package. What it supports was measured instead: `bit32`,
`string.pack`, `utf8`, `buffer`, `vector`-free but typed `typeof`, and no
`collectgarbage` (see §4). `buffer` and `string.pack` place it at a recent
revision; that is the strongest statement the package allows.

The legacy runtime is a different language level, and it says so in its errors —
see §5.

## 2. Dependency audit

| Package | Installed | Latest published | Action |
| --- | --- | --- | --- |
| `luau-web` | 1.5.1 | 1.5.1 (2026-10-11) | none |
| `wasmoon` | 1.16.0 | 1.16.0 (2.0.0 only as `next`) | none |
| `luaparse` | 0.3.1 | 0.3.1 | none |
| `@johnnymorganz/stylua-bin` | 2.6.0 | 2.6.0 | none |
| `discord.js` | 14.28.1 (`^14.24.2`) | 14.28.1 | none |
| `tree-sitter` / `tree-sitter-luau` | 0.22.4 / 1.2.0 | — | unchanged |

Every runtime dependency is already at its newest published stable version, so
"upgrade the runtime" has nothing to upgrade. **Lune recommendation: do not
introduce it.** Lune is a host runtime with `@lune/fs`, `@lune/process` and
`@lune/net`; running submitted scripts under it would hand them the host file
system and network, which is the opposite of the current model where `os.execute`,
`io`, `require`, `loadfile` and `dofile` are `nil` inside the VM. Lune's latest
release as reported by the GitHub API is `v0.11.2` (bundles Luau 0.748); it is
relevant here only as a *target* the hostile screen detects, never as a backend.

Rollback: no dependency change is being made, so there is nothing to roll back.
If a future bump is needed, the pinned exact versions in
`DiscordBot/package.json` plus `npm ci` are the rollback.

## 3. Isolation and limits (already in place)

- Disposable `fork` per run: `--max-old-space-size=192`,
  `--wasm-max-mem-pages=4096` (256 MiB WASM memory), `PATH=/usr/bin:/bin`.
- Worker limits: 128 MB old generation, 32 MB young, 4 MB stack.
- Wall clock: default 45 s, clamped to 1 s–120 s; the child is `SIGKILL`ed.
- Input ≤ 4 MiB; output ≤ 20,000 events; table depth 15; 1,024 graph nodes.
- Inside the VM: `os.execute`/`os.getenv`/`io`/`require`/`package`/`loadfile`/
  `dofile` are absent (`print(tostring(os.execute), tostring(require))` → `nil nil`).
- Stated honestly in `Env/README.md`: these are defense in depth, **not** an OS
  filesystem or network sandbox.

Unchanged by this audit.

## 4. Roblox simulation matrix (measured)

Run: `node /tmp/audit-probe.js`-style probes through `Env/luau-dumper.js`. `✔` =
answers with the modelled shape, `~` = answers but with an invented placeholder,
`✘` = nil.

| API | State | Evidence |
| --- | --- | --- |
| `game:GetService("Workspace"/"ReplicatedStorage"/"RunService"/"Players"/"HttpService")` | ✔ | `type(...) = table` |
| `game:GetService(<unknown>)` | ~ invented | `GetService("DefinitelyNotAService")` returns a proxy |
| `Instance.new("Part")`, `:Destroy()`, `:GetChildren()`, `:Clone()`, `:IsA()` | ✔ | `Destroy` returns `true` |
| `Instance.new(<unknown class>)` | ~ invented | `Instance.new("DefinitelyNotAClass")` succeeds; Roblox errors |
| unknown member on a service | ~ invented | `Workspace.NoSuchMethod(1)` returns a proxy instead of erroring |
| `Players.LocalPlayer`, `:GetPlayers()`, `Player.Character` | ✔ | proxies with declared paths |
| `RunService.{RenderStepped, Heartbeat, Stepped, IsClient}` | ✔ | tables / booleans |
| `Enum.KeyCode.A`, `Enum.Material.Plastic` | ~ | enumerate, but `.Value` is a proxy, not the numeric value |
| `Vector3.new`, `.Magnitude`, arithmetic | ✔ | `Vector3.new(3,4,0).Magnitude = 5` |
| `Vector3.zero` / `.one` / `.xAxis` / `.yAxis` / `.zAxis` | ✘ | all `nil` |
| `CFrame.new`, `.Position`, `.Angles`, multiplication, `LookVector` | ✔ | modelled in both backends |
| `task.spawn` / `wait` / `delay` / `defer` | ✔ simulated scheduler | immediate mode runs inline, labels itself |
| `task.cancel` / `task.synchronize` / `task.desynchronize` | ✘ | `nil` (Roblox has all three) |
| `TweenInfo` (global constructor) | ✘ | `nil`; `TweenInfo.new(1)` errors `attempt to index nil with 'new'` |
| `EncodingService` | ✘ not modelled | `game:GetService("EncodingService")` returns the generic proxy, so `:Base64Encode`, `:CompressBuffer`, `:DecompressBuffer`, `:ComputeStringHash` all "work" and return proxies |
| `Random.new():NextInteger/NextNumber` | ✔ | returns numbers; `NextInteger(1,10)` was `1` on the sampled run |
| `game.PlaceId`, `GameId`, `JobId`, `CreatorId` | ~ wrong type | return proxies (`type = table`); Roblox returns number/string |
| `workspace.Gravity` | ~ wrong type | proxy, not `196.2`; arithmetic on it fails like on a table |
| `collectgarbage` | ✘ | `attempt to call a nil value` |

`EncodingService` is a real class in the shipped Roblox API metadata this repo
already carries (`Luraph/archive147/engine/roblox_api.luau`):
`EncodingService<Instance|Base64Decode,Base64Encode,CompressBuffer,ComputeBufferHash,ComputeStringHash,DecompressBuffer,GetDecompressedBufferSize||`.
Treating it as a permissive proxy is exactly the failure mode the brief forbids:
it "works" and returns values that are not those calls' values.

## 5. The reported error: `attempt to call a nil value (local '_f')`

Two facts, both reproducible:

1. **The message shape names the backend.** Lua 5.4 (wasmoon) appends the local:
   `[string "…"]:2: attempt to call a nil value (local '_f')`. Luau does not:
   the same program under `luau-web` prints `target:38: attempt to call a nil value`.
   So an error carrying `(local '_f')` was produced by the **legacy Lua 5.4
   backend**, and the Luau backend was not the one that failed.
2. **`_f` is a local, so the environment is not the missing piece.** Globals are
   `nil` in the mock (`type(SomeUndefinedGlobalName) = nil`) and calling one also
   reports `attempt to call a nil value` — but without a name. A *named local*
   means the chunk itself declared `local _f` and called it without assigning it:
   a transformation artifact (renamer/decompiler output, or an obfuscator stage
   that dropped an assignment), not a missing Roblox API.

What the runtime reports today is the raw message and `status`; it does not say
which of those two readings applies. That is the gap behind objective 3: the
classification exists in this document and not in the product.

## 6. Trace engine

Already separated, and honestly labelled:

- `trace.complete`/`observationComplete` = recording completeness only.
- Per-event `events[]` are observations; `scenarios[]` from `--explore` are marked
  `synthetic: true` and rendered as inert comments.
- `diagnostics` carries `status`, `error`, every limit flag, `captures`,
  `cutoffReason`, `executorMode`, attempt list.

Gaps: no per-run declaration of the *backend* inside the trace payload (it is in
`runtime: "luau-web"`, but the legacy backend's runs have no equivalent marker),
and no counter of how many answers were invented by the permissive mock (§4), so
a reader cannot tell an observed value from a placeholder by looking at the
summary.

## 7. Tests

`node --test DiscordBot/test/*.test.js` on this commit: **2,022 tests, 1,820 pass,
0 fail, 202 skipped**. Runtime-related files:

| File | Tests | Covers |
| --- | --- | --- |
| `arena-env-luau.test.js` | 31 | Luau backend, scheduler, traces, tamper loops |
| `arena-env-advanced.test.js` | 20 | advanced mock shapes |
| `env-precision.test.js` | 21 | precision of recorded values |
| `arena-env-instance-tree.test.js` | 15 | instance tree, `WaitForChild` |
| `arena-env-ui-regression.test.js` | 10 | GUI shapes |
| `arena-env-player-regression.test.js` | 9 | player/character |
| `arena-env-vector3.test.js` | 6 | Vector3 |
| `luau-sandbox.test.js` | 4 | isolation of the sandbox |
| `luau-syntax-support.test.js` | 4 | Luau syntax |
| `executor-surface.test.js` | 9 | simulated executor identity |
| `dumper.test.js` | 14 | backend routing |

Missing coverage (the brief's list): `EncodingService`, typed core properties,
`task.cancel`, `TweenInfo`, `Vector3` statics, error classification, and a large
(≈1–2 MiB) input run.

## 8. Unsupported / not modelled (stated, not hidden)

`EncodingService` and all its methods; `TweenInfo`; `task.cancel`,
`task.synchronize`, `task.desynchronize`; `Vector3.zero/one/xAxis/yAxis/zAxis`;
`collectgarbage`; `Instance.new` for classes outside the modelled vocabulary
(invented instead of rejected); unknown service names (invented); unknown members
on services (invented); `Enum.*.Value` numeric values; typed core properties
(`PlaceId`, `JobId`, `Gravity`, …). Real Roblox physics, replication, networking,
asset loading, DataStore persistence and a real scheduler are out of scope and
are already described as such in `Env/README.md`.

## 9. Planned changes (in this order, each its own PR)

1. **Error diagnosis** (`Env/error-diagnosis.js` + diagnostics field): classify
   `nil` calls, index errors, arithmetic errors, syntax errors and timeouts into
   backend (Luau 5.x vs Lua 5.4), *local* vs *global* vs *missing API*, and emit
   `diagnostics.diagnosis = {backend, kind, subject, evidence}`. The original
   message is preserved verbatim next to it. Covers objective 3.
2. **Typed core properties** — `PlaceId`/`GameId`/`JobId`/`CreatorId`/`CreatorType`,
   `Workspace.Gravity`, `MaxPlayers`, `Enum.*.Value`: return the declared type
   instead of a proxy. Fixes a whole class of "attempt to perform arithmetic on
   table" failures.
3. **Missing small APIs that are unambiguous**: `task.cancel`,
   `task.synchronize`/`desynchronize` (documented as no-ops with a note),
   `Vector3.zero/one/xAxis/yAxis/zAxis`, `TweenInfo.new`, `collectgarbage`.
4. **`EncodingService`** — implement `Base64Encode`/`Base64Decode` and
   `ComputeStringHash`/`ComputeBufferHash` only if the hash can be stated exactly;
   `CompressBuffer`/`DecompressBuffer` (Zstd) are **not** available in this VM, so
   they must raise a labelled "not simulated" error rather than return a proxy.
5. **Fabrication accounting** — count invented service/class/member answers in
   `diagnostics.fabricated` and label them in the trace, without changing the
   permissive behaviour that existing tests rely on.
6. **Tests** for every item above, plus a ≈1 MiB input smoke test.

Each step lands with before/after test counts, and nothing is described as
supported until its test exists.
