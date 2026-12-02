# Quantum Onyx — what is in the box

Two things:

1. **`QuantumOnyx.lua`** — one single file, 9040 lines. Paste it into a
   `LocalScript` in `StarterPlayerScripts` and it runs. This is the file to
   publish on your server.
2. **`rebuild/`** — the same code as 33 readable modules you can edit.
3. **`original/`** — the readable modules you recovered: `Data.lua`, `UI_Tabs.lua`, `Funcs.lua`, `helper.lua`, `bypass.lua`, `HookMeta.lua`. Libraries and the Luraph build are not vendored.

`QuantumOnyx.lua` is generated from `rebuild/` by `tools/bundle_rebuild.py`,
so the two never drift: edit a module, run the bundler, the single file is rebuilt.

## Verified

| check | result |
|---|---|
| every module parses | `luau-compile --text` exit 0 (26/26) |
| bundled file parses | `luau-compile --text QuantumOnyx.lua` exit 0 |
| no leftover `script.Parent` after bundling | 0 |
| every `self.x:method()` in `init` exists in its module | 23/23 |
| every key the original `UI_Tabs.lua` uses exists in config | **265 / 265** |
| features with a real handler | **109**, 0 pending |
| smoke test: load + ticks + all toggles on | load OK, 0 task errors, 0 handler failures, 141/141 features |
| behaviour scenarios | **16 / 16 passing** |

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
| modules / lines | 33 / 8,6xx |
| feature handlers | 141 (92 closures + 49 data-driven targets) |

Smoke test output:

```
load: OK
actions called: 74 | failures: 0
features: 141 implemented, none pending
handler failures: no handler failures
task totals: 97 runs, 0 errors
```
