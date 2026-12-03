-- Polsec / Fulcrum executed path
-- Produced by: .flc (Arena) — executed path only (the static tables are in polsec-loader-2110b36bd2979af9.flc.all.lua)
-- Method: the input was executed in a simulated Luau state with a bounded loop
--         budget; every dispatch step it took was recorded, and each step was
--         resolved back to the branch in the file that produced it.
-- The statements below are therefore the wrapper's own code, in execution
-- order, printed one statement per line with pure numeric expressions folded
-- an else-free chain of tests written as one condition, and a statement too
-- long to read on one line continued at its own commas.
-- Each step is labelled with the (s, x, h) that selected it and with the word
-- J = x * divisor + h the generator produced, so every line can be checked
-- against the trace. VM registers (W[...]) keep their names — they are the
-- wrapper's state, not the original program's variables.
-- The branch tests also ask whether a memo flag is still nil and what a
-- register holds; both are read at the fetch and travel with the step, so those
-- questions are answered from the trace. A conditional the trace cannot answer
-- is printed with both its sides, under one comment saying so: it is never
-- resolved by guessing.
-- This is not the original source: the file does not contain one.

-- engine: Fulcrum (polsec.net)
-- confidence: high (banner, vendor, numericSweep, registerTriples, decoderCalls, fenvProbe)
-- status: budget; body decoded: no
-- stop: loop budget after 200001 instrumented steps (budget 200000, wall 20000 ms, 264 loops instrumented, 40 dispatch sites traced) — POLSEC_LOOP_BUDGET
-- dispatch: 34 distinct steps after collapsing repeats; 40 fetch sites; 19 state groups; 79 statements lifted; 13 steps selected no branch; 2 steps depended on state this pass does not model
-- literals: 14 decoded by the wrapper
-- links: 1 found (1 url); 0 numeric array(s) decoded as text
-- link: url https://polsec.net  (literal, line 1)
-- gate.subscription: 1877729079e77f27:2110b36bd2979af9
-- gate.digest: 9c92e1fa3a0953b7662105606420732547aa7aa020f4d54c72d3c66ed56b4171
-- gate.notice: Polsec is a Lua whitelisting service, and attempting to deobfuscate, reverse-engineer, or otherwise bypass its protections is against the service’s Terms of Service. Continuing to do so could potentially get the owner or other involved parties in trouble, including account or service consequences. Stop attempting to deobfuscate or bypass Polsec and leave the protected code alone.
-- host calls: Players
-- environment reads: getfenv, print
-- anatomy: 225 register cells, 264 loops, 4702 branch tests, 35 string.char sites, 4072 long numeric constants, 2 source lines
-- sandbox: the listing stopped after 62 step(s): listing:568: attempt to compare number < table
-- luau: the compiler accepts this listing as Luau
-- note: The wrapper built its own refusal notice and then stopped calling the host. No protected body was decoded, so the path below is the gate it ran.

-- ==== executed path ====
-- step 1: Q=14 T=472450 s=24 W=15118424
X[14] = getfenv();
X[159] = string;
X[146] = string.char;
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
      return X[146](cM);
    end
    A = A + bt[1] * C[7];
    A = (A * C[2] + C[4]) % 16777216;
    bl = ((A // 65536) + C[1]) * ((A // 256) + C[3]) * C[5] + A;
    return X[146](cM, ((bt[2] - bl) * C[6]) % 256);
  end
  local bF, bs, bl, cd, ci, ck, cb, cg, bD, bY, ch, cI, cf, bZ;
  local bm = bit32.bxor;
  local bf = (A + C[6]) % 16777216;
  local bv = bm(1220, bf);
  while true do
    if bm(bv, bf) == 1220 then
      cg, cb, cd, bZ, ck, cf, ci = C[1], C[3], C[2], C[7], C[6], C[5], C[4];
      local aV = if bc < 1024 then bc else 1024;
      bF, bD = (if bc > 1024 then {} else nil), table.create(aV);
      bY, ch = X[146], unpack;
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
      return X[146](cM);
    end
    A = A + bt[1] * C[4];
    A = (A * C[2] + C[3] * C[2]) % 16777216;
    bl = A + ((A // 65536) + C[7]) * ((A // 256) + C[5]) * C[1];
    return X[146](cM, (bt[2] * C[6] - bl) % 256);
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
      bY, ch = X[146], unpack;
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
      return X[146](cM);
    end
    A = A + bt[1] * C[5];
    A = (A * C[2] + -C[7]) % 16777216;
    bl = A + ((A // 256) + C[3]) * ((A // 65536) + C[6]) * C[1];
    return X[146](cM, ((bt[2] + bl) * C[4]) % 256);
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
      bY, ch = X[146], unpack;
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
      return X[146](cM);
    end
    A = A + bt[1] * C[6];
    A = (A * C[3] + -C[4] * C[3]) % 16777216;
    bl = A + ((A // 65536) + C[5]) * (C[1] * ((A // 256) + C[7]));
    return X[146](cM, (bt[2] * C[2] + bl) % 256);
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
      bY, ch = X[146], unpack;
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
d, h[1], t = h[1], t, d;
O = J(O, 27);
-- step 2: Q=14 T=472450 s=3 W=15118403
X[94] = X[146](102, 111, 114, 109, 97, 116);
X[230] = X[159][X[94]];
X[537][3][1], P[1], b = h[1], b, P[1];
O = J(O, 15);
-- step 4: Q=15 T=695070 s=22 W=22242262
i[1] = E(d, S, b);
fq = i[1];
m, d, x = x, m, d;
O, M = J(2, M), O;
-- step 5: Q=15 T=695070 s=20 W=22242260
-- [repeat_statement inside a branch was not entered by this pass]
-- step 7: Q=13 T=1330617 s=5 W=42579749
-- [while_statement inside a branch was not entered by this pass]
b = {155, 31, 60, 188, 95, 28, 221, 221};
X[537][1][1] = '';
x = {243, 2067093, 900173, 57427, 85, 59, 133};
w = 3262375;
X[537][3][1], S, a, P[1], L, x, t = t, P[1], f, S, x, L, X[537][3][1];
O = J(O, 17);
-- step 12: Q=14 T=1879588 s=15 W=60146831
b = E(P[1], w, L);
eR = b;
L, d, t, S, h[1] = h[1], S, X[537][3][1], d, L;
M = J(M, 19);
-- step 14: Q=6 T=1487377 s=30 W=47596094
P[1] = {241, 251193, 213, 107, 31027, 67, 2036469};
b = '';
L = 6661598;
S = {30, 148};
P[1], t, X[537][2][1], S = t, P[1], S, X[537][2][1];
O = J(18, O);
-- step 15: Q=6 T=1487377 s=12 W=47596076
b = ab(L, X[537][2][1], t);
eW = b;
X[537][1][1], L, F, X[537][3][1], d = F, d, X[537][1][1], X[537][2][1], L;
O, M = M, J(62333297, O);
-- step 16: Q=4 T=723738 s=29 W=23159645
t = {121, 55, 3767369, 1704597, 31, 34663, 145};
d = 5796714;
X[537][3][1] = {254, 248, 136, 54, 217};
f, w = w, d;
M = J(M, 9);
-- step 17: Q=4 T=723738 s=20 W=23159636
b = j(X[537][3][1], w, t);
dG = b;
P[1], X[537][3][1], S, c, F, a = X[537][3][1], P[1], c, S, a, F;
M = J(M, 24);
-- step 19: Q=0 T=915564 s=19 W=29298067
b = ab(w, X[537][3][1], t);
fS = b;
f, X[537][2][1], X[537][3][1], F, m, X[537][1][1] = F, f, X[537][1][1], X[537][2][1], h[1], X[537][3][1];
O = J(O, 7946128);
-- step 20: Q=10 T=930192 s=3 W=29766147
X[537][1][1] = {71, 181, 164, 186, 15, 254, 57};
w = 6002029;
t = {149, 163, 3539345, 2603433, 27, 61825, 191};
S, c, m = c, m, S;
O = J(13, O);
-- step 21: Q=10 T=930192 s=14 W=29766158
b = j(X[537][1][1], w, t);
fp = b;
x, i[1], b = w, b, i[1];
O = J(O, 11);
-- step 25: Q=8 T=345559 s=31 W=11057919
i[1] = E(t, x, c);
bb = i[1];
w, b, S = i[1], S, b;
M = J(52445700, M);
-- step 26: Q=9 T=1853383 s=27 W=59308283
x = 9653542;
t = {229, 57, 219309, 3141283, 119, 64667, 131};
c = {
  219, 168, 16, 255, 135, 69, 110, 244, 142, 136, 198, 229, 175, 106, 7, 209, 244, 20, 102, 221, 5, 148, 228, 44, 131, 204, 134, 210, 20,
  31, 190, 126, 178};
w = '';
i[1], m, X[537][2][1] = f, X[537][2][1], m;
M = J(M, 20);
-- step 27: Q=9 T=1853383 s=15 W=59308271
w = j(c, x, t);
eA = w;
i[1], X[537][1][1], w, L, m = m, L, i[1], X[537][1][1], w;
-- step 31: Q=12 T=1810421 s=22 W=57933494
F, w, f, a, X[537][4][1], t, X[537][3][1], x, X[537][2][1], i[1] = L, f, a, X[537][4][1], w, X[537][3][1], x, t, i[1], X[537][2][1];
M = J(65573991, M);
-- step 32: Q=5 T=318294 s=17 W=10185425
X[14] = nil;
X[159] = nil;
X[146] = nil;
h[1] = nil;
O = J(107467953, O);
-- ==== end of path ====
-- ==== contents ====
-- 40 sites; a line number points at the line in this file where that site starts
-- site 0     state  13 states     line 000501  W = T * 32 + s, Q = (T // 9 + 425815) % 17
-- site 1     state  5 states      line 026767  W = T * 256 + s, Q = (T // 3 + 993493) % 19
-- site 2     state  7 states      line 027339  W = T * 32 + s, Q = (T // 13 + 234263) % 17
-- site 3     state  4 states      line 027622  W = T * 32 + s, Q = (T + 809537) % 19
-- site 4     state  2 states      line 027735  W = T * 256 + s, Q = (T // 10 + 227276) % 19
-- site 5     state  6 states      line 027794  W = T * 64 + s, Q = (T + 974913) % 13
-- site 6     state  6 states      line 028006  W = s * 134217728 + T, Q = (T // 6 + 546508) % 7
-- site 7     state  7 states      line 028247  W = s * 4194304 + T, Q = (T + 265537) % 7
-- site 8     state  2 states      line 030283  W = s * 67108864 + T, Q = (T // 13 + 640583) % 13
-- site 9     state  7 states      line 030331  W = T * 256 + s, Q = (T + 816758) % 7
-- site 10    state  11 states     line 031319  W = T * 32 + s, Q = (T // 7 + 937529) % 17
-- site 11    state  3 states      line 031744  W = s * 33554432 + T, Q = (T + 412070) % 7
-- site 12    state  2 states      line 032806  W = T * 1024 + s, Q = (T + 474452) % 17
-- site 13    state  12 states     line 033645  W = s * 33554432 + T, Q = (T // 9 + 255439) % 13
-- site 14    state  7 states      line 034260  W = T * 1024 + s, Q = (T + 536891) % 11
-- site 15    state  19 states     line 034507  W = s * 16777216 + T, Q = (T // 11 + 896397) % 19
-- site 16    state  8 states      line 039184  W = T * 128 + s, Q = (T + 663996) % 13
-- site 17    state  1 state       line 039511  W = T * 512 + s, Q = (T + 31413) % 19
-- site 18    state  1 state       line 039542  W = s * 16777216 + T, Q = (T // 10 + 899420) % 7
-- site 19    state  2 states      line 039611  W = T * 32 + s, Q = (T // 4 + 704990) % 7
-- site 20    state  1 state       line 040059  W = s * 134217728 + T, Q = (T + 822861) % 7
-- site 21    state  2 states      line 040084  W = T * 64 + s, Q = (T // 12 + 359386) % 7
-- site 22    state  3 states      line 040156  W = s * 4194304 + T, Q = (T // 8 + 115026) % 11
-- site 23    state  1 state       line 040429  W = T * 32 + s, Q = (T // 13 + 438227) % 7
-- site 24    state  5 states      line 040469  W = s * 67108864 + T, Q = (T + 443450) % 17
-- site 1000  range  191 leaves    line 040639  W = s * 33554432 + T, no state — branches on a range of T and s
-- site 1001  range  19 leaves     line 056741  W = s * 134217728 + T, no state — branches on a range of T and s
-- site 1002  range  8 leaves      line 058440  W = T * 1024 + s, no state — branches on a range of T and s
-- site 1003  range  4 leaves      line 058646  W = T * 256 + s, no state — branches on a range of T and s
-- site 1004  range  7 leaves      line 058675  W = T * 1024 + s, no state — branches on a range of T and s
-- site 1005  range  50 leaves     line 059429  W = T * 64 + s, no state — branches on a range of T and s
-- site 1006  range  23 leaves     line 060077  W = T * 32 + s, no state — branches on a range of T and s
-- site 1007  range  53 leaves     line 060296  W = s * 16777216 + T, no state — branches on a range of T and s
-- site 1008  range  165 leaves    line 060811  W = T * 512 + s, no state — branches on a range of T and s
-- site 1009  range  24 leaves     line 062444  W = s * 33554432 + T, no state — branches on a range of T and s
-- site 1010  range  105 leaves    line 062693  W = s * 16777216 + T, no state — branches on a range of T and s
-- site 1011  range  13 leaves     line 063741  W = T * 512 + s, no state — branches on a range of T and s
-- site 1012  range  15 leaves     line 063879  W = s * 16777216 + T, no state — branches on a range of T and s
-- site 1013  range  42 leaves     line 064021  W = T * 32 + s, no state — branches on a range of T and s
-- site 1014  range  1 leaf        line 064435  W = s * 67108864 + T, no state — branches on a range of T and s
