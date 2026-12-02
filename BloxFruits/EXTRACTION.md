# Extraction record — what comes from the protected build, and what did not

This file exists because the rebuild was accused — correctly — of inventing things.
It records exactly which strings and call shapes come from the deobfuscated
script, and which parts of `rebuild/` are still a reconstruction.

## What is extraction, and what is not

| artefact | nature |
|---|---|
| `BloxFruits.original.lua` | the protected build exactly as received |
| `BloxFruits.deobfuscated.lua` | **extracted** — 650 prototypes devirtualised out of the register machine |
| `BloxFruits.strings.txt` | **extracted** — 4,515 decoded string constants |
| `extracted_remote_actions.txt` | **extracted** — 648 remote action names, each with the prototype ids that use it |
| `rebuild/*.luau` | **reconstruction** — readable modules written by hand from the extracted material |
| `QuantumOnyx.lua` | generated from `rebuild/` |

So: the strings and the call shapes below are evidence; the module code that uses
them is a rewrite. When a rewrite used a name that does not exist in the protected
build, that feature could never work — and that is exactly what happened.

## How `extracted_remote_actions.txt` is produced

Every prototype that contains `FireServer` or `InvokeServer` is scanned for string
literals, and each literal is recorded with the prototype id that uses it:

```python
import re
src = open('BloxFruits.deobfuscated.lua', encoding='utf-8').read()
chunks = re.split(r'\nPROTO\[(\d+)\] = function', src)
for i in range(1, len(chunks), 2):
    pid, body = chunks[i], chunks[i + 1]
    if 'FireServer' in body or 'InvokeServer' in body:
        print(pid, sorted(set(re.findall(r'"([^"\\]{2,48})"', body))))
```

Result: **648** action strings across **140** prototypes. `audit.py` now fails if any
`invoke`/`fire` action name used in `rebuild/` is absent from that file.

## The combat path, quoted from the extraction

Proto `15678769` — register an attack:

```lua
V = H[x[1]]; B = "_RegisterAttack"; J = V._RegisterAttack
V = "FireServer"; V = J.FireServer; B = 0; V = V(J, 0)
```

Proto `108679` — register a hit:

```lua
J = V._RegisterHit
V = J.FireServer(J, target, { nil, target })
V = J.FireServer(J, target)
```

Resolver, prototypes `293507` and `11441216`: prefer `Modules.Net._RegisterAttack` /
`_RegisterHit`, otherwise `RE/RegisterAttack` / `RE/RegisterHit`.

Proto `14181744` — swing: `V = J.Activate; V = V(J)`.

There is **no** `VirtualUser:CaptureController()` in any of those prototypes; that
sequence exists only in proto `1530573` and in the notification path.

Other verified calls:

| call | prototypes |
|---|---|
| `CommE:FireServer("ActivateAbility")` | 4100-block, 50142-block |
| `CommE:FireServer("Ken", true)` | 50087-block |
| `CommF_:InvokeServer("BuyItem", …)` | 16700342 |
| `CommF_:InvokeServer("StartQuest"/"CheckQuest"/"BypassGetQuest"/"AcceptQuests")` | 5617645, 5595564 |
| `CommF_:InvokeServer("StoreFruit")` / `"PurchaseRawFruit"` | 16196320, Fruit dealer protos |
| `CommF_:InvokeServer("UpgradeRace")` | 7760781 |
| `CommF_:InvokeServer("SpendPoint")`, `"TempleClock"` | 11523121 |
| `CommF_:InvokeServer("ClaimReward")` / `"AcceptReward"` / `"ClaimBerry"` | 15396624, 9984754 |
| `CommF_:InvokeServer("Catch")` | 5331285 |
| `CommF_:InvokeServer("LoadItem")`, `"GetAllItemValues"` | 14106216, 8335819 |
| `CommF_:InvokeServer("GetUnlockables")` | 6626597 |
| `CommF_:InvokeServer("BuyBoat")`, `"GetSelectedBoat"` | 1589760 |
| `CommF_:InvokeServer("teleport")`, `"InitiateTeleport"` | 14275999, 14146866, 3252601, 11433960 |
| `RF/DungeonNPCNetworkFunction` → `UnlockDifficulty`, `UnlockNext`, `TeleportToDungeonHub`, `TeleportBack` | 6736059, 12171126, 16747702, 1584797 |
| `RF/DragonHunter` → quest request | 6275505, 3629962 |
| `RF/Craft` → craft | 9141986, 16383529 |

## Names that were invented, and what they became

`audit.py` found 12 of the 32 remote action names in `rebuild/` that do not exist
anywhere in the protected build:

| invented | replaced with | evidence |
|---|---|---|
| `GetFruitStock` | `GetFruits` | fruit dealer prototypes |
| `Leviathan` + `Bribe` | proximity prompt on the `Leviathan` model | no such remote exists |
| `Trinket` + `Fuse` | proximity prompt on the `Trinket` NPC | no such remote exists |
| `Trinket` + `Refine` | proximity prompt on the `Trinket` NPC | no such remote exists |
| `ChangeRace` | `UpgradeRace` | proto 7760781 |
| `RedeemCode` | reported as unavailable (codes are redeemed in the Roblox window) | no such remote exists |
| `Fishing` + `Cast` | `Catch` | proto 5331285 |
| `RollFruit` | `PurchaseRawFruit` | fruit dealer prototypes |
| `Trade` + `Invite` | reported as unavailable (trade needs the in-game trade window) | no such remote exists |
| `SelectCard` | `DungeonNPC` → `UnlockNext` | proto 12171126 |
| `FinishTrial` | `CheckQuest` | proto 5617645 |
| `Lever` + `Pull` | proximity prompt on the `Lever` model | no such remote exists |
| `HakiColors` | proximity prompt on the `Haki` NPC | no such remote exists |

`Trade` invites and code redemption now say so in the log instead of firing a
remote that never existed, and `BribeLeviathan`, the trinket actions, the lever and
the haki colour tasks now use `fireproximityprompt` on the real models.

## Still reconstruction

Everything else in `rebuild/` is a readable rewrite of the extracted behaviour:
movement (`CFrame`/`MoveTo` styling), chest detection, ESP drawings, quest
selection, trade UI steps, shop purchases, raid flow. The strings they send are
now verified against the extraction; the control flow around them is ours.

Gate for every change:

```
python3 BloxFruits/tools/bundle_rebuild.py
python3 BloxFruits/tools/smoke/make_bundlesrc.py
python3 BloxFruits/tools/audit.py
```

`audit.py` prints `remote actions not found in the extracted pool: 0` and
`info  extracted actions  : 648` when the modules only use names that exist.
