# Quantum Onyx — what is in the box

Two things:

1. **`QuantumOnyx.lua`** — one single file, 10,332 lines. Paste it into a
   `LocalScript` in `StarterPlayerScripts` and it runs. This is the file to
   publish on your server.
2. **`rebuild/`** — the same code as 34 readable modules you can edit.
3. **`LINK.md`** — how the UI binds to the Phantom Onyx library, with the control mapping.
4. **`TABS.md`** — every tab, section and control (toggle / dropdown / slider / textbox / button / label) with its settings key.
5. **`BloxFruits.original.lua`** — the protected build exactly as received (1.1 MB, single line). Every other file in this folder is derived from it.
6. **`original/`** — the readable modules you recovered: `Data.lua`, `UI_Tabs.lua`, `Funcs.lua`, `helper.lua`, `bypass.lua`, `HookMeta.lua`. Libraries and the Luraph build are not vendored.

A ready-to-download copy of this whole folder is committed as
[`../BloxFruits-source.zip`](../BloxFruits-source.zip) — 89 entries, 2.3 MB,
deflated. It is a **snapshot** of this folder as of the commit that added it; if
you edit `rebuild/`, rebuild the bundle and re-zip so the two stay in step.

Nothing moves, teleports or farms until you turn something on: the first action
toggle you enable arms the script automatically, and `Master Switch → Arm All
Functions` in the `Home` tab is the explicit switch. Every action toggle ships off, saved toggles are
reset on each launch (your numbers and dropdowns are kept), and the scheduler
skips every action task while the script is unarmed — only the UI refresh, the
settings saver, the webhook and anti-AFK keep running.

If the script runs but you see a black screen, the UI is hidden behind the
library's intro splash: the adapter disables the intro (`Intro = false`) and
`_G.QuantumOnyx.unstickUI()` resurrects the window; **RightShift** toggles it.

The script now announces itself in the console, so a silent console means the code
never ran:

```
[QuantumOnyx] bundle loading
[QuantumOnyx] init
[QuantumOnyx] fetching UI library: https://raw.githubusercontent.com/ru-3/PhantomOnyx/...
[QuantumOnyx] UI library loaded            (or: UI library failed: ... - using builtin)
[QuantumOnyx] building builtin UI
[QuantumOnyx] ready | library=builtin | armed=false | tabs=true | toggles=1
<full diagnose report>
```

If the library creates no gui, a small always-on badge appears with the version,
library source, armed state and two buttons (`Show UI`, `Diagnose`).

`_G.QuantumOnyx.test("attack")` / `test("move")` / `test("farm")` runs one step of
that action and prints what happened (target, distance, remote handles, tool,
activate result, movement before/after), so a dead feature points at the exact step.

Every remote action name in `rebuild/` is checked against
[`extracted_remote_actions.txt`](extracted_remote_actions.txt) — 648 action strings
pulled out of the 140 prototypes in `BloxFruits.deobfuscated.lua` that call
`FireServer`/`InvokeServer`. `audit.py` fails if a name is not in that file. The
record of what was invented and what it became is
[`EXTRACTION.md`](EXTRACTION.md).

`Console → Run Diagnostics` prints (and copies) a full health report: library
source, armed state, character/humanoid/root, backpack tools, enemies, whether
`Remotes` and `Modules/Net` exist, which remotes resolve, attack/hit remotes,
per-task runs/errors/skips and the last log lines. `_G.QuantumOnyx.diagnose()`
returns the same text and `_G.QuantumOnyx.boot` records whether boot succeeded.

Fast attack now follows the original flow the author confirmed he uses:
`Modules.Net._RegisterAttack:FireServer(0)` plus
`_RegisterHit:FireServer(target, {nil, target})`, with `RE/RegisterAttack` and
`RE/RegisterHit` as the fallback when the `Net` module is absent, and
`tool:Activate()` for the swing. `VirtualUser` button clicks are only used when
`UseVirtualClicks` is turned on — they are not the fast-attack path.

`QuantumOnyx.lua` is generated from `rebuild/` by `tools/bundle_rebuild.py`,
so the two never drift: edit a module, run the bundler, the single file is rebuilt.

## Verified

| check | result |
|---|---|
| every module parses | `luau-compile --text` exit 0 (34/34) |
| bundled file parses | `luau-compile --text QuantumOnyx.lua` exit 0 |
| static analysis | `luau-analyze`: 0 real errors (only known Roblox globals + 5 unused params in the vendored original) |
| no leftover `script.Parent` after bundling | 0 |
| every `self.x:method()` in `init` exists in its module | 23/23 |
| every key the original `UI_Tabs.lua` uses exists in config | **265 / 265** |
| features with a real handler | **143**, 0 pending |
| smoke test: load + ticks + all toggles on | load OK, 0 task errors, 0 handler failures, 143/143 features |
| behaviour scenarios | **51 / 51 passing** |

## Not verified here

This sandbox cannot run Roblox, so nothing below has been tested against a live
game: remote names, NPC names, chest folder names and GUI button names come from
the deobfuscated build (they are the real strings) but a live server may differ
in details. First run on your server is the real test, and the `Status` tab plus
`_G.QuantumOnyx.report()` tell you what each loop is doing.

## Feature coverage

| area | module | state |
|---|---|---|
| boot, wiring, loops | `init.luau` | ready |
| services, character, enemies, hop | `services.luau` | ready |
| remotes `RF/` `RE/`, throttling | `remotes.luau` | ready |
| settings, counters, persistence, webhook | `state.luau` | ready |
| task scheduler | `scheduler.luau` | ready |
| walk, tween, dash, teleport, sail | `movement.luau` | ready |
| melee, skills, aim, mob pull | `combat.luau` | ready |
| chest, level, boss, fruit, sea beast | `farm.luau` | ready |
| player/chest/fruit/boat/island ESP | `esp.luau` | ready |
| trade hub, invite, offer, confirm | `trade.luau` | ready |
| rod, cast, bite, reel, sell, defence | `fishing.luau` | ready |
| microchip → dungeon → waves → claim | `raids.luau` | ready |
| Kitsune, Castle, Prehistoric, Factory, Blue Moon, Halloween | `events.luau` | ready |
| melee styles, gear, boats, spawn point | `shop.luau` | ready |
| fruit store/unstore, rarity, roll, stats | `inventory.luau` | ready |
| 12 quest chains | `quests.luau` | ready |
| 5 awakening pieces, difficulty | `awakenings.luau` | ready |
| cooldown rotation, Haki, race, gun | `abilities.luau` | ready |
| styles, scrolls, swords, chip, trinkets | `autobuy.luau` | ready |
| cursed ship, doors, haunts, materials | `cursedship.luau` | ready |
| human delays, rate budget, admin hop | `humanize.luau` | ready |
| player targets, bounty, safe zones | `pvp.luau` | ready |
| 24 bosses from the real `BossList` (level, quest, CFrame) | `bosses.luau` | ready |
| 93 quest rows from the real `QUESTS` table | `farm.luau` | ready |
| 81 island CFrames for travel instead of remote teleport | `farm.luau` | ready |
| Mirage Island find/teleport/hop | `islands.luau` | ready |
| Kitsune Island find/teleport/hop | `islands.luau` | ready |
| rare island ping (Prehistoric, Indra) | `islands.luau` | ready |
| chest filters and timers | `farm.luau` | ready |
| sea 1/2/3 roaming | `farm.luau` | ready |
| boat protect / buy on death | `shop.luau` | ready |
| the real 11 tabs from `UI_Tabs.lua` run unmodified | `ui.luau` + `ui_tabs.luau` | ready |
| element API the original tabs expect | `library.luau` | ready |
| `Functions` / `Loops` / `GetEnabledFunctionNames` | `module.luau` | ready |
| the 19 actions the tabs call | `actions.luau` | ready |

## Use

```lua
local app = _G.QuantumOnyx
app.toggle("AutoFarmLevel")
app.App.fishing:sellAll()
app.App.bosses:priorityList()
print(app.report())
app.stop()
```

Settings are saved to `QuantumOnyx.json` on the executor filesystem every minute
and restored on load.

## Settings coverage

Every one of the 90 feature keys in `config.luau` is read by at least one module
(checked mechanically: 0 unreferenced feature settings). The 9 identity strings
(API url, keys, module paths, version) are data, not switches.

## Publish checklist (all green)

Run these three commands before publishing; each one prints pass/fail.

```sh
python3 BloxFruits/tools/audit.py          # static coverage vs the original UI
python3 BloxFruits/tools/bundle_rebuild.py # regenerate the single file
luau BloxFruits/tools/smoke/run.lua        # load + run every path in a stub
```

| audit | result |
|---|---|
| UI setting keys missing from config | **0** (265 used, 265 known) |
| Data tables not used by any module | **0** (27 tables, all wired) |
| UI actions with no implementation | **0** (72 referenced, 74 available) |
| Module fields referenced by the UI but missing | **0** |
| modules / lines | 34 / 9,4xx |
| feature handlers | 143 (90 closures + 53 data-driven targets) |

Smoke test output:

```
load: OK
actions called: 74 | failures: 0
features: 143 implemented, none pending
handler failures: no handler failures
task totals: 95 runs, 0 errors
```

## Licence, credits and publishing

**Deobfuscated and rebuilt by MooNard Dev — Arena Team** (https://dsc.gg/arenateam).
Original script: **Quantum Onyx by flazhy** (https://github.com/flazhy/QuantumOnyx),
earlier release. Publication permission per the statement in [`NOTICE.md`](NOTICE.md).

* **Our code** (tools, harnesses, rebuild modules, docs) is MIT — see
  [`../LICENSE`](../LICENSE).
* **Quantum Onyx** is by **flazhy** (<https://github.com/flazhy/QuantumOnyx>).
  Published here on the basis recorded in [`NOTICE.md`](NOTICE.md): the repository
  owner states the original author granted permission to publish these files
  (earlier release).
* Two API keys hard-coded in the upstream script were **removed** from
  `rebuild/config.luau`; they are not used anywhere in the rebuild and must not
  be re-added.
* Running this inside Roblox needs a third-party executor and breaks the Roblox
  Terms of Use. It ships as reverse-engineering study material.
* Human-readable credits: [`CREDITS.md`](CREDITS.md).
* Code review of this delivery, with every finding and its status:
  [`REVIEW.md`](REVIEW.md).

### Before you make the repository public

1. Keep the attribution files (`NOTICE.md`, `CREDITS.md`, `LICENSE`) with any copy
   you publish, and keep the original author credited.
2. Re-run the three checks (`audit.py`, `tools/smoke/run.lua`,
   `tools/smoke/scenarios.lua`) on the exact commit you publish.
3. First live run on a real Blox Fruits server is the only test that matters for
   remote and NPC names.
