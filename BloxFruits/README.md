# BloxFruits.lua — deobfuscation

-- This File Deobfuscation With Arena Devs.

| File | What it is |
|---|---|
| `BloxFruits.deobfuscated.lua` | The program rebuilt: **650 functions** instead of a flat VM, **5,450 state blocks**, all 17,579 string constants inlined. |
| `BloxFruits.destrings.lua` | The original with the encrypted string pool decrypted in place — **byte-identical behaviour** (same trace, same md5). |
| `BloxFruits.strings.txt` | All **4,515** decoded strings (`index<TAB>text`). |
| `REPORT.md` | What was done, and what is verified (Arabic). |

## Structure

1. Encrypted pool: 4,515 strings, base85 + rotation, decoded at load time.
2. Flat register machine: `while J do if J<N then ... end end`, 10,748 states, binary-search dispatch.
3. The real script: services, remotes, UI, feature names (`AutoCraftScrolls`, `AutoDarkbeard`, `InvokeServer`, ...).

## Verification

* `BloxFruits.strings.txt` — compared at runtime against the live decoder: **0 differences**.
* `BloxFruits.destrings.lua` — same execution trace as the original, byte for byte (`md5 e5b79cb235a3cbf677c6cbd00e2a63c6`).
* `BloxFruits.deobfuscated.lua` — parses, runs, and reproduces the original dispatcher for the first **83** dispatches under a fixed RNG; `math.random` stream (1,219 calls) and slot allocations (272) are identical. Full behavioural equivalence is **not** proven — see `REPORT.md`.
