# Notices, attribution and credits

## Who made what

| role | name |
|---|---|
| original script — **Quantum Onyx** | **flazhy** — <https://github.com/flazhy/QuantumOnyx> |
| deobfuscation, reconstruction and tooling | **MooNard Dev** — Arena Team — <https://dsc.gg/arenateam> |

Version of the original that was used: an **earlier release**. The author has since
published a newer version, so this repository documents a previous build, not the
current one.

## Publication permission

The repository owner states that the original author **granted permission to publish
these files**, noting that the analysed build is an older release and that a newer
release now exists. The owner confirmed this on 2026-11-16.

That statement is recorded here as given by the repository owner and is not
independently verified by anyone else. If you are the original author and it is not
accurate, open an issue on this repository and the material will be removed.

## Third-party — Phantom Onyx UI library

The rebuild links against the **Phantom Onyx** UI library by **ru-3**,
<https://github.com/ru-3/PhantomOnyx> (branch `main`, file
`modules/lib/PhantomOnyx.lua`). That repository ships **no licence file**; it is
not vendored into this repository and no part of it is redistributed here — the
script fetches it at runtime from its own URL and falls back to the built-in
renderer when the fetch fails. All rights to Phantom Onyx remain with its author.
If the author objects to this reference, open an issue here and the integration
will be removed.

## Copyright

* **Quantum Onyx**, its feature set, its 27 data tables, 93 quests, 24 bosses, 81
  island positions, every remote name and every UI label belong to **flazhy**.
* The deobfuscation, the readable 34-module rebuild, the single-file bundle, the
  audit, the smoke harness and the behaviour scenarios were produced by
  **MooNard Dev / Arena Team**.
* Our own code is released under the MIT licence at [`../LICENSE`](../LICENSE).
  That licence covers our work only; it does not transfer ownership of the
  original script.

## Secrets

The upstream script hard-coded two strings in its config (`ApiKey`, `ItemKey`).
Neither is referenced anywhere in this rebuild, and **both were removed**. They
belong to the original author. Do not add them back.

## Vendored material that is deliberately absent

The original project also ships `Visuals.lua`, `Weebo.lua`, `Library.lua`,
`KaitunLibrary.lua` (minified) and `Games/BloxFruits.lua` (Luraph-protected). None
of them are vendored or analysed here. They remain the author's code.

## Roblox

Everything here targets the Roblox client. Running a script like this requires a
third-party executor and **breaks the Roblox Terms of Use**; an account can be
banned for it. This repository is published as reverse-engineering study material,
not as a supported product, and the authors accept no liability for its use.

## Files in this folder

| path | author | licence |
|---|---|---|
| `rebuild/*.luau` — 34 modules | MooNard Dev / Arena Team | MIT |
| `QuantumOnyx.lua` — generated bundle | MooNard Dev / Arena Team | MIT for our code; original terms for what it reconstructs |
| `tools/*.py`, `tools/smoke/*` | MooNard Dev / Arena Team | MIT |
| `*.md` reports and docs | MooNard Dev / Arena Team | MIT, attribution appreciated |
| `BloxFruits.original.lua` — the protected build as received | flazhy (build), container by its obfuscator | kept for reproducibility: it is the exact input of every derived file here |
| `original/*` | flazhy | published with the author's permission per the statement above |
| `BloxFruits.*.lua` deobfuscated dumps | derived from a Luraph build of flazhy's script | same as above |
