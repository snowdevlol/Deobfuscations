-- Polsec / Fulcrum — clean Luau view
-- Every line below is a statement the run executed; the wrapper's record was
-- folded into it, not replaced by a guess:
--   48 comment(s) and trace label(s) removed
--   0 binding(s) removed and 2 constant cell(s) inlined at their reads
--   0 write(s) removed because nothing reads the cell and the value is a
--   literal or a global (a write with a call on the right is never removed)
--   2 live cell(s) renamed v<index>, 4 decoder(s) named decode_v<n>
--   decoders: E -> decode_v1, k -> decode_v2, ab -> decode_v3, j -> decode_v4
-- Cell indices are the wrapper's own; a name is a rename, never a claim about
-- what the value means.

v14 = getfenv()
local decode_v1 = function(C, A, bt)
  local bc = #bt
  if bc == 0 then
    return ''
  end
  if bc < 3 then
    A = (A * C[2] + C[4]) % 16777216
    local bl = ((A // 65536) + C[1]) * ((A // 256) + C[3]) * C[5] + A
    local cM = ((bt[1] - bl) * C[6]) % 256
    if bc == 1 then
      return string.char(cM)
    end
    A = A + bt[1] * C[7]
    A = (A * C[2] + C[4]) % 16777216
    bl = ((A // 65536) + C[1]) * ((A // 256) + C[3]) * C[5] + A
    return string.char(cM, ((bt[2] - bl) * C[6]) % 256)
  end
  local bF, bs, bl, cd, ci, ck, cb, cg, bD, bY, ch, cI, cf, bZ
  local bm = bit32.bit32.bxor
  local bf = (A + C[6]) % 16777216
  local bv = bm(1220, bf)
  while true do
    if bm(bv, bf) == 1220 then
      local aV = if bc < 1024 then bc else 1024
      bF, bD = (if bc > 1024 then {} else nil), table.create(aV)
      bY, ch = string.char, unpack
      for aA = 1, aV do
        local bE = bt[aA]
        A = (A * cd + ci) % 16777216
        local ca = A // 256
        local cl = A // 65536
        bl = (cl + cg) * (ca + cb) * cf + A
        bD[aA] = ((bE - bl) * ck) % 256
        A = A + bE * bZ
      end
      local bN = bY(ch(bD, 1, aV))
      if aV == bc then
        return bN
      end
      bF[1] = bN
      bs = aV + 1
      bf = A
      bv = bm(1224, bf)
    elseif bm(bv, bf) == 1226 then
      return table.concat(bF)
    elseif bm(bv, bf) == 1224 then
      local aV = bs + 1023
      if aV > bc then
        aV = bc
      end
      local cn = 1
      for aA = bs, aV do
        local bE = bt[aA]
        A = (A * cd + ci) % 16777216
        local ca = A // 256
        local cl = A // 65536
        bl = (cl + cg) * (ca + cb) * cf + A
        bD[cn] = ((bE - bl) * ck) % 256
        A = A + bE * bZ
        cn = cn + 1
      end
      cI = aV - bs + 1
      local bN = bY(ch(bD, 1, cI))
      bF[#bF + 1] = bN
      bs = aV + 1
      bf = A
      if bs > bc then
        bv = bm(1226, bf)
      else
        bv = bm(1224, bf)
      end
    end
  end
end
local decode_v2 = function(C, A, bt)
  local bc = #bt
  if bc == 0 then
    return ''
  end
  if not (bc > 2) then
    A = (A * C[2] + C[3] * C[2]) % 16777216
    local bl = A + ((A // 65536) + C[7]) * ((A // 256) + C[5]) * C[1]
    local cM = (bt[1] * C[6] - bl) % 256
    if bc == 1 then
      return string.char(cM)
    end
    A = A + bt[1] * C[4]
    A = (A * C[2] + C[3] * C[2]) % 16777216
    bl = A + ((A // 65536) + C[7]) * ((A // 256) + C[5]) * C[1]
    return string.char(cM, (bt[2] * C[6] - bl) % 256)
  end
  local bF, bs, bl, cd, ci, ck, cb, cg, bD, bY, ch, cI, cf, bZ
  local bm = bit32.bit32.bxor
  local bf = (A + C[6]) % 16777216
  local bv = bm(1228, bf)
  while true do
    if bm(bv, bf) == 1228 then
      cg, cb, cd, cf, ci, ck, bZ = C[7], C[5], C[2], C[1], C[3] * C[2], C[6], C[4]
      local aV = if bc < 2048 then bc else 2048
      bF, bD = (if bc > 2048 then {} else nil), table.create(aV)
      bY, ch = string.char, unpack
      for aA = 1, aV do
        local bE = bt[aA]
        A = (A * cd + ci) % 16777216
        local ca = A // 256
        local cl = A // 65536
        bl = A + (cl + cg) * (ca + cb) * cf
        bD[aA] = (bE * ck - bl) % 256
        A = A + bE * bZ
      end
      local bN = bY(ch(bD, 1, aV))
      if aV == bc then
        return bN
      end
      bF[1] = bN
      bs = aV + 1
      bf = A
      bv = bm(1036, bf)
    elseif bm(bv, bf) == 1036 then
      local aV = bs + 2047
      if aV > bc then
        aV = bc
      end
      local cn = 1
      for aA = bs, aV do
        local bE = bt[aA]
        A = (A * cd + ci) % 16777216
        local ca = A // 256
        local cl = A // 65536
        bl = A + (cl + cg) * (ca + cb) * cf
        bD[cn] = (bE * ck - bl) % 256
        A = A + bE * bZ
        cn = cn + 1
      end
      cI = aV - bs + 1
      local bN = bY(ch(bD, 1, cI))
      bF[#bF + 1] = bN
      bs = aV + 1
      bf = A
      if bs > bc then
        bv = bm(1245, bf)
      else
        bv = bm(1036, bf)
      end
    elseif bm(bv, bf) == 1245 then
      return table.concat(bF)
    end
  end
end
local decode_v3 = function(A, bt, C)
  local bc = #bt
  if bc == 0 then
    return ''
  end
  if not (2 < bc) then
    A = (A * C[2] + -C[7]) % 16777216
    local bl = A + ((A // 256) + C[3]) * ((A // 65536) + C[6]) * C[1]
    local cM = ((bt[1] + bl) * C[4]) % 256
    if bc == 1 then
      return string.char(cM)
    end
    A = A + bt[1] * C[5]
    A = (A * C[2] + -C[7]) % 16777216
    bl = A + ((A // 256) + C[3]) * ((A // 65536) + C[6]) * C[1]
    return string.char(cM, ((bt[2] + bl) * C[4]) % 256)
  end
  local bF, bs, bl, cd, ci, ck, cb, cg, bD, bY, ch, cI, cf, bZ
  local bm = bit32.bit32.bxor
  local bf = (A + C[4]) % 16777216
  local bv = bm(1215, bf)
  while true do
    if bm(bv, bf) == 1015 then
      local aV = bs + 1023
      if aV > bc then
        aV = bc
      end
      local cn = 1
      for aA = bs, aV do
        local bE = bt[aA]
        A = (A * cd + ci) % 16777216
        local ca = A // 256
        local cl = A // 65536
        bl = A + (ca + cb) * (cl + cg) * cf
        bD[cn] = ((bE + bl) * ck) % 256
        A = A + bE * bZ
        cn = cn + 1
      end
      cI = aV - bs + 1
      local bN = bY(ch(bD, 1, cI))
      bF[#bF + 1] = bN
      bs = aV + 1
      bf = A
      if bs > bc then
        bv = bm(1085, bf)
      else
        bv = bm(1015, bf)
      end
    elseif bm(bv, bf) == 1085 then
      return table.concat(bF)
    elseif bm(bv, bf) == 1215 then
      cg, cf, ck, ci, bZ, cd, cb = C[6], C[1], C[4], -C[7], C[5], C[2], C[3]
      local aV = if bc < 1024 then bc else 1024
      bF, bD = (if bc > 1024 then {} else nil), table.create(aV)
      bY, ch = string.char, unpack
      for aA = 1, aV do
        local bE = bt[aA]
        A = (A * cd + ci) % 16777216
        local ca = A // 256
        local cl = A // 65536
        bl = A + (ca + cb) * (cl + cg) * cf
        bD[aA] = ((bE + bl) * ck) % 256
        A = A + bE * bZ
      end
      local bN = bY(ch(bD, 1, aV))
      if aV == bc then
        return bN
      end
      bF[1] = bN
      bs = aV + 1
      bf = A
      bv = bm(1015, bf)
    end
  end
end
local decode_v4 = function(bt, A, C)
  local bc = #bt
  if bc == 0 then
    return ''
  end
  if not (bc > 2) then
    A = (A * C[3] + -C[4] * C[3]) % 16777216
    local bl = A + ((A // 65536) + C[5]) * (C[1] * ((A // 256) + C[7]))
    local cM = (bt[1] * C[2] + bl) % 256
    if bc == 1 then
      return string.char(cM)
    end
    A = A + bt[1] * C[6]
    A = (A * C[3] + -C[4] * C[3]) % 16777216
    bl = A + ((A // 65536) + C[5]) * (C[1] * ((A // 256) + C[7]))
    return string.char(cM, (bt[2] * C[2] + bl) % 256)
  end
  local bF, bs, bl, cd, ci, ck, cb, cg, bD, bY, ch, cI, cf, bZ
  local bm = bit32.bit32.bxor
  local bf = (A + C[2]) % 16777216
  local bv = bm(1212, bf)
  while true do
    if bv == bm(1079, bf) then
      local aV = bs + 2047
      if aV > bc then
        aV = bc
      end
      local cn = 1
      for aA = bs, aV do
        local bE = bt[aA]
        A = (A * cd + ci) % 16777216
        local ca = A // 256
        local cl = A // 65536
        bl = A + (cl + cg) * (cf * (ca + cb))
        bD[cn] = (bE * ck + bl) % 256
        A = A + bE * bZ
        cn = cn + 1
      end
      cI = aV - bs + 1
      local bN = bY(ch(bD, 1, cI))
      bF[#bF + 1] = bN
      bs = aV + 1
      bf = A
      if bs > bc then
        bv = bm(1058, bf)
      else
        bv = bm(1079, bf)
      end
    elseif bv == bm(1058, bf) then
      return table.concat(bF)
    elseif bv == bm(1212, bf) then
      cd, cf, ci, bZ, cg, cb, ck = C[3], C[1], -C[4] * C[3], C[6], C[5], C[7], C[2]
      local aV = if bc < 2048 then bc else 2048
      bF, bD = (if bc > 2048 then {} else nil), table.create(aV)
      bY, ch = string.char, unpack
      for aA = 1, aV do
        local bE = bt[aA]
        A = (A * cd + ci) % 16777216
        local ca = A // 256
        local cl = A // 65536
        bl = A + (cl + cg) * (cf * (ca + cb))
        bD[aA] = (bE * ck + bl) % 256
        A = A + bE * bZ
      end
      local bN = bY(ch(bD, 1, aV))
      if aV == bc then
        return bN
      end
      bF[1] = bN
      bs = aV + 1
      bf = A
      bv = bm(1079, bf)
    end
  end
end
v230 = string["format"]
i1 = decode_v1(d, S, b)
fq = i1
b = {155, 31, 60, 188, 95, 28, 221, 221}
cell1 = ''
x = {243, 2067093, 900173, 57427, 85, 59, 133}
w = 3262375
b = decode_v1(P1, w, L)
eR = b
P1 = {241, 251193, 213, 107, 31027, 67, 2036469}
b = ''
L = 6661598
S = {30, 148}
b = decode_v3(L, cell2, t)
eW = b
t = {121, 55, 3767369, 1704597, 31, 34663, 145}
d = 5796714
cell3 = {254, 248, 136, 54, 217}
f, w = w, d
b = decode_v4(cell3, w, t)
dG = b
b = decode_v3(w, cell3, t)
fS = b
cell1 = {71, 181, 164, 186, 15, 254, 57}
w = 6002029
t = {149, 163, 3539345, 2603433, 27, 61825, 191}
b = decode_v4(cell1, w, t)
fp = b
i1 = decode_v1(t, x, c)
bb = i1
x = 9653542
t = {229, 57, 219309, 3141283, 119, 64667, 131}
c = {
  219, 168, 16, 255, 135, 69, 110, 244, 142, 136, 198, 229, 175, 106, 7, 209, 244, 20, 102, 221, 5, 148, 228, 44, 131, 204, 134, 210, 20,
  31, 190, 126, 178}
w = ''
w = decode_v4(c, x, t)
eA = w
