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
