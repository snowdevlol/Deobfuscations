# 25ms archive: experimental macro reconstruction

The user-provided `25ms-obf (1).zip` has SHA-256 `51f8a8aa34b05cf31843546e00f8e38a6ae061f031c7cbb3a980a7cd171d0512`. Its CLI and other files identify Prometheus as their basis. No license is included in the archive; this directory does not redistribute its source or generated VM templates. A separate `prometheus/steps/vm.lua` references `prometheus.25msVM.main`, which is absent, although the separately registered `Vmify` preset uses a different compiler and does run.

## What this tool does

`normalize-macros.js` statically reconstructs a limited set of operator/condition expressions emitted by this archive's `prometheus/unparser.lua`, including short-circuit `and`/`or` when the emitted right-hand thunk has the expected shape. It checks the CLI banner, rejects references or declarations of supported macro names outside direct calls, rejects unexpected arity/forms, and parses the input and output as Lua 5.1. It does not execute input.

This is **experimental repair of generated syntax**, not devirtualization, source recovery, or a general 25ms decoder. In particular, the tool assumes the missing helpers implement the semantics suggested by their emitter; this cannot be established for arbitrary external helper implementations. It leaves the VM intact. It is not integrated into the bot. Lua 5.1 parsing does not cover arbitrary Luau syntax. Rejected input is not written out.

From the repository root, after installing DiscordBot dependencies:

```
node 25ms/normalize-macros.js input.lua output.lua
node --test 25ms/normalize-macros.test.js
```

The output file must not already exist. Do not execute arbitrary input or output without suitable isolation.

## Locally observed test

Using a temporary isolated copy of the uploaded archive and a locally authored program that prints `25ms sample`, tab, and `12`, the archive generated `Vmify` and `Normal` outputs. Both unmodified outputs failed in the available Luau runtime with a nil call; they contain generated `_25ms...` calls for which corresponding definitions are absent in those outputs. Reconstructing 14 calls for `Vmify` and 78 calls for `Normal` produced programs that both printed the same expected text and exited successfully in separate Landlock/seccomp-restricted Luau processes. The original also printed the expected text. This is evidence only for that input and run; the before-repair outputs did not run, and the recovered files remain VMs, not readable original programs. No claim of general behavior equivalence is made.
