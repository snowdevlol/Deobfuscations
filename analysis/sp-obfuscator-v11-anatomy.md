# SP Obfuscator v1.1 — static anatomy

Input: `try ts-2.txt`, 408,898 bytes, 137 lines, banner
`-- This file was protected using SP Obfuscator v1.1 [https://sphub.lol/obfuscator]`.
The input was parsed and measured; it was **never executed**.

---

## 1. Layout

| element | measurement |
|---|---|
| line 1 | banner |
| line 3 | `local a,z,M,...=4294967296,16777216,...` — 17 typed constants |
| line 3 onward | one `return(function(...)` VM body |
| long-bracket literals | **34**, all at level 2 (`[==[ ... ]==]`) |
| block sizes | 33 blocks × 3,480 chars, 1 block × 1,080 chars |
| alphabet | **85 symbols**, identical in all 33 blocks |
| decoded | **91,872 bytes** of 7.93-bit entropy data |

Constants declared up front are the usual 32-bit mixing set: FNV offset
`2166136261`, FNV prime `16777619`, Knuth `2654435769`, `1664525`,
`1013904223`, `3266489909`, plus `65536` and `16777216`.

## 2. The payload layer is base85, but with a self-modifying alphabet

The literal characters decode with a 5-into-4 group, but the naive decode
produces high-entropy noise with no Lua header, so the alphabet is **not**
`sorted(chars)`.

Read from the wrapper itself:

```lua
local c,W = {}, 0
for y = 33,126 do
  if y ~= 34 and y ~= 39 and y ~= 91 and y ~= 92 and y ~= 93 and W < 85 then
    W = W + 1
    c[W] = y                       -- 85 allowed byte values
  end
end
```

so the alphabet is the printable range minus `" ' [ \ ]` — 85 values, matching
the measured symbol count exactly.

The table is then **shuffled from a seeded PRNG**:

```lua
for g = W,2,-1 do
  i = y(i, r(k(i,13),536870911)); i = y(i, j(i,13)); i = y(i, r(k(i,14),536870911))
  local y = (i % g) + 1
  c[g], c[y] = c[y], c[g]
end
```

and the swap order **keeps changing while the stream is decoded**:

```lua
if W > 0 and (W % 16) == 0 then
  local y = 1 + ((g + T + u) % 85)
  local g = 1 + ((D + C) % 85)
  c[y], c[g] = c[g], c[y]
  i[r], i[W] = g - 1, y - 1
end
```

`i` is the character→digit reverse map, patched in step with `c`. So after every
16 output bytes the alphabet mutates, and the mutation depends on the running
64-bit state `D` (not `% 2^32`). Each group also mixes a keystream byte:

```lua
T = (T*173 + 243 + (c[1 + (T % 85)] or 0)) % 256
c = (r + D + g + (T % 8) * 2^29) % 2^32
```

To invert this statically you need the four starting values `(P, n, N, X)` of
that 64-bit state. They are produced by a chain of hashes over the call
arguments, inside the same VM:

```lua
local c = (c and v and r and i) and 0 or 1511506905
local i = Y(y(Y(y(P or 0, B(n or 0,7)), u), B(N or 0,13), X or 0), C)
local D = y(s, i, c)
```

**I did not recover `(P, n, N, X)`.** Recovering them means following the VM's
register file by hand. That is stated here rather than pretended away.

## 3. The VM

- 140 registers, addressed as `r[0]`…`r[139]` throughout.
- `g[79]`, `g[118]`, `g[4]`, `g[28]`, `g[39]`, `g[89]`, `g[46]`, `g[66]`,
  `g[87]`, `g[78]`, `g[19]`, `g[32]`, `g[25]`, `g[27]`, `g[91]` are the
  primitives it pulls out of its own environment at startup (`string.byte`,
  `string.char`, `bit32` operations, `math.floor`, …), then it drops them.
- Opcode dispatch is indirect: a large switch function is stored under a table
  key (`g.MW`), and the table also carries `g.cY`, `g.Xf`, `g.jd`, `g.k3`.
  A teardown function nils all of them before the real work starts, so the
  entry points exist only during the first frames.
- Several numeric constants are computed at run time rather than written down,
  which is why static constant folding finds few literal opcodes.

## 4. Anti-tamper — extracted

This block sits in the same function as the decoder and rebuilds an isolated
environment. Reproduced verbatim in
`analysis/sp-obfuscator-v11-antitamper.lua`.

Two details worth pointing at:

**The two critical names are obfuscated with XOR pairs.** The source contains

```lua
[string.char(bit32.bxor(204,171), bit32.bxor(187,222), bit32.bxor(101,17),
             bit32.bxor(34,68),  bit32.bxor(18,119), bit32.bxor(196,170),
             bit32.bxor(171,221))] = y
[string.char(bit32.bxor(216,171), bit32.bxor(187,222), bit32.bxor(101,17),
             bit32.bxor(34,68),  bit32.bxor(18,119), bit32.bxor(196,170),
             bit32.bxor(171,221))] = g
```

which decode to `"getfenv"` and `"setfenv"`. Both were solved by evaluation:
`204^171='g'`, `187^222='e'`, … and the same six trailing pairs (`e t f e n v`)
confirm it — only the first character differs between the two names.

**It builds a proxy environment with a false metatable.**

```lua
local r = setmetatable({}, {
  __index = function(i, g)
    local y = y[g]; if y ~= nil then return y end
    y = c and c[g]; if y ~= nil then return y end
    y = r and r[g]; if y ~= nil then return y end
    return _G and _G[g]
  end,
  __metatable = false,
})
```

`__metatable = false` makes `getmetatable(env)` return `false`, so a caller
cannot tell a proxy from a plain table. Lookups fall through four layers: the
captured whitelist, `getfenv(1)`, `getfenv(0)`, then `_G`.

The whitelist itself (before the two XOR names) is read straight from the file:
`string bit32 buffer vector math os debug table coroutine utf8 type typeof pcall
xpcall ipairs pairs tostring tonumber error assert select next rawget rawset
rawequal setmetatable getmetatable newproxy unpack _G shared`.

Note `buffer`, `vector` and `typeof` — these are **Luau** globals, so the sample
targets a Luau executor, not plain Lua 5.1.

**A second, heavier anti-tamper layer exists** in the same function: a 303-entry
byte table plus a generator

```lua
local y = function(r,g)
  for f = 1,g do
    local g = r+f-1
    local a = (g*g*37) % 256
    local c = j[1 + ((g-1) % 16)]
    local i = <popcount of a XOR c>
    y[f] = z((j[g] - (129 + g*23 + i)) % 256)
  end
  ...
end
```

which is used to bind ~45 environment entries by index (`g(81166, i[y(169,7)])`,
`g(4969458, c[y(250,10)])`, …). **That indirection table is not yet solved** —
the obvious reading of the popcount term yields non-printable bytes at every
offset, so either a transform I have not identified is applied first, or the
table is not a name list at all. Recording it as unsolved.

## 5. What the existing tooling says (static paths only)

| tool | result |
|---|---|
| `.detect` | `unknown` — no SP Obfuscator family is registered |
| `.wyn` | not applicable (banner is SP, not wYnFuscate) |
| `.dump` (simulated env) | `attempt to index a nil value (local 'z')` at line 64; 355 loops instrumented, 0 strings recovered |

The `.dump` failure is expected: the VM's primitive table is only populated in
the first frames, and the isolated environment this project provides does not
satisfy whatever `z` refers to at that point.

## 6. Honest summary

| asked for | status |
|---|---|
| decrypt the attached file | **no** — the payload alphabet is keyed by VM state I have not recovered |
| upload a clean, runnable source | **no** — nothing was decrypted, so there is nothing to upload |
| extract anti-tamper | **yes** — §4, verbatim in the `.lua` beside this file |

The two failed items are not "in progress"; they are blocked on recovering a
64-bit seed from a 140-register VM. That is a multi-day reverse-engineering task,
not something to claim in a commit message.
