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

## 3. What the 8 base85 samples actually are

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

## 4. What the 106 closure-VM samples are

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

## 5. The detector, and the one that was wrong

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

## 6. Where this leaves the question you asked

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
| Decode base85 layer | verified by hand, **not yet in the engine** |
| Decode the compression layer | **not done** — custom LZMA variant |
| Recover payload to source | **not done**, needs VM emulation |

The next honest step is the base85 + compression pair for the 8 samples, and only then anything that looks like "deobfuscation" for the other 152.

---

## 7. Reproduce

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
