# Linked UI library — Quantum Onyx on Phantom Onyx

`QuantumOnyx.lua` no longer depends on its own hand-written UI shim alone. At boot
it now loads the **Phantom Onyx** UI library from
[`ru-3/PhantomOnyx`](https://github.com/ru-3/PhantomOnyx) and builds every tab and
control on top of it. If the library cannot be fetched or executed, the script
falls back to the built-in shim and keeps working.

## What was changed

| file | change |
|---|---|
| `rebuild/onyxlib.luau` | **new** — library adapter: fetch, compile, validate, wrap, fallback |
| `rebuild/ui.luau` | builds the window through the adapter instead of `library.luau` directly |
| `rebuild/init.luau` | exports the adapter as `_G.QuantumOnyx.Library` and `_G.QuantumOnyx.librarySource()` |
| `rebuild/config.luau` | two new identity keys: `UseExternalLibrary`, `LibraryUrl` |
| `rebuild/library.luau` | untouched — still the fallback renderer |
| `QuantumOnyx.lua` | regenerated from the modules (single file, 34 modules, 10,332 lines) |

## How the link works

```
init.luau
  └─ ui.luau
       └─ onyxlib.create(config)
            1. identity.UseExternalLibrary is true  ─────────────┐
            2. OnyxLib.fetch(identity.LibraryUrl)                │
                 game:HttpGet(url)                               │
            3. OnyxLib.loadSource(source)                        │
                 loadstring → chunk()                            │
                 require table with CreateWindow                 │
            4. library:CreateWindow{ Title, Subtitle, Version,  │
                                    Theme, SaveFile, Credits }   │
            5. wrap: addTab / notify / destroy                   │
            on any failure ──────────────────────────────────────┘
                 → built-in shim (library.luau), source = "builtin"
```

The URL that ships in the config:

```
https://raw.githubusercontent.com/ru-3/PhantomOnyx/refs/heads/main/modules/lib/PhantomOnyx.lua
```

`modules/lib/PhantomOnyx.lua` is the readable library in that repository; the two
sibling files (`library.lua`, `ui.lua`) are still obfuscated and are **not** used.

## Control mapping

Both libraries descend from the same Quantum Onyx UI, so the calls the rebuild
already makes are valid on Phantom Onyx objects without translation:

| what `ui_tabs.luau` calls | Phantom Onyx method |
|---|---|
| `Window:addTab(name)` | `Window:AddTab(name, icon)` — icon injected by `OnyxLib.iconFor` |
| `Tab:addSection()` | `Tab:addSection(name)` |
| `Section:addMenu(title)` | `Section:addMenu(title)` |
| `Menu:addToggle(text, default, cb, locked)` | `Menu:addToggle(text, default, callback, flag)` |
| `Menu:addSlider(text, min, max, default, cb)` | `Menu:addSlider(text, min, max, default, callback, flag)` |
| `Menu:addDropdown(text, default, opts, cb)` | `Menu:addDropdown(text, default, opts, callback, flag)` |
| `Menu:addTextbox(text, cb)` | `Menu:addTextbox(text, callback)` |
| `Menu:addButton(text, cb)` | `Menu:addButton(text, callback)` |
| `Menu:addLabel(text, value)` | `Menu:addLabel(text, value)` |
| `Menu:addButtonGrid(text, list)` | `Menu:addButtonGrid(text, list)` |
| `Dropdown:Refresh(list)` | `Dropdown:Refresh(list)` |
| `Services.notify(title, text)` | `Library.Notification:Notify({Title, Description}, {Time})` |

Tab icons: `Home`/`Raid`/`Travel`/`Shop` → `home-phantom`, `Player` → `user-phantom`,
`SeaEvents` → `visual-phantom`, everything else → `misc-phantom`.

## Window visibility (black-screen fix)

Phantom Onyx ships an **intro splash** that is enabled by default: while it runs,
both the window and the floating logo are created with `Visible = false`, so a
failed or slow intro asset leaves a black screen with no UI. The adapter now
passes `Intro = false` in `CreateWindow`, so the window renders immediately.

On top of that, the adapter keeps handles to every `ScreenGui` the library creates
(snapshot of `PlayerGui` before/after), forces `Enabled = true`, raises
`DisplayOrder` to at least 10, and exposes:

| call | effect |
|---|---|
| `_G.QuantumOnyx.showUI()` | enable the UI |
| `_G.QuantumOnyx.hideUI()` | disable the UI |
| `_G.QuantumOnyx.toggleUI()` | toggle (also bound to **RightShift**) |
| `_G.QuantumOnyx.unstickUI()` | re-show and hide stuck overlays (`BlurOverlay`, `IntroScreen`, `VideoScreen`, `Splash`) |

The built-in fallback uses the same calls, so they work whichever library is active.

## Boot trace

The bundle prints its whole boot sequence (`[QuantumOnyx] bundle loading`, `init`,
`fetching UI library`, `UI library loaded/failed`, `building builtin UI`,
`ready | library=… | armed=… | tabs=…`) and then the full diagnose report. A silent
console therefore means the file never executed. When the library produces no
`ScreenGui`, a small badge appears with the version, the library source, the armed
state and `Show UI` / `Diagnose` buttons.

## Remote resolution and `test()`

Remote lookup order: `ReplicatedStorage/<path>` → `Remotes/<path>` or `Remotes/<last
segment>` (recursive, remote classes only) → `Remotes/<last segment>` deep →
`ReplicatedStorage/<last segment>` → `ReplicatedStorage` recursive (remote classes
only) → the `Modules.Net` table (`_RegisterAttack`, `RegisterAttack`,
`RE/RegisterAttack`, …). Non-remote objects are rejected, so a name like `Kitsune`
can no longer match a controller inside `Controllers.SceneController`.

`_G.QuantumOnyx.test("attack" | "move" | "farm")` runs one step and prints the result
of each stage; `diagnose()` additionally dumps the first `Net` keys and `Remotes`
children plus the nearest enemy and its distance.

## Diagnostics

`Console → Run Diagnostics` (or `_G.QuantumOnyx.diagnose()`) returns a report with:
version, UI library source, armed/started, tabs built, enabled toggle count,
character/humanoid/root presence, backpack tools, enemy count, boss count,
`Remotes` folder and `Modules/Net` presence, resolved remote names, attack/hit
remote handles, task runs/errors/skips, failing tasks, `remotes:report()` and the
last log lines. The same report is filled into the `Diagnostics` label at boot, and
`_G.QuantumOnyx.boot` (`{ ok, error }`) records whether the boot sequence threw.

## Fast attack — the original remote flow

The author confirmed the `VirtualUser` button sequence is **not** part of fast
attack. `combat.luau` now mirrors the deobfuscated original:

```lua
Modules.Net._RegisterAttack:FireServer(0)
Modules.Net._RegisterHit:FireServer(targetPart, { nil, targetPart })
Modules.Net._RegisterHit:FireServer(targetPart)
tool:Activate()
```

`Net` is `ReplicatedStorage.Modules.Net` (required when it is a `ModuleScript`);
when it is missing, the adapter falls back to `Remotes/RE/RegisterAttack` and
`Remotes/RE/RegisterHit`. `VirtualUser:CaptureController()` + `ClickButton1` +
`Button1Down/Up` now only run when the `UseVirtualClicks` setting is `true`.

`Services.fromReplicated` searches `ReplicatedStorage`, then `ReplicatedStorage.Remotes`,
then `ReplicatedStorage.Modules.Net`, so `RE/…`, `RF/…` and `CommF_` names resolve
where they actually live.

## Master switch — nothing runs until you arm it

Booting straight into farm/attack/teleport loops was both unsafe and a source of
the black screen (a hop or teleport at load time). The script is now disarmed by
default:

* `ScriptArmed` ships `false`; enabling any action toggle arms it automatically, and
  `Home → Master Switch → Arm All Functions` is the explicit switch.
* `State:resetActions()` clears every latched toggle on launch (numbers, dropdowns
  and text fields are restored; toggles never are), so a restart never resumes work.
* Scheduler gating: `Scheduler:setGuard()` skips every action task while disarmed
  (`Scheduler:runTask` returns `false` and counts a `skipped`). Only `ui`, `uiGuard`,
  `save`, `webhook` and `antiAfk` are marked `always` and keep running.
* Every farm/attack/teleport switch that used to default to `true` in `ui_tabs.luau`
  (`AutoAttack`, `AutoAttackGun`, `attackmobs`, `attackplayers`, `AntiAFK`,
  `BringMonster`, the dodge switches, …) now defaults to `false`.

## Turning it on or off

```lua
local api = _G.QuantumOnyx
api.Config.identity.UseExternalLibrary = false   -- before start()
api.Config.identity.LibraryUrl = "https://your.mirror/PhantomOnyx.lua"
```

`_G.QuantumOnyx.librarySource()` returns `"phantom-onyx"` or `"builtin"` after the
window is built; `api.Library.create(api.Config, { library = someTable })` accepts
an already-loaded library table, which is how the smoke harness tests the link
without network access.

## Verified

| check | result |
|---|---|
| `luau-compile --text` on every module | 34/34 exit 0 |
| bundle rebuild | 0 leftover `script.Parent`, 10,332 lines |
| `audit.py` | 0 missing setting keys, 0 unwired data tables, 0 unimplemented actions, 0 missing module fields |
| smoke `run.lua` | load OK, 143/143 features, 95 runs, 0 errors, 0 handler failures |
| smoke `scenarios.lua` | **51 passed, 0 failed** |
| external-library scenarios | source compiles, `CreateWindow` validated, `Intro = false` forwarded, tabs + icons + toggles + sliders + dropdowns + buttons reach the library, gui collected and enabled, show/hide/toggle, `unstick`, `destroy` forwarded |
| fallback scenario | no `HttpGet` in the sandbox → `librarySource == "builtin"` |

Not verified here: the real `game:HttpGet` call and the live Roblox render of
Phantom Onyx — the sandbox has neither an executor nor a Roblox client.

## Links

* library: <https://github.com/ru-3/PhantomOnyx>
* library folder: <https://github.com/ru-3/PhantomOnyx/tree/main/modules>
* linked source file: <https://github.com/ru-3/PhantomOnyx/blob/main/modules/lib/PhantomOnyx.lua>
* example usage in that repository: <https://github.com/ru-3/PhantomOnyx/blob/main/modules/example/test.lua>
* adapter in this repository: <https://github.com/z-7z/Deobfuscations/blob/main/BloxFruits/rebuild/onyxlib.luau>
* bundle: <https://github.com/z-7z/Deobfuscations/blob/main/BloxFruits/QuantumOnyx.lua>
