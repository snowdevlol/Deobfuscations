# Credits

**Deobfuscated and rebuilt by MooNard Dev — Arena Team**
Discord: <https://dsc.gg/arenateam>

**Original script: Quantum Onyx, by flazhy**
<https://github.com/flazhy/QuantumOnyx>
The feature set, the 27 data tables, the 93 quests, the 24 bosses, the 81 island
positions, every remote name and every UI label are his work. This repository is a
study of an earlier release of that script and would not exist without it.

## What was produced here

| contribution | where |
|---|---|
| 650 prototypes recovered, string pool decrypted, control flow restored | `REPORT.md`, `source/`, `BloxFruits.*.lua` |
| readable 33-module rebuild of the runtime (services, remotes, combat, farm, ESP, raids, fishing, trade, PvP, humanise, features) | `rebuild/` |
| single-file bundle with its own dependency resolver | `tools/bundle_rebuild.py` → `QuantumOnyx.lua` |
| static audit: 265 UI keys, 27 data tables, 72 UI actions, handler coverage | `tools/audit.py` |
| load/tick smoke harness + 22 behaviour scenarios | `tools/smoke/` |
| full tab map: 367 controls with type and settings key | `TABS.md` |
| documentation, licensing and pre-publish review | `*.md` |

## Licence

Our work: MIT — see [`../LICENSE`](../LICENSE).
Original script and its terms: see [`NOTICE.md`](NOTICE.md).

Questions, takedown requests or corrections: Arena Team Discord,
<https://dsc.gg/arenateam>.
