-- SP Obfuscator v1.1 — anti-tamper layer, extracted verbatim from the sample.
--
-- This is the environment-isolation block from the protected file, unmodified
-- except for indentation. It is NOT a deobfuscation of the payload: the payload
-- is still encrypted (see sp-obfuscator-v11-anatomy.md §2).
--
-- Extracted names, resolved by hand from the XOR pairs in the source:
--   getfenv, setfenv
--
-- Behaviour, in plain words:
--   1. Capture getfenv(0) and getfenv(1) into `r` and `c`.
--   2. Build a whitelist table `y` of allowed globals.
--   3. Expose `getfenv` and `setfenv` through that table under their real names,
--      spelled with XOR'd byte pairs so the strings never appear in the file.
--   4. Wrap everything in a proxy whose __index falls through four layers:
--      whitelist -> getfenv(1) -> getfenv(0) -> _G.
--   5. Set __metatable = false so getmetatable() cannot reveal the proxy.
--   6. Bind ~45 entries by opaque index through a byte table `j`, using a
--      generator that is still not fully solved (see §4 of the anatomy notes).
--
-- The whitelist includes `buffer`, `vector` and `typeof`, which are Luau
-- globals, so the sample targets a Luau executor rather than Lua 5.1.

-- ---------------------------------------------------------------------------
-- Environment proxy
-- ---------------------------------------------------------------------------
U1 = function(U)
  local getfenv_, setfenv_, M = getfenv, setfenv, nil
  local r = (getfenv_ and pcall(getfenv_, 0) and getfenv_(0)) or nil
  local c = (getfenv_ and pcall(getfenv_, 1) and getfenv_(1)) or r or _G or {}

  local y = {
    string = string, bit32 = bit32, buffer = buffer, vector = vector,
    math = math, os = os, debug = debug, table = table,
    coroutine = coroutine, utf8 = utf8, type = type, typeof = typeof,
    pcall = pcall, xpcall = xpcall, ipairs = ipairs, pairs = pairs,
    tostring = tostring, tonumber = tonumber, error = error, assert = assert,
    select = select, next = next, rawget = rawget, rawset = rawset,
    rawequal = rawequal, setmetatable = setmetatable, getmetatable = getmetatable,

    -- "getfenv": the 7 characters are XOR pairs, so the string is never literal
    [string.char(
      bit32.bxor(204, 171),  -- 'g'
      bit32.bxor(187, 222),  -- 'e'
      bit32.bxor(101, 17),   -- 't'
      bit32.bxor(34, 68),    -- 'f'
      bit32.bxor(18, 119),   -- 'e'
      bit32.bxor(196, 170),  -- 'n'
      bit32.bxor(171, 221)   -- 'v'
    )] = y,

    -- "setfenv": identical tail, only the first byte differs (204 -> 216)
    [string.char(
      bit32.bxor(216, 171),  -- 's'
      bit32.bxor(187, 222),  -- 'e'
      bit32.bxor(101, 17),   -- 't'
      bit32.bxor(34, 68),    -- 'f'
      bit32.bxor(18, 119),   -- 'e'
      bit32.bxor(196, 170),  -- 'n'
      bit32.bxor(171, 221)   -- 'v'
    )] = setfenv_,

    newproxy = newproxy, unpack = unpack, _G = _G, shared = shared,
  }

  -- Four-layer fallback. __metatable = false makes getmetatable(env) return
  -- false, so a probe cannot tell this is a proxy.
  local r = setmetatable({}, {
    __index = function(i, g)
      local v = y[g]
      if v ~= nil then return v end
      v = c and c[g]
      if v ~= nil then return v end
      v = r and r[g]
      if v ~= nil then return v end
      return _G and _G[g]
    end,
    __metatable = false,
  })

  -- -------------------------------------------------------------------------
  -- Index-bound entries. Verbatim; the binding table below is not yet solved.
  -- -------------------------------------------------------------------------
  local j = {
    189, 175, 179, 173, 174, 200, 202, 161, 198, 211, 159, 254, 132, 172, 158,
    254, 243, 14, 70, 51, 229, 30, 179, 243, 199, 113, 226, 21, 154, 81, 43,
    196, 194, 192, 201, 29, 187, 214, 147, 103, 196, 226, 104, 18, 40, 127,
    250, 49, 21, 97, 214, 34, 6, 137, 212, 210, 84, 16, 178, 12, 185, 176,
    216, 180, 210, 16, 112, 9, 214, 57, 181, 83, 115, 51, 16, 230, 54, 231,
    161, 24, 48, 187, 125, 252, 42, 235, 0, 189, 7, 112, 89, 225, 204, 16,
    119, 145, 255, 124, 23, 223, 251, 148, 198, 46, 4, 162, 161, 197, 97, 64,
    60, 244, 84, 32, 25, 216, 77, 74, 22, 158, 153, 195, 254, 201, 232, 119,
    20, 98, 27, 205, 182, 191, 8, 251, 230, 254, 178, 2, 66, 178, 135, 157,
    214, 221, 100, 124, 204, 185, 105, 169, 68, 114, 60, 36, 164, 159, 24,
    211, 174, 69, 68, 54, 86, 169, 59, 72, 21, 223, 70, 93, 245, 145, 169, 7,
    143, 178, 143, 239, 98, 158, 137, 17, 104, 92, 220, 146, 53, 136, 248,
    253, 87, 36, 81, 142, 249, 77, 25, 185, 38, 187, 231, 195, 88, 122, 199,
    100, 41, 148, 181, 18, 250, 115, 163, 99, 116, 60, 120, 223, 228, 88, 81,
    144, 243, 22, 130, 243, 152, 95, 109, 218, 19, 160, 149, 29, 45, 86, 233,
    205, 190, 125, 199, 174, 163, 93, 203, 201, 154, 24, 26, 80, 117, 52, 105,
    254, 153, 241, 153, 88, 43, 76, 140, 104, 101, 128, 246, 64, 195, 50, 5,
    52, 103, 84, 240, 7, 53, 62, 218, 31, 197, 249, 193, 179, 29, 21, 138, 93,
    51, 196, 200, 190, 195, 1, 169, 213, 144, 110, 213, 224, 111, 23, 22, 143,
    250,
  }

  local z = string.char

  -- Name/entry generator. The popcount term is reproduced as written; see the
  -- anatomy notes for why its output is not printable at every offset.
  local y = function(r, g)
    local out = {}
    for f = 1, g do
      local idx = r + f - 1
      local a = (idx * idx * 37) % 256
      local ci = j[1 + ((idx - 1) % 16)]
      local acc = 0
      local lo, hi = a, ci
      local weight = 1
      while lo > 0 or hi > 0 do
        if lo % 2 ~= hi % 2 then acc = acc + weight end
        lo = (lo - lo % 2) / 2
        hi = (hi - hi % 2) / 2
        weight = weight * 2
      end
      out[f] = z((j[idx] - (129 + idx * 23 + acc)) % 256)
    end
    -- fold the byte list into one string
    local n = g
    while n > 1 do
      local w = 0
      for c = 1, n, 2 do
        w = w + 1
        if c + 1 <= n then out[w] = out[c] .. out[c + 1] else out[w] = out[c] end
      end
      n = w
    end
    return out[1] or z()
  end

  local W, i, c, zz, f, e, Q =
    r[y(17, 6)], r[y(23, 5)], r[y(28, 6)], r[y(34, 6)],
    r[y(40, 4)], r[y(44, 2)], r[y(46, 5)]
  local T = i[y(51, 4)]

  -- Binding helper: derives a slot id from the table itself, then stores.
  local state = 1081
  local bind = function(key1, value)
    local slot = (state * 61 + 15444) % 4294967296
    state = T(slot, j[1 + (slot % 16)])
    U[T(key1, state)] = value
  end

  -- 45 bound entries, verbatim
  bind(81166, i[y(169, 7)])
  bind(4969458, c[y(250, 10)])
  bind(303151874, c[y(260, 7)])
  bind(1312413403, r[y(71, 4)])
  bind(2747817996, M)
  bind(113189842, r[y(291, 2)])
  bind(2609629471, r[y(111, 7)])
  bind(273624229, r[y(75, 5)])
  bind(3806191127, i[y(297, 7)])
  bind(249440731, r[y(80, 6)])
  bind(2330998612, z[y(130, 6)])
  bind(457007750, Q)
  bind(2107685904, c[y(224, 8)])
  bind(4014804883, W[y(59, 4)])
  bind(89982248, c[y(232, 10)])
  bind(1193965779, r[y(279, 8)])
  bind(4112448071, i[y(146, 4)])
  bind(1751242126, W[y(271, 3)])
  bind(3746575193, W[y(63, 3)])
  bind(907833019, r[y(99, 12)])
  bind(3838220296, z[y(136, 3)])
  bind(2203220939, i[y(142, 4)])
  bind(1252507966, c[y(215, 6)])
  bind(3388556533, i[y(293, 4)])
  bind(543528450, r[y(118, 7)])
  bind(3090481661, e and e[y(125, 5)])
  bind(3835801378, i[y(139, 3)])
  bind(2055666415, i[y(162, 7)])
  bind(841610332, i[y(156, 6)])
  bind(4093601777, c[y(242, 8)])
  bind(601619766, c[y(198, 6)])
  bind(2339082471, i[y(176, 7)])
  bind(950121022, c[y(191, 7)])
  bind(2122821019, c[y(221, 3)])
  bind(643083037, c[y(267, 4)])
  bind(573376246, i[y(150, 6)])
  bind(616222783, f and f[y(66, 5)])
  bind(3229864876, W[y(274, 5)])
  bind(3748247860, c[y(183, 8)])
  bind(1009868009, r[y(287, 4)])
  bind(1472417361, W[y(55, 4)])
  bind(3918125543, r[y(86, 8)])
  bind(2782472054, c[y(204, 7)])
  bind(2227081874, r)
  bind(2708024435, r[y(94, 5)])
  bind(1980743576, c[y(211, 4)])

  return true, 4, 4238317016, 0, 0
end
