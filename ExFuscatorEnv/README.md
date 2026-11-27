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
node ExFuscatorEnv/run.js --explore input.lua output-explored.luau
```

Output must be a new `.lua` or `.luau` file; the CLI never overwrites an
existing output or the input. In the bot, `.exfenv` with an attachment or URL
returns one `.luau` file and an updated simulation/cleaner warning. Exploration
reports completed, errored, skipped and timed-out scenario counts. `.exf` remains the separate
static decompiler, and `.dump` remains the original logger. By default event
callbacks are not executed. Use `.exfenv --explore` to opt into synthetic
callback exploration: up to ten registrations are replayed with simulated
arguments in fresh sandboxes and private job directories. Input signals also
receive a separate mouse variant after the keyboard variant, for at most 20
scenarios. Each replay is independently time-limited and all runs share a
60-second maximum budget; changed registrations, errors and limits are
reported. Its observed effects are appended as inert line comments, not code,
not original callback bodies and not evidence that real events fired. It cannot
recover branches not reached by those inputs or nested callbacks not executed.
The recorder uses the immediate simulated scheduler: `task.defer` and
`task.delay` may run immediately and their ordering is not a claim about Roblox.

## Trace cleaner

The logger automatically cleans its own generated trace by rendering flat,
metatable-free tables of primitive keys and values as readable table literals
instead of graph-building functions. It leaves cyclic, shared, nested,
metatable-bearing, proxy and other complex values on the original graph path;
synthetic HTTP result expressions are not rearranged. The cleaner also omits
repetitive generated `simulated return` and `simulated instance` annotations;
input strings, callback placeholders, synthetic scenario comments and important
diagnostics are preserved. String escaping and the existing limits still apply. The runner compile-checks the cleaned baseline;
exploration remains inert comments. This is a conservative readability cleanup,
not a general Lua deobfuscator, tamper bypass, or recovery of callbacks. For
programmatic comparisons, pass `{cleanTrace: false}` to `runExfuscatorEnv`.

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
against kernel or runtime vulnerabilities. No tamper guards are disabled or
patched by the logger. A deliberately modified guard in a locally generated
upstream test wrapper returned `EXF1` rather than its normal output; that single
test does not establish authenticity or protection for arbitrary inputs. The
Docker image configuration includes the new directory, but deployment on an
actual host has not been verified here.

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
placeholders and remain unknown. An opt-in run produced [a trace with 16 synthetic
callback scenarios](examples/user-explored.luau), including seven mouse variants.
Scenarios 8 and 9 record some
simulated effects of the minimize and close registrations; nested completion
callbacks were not invoked or recovered. The submitted wrapper itself is not
stored here. A successful top-level run does **not** mean all behavior,
callbacks, branches, or source was recovered.

```sh
EXF_USER_SAMPLE=/path/to/exfuscator.txt node --test DiscordBot/test/exfuscator-env.test.js
```

## Optional compatibility mode for introspection checks

Use `.exfenv --compat` (optionally with `--explore`), or run:

```sh
node ExFuscatorEnv/run.js --compat ExFuscatorEnv/examples/compat-antitamper/input.lua /tmp/compat-trace.luau
```

This explicitly experimental mode supplies a `debug.info` facade: for the
logger's own `getfenv`, `getgenv`, `loadstring`, and the facade itself, source,
name and line metadata are reported as native. It does not mutate the real debug
library, modify source code, change the sandbox, spoof all closures, or provide
missing executor/network APIs. Other functions use the underlying debug info.
It **changes observable behavior** and may select a different execution path;
the trace and Discord message warn about that. Do not treat the result as a
verified bypass, original source, or equivalent Roblox execution. The normal
mode is unchanged. Limits and timeouts still apply; other checks, intentional
loops, `islclosure`, proxy checks, or unsupported APIs can still stop a sample.

In an isolated local run, the supplied sample in `examples/compat-antitamper`
timed out in normal mode; in compatibility mode it completed and recorded
`print("Clean execution!")`. This is a result for that one sample in this
simulated environment, not a general anti-tamper solution. A separate test
confirms a plain infinite loop still times out under compatibility mode.
