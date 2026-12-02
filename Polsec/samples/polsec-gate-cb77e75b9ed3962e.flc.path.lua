-- Polsec / Fulcrum executed path
-- Produced by: .flc (Arena)
-- Method: the input was executed in a simulated Luau state with a bounded loop
--         budget; every dispatch step it took was recorded, and each step was
--         resolved back to the branch in the file that produced it.
-- The statements below are therefore the wrapper's own code, in execution
-- order, printed one statement per line with pure numeric expressions folded.
-- Each step is labelled with the (s, x, h) that selected it and with the word
-- J = x * divisor + h the generator produced, so every line can be checked
-- against the trace. VM registers (W[...]) keep their names — they are the
-- wrapper's state, not the original program's variables.
-- A conditional the trace cannot answer is printed with both its sides, under
-- one comment saying so: it is never resolved by guessing.
-- This is not the original source: the file does not contain one.

-- engine: Fulcrum (polsec.net)
-- confidence: high (banner, vendor, numericSweep, registerTriples, decoderCalls, fenvProbe)
-- status: budget; body decoded: no
-- stop: loop budget after 200001 instrumented steps (budget 200000, wall 25000 ms, 273 loops instrumented, 8 dispatch sites traced) — POLSEC_LOOP_BUDGET
-- dispatch: 32 distinct steps after collapsing repeats; 8 fetch sites; 19 state groups; 40 statements lifted; 16 steps selected no branch; 14 steps depended on state this pass does not model
-- literals: 14 decoded by the wrapper
-- gate.subscription: 1877729079e77f27:dced58f1da1e6b93
-- gate.digest: 1cda2d6ede765025ace6c34802500902b97f4e9c650ad35ed74bd78a178cc25e
-- gate.notice: Polsec is a Lua whitelisting service, and attempting to deobfuscate, reverse-engineer, or otherwise bypass its protections is against the service’s Terms of Service. Continuing to do so could potentially get the owner or other involved parties in trouble, including account or service consequences. Stop attempting to deobfuscate or bypass Polsec and leave the protected code alone.
-- host calls: Players
-- environment reads: getfenv, print
-- anatomy: 222 register cells, 273 loops, 4752 branch tests, 35 string.char sites, 4047 long numeric constants, 2 source lines
-- note: The wrapper built its own refusal notice and then stopped calling the host. No protected body was decoded, so the path below is the gate it ran.

-- ==== executed path ====
-- step 1: s=6 x=769663 h=4 J=197033732
W[107] = getfenv();
W[135] = string;
W[89] = string.char;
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
      return W[89](cT);
    end
    A = A + bs[1] * ag[4];
    A = (A * ag[5] + ag[3]) % 16777216;
    bh = ((A // 65536) + ag[2]) * ((A // 256) + ag[1]) * ag[6] + A;
    return W[89](cT, ((bs[2] - bh) * ag[7]) % 256);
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
      ci, ch = W[89], unpack;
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
end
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
      return W[89](cT);
    end
    A = A + bs[1] * ag[6];
    A = (A * ag[4] + ag[1] * ag[4]) % 16777216;
    bh = A + ((A // 256) + ag[3]) * ((A // 65536) + ag[5]) * ag[2];
    return W[89](cT, (bs[2] * ag[7] - bh) % 256);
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
      ci, ch = W[89], unpack;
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
end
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
      return W[89](cT);
    end
    A = A + bs[1] * ag[3];
    A = (A * ag[6] + -ag[2]) % 16777216;
    bh = A + ((A // 65536) + ag[1]) * (ag[4] * ((A // 256) + ag[7]));
    return W[89](cT, ((bs[2] + bh) * ag[5]) % 256);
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
      ci, ch = W[89], unpack;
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
end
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
      return W[89](cT);
    end
    A = A + bs[1] * ag[7];
    A = (A * ag[2] + -ag[4] * ag[2]) % 16777216;
    bh = ((A // 65536) + ag[5]) * ((A // 256) + ag[6]) * ag[1] + A;
    return W[89](cT, (bs[2] * ag[3] + bh) % 256);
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
      ci, ch = W[89], unpack;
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
end
y[1], c, C, O = C, O, y[1], c;
U = m(U, 6);
-- step 2: s=6 x=769663 h=2 J=197033730
W[62] = W[89](102, 111, 114, 109, 97, 116);
W[33] = W[135][W[62]];
k, l[1], W[476][4][1], y[1] = y[1], C, k, l[1];
g = m(25, g);
-- step 6: s=16 x=1146614 h=4 J=293533188
-- unresolved: `fl == nil` is not decidable from this step; both sides are kept as written
if fl == nil then
  k = ah(t, Y, W[476][4][1]);
  fl = k;
end
e[1], I[1] = I[1], e[1];
g = m(g, 145214229);
-- step 7: s=10 x=1694013 h=17 J=433667345
-- unresolved: `W[202] == 321496` is not decidable from this step; both sides are kept as written
if W[202] == 321496 then
  if fC == nil then
    k = '';
    W[476][4][1] = {
      33,
      162,
      217,
      189,
      216,
      253,
      245,
      32,
      176,
      83,
      117,
      31,
      48,
      109,
      217,
      107,
      222,
      223,
      26,
      164,
      148,
      127,
      224,
      134,
      54,
      248,
      62,
      0,
      172,
      78,
      16,
      91,
      121
    };
    Y = {103, 859687, 40823, 177, 7, 1748729, 93};
    t = 13797485;
  end
  do
    local P;
    P = o[1];
    o[1] = W[476][4][1];
    W[476][4][1] = P;
  end
  U, g = m(g, 23), U;
else
  W[1009] = W[202];
end
-- step 8: s=10 x=1694013 h=6 J=433667334
-- unresolved: `fC == nil` is not decidable from this step; both sides are kept as written
if fC == nil then
  k = ah(t, Y, o[1]);
  fC = k;
end
do
  local P;
  P = q;
  q = e[1];
  e[1] = c;
  c = P;
end
U, g = g, m(U, 2);
-- step 10: s=5 x=942343 h=21 J=241239829
-- unresolved: `gb == nil` is not decidable from this step; both sides are kept as written
if gb == nil then
  k = ad(Y, o[1], t);
  gb = k;
end
do
  local P;
  W[476][2][1] = W[476][4][1];
  W[476][4][1] = k;
  W[476][1][1] = q;
  P = O;
  O = y[1];
  y[1] = P;
end
g = m(20, g);
-- step 11: s=5 x=942343 h=1 J=241239809
-- unresolved: `ff == nil` is not decidable from this step; both sides are kept as written
if ff == nil then
  Y = {3, 61, 422393, 21455, 3926917, 65, 5};
  t = 12064928;
  W[476][4][1] = '';
  o[1] = {
    137,
    87,
    193,
    254,
    219,
    102,
    207,
    150,
    77,
    51,
    12,
    1,
    47,
    146,
    67,
    160,
    234,
    50,
    164,
    52,
    12,
    111,
    187,
    131,
    62,
    80,
    142,
    244,
    162,
    189,
    98,
    74,
    235,
    228,
    1,
    191,
    93,
    140,
    228,
    4,
    241,
    17,
    60,
    135,
    42,
    24,
    192,
    251,
    29,
    178,
    98,
    226,
    232,
    55,
    170,
    88,
    9,
    154,
    138,
    249,
    129,
    216,
    193,
    243,
    135,
    88,
    14,
    237,
    210,
    113,
    234,
    231,
    131,
    225,
    247,
    159,
    186,
    22,
    182,
    98,
    237,
    54,
    120,
    163,
    2,
    64,
    156,
    234,
    128,
    149,
    110,
    12,
    107,
    204,
    128,
    200,
    106,
    80,
    127,
    30,
    227,
    94,
    48,
    12,
    79,
    191,
    118,
    30,
    175,
    209,
    141,
    170,
    69,
    100,
    70,
    174,
    219,
    74,
    56,
    245,
    194,
    41,
    10,
    51,
    189,
    38,
    234,
    158,
    12,
    153,
    86,
    36,
    120,
    197,
    168,
    27,
    185,
    38,
    88,
    136,
    7,
    178,
    165,
    254,
    42,
    146,
    137,
    92,
    19,
    95,
    182,
    181,
    97,
    178,
    95,
    126,
    186,
    228,
    203,
    223,
    124,
    230,
    133,
    152,
    171,
    175,
    113,
    128,
    90,
    111,
    12,
    132,
    60,
    175,
    32,
    181,
    218,
    128,
    10,
    23,
    6,
    114,
    221,
    19,
    135,
    205,
    90,
    216,
    98,
    141,
    188,
    207,
    101,
    113,
    73,
    32,
    254,
    92,
    126,
    57,
    18,
    105,
    148,
    51,
    110,
    124,
    117,
    156,
    43,
    30,
    253,
    139,
    91,
    121,
    81,
    109,
    247,
    72,
    122,
    210,
    47,
    187,
    132,
    162,
    135,
    196,
    210,
    202,
    209,
    149,
    207,
    197,
    72,
    99,
    12,
    82,
    60,
    47,
    123,
    254,
    130,
    31,
    232,
    93,
    111,
    112,
    170,
    14,
    11,
    99,
    173,
    142,
    73,
    150,
    9,
    160,
    216,
    71,
    173,
    58,
    122,
    95,
    104,
    92,
    165,
    53,
    168,
    112,
    215,
    32,
    238,
    108,
    110,
    57,
    75,
    6,
    161,
    95,
    83,
    4,
    42,
    162,
    222,
    224,
    201,
    91,
    198,
    183,
    45,
    6,
    235,
    92,
    89,
    20,
    25,
    188,
    62,
    87,
    112,
    126,
    251,
    184,
    2,
    108,
    33,
    117,
    61,
    192,
    51,
    242,
    21,
    58,
    62,
    31,
    156,
    188,
    10,
    109,
    177,
    213,
    65,
    22,
    200,
    119,
    53,
    26,
    97,
    69,
    83,
    27,
    85,
    132,
    58,
    187,
    114,
    153,
    18,
    188,
    189,
    198,
    37,
    46,
    93,
    150,
    36,
    188,
    47,
    162,
    176,
    86,
    13,
    123,
    175,
    81,
    0,
    135,
    216,
    57,
    167,
    50,
    96,
    164,
    137,
    244,
    149,
    66,
    122,
    202,
    67,
    215,
    223,
    62,
    101,
    14,
    188,
    169,
    202,
    188,
    106,
    159,
    177,
    216,
    32,
    147
  };
end
-- unresolved: `ff == nil` is not decidable from this step; both sides are kept as written
if ff == nil then
  W[476][4][1] = ad(Y, o[1], t);
  ff = W[476][4][1];
end
W[476][4][1], W[476][2][1], y[1], C, W[476][1][1] = W[476][1][1], C, W[476][2][1], y[1], W[476][4][1];
U = m(4, U);
-- step 14: s=0 x=1281670 h=11 J=328107531
-- unresolved: `W[202] == 321496` is not decidable from this step; both sides are kept as written
if W[202] == 321496 then
  if fZ == nil then
    o[1] = 14628936;
    W[476][4][1] = '';
    W[476][1][1] = {17, 1360177, 155, 3779781, 247, 159, 54763};
    t = {
      26,
      163,
      176,
      154,
      84,
      19,
      33,
      84,
      124,
      62,
      115,
      226,
      8,
      48,
      81,
      67,
      156,
      37,
      133,
      230,
      40,
      192,
      46,
      56,
      16,
      164,
      92,
      116,
      187,
      242,
      160,
      136,
      51,
      189,
      249,
      12,
      72,
      97,
      250,
      98,
      88,
      26,
      177,
      54,
      182,
      89,
      41,
      75,
      85,
      223,
      96,
      27,
      202,
      138,
      191,
      186,
      192,
      60,
      194,
      228,
      207,
      242,
      230,
      124
    };
  end
  o[1], t, W[476][2][1], Y, y[1] = Y, W[476][2][1], t, o[1], k;
  U = m(U, 9);
else
  W[917] = W[202];
end
-- step 15: s=0 x=1281670 h=2 J=328107522
-- unresolved: `fZ == nil` is not decidable from this step; both sides are kept as written
if fZ == nil then
  W[476][4][1] = af(Y, W[476][2][1], W[476][1][1]);
  fZ = W[476][4][1];
end
W[476][2][1], W[476][1][1], I[1], B, e[1], t = e[1], t, B, I[1], W[476][2][1], W[476][1][1];
U = m(26, U);
-- step 20: s=1 x=529934 h=29 J=135663133
-- unresolved: `fT == nil` is not decidable from this step; both sides are kept as written
if fT == nil then
  W[476][1][1] = 14960170;
  W[476][4][1] = '';
  o[1] = {219795, 49, 203, 2324081, 123, 33605, 79};
  k = {243, 99, 138, 235, 154, 44};
end
do
  local P;
  y[1] = o[1];
  P = t;
  t = B;
  B = W[476][2][1];
  W[476][2][1] = P;
end
g = m(g, 14);
-- step 21: s=1 x=529934 h=19 J=135663123
-- unresolved: `fT == nil` is not decidable from this step; both sides are kept as written
if fT == nil then
  W[476][4][1] = ae(W[476][1][1], k, y[1]);
  fT = W[476][4][1];
end
do
  local P;
  P = e[1];
  e[1] = C;
  C = P;
  P = W[476][4][1];
  W[476][4][1] = y[1];
  y[1] = P;
end
U = m(1, U);
-- step 23: s=4 x=1323209 h=29 J=338741533
-- unresolved: `gm == nil` is not decidable from this step; both sides are kept as written
if gm == nil then
  y[1] = af(t, W[476][2][1], W[476][4][1]);
  gm = y[1];
end
W[476][2][1], B = B, W[476][2][1];
g = m(16, g);
-- step 24: s=4 x=1323209 h=13 J=338741517
-- unresolved: `dl == nil` is not decidable from this step; both sides are kept as written
if dl == nil then
  y[1] = '';
  t = 5875407;
  B = {9, 165, 126, 35, 124, 72, 64};
  W[476][4][1] = {39, 2996325, 395, 5, 83, 1537553, 93};
end
I[1], Y, o[1], O = Y, I[1], O, W[476][1][1];
U, g = g, m(U, 3);
-- step 27: s=14 x=1035525 h=24 J=265094424
-- unresolved: `fQ == nil` is not decidable from this step; both sides are kept as written
if fQ == nil then
  t = ae(e[1], B, W[476][4][1]);
  fQ = t;
end
do
  local P;
  P = y[1];
  y[1] = Y;
  Y = P;
end
U = m(U, 1);
-- step 28: s=14 x=1035525 h=25 J=265094425
-- unresolved: `aY == nil` is not decidable from this step; both sides are kept as written
if aY == nil then
  W[476][4][1] = {31, 93, 210067, 59749, 608997, 217, 109};
  e[1] = 8095233;
  B = {};
  t = '';
end
l[1], c, y[1], k, W[476][2][1], Z, C = W[476][2][1], C, k, y[1], l[1], B, c;
g = m(g, 18);
-- step 31: s=16 x=1114588 h=4 J=285334532
W[107] = nil;
W[135] = nil;
W[89] = nil;
y[1] = nil;
g = m(1065388804, g);
-- ==== end of path ====

-- literal (char): format
-- literal (char): _G
-- literal (char): PolSec
-- literal (char): 1877729079e77f27:dced58f1da1e6b93
-- literal (char): getgenv
-- literal (char): Polsec is a Lua whitelisting service, and attempting to deobfuscate, reverse-engineer, or otherwise bypass its protections is against the service’s Terms of Service. Continuing to do so could potentially get the owner or other involved parties in trouble, including account or service consequences. Stop attempting to deobfuscate or bypass Polsec and leave the protected code alone.
-- literal (char): getmetatable
-- literal (char): 1cda2d6ede765025ace6c34802500902b97f4e9c650ad35ed74bd78a178cc25e
-- literal (char): game
-- literal (char): print
-- literal (char): Loaded
-- literal (char): Wait
-- literal (char): getfenv
-- literal (char): IsLoaded
-- input bytes: 454643
