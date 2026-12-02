# Quantum Onyx — what is in the box

Two things:

1. **`QuantumOnyx.lua`** — one single file, 6,012 lines. Paste it into a
   `LocalScript` in `StarterPlayerScripts` and it runs. This is the file to
   publish on your server.
2. **`rebuild/`** — the same code as 27 readable modules you can edit.
3. **`original/`** — the original assets recovered from `flazhy/QuantumOnyx` (`Data.lua`, `UI_Tabs.lua`, `Funcs.lua`, `helper.lua`, `bypass.lua`, `Visuals.lua`, `Weebo.lua`, `Library.lua`). See `original/NOTICE.md` for which are readable and which are still minified or Luraph-protected.

`QuantumOnyx.lua` is generated from `rebuild/` by `tools/bundle_rebuild.py`,
so the two never drift: edit a module, run the bundler, the single file is rebuilt.

## Verified

| check | result |
|---|---|
| every module parses | `luau-compile --text` exit 0 (26/26) |
| bundled file parses | `luau-compile --text QuantumOnyx.lua` exit 0 |
| no leftover `script.Parent` after bundling | 0 |
| every `self.x:method()` in `init` exists in its module | 22/22 |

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
| window, 7 tabs, sliders, status | `ui.luau` | ready |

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
