# ExFuscator Env — separate experimental logger

A separate copy of the Arena Env Luau recorder, specialized for ExFuscator. The
original `Env/` and `.dump` remain unchanged. This runs the submitted program
in a **simulated** Roblox environment and emits a partial behavior trace, not a
recovered original script. Callback bodies are not captured and mocked objects,
scheduler behavior and errors may differ from Roblox. Output is not guaranteed
replay-safe; do not execute an untrusted trace in a real environment.

## Usage

From the repository root, with DiscordBot npm dependencies installed:

```sh
node ExFuscatorEnv/run.js input.lua output.luau
```

Output must be a new `.lua` or `.luau` file; the CLI never overwrites an
existing output or the input. In the bot, `.exfenv` with an attachment or URL
returns one `.luau` file and a simulation warning. `.exf` remains the separate
static decompiler, and `.dump` remains the original logger. No automatic event
exploration is performed. The recorder uses the immediate simulated scheduler:
`task.defer` and `task.delay` may run immediately and their ordering is not a
claim about Roblox.

The copied runtime handles the synthetic `LocalPlayer:WaitForChild("PlayerGui")`
case and supplies a bounded `TweenInfo.new` value proxy. These are targeted
simulation approximations, not full Roblox API implementations. HTTP responses
are synthetic and no remote code is fetched. Dynamic source compiled by the
input runs only in the same simulated environment. The resulting trace is
compile-checked without execution before being returned.

## Isolation and limits

The logger is available only on Linux x86-64 when Landlock ABI 2+, seccomp,
`/usr/bin/python3`, non-root/no effective capabilities, Node and `luau-web` are
available. Each job gets a private temporary directory containing only the
input, the copied runner/runtime and `luau-web`. Environment variables are
cleared. Landlock denies other files; seccomp denies networking, subprocess
creation, namespace and ptrace calls, while allowing Node threads. CPU, address
space, V8/WASM memory, input/output and wall-clock limits are enforced. If
isolation cannot initialize, the logger fails closed; it does not fall back to
running the input without it. This is defense in depth, **not** a guarantee
against kernel or runtime vulnerabilities. The Docker image configuration
includes the new directory, but deployment on an actual host has not been
verified here.

The snapshot `runtime.luau` was copied from `Env/luau-runtime.luau`; `sandbox_base.py`
was copied from the bot's Goofy sandbox helpers. They are separate files so
changes here do not change the original Env. Tests cover denial of network,
subprocesses and host files, timeout, result labeling and the existing Env.

## Submitted sample

The submitted ExFuscator wrapper (SHA-256
`a15d4f4e090c18906ef0b8e3b6a4b62925867cb385eff4491071bb3c3a0085ea`)
was executed in the isolation described above. The logger reached top-level
completion with no recorded task error and produced [the partial trace](examples/user-trace.luau).
It records the simulated UI, tween calls and return values; event callbacks are
placeholders and remain unknown. The submitted wrapper itself is not stored here.
A successful top-level run does **not** mean all behavior, callbacks, branches,
or source was recovered.

```sh
EXF_USER_SAMPLE=/path/to/exfuscator.txt node --test DiscordBot/test/exfuscator-env.test.js
```
