# BloxFruits.lua — deobfuscation

> **Deobfuscated by MooNard Dev — Arena Team** (https://dsc.gg/arenateam).
> Tooling and documentation are MIT ([`../LICENSE`](../LICENSE)).
> The reconstructed script, **Quantum Onyx**, is by *flazhy*; publication basis is
> recorded in [`NOTICE.md`](NOTICE.md). Credits: [`CREDITS.md`](CREDITS.md).
> Obfuscator research + plan (Prometheus family): [`../Prometheus/PLAN.md`](../Prometheus/PLAN.md).
> Full tab map: [`TABS.md`](TABS.md).
> UI library link: [`LINK.md`](LINK.md).
> Extraction record (what is real, what was invented, what changed): [`EXTRACTION.md`](EXTRACTION.md).
> Review of the publishable build: [`REVIEW.md`](REVIEW.md).

-- This File Deobfuscation With Arena Devs.

| File | What it is |
|---|---|
| `BloxFruits.deobfuscated.lua` | The program rebuilt: **650 functions** instead of a flat VM, **5,450 state blocks**, all 17,579 string constants inlined. |
| `BloxFruits.destrings.lua` | The original with the encrypted string pool decrypted in place — **byte-identical behaviour** (same trace, same md5). |
| `BloxFruits.strings.txt` | All **4,515** decoded strings (`index<TAB>text`). |
| `REPORT.md` | What was done, and what is verified (Arabic). |

## Structure

1. Encrypted pool: 4,515 strings, base85 + rotation, decoded at load time.
2. Flat register machine: `while J do if J<N then ... end end`, 10,748 states, binary-search dispatch.
3. The real script: services, remotes, UI, feature names (`AutoCraftScrolls`, `AutoDarkbeard`, `InvokeServer`, ...).

## Verification

* `BloxFruits.strings.txt` — compared at runtime against the live decoder: **0 differences**.
* `BloxFruits.destrings.lua` — same execution trace as the original, byte for byte (`md5 e5b79cb235a3cbf677c6cbd00e2a63c6`).
* `BloxFruits.deobfuscated.lua` — parses, runs, and reproduces the original dispatcher for the first **83** dispatches under a fixed RNG; `math.random` stream (1,219 calls) and slot allocations (272) are identical. Full behavioural equivalence is **not** proven — see `REPORT.md`.

## Readable layer — `source/`

Hand-written from the VM, file by file, each one naming the `PROTO` / `state` it came from:

| File | Contents |
|---|---|
| `source/01_services.lua` | every Roblox service the script opens, in original order |
| `source/02_config.lua` | API `https://api.quantumonyx.cc`, key, CDN, http wrapper, anti-skid guard |
| `source/03_gamedata.lua` | `Data`/`Remotes`/`Util`/`NPCManager` wiring, exact `WaitForChild` order |
| `source/04_loader.lua` | boot order: Library → Loops → Functions → CoreSetup → CombatHooks → RuntimeServices |
| `source/05_ui.lua` | the whole UI tree — 364 buttons/toggles/dropdowns by their real names |
| `source/MODULES.md` | map of all 650 prototypes (size, literals, inferred role) |

The script is **Quantum Onyx** by `flazhy`.

## Restored source

`BloxFruits.restored.lua` (2.27 MB) — same program as `BloxFruits.deobfuscated.lua`, but readable:

* globals restored: `I.pcall` → `pcall`, `I.game` → `game`
* calls restored: `F = T.m; F(T, a)` → `T:m(a)`
* literals restored: `C = "Part"; B[C]` → `B["Part"]`
* **497 of 650 prototypes named** (from the literals they use): `-- @AutoFindMirageIsland`

Verified: parses as Lua 5.1 and gives the identical harness trace/failure point as the deobfuscated build.

## Clean source (recommended)

`BloxFruits.clean.lua` (2.18 MB, 99,996 lines) — same program, but the obfuscator is gone:

* **no encrypted pool, no base85 decoder, no setfenv/newproxy/bit32 tricks** — the header is 40 lines of plain Lua (slot allocator + dispatcher)
* every string constant is a literal
* one function per prototype (`PROTO[id]`), one block per VM state, 2-space indented
* 495 prototypes carry a name comment `-- @AutoFindMirageIsland`
* globals and calls restored (`pcall`, `game`, `obj:Method(...)`)

Verified: parses as Lua 5.1, runs, and reproduces the same behaviour/trace as the original in the stub harness.

## How `BloxFruits.clean.lua` is produced

`tools/build_clean.py` regenerates the whole file from `BloxFruits.restored.lua`
in one run:

```
python3 BloxFruits/tools/build_clean.py
```

Steps: drop the pool/sandbox header (34 lines) · inject the 27-line plain-Lua
runtime · replace the sandbox entry call with a direct entry call · trim every
prototype's register list to the registers it uses (1,332 lines) · strip all
comments with a lexer-aware scanner · run the structural pass (`tools/reloop.py`)
which rebuilds control flow from the per-state closures: chains inlined,
branches as if/else, back edges as while + break/continue, shared tails
duplicated. 604 of 650 prototypes are rebuilt; anything unproved is left exactly
as it was, so behaviour never changes.

Result: 1,572,974 bytes, 80,846 lines, 650 prototypes, 14,372 -> 5,379 state
closures. Verified with the Luau compiler and with the harness (identical
behaviour: You Are Lost! at the same program point).
