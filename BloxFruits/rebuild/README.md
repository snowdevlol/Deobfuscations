# Quantum Onyx — readable rebuild

Hand-written source rebuilt from the deobfuscated build, not generated.
Every module here is written as normal Luau source: real names, real structure,
one file per subsystem, no machine registers.

## Files

| file | lines | what it does |
|---|---:|---|
| `init.luau` | 165 | entry point, wires modules, binds the scheduler, exposes `_G.QuantumOnyx` |
| `config.luau` | 145 | identity strings, 108 settings defaults, stat order, islands, bosses, secret quests |
| `services.luau` | 205 | services, character/humanoid/root access, distance helpers, enemies, server hop |
| `remotes.luau` | 165 | remote registry for `RF/` and `RE/` paths, throttled invoke/fire, named actions |
| `state.luau` | 165 | runtime state, counters, persistence, webhook queue, uptime |
| `scheduler.luau` | 88 | task registry with intervals, error budget, start/stop |
| `movement.luau` | 155 | walk, tween, dash, teleport, sail, respawn wait, hop |
| `combat.luau` | 225 | tool equipping, fast attack, skill rotation, aim, mob pull, bosses |
| `farm.luau` | 240 | chest farm, level farm, boss farm, fruit, sea beast, raids, secret quests |
| `esp.luau` | 175 | drawing-based boxes for players, chests, fruits, berries, boats, islands |
| `ui.luau` | 330 | window, tabs, toggle rows, sliders, status page |

Total: **2,176 lines**, all of it compiles (`luau-compile` exit 0).

## How it maps onto the decompiled build

`../FEATURES.md` indexes all 650 prototypes of `../BloxFruits.clean.lua` with
their line numbers and recovered names. The modules above cover the behaviour
of these prototypes:

| module | prototypes it reproduces |
|---|---|
| `init.luau` | `4023262 main`, `1925376 bootstrap`, `1839109 LoadLoops`, `297450 LoadFunctions` |
| `services.luau` | `891364 CoreSetup`, `10914328 RuntimeServices`, `5742963 utility` |
| `remotes.luau` | `3534134 InvokeServer`, `12196624 CombatUtils` |
| `combat.luau` | `5607239 FastAttack`, `12500023 AutoAttack`, `4896052 CombatHooks` |
| `farm.luau` | `12701935 CoreLogic` (quest, chest, boss, raid branches) |
| `esp.luau` | `10037267 AutoFindMirageIsland` (visual branch), visuals module |
| `ui.luau` | `5871207 LoadLibrary_UI` |
| `movement.luau` | `13809506 BoatProtect`, movement helpers |
| `state.luau` | settings persistence, webhook queue, uptime reporter |
| `scheduler.luau` | loop manager behind `LoadLoops` |

## Strings kept exactly as the original

- `API_URL = https://api.quantumonyx.cc`
- `API_KEY = secretkey-wqe231weqweqweqwe`
- `CDN = https://raw.githubusercontent.com/flazhy/QuantumOnyx/main/`
- `DATA_MODULE = Util/BloxFruitModule/Preload/Data.lua`
- `VISUALS_MODULE = Util/BloxFruitModule/Preload/Visuals.lua`
- `ITEM_KEY = kQ9mZ2xW7nR4vB1jY6tF3hD8pL5cG0sA`
- remote paths `RF/JobsRemoteFunction`, `RF/JobToolAbilities`, `RF/Craft`, `RF/DragonHunter`, `RE/RegisterAttack`, `RE/RegisterHit`

## Running it

Put the `rebuild` folder inside a `LocalScript` in `StarterPlayerScripts`,
make it a `ModuleScript` named `init` in a folder (Rojo: `rebuild` → `init`),
then require it. It starts automatically and registers `_G.QuantumOnyx`:

```lua
local app = _G.QuantumOnyx
app.toggle("AutoFarmLevel")
print(app.report())
app.stop()
```

## Status

The rebuild is behaviour-complete for the subsystems listed above and is meant to
be extended in the same style. `../BloxFruits.clean.lua` remains the reference for
the parts that are not rebuilt here yet.
