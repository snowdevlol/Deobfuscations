# Third-party notices

This repository contains work that is **derived from someone else's project**.
Read this before publishing, forking or selling anything here.

## The upstream project

| item | value |
|---|---|
| project | **Quantum Onyx** |
| author | **flazhy** |
| source | <https://github.com/flazhy/QuantumOnyx> |
| licence file upstream | **none** (GitHub API `license` field is `null`, checked 2026-11-16) |
| what we took | `Util/BloxFruitModule/` — `Preload/Data.lua`, `Preload/UI_Tabs.lua`, `Preload/Funcs.lua`, `Preload/helper.lua`, `bypass.lua`, `HookMeta.lua`, plus every remote name, UI label, feature name, tropical-island table and quest row that the deobfuscated build exposed |

**Because the upstream repository publishes no licence, no permission to
redistribute has been granted by its author.** Public visibility on GitHub is not
a licence. Everything below follows from that one fact.

### What that means in practice

1. **Attribution is mandatory and already present.** Every file that came from the
   upstream project is listed in [`original/NOTICE.md`](original/NOTICE.md), and
   the project is named in `QuantumOnyx-README.md`, `REVIEW.md` and `CREDITS.md`.
2. **Our MIT licence cannot relicense their code.** [`../LICENSE`](../LICENSE)
   covers the tooling, the harnesses, the documentation and our own reconstruction
   work. It does not, and cannot, grant you rights over flazhy's code.
3. **Do not sell it or ship it as a paid product** without written permission from
   the upstream author. Republishing the reconstructed script as "our loader" is
   the kind of thing that gets a repository taken down.
4. **If you want to publish the whole thing**, the clean path is:
   - open an issue on `flazhy/QuantumOnyx` asking for permission and for the
     licence terms they want, **or**
   - publish only the parts we wrote: `tools/`, `tools/smoke/`, the documentation,
     and the analysis reports — leaving `rebuild/`, `original/`, `QuantumOnyx.lua`
     and the deobfuscated dumps out of the public repository.

## Secrets

The upstream script hard-coded two strings in `Preload/Data.lua`:

```
ApiKey  = "secretkey-..."   (redacted here)
ItemKey = "kQ9m..."         (redacted here)
```

Neither is referenced anywhere in this rebuild, and **both have been removed from
`rebuild/config.luau` (and therefore from `QuantumOnyx.lua`)**. They belong to the
upstream author; publishing them would be publishing someone else's credential.
Do not add them back.

## Vendored material that is deliberately absent

The upstream project also ships `Preload/Visuals.lua`, `Preload/Weebo.lua`,
`Library.lua`, `KaitunLibrary.lua` (minified) and `Games/BloxFruits.lua`
(Luraph-protected). None of them are vendored or analysed here. They are still
flazhy's code; absence from this repository is not a licence over them.

## Roblox

Everything here targets the Roblox client. Executing a script like this inside
Roblox requires a third-party executor and **violates the Roblox Terms of Use**.
It is published for reverse-engineering study, not as a supported product. Using
it can get the account banned. The authors accept no liability for that.

## Our own work

| path | author | licence |
|---|---|---|
| `rebuild/*.luau` (33 modules) | this repository | MIT, see `../LICENSE` |
| `QuantumOnyx.lua` (generated bundle) | this repository | MIT for our code, upstream terms for what it reconstructs |
| `tools/audit.py`, `tools/bundle_rebuild.py`, `tools/reloop.py`, `tools/build_clean.py` | this repository | MIT |
| `tools/smoke/*` | this repository | MIT |
| `*.md` reports | this repository | MIT, attribution appreciated |
| `original/*` | **flazhy** | no licence granted — see above |
| `BloxFruits.*.lua` deobfuscated dumps | derived from a Luraph build of flazhy's script | no licence granted |
