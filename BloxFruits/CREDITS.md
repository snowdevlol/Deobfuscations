# Credits

**Quantum Onyx** — the script this repository reconstructs — is by **flazhy**
(<https://github.com/flazhy/QuantumOnyx>). The feature set, the 27 data tables,
the 93 quests, the 24 bosses, the 81 island positions, every remote name and
every UI label in `QuantumOnyx.lua` are his work. This repository would not exist
without it.

Written for this repository:

| contribution | where |
|---|---|
| WuJu / Luraph analysis, 650 prototypes recovered, string-pool decryption | `REPORT.md`, `BloxFruits.*.lua`, `source/` |
| 33-module readable rebuild of the runtime (services, remotes, combat, farm, ESP, raids, fishing, trade, PvP, humanise, features) | `rebuild/` |
| single-file bundle and its dependency resolver | `tools/bundle_rebuild.py` → `QuantumOnyx.lua` |
| static audit: 265 UI keys, 27 data tables, 72 UI actions, handler coverage | `tools/audit.py` |
| load/tick smoke harness and the 16 behaviour scenarios | `tools/smoke/` |
| this documentation set | `*.md` |

Built with **Arena Devs** (Arena.ai Agent Mode) on a checkout of `z-7z/Deobfuscations`.

Licence: see [`../LICENSE`](../LICENSE) for our code and [`NOTICE.md`](NOTICE.md)
for what is **not**ours to license.
