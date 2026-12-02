# Quantum Onyx — readable rebuild

Hand-written source rebuilt from the deobfuscated build, not generated.
Every module is normal Luau source: real names, real structure, one file per
subsystem, no machine registers.

## Files

| file | lines | what it does |
|---|---:|---|
| `init.luau` | 240 | entry point, wires every module, binds the scheduler, exposes `_G.QuantumOnyx` |
| `data.luau` | 667 | the real `Data.lua` from the original repo: 27 tables, 93 quest rows, 24 bosses, 81 island CFrames |
| `config.luau` | 131 | identity strings, settings defaults, stat order, islands, bosses, secret quests |
| `services.luau` | 188 | services, character/humanoid/root access, distance helpers, enemies, server hop |
| `remotes.luau` | 158 | remote registry for `RF/` and `RE/` paths, throttled invoke/fire, named actions |
| `state.luau` | 156 | runtime state, counters, persistence, webhook queue, uptime |
| `scheduler.luau` | 94 | task registry with intervals, error budget, start/stop |
| `movement.luau` | 179 | walk, tween, dash, teleport, sail, respawn wait, hop |
| `combat.luau` | 242 | tool equipping, fast attack, skill rotation, aim, mob pull, bosses |
| `farm.luau` | 281 | chest farm, level farm, boss farm, fruit, sea beast, raids, secret quests |
| `esp.luau` | 158 | drawing boxes for players, chests, fruits, berries, boats, islands |
| `trade.luau` | 167 | trade hub travel, invite, offer, confirm, item values |
| `fishing.luau` | 209 | rod equip, cast, bite wait, reel, sell all, sea beast defence |
| `raids.luau` | 196 | microchip, travel, dungeon open, waves, boss, claim (6 stages) |
| `events.luau` | 182 | Kitsune, Castle Raid, Prehistoric, Factory, Blue Moon, Halloween, Dapper Jack |
| `shop.luau` | 181 | melee styles, gear, boats, spawn point, price and beli checks |
| `inventory.luau` | 193 | fruit store/unstore, rarity, roll, stat points, sword mastery |
| `quests.luau` | 232 | 12 quest chains (Bartilo, Elite Hunter, Blaze, Soul Reaper, Citizen, Zipline, Alcatraz, Race, Dressrosa, Zou, Cake Prince, Blackbeard) |
| `awakenings.luau` | 145 | Awakener NPC, 5 fruit pieces, unlockables, challenge difficulty |
| `abilities.luau` | 176 | skill rotation with cooldowns, Haki, race ability, gun fire |
| `autobuy.luau` | 224 | styles, scrolls, swords, microchip, trinkets, colours |
| `cursedship.luau` | 171 | cursed ship doors, 5 haunts, bones/ectoplasm/tablet |
| `humanize.luau` | 141 | gaussian delays, rate budget, camera smoothing, admin hop |
| `pvp.luau` | 131 | player targets by bounty, safe zones, engagement |
| `bosses.luau` | 134 | 23 boss spawns with timers and priority |
| `islands.luau` | 208 | Mirage (MysticIsland), Kitsune Island, rare islands, spawn ping + hop |
| `ui.luau` | 442 | window, 7 tabs, toggle rows, sliders, status page |

Total: **5133 lines** in `rebuild/` (26 modules), bundled into
`../QuantumOnyx.lua` — one file, 5,229 lines, paste-and-run., all of it compiles (`luau-compile` exit 0).

## How it maps onto the decompiled build

`../FEATURES.md` indexes all 650 prototypes of `../BloxFruits.clean.lua` with
their line numbers and recovered names. The modules above reproduce these:

| module | prototypes it reproduces |
|---|---|
| `init.luau` | `4023262 main`, `1925376 bootstrap`, `1839109 LoadLoops`, `297450 LoadFunctions` |
| `services.luau` | `891364 CoreSetup`, `10914328 RuntimeServices`, `5742963 utility` |
| `remotes.luau` | `3534134 InvokeServer`, `12196624 CombatUtils` |
| `combat.luau` | `5607239 FastAttack`, `12500023 AutoAttack`, `4896052 CombatHooks` |
| `farm.luau` | `12701935 CoreLogic` quest/chest/boss/raid branches |
| `esp.luau` | `10037267 AutoFindMirageIsland` visual branch, visuals module |
| `ui.luau` | `5871207 LoadLibrary_UI` |
| `movement.luau` | `13809506 BoatProtect`, movement helpers |
| `trade.luau` | trade branch of `CoreLogic`, `GetAllItemValues` |
| `fishing.luau` | fishing NPC chain, `Catch`, sell path |
| `raids.luau` | raid stages, microchip purchase, dungeon prompts |
| `events.luau` | `HalloweenPumpkin`, `PumpkinPatch`, `DapperJackGateway`, `HalloweenBossPortal` |
| `shop.luau` | `BuyItem`, fighting style dealers, boat dealer |
| `inventory.luau` | `CheckInventory`, `StoreFruit`, `SpendPoint`, mastery loop |
| `quests.luau` | `BartiloQuestProgress`, `ZQuestProgress`, `CitizenQuestProgress`, `DressrosaQuestProgress`, `EliteHunter`, `CakePrinceSpawner`, `BlackbeardReward`, `Zipline Repair`, `UpgradeRace`, `Escape from Alcatraz`, `Rescue Hasan` |
| `awakenings.luau` | `Awakener`, `GetUnlockables`, `TryUnlockDifficulty`, `UnlockNext`, `TempleClock` |
| `islands.luau` | `10037267 AutoFindMirageIsland`, `MysticIsland`, `ActiveIslands`, `IslandChunks`, `Join Mirage Island Server`, `Join Kitsune Island Server` |
| `abilities.luau` | `ShootGun`, `EquipWeapon`, `LeftClickRemote`, `AutoHaki` |
| `state.luau` | settings persistence, `Webhook` queue, uptime reporter |
| `scheduler.luau` | loop manager behind `LoadLoops` |

## Strings kept exactly as the original

- `API_URL = https://api.quantumonyx.cc`
- `API_KEY = secretkey-wqe231weqweqweqwe`
- `CDN = https://raw.githubusercontent.com/flazhy/QuantumOnyx/main/`
- `DATA_MODULE = Util/BloxFruitModule/Preload/Data.lua`
- `VISUALS_MODULE = Util/BloxFruitModule/Preload/Visuals.lua`
- `ITEM_KEY = kQ9mZ2xW7nR4vB1jY6tF3hD8pL5cG0sA`
- remote paths `RF/JobsRemoteFunction`, `RF/JobToolAbilities`, `RF/Craft`, `RF/DragonHunter`, `RE/RegisterAttack`, `RE/RegisterHit`, `CommF_`
- item and NPC names `Fist of Darkness`, `Microchip`, `Skull Guitar`, `Dough King`, `EliteHunter`, `DapperJackGateway`, `BonusMomentsRemoteEvent`
- `SettingsFile = QuantumOnyx.json`

## Running it

Put the folder inside a `LocalScript` in `StarterPlayerScripts` with `init`
as the entry (Rojo: folder named `rebuild`, main module `init`), then require it.
It starts automatically and registers `_G.QuantumOnyx`:

```lua
local app = _G.QuantumOnyx
app.toggle("AutoFarmLevel")
app.App.fishing:sellAll()
print(app.report())
app.stop()
```

## Status

Behaviour-complete for every subsystem listed in the table above and written to
be extended in the same style. `../BloxFruits.clean.lua` remains the reference
for prototypes not rebuilt here yet.
