# Original assets recovered from `flazhy/QuantumOnyx`

Source: https://github.com/flazhy/QuantumOnyx (public), folder `Util/`.
Copied here unchanged so the rebuild can be grounded in the real tables and the
real UI instead of guesses. Nothing in this folder was edited.

## Status of every file

| file | size | lines | state |
|---|---:|---:|---|
| `Util/BloxFruitModule/Preload/Data.lua` | 23 KB | 667 | **readable source** |
| `Util/BloxFruitModule/Preload/UI_Tabs.lua` | 51 KB | 702 | **readable source** |
| `Util/BloxFruitModule/Preload/Funcs.lua` | 3.7 KB | 109 | **readable source** |
| `Util/BloxFruitModule/Preload/helper.lua` | 918 B | 28 | **readable source** |
| `Util/BloxFruitModule/bypass.lua` | 9.7 KB | 258 | **readable source** |
| `Util/BloxFruitModule/HookMeta.lua` | 635 B | 12 | readable |
| `Util/BloxFruitModule/Preload/Visuals.lua` | 189 KB | 1 | original, minified to one line |
| `Util/BloxFruitModule/Preload/Weebo.lua` | 91 KB | 1 | original, minified to one line |
| `Util/Library.lua` | 467 KB | 1 | original, minified to one line |
| `Util/KaitunLibrary.lua` | 64 KB | 1 | original, minified to one line |
| `Util/LibraryModule/Themes.lua` | 6.3 KB | 43 | readable |

Still protected: `Games/BloxFruits.lua` in that repo is **Luraph Obfuscator v15.2**
(the same protection as the build we decompiled), so it is not vendored here.
That file is the one `BloxFruits.clean.lua` in this repo reproduces.

## What `Data.lua` contains (27 tables)

| table | rows | used for |
|---|---:|---|
| `QUESTS` | 93 | level → mob → quest name → part, per sea |
| `BossList` | 24 | boss level, quest, part and spawn CFrame |
| `Islands` | 81 | island name → CFrame, per sea |
| `Materials` | 19 | material enemies and drops |
| `DungeonCards` | 14 | raid card list |
| `SeaEventTargets` | 8 | sea event models |
| `RodsList` / `BaitsList` | 7 / 7 | fishing gear |
| `ScrollList` | 4 | craft scrolls |
| others | — | `Melees`, `Swords`, `SwordData`, `ItemsToBuy`, `ChestTiers`, `BossMap`, `BossHopNames`, `TrainMethods`, `DracoSequence`, `PortalLocations`, `ZoneList`, `BoatsList`, `DealerFruitList`, `LegendarySwordNames`, `MaterialEnemies`, `BossNames`, `MeleeNames`, `IgnoreNPC` |

`Data.lua` is vendored into the rebuild as `../rebuild/data.luau` (unchanged), so
`farm.luau` and `bosses.luau` now read the real tables instead of invented lists.

## What `UI_Tabs.lua` contains

11 tab builders, exactly the original tab set:

`BuildHome` · `BuildSub` · `BuildSeaEvents` · `BuildPlayer` · `BuildDragon` ·
`BuildRaid` · `BuildTrial` · `BuildTravel` · `BuildShop` · `BuildMisc` · `BuildWeb` · `BuildAll`

The rebuild's UI now mirrors those 11 names, plus `Settings` and `Status`.
