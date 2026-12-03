-- Polsec / Fulcrum byte decoders, lifted out of the executed path.
-- Source: polsec-gate-cb77e75b9ed3962e.flc.all.fixed.lua.
-- These are the only top-level functions that path defines, and each is a
-- pure function of (key table, bytes, seed): no register is read, nothing is
-- dispatched, no host is called. Every line below is the line that file ran.
--
-- One name was substituted, and the file says why: W[89] is
-- written `string.char` at line 45 of the listing, and it is used
-- only as that. Nothing else is renamed.
-- One line is added, and only because of the state this file is read in:
-- the wrapper ran where `unpack` is a global (Roblox Luau answers it), and
-- stock Luau answers `table.unpack`. Nothing else is written that the path did
-- not write.
--
-- ad(ag, bs, A) — lines 46-94
--   called at line 317: k = ad(Y, o[1], t);
--   called at line 339: W[476][4][1] = ad(Y, o[1], t);
--   called at line 563: k = ad(Y, o[1], t);
--   called at line 590: W[476][4][1] = ad(Y, o[1], t);
-- ae(A, bs, ag) — lines 95-167
--   called at line 364: W[476][4][1] = ae(W[476][1][1], k, y[1]);
--   called at line 381: t = ae(e[1], B, W[476][4][1]);
--   called at line 518: W[476][4][1] = ae(W[476][1][1], k, y[1]);
--   called at line 1071: g = ae(W[514][17][1], W[514][16][1], U);
-- ah(A, ag, bs) — lines 168-240
--   called at line 298: k = ah(t, Y, W[476][4][1]);
--   called at line 312: k = ah(t, Y, o[1]);
--   called at line 1520: S = ah(i, t[1], W[381][5][1]);
--   called at line 1538: X = ah(i, Y, W[381][5][1]);
-- af(A, bs, ag) — lines 241-289
--   called at line 353: W[476][4][1] = af(Y, W[476][2][1], W[476][1][1]);
--   called at line 369: y[1] = af(t, W[476][2][1], W[476][4][1]);
--   called at line 481: W[476][4][1] = af(Y, W[476][2][1], W[476][1][1]);
--   called at line 529: y[1] = af(t, W[476][2][1], W[476][4][1]);

local unpack = unpack or table.unpack

ad = function(ag, bs, A)
  local aW = #bs;
  if aW == 0 then
    return '';
  end
  if 3 > aW then
    A = (A * ag[5] + ag[3]) % 16777216;
    local bh = ((A // 65536) + ag[2]) * ((A // 256) + ag[1]) * ag[6] + A;
    local cT = ((bs[1] - bh) * ag[7]) % 256;
    if aW == 1 then
      return string.char(cT);
    end
    A = A + bs[1] * ag[4];
    A = (A * ag[5] + ag[3]) % 16777216;
    bh = ((A // 65536) + ag[2]) * ((A // 256) + ag[1]) * ag[6] + A;
    return string.char(cT, ((bs[2] - bh) * ag[7]) % 256);
  end
  local bC, bu, bh, cu, cl, cn, cm, ct, bF, ci, ch, cU, ck, cp;
  local bl = bit32.bxor;
  local bc = (A + ag[7]) % 16777216;
  local bt = bl(1023, bc);
  while true do
    if bt == bl(1236, bc) then
      return table.concat(bC);
    elseif bt == bl(1023, bc) then
      cu, cp, cn, cm, cl, ct, ck = ag[5], ag[4], ag[7], ag[1], ag[3], ag[2], ag[6];
      local aP = if aW < 1536 then aW else 1536;
      bC, bF = (if aW > 1536 then {} else nil), table.create(aP);
      ci, ch = string.char, unpack;
      for aE = 1, aP do
        local bA = bs[aE];
        A = (A * cu + cl) % 16777216;
        local cg = A // 256;
        local cj = A // 65536;
        bh = (cj + ct) * (cg + cm) * ck + A;
        bF[aE] = ((bA - bh) * cn) % 256;
        A = A + bA * cp;
      end
      local bN = ci(ch(bF, 1, aP));
      if aP == aW then
        return bN;
      end
      bC[1] = bN;
      bu = aP + 1;
      bc = A;
      bt = bl(1159, bc);
    end
  end
end;

ae = function(A, bs, ag)
  local aW = #bs;
  if aW == 0 then
    return '';
  end
  if aW < 3 then
    A = (A * ag[4] + ag[1] * ag[4]) % 16777216;
    local bh = A + ((A // 256) + ag[3]) * ((A // 65536) + ag[5]) * ag[2];
    local cT = (bs[1] * ag[7] - bh) % 256;
    if aW == 1 then
      return string.char(cT);
    end
    A = A + bs[1] * ag[6];
    A = (A * ag[4] + ag[1] * ag[4]) % 16777216;
    bh = A + ((A // 256) + ag[3]) * ((A // 65536) + ag[5]) * ag[2];
    return string.char(cT, (bs[2] * ag[7] - bh) % 256);
  end
  local bC, bu, bh, cu, cl, cn, cm, ct, bF, ci, ch, cU, ck, cp;
  local bl = bit32.bxor;
  local bc = (A + ag[7]) % 16777216;
  local bt = bl(1210, bc);
  while true do
    if bl(bt, bc) == 1168 then
      local aP = bu + 1535;
      if aP > aW then
        aP = aW;
      end
      local cd = 1;
      for aE = bu, aP do
        local bA = bs[aE];
        A = (A * cu + cl) % 16777216;
        local cg = A // 256;
        local cj = A // 65536;
        bh = A + (cg + cm) * (cj + ct) * ck;
        bF[cd] = (bA * cn - bh) % 256;
        A = A + bA * cp;
        cd = cd + 1;
      end
      cU = aP - bu + 1;
      local bN = ci(ch(bF, 1, cU));
      bC[#bC + 1] = bN;
      bu = aP + 1;
      bc = A;
      if bu > aW then
        bt = bl(1001, bc);
      else
        bt = bl(1168, bc);
      end
    elseif bl(bt, bc) == 1210 then
      ct, cp, cu, cn, cl, cm, ck = ag[5], ag[6], ag[4], ag[7], ag[1] * ag[4], ag[3], ag[2];
      local aP = if aW < 1536 then aW else 1536;
      bC, bF = (if aW > 1536 then {} else nil), table.create(aP);
      ci, ch = string.char, unpack;
      for aE = 1, aP do
        local bA = bs[aE];
        A = (A * cu + cl) % 16777216;
        local cg = A // 256;
        local cj = A // 65536;
        bh = A + (cg + cm) * (cj + ct) * ck;
        bF[aE] = (bA * cn - bh) % 256;
        A = A + bA * cp;
      end
      local bN = ci(ch(bF, 1, aP));
      if aP == aW then
        return bN;
      end
      bC[1] = bN;
      bu = aP + 1;
      bc = A;
      bt = bl(1168, bc);
    end
  end
end;

ah = function(A, ag, bs)
  local aW = #bs;
  if aW == 0 then
    return '';
  end
  if aW < 3 then
    A = (A * ag[6] + -ag[2]) % 16777216;
    local bh = A + ((A // 65536) + ag[1]) * (ag[4] * ((A // 256) + ag[7]));
    local cT = ((bs[1] + bh) * ag[5]) % 256;
    if aW == 1 then
      return string.char(cT);
    end
    A = A + bs[1] * ag[3];
    A = (A * ag[6] + -ag[2]) % 16777216;
    bh = A + ((A // 65536) + ag[1]) * (ag[4] * ((A // 256) + ag[7]));
    return string.char(cT, ((bs[2] + bh) * ag[5]) % 256);
  end
  local bC, bu, bh, cu, cl, cn, cm, ct, bF, ci, ch, cU, ck, cp;
  local bl = bit32.bxor;
  local bc = (A + ag[5]) % 16777216;
  local bt = bl(1177, bc);
  while true do
    if bt == bl(1164, bc) then
      local aP = bu + 2047;
      if aP > aW then
        aP = aW;
      end
      local cd = 1;
      for aE = bu, aP do
        local bA = bs[aE];
        A = (A * cu + cl) % 16777216;
        local cg = A // 256;
        local cj = A // 65536;
        bh = A + (cj + ct) * (ck * (cg + cm));
        bF[cd] = ((bA + bh) * cn) % 256;
        A = A + bA * cp;
        cd = cd + 1;
      end
      cU = aP - bu + 1;
      local bN = ci(ch(bF, 1, cU));
      bC[#bC + 1] = bN;
      bu = aP + 1;
      bc = A;
      if bu > aW then
        bt = bl(1197, bc);
      else
        bt = bl(1164, bc);
      end
    elseif bt == bl(1177, bc) then
      ck, cn, cu, cm, cp, ct, cl = ag[4], ag[5], ag[6], ag[7], ag[3], ag[1], -ag[2];
      local aP = if aW < 2048 then aW else 2048;
      bC, bF = (if aW > 2048 then {} else nil), table.create(aP);
      ci, ch = string.char, unpack;
      for aE = 1, aP do
        local bA = bs[aE];
        A = (A * cu + cl) % 16777216;
        local cg = A // 256;
        local cj = A // 65536;
        bh = A + (cj + ct) * (ck * (cg + cm));
        bF[aE] = ((bA + bh) * cn) % 256;
        A = A + bA * cp;
      end
      local bN = ci(ch(bF, 1, aP));
      if aP == aW then
        return bN;
      end
      bC[1] = bN;
      bu = aP + 1;
      bc = A;
      bt = bl(1164, bc);
    end
  end
end;

af = function(A, bs, ag)
  local aW = #bs;
  if aW == 0 then
    return '';
  end
  if 3 > aW then
    A = (A * ag[2] + -ag[4] * ag[2]) % 16777216;
    local bh = ((A // 65536) + ag[5]) * ((A // 256) + ag[6]) * ag[1] + A;
    local cT = (bs[1] * ag[3] + bh) % 256;
    if aW == 1 then
      return string.char(cT);
    end
    A = A + bs[1] * ag[7];
    A = (A * ag[2] + -ag[4] * ag[2]) % 16777216;
    bh = ((A // 65536) + ag[5]) * ((A // 256) + ag[6]) * ag[1] + A;
    return string.char(cT, (bs[2] * ag[3] + bh) % 256);
  end
  local bC, bu, bh, cu, cl, cn, cm, ct, bF, ci, ch, cU, ck, cp;
  local bl = bit32.bxor;
  local bc = (A + ag[3]) % 16777216;
  local bt = bl(1051, bc);
  while true do
    if bt == bl(1051, bc) then
      cl, cu, cn, cm, ct, cp, ck = -ag[4] * ag[2], ag[2], ag[3], ag[6], ag[5], ag[7], ag[1];
      local aP = if aW < 2048 then aW else 2048;
      bC, bF = (if aW > 2048 then {} else nil), table.create(aP);
      ci, ch = string.char, unpack;
      for aE = 1, aP do
        local bA = bs[aE];
        A = (A * cu + cl) % 16777216;
        local cg = A // 256;
        local cj = A // 65536;
        bh = (cj + ct) * (cg + cm) * ck + A;
        bF[aE] = (bA * cn + bh) % 256;
        A = A + bA * cp;
      end
      local bN = ci(ch(bF, 1, aP));
      if aP == aW then
        return bN;
      end
      bC[1] = bN;
      bu = aP + 1;
      bc = A;
      bt = bl(1124, bc);
    elseif bt == bl(1122, bc) then
      return table.concat(bC);
    end
  end
end;
