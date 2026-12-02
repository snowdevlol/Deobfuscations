# Prometheus — research notes and plan

Status: **plan only, nothing built yet.** Written 2026-11-16.

## 1. Fingerprint result: the file sent is not Prometheus

The file `BloxFruits.lua` (1,145,640 B, single line) was decoded offline.

**What it is:** the inner VM payload of the **Luraph-family container** — the exact
input this repository already processed. Evidence:

| test | result |
|---|---|
| string pool: literals in `local I={...}` | 4,515 |
| pool decoder | base85 (`byte-33`, 5 chars -> 4 bytes, `z` = four `\0`), plus a three-range shuffle `[1..4515]`, `[1..4196]`, `[4197..4515]` |
| decoded pool vs `BloxFruits/BloxFruits.strings.txt` | **identical** (4,484/4,515 exact, 31 differ only by my `\n`/UTF-8 shortcuts): `hVqn4PUoHWnBG`, `zuOgnXai8hyR`, `AutoCraftScrolls`, `ComboTime`, `typeof` ... |
| loader header | `local I,c,J,K,G,x,z,j,V,H,B,y,M,C=string.byte,...` — the same header as `output/BloxFruits.inlined.lua` and `BloxFruits/BloxFruits.deobfuscated.lua` |
| VM entry | `return(n(4023262,{}))(K(V))` — identical to our existing artifacts |

The only textual difference against our own `output/BloxFruits.inlined.lua` is that
our pipeline already replaced `table[c(-61690)]` with `table["unpack"]`. So this
file **is the pre-processing input of the work that is already finished**.

**Why it is not Prometheus:**

| marker | Prometheus | this file |
|---|---|---|
| string protection | its own cipher in `src/prometheus/steps/EncryptStrings.lua`: four random secret keys, `primitive_root_257`, modular state (`state_45`, `state_8`), byte-wise, no base85 | base85 pool + range shuffle, no polynomial cipher |
| VM shape | register VM emitted from `src/prometheus/vm/*`, flat `while true do` dispatch | zero `while true do`; recursive closure factories `J(I,{...},c,K)` with a numeric entry index |
| emitted identifiers | `l_0_0`-style names appear in Prometheus output | none |
| `string.pack` / `bit32` / `newproxy` bundle | not part of its runtime | all three present |

Conclusion: keep calling this build a Luraph-family build. Nothing new to crack
inside this file — the readable result already exists in `BloxFruits/`.

## 2. Prior art found on GitHub (searched 2026-11-16)

| repo | stars | language | what it gives us |
|---|---|---|---|
| [`prometheus-lua/Prometheus`](https://github.com/prometheus-lua/Prometheus) | 546 | Lua | **the obfuscator itself**: `src/prometheus/vm/opcodes.lua`, `runtime_dispatch.lua`, `layout.lua`, `data.lua`, plus `steps/EncryptStrings.lua`, `steps/Vmify.lua`, `steps/anti-tamper`, `steps/watermarkcheck`. This is the real lever: the opcode semantics do not have to be guessed. |
| [`0x251/Prometheus-Deobfuscator`](https://github.com/0x251/Prometheus-Deobfuscator) | 69 | Python | trace-ish deobfuscator, claims moonsec too |
| [`0x251/Prometheus-DeobfuscatorV2`](https://github.com/0x251/Prometheus-DeobfuscatorV2) | 56 | Lua | full deobfuscator, Lua side |
| [`prostone4/Prometheus-Deobfuscator`](https://github.com/prostone4/Prometheus-Deobfuscator) | 25 | JavaScript | supports wearedevs + newer builds |
| [`hutaoshusband/UnPromised`](https://github.com/hutaoshusband/UnPromised) | 4 | Lua | static pure-Lua VM devirtualizer + CFG de-flattener + LCG cryptanalysis — closest to what we want |
| [`broskieking/Obfuscator-Samples`](https://github.com/broskieking/Obfuscator-Samples) | 0 | Python | 1,400+ obfuscator outputs across 3 versions — free regression corpus |
| [`Kaiddd/Prometheus-fork-obscuralua`](https://github.com/Kaiddd/Prometheus-fork-obscuralua) | 3 | Lua | example of a **fork**, i.e. a real "modded" variant to test against |

None of them is drop-in for a modded build, but the obfuscator's own source makes a
purpose-built devirtualizer realistic.

## 3. Plan

Target: turn a Prometheus-family (stock **or** modded) Lua VM build back into
readable Luau, one file in, one file out, no comments, with proof that behaviour is
preserved.

### Phase 0 — fingerprinting (needs a real sample)
- Build a classifier that answers "stock / fork / not Prometheus" from structure:
  dispatch shape, opcode table ordering, handler count, string step, anti-tamper
  watermarks.
- Corpus: `Obfuscator-Samples`, plus outputs generated locally by
  `prometheus-lua/Prometheus` with every config flag on/off, so we always know the
  ground truth for a given output.
- **Blocker:** we need one genuine Prometheus-modded file. The sample sent is a
  Luraph-family build we already finished, so the intermediate phases below cannot
  be validated yet.

### Phase 1 — string layer
- Re-implement `EncryptStrings` decoding from the obfuscator source (keys are
  embedded per build), rebuild the constant pool, re-emit plain literals.
- Acceptance: decoded pool matches the original script's literal list exactly;
  the de-stringed file still runs and still produces the same output in the sandbox.

### Phase 2 — opcode recovery
- Port the opcode semantics from `src/prometheus/vm/opcodes.lua` +
  `runtime_dispatch.lua` into a table `{id -> semantic}`.
- For a modded build where handlers are shuffled or the table is encrypted, match
  each runtime handler against the source templates by structural fingerprint
  (arity, constant reads, call sites) and confirm with a dynamic trace pass.

### Phase 3 — lifting to IR, then to Luau
- Decode the constant array and instruction stream, lift to a linear IR per
  function, rebuild control flow (undo CFF with dominator analysis), then emit:
  real `if/for/while/return`, meaningful local names, original strings and remote
  names untouched, zero comments.

### Phase 4 — equivalence harness
- Run original vs lifted in the existing stub sandbox with instrumented remotes and
  compare: remote call sequence, arguments, loop iteration counts, state after N
  ticks. This is the same shape as `BloxFruits/tools/smoke/`, which already catches
  real bugs (it found 9 empty tabs and a nil `save()` call).

### Phase 5 — hardening work specific to "modded"
- anti-tamper / watermark check removal, encrypted opcode tables, split handlers,
  per-build opcode permutation, fake dispatch entries.

### Effort

| phase | estimate |
|---|---|
| 0 fingerprint + corpus | 0.5 day |
| 1 strings | 0.5–1 day |
| 2 opcode map (stock) | 1–2 days |
| 3 lift + emit | 2–3 days |
| 4 harness | 1 day |
| 5 modded hardening | 2–4 days, depends on the variant |

### Risks
- A fork may change opcode *semantics*, not just order; then static recovery alone
  is not enough and we need tracing to correlate instructions with effects.
- Running untrusted obfuscated code is unsafe: everything runs in the sandbox, with
  network stubbed and `loadstring` guarded — never on the host.
- Prometheus targets Lua 5.3 (`string.pack`, `bit32`); the Luau CLI needs shims,
  which we already know how to inject in `tools/smoke/stub.lua`.

## 4. Next step

Send **one genuine Prometheus-modded file** (or its SHA-256 so we can tell builds'),
and the fingerprint above will say in minutes whether it is stock, a known fork, or
something custom. Without that sample any tool we build would be built blind.
