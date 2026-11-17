# Arena Env — environment logger

Arena Env runs input in a simulated environment and emits a partial behavioral trace as Luau. **It is not a decompiler and does not recover the original source.** Mock Roblox objects and scheduler behavior are not Roblox, and no Roblox Studio test is claimed.

## Usage

Install the dependencies in `DiscordBot/` with `npm ci`, then run from the repository root:

```sh
node Env/run.js input.lua
node Env/run.js input.lua output.luau
node Env/run.js input.luau --luau
node Env/run.js input.lua --explore-callbacks
```

In Discord, use `.dump`, `.dump --luau`, or `.dump --legacy` with a file. The default checks Lua 5.4 syntax and uses the legacy logger if accepted; otherwise it falls back to Luau. Use `--luau` to force Luau for shared syntax. `--legacy` prevents fallback. The production Luau backend is `luau-web`, a WASM fork of Luau, not the official binary.

## Callbacks and simulated state

By default, subscribing through `Connect`, `Once`, `ConnectParallel`, or a generic proxy callback does not call that callback. The output marks its body as not captured, including for Heartbeat. Script-invoked functions and simulated tasks can still run. The legacy CLI flag `--explore-callbacks` or API option `exploreCallbacks: true` restores synthetic exploration; it is not supported in the Luau backend or as a `.dump` command option. **Exploration is not isolated**: it can mutate tables and upvalues, call callbacks with missing arguments, produce synthetic errors and change later results. It is not evidence that an event fired.

`GetPlayers`, `LocalPlayer`, `Character`, and `FindFirstChildOfClass("Humanoid")` have declared paths in the tested legacy mock cases, but their values are simulated. Do not infer full Roblox API coverage. `task.spawn`, `defer`, `delay`, and `wait` are simulated rather than a real scheduler.

## Simulated UI and HTTP calls

Both backends record `cloneref` aliases as declared references and maintain
shared simulated properties for common proxy cases. `HttpGet` does **not** fetch
anything: it returns a synthetic string tied to that call. A subsequent
`loadstring` of that exact string is recorded separately from each invocation,
which returns a simulated proxy so calls such as `library:Window(...)` can be
traced. This is a placeholder, not the remote library or its real behavior;
string operations on the placeholder are not evidence about the response.
Do not execute a generated trace expecting it to be safe: replaying recorded
`HttpGet` or `loadstring` calls in a real environment can perform network access
and run code. Use inert mocks for tests.

The Luau backend also simulates `getgenv`, `cloneref`, `compareinstances`, and
common UI value constructors `Color3.new/fromRGB`, `Vector2.new`, `UDim.new`,
`UDim2.new/fromScale/fromOffset`, with basic component fields and `typeof`.
These mocks do not implement all Roblox value operations or APIs. Luau
`loadstring` can trace a simulated HTTP placeholder only; local dynamic source
compilation is unavailable there and returns an explicit error instead of
running it. The legacy backend retains its local dynamic compilation behavior.
Callback bodies remain unavailable unless actually observed by the logger;
the default does not execute them or guess their contents.

## Capture and limits

The Luau backend records observed `print`/`warn`, proxy interactions, top-level errors and returns. Closures, upvalues and coroutines run in Luau, but only values reaching observation points are captured. Graph snapshots preserve cycles and shared references within one observation, subject to limits; metatables and unobserved function bodies are not restored. Identity across separate observations is not guaranteed.

Output is limited (including 150 entries, depth 15, and bounded graph nodes). Worker termination handles non-cooperative Luau loops, but it is not a complete system-level or WASM memory sandbox. The legacy backend has different limits. When the legacy logger emits nothing, the bot may attempt separate runtime-load recovery; a captured loader layer is not necessarily readable original source. `compat.lua` provides Lua 5.4 compatibility for the legacy backend; it is not a Luau VM.

`ArenaEnv.lua` is the legacy logger; `Kolenv.lua` is its compatibility link. `luau-runtime.luau`, `luau-dumper.js` and `luau-worker.js` implement the Luau path; `run.js` is the CLI.

## Tests

```sh
node --test DiscordBot/test/arena-env-luau.test.js DiscordBot/test/env-precision.test.js DiscordBot/test/arena-env-player-regression.test.js DiscordBot/test/arena-env-ui-regression.test.js DiscordBot/test/dumper.test.js
```

Set `LUAU_EXECUTABLE` and `LUAU_COMPILE_EXECUTABLE` to include the optional official Luau checks. See [VERIFICATION_AR.md](VERIFICATION_AR.md) for recorded test scope and limitations.
