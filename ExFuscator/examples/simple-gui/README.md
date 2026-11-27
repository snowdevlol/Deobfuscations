# Simple GUI samples: ExFuscator and cleanup

These four original Lua samples were written for this repository. They are
small Roblox-style fragments, **not complete displayed interfaces**: they do not
parent a ScreenGui to PlayerGui. `black-panel` constructs a black Frame, while
`black-frame` creates a ScreenGui and attaches a black Frame to it.

Each original was protected locally with ExFuscator upstream commit
`642f823da4b9c264c211a27d3a1bd2bade3bee74`, preset `light` and the seed below.
The generated wrappers are not committed because the upstream project's license
is unspecified. The original, reconstruction/inspection output and sandbox
traces are committed; regenerate wrappers using your own upstream build:

```sh
exfuscator ExFuscator/examples/simple-gui/black-panel/original.lua \
  --preset light --seed 6 -o /tmp/black-panel-protected.lua -q
```

| Sample | Seed | SHA-256 of generated wrapper | Actual result |
| --- | ---: | --- | --- |
| `black-gui` | 2 | `237e7b87eea2570f4b45f90a758b626d77846cfe91a81a6ec7e248d6f9080e0e` | Conditional source model and cleaned model produced. |
| `black-panel` | 6 | `08b91215a21e48b5a8c2cad7bc70e0b7705baf8d25c21c3c7aa0a75a820b05fd` | Conditional source model and cleaned model produced; outer wrapper discards the model's returned frame. |
| `black-frame` | 5 | `dcea63142129cd38b9ef4321e1f6e83517409d131227afd75a41243e470e42f1` | Reconstruction unavailable: opcode 123, pc 44. `inspection.lua` is only a guarded partial lift, not recovered source. |
| `title-label` | 12 | `10fdacf310d8c86e7a4e84673d1ae9e5cc7ee36a07e866ac7c459ebec15e4142` | Reconstruction unavailable: opcode 190, pc 72. `inspection.lua` is only a guarded partial lift, not recovered source. |

`reconstructed.lua` is the direct static VM-entry model; `cleaned.lua` is the
actual `.exf --env` source candidate after the bot's conservative cleaner and
simulation annotations. It is not the original source, and cleanup deliberately
retains operations that could have effects. Outputs take an environment and
resolver as explicit arguments; actual wrapper binding is not proven.

For the two modeled samples, `trace-original.luau`, `trace-protected.luau`, and
`trace-cleaned.luau` are separate observations in the simulated ExFuscator Env.
For `black-gui`, all three traces match. For `black-panel`, the observed object
creation and color assignment match, but the protected wrapper returns **no**
value while the original and entry model return a frame. This matches the
wrapper-result warning and is not wrapper equivalence. Simulated Roblox APIs,
receiver identity, VM dispatch, guards, and behavior in Roblox remain unverified;
traces are partial, not recovered source or a general equivalence proof.

Optional reproducibility test (requires Linux sandbox support, installed bot
Node dependencies, the upstream binary and the Python dependencies):

```sh
EXFUSCATOR_BIN=/path/to/exfuscator EXFUSCATOR_DEPS=/path/to/python-deps \
  node --test DiscordBot/test/exfuscator-simple-gui.test.js
```

Never execute unknown inputs or inspection artifacts in a real environment.
