-- readable view of the executed path
-- removed: 16 state transition(s), 4 cleanup statement(s) and
--         1 binding(s) — the wrapper's bookkeeping: a transition picks the next
--         branch, a cleanup only clears what the wrapper set, a binding only
--         stores a function in a cell the legend already names, and none of
--         them computes a value used later in the path.
-- folded: 1 string(s) written as char codes, turned into the text they build;
--         1 name(s) restored from the assignment that gave them.
-- shuffles: 16 pure rotation(s) kept as comments — they move values between
--         cells and change none of them.
-- Everything else is the record itself: a code line here ran, in this order.

-- name: string_char = X[146]   (assigned string.char)

-- step 1: Q=14 T=472450 s=24 W=15118424
X[14] = getfenv();
X[159] = string;
E = function(C, A, bt)
  local bc = #bt;
  if bc == 0 then
    return '';
  end
  if bc < 3 then
    A = (A * C[2] + C[4]) % 16777216;
    local bl = ((A // 65536) + C[1]) * ((A // 256) + C[3]) * C[5] + A;
    local cM = ((bt[1] - bl) * C[6]) % 256;
    if bc == 1 then
      return string_char(cM);
    end
    A = A + bt[1] * C[7];
    A = (A * C[2] + C[4]) % 16777216;
    bl = ((A // 65536) + C[1]) * ((A // 256) + C[3]) * C[5] + A;
    return string_char(cM, ((bt[2] - bl) * C[6]) % 256);
  end
  local bF, bs, bl, cd, ci, ck, cb, cg, bD, bY, ch, cI, cf, bZ;
  local bm = bit32.bxor;
  local bf = (A + C[6]) % 16777216;
  local bv = bm(1220, bf);
  while true do
    if bm(bv, bf) == 1220 then
  -- shuffle: cg, cb, cd, bZ, ck, cf, ci = C[1], C[3], C[2], C[7], C[6], C[5], C[4];
      local aV = if bc < 1024 then bc else 1024;
      bF, bD = (if bc > 1024 then {} else nil), table.create(aV);
      bY, ch = string_char, unpack;
      for aA = 1, aV do
        local bE = bt[aA];
        A = (A * cd + ci) % 16777216;
        local ca = A // 256;
        local cl = A // 65536;
        bl = (cl + cg) * (ca + cb) * cf + A;
        bD[aA] = ((bE - bl) * ck) % 256;
        A = A + bE * bZ;
      end
      local bN = bY(ch(bD, 1, aV));
      if aV == bc then
        return bN;
      end
      bF[1] = bN;
      bs = aV + 1;
      bf = A;
      bv = bm(1224, bf);
    elseif bm(bv, bf) == 1226 then
      return table.concat(bF);
    elseif bm(bv, bf) == 1224 then
      local aV = bs + 1023;
      if aV > bc then
        aV = bc;
      end
      local cn = 1;
      for aA = bs, aV do
        local bE = bt[aA];
        A = (A * cd + ci) % 16777216;
        local ca = A // 256;
        local cl = A // 65536;
        bl = (cl + cg) * (ca + cb) * cf + A;
        bD[cn] = ((bE - bl) * ck) % 256;
        A = A + bE * bZ;
        cn = cn + 1;
      end
      cI = aV - bs + 1;
      local bN = bY(ch(bD, 1, cI));
      bF[#bF + 1] = bN;
      bs = aV + 1;
      bf = A;
      if bs > bc then
        bv = bm(1226, bf);
      else
        bv = bm(1224, bf);
      end
    end
  end
end;
k = function(C, A, bt)
  local bc = #bt;
  if bc == 0 then
    return '';
  end
  if not (bc > 2) then
    A = (A * C[2] + C[3] * C[2]) % 16777216;
    local bl = A + ((A // 65536) + C[7]) * ((A // 256) + C[5]) * C[1];
    local cM = (bt[1] * C[6] - bl) % 256;
    if bc == 1 then
      return string_char(cM);
    end
    A = A + bt[1] * C[4];
    A = (A * C[2] + C[3] * C[2]) % 16777216;
    bl = A + ((A // 65536) + C[7]) * ((A // 256) + C[5]) * C[1];
    return string_char(cM, (bt[2] * C[6] - bl) % 256);
  end
  local bF, bs, bl, cd, ci, ck, cb, cg, bD, bY, ch, cI, cf, bZ;
  local bm = bit32.bxor;
  local bf = (A + C[6]) % 16777216;
  local bv = bm(1228, bf);
  while true do
    if bm(bv, bf) == 1228 then
      cg, cb, cd, cf, ci, ck, bZ = C[7], C[5], C[2], C[1], C[3] * C[2], C[6], C[4];
      local aV = if bc < 2048 then bc else 2048;
      bF, bD = (if bc > 2048 then {} else nil), table.create(aV);
      bY, ch = string_char, unpack;
      for aA = 1, aV do
        local bE = bt[aA];
        A = (A * cd + ci) % 16777216;
        local ca = A // 256;
        local cl = A // 65536;
        bl = A + (cl + cg) * (ca + cb) * cf;
        bD[aA] = (bE * ck - bl) % 256;
        A = A + bE * bZ;
      end
      local bN = bY(ch(bD, 1, aV));
      if aV == bc then
        return bN;
      end
      bF[1] = bN;
      bs = aV + 1;
      bf = A;
      bv = bm(1036, bf);
    elseif bm(bv, bf) == 1036 then
      local aV = bs + 2047;
      if aV > bc then
        aV = bc;
      end
      local cn = 1;
      for aA = bs, aV do
        local bE = bt[aA];
        A = (A * cd + ci) % 16777216;
        local ca = A // 256;
        local cl = A // 65536;
        bl = A + (cl + cg) * (ca + cb) * cf;
        bD[cn] = (bE * ck - bl) % 256;
        A = A + bE * bZ;
        cn = cn + 1;
      end
      cI = aV - bs + 1;
      local bN = bY(ch(bD, 1, cI));
      bF[#bF + 1] = bN;
      bs = aV + 1;
      bf = A;
      if bs > bc then
        bv = bm(1245, bf);
      else
        bv = bm(1036, bf);
      end
    elseif bm(bv, bf) == 1245 then
      return table.concat(bF);
    end
  end
end;
ab = function(A, bt, C)
  local bc = #bt;
  if bc == 0 then
    return '';
  end
  if not (2 < bc) then
    A = (A * C[2] + -C[7]) % 16777216;
    local bl = A + ((A // 256) + C[3]) * ((A // 65536) + C[6]) * C[1];
    local cM = ((bt[1] + bl) * C[4]) % 256;
    if bc == 1 then
      return string_char(cM);
    end
    A = A + bt[1] * C[5];
    A = (A * C[2] + -C[7]) % 16777216;
    bl = A + ((A // 256) + C[3]) * ((A // 65536) + C[6]) * C[1];
    return string_char(cM, ((bt[2] + bl) * C[4]) % 256);
  end
  local bF, bs, bl, cd, ci, ck, cb, cg, bD, bY, ch, cI, cf, bZ;
  local bm = bit32.bxor;
  local bf = (A + C[4]) % 16777216;
  local bv = bm(1215, bf);
  while true do
    if bm(bv, bf) == 1015 then
      local aV = bs + 1023;
      if aV > bc then
        aV = bc;
      end
      local cn = 1;
      for aA = bs, aV do
        local bE = bt[aA];
        A = (A * cd + ci) % 16777216;
        local ca = A // 256;
        local cl = A // 65536;
        bl = A + (ca + cb) * (cl + cg) * cf;
        bD[cn] = ((bE + bl) * ck) % 256;
        A = A + bE * bZ;
        cn = cn + 1;
      end
      cI = aV - bs + 1;
      local bN = bY(ch(bD, 1, cI));
      bF[#bF + 1] = bN;
      bs = aV + 1;
      bf = A;
      if bs > bc then
        bv = bm(1085, bf);
      else
        bv = bm(1015, bf);
      end
    elseif bm(bv, bf) == 1085 then
      return table.concat(bF);
    elseif bm(bv, bf) == 1215 then
      cg, cf, ck, ci, bZ, cd, cb = C[6], C[1], C[4], -C[7], C[5], C[2], C[3];
      local aV = if bc < 1024 then bc else 1024;
      bF, bD = (if bc > 1024 then {} else nil), table.create(aV);
      bY, ch = string_char, unpack;
      for aA = 1, aV do
        local bE = bt[aA];
        A = (A * cd + ci) % 16777216;
        local ca = A // 256;
        local cl = A // 65536;
        bl = A + (ca + cb) * (cl + cg) * cf;
        bD[aA] = ((bE + bl) * ck) % 256;
        A = A + bE * bZ;
      end
      local bN = bY(ch(bD, 1, aV));
      if aV == bc then
        return bN;
      end
      bF[1] = bN;
      bs = aV + 1;
      bf = A;
      bv = bm(1015, bf);
    end
  end
end;
j = function(bt, A, C)
  local bc = #bt;
  if bc == 0 then
    return '';
  end
  if not (bc > 2) then
    A = (A * C[3] + -C[4] * C[3]) % 16777216;
    local bl = A + ((A // 65536) + C[5]) * (C[1] * ((A // 256) + C[7]));
    local cM = (bt[1] * C[2] + bl) % 256;
    if bc == 1 then
      return string_char(cM);
    end
    A = A + bt[1] * C[6];
    A = (A * C[3] + -C[4] * C[3]) % 16777216;
    bl = A + ((A // 65536) + C[5]) * (C[1] * ((A // 256) + C[7]));
    return string_char(cM, (bt[2] * C[2] + bl) % 256);
  end
  local bF, bs, bl, cd, ci, ck, cb, cg, bD, bY, ch, cI, cf, bZ;
  local bm = bit32.bxor;
  local bf = (A + C[2]) % 16777216;
  local bv = bm(1212, bf);
  while true do
    if bv == bm(1079, bf) then
      local aV = bs + 2047;
      if aV > bc then
        aV = bc;
      end
      local cn = 1;
      for aA = bs, aV do
        local bE = bt[aA];
        A = (A * cd + ci) % 16777216;
        local ca = A // 256;
        local cl = A // 65536;
        bl = A + (cl + cg) * (cf * (ca + cb));
        bD[cn] = (bE * ck + bl) % 256;
        A = A + bE * bZ;
        cn = cn + 1;
      end
      cI = aV - bs + 1;
      local bN = bY(ch(bD, 1, cI));
      bF[#bF + 1] = bN;
      bs = aV + 1;
      bf = A;
      if bs > bc then
        bv = bm(1058, bf);
      else
        bv = bm(1079, bf);
      end
    elseif bv == bm(1058, bf) then
      return table.concat(bF);
    elseif bv == bm(1212, bf) then
      cd, cf, ci, bZ, cg, cb, ck = C[3], C[1], -C[4] * C[3], C[6], C[5], C[7], C[2];
      local aV = if bc < 2048 then bc else 2048;
      bF, bD = (if bc > 2048 then {} else nil), table.create(aV);
      bY, ch = string_char, unpack;
      for aA = 1, aV do
        local bE = bt[aA];
        A = (A * cd + ci) % 16777216;
        local ca = A // 256;
        local cl = A // 65536;
        bl = A + (cl + cg) * (cf * (ca + cb));
        bD[aA] = (bE * ck + bl) % 256;
        A = A + bE * bZ;
      end
      local bN = bY(ch(bD, 1, aV));
      if aV == bc then
        return bN;
      end
      bF[1] = bN;
      bs = aV + 1;
      bf = A;
      bv = bm(1079, bf);
    end
  end
end;
  -- shuffle: d, h1, t = h1, t, d;
-- step 2: Q=14 T=472450 s=3 W=15118403
X[94] = "format";
X[230] = X[159][X[94]];
  -- shuffle: cell3, P1, b = h1, b, P1;
-- step 4: Q=15 T=695070 s=22 W=22242262
i1 = E(d, S, b);
fq = i1;
  -- shuffle: m, d, x = x, m, d;
-- step 5: Q=15 T=695070 s=20 W=22242260
-- [repeat_statement inside a branch was not entered by this pass]
-- step 7: Q=13 T=1330617 s=5 W=42579749
-- [while_statement inside a branch was not entered by this pass]
b = {155, 31, 60, 188, 95, 28, 221, 221};
cell1 = '';
x = {243, 2067093, 900173, 57427, 85, 59, 133};
w = 3262375;
  -- shuffle: cell3, S, a, P1, L, x, t = t, P1, f, S, x, L, cell3;
-- step 12: Q=14 T=1879588 s=15 W=60146831
b = E(P1, w, L);
eR = b;
  -- shuffle: L, d, t, S, h1 = h1, S, cell3, d, L;
-- step 14: Q=6 T=1487377 s=30 W=47596094
P1 = {241, 251193, 213, 107, 31027, 67, 2036469};
b = '';
L = 6661598;
S = {30, 148};
  -- shuffle: P1, t, cell2, S = t, P1, S, cell2;
-- step 15: Q=6 T=1487377 s=12 W=47596076
b = ab(L, cell2, t);
eW = b;
  -- shuffle: cell1, L, F, cell3, d = F, d, cell1, cell2, L;
-- step 16: Q=4 T=723738 s=29 W=23159645
t = {121, 55, 3767369, 1704597, 31, 34663, 145};
d = 5796714;
cell3 = {254, 248, 136, 54, 217};
f, w = w, d;
-- step 17: Q=4 T=723738 s=20 W=23159636
b = j(cell3, w, t);
dG = b;
  -- shuffle: P1, cell3, S, c, F, a = cell3, P1, c, S, a, F;
-- step 19: Q=0 T=915564 s=19 W=29298067
b = ab(w, cell3, t);
fS = b;
  -- shuffle: f, cell2, cell3, F, m, cell1 = F, f, cell1, cell2, h1, cell3;
-- step 20: Q=10 T=930192 s=3 W=29766147
cell1 = {71, 181, 164, 186, 15, 254, 57};
w = 6002029;
t = {149, 163, 3539345, 2603433, 27, 61825, 191};
  -- shuffle: S, c, m = c, m, S;
-- step 21: Q=10 T=930192 s=14 W=29766158
b = j(cell1, w, t);
fp = b;
  -- shuffle: x, i1, b = w, b, i1;
-- step 25: Q=8 T=345559 s=31 W=11057919
i1 = E(t, x, c);
bb = i1;
  -- shuffle: w, b, S = i1, S, b;
-- step 26: Q=9 T=1853383 s=27 W=59308283
x = 9653542;
t = {229, 57, 219309, 3141283, 119, 64667, 131};
c = {
  219, 168, 16, 255, 135, 69, 110, 244, 142, 136, 198, 229, 175, 106, 7, 209, 244, 20, 102, 221, 5, 148, 228, 44, 131, 204, 134, 210, 20,
  31, 190, 126, 178};
w = '';
  -- shuffle: i1, m, cell2 = f, cell2, m;
-- step 27: Q=9 T=1853383 s=15 W=59308271
w = j(c, x, t);
eA = w;
  -- shuffle: i1, cell1, w, L, m = m, L, i1, cell1, w;
-- step 31: Q=12 T=1810421 s=22 W=57933494
  -- shuffle: F, w, f, a, cell4, t, cell3, x, cell2, i1 = L, f, a, cell4, w, cell3, x, t, i1, cell2;
-- step 32: Q=5 T=318294 s=17 W=10185425
