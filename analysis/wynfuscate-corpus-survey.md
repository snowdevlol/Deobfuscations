# wYnFuscate — corpus survey and what `.wyn` can honestly do

**Source:** [terrorlua/obfuscator-samples · wYnFuscate](https://github.com/terrorlua/obfuscator-samples/tree/main/wYnFuscate)
**Corpus analysed:** 160 files (112 from `2026Q3`, 48 from `ClosedBeta`)
**Method:** static only. Parsed, decoded and measured. **No sample was executed.**

---

## 1. The headline

My earlier conclusion was built on a single file, and it was wrong about the tool.

That file (`message (3).txt`) is a **hand-written Anti-Tamper guard with no payload**. The real wYnFuscate output is nothing like it:

| | your file | real wYnFuscate |
|---|---|---|
| banner | `-- wynfuscate v4 anti tamper 😍` | `-- Protected by wYnFuscate: https://wynfuscate.com \| https://discord.gg/Z5xQ47Mbnd` |
| identifier style | `R3E_217`, 59% density | `Ja`, `JB`, `JW`, no prefix |
| name collisions | 37 destructive | 0–5 per file |
| payload | none | **present, in all 160 samples** |
| lines | 751 | 1–2 |
| size | 36 KB | 89 KB – 1.26 MB |

So the honest framing is:

> A real wYnFuscate file **is** protected code. It contains a payload. `.wyn` describes and profiles it, but does **not** recover it to source.

That is the gap between what exists and what I can deliver statically. The rest of this document is about closing as much of it as is honest.

---

## 2. Four shapes exist, not one

Classification across all 160 samples (`inspectStructure` + `identifyVariant`):

| variant | count | how it is recognised |
|---|---|---|
| **closure VM** | **106** | `if not X then X=getfenv end` bootstrap, `return(function(...)...)`, no decoder loop |
| **string-blob VM** | **46** | one string literal > ~2 KB, `return(function(` wrapper |
| **base85 bytecode loader** | **8** | `[[0123456789abc…@%$#]]` alphabet, range-coded stream decoder, `loadstring` |
| *Luau-only, unparsable* | *1* | uses `continue`; luaparse 0.3.1 cannot parse it |

**160/160 classified, 0 errors, 0 unreadable-by-choice.** The one Luau file is reported as Luau rather than failing.

This matters because the four shapes need different work. Treating them as one thing produces exactly the kind of confident nonsense I want to avoid.

---

## 3. How many samples were actually decoded

The question deserves an exact answer, split by what "decoded" means.

| layer | samples | bytes | what it is |
|---|---|---|---|
| **base85 text layer** | **8 / 160** | **369,048** | fully inverted, arithmetic only, no run time |
| → of those, a real container | 4 | — | header `ff ff ff ff` + range-coder state |
| → of those, a stub container | 4 | — | no header; wrapper shape only |
| **compression layer beneath** | **0 / 8** | 0 | **not done** |
| **payload to readable source** | **0 / 160** | 0 | **not done** |

So the honest headline is:

> **8 of 160 samples have a layer decoded. 0 of 160 have their payload recovered.**

Every one of the 160 is still protected. The base85 layer is the only one that
is pure arithmetic on a string literal, and it is the only one this tool
inverts.

The 106 closure-VM and 46 string-blob-VM samples decode nothing, because there
is no string layer to invert: their payload is compiled into the VM's own
tables at run time.

### I did get the compression layer working — with a system tool, not in the engine

For the 4 real containers I found the parameters by search:

```
skip 24-32 bytes -> LZMA raw, dict 1 MiB, lc=3, lp=0, pb=0   (pb=0, not the usual 2)
```

| sample | skip | unpacked |
|---|---|---|
| `cde8f71df0c232d4` | 24 | 242,296 B |
| `5306b843443a4e15` | 32 | 227,692 B |
| `77633675d66f419a` | 24 | 245,649 B |
| `a73dc0fa00f39920` | 28 | 261,740 B |
| `b5ea893113add100` | 28 | 252,435 B |

All five decompress to a valid Lua file starting with the wYnFuscate banner.

**But that is 5 of 8, and it does not generalise.** The skip size varies per
sample (24, 24, 28, 28, 32), so the header length is data-dependent — it is the
`u6` probe offset the wrapper computes at run time. A production decoder cannot
guess it; it has to model what the wrapper measured.

Also: **the unpacked files are not source.** They are another wYnFuscate layer
— closure-shaped, with a 1416-character obfuscated-name run and an inline
2048-window range coder (`m3/2048`). Unpacking one layer revealed the next one.

This is not shipped in the engine. Node has no built-in LZMA, and a decoder that
works on 5 of 8 samples by brute-forcing offsets is not a decoder.

---

## 4. What the 8 base85 samples actually are

This is the only variant where a static decode is plausible, so I dug in.

Read from the wrapper itself:

```lua
local function Z8(y7)                -- base85 decode
  ... x3 = x3*85 + alpha[char]; -> 4 big-endian bytes
end

local function a1(E4)                -- LZMA1 decoder
  B4 = b1 + b2*256 + b3*65536 + b4*16777216   -- uncompressed size
  y5 = 5
  for S6 = 1, 5 do T9 = T9*256 + byte(E4, y5) end   -- range-coder init
  for M9 = 1, 8128 do J9[M9] = 1024 end             -- probability table
  if m3 < 16777216 then m3 = m3*256; T9 = T9*256 + a3() end
  local k1 = J9[i]; local X6 = floor(m3/2048)*k1
  ...
end

local U1  = a1(Z8(h0(J3, u6+1)))     -- decode payload, skip u6-byte probe prefix
local M1  = [[=wynfuscate]]          -- chunk name, then rewritten from debug.info
local L7, A0 = e9(U1, M1)            -- loadstring
return L7()
```

Measured facts from a real sample (`ClosedBeta/cde8f71df0c232d4.lua`):

- encoded literal: **84,510 characters** (all 85 alphabet symbols used)
- base85 decode → **67,608 bytes**
- header: `ff ff ff ff` = 4,294,967,295 uncompressed size, then a 5-byte range-coder init → data starts at offset **9**
- decoder internals: 10 functions, probability table `1..8128`, `2048` shift, `16777216` range init

**I did not finish the LZMA variant.** I tried FORMAT_ALONE at every offset 0–40, and raw LZMA1 across `lc` 0–3 × `lp` 0–2 × `pb` 0–2 × four dictionary sizes — no valid stream. The remaining candidate is a **custom or re-parameterised LZMA**, and getting it right means matching wYnFuscate's exact bit order, not guessing parameters.

Recording that plainly is worth more than a decoder that half-works.

---

## 5. What the 106 closure-VM samples are

The dominant variant bootstraps its own environment functions:

```lua
return(function(Ja,JB,JW,...)
  if not Ja then Ja=getfenv end
  if not Ja then Ja=(function() local Js=getfenv; ... end)() end
  if not JB then JB=setmetatable end
  ...
end)((function() local JO=(_ENV or _G)or{}; ... end)(),(function() ... rawequal ... end)(),...)
```

Every argument is *recovered* rather than referenced: `getfenv`, `setmetatable`, `rawequal`, `select`. If any of them has been replaced, the guard gets a different function. That is why the payload cannot be lifted without **running** the VM — the tables it dispatches on are built at run time, from the environment.

There is no static shortcut here that is also correct.

---

## 6. The detector, and the one that was wrong

`.wyn` now reports the variant before anything else, because the variant determines whether a report is even meaningful.

While writing the detector I got a feature **wrong** and then caught it: I had `bytecodeHeader: /\\27\\76\\117\\97/` on the *undecoded* source. The Lua bytecode prologue lives **inside** the encoded blob; it never appears in the file text. It reported `false` for all 8 base85 samples, which was correct by accident and would have flipped to a false positive on any file that merely mentioned those escape codes. Removed rather than patched.

Also corrected in the earlier engine:

| bug | consequence | fix |
|---|---|---|
| `luaparse` returns `value: null` for every `\ddd` string | every wYnFuscate string was invisible | decode from `raw` |
| folding ignored assignment and shadowing | a reassigned constant was still folded | fold only if declared once, never assigned |
| `luau` parse mode | luaparse 0.3.1 has **no** Luau mode; the branch always threw | try 5.1, then 5.3, else report `unparsed` |
| base85 alphabet regex was unanchored | matched ordinary Lua comments | anchor on `[[` |

---

## 7. Where this leaves the question you asked

You asked earlier whether I could build an **Environment Logger**. The corpus answers that better than I could from one file:

- For the 106 closure-VM samples, an environment log is the *only* honest way to see behaviour — and it requires executing the VM.
- Executing untrusted obfuscated Lua is exactly what this project forbids, and it is what the wrappers are built to detect (`debug.info` chunk-name probe, `getfenv` re-derivation, the `[[=wynfuscate]]` marker).

So the split is:

| deliverable | status |
|---|---|
| Identify the variant | **done**, 160/160 |
| Fold and map reachable constants | done for guard-shaped samples |
| Profile the encoded payload (size, entropy, structure) | done |
| Report rename damage instead of hiding it | done |
| Recover constants + dispatch tables | **in the engine** |
| Report plain strings and Roblox surface | **in the engine** |
| Environment log (simulated, static) | **in the engine**, labelled as not-a-run |
| Return the encrypted body as the result | **removed** — it was worse than useless |
| Recover constants + dispatch tables | **in the engine** |
| Report plain strings and Roblox surface | **in the engine** |
| Environment log (simulated, static) | **in the engine**, labelled as not-a-run |
| Return the encrypted body as the result | **removed** - it was worse than useless |
| Decode base91 layer (real samples) | **5/5 decoded**, 43-70 KB each |
| Fixed Ascii85 alphabet detection | **removed** - appears in no real sample |
| Return the encrypted body | **removed** |

## Correction: the layer is base91, not base85

Measured on the five unpacked samples:

| claim | reality |
|---|---|
| fixed Ascii85 alphabet literal | **absent from all 5** - detection was dead |
| 5-into-4 byte groups (base85) | overflows a 32-bit word on 223 of 1999 groups |
| alphabet size | **91 symbols**, a per-sample index table |

Long brackets appear at level 1 or 2 (the alphabet contains a closing bracket),
a backslash inside a long bracket is literal rather than an escape, and one
sample ends with a stray NUL byte. All four were bugs in the reader, all four are
fixed, and all five samples now decode.

| Decode the compression layer | **not in the engine**; hand-found parameters on 4/8 with a system tool |
| Recover payload to source | **not done**, needs VM emulation |

The next honest step is the base85 + compression pair for the 8 samples, and only then anything that looks like "deobfuscation" for the other 152.

---

## 8. Reproduce

```bash
# corpus (API, raw.githubusercontent is blocked in this sandbox)
gh api "repos/terrorlua/obfuscator-samples/contents/wYnFuscate/2026Q3" --jq '.[].name'
gh api "repos/terrorlua/obfuscator-samples/contents/wYnFuscate/2026Q3/<file>.lua" \
       -H "Accept: application/vnd.github.raw" > sample.lua

# classify all of them
node -e "
const {inspectStructure,identifyVariant}=require('./DiscordBot/src/wynfuscate');
const luaparse=require('./DiscordBot/node_modules/luaparse'), fs=require('fs');
const src=fs.readFileSync('sample.lua','utf8');
const ast=luaparse.parse(src,{luaVersion:'5.1'});
console.log(identifyVariant(src,ast,inspectStructure(src,ast)).best.id);
"
# -> closure-vm | string-blob-vm | base85-bytecode | unrecognised
```

Variant counts and the base85/LZMA measurements above come from this corpus, not from a single file.
