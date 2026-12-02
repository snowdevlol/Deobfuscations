# Polsec / Fulcrum recovery (`.flc`)

A file that starts with

```
-- This file was obfuscated by Fulcrum [ https://polsec.net ]
```

is not a script with a few encoded strings. It is a single-line VM wrapper of
roughly half a megabyte whose literals do not exist until it runs: they are
assembled by `string.char` and `table.concat` inside a virtual machine, and a
licence gate can stop it before it ever decodes the body it protects.

`.flc` therefore does not read those literals out of the source — guessing at
them would be fabrication. It runs the payload in a disposable Luau child with a
bounded loop budget and records what the protection actually built.

## What the command returns

A Lua table (`kind = "polsec-recovery"`), not a comment report, so the file can
be read, parsed or pasted back into the bot:

| field | meaning |
|---|---|
| `strings` | every literal the wrapper decoded, in the order it appeared |
| `literals` | how many of them there are |
| `globals`, `setGlobals` | environment reads and writes the wrapper performed |
| `host`, `network`, `dynamicLoads` | services it asked for, requests it made, code it tried to load |
| `output` | anything it passed to `print` / `warn` |
| `executor`, `mocks` | which executor probes and which permissive mocks were touched |
| `gate` | `required`, `notice`, `subscription` (`id:key`), `digest`, `needsRuntime` |
| `stop` | `reason` (`complete`, `budget`, `timeout`, `error`), step count, loop instrumentation |
| `anatomy` | register cells, loops, branch tests, decoder calls, numeric constants |
| `bodySeen` | whether a body was ever decoded — `false` is reported as `false` |
| `trapSuspected` | the wrapper built a refusal notice and then stopped calling the host |

Two rules keep the output honest:

1. **A banner is not proof.** Banner plus vendor URL alone can only reach `low`
   confidence; a structural signal (register triples, numeric sweep, decoder
   calls, environment probe) has to agree with it.
2. **A gate is not a body.** A run that stops before a dynamic load or a network
   call is reported as the gate it is, with its notice and identifiers, and
   `bodySeen = false` says so in the file itself.

## How it runs

```bash
cd DiscordBot
node -e "require('./src/polsec').runPolsec('input.lua','out.flc.recovered.lua')"
```

In Discord:

```
.flc        (with the file attached, or on a link)
.deobf      (auto-detects Fulcrum / Polsec and routes here)
.detect     (names the family without running anything)
```

Isolation and limits: a separate child process (`--max-old-space-size=256`,
`--wasm-max-mem-pages=4096`), a loop budget of 200,000 instrumented steps, a
20-second wall clock owned by the parent, a 4 MiB input cap and a 4 MiB output
cap. Events stream to the parent as they happen, so a target that ends in a
non-yielding loop still leaves everything it decoded before the budget stopped
it. This is a simulated Luau state, not an OS sandbox — the same boundary the
bot's `.dump` pass documents.

## Findings for the sample in `samples/`

Input: `response (19).txt`, 454,643 bytes — one 61-byte banner line and one
454,581-byte line — sha256 `cb77e75b9ed3962e…`.

| reading | result |
|---|---|
| family | Fulcrum (polsec.net), confidence **high** |
| anatomy | 222 register cells, 273 loops, 4,752 branch tests, 35 `string.char` sites, 44 bit32 calls, 4,047 long numeric constants, 2 source lines |
| decoded literals | **14**, including the vendor notice and the gate identifiers |
| gate | `subscription = 1877729079e77f27:dced58f1da1e6b93`, `digest = 1cda2d6e…78cc25e`, notice text present |
| host calls | `game:GetService("Players")` only |
| dynamic loads | none |
| network | none |
| stop | loop budget at 200,001 steps, 273 loops instrumented, no new literal after the first pass |
| `bodySeen` | **false** |

What that means: this file is the **licence gate**, not the protected script. It
decodes its own notice, its subscription id and its digest, asks for the Polsec
runtime, and then holds the caller in a loop that never yields. No protected body
is decoded at any point, so none is reported — the alternative would be to print
the vendor's refusal notice as if it were the recovered program.

Its own decoded notice is the clearest evidence of that design:

> Polsec is a Lua whitelisting service, and attempting to deobfuscate,
> reverse-engineer, or otherwise bypass its protections is against the service's
> Terms of Service.

The report in `samples/` is exactly what the wrapper produced; nothing in it is
inferred from the source text.
