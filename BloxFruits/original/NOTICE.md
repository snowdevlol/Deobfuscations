# Original modules recovered from `flazhy/QuantumOnyx`

Source: https://github.com/flazhy/QuantumOnyx (public), folder `Util/BloxFruitModule/`.
Copied here unchanged. Only the readable modules are kept — the minified libraries
(`Library.lua`, `KaitunLibrary.lua`, `Visuals.lua`, `Weebo.lua`) and the
Luraph-protected `Games/BloxFruits.lua` are deliberately not vendored.

| file | size | lines | role |
|---|---:|---:|---|
| `Preload/Data.lua` | 23 KB | 667 | 27 real tables: 93 quest rows, 24 bosses, 81 island CFrames, materials, rods, baits, dungeon cards, scrolls |
| `Preload/UI_Tabs.lua` | 51 KB | 702 | the real UI: 11 tab builders, 197 toggles, 78 buttons, 35 dropdowns, 30 sliders |
| `Preload/Funcs.lua` | 3.7 KB | 109 | `CreateToggle` / `CreateDropdown` / `CreateSlider` / `CreateTextbox` wrappers |
| `Preload/helper.lua` | 918 B | 28 | small helpers |
| `bypass.lua` | 9.7 KB | 258 | original bypass module |
| `HookMeta.lua` | 635 B | 12 | metamethod hooks |

## How the rebuild uses them

| rebuild file | origin |
|---|---|
| `rebuild/data.luau` | `Data.lua`, unchanged |
| `rebuild/funcs.luau` | `Funcs.lua`, unchanged |
| `rebuild/ui_tabs.luau` | `UI_Tabs.lua`, unchanged |
| `rebuild/library.luau` | new: the element API the tabs call (`addSection`, `addMenu`, `addLabel`, `addButton`, `addToggle`, `addSlider`, `addDropdown`, `addTextbox`, `addButtonGrid`) |
| `rebuild/module.luau` | new: `Functions`, `Loops`, `FunctionDisplayNames`, `IsMultiFunction`, `GetEnabledFunctionNames` |
| `rebuild/actions.luau` | new: the 19 actions the tabs call |

Together they run the original tab code unmodified against the rebuild's runtime.
