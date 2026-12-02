# Smoke test — does the single file actually load and run?

`QuantumOnyx.lua` is executed inside a stub of the Roblox API, using the Luau
interpreter (`luau`, built from the Luau repo). No Roblox client is involved, so
anything that needs real gameplay (remotes answering, mobs dying) is stubbed, but
every module is constructed, every scheduled task runs at least once and every
code path that does not need a live server is executed.

## Run it

```sh
python3 - <<'PY'
src = open("BloxFruits/QuantumOnyx.lua").read()
lvl = "=" * 6
open("BloxFruits/tools/smoke/bundlesrc.lua", "w").write("return [" + lvl + "[\n" + src + "\n]" + lvl + "]\n")
PY
luau BloxFruits/tools/smoke/run.lua
```

## What it replaces, and why

Inside the stub the following sandbox-only differences are patched out of the
source before loading (they exist in Roblox, they do not exist in the Luau CLI):

| patch | reason |
|---|---|
| `math.clamp(` → `clamp(` | `math` is readonly in the CLI |
| `_G.` → `SANDBOX_G.` | `_G` is readonly in the CLI |
| `getgenv` → `noopgenv` | executor-only global |

Nothing else is modified.

## Result

```
load: OK
api: registered
wired: farm=true combat=true islands=true ui=true bosses=true
tasks: 34
report: OK
ticks: 200 (+600 with everything enabled)
islands call: OK
bosses call: OK
features: 109 implemented, none pending
handler failures: no handler failures
<34 tasks> runs=1 errors=0
```

The second phase flips **every boolean setting to true** (265 UI keys) and runs 600
more ticks, so every feature handler, every loop and every ESP branch executes at
least once. Failures are counted per task and per handler.

Three real bugs were found this way and fixed in the modules:

1. `islands.luau` indexed `Workspace.Map` after a `FindFirstChild` check and could
   dereference nil when the map folder was missing — rewritten with local guards.
2. `init.luau` connected `LocalPlayer.Idled` without a nil check or pcall.
3. `features.luau`'s animation handler indexed `Humanoid` without a guard.

## Scenarios (behaviour, not just no-crash)

`scenarios.lua` builds a small fake game and asserts real behaviour:

| scenario | assertion |
|---|---|
| farm finds nearest mob | `combat.target` is the mob placed 30 studs away |
| farm attacks | `state.counters.attacks` grows, `RE/RegisterAttack` fires, `VirtualUser` clicks |
| chest loop | `farm:nearestChest()` returns the chest placed in `Chests` |
| bosses | `bosses:available()` and `bosses:count()` read the real `BossList` (24) |
| mirage | `islands:scanOnce().mirage` finds a `MysticIsland` model and logs a ping |
| fruit | `inventory:fruitLoop()` reaches the remote with `StoreFruit` |
| ESP | drawings are created when `Drawing` exists |
| quests | `farm:questForLevel()` maps level 1500 to a real quest row |
| quest start | `farm:startLevelQuest()` calls `CommF_:StartQuest` |

Run it:

    python3 BloxFruits/tools/smoke/make_bundlesrc.py
    luau BloxFruits/tools/smoke/scenarios.lua

| UI toggle | building a real toggle and flipping it works (this catches the `save()` ordering crash) |
| lifecycle | `start()` twice does not duplicate scheduler tasks |
| remotes | a missing remote is counted and reported, not silently dropped |
| settings | `save()` degrades to `false` when `writefile` is unavailable |
| stop | `stop()` clears every toggle and halts the scheduler |

Latest result: **21 passed, 0 failed**.

Bugs these scenarios found and that are now fixed:

1. `Services.originOf` returned nil for Model chests without a `HumanoidRootPart`
   or `PrimaryPart`, so chest ESP and chest travel silently did nothing.
2. `combat:fight` dashed before attacking and `dashTo` could block for 2.5 s,
   starving every other task. Attack happens first now and dashes cap at 0.8 s.
3. The chest tier filter rejected plain chests named `Chest`; it only filters when
   a specific tier is selected.
4. `features.luau` called `self:record`, which did not exist (2 handlers failed).
