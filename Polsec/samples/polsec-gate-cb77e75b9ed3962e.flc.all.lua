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
-- The branch tests also ask whether a memo flag is still nil and what a
-- register holds; both are read at the fetch and travel with the step, so those
-- questions are answered from the trace. A conditional the trace cannot answer
-- is printed with both its sides, under one comment saying so: it is never
-- resolved by guessing.
-- This is not the original source: the file does not contain one.

-- engine: Fulcrum (polsec.net)
-- confidence: high (banner, vendor, numericSweep, registerTriples, decoderCalls, fenvProbe)
-- status: budget; body decoded: no
-- stop: loop budget after 200001 instrumented steps (budget 200000, wall 25000 ms, 273 loops instrumented, 32 dispatch sites traced) — POLSEC_LOOP_BUDGET
-- dispatch: 33 distinct steps after collapsing repeats; 32 fetch sites; 19 state groups; 82 statements lifted; 16 steps selected no branch; every step was decided from the trace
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
k = ah(t, Y, W[476][4][1]);
fl = k;
e[1], I[1] = I[1], e[1];
g = m(g, 145214229);
-- step 7: s=10 x=1694013 h=17 J=433667345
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
do
  local P;
  P = o[1];
  o[1] = W[476][4][1];
  W[476][4][1] = P;
end
U, g = m(g, 23), U;
-- step 8: s=10 x=1694013 h=6 J=433667334
k = ah(t, Y, o[1]);
fC = k;
do
  local P;
  P = q;
  q = e[1];
  e[1] = c;
  c = P;
end
U, g = g, m(U, 2);
-- step 10: s=5 x=942343 h=21 J=241239829
k = ad(Y, o[1], t);
gb = k;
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
W[476][4][1] = ad(Y, o[1], t);
ff = W[476][4][1];
W[476][4][1], W[476][2][1], y[1], C, W[476][1][1] = W[476][1][1], C, W[476][2][1], y[1], W[476][4][1];
U = m(4, U);
-- step 14: s=0 x=1281670 h=11 J=328107531
o[1] = 14628936;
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
o[1], t, W[476][2][1], Y, y[1] = Y, W[476][2][1], t, o[1], k;
U = m(U, 9);
-- step 15: s=0 x=1281670 h=2 J=328107522
W[476][4][1] = af(Y, W[476][2][1], W[476][1][1]);
fZ = W[476][4][1];
W[476][2][1], W[476][1][1], I[1], B, e[1], t = e[1], t, B, I[1], W[476][2][1], W[476][1][1];
U = m(26, U);
-- step 20: s=1 x=529934 h=29 J=135663133
W[476][1][1] = 14960170;
o[1] = {219795, 49, 203, 2324081, 123, 33605, 79};
k = {243, 99, 138, 235, 154, 44};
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
W[476][4][1] = ae(W[476][1][1], k, y[1]);
fT = W[476][4][1];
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
y[1] = af(t, W[476][2][1], W[476][4][1]);
gm = y[1];
W[476][2][1], B = B, W[476][2][1];
g = m(16, g);
-- step 24: s=4 x=1323209 h=13 J=338741517
y[1] = '';
t = 5875407;
B = {9, 165, 126, 35, 124, 72, 64};
W[476][4][1] = {39, 2996325, 395, 5, 83, 1537553, 93};
I[1], Y, o[1], O = Y, I[1], O, W[476][1][1];
U, g = g, m(U, 3);
-- step 27: s=14 x=1035525 h=24 J=265094424
t = ae(e[1], B, W[476][4][1]);
fQ = t;
do
  local P;
  P = y[1];
  y[1] = Y;
  Y = P;
end
U = m(U, 1);
-- step 28: s=14 x=1035525 h=25 J=265094425
W[476][4][1] = {31, 93, 210067, 59749, 608997, 217, 109};
e[1] = 8095233;
B = {};
t = '';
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
-- ==== every state block (static, not a path) ====
-- 211 state blocks in 32 fetch sites, as the file writes them
-- no step ran for this table: a condition inside a block keeps the code the file has, and a branch is listed because it exists, not because it was taken

-- site 0: J = x * 256 + h, s = (x // 6 + 416392) % 17, 9 states
-- [s=0]
if not (x ~= 1281670) then
  if not (h <= 10 or h >= 12) then
    if W[202] == 321496 then
      if fZ == nil then
        o[1] = (342736467 - J);
        W[476][4][1] = '';
        W[476][1][1] = {(328107548 - J), (329467708 - J), (328107686 - J), (J - 324327750), (328107778 - J), (J - 328107372), (J - 328052768)};
        t = {
          26,
          163,
          176,
          (154 + 5) - 5,
          (84 + 29) - 29,
          19,
          33,
          84,
          (124 + 8) - 8,
          62,
          (115 + 29) - 29,
          226,
          8,
          (48 - 31) + 31,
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
          (164 - 2) + 2,
          92,
          (116 - 24) + 24,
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
          (41 - 6) + 6,
          75,
          (85 + 14) - 14,
          (223 - 6) + 6,
          96,
          27,
          (202 + 20) - 20,
          138,
          191,
          186,
          192,
          (60 + 18) - 18,
          194,
          228,
          207,
          242,
          230,
          (124 - 25) + 25
        };
      end
      o[1], t, W[476][2][1], Y, y[1] = Y, W[476][2][1], t, o[1], k;
      U = m(U, 0x9);
    else
      W[917] = W[202];
    end
  elseif not (2 ~= h) then
    if fZ == nil then
      W[476][4][1] = af(Y, W[476][2][1], W[476][1][1]);
      fZ = W[476][4][1];
    end
    W[476][2][1], W[476][1][1], I[1], B, e[1], t = e[1], t, B, I[1], W[476][2][1], W[476][1][1];
    U = m(0x1a, U);
  end
end
-- [s=1]
if x == 1457626 then
  if h == 25 then
    B = (if not W[122] then W[107][eZ] else W[496]);
    X[1] = W[107][fz];
    do
      local P;
      P = W[476][1][1];
      W[476][1][1] = I[1];
      I[1] = P;
      P = W[476][4][1];
      W[476][4][1] = C;
      C = t;
      t = P;
    end
    U, g = m(0x8, g), U;
  elseif not (17 ~= h) then
    S[1] = B(X[1]);
    if not S[1] then
      do
        local P;
        y[1] = l[1];
        q = W[476][4][1];
        W[476][4][1] = c;
        l[1] = W[476][2][1];
        Y = k;
        W[476][2][1] = B;
        B = O;
        O = I[1];
        P = W[476][1][1];
        W[476][1][1] = o[1];
        o[1] = C;
        C = P;
      end
      g = m(g, 0x15861004);
    else
      do
        local P;
        P = o[1];
        o[1] = l[1];
        l[1] = P;
      end
      U, g = g, m(U, 0x7748a1e);
    end
  end
elseif 529934 == x then
  if 29 == h then
    if fT == nil then
      W[476][1][1] = (J - 120702963);
      W[476][4][1] = '';
      o[1] = {(135882928 - J), (135663182 - J), (135663336 - J), (137987214 - J), (135663256 - J), (J - 135629528), (J - 135663054)};
      k = {(243 - 9) + 9, (99 + 27) - 27, 138, 235, 154, (44 + 30) - 30};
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
  elseif h == 19 then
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
  end
end
-- [s=4]
if 1323209 == x then
  if not (h <= 28 or h >= 30) then
    if gm == nil then
      y[1] = af(t, W[476][2][1], W[476][4][1]);
      gm = y[1];
    end
    W[476][2][1], B = B, W[476][2][1];
    g = m(16, g);
  elseif not (14 <= h or 12 >= h) then
    if dl == nil then
      y[1] = '';
      t = (J - 332866110);
      B = {(9 + 26) - 26, (165 + 26) - 26, 126, 35, 124, 72, 64};
      W[476][4][1] = {(338741556 - J), (341737842 - J), (338741912 - J), (J - 338741512), (338741600 - J), (340279070 - J), (338741610 - J)};
    end
    I[1], Y, o[1], O = Y, I[1], O, W[476][1][1];
    U, g = g, m(U, 3);
  end
elseif 361551 == x then
  if h == 1 then
    do
      local P;
      q = W[476][4][1];
      W[476][4][1] = c;
      P = C;
      C = y[1];
      y[1] = P;
    end
    g = m(0x63f8513, g);
  end
end
-- [s=5]
if 1132880 == x then
  if 15 == h then
    W[107] = nil;
    W[135] = nil;
    W[89] = nil;
    B = nil;
    g = m(g, 0x3d68500f);
  end
elseif not (x <= 934880 or x >= 977679) then
  if not (h ~= 21) then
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
    g = m(0x14, g);
  elseif not (2 <= h or 0 >= h) then
    if ff == nil then
      Y = {(J - 241239806), (J - 241239748), (241662202 - J), (241261264 - J), (245166726 - J), (J - 241239744), (J - 241239804)};
      t = (253304737 - J);
      W[476][4][1] = '';
      o[1] = {
        137,
        (87 - 19) + 19,
        (193 + 6) - 6,
        254,
        219,
        102,
        207,
        150,
        77,
        (51 + 4) - 4,
        12,
        1,
        47,
        146,
        (67 - 21) + 21,
        160,
        234,
        (50 + 9) - 9,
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
        (189 - 5) + 5,
        98,
        74,
        (235 + 10) - 10,
        228,
        1,
        191,
        93,
        140,
        228,
        (4 + 13) - 13,
        241,
        17,
        60,
        135,
        (42 + 3) - 3,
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
        (193 + 10) - 10,
        243,
        135,
        88,
        (14 + 10) - 10,
        (237 - 3) + 3,
        210,
        113,
        234,
        231,
        131,
        225,
        247,
        (159 - 17) + 17,
        186,
        22,
        182,
        98,
        237,
        54,
        (120 - 23) + 23,
        (163 + 30) - 30,
        2,
        (64 - 1) + 1,
        (156 - 9) + 9,
        234,
        128,
        (149 + 29) - 29,
        110,
        12,
        107,
        204,
        128,
        (200 + 19) - 19,
        106,
        80,
        127,
        30,
        227,
        (94 + 31) - 31,
        48,
        (12 + 24) - 24,
        79,
        191,
        118,
        30,
        175,
        209,
        141,
        170,
        69,
        (100 + 5) - 5,
        70,
        174,
        (219 + 9) - 9,
        (74 + 15) - 15,
        56,
        245,
        (194 - 29) + 29,
        (41 + 20) - 20,
        10,
        (51 - 11) + 11,
        189,
        38,
        (234 + 17) - 17,
        158,
        (12 - 2) + 2,
        153,
        86,
        36,
        120,
        197,
        168,
        27,
        (185 - 13) + 13,
        (38 + 15) - 15,
        (88 - 10) + 10,
        136,
        7,
        178,
        165,
        254,
        (42 + 13) - 13,
        146,
        137,
        92,
        19,
        (95 - 13) + 13,
        182,
        181,
        97,
        178,
        (95 + 12) - 12,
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
        (218 + 24) - 24,
        128,
        10,
        (23 - 7) + 7,
        6,
        (114 - 5) + 5,
        221,
        19,
        (135 - 22) + 22,
        205,
        (90 - 25) + 25,
        (216 - 15) + 15,
        (98 - 27) + 27,
        (141 + 1) - 1,
        188,
        207,
        101,
        113,
        73,
        32,
        (254 - 31) + 31,
        92,
        126,
        57,
        18,
        105,
        (148 - 16) + 16,
        51,
        110,
        124,
        117,
        156,
        43,
        (30 + 10) - 10,
        253,
        (139 - 6) + 6,
        91,
        (121 - 3) + 3,
        81,
        109,
        247,
        72,
        (122 - 18) + 18,
        210,
        47,
        187,
        (132 - 27) + 27,
        162,
        135,
        196,
        210,
        (202 - 16) + 16,
        209,
        149,
        207,
        197,
        72,
        99,
        12,
        82,
        (60 + 10) - 10,
        47,
        (123 - 5) + 5,
        254,
        130,
        31,
        232,
        93,
        111,
        112,
        170,
        (14 + 11) - 11,
        11,
        99,
        (173 - 22) + 22,
        142,
        73,
        150,
        9,
        (160 - 20) + 20,
        216,
        71,
        173,
        (58 + 4) - 4,
        122,
        95,
        (104 + 25) - 25,
        92,
        165,
        53,
        168,
        112,
        215,
        (32 - 12) + 12,
        (238 - 9) + 9,
        108,
        110,
        57,
        75,
        (6 + 19) - 19,
        161,
        95,
        83,
        (4 + 3) - 3,
        42,
        162,
        222,
        224,
        201,
        (91 + 1) - 1,
        198,
        (183 + 28) - 28,
        45,
        6,
        235,
        (92 - 19) + 19,
        (89 - 13) + 13,
        20,
        25,
        188,
        62,
        87,
        112,
        126,
        251,
        184,
        (2 + 21) - 21,
        108,
        33,
        117,
        (61 + 18) - 18,
        192,
        (51 + 31) - 31,
        242,
        21,
        (58 + 13) - 13,
        62,
        (31 - 6) + 6,
        156,
        (188 + 4) - 4,
        (10 + 10) - 10,
        (109 - 10) + 10,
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
        (187 + 29) - 29,
        114,
        (153 - 22) + 22,
        18,
        188,
        189,
        198,
        37,
        (46 + 4) - 4,
        93,
        150,
        (36 - 6) + 6,
        (188 - 19) + 19,
        47,
        162,
        176,
        86,
        (13 + 14) - 14,
        123,
        175,
        (81 - 25) + 25,
        (0 + 17) - 17,
        135,
        216,
        57,
        (167 + 8) - 8,
        50,
        96,
        164,
        137,
        244,
        149,
        (66 - 2) + 2,
        122,
        202,
        67,
        215,
        (223 + 16) - 16,
        62,
        (101 - 24) + 24,
        (14 + 23) - 23,
        188,
        169,
        (202 + 14) - 14,
        (188 + 8) - 8,
        106,
        159,
        (177 + 9) - 9,
        216,
        32,
        147
      };
    end
    if ff == nil then
      W[476][4][1] = ad(Y, o[1], t);
      ff = W[476][4][1];
    end
    W[476][4][1], W[476][2][1], y[1], C, W[476][1][1] = W[476][1][1], C, W[476][2][1], y[1], W[476][4][1];
    U = m(4, U);
  end
end
-- [s=6]
if not (x ~= 769663) then
  if h == 4 then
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
  elseif 2 == h then
    W[62] = W[89](((19 + 256 - 173) - (((19 + 256 - 173)) // 256) * 256), ((80 + 256 - 225) - (((80 + 256 - 225)) // 256) * 256), ((43 + 256 - 185) - (((43 + 256 - 185)) // 256) * 256), ((63 + 256 - 210) - (((63 + 256 - 210)) // 256) * 256), ((237 + 256 - 140) - (((237 + 256 - 140)) // 256) * 256), ((13 + 256 - 153) - (((13 + 256 - 153)) // 256) * 256));
    W[33] = W[135][W[62]];
    k, l[1], W[476][4][1], y[1] = y[1], C, k, l[1];
    g = m(0x19, g);
  end
end
-- [s=8]
if not (1066090 ~= x) then
  if not (h >= 23) and h > 21 then
    W[476][2][1], y[1], I[1] = C, I[1], y[1];
    g = m(0x12, g);
  elseif h > 3 and h < 5 then
    u[1] = fZ;
    S[1] = u[1];
    W[476][2][1] = fC;
    b[1] = W[476][2][1];
    u[1] = b[1];
    W[476][2][1] = ff;
    H[1] = W[476][2][1];
    b[1] = H[1];
    q = W[107][gb];
    B = (if W[202] ~= 321496 then W[521] else q)();
    l[1] = fl;
    B[l[1]] = b[1];
    H[1] = (function(bI, bG, bz, bD) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b for ac = 741, 543, -9 do if ac <= 588 then if 570 >= ac then if ac >= 561 then if ac > 561 then if ac <= 570 then W[(ac - ac) + 120] = false end else b = function(...) local m = bit32.bxor; local dT, dG, cy, dV, eV, dK, cz, bO, cN, ep, eD, dN, cZ, by, ft, ds, cJ, cG, bj, dH, bT, bS, cI, dU, cw, cQ, bZ, cq, cL, dJ, bk, dr, dw, gq, bR, bK, br, bn, bv, bE, bw, bJ, dC local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n = {}, nil, nil, nil, {}, {}, {}, {}, nil, {}, {}, nil, {}, nil, {}, nil, {}, nil, nil, nil, {}, nil, {}, nil, {}, {}, nil, {}, nil, {}, nil, {} W[514] = {}; for ak = 1, 23 do W[514][ak] = {} end; local ao, ay, aC, ax, ba, aa, bm, be, bp = ... W[514][1][1] = ba; W[514][15][1] = aa; N[1] = bm; n[1] = be; C[1] = bp; local E = true local v, aT, w, aR = (if W[4] then 2568648302 else 1937216), 3326397921, 0x9a07df3a, (if not W[120] then 0xc642d428 else 777707) while true do local J = m(v, w); local x = J // 32; local h = J % 32; if E then local s = (x // 11 + 128985) % 17; if s == 5 then if not (453765 <= x or 448152 >= x) then if not (16 ~= h) then W[514][11][1] = t; N[1], W[514][3][1] = W[514][11][1], T[1]; t = W[514][3][1]; if not T[1] then do local P; V = p; y = k; p = u; P = z; z = O; O = P; P = d; d = Z; Z = W[514][23][1]; W[514][23][1] = P end; E = true; w = m(24, w) else d, W[514][23][1] = W[514][23][1], d; E = true; v, w = w, m(27, v) end elseif not (h ~= 11) then W[514][3][1] = (if not W[120] then W[514][2][1] else W[564]); t = W[514][3][1]; do local P; V = p; y = k; p = u; P = Z; Z = d; d = P; P = O; O = z; z = P end; E = true; v, w = m(w, 3), v elseif not (h ~= 8) then W[514][11][1] = t; W[514][3][1] = W[514][11][1]; n[1] = W[514][3][1]; Y, O = O, Y; E = true; v = m(v, 0x12) elseif 25 < h and 27 > h then W[514][3][1] = N[1]; W[514][11][1] = (if not W[4] then W else W[514][3][1]); if not N[1] then u, W[514][23][1], W[514][21][1], W[514][22][1], W[514][20][1], y = p, W[514][22][1], y, W[514][23][1], W[514][21][1], W[514][20][1]; E = true; w = m(w, 0x658b11) else do local P; u = p; P = W[514][23][1]; W[514][23][1] = W[514][22][1]; W[514][22][1] = P; P = y; y = W[514][20][1]; W[514][20][1] = P end; E = true; v, w = m(27, w), v end elseif h == 1 then while W[120] do W[1043] = W[101] end; y, z, W[514][21][1], d, W[514][20][1], u = u, d, W[514][20][1], z, W[514][21][1], y; E = true; w = m(w, 0x658b17) end elseif 1296470 == x then if h == 5 then W[514][3][1] = W[514][13][1]; q[1] = W[514][3][1]; local dz = W[514][13][1]; Y, Z, O, t, d, V, W[514][23][1] = (if dz then W[514][23][1] else O), (if dz then d else d), (if dz then O else V), (if dz then Z else Z), (if dz then X else X), (if dz then V else W[514][23][1]), (if dz then Y else Y); E = false; v, w, aT, aR = m((if dz then 12 else 29), w), v, w, m((if dz then 107947 else 0x1a5ab), v) elseif not (21 <= h or 19 >= h) then W[514][8][1] = (if W[4] then W[54][ce] else W[529]); M[1] = W[514][8][1]; X, y, k = k, d, X; E = true; v, w = m(w, 21), v elseif not (h ~= 1) then local dI = W[514][8][1]; u, y, X, O, V, W[514][20][1], W[514][21][1], W[514][23][1] = (if dI then u else V), (if dI then y else X), (if dI then X else y), (if dI then W[514][21][1] else W[514][21][1]), (if dI then V else W[514][23][1]), (if dI then W[514][20][1] else O), (if dI then O else W[514][21][1]), (if dI then W[514][23][1] else u); E = true; v = m(v, (if dI then 0xd18877 else 13731946)) end elseif not (x <= 290354) and not (x >= 303462) then if 7 == h then if W[101] == 256603 then if ft == nil then t = ad(g, W[514][16][1], W[514][17][1]); ft = t end; do local P; P = t; t = p; p = P; P = u; u = O; O = P; P = k; k = y; y = P end; E = true; v, w = w, m(v, 0x1) else W[1082] = W[101] end elseif not (6 ~= h) then if aN == nil then p = ''; W[514][17][1] = (J + 281765); g = {(9466739 - J), (9466723 - J), (J - 6929035), (9517597 - J), (12889747 - J), (9466753 - J), (9466637 - J)}; W[514][16][1] = {12, 123, 212, 210} end; p, W[514][20][1] = W[514][20][1], p; E = true; w = m(w, 14) elseif h == 8 then if aN == nil then W[514][20][1] = ad(g, W[514][16][1], W[514][17][1]); aN = W[514][20][1] end; O, c, Z, W[514][21][1], p, W[514][23][1], g = W[514][21][1], Z, c, O, g, z, p; E = true; v = m(0x9, v) elseif not (1 ~= h) then if cG == nil then p = {(9466538 - J), (9466752 - J), (11950686 - J), (J - 9409080), (10182954 - J), (9466778 - J), (J - 9466448)}; W[514][17][1] = (J - 7363530); W[514][16][1] = {23, (143 - 26) + 26, 183}; W[514][20][1] = '' end; g, O, d, U = O, U, p, g; E = true; v, w = m(35335959, w), v end end elseif s == 10 then if not (x <= 1023989 or x >= 1042760) then if not (4 ~= h) then W[514][18][1] = (if C[1] then W[101] ~= 256603 else not W[120]); X = W[514][18][1]; c, g, Z, t, X = g, c, t, X, Z; E = true; v = m(v, 0x1b) elseif not (31 ~= h) then local dn = t; Y, Z, c, k, U, g, z, W[514][21][1], W[514][22][1] = (if dn then Y else z), (if dn then Z else U), (if dn then c else k), (if dn then k else W[514][21][1]), (if dn then U else Z), (if dn then g else W[514][22][1]), (if dn then z else Y), (if dn then W[514][21][1] else g), (if dn then W[514][22][1] else c); E = true; v = m(v, (if dn then 0xd else 27390447)) elseif not (h ~= 18) then while W[120] do W[925] = W[101] end; p = dV; z = gq; g = z; t = (if W[101] == 256603 then 1 else 4800565); W[514][18][1] = (if W[101] ~= 256603 then W[537] else W[545]); W[514][18][1] = (if not W[120] then 1 else 3166048); l[1] = 0; T[1] = ca; W[514][9][1] = W[514][8][1](p, g, t, W[514][18][1], l[1], T[1]); p = ax[1]; g = nil; t = nil; z = W[4]; W[514][18][1] = z; return p(W[514][1][1], W[514][15][1], g, t, W[514][18][1]) end elseif not (1694072 <= x or 1643420 >= x) then if h == 24 then if bJ == nil then g = ae(W[514][17][1], W[514][16][1], U); bJ = g end; t, k, y = X, y, Y; E = true; w = m(22, w) elseif not (15 <= h or 13 >= h) then if W[101] == 256603 then if dJ == nil then g = ''; U = {(55516621 - J), (53373073 - J), (53373055 - J), (53887919 - J), (J - 53372693), (J - 53341725), (53372945 - J)}; W[514][17][1] = (J - 44034200); W[514][16][1] = {233} end; do local P; P = u; u = W[514][21][1]; W[514][21][1] = g; g = P end; E = true; v = m(v, 0x38c6074) else W[947] = W[101] end end elseif not (1141312 ~= x) then if 24 == h then do local P; W[514][21][1] = V; W[514][20][1] = d; k = c; c = u; P = g; g = W[514][23][1]; W[514][23][1] = P; P = y; y = t; t = X; X = Z; Z = P end; E = true; w = m(w, 0x3d1b1c7) elseif not (14 ~= h) then if W[101] == 256603 then W[514][21][1], c, k = V, u, c; E = true; w = m(w, 0x3d1b1ca) else W[1081] = W[101] end end end elseif s == 11 then if x == 107397 then if not (7 ~= h) then W[514][20][1] = (if n[1] then not W[4] else not W[120]); e[1] = W[514][20][1]; do local P; P = W[514][20][1]; W[514][20][1] = u; u = P; P = V; V = g; g = P end; E = true; v = m(0x1e, v) elseif 26 > h and not (h <= 24) then W[514][3][1] = (if not W[4] then W else W[560]); W[514][3][1] = (if W[101] == 256603 then e[1] else W[525]); Z = W[514][3][1]; W[514][23][1] = not e[1]; if W[514][23][1] then do local P; W[514][21][1] = t; t = W[514][20][1]; P = d; d = V; V = P; P = W[514][23][1]; W[514][23][1] = y; y = P end; E = true; v, w = m(w, 0x10), v else W[514][22][1], V, U, y, k, p, W[514][23][1], W[514][21][1], d, t = k, d, W[514][23][1], U, W[514][22][1], u, y, t, V, W[514][20][1]; E = true; v, w = w, m(1, v) end elseif 9 == h then if W[101] == 256603 then do local P; p = Y; W[514][20][1] = y; y = U; Y = u; P = k; k = W[514][22][1]; W[514][22][1] = P end; E = true; v, w = m(w, 0x11b9e2c), v else W[1067] = W[101] end elseif not (h >= 25) and h > 23 then p, W[514][20][1], d, Y = Y, U, p, d; E = true; v, w = w, m(0x11b9e23, v) end elseif x < 724352 and 682150 < x then if not (22 ~= h) then if W[101] == 256603 then if cI == nil then t = ''; d = {(J - 19023851), (J - 22495733), (22496131 - J), (23309647 - J), (22496127 - J), (22505437 - J), (J - 22495705)}; W[514][17][1] = (J - 6816600); W[514][16][1] = {(184 - 16) + 16, 77, (55 - 25) + 25} end; W[514][20][1], z, V, d = z, W[514][20][1], d, V; E = true; w = m(w, 0xd) else W[1045] = W[101] end elseif not (27 ~= h) then if cI == nil then t = ae(W[514][17][1], W[514][16][1], V); cI = t end; X, U, y, Z, O = y, W[514][21][1], X, O, U; E = true; v = m(0x1a, v) elseif 1 == h then if bZ == nil then V = {(22496094 - J), (23916234 - J), (22495950 - J), (24252924 - J), (J - 22495898), (J - 22495748), (J - 22485178)}; t = ''; W[514][16][1] = {86, (219 + 12) - 12, 211, (198 - 20) + 20}; W[514][17][1] = (J - 7555071) end; Y, z, W[514][21][1], k, u, Z = g, u, k, Z, z, t; E = true; w = m(0x15, w) elseif 20 == h then if bZ == nil then Z = af(W[514][17][1], W[514][16][1], V); bZ = Z end; V, d, U, c, z, u, t = z, U, u, W[514][22][1], V, d, Z; E = true; w = m(w, 12) elseif not (h ~= 24) then if bM == nil then z = {(J - 22495733), (23427961 - J), (J - 22495881), (J - 19376881), (22495981 - J), (J - 22495691), (22536287 - J)}; W[514][16][1] = {213, 169, 215, 190, 246, 175, 121, 64, 234, 77}; W[514][17][1] = (24622688 - J); t = '' end; do local P; g = c; P = y; y = u; u = P end; E = true; w = m(w, 0x118ed55) end elseif not (x ~= 943667) then if h == 12 then repeat if dQ == nil then V = {(30197393 - J), (32400509 - J), (30239365 - J), (30197429 - J), (J - 30197197), (31213001 - J), (J - 30197229)}; W[514][17][1] = (46319953 - J); W[514][16][1] = {107, 97, (190 + 6) - 6, 221, 197, 143, 141, 229, 74, (241 + 12) - 12, (237 - 19) + 19, 116}; k = '' end; do local P; p = u; u = k; P = g; g = d; d = P end; E = true; v = m(v, 0x3ee7cab) until W[4] end elseif not (108522 ~= x) then if h < 19 and not (h <= 17) then do local P; g = Y; P = k; k = U; U = P end; E = true; w = m(w, 0x39e12e5) end elseif 797424 == x then if 9 == h then d = (if W[101] == 256603 then W[517] else W[546]); d = (if W[120] then W[554] else cI); O = W[101] ~= 256603; (if W[4] then W[514][11][1] else W[545])[(if W[101] ~= 256603 then W[549] else d)] = O; W[514][2][1] = W[514][11][1]; d = function(...) local hm = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B for av = 171, 108, -3 do if not (av < 150) then if not (av < 156) then if not (av >= 159) then ab = av ~= 120 else if 165 <= av then if 168 > av then L = av + 735 else if av > 168 then L = av - av + 0 else if 168 == av then W = {} end end end else if not (av < 162) then if 162 <= av then W[av + 625] = av + 9059 end else if av ~= 160 then W[av + 718] = av ~= 162 end end end end else if av <= 150 then if 150 <= av then W[av - 16] = 884890 end else W[av + 627] = av + 8061 end end else if not (av <= 117) then if 132 > av then if not (av <= 123) then if not (av < 129) then if not (129 ~= av) then W[706] = av + 6446 end else if av >= 126 then W[(729 + 137) - 137] = av ~= 129 end end else if not (av >= 123) then if av >= 120 then W[av + 589] = av + 5293 end else if not (av < 123) then W[av + 737] = av + 3567 end end end else if av <= 132 then if not (av > 132) then W[av + 723] = av + 666 end else if not (av > 138) then if av >= 138 then W[av + 488] = av ~= 117 else W[(av - av) + 128] = not true end else if not (av > 141) then if 141 == av then W[69] = not false end else if not (av >= 147) then if av >= 144 then W[av + 466] = av + 8951 end else if not (av > 147) then W[(756 + 168) - 168] = av ~= 144 end end end end end end else if av < 117 then if 111 >= av then if 108 < av then if not (av < 111) then Z = aS end else return Z(...) end else if not (114 ~= av) then aS = function(...) local m = bit32.bxor; local eL, dX local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n = nil, nil, nil, nil, {}, {}, {}, {}, nil, {}, nil, {}, nil, nil, {}, nil, nil, {}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil W[381] = {}; for ak = 1, 9 do W[381][ak] = {} end; local ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co, cP, db, ap, cf, dd, al, dZ, eA, dy, dL, ex, ey, el, em, aG, gS, kp, jW, hp, j = ... Z = jW; c = hp; I[1] = j; local v, w = (if not W[69] then 1283520 else 0x9f15a42c), 2467393698 repeat local J = m(v, w); local x = J % 16777216; local h = J // 16777216; local s = (x + 986075) % 13; if s == 12 then if 1620229 == x then if not (h >= 27) and not (h <= 25) then W[1024] = W[134] + 550; B[1], W[381][7][1], q, K, I[1], u, d = W[381][7][1], B[1], u, Y, o, I[1], c; w = m(w, 83886080) elseif h < 288 and not (h <= 30) then M = (754391 + (-754371)); T = M ~= Z; t[1] = (if T then not W[69] else W[134] == 884890); if t[1] then I[1], X, t[1], W[381][9][1], q = W[381][9][1], t[1], X, q, I[1]; w = m(w, 352321536) else C[1], I[1], z, X, t[1], H[1], Z, K, Y, l[1], n, q, y[1] = Z, W[381][9][1], n, t[1], X, q, C[1], l[1], p, K, y[1], I[1], H[1]; v = m(302173895, v) end elseif h == 10 then do local P; Y = p; c = n; n = y[1]; y[1] = H[1]; H[1] = W[381][9][1]; P = l[1]; l[1] = K; K = V; V = P; P = W[381][7][1]; W[381][7][1] = X; X = P; P = T; T = i; i = P; P = Z; Z = C[1]; C[1] = P end; w = m(318951111, w) end end elseif s == 5 then if not (478016 ~= x) then if not (h ~= 2) then if br == nil then S = ae(X, W[381][5][1], N); br = S end; N, W[381][6][1] = W[381][6][1], N; w = m(w, 0x1a09d6f6) end elseif x == 565649 then if 7 == h then q = (520941 + (-520937)); U = (if W[128] then W else N ~= q); V = (if U then W[128] else W[69]); B[1] = V; l[1] = B[1]; u = (if V then W[128] else W[134] == 884890); if u then do local P; n = y[1]; y[1] = R; z = Z; c = W[381][8][1]; W[381][8][1] = i; P = K; K = S; S = P end; v = m(v, 0x6000000) else do local P; c = W[381][8][1]; z = Z; n = y[1]; y[1] = R; W[381][8][1] = i; Z = b[1]; P = S; S = K; K = P; P = q; q = U; U = P end; v = m(0x1c000000, v) end elseif not (h <= 0 or h >= 2) then W[1037] = W[134] + 415; W[381][4][1] = (if W[69] then W else W[399]); W[381][4][1] = (if W[134] == 884890 then (690290 + (-690285)) else W); U = (if not W[69] then W[415] else N ~= W[381][4][1]); O = (if U then W[128] else not W[128]); B[1] = (if W[69] then W[414] else W[396]); B[1] = (if W[69] then O else W); l[1] = B[1]; q, Z, U = U, b[1], q; w = m(w, 0x1a000000) elseif not (h ~= 27) then B[1] = l[1]; Y = B[1]; u = not l[1]; if not u then do local P; i = k; k = W[381][8][1]; M = U; b[1] = o; o = W[381][7][1]; W[381][7][1] = u; u = T; T = q; U = d; d = e; e = t[1]; t[1] = V; V = Y; Y = p; p = X; X = z; W[381][8][1] = g; g = K; P = C[1]; C[1] = c; c = S; S = P; P = N; N = Z; Z = P end; w = m(w, 68196397) else U, Y, V, p = V, p, Y, U; v, w = w, m(v, 68870965) end end elseif 1196708 == x then if not (31 ~= h) then H[1] = (if W[69] then W[382] else W[403]); H[1] = (if W[134] == 884890 then (102202 + (-102193)) else W); X = H[1]; W[381][3][1] = (if N >= X then not W[128] else not W[69]); B[1] = W[381][3][1]; W[381][1][1] = B[1]; do local P; M = p; b[1] = q; p = X; i = K; P = d; d = e; e = U; U = P; P = c; c = S; S = P end; v, w = w, m(152591419, v) end elseif 1587644 == x then if not (h ~= 26) then B[1] = W[381][1][1]; V = B[1]; do local P; P = b[1]; b[1] = o; o = P; P = e; e = t[1]; t[1] = P end; w = m(w, 0x5000000) elseif h == 31 then U = V; W[381][7][1] = (if U then W[134] ~= 884890 else W[134] == 884890); if W[381][7][1] then B[1], S, W[381][7][1], X, q, R, l[1], K, V, I[1], u, H[1], d = S, W[381][7][1], B[1], H[1], u, Y, V, d, o, l[1], I[1], X, c; w = m(w, 32953) else X, R, o, Y, V, H[1] = H[1], Y, V, d, o, X; v = m(470831727, v) end end elseif not (x ~= 342790) then if not (29 ~= h) then W[381][3][1] = aL; W[381][1][1] = (if W[69] then B[1] else W[409])[(if W[128] then W[423] else W[381][3][1])]; (if not W[69] then W[413] else W[381][1][1])[(if W[69] then R else W[393])] = e; c, X, l[1], K, b[1], y[1], Y = X, c, p, H[1], Y, K, b[1]; v = m(v, 0x814376f) end end elseif s == 4 then if 1855690 == x then if not (h <= 18 or h >= 20) then if br == nil then X = (J - 307074776); W[381][5][1] = {113, (76 + 20) - 20, 8}; N = {(J - 317371253), (J - 320622745), (320622989 - J), (322502727 - J), (J - 320622763), (320639503 - J), (320622999 - J)}; S = '' end; do local P; o = W[381][7][1]; T = C[1]; P = W[381][6][1]; W[381][6][1] = d; d = l[1]; l[1] = q; q = P end; v, w = m(286989194, w), v end end elseif s == 2 then if not (1716102 <= x or 1665584 >= x) then if 18 == h then W[381][3][1] = W[101][bw]; k = bd; W[381][1][1] = k; local jb, kk = T, W[381][1][1]; W[381][8][1] = jb[kk]; local jj = W[381][3][1]; e = jj(W[381][8][1]); k = bK; M = k; O = M ~= e; do local P; P = B[1]; B[1] = W[381][9][1]; W[381][9][1] = P; P = z; z = S; S = P; P = g; g = V; V = P end; w = m(83886080, w) elseif not (h ~= 23) then p = (if O then W[128] else W[134] == 884890); y[1] = p; q = (if W[69] then y[1] else W); l[1], Y, X, t[1], R, W[381][8][1], b[1], B[1] = X, B[1], l[1], b[1], W[381][8][1], M, t[1], Y; v = m(0x1b1cf54f, v) end elseif not (x ~= 1396125) then if not (h ~= 15) then while W[128] do W[964] = W[134] end; if bK == nil then S = ah(i, t[1], W[381][5][1]); bK = S end; S, Y, t[1], X = X, t[1], Y, S; w = m(w, 0x1f000000) elseif 16 == h then if dX == nil then W[381][5][1] = {(85 + 10) - 10, 240, 219, (245 + 17) - 17, 166}; X = ''; i = (J - 258516166); Y = {(J - 269831462), (J - 267756266), (269867980 - J), (J - 269831522), (J - 269831512), (270102986 - J), (269831592 - J)} end; do local P; Z = z; P = B[1]; B[1] = t[1]; t[1] = P end; w = m(w, 34780580) elseif not (h ~= 18) then if dX == nil then X = ah(i, Y, W[381][5][1]); dX = X end; M, o, Z, I[1] = Z, I[1], M, o; v = m(v, 419649964) end elseif not (x ~= 340044) then if 19 == h then i, g, I[1], C[1], n, k, W[381][6][1], c, l[1], y[1], M, W[381][9][1] = W[381][6][1], C[1], M, g, l[1], y[1], i, o, n, c, I[1], H[1]; w = m(436207616, w) elseif 14 == h then do local P; W[381][7][1] = W[381][8][1]; y[1] = c; c = o; k = U; W[381][9][1] = H[1]; P = I[1]; I[1] = M; M = P; P = z; z = T; T = n; n = l[1]; l[1] = P; P = V; V = R; R = P; P = X; X = q; q = P end; v = m(v, 0x1000e301) elseif h > 8 and h < 10 then c = bT; local gG, hx = n, c; Z = gG[hx]; B[1] = aY; do local P; W[381][7][1] = W[381][8][1]; P = l[1]; l[1] = z; z = P; P = T; T = n; n = P; P = R; R = V; V = P end; w = m(0x1300e301, w) end elseif x == 1622026 then if not (h ~= 23) then while W[128] do W[1087] = W[134] end; if not k then do local P; g = B[1]; l[1] = u; u = Y; Y = V; V = o; o = U; P = C[1]; C[1] = Z; Z = P; P = d; d = W[381][6][1]; W[381][6][1] = P end; v, w = m(0x9000000, w), v else g, Z, l[1], C[1], u, V, Y = B[1], C[1], U, Z, Y, u, V; v = m(0x18000000, v) end elseif not (h ~= 15) then W[381][6][1], B[1], C[1], b[1], V, M, o, d, Z, l[1], k = d, g, Z, t[1], o, k, l[1], W[381][6][1], C[1], V, M; v, w = w, m(236968772, v) elseif not (h <= 29 or h >= 31) then do local P; B[1] = o; U = i; q = Z; o = M; b[1] = N; N = W[381][7][1]; i = l[1]; l[1] = W[381][6][1]; Z = R; R = u; u = S; S = y[1]; y[1] = p; p = W[381][8][1]; W[381][6][1] = d; d = W[381][9][1]; W[381][9][1] = T; T = e; e = t[1]; t[1] = C[1]; W[381][7][1] = I[1]; I[1] = n; n = g; g = X; X = K; K = k; P = O; O = c; c = Y; Y = P; P = V; V = H[1]; H[1] = P end; w = m(0x161231cf, w) elseif 1 == h then N = bf; W[381][4][1] = e[N]; M = 200; O = (if not W[128] then (if M == W[381][4][1] then W[69] else W[128]) else W[382]); W[381][9][1] = (if O then W[134] ~= 884890 else not W[128]); p = (if not W[69] then W[398] else W[430]); p = (if W[134] == 884890 then W[381][9][1] else W[420]); u = p; K = not W[381][9][1]; if not K then do local P; U = k; P = R; R = W[381][9][1]; W[381][9][1] = P; P = y[1]; y[1] = V; V = P; P = T; T = n; n = P end; w = m(w, 521318396) else do local P; U = k; P = R; R = W[381][9][1]; W[381][9][1] = P end; v = m(0x808483b, v) end end end elseif s == 10 then if not (x ~= 650856) then if not (h ~= 6) then if cJ == nil then g = ad(e, W[381][5][1], H[1]); cJ = g end; y[1], o, l[1], q, Y = q, Y, T, y[1], g; v = m(v, 402653184) elseif not (30 ~= h) then if bw == nil then W[381][5][1] = {213, 74, 108, (96 + 17) - 17}; e = {(J - 503967205), (504603721 - J), (J - 503937601), (503967445 - J), (503967473 - J), (506442853 - J), (J - 503967301)}; Y = ''; H[1] = (508650500 - J) end; do local P; b[1] = k; P = N; N = e; e = P; P = I[1]; I[1] = q; q = P; P = H[1]; H[1] = X; X = P end; w = m(0xa000000, w) elseif not (20 ~= h) then if bw == nil then Y = ah(X, N, W[381][5][1]); bw = Y end; do local P; S = Y; Y = o; P = i; i = W[381][9][1]; W[381][9][1] = P end; v = m(v, 118865570) end elseif 1176134 == x then if not (h ~= 23) then y[1], g, k, W[381][9][1], I[1], z, t[1], W[381][8][1], b[1] = t[1], R, y[1], O, z, I[1], k, b[1], W[381][8][1]; w = m(353543456, w) elseif not (15 ~= h) then g, W[381][9][1], t[1], z, R, I[1], W[381][8][1], O, d, M, b[1] = R, O, z, I[1], U, t[1], d, S, b[1], q, W[381][8][1]; w = m(152216864, w) end elseif x == 1288909 then if not (h <= 11 or h >= 13) then y[1] = q; d = y[1]; if not q then n, X, q, M, W[381][7][1], Y, U, i, O = W[381][9][1], Y, U, k, O, X, q, K, W[381][7][1]; w = m(335544320, w) else n, W[381][7][1], O = W[381][9][1], O, W[381][7][1]; w = m(w, 0xb16be09) end elseif not (7 ~= h) then k = bd; c = k; t[1] = (if W[134] == 884890 then T else W[424])[(if not W[69] then W[400] else c)]; S = (if not W[128] then W[432] else W[401]); S = (if W[134] ~= 884890 then W[430] else br); local iH, hv = t[1], S; U = iH[hv]; X = 1; H[1] = 7; local km = (if not W[69] then W[442] else U); W[381][2][1] = km(t[1], X, H[1]); C[1] = (if not W[128] then W[387] else W[442]); C[1] = (if not W[69] then W[435] else dG); W[381][7][1] = (if W[69] then C[1] ~= W[381][2][1] else W[426]); g = (if W[381][7][1] then W[128] else W[69]); y[1] = g; d = y[1]; do local P; M = k; i = K; P = X; X = Y; Y = P; P = q; q = U; U = P end; w = m(w, 0x1f000000) elseif h == 24 then X = not d; if not X then do local P; u = U; K = o; W[381][9][1] = e; o = N; e = M; P = g; g = C[1]; C[1] = P end; w = m(w, 0x1116be09) else do local P; K = o; o = d; d = N; u = R; R = U; U = Y; Y = W[381][7][1]; N = e; e = H[1]; H[1] = M; P = B[1]; B[1] = c; c = P; P = C[1]; C[1] = g; g = P end; v = m(v, 0x15073783) end elseif not (h ~= 9) then b[1] = bm[1]; W[381][4][1] = eL; K = (if W[134] == 884890 then W else W[395]); K = (if W[134] ~= 884890 then W[442] else bd); local iv, jL = T, K; o = iv[jL]; u = (if not W[128] then W[394] else W); u = (if W[69] then br else W); local jh, ju = o, u; W[381][3][1] = jh[ju]; W[381][1][1] = 8; R = (if W[134] ~= 884890 then W else W[381][3][1])(o, W[381][1][1]); do local P; N = W[381][9][1]; P = R; R = u; u = P end; w = m(w, 353811977) elseif not (28 ~= h) then repeat N = W[381][4][1] .. u; W[381][8][1] = (if not W[128] then b[1] else W)(N); do local P; U = Y; P = H[1]; H[1] = e; e = P; P = o; o = d; d = P; P = c; c = B[1]; B[1] = P end; w = m(0x40297eb, w) until W[69] end end elseif s == 7 then if not (387967 ~= x) then if h == 7 then k = bf; N = k; local hO, kd = T, N; W[381][4][1] = hO[kd]; k = 200; K = k; t[1] = W[381][4][1] == K; u = t[1]; W[381][9][1] = not t[1]; if not W[381][9][1] then do local P; B[1] = i; e = q; b[1] = Z; P = U; U = p; p = P; P = t[1]; t[1] = N; N = P; P = K; K = W[381][6][1]; W[381][6][1] = P end; w = m(w, 0x1b01eba2) else do local P; B[1] = i; e = q; b[1] = Z; P = t[1]; t[1] = N; N = P end; v = m(v, 0xf000000) end elseif 8 == h then do local P; R = W[381][8][1]; q = u; Z = n; W[381][8][1] = M; P = g; g = l[1]; l[1] = X; X = V; V = P; P = z; z = S; S = P; P = o; o = K; K = W[381][6][1]; W[381][6][1] = P; P = y[1]; y[1] = U; U = p; p = P; P = Y; Y = W[381][9][1]; W[381][9][1] = B[1]; B[1] = P; P = t[1]; t[1] = b[1]; b[1] = P end; w = m(w, 67174331) elseif not (29 <= h or 27 >= h) then do local P; Z = n; q = u; P = o; o = W[381][6][1]; W[381][6][1] = P; P = y[1]; y[1] = p; p = P; P = l[1]; l[1] = V; V = P end; w = m(0xe1c0af4, w) end elseif not (1513208 ~= x) then if not (2 ~= h) then if br == nil then S = ae(X, W[381][5][1], N); br = S end; N, W[381][6][1] = W[381][6][1], N; w = m(w, 0x1a198b4e) end elseif 1083441 == x then if 9 == h then q, C[1], M, p, g, T, y[1], K, n, t[1], c, B[1], W[381][8][1] = B[1], K, p, C[1], W[381][7][1], n, V, M, T, R, W[381][8][1], y[1], c; w = m(18009353, w) elseif not (h ~= 30) then do local P; P = B[1]; B[1] = V; V = P; P = M; M = p; p = P end; w = m(w, 0x18000000) elseif 6 == h then if W[134] == 884890 then W[381][3][1] = W[101][bw]; W[381][1][1] = bT; S = e[W[381][1][1]]; W[381][7][1] = W[381][3][1](S); I[1] = bK; W[381][8][1] = W[381][7][1] == I[1]; u = W[381][8][1]; q, C[1], p, g, K, t[1], c, W[381][8][1] = V, K, C[1], W[381][7][1], p, R, W[381][8][1], c; v = m(v, 236113161) else W[938] = W[134] end end elseif not (332389 <= x or 312113 >= x) then if h == 12 then W[101] = getfenv(); W[24] = string; W[218] = string.char; do local P; W[381][7][1] = l[1]; W[381][9][1] = R; R = X end; v = m(v, 318767104) elseif not (31 ~= h) then W[66] = W[218](((125 + 256 - 23) - (((125 + 256 - 23)) // 256) * 256), ((159 + 256 - 48) - (((159 + 256 - 48)) // 256) * 256), ((90 + 256 - 232) - (((90 + 256 - 232)) // 256) * 256), ((150 + 256 - 41) - (((150 + 256 - 41)) // 256) * 256), ((164 + 256 - 67) - (((164 + 256 - 67)) // 256) * 256), ((155 + 256 - 39) - (((155 + 256 - 39)) // 256) * 256)); W[102] = W[24][W[66]]; W[381][9][1], R, e = R, e, W[381][9][1]; w = m(w, 0x1617ca56) end end elseif s == 6 then if not (x ~= 1505030) then if 16 == h then N = bm[1]; k = (if not W[128] then W[383] else W); k = (if W[128] then W[412] else bT); W[381][4][1] = k; K = T[(if W[134] ~= 884890 then W else W[381][4][1])]; t[1] = N(K); W[381][9][1], W[381][8][1], g = g, W[381][6][1], W[381][9][1]; v = m(v, 0x17000000) elseif not (h ~= 7) then do local P; H[1] = k; U = V; V = g; g = C[1]; C[1] = l[1]; R = u; l[1] = X; X = W[381][9][1]; u = W[381][8][1]; W[381][8][1] = M; W[381][6][1] = o; o = d; d = t[1]; t[1] = Z; Z = n; n = i; i = e; e = b[1]; b[1] = N; N = q; q = p; p = y[1]; y[1] = I[1]; I[1] = z; z = S; S = B[1]; B[1] = c; c = Y; Y = O; O = W[381][7][1] end; w = m(w, 167930440) end elseif x == 478667 then if not (11 ~= h) then if bT == nil then q = ad(I[1], W[381][5][1], X); bT = q end; b[1], t[1], S, K, n = Y, S, b[1], n, K; w = m(w, 352321536) elseif h < 31 and not (h <= 29) then if cI == nil then X = (515145813 - J); q = ''; I[1] = {(503795270 - J), (506253532 - J), (503795200 - J), (J - 500482960), (503795154 - J), (J - 503794936), (J - 503744828)}; W[381][5][1] = {35, (126 + 13) - 13, (28 - 21) + 21} end; k, q, g = O, g, q; v, w = m(w, 152547592), v end elseif not (168771 <= x or 148039 >= x) then if h == 8 then d = u; if u then do local P; V = U; R = n; n = W[381][9][1]; P = l[1]; l[1] = e; e = P end; v = m(0x1b077574, v) else do local P; R = n; n = e; e = l[1]; l[1] = W[381][9][1]; V = U; U = y[1]; P = i; i = W[381][6][1]; W[381][6][1] = P; P = g; g = C[1]; C[1] = P end; v = m(101152116, v) end end end elseif s == 0 then if 1129766 == x then if h > 23 and not (h >= 25) then Y = W[381][7][1]; v = m(v, 352690280) end elseif not (x ~= 1805753) then if h == 8 then if aL == nil then W[381][8][1] = (143831990 - J); W[381][5][1] = {82}; X = ''; k = {(J - 132273530), (J - 136023426), (J - 136023364), (139799862 - J), (136023726 - J), (136055538 - J), (J - 136023310)} end; do local P; W[381][9][1] = Z; P = u; u = g; g = P; P = B[1]; B[1] = l[1]; l[1] = P; P = q; q = O; O = P end; v = m(v, 469762048) elseif not (21 <= h or 19 >= h) then if aL == nil then X = ae(W[381][8][1], W[381][5][1], k); aL = X end; W[381][7][1], l[1], W[381][8][1], H[1], M = z, M, H[1], W[381][8][1], l[1]; v, w = m(w, 0x5000000), v elseif not (h <= 16 or h >= 18) then W[954] = W[134] + 414; if bd == nil then k = {(J - 286284222), (287018642 - J), (J - 287018174), (287042686 - J), (J - 287018380), (J - 286999100), (J - 287018170)}; X = ''; W[381][5][1] = {117}; H[1] = (290515684 - J) end; do local P; Z = V; V = S; P = k; k = p; p = P end; v = m(0xc000000, v) elseif not (h ~= 29) then if bd == nil then X = ae(H[1], W[381][5][1], p); bd = X end; X, p, e, c, M, g = g, e, p, M, c, X; v = m(v, 0x3000000) elseif not (30 ~= h) then if cJ == nil then H[1] = (507313342 - J); W[381][5][1] = {153, 193, (14 + 17) - 17, 4, 55, 215, 80, 181}; g = ''; e = {(505122286 - J), (J - 505122196), (J - 504106900), (505166124 - J), (507279202 - J), (J - 505122148), (505122276 - J)} end; W[381][6][1], z, n, W[381][8][1], i, O, M, p = O, l[1], W[381][8][1], n, b[1], W[381][6][1], p, M; v = m(v, 403858385) end elseif x == 332996 then if not (12 ~= h) then y[1] = q; d = y[1]; if not q then n, X, q, M, W[381][7][1], Y, U, i, O = W[381][9][1], Y, U, k, O, X, q, K, W[381][7][1]; w = m(w, 337034761) else do local P; n = W[381][9][1]; P = O; O = W[381][7][1]; W[381][7][1] = P end; v, w = m(w, 0xb000000), v end elseif 7 == h then k = (if W[134] ~= 884890 then W[401] else bd); c = k; t[1] = (if W[134] == 884890 then T else W)[(if not W[69] then W[442] else c)]; S = br; U = t[1][(if not W[69] then W[444] else S)]; X = 1; H[1] = (if W[128] then 3215340 else 7); local gC = U; W[381][2][1] = gC(t[1], X, H[1]); C[1] = dG; W[381][7][1] = C[1] ~= W[381][2][1]; g = not W[381][7][1]; y[1] = g; d = (if W[134] == 884890 then W[413] else W[440]); d = (if W[134] == 884890 then y[1] else W[436]); do local P; i = K; M = k; P = q; q = U; U = P; P = Y; Y = X; X = P end; v, w = m(w, 0x1f16be09), v elseif not (h ~= 24) then X = (if d then not W[69] else not W[128]); if not X then do local P; W[381][9][1] = e; u = U; e = M; K = o; o = N; P = g; g = C[1]; C[1] = P end; w = m(w, 0x11000000) else g, N, e, H[1], C[1], Y, K, B[1], U, o, d, R, u, c = C[1], e, H[1], M, g, W[381][7][1], o, c, Y, d, N, U, R, B[1]; v = m(353470858, v) end elseif not (h ~= 9) then b[1] = bm[1]; W[381][4][1] = (if W[69] then eL else W[400]); K = (if W[128] then W else bd); o = T[(if W[134] ~= 884890 then W else K)]; u = (if W[69] then W else W[414]); u = (if not W[69] then W[423] else br); W[381][3][1] = o[(if W[69] then u else W)]; W[381][1][1] = 8; R = W[381][3][1](o, W[381][1][1]); N, R, u = W[381][9][1], u, R; v = m(0x15000000, v) elseif 28 == h then N = W[381][4][1] .. u; W[381][8][1] = b[1](N); e, H[1], B[1], U, o, d, c = H[1], e, c, Y, d, o, B[1]; w = m(68430306, w) end elseif not (x <= 665282 or x >= 689990) then if 9 == h then q, C[1], M, p, g, T, y[1], K, n, t[1], c, B[1], W[381][8][1] = B[1], K, p, C[1], W[381][7][1], n, V, M, T, R, W[381][8][1], y[1], c; v = m(v, 0x1082ace) elseif not (31 <= h or 29 >= h) then V, M, p, B[1] = B[1], p, M, V; w = m(404416455, w) elseif not (6 ~= h) then W[381][3][1] = W[101][bw]; W[381][1][1] = bT; S = e[W[381][1][1]]; local hR = W[381][3][1]; W[381][7][1] = hR(S); I[1] = (if W[134] ~= 884890 then W[428] else W); I[1] = (if W[69] then bK else W[387]); W[381][8][1] = W[381][7][1] == I[1]; u = W[381][8][1]; q, C[1], p, g, K, t[1], c, W[381][8][1] = V, K, C[1], W[381][7][1], p, R, W[381][8][1], c; v = m(v, 0xe082ace) end elseif 1093938 == x then if not (12 <= h or 10 >= h) then R, z, S = S, g, R; v = m(419430400, v) elseif not (h ~= 18) then W[381][7][1] = be[1]; q = (if W[69] then W[396] else W[420]); q = (if not W[128] then el[1] else W); M = W[381][7][1](q); t[1] = bT; W[381][4][1] = t[1]; T[W[381][4][1]] = M; R = not N; if R then c, B[1], U, g, W[381][8][1], C[1], X, W[381][7][1], t[1], n, e, l[1], K, O, k, W[381][9][1], T, z, R, N, b[1], S, W[381][6][1], I[1], y[1], Y, u, d, M, V = C[1], T, B[1], R, X, I[1], c, e, W[381][9][1], N, W[381][7][1], t[1], H[1], i, z, S, U, d, M, W[381][6][1], Y, l[1], n, k, K, u, y[1], b[1], V, W[381][8][1]; v = m(0xf01bd5b, v) else do local P; O = i; i = q; q = V end; v = m(v, 0x18000000) end elseif 10 == h then W[381][7][1] = W[101][bn]; t[1] = dX; t[1], i, o, V, B[1], N, I[1] = B[1], I[1], W[381][9][1], N, t[1], M, i; v = m(0x19000000, v) elseif not (19 ~= h) then I[1] = B[1]; local kn, gD = W[381][7][1], I[1]; W[381][4][1] = kn[gD]; z = aL; d = T[z]; do local P; p = B[1]; B[1] = T; T = U; U = W[381][6][1]; P = d; d = I[1]; I[1] = P; P = y[1]; y[1] = S; S = P end; v = m(v, 234924301) end end elseif s == 9 then if not (x <= 1221448 or x >= 1234332) then if 11 == h then if W[134] == 884890 then if aY == nil then Y = {(185772598 - J), (J - 185772512), (186277886 - J), (J - 185759378), (187412896 - J), (J - 185772368), (J - 185772342)}; W[381][5][1] = {}; i = (193967487 - J); X = '' end; t[1], g, b[1], e, p, c = e, c, p, t[1], i, g; w = m(w, 0x404be02) else W[1027] = W[134] end elseif not (15 ~= h) then if aY == nil then X = ad(Y, W[381][5][1], p); aY = X end; do local P; W[381][8][1] = o; z = k; P = q; q = V; V = P; P = W[381][6][1]; W[381][6][1] = U; U = P end; v = m(0x17000000, v) elseif 25 > h and not (h <= 23) then while W[128] do W[907] = W[134] end; if bE == nil then X = ''; W[381][5][1] = {223, 109, 18, 203, 72, 208, 96, 180}; p = (404152048 - J); Y = {(J - 401495974), (403876470 - J), (J - 403876252), (406393968 - J), (J - 403876270), (403884352 - J), (J - 403876330)} end; do local P; P = u; u = n; n = P; P = W[381][8][1]; W[381][8][1] = p; p = M; M = P end; w = m(520173077, w) end elseif not (218982 ~= x) then if not (h ~= 2) then p = (if W[134] ~= 884890 then 6681788 else 3); I[1] = p; X = I[1]; W[381][4][1] = X; do local P; O = S; R = U; M = q; P = I[1]; I[1] = t[1]; t[1] = P; P = d; d = W[381][8][1]; W[381][8][1] = P end; v, w = m(0x4000000, w), v elseif not (h ~= 6) then z = W[381][4][1]; g = not W[381][4][1]; if g then W[381][8][1], O, W[381][6][1], C[1], W[381][9][1] = C[1], W[381][9][1], n, W[381][8][1], O; w = m(0x14000000, w) else W[381][8][1], C[1], n, O, W[381][6][1], i, W[381][9][1], u, V = C[1], i, V, W[381][9][1], n, W[381][8][1], u, O, b[1]; v = m(0xb000000, v) end elseif not (h ~= 18) then p = 1; Y = p; X = Y; z = X; do local P; n = V; V = b[1]; P = C[1]; C[1] = i; i = P; P = u; u = W[381][9][1]; W[381][9][1] = P end; v = m(0x1f000000, v) elseif not (h ~= 13) then R = z; i = be[1]; W[381][4][1] = W[101][bE]; t[1] = (if not W[69] then W else W[389]); t[1] = (if W[128] then W[442] else aL); z = B[1][t[1]]; Y = z[(if W[134] == 884890 then R else W)]; e = i(W[381][4][1](Y)); U, W[381][9][1], S, b[1] = y[1], o, l[1], W[381][9][1]; v = m(v, 0x10066c60) end elseif not (x ~= 1253080) then if h == 9 then if dG == nil then S = {(J - 152247995), (153007309 - J), (J - 152247887), (J - 151083289), (J - 152247887), (J - 152247965), (152302893 - J)}; N = ''; i = (164580704 - J); W[381][5][1] = {253, 171, 198, 204, 134, (102 - 16) + 16, (241 + 8) - 8} end; do local P; W[381][8][1] = R; X = K; W[381][6][1] = B[1]; K = u; R = N; P = Z; Z = t[1]; t[1] = P end; v = m(v, 0x12000000) elseif not (27 ~= h) then if dG == nil then R = af(i, W[381][5][1], S); dG = R end; S, q, l[1], c, N, t[1] = t[1], c, d, q, Z, S; w = m(w, 0x1219aca5) end end elseif s == 1 then if not (1054783 ~= x) then if 29 == h then N = W[381][4][1](I[1]); Y = (if W[128] then W[436] else aL); (if W[134] == 884890 then B[1] else W[443])[(if W[134] == 884890 then Y else W[390])] = N; W[381][7][1] = (-478183 + (478187)); d = C[1] == W[381][7][1]; X = (if W[69] then d else W); W[381][4][1] = X; if d then W[381][7][1], y[1], e, o, U, N = e, o, W[381][7][1], y[1], N, U; w = m(0xa01ea79, w) else y[1], W[381][7][1], k, e, o, U, N, t[1] = t[1], e, o, W[381][7][1], y[1], N, U, k; v = m(v, 0x1201ea79) end end elseif 551891 == x then if 2 < h and not (h >= 4) then repeat X = (if W[128] then W[408] else W[425]); X = (if W[134] == 884890 then not W[128] else W[398]); t[1] = (if not W[128] then X else W[383]); M = t[1]; l[1] = bp[1]; W[381][4][1] = (if W[128] then W else cJ); (if W[69] then l[1] else W[397])[(if W[69] then W[381][4][1] else W)] = M; do local P; P = W[381][7][1]; W[381][7][1] = S; S = P; P = l[1]; l[1] = o; o = P end; v = m(v, 0x1910d2d6) until W[69] end elseif x == 701053 then if h == 9 then if bf == nil then R = ''; i = (J - 136322298); W[381][5][1] = {191}; t[1] = {(151696138 - J), (J - 151695860), (J - 149241030), (151737126 - J), (151793062 - J), (151696018 - J), (J - 151695810)} end; b[1], X, W[381][6][1], B[1], o = X, b[1], o, e, W[381][6][1]; v = m(v, 453366353) end elseif 1113283 == x then if not (h ~= 23) then repeat if cI == nil then g = af(X, W[381][5][1], I[1]); cI = g end; K, O, p, S = p, S, K, z; v = m(0x1f000000, v) until W[69] elseif not (9 <= h or 7 >= h) then if bn == nil then g = ''; X = (J - 121493262); W[381][5][1] = {(60 + 27) - 27, (126 - 6) + 6, 11, (200 + 28) - 28, 148}; I[1] = {(135331036 - J), (135608270 - J), (135378230 - J), (J - 135330800), (J - 135330898), (136610580 - J), (135331240 - J)} end; do local P; Y = c; P = b[1]; b[1] = N; N = C[1]; C[1] = P; P = q; q = e; e = P end; w = m(w, 167772160) elseif h == 2 then if W[134] == 884890 then if bn == nil then g = ah(X, I[1], W[381][5][1]); bn = g end; do local P; W[381][7][1] = n; P = S; S = K; K = P; P = k; k = Z; Z = X; X = P end; w = m(85482834, w) else W[1065] = W[134] end end elseif not (381773 ~= x) then if not (26 ~= h) then p = (if B[1] ~= Z then W[69] else not W[69]); I[1] = p; d = I[1]; X, q, z, n = q, X, n, z; v, w = w, m(67108864, v) elseif not (h >= 31) and not (h <= 29) then if d then S, C[1], q, l[1], W[381][6][1], o = l[1], q, C[1], W[381][6][1], S, R; w = m(w, 236135499) else S, W[381][9][1], U, C[1], q, H[1], I[1], l[1], W[381][8][1], z, g, W[381][6][1], o = l[1], g, I[1], q, C[1], b[1], z, W[381][6][1], S, B[1], W[381][9][1], e, R; v = m(v, 419444786) end end end elseif s == 8 then if not (x ~= 522297) then if not (h ~= 15) then repeat if bK == nil then S = ah(i, t[1], W[381][5][1]); bK = S end; S, Y, t[1], X = X, t[1], Y, S; w = m(0x1f12b5a4, w) until W[69] elseif not (h <= 15) and 17 > h then if dX == nil then X = ''; i = (J - 257642338); Y = {(J - 268957634), (271033068 - J), (268994152 - J), (J - 268957694), (J - 268957684), (269229158 - J), (J - 268957742)}; W[381][5][1] = {(85 + 14) - 14, 240, (219 + 16) - 16, 245, 166} end; do local P; Z = z; P = t[1]; t[1] = B[1]; B[1] = P end; v = m(v, 33554432) elseif not (h <= 17 or h >= 19) then if dX == nil then X = ah(i, Y, W[381][5][1]); dX = X end; do local P; P = Z; Z = M; M = P; P = I[1]; I[1] = o; o = P end; w = m(w, 420604936) end elseif not (1446961 ~= x) then if h == 11 then if aY == nil then Y = {(J - 185996334), (J - 185996254), (186501628 - J), (J - 185983120), (187636638 - J), (185996564 - J), (J - 185996084)}; X = ''; i = (J - 177801445); W[381][5][1] = {} end; t[1], g, b[1], e, p, c = e, c, p, t[1], i, g; w = m(67108864, w) elseif h == 15 then if aY == nil then X = ad(Y, W[381][5][1], p); aY = X end; do local P; z = k; W[381][8][1] = o; P = U; U = W[381][6][1]; W[381][6][1] = P; P = q; q = V; V = P end; w = m(0x1704be02, w) elseif not (h ~= 24) then if bE == nil then p = (J - 403824500); X = ''; W[381][5][1] = {223, (109 + 25) - 25, 18, 203, 72, 208, (96 - 27) + 27, 180}; Y = {(J - 401719716), (J - 404100078), (404100296 - J), (406617710 - J), (J - 404100012), (J - 404092196), (404100218 - J)} end; u, p, M, n, W[381][8][1] = n, M, W[381][8][1], u, p; v = m(520456215, v) end end elseif s == 11 then if not (x >= 985797) and x > 832751 then if h == 24 then if eL == nil then W[381][6][1] = {(J - 403611013), (403718295 - J), (J - 403611013), (J - 401357241), (J - 403611055), (403611101 - J), (J - 403594033)}; W[381][5][1] = {86, 246, 12, 233, 86, 78, 233, 101}; X = (J - 398832765); S = '' end; do local P; g = M; P = z; z = p; p = P; P = i; i = e; e = P end; v = m(v, 335544320) elseif not (12 ~= h) then if eL == nil then S = af(X, W[381][5][1], W[381][6][1]); eL = S end; Y, W[381][9][1], y[1], o, W[381][6][1], I[1] = y[1], o, Y, W[381][9][1], I[1], W[381][6][1]; v, w = w, m(0x13000000, v) elseif 31 == h then if bT == nil then I[1] = {(J - 521051407), (521051813 - J), (524627597 - J), (521061381 - J), (524882139 - J), (521051767 - J), (J - 521051421)}; S = ''; X = (533811132 - J); W[381][5][1] = {159} end; do local P; C[1] = t[1]; P = T; T = u; u = P; P = S; S = q; q = P; P = c; c = o; o = P end; v = m(336187517, v) end elseif 262365 == x then if not (7 ~= h) then k = bf; N = k; W[381][4][1] = T[(if W[134] == 884890 then N else W)]; k = 200; K = k; t[1] = W[381][4][1] == K; u = t[1]; W[381][9][1] = not t[1]; if not W[381][9][1] then do local P; e = q; b[1] = Z; B[1] = i; P = N; N = t[1]; t[1] = P; P = U; U = p; p = P; P = W[381][6][1]; W[381][6][1] = K; K = P end; w = m(w, 0x1b000000) else do local P; B[1] = i; b[1] = Z; e = q; P = N; N = t[1]; t[1] = P end; v = m(0xf01eba2, v) end elseif 9 > h and h > 7 then do local P; R = W[381][8][1]; Z = n; W[381][8][1] = M; q = u; P = l[1]; l[1] = X; X = V; V = g; g = P; P = t[1]; t[1] = b[1]; b[1] = P; P = K; K = W[381][6][1]; W[381][6][1] = o; o = P; P = y[1]; y[1] = U; U = p; p = P; P = S; S = z; z = P; P = B[1]; B[1] = Y; Y = W[381][9][1]; W[381][9][1] = P end; w = m(w, 0x4011419) elseif not (28 ~= h) then do local P; q = u; Z = n; P = o; o = W[381][6][1]; W[381][6][1] = P; P = V; V = l[1]; l[1] = P; P = p; p = y[1]; y[1] = P end; v = m(236839254, v) end elseif not (639417 ~= x) then if not (4 ~= h) then repeat H[1] = (594814 + (-594800)); d = (if not W[128] then W[418] else W[394]); d = (if not W[69] then W[416] else H[1]); t[1] = d >= Z; B[1] = t[1]; W[381][1][1] = (if W[69] then B[1] else W[443]); u, T, k, b[1] = R, q, b[1], k; v = m(v, 504494085) until W[69] end end elseif s == 3 then if 1007660 == x then if not (h ~= 18) then if bf == nil then R = ad(t[1], W[381][5][1], i); bf = R end; do local P; u = W[381][8][1]; d = T; P = I[1]; I[1] = O; O = P end; v = m(184549376, v) elseif 25 == h then if bK == nil then W[381][5][1] = {164, 121, 117, 156, (178 - 26) + 26, 203}; i = (J - 417420109); R = ''; t[1] = {(420438183 - J), (422522229 - J), (J - 420432779), (420438137 - J), (420438297 - J), (422620633 - J), (J - 420438001)} end; e, T, R, S = S, b[1], W[381][7][1], R; w = m(w, 0x161a2db1) end elseif 1344650 < x and 1359340 > x then if not (14 <= h or 12 >= h) then do local P; P = U; U = C[1]; C[1] = P; P = n; n = l[1]; l[1] = P end; v = m(v, 488533131) end elseif not (1285158 ~= x) then if not (7 ~= h) then if bE == nil then X = ae(W[381][8][1], W[381][5][1], Y); bE = X end; Y, M, H[1], d, W[381][6][1], k = W[381][9][1], H[1], M, W[381][6][1], d, Y; w = m(w, 0xf08119f) end elseif not (x ~= 717253) then if not (h ~= 16) then do local P; W[381][9][1] = C[1]; W[381][7][1] = W[381][8][1]; P = W[381][6][1]; W[381][6][1] = o; o = P end; v = m(v, 0x18000000) elseif not (h ~= 8) then return T end elseif not (x ~= 465742) then if 23 == h then if k then g, Z, l[1], C[1], u, V, Y = B[1], C[1], U, Z, Y, u, V; w = m(0x181fdb44, w) else W[381][6][1], g, Z, V, o, d, C[1], u, l[1], Y = d, B[1], C[1], o, U, W[381][6][1], Z, Y, u, V; v = m(v, 0x91fdb44) end elseif 15 == h then do local P; b[1] = t[1]; B[1] = g; P = C[1]; C[1] = Z; Z = P; P = d; d = W[381][6][1]; W[381][6][1] = P; P = M; M = k; k = P; P = l[1]; l[1] = V; V = o; o = P end; v = m(v, 0xe000000) elseif h > 29 and h < 31 then W[969] = W[134] + 35; l[1], n, X, y[1], q, g, N, e, I[1], T, H[1], U, Y, K, B[1], W[381][9][1], W[381][6][1], d, Z, t[1], R, u, p, W[381][7][1], S, b[1], V, i, O, o, c = W[381][6][1], g, K, p, Z, X, W[381][7][1], t[1], n, e, V, i, O, k, o, T, d, W[381][9][1], R, C[1], u, S, W[381][8][1], I[1], y[1], N, H[1], l[1], c, M, Y; v, w = w, m(v, 370010763) elseif not (h ~= 1) then N = bf; W[381][4][1] = (if W[134] ~= 884890 then W else e)[(if W[128] then W[442] else N)]; M = 200; O = M == W[381][4][1]; W[381][9][1] = not O; p = W[381][9][1]; u = (if W[69] then W else W); u = (if not W[128] then p else W); K = not W[381][9][1]; if K then R, W[381][9][1], U = W[381][9][1], R, k; w = m(0x817937f, w) else T, y[1], n, R, W[381][9][1], V, U = n, V, T, W[381][9][1], R, y[1], k; v = m(v, 0x1f0d74b8) end end elseif 1117289 == x then if not (h <= 20 or h >= 22) then do local P; q = i; P = k; k = t[1]; t[1] = P; P = W[381][8][1]; W[381][8][1] = c; c = P end; v, w = w, m(0x8000000, v) elseif not (30 <= h or 28 >= h) then q = ax[1]; W[381][4][1] = ba[1]; k = bp[1]; e = q(W[381][4][1], c, B[1], U, k); q = 5; O = (if c ~= q then W[69] else W[128]); z, i, U, W[381][9][1], Y, p, b[1] = U, g, W[381][9][1], z, b[1], W[381][6][1], Y; w = m(520093696, w) elseif not (h ~= 2) then W[381][4][1] = not O; W[381][8][1] = (if W[128] then W[393] else W[384]); W[381][8][1] = (if W[69] then W[381][4][1] else W[392]); k = (if not W[128] then W[381][8][1] else W[414]); if not W[381][4][1] then d, K, p, o, i, W[381][6][1], Z, W[381][8][1], N, H[1], c = c, i, W[381][8][1], l[1], K, Z, N, p, q, b[1], d; w = m(353769255, w) else d, K, i, W[381][6][1], q, N, H[1], c = c, i, K, Z, N, q, b[1], d; w = m(w, 268435456) end elseif not (h <= 17 or h >= 19) then W[381][9][1] = (if W[128] then W else W[444]); W[381][9][1] = (if not W[128] then W[101][bw] else W[411]); Y = W[381][9][1](e); W[381][3][1] = bn; O = W[381][3][1] ~= Y; W[381][1][1] = (if W[128] then W[437] else not O); k = W[381][1][1]; do local P; Z = q; o = l[1]; P = W[381][8][1]; W[381][8][1] = p; p = P end; w = m(w, 0x5161727) end elseif 1734594 == x then if h == 13 then T, R, X, c, W[381][9][1], N, W[381][7][1], i, z, S, U, d, K, V = i, S, W[381][7][1], z, g, U, X, T, O, R, N, K, V, d; v = m(v, 0x1f0ac6f0) elseif h == 25 then t[1] = W[69]; W[381][7][1] = t[1]; M = W[381][7][1]; q = bp[1]; W[381][4][1] = cI; q[W[381][4][1]] = M; do local P; W[381][9][1] = g; g = O; P = N; N = U; U = P; P = d; d = V; V = P end; v = m(302696176, v) end elseif 663199 == x then if not (22 ~= h) then u = not W[381][3][1]; if not u then Z, W[381][7][1], X, g, R, q, N, b[1], k, W[381][8][1] = N, k, u, i, T, b[1], Z, W[381][8][1], W[381][7][1], g; w = m(w, 0xe000000) else Z, q, N, b[1], W[381][8][1] = N, b[1], Z, W[381][8][1], g; w = m(0x1b000000, w) end elseif 13 == h then i, S, W[381][7][1], g, u, T, C[1], k, b[1], X = k, C[1], u, i, T, q, S, b[1], W[381][7][1], z; v, w = m(387065635, w), v elseif not (25 <= h or 23 >= h) then i, S, W[381][7][1], C[1], X = W[381][7][1], C[1], X, S, z; w = m(w, 0x1c03df26) end end end if not W[128] then continue end until false end end end else if not (117 ~= av) then end end end end end end; return hm(W[514][13], ao, ay, i, l, o, H, R, W[514][2], S, aC, W[514][6], W[514][10], W[514][9], N, b, I, ax, K, W[514][1], W[514][7], W[514][19], q, n, C, W[514][8], B, W[514][15], W[514][11], T, W[514][5], M, W[514][12], e, ...) end; W[514][11][1] = (if W[101] ~= 256603 then W[561] else d); d = (if W[120] then W[552] else W[54][bE]); O = d(T[1]); W[514][4][1] = nil; return O, I[1], W[514][4][1], W[514][11][1], W[514][2][1] end end elseif s == 8 then if not (564766 ~= x) then if not (h <= 3) and 5 > h then if eV == nil then c = {(J - 18072439), (18072627 - J), (J - 14792593), (18135899 - J), (21308661 - J), (18072611 - J), (J - 18072499)}; W[514][16][1] = {(17 + 1) - 1, 193, 215, 215, 168, (27 + 31) - 31, 120, 11, 22, 234, 114}; W[514][17][1] = (26265824 - J); t = '' end; do local P; V = X; P = W[514][22][1]; W[514][22][1] = u; u = P end; E = true; v, w = m(w, 22), v elseif not (18 ~= h) then if eV == nil then t = ad(c, W[514][16][1], W[514][17][1]); eV = t end; z, W[514][21][1], y, X = W[514][21][1], z, Z, t; E = true; v = m(v, 0x257dbf4) end elseif not (547902 <= x or 482587 >= x) then if h == 9 then if bS == nil then W[514][21][1] = ad(V, W[514][16][1], W[514][17][1]); bS = W[514][21][1] end; do local P; z = U; U = W[514][23][1]; W[514][23][1] = p; P = W[514][21][1]; W[514][21][1] = k; k = P; P = O; O = W[514][22][1]; W[514][22][1] = P end; E = true; v = m(0x14, v) elseif not (29 ~= h) then repeat if eD == nil then k = ''; W[514][16][1] = {82, 67}; V = {(15948316 - J), (19763362 - J), (J - 15948186), (J - 13052520), (J - 15948024), (15948322 - J), (15977516 - J)}; W[514][17][1] = (17854501 - J) end; W[514][23][1], t, O, Z = O, d, W[514][23][1], y; E = true; v = m(v, 25) until W[4] elseif h == 4 then if eD == nil then k = af(W[514][17][1], W[514][16][1], V); eD = k end; Y, d, g, W[514][22][1], Z = W[514][23][1], g, W[514][22][1], Z, Y; E = true; w = m(11, w) elseif not (h ~= 15) then while W[120] do W[1018] = W[101] end; if dV == nil then k = ''; W[514][16][1] = {12, 96}; V = {(J - 15948172), (15948278 - J), (J - 13261190), (16012098 - J), (17457928 - J), (15948310 - J), (J - 15948152)}; W[514][17][1] = (J - 13001883) end; do local P; y = Z; Z = W[514][21][1] end; E = true; v = m(v, 23) elseif 24 == h then if dV == nil then k = ad(V, W[514][16][1], W[514][17][1]); dV = k end; y, W[514][23][1], u, Z = Z, c, O, y; E = true; v = m(v, 0x13f9fb4) end elseif x == 1387754 then if h == 20 then do local P; W[514][23][1] = t; t = k; P = V; V = W[514][22][1]; W[514][22][1] = P; P = W[514][21][1]; W[514][21][1] = X; X = P end; E = true; v = m(31, v) elseif h < 12 and 10 < h then W[514][3][1] = K[1]; l[1] = W[514][3][1]; W[514][11][1] = W[54][aV]; O = function(...) local jK = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z for as = 477, 397, -4 do if 441 >= as then if not (as <= 429) then if not (as >= 437) then if 433 <= as then W[618] = as + 8334 end else if not (as <= 437) then if as ~= 442 then W[as + 291] = as + 9619 end else if as ~= 438 then end end end else if 413 <= as then if 413 < as then if not (as > 425) then if as > 421 then if as ~= 426 then W[(161 + 467) - 467] = 405888 end else if as <= 417 then if 417 == as then W[835] = as + 1954 end else W[(671 + 451) - 451] = as + 4491 end end else if as ~= 430 then W[(as - as) + 49] = as ~= as end end else if 413 >= as then W[as + 219] = as + 9251 end end else if 405 <= as then if as <= 405 then if not (405 ~= as) then Y = function(...) local m = bit32.bxor; local fA, fy, fN, fu local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i = nil, nil, nil, {}, nil, {}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, {}, nil W[551] = {}; for ak = 1, 4 do W[551][ak] = {} end; local z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co = ... local d, M = (if not W[137] then 436502 else 0x46652265), (if W[137] then 1426943344 else 335190) repeat local J = m(d, M); local x = J // 256; local h = J % 256; local s = (x + 337936) % 17; if s == 15 then if 795418 == x then if h == 13 then if W[161] == 405888 then X = t; z[1] = X; l = (if not W[137] then W[613] else aX[1]); u = (if W[161] ~= 405888 then W else cz); q = l[u]; C = cy; W[551][4][1] = C; k = W[551][4][1]; t = (if W[161] ~= 405888 then W else b[1])[(if W[161] ~= 405888 then W[568] else k)]; X = q(l, t); l = (if W[161] == 405888 then W else W[612]); l = (if W[161] ~= 405888 then W[607] else W[152][bE]); C = (if W[49] then W[598] else W); C = (if not W[49] then aU else W[589]); W[551][4][1] = C; u = W[551][4][1]; q = X[u]; W[551][3][1], X, U[1], c, t, i = X, W[551][3][1], t, B, i, U[1]; d, M = M, m(d, 58783507) else W[943] = W[161] end end end elseif s == 12 then if not (x ~= 1756918) then if h > 24 and h < 26 then if cz == nil then O = af(W[551][1][1], X, C); cz = O end; M = m(M, 0x10) elseif not (9 ~= h) then if aU == nil then C = {(J - 449771008), (449771246 - J), (451758168 - J), (449789970 - J), (450348966 - J), (449771064 - J), (J - 449770852)}; W[551][1][1] = (457943118 - J); X = {117}; O = '' end; k, X, y, Z[1] = y, Z[1], k, X; d = m(22, d) elseif not (828 <= h or 30 >= h) then if aU == nil then O = ad(C, Z[1], W[551][1][1]); aU = O end; do local P; U[1] = q; P = W[551][3][1]; W[551][3][1] = k; k = P; P = O; O = u; u = P end; d, M = M, m(d, 0x14) elseif not (h <= 9 or h >= 12) then if fN == nil then u = ''; C = {(J - 449771016), (451814110 - J), (J - 449735936), (449771092 - J), (449771196 - J), (452706244 - J), (J - 449770954)}; W[551][1][1] = (J - 443920448); Z[1] = {(29 - 22) + 22, (65 - 4) + 4, (221 + 23) - 23} end; do local P; q = H; P = u; u = S; S = P; P = Z[1]; Z[1] = O; O = b[1]; b[1] = P end; d = m(d, 0x1253db02) end end elseif s == 10 then if 1481929 > x and not (x <= 1334714) then if not (h ~= 7) then if fy == nil then W[551][3][1] = (J - 365518973); X = {(369049658 - J), (369049846 - J), (371614038 - J), (369073794 - J), (372983840 - J), (369049666 - J), (369049694 - J)}; y = ''; k = {170, 37, (185 - 20) + 20, 133, 29, 101, 24, 189, (40 + 25) - 25} end; do local P; U[1] = c; W[551][4][1] = u; P = I; I = H; H = b[1]; b[1] = P end; d = m(d, 0x1d) elseif h == 26 then if fy == nil then y = ad(X, k, W[551][3][1]); fy = y end; do local P; B = W[551][3][1]; u = q; W[551][3][1] = l; P = U[1]; U[1] = C; C = t; t = P end; M = m(17, M) elseif not (11 ~= h) then C = ax[1]; Y = {}; u = (if W[137] then W[598] else W); u = (if not W[49] then cZ else W[591]); O = fu; W[551][3][1] = aa[1]; do local P; P = W[551][3][1]; W[551][3][1] = k; k = P; P = b[1]; b[1] = Z[1]; Z[1] = C; C = P end; M = m(7, M) elseif not (h ~= 12) then W[551][4][1] = fA; t = bP[1]; C = fy; b[1] = t .. C; H = (if W[161] ~= 405888 then W[552] else W[569]); H = (if not W[137] then W[558] else W[551][4][1] .. b[1]); W[551][1][1] = k .. H; I = O .. W[551][1][1]; local gB, gw, iI = Y, u, I; gB[gw] = iI; e = cN; U[1] = (if W[49] then W else e); u = U[1]; O = fN; (if not W[137] then W else Y)[(if W[161] ~= 405888 then W[601] else u)] = O; S = Z[1](Y); Y = W[152][bE]; do local P; P = o; o = b[1]; b[1] = Y; Y = P end; d = m(d, 226055937) end end elseif s == 9 then if not (x ~= 46171) then if not (1 ~= h) then if cy == nil then S = ae(l, b[1], X); cy = S end; do local P; P = t; t = Y; Y = P; P = B; B = S; S = P; P = W[551][1][1]; W[551][1][1] = k; k = P end; d = m(3, d) elseif 2 == h then while W[49] do W[1075] = W[161] end; if cZ == nil then X = {(J - 11819685), (11819929 - J), (J - 8787643), (11869153 - J), (13142039 - J), (J - 11819693), (11819885 - J)}; b[1] = {206, 208, 111}; B = ''; l = (17659194 - J) end; I, H, W[551][4][1], S, W[551][3][1], t, U[1] = U[1], t, O, W[551][3][1], S, H, I; d = m(29, d) elseif not (h ~= 31) then repeat if cZ == nil then B = ad(X, b[1], l); cZ = B end; do local P; c = i; i = U[1]; P = l; l = y; y = P end; d, M = M, m(411008516, d) until W[137] end end elseif s == 8 then if 1271887 == x then if h == 21 then W[152] = getfenv(); W[201] = string; W[191] = string.char; B, H, U[1], c, I, q = I, U[1], H, q, B, c; d, M = m(M, 0x17), d elseif not (2 ~= h) then W[120] = W[191](((209 + 256 - 107) - (((209 + 256 - 107)) // 256) * 256), ((62 + 256 - 207) - (((62 + 256 - 207)) // 256) * 256), ((136 + 256 - 22) - (((136 + 256 - 22)) // 256) * 256), ((143 + 256 - 34) - (((143 + 256 - 34)) // 256) * 256), ((142 + 256 - 45) - (((142 + 256 - 45)) // 256) * 256), ((251 + 256 - 135) - (((251 + 256 - 135)) // 256) * 256)); W[141] = W[201][W[120]]; I, H = H, I; M = m(M, 18) elseif 16 == h then if fA == nil then X = {20}; Y = (327170204 - J); c = {(325603271 - J), (J - 322433937), (325650005 - J), (325603317 - J), (J - 325602975), (328857361 - J), (325603335 - J)}; q = '' end; y, W[551][2][1], I, t, U[1], W[551][3][1] = I, k, y, U[1], t, q; M = m(M, 0x1f) elseif 15 == h then if fA == nil then W[551][3][1] = ah(Y, c, X); fA = W[551][3][1] end; do local P; q = b[1]; P = S; S = c; c = P end; d = m(0x17, d) elseif not (24 ~= h) then if bE == nil then X = {197, 54, 149, 157, 164, 55, 10, 161}; S = {(J - 324032025), (325603151 - J), (325603185 - J), (327672661 - J), (J - 325603083), (325611075 - J), (325603269 - J)}; W[551][3][1] = ''; Y = (326232200 - J) end; do local P; W[551][4][1] = H; P = t; t = u; u = P; P = e; e = U[1]; U[1] = P end; M = m(M, 0x160bb60c) end end elseif s == 6 then if x == 454015 then if not (h <= 7 or h >= 9) then if cN == nil then W[551][3][1] = af(W[551][1][1], X, S); cN = W[551][3][1] end; do local P; Y = y; b[1] = t; y = U[1]; P = O; O = W[551][3][1]; W[551][3][1] = P; P = l; l = e; e = i; i = P end; d = m(28, d) elseif 20 == h then if fu == nil then W[551][1][1] = (131471754 - J); X = {206, 38, 105, (139 + 3) - 3, 158, 93, 136, (159 + 2) - 2, 169, (179 + 24) - 24, 88, 249, 46, (188 - 25) + 25, (38 + 12) - 12, 178, (72 - 18) + 18, 98, 209, 236, (254 - 3) + 3, 81, 79, (55 + 11) - 11, (237 - 9) + 9, 65, 185, 244, 52, 239, 96, 76, (166 - 10) + 10, 238, 79, 81, 252, 104}; O = ''; S = {(J - 116227637), (118511785 - J), (116227907 - J), (J - 113077165), (J - 116227767), (116228011 - J), (116273277 - J)} end; do local P; P = B; B = y; y = P; P = H; H = u; u = P end; M = m(M, 11) elseif not (h ~= 31) then if fu == nil then O = af(W[551][1][1], X, S); fu = O end; do local P; P = C; C = S; S = P end; d = m(0x1046d31b, d) end elseif not (353273 ~= x) then if not (h >= 21) and 18 < h then if bE == nil then W[551][3][1] = ae(Y, X, S); bE = W[551][3][1] end; I, W[551][2][1], H, Z[1], U[1] = U[1], Z[1], o, W[551][2][1], I; d = m(25, d) elseif h == 13 then if cN == nil then W[551][3][1] = ''; S = {(J - 90437658), (92238294 - J), (J - 90437648), (J - 87866508), (90438138 - J), (90438010 - J), (J - 90400106)}; Y = (J - 79066706); X = {255, 85, (80 - 19) + 19, (31 - 25) + 25, (127 - 9) + 9, (85 - 10) + 10} end; do local P; W[551][1][1] = Y; k = c; P = H; H = q; q = u; u = P; P = I; I = e; e = P end; M = m(59672069, M) end end elseif s == 16 then if 564525 == x then if h == 9 then if W[161] == 405888 then if fN == nil then S = ah(W[551][1][1], C, b[1]); fN = S end; U[1], W[551][1][1], t, H, l = W[551][3][1], l, W[551][2][1], U[1], W[551][1][1]; M = m(M, 1) else W[1085] = W[161] end elseif not (h <= 7 or h >= 9) then if cy == nil then b[1] = {(19 - 2) + 2, (11 + 17) - 17, (247 + 22) - 22, (236 - 6) + 6}; l = (155902126 - J); C = {(144716099 - J), (144518563 - J), (144518487 - J), (148458937 - J), (144518565 - J), (J - 144500847), (J - 144518307)}; S = '' end; y, O, t, W[551][3][1], W[551][1][1], X, o = W[551][1][1], t, O, X, y, C, W[551][4][1]; d, M = M, m(136934921, d) end end elseif s == 4 then if x == 394734 then if not (60 <= h or 30 >= h) then W[551][4][1], l, b[1], q, W[551][2][1], O = l, b[1], W[551][4][1], O, X, y; M = m(15, M) elseif not (16 ~= h) then I = (104028 + (-104028)); t = I; do local P; X = Z[1]; Z[1] = I; U[1] = Y; P = S; S = C; C = P end; d = m(d, 181475101) end elseif 1607191 == x then if not (13 ~= h) then W[904] = W[161] + 453; u = dN; O = S[(if W[161] ~= 405888 then W[590] else u)]; k = b[1](O); U[1] = k; W[551][4][1] = U[1]; local dS = k; l, I, S, e, t, W[551][3][1], W[551][4][1] = (if dS then l else U[1]), (if dS then W[551][4][1] else t), (if dS then I else e), (if dS then W[551][3][1] else W[551][3][1]), (if dS then t else W[551][4][1]), (if dS then e else I), (if dS then S else S); d = m(d, (if dS then 0x5 else 511965458)) elseif not (8 ~= h) then do local P; q = O; W[551][2][1] = X; X = Z[1]; Z[1] = t; t = I; O = y; l = b[1]; b[1] = W[551][4][1]; W[551][4][1] = U[1]; U[1] = Y; P = S; S = C; C = W[551][3][1]; W[551][3][1] = P end; M = m(M, 0x1452ee05) end end elseif s == 0 then if x == 1025005 then if not (30 ~= h) then k = (if not W[137] then W[594] else l)(q); U[1] = aL; Z[1] = (if not W[137] then W[558] else W[551][3][1])[(if W[49] then W else U[1])]; return k, Z[1] end end elseif s == 2 then if not (x ~= 1624869) then if not (27 ~= h) then if dN == nil then b[1] = {(119 - 24) + 24, 150, (249 + 13) - 13, 203, (133 - 22) + 22, 100, 45, 138, (57 - 27) + 27, 136}; X = {(415966492 - J), (418979616 - J), (416002422 - J), (415966562 - J), (J - 415966482), (418879848 - J), (J - 415966400)}; y = (422078926 - J); B = '' end; t, O, c, W[551][1][1], S, W[551][2][1], k, W[551][4][1] = W[551][1][1], W[551][4][1], S, k, c, W[551][3][1], t, y; d, M = M, m(d, 0x17) elseif not (12 ~= h) then if dN == nil then B = ah(W[551][4][1], X, b[1]); dN = B end; do local P; W[551][3][1] = W[551][4][1]; P = W[551][2][1]; W[551][2][1] = u; u = P; P = O; O = S; S = P end; M = m(M, 0x15) elseif not (h ~= 25) then if aL == nil then X = {(J - 413003954), (J - 415966262), (J - 415966418), (418743326 - J), (415966580 - J), (J - 415921400), (J - 415966352)}; b[1] = {165}; B = ''; W[551][3][1] = (425007296 - J) end; W[551][2][1], I = I, W[551][2][1]; M = m(M, 0x6) elseif not (h <= 30 or h >= 785) then if aL == nil then B = ae(W[551][3][1], b[1], X); aL = B end; do local P; C = W[551][2][1]; y = B; P = b[1]; b[1] = k; k = P; P = Y; Y = l; l = P end; d, M = m(0xd346518, M), d end end elseif s == 1 then if x == 1485740 then if not (4 ~= h) then if cz == nil then O = ''; C = {(J - 380349341), (380408561 - J), (J - 380349415), (J - 377760361), (380349479 - J), (J - 380349231), (380408961 - J)}; W[551][1][1] = (395042988 - J); X = {217, 212, (55 - 24) + 24, 182, 199, 66, 93, 49, (208 - 30) + 30, (227 - 12) + 12} end; W[551][3][1], u = u, W[551][3][1]; d = m(d, 207968797) end end elseif s == 7 then if x == 840953 then if 13 == h then W[937] = W[161] + 648; X = t; z[1] = X; l = aX[1]; u = (if W[137] then W[585] else W[591]); u = (if not W[137] then W[603] else cz); q = l[(if not W[49] then u else W[594])]; C = cy; W[551][4][1] = C; k = W[551][4][1]; t = b[1][(if W[137] then k else W[560])]; X = q(l, t); l = W[152][bE]; C = aU; W[551][4][1] = C; u = (if W[161] ~= 405888 then W[606] else W[577]); u = (if not W[49] then W[551][4][1] else W[602]); q = X[(if W[161] == 405888 then u else W[556])]; do local P; c = B; P = X; X = W[551][3][1]; W[551][3][1] = P; P = U[1]; U[1] = t; t = i; i = P end; M = m(58135571, M) end end end if W[161] == 405888 then continue end until false end end else W[as - 272] = as == as end else if as > 397 then if not (401 ~= as) then aI = Y end else if as <= 397 then return aI(...) end end end end end else if 461 >= as then if as < 453 then if not (as <= 445) then if not (as ~= 449) then ab = as ~= 469 end else if not (445 ~= as) then W[666] = as + 7427 end end else if 453 >= as then W[as + 397] = as + 1776 else if as < 461 then if 457 == as then L = as + 940 end else if as ~= 462 then W[as + 144] = as + 9099 end end end end else if not (as <= 465) then if not (as < 477) then if as >= 477 then L = as - as + 0 end else if not (as < 473) then if 473 >= as then L = as - as + 1 end else if as ~= 470 then W = {} end end end else if as <= 465 then W[as + 345] = as + 6715 end end end end end end; return jK(W[514][13], l, ao, ay, i, o, H, R, S, aC, W[514][6], W[514][10], N, b, I, ax, W[514][1], W[514][7], W[514][19], q, n, C, W[514][8], B, W[514][15], W[514][5], M, W[514][12], ...) end; T[1], W[514][9][1], W[514][2][1] = W[514][11][1](O); O = T[1]; Y = not T[1]; local gR = Y; if gR then do local P; c = d; k = X; d = V; P = O; O = t; t = P end else d, k, t, O, W[514][23][1], W[514][21][1], c = V, W[514][23][1], O, t, W[514][21][1], X, d end; E = true; v = m((if gR then 28 else 43081753), v) elseif not (24 <= h or 22 >= h) then do local P; g = Y; Y = c; P = Z; Z = d; d = P; P = W[514][23][1]; W[514][23][1] = W[514][21][1]; W[514][21][1] = k; k = U; U = P end; E = true; v = m(v, 0x279ce27) end end elseif s == 15 then if 1074424 == x then if h < 19 and h > 17 then repeat b[1] = bj; q[1] = W[514][13][1][b[1]]; Z, W[514][21][1], k, g, z = W[514][21][1], z, g, k, Z; E = true; v = m(v, 9) until W[4] elseif not (27 ~= h) then W[514][5][1] = q[1](); y = (553952 + (-553952)); b[1] = y; W[514][13][1] = b[1]; q[1] = {}; W[514][8][1] = dJ; y = (if W[101] == 256603 then W[557] else W[551]); y = (if W[120] then W[561] else (928901 + (-928901))); M[1] = y; do local P; O = g; g = z; z = k; P = W[514][22][1]; W[514][22][1] = V; V = P end; E = true; w = m(w, 22) elseif 13 == h then q[1][W[514][8][1]] = (if W[120] then W[557] else M[1]); W[514][8][1] = by; M[1] = {}; (if not W[120] then q[1] else W[565])[(if W[101] ~= 256603 then W[514] else W[514][8][1])] = M[1]; y = (if W[4] then bv else W[523]); W[514][8][1] = (if W[4] then y else W[546]); M[1] = not W[4]; q[1][W[514][8][1]] = (if W[101] ~= 256603 then W[514] else M[1]); W[514][8][1] = bS; y = false; M[1] = (if not W[120] then W[548] else W[527]); M[1] = (if W[120] then W[524] else y); (if W[101] ~= 256603 then W[568] else q[1])[(if not W[4] then W[549] else W[514][8][1])] = M[1]; W[514][8][1] = ds; M[1] = not W[4]; q[1][W[514][8][1]] = (if W[120] then W[554] else M[1]); W[514][8][1] = (if not W[4] then W[575] else W[545]); W[514][8][1] = (if not W[120] then dw else W); y = W[101] ~= 256603; M[1] = y; (if W[4] then q[1] else W)[(if W[120] then W[548] else W[514][8][1])] = M[1]; W[514][8][1] = bZ; M[1] = W[54][bk]; H[1] = bj; do local P; P = z; z = Z; Z = P; P = t; t = p; p = y; y = P end; E = true; w = m(0x26cf4e, w) end elseif not (x <= 1824314 or x >= 1893916) then if h == 3 then W[514][21][1], t = t, W[514][21][1]; E = true; v = m(v, 15) elseif not (h ~= 12) then y = (93785 + (-93785)); W[514][11][1] = y; O = (if (if W[4] then W[514][13][1] else W) > (if not W[4] then W[540] else W[514][11][1]) then not W[120] else not W[4]); W[514][3][1] = (if not W[4] then W[516] else W[517]); W[514][3][1] = (if W[120] then W[567] else O); W[514][21][1] = W[514][3][1]; W[514][23][1] = not (if not W[120] then O else W[564]); if W[514][23][1] then Z, d, u, O = u, O, Z, W[514][20][1]; E = true; v = m(v, 0x3b9418a) else do local P; k = O; O = W[514][20][1]; P = Z; Z = u; u = t; t = P end; E = true; v = m(0x3b94188, v) end end elseif x < 332966 and not (x <= 324943) then if not (h ~= 26) then if dJ == nil then W[514][21][1] = ae(W[514][17][1], W[514][16][1], U); dJ = W[514][21][1] end; O, Z, W[514][21][1], W[514][20][1], z, W[514][22][1], t = W[514][20][1], W[514][22][1], z, O, t, d, W[514][21][1]; E = true; v = m(v, 0x3d2b27e) end end elseif s == 14 then if 1636532 == x then if not (h <= 6) and h < 8 then if by == nil then t = ae(W[514][17][1], W[514][16][1], U); by = t end; do local P; P = W[514][20][1]; W[514][20][1] = y; y = P end; E = true; w = m(0x5, w) elseif not (h >= 3) and not (h <= 1) then if dH == nil then W[514][16][1] = {242, 235, (192 + 29) - 29, 85, (78 - 17) + 17, (229 - 16) + 16, 10}; t = ''; W[514][17][1] = (59210174 - J); U = {(52369153 - J), (52897957 - J), (J - 52366419), (52369201 - J), (52369267 - J), (55823807 - J), (J - 52368813)} end; do local P; P = W[514][22][1]; W[514][22][1] = k; k = P; P = u; u = Z; Z = P end; E = true; v = m(v, 0x4) elseif 6 == h then if dH == nil then t = ah(W[514][17][1], U, W[514][16][1]); dH = t end; do local P; P = u; u = c; c = P; P = k; k = z; z = P end; E = true; v, w = m(w, 50665579), v end elseif x == 1418111 then if 15 == h then do local P; p = W[514][21][1]; W[514][21][1] = X; P = Y; Y = y; y = P; P = U; U = O; O = P end; E = true; v = m(12399411, v) elseif h == 3 then c, W[514][21][1], y, p, t, g, Y = g, t, Y, W[514][21][1], X, W[514][22][1], y; E = true; v = m(v, 29969551) end end elseif s == 0 then if not (1510899 ~= x) then if not (4 ~= h) then W[927] = W[101] + 723; W[514][9][1] = bd; W[514][2][1] = K[1][(if W[101] == 256603 then W[514][9][1] else W[552])]; W[514][11][1] = (if not W[4] then W[526] else W[548]); W[514][11][1] = (if W[4] then aU else W[559]); y = (if W[101] ~= 256603 then W[538] else W[514][2][1])[(if W[101] ~= 256603 then W else W[514][11][1])]; O = bd; W[514][4][1] = K[1][O]; g = aL; p = g; local gy, hc = W[514][4][1], p; c = gy[hc]; l[1], T[1] = y, o[1](c); W[514][2][1] = function(...) local kb = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B for an = 508, 623, 5 do if an < 563 then if not (an <= 538) then if not (an < 548) then if not (an <= 553) then W[(an - an) + 89] = true else if 548 >= an then if an >= 548 then W[an + 205] = an ~= 533 end else if 553 >= an then W[(an - an) + 704] = an + 1931 end end end else if not (an > 543) then end end else if 533 < an then if an == 538 then W[an + 75] = an + 5143 end else if not (an >= 518) then if an <= 508 then if an ~= 509 then L = an - an + 0 end else if an <= 513 then W = {} end end else if 518 >= an then if not (an ~= 518) then W[(799 + 372) - 372] = an + 4067 end else if an >= 533 then if an ~= 534 then ab = an ~= 558 end else if an < 528 then if an <= 523 then L = an + 831 end else if an ~= 529 then W[an + 159] = an ~= 508 end end end end end end end else if not (an > 583) then if not (an <= 573) then if 583 > an then if not (an > 578) then W[856] = an + 5908 end else if 583 == an then W[(an - an) + 897] = an + 4841 end end else if 568 > an then W[(618 + 443) - 443] = an + 2889 else if 568 >= an then if not (an > 568) then W[724] = an + 5714 end else if 573 <= an then W[an + 48] = an + 7345 end end end end else if not (an >= 608) then if 598 >= an then if not (an <= 588) then if not (an < 598) then W[(an - an) + 852] = an + 7812 else W[an + 36] = an + 2401 end else if an == 588 then W[an - 375] = 719886 end end else W[685] = an ~= 618 end else if an >= 618 then if 623 > an then if 618 == an then u = o end else if an == 623 then return u(...) end end else if not (an < 613) then if not (an < 613) then o = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n = {}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, {}, nil, nil, {}, nil, {}, nil, nil, {}, nil, nil, {}, {}, {}, nil W[437] = {}; for ak = 1, 5 do W[437][ak] = {} end; local ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co, cP, db, ap, cf, dd, al, dZ, eA, dy, dL, ex, ey, el, em, aG = ... local v, w = (if W[198] then 1218757 else 3534089793), (if W[198] then 556270 else 0x92a3b5a5) repeat local J = m(v, w); local x = J % 134217728; local h = J // 134217728; local s = (x + 696003) % 7; if s == 3 then if 1981549 == x then if 4 == h then do local P; N[1] = l; M[1] = z[1]; l = Y; Y = b; b = V; c = U; U = q; q = O; O = X; X = I; I = d; d = W[437][3][1]; W[437][3][1] = Z; Z = T; T = K[1]; u = o[1]; o[1] = S; S = W[437][4][1]; W[437][4][1] = y; y = R; R = e; K[1] = p[1]; p[1] = t[1]; t[1] = k; k = H; H = n; n = W[437][2][1]; W[437][2][1] = C; C = i[1]; i[1] = g; g = B; B = W[437][5][1] end; v, w = w, m(v, 0xa0031aff) elseif not (h <= 0) and not (h >= 2) then z[1] = (if not W[198] then false else 7883193); Z = z[1]; K[1] = (if W[198] then W[466] else W[489]); K[1] = (if not W[89] then W[484] else bo[1]); d = cG; t[1], H, u = Y, t[1], H; w = m(w, 3759807359) end elseif 199698 > x and 178427 < x then if 2 == h then R[C] = H; R = 204; u, q = q, u; v = m(0x5010fdbe, v) end elseif 1424599 < x and 1444126 > x then if h == 23 then do local P; g = W[437][4][1]; W[437][4][1] = d; d = V; V = X; b = M[1]; P = U; U = C; C = P; P = W[437][3][1]; W[437][3][1] = N[1]; N[1] = n; n = P; P = W[437][2][1]; W[437][2][1] = O; O = P end; v = m(1879048192, v) elseif not (2 <= h or 0 >= h) then t[1] = (if not W[198] then W[481] else W[481]); t[1] = (if W[213] == 719886 then dT else W); N[1] = (if t[1] ~= K[1] then W[213] == 719886 else W[198]); R = not N[1]; e = R; k = e; U, V, n, W[437][3][1], C, N[1] = C, X, W[437][3][1], N[1], U, n; w = m(w, 3221225472) elseif not (25 ~= h) then if not k then do local P; H = S; S = y; y = q; M[1] = z[1]; P = T; T = W[437][3][1]; W[437][3][1] = P; P = O; O = o[1]; o[1] = P; P = b; b = t[1]; t[1] = V; V = P end; w = m(0x300e66ec, w) else b, V, M[1], o[1], t[1], O = t[1], b, z[1], O, V, o[1]; v = m(v, 1208903404) end end end elseif s == 4 then if not (179369 <= x or 145139 >= x) then if not (h <= 8 or h >= 10) then U = W[437][3][1]; do local P; b = K[1]; z[1] = g; c = O; P = S; S = R; R = P end; w = m(w, 2415919104) elseif not (h ~= 27) then e = (if not W[89] then W[500] else W[439]); e = (if not W[198] then U else W[440]); S = e; g, q, Y, y, H = u, y, H, q, Y; v, w = w, m(1611774235, v) end elseif x == 1329955 then if not (h <= 15 or h >= 17) then H, n, Y, e, W[437][5][1], Z, W[437][3][1], l, T, S, y = S, l, Z, Y, o[1], e, T, n, W[437][3][1], y, q; w = m(0xc8000000, w) elseif 31 == h then do local P; X = S; W[437][5][1] = o[1]; z[1] = U; o[1] = i[1]; i[1] = k; P = l; l = n; n = P; P = T; T = I; I = W[437][4][1]; W[437][4][1] = P; P = e; e = Y; Y = Z; Z = P; P = H; H = u; u = P end; w = m(3624958768, w) elseif not (h ~= 9) then U = W[89]; e = U; k = bo[1]; b = (if not W[198] then bS else W[481]); k[b] = (if W[213] ~= 719886 then W[492] else e); u, z[1], I, T, H = H, U, T, I, u; w = m(w, 0x600fc7f9) elseif not (h <= 4 or h >= 6) then o[1], I, W[437][4][1], i[1], X = i[1], W[437][4][1], I, k, S; w = m(135297840, w) end elseif x == 1209219 then if not (6 <= h or 4 >= h) then if bv == nil then B = ad(X, O, g); bv = B end; W[437][4][1], d, M[1], q = d, W[437][4][1], g, H; v, w = w, m(0xa8000000, v) elseif not (16 ~= h) then if bO == nil then O = {236, (211 + 21) - 21, 155, 91, (50 + 26) - 26, 132, 12, 132, 232, 182}; B = ''; M[1] = (J - 2131964946); X = {(J - 2148692784), (J - 2148692708), (2151072270 - J), (2148758336 - J), (2149496032 - J), (J - 2148692740), (2148692916 - J)} end; g, O, H, o[1] = N[1], o[1], i[1], O; w = m(0xd0000000, w) elseif 10 == h then if bO == nil then B = ad(X, o[1], M[1]); bO = B end; do local P; i[1] = l; N[1] = C; P = V; V = O; O = P; P = e; e = U; U = P; P = g; g = H; H = P end; v, w = m(w, 2550136832), v elseif not (25 ~= h) then if aU == nil then B = ''; M[1] = (J - 3341740793); X = {(J - 3356652268), (J - 3355053558), (3356694988 - J), (3356652420 - J), (J - 3356652182), (3359849224 - J), (3356652494 - J)}; o[1] = {83} end; e, X, W[437][3][1], l, C, Z, N[1] = W[437][3][1], N[1], e, u, S, R, X; w = m(1476395008, w) elseif 18 == h then if aU == nil then B = ah(M[1], N[1], o[1]); aU = B end; C, W[437][3][1], q, N[1] = W[437][3][1], C, N[1], q; v, w = m(0x780812ef, w), v end elseif not (1724916 ~= x) then if h == 18 then Y = bo[1]; z[1] = bS; Z = (if W[213] == 719886 then Y else W[490])[(if W[89] then z[1] else W[484])]; K[1] = Z; M[1], B, y, H, z[1], l, d = d, z[1], k, K[1], B, Z, M[1]; v = m(3087007744, v) elseif not (h ~= 5) then if not H then k, Z, c, S, q, X, y, R, M[1], W[437][4][1], T = W[437][4][1], Y, M[1], y, H, T, S, c, R, q, X; w = m(0xd0000000, w) else do local P; K[1] = H; k = W[437][4][1]; P = T; T = X; X = P; P = M[1]; M[1] = R; R = P end; w = m(805306368, w) end elseif 3 == h then do local P; o[1] = W[437][3][1]; W[437][3][1] = k; Z = Y; Y = q; q = K[1]; P = S; S = y; y = B; B = P; P = R; R = c; c = P end; v = m(0x381b8297, v) elseif not (31 ~= h) then do local P; K[1] = R; Y = W[437][4][1]; o[1] = W[437][3][1]; H = T; W[437][3][1] = k; k = c; T = I; c = t[1]; P = M[1]; M[1] = p[1]; p[1] = P; P = l; l = q; q = P; P = B; B = N[1]; N[1] = y; y = P end; v = m(0x800c45e, v) end end elseif s == 1 then if x == 1400204 then if not (7 ~= h) then if aL == nil then O = (J - 930400156); p[1] = {(940924509 - J), (J - 937202701), (J - 940861203), (J - 940924233), (J - 940924069), (942104117 - J), (J - 940924269)}; y = {13}; i[1] = '' end; N[1], C, W[437][4][1], H, W[437][3][1], V, M[1], R = t[1], W[437][3][1], H, W[437][4][1], C, M[1], V, X; w = m(0x30000000, w) elseif not (h <= 0 or h >= 2) then if aL == nil then i[1] = ah(O, p[1], y); aL = i[1] end; n, Y, K[1], W[437][2][1], X, M[1], g = Y, n, W[437][2][1], K[1], M[1], O, R; w = m(w, 0x40000000) elseif not (9 ~= h) then if bS == nil then i[1] = ''; y = {(35 - 20) + 20, 29, 124, (209 + 31) - 31}; M[1] = (1217312685 - J); p[1] = {(J - 1206276399), (1209359875 - J), (J - 1209359569), (1210377589 - J), (J - 1209359573), (J - 1209339515), (J - 1209359675)} end; y, R, i[1], B, W[437][5][1] = b, d, W[437][5][1], y, i[1]; v, w = w, m(v, 671088640) elseif 12 == h then if bS == nil then W[437][5][1] = ae(M[1], B, p[1]); bS = W[437][5][1] end; d, l, I, C, M[1], b, H = C, I, l, W[437][4][1], H, V, M[1]; v = m(0xe0000000, v) elseif 16 == h then if cb == nil then p[1] = {(J - 2148883817), (2150939117 - J), (2148884099 - J), (J - 2147396985), (2148883899 - J), (2148884095 - J), (2148892921 - J)}; W[437][5][1] = ''; H = (J - 2137891453); B = {128, 220, (42 - 28) + 28, (84 - 22) + 22, 210} end; W[437][3][1], V, t[1], I, O, o[1] = I, z[1], C, W[437][3][1], o[1], c; w = m(0x8198339, w) end elseif not (843445 ~= x) then if not (18 <= h or 16 >= h) then if cb == nil then W[437][5][1] = af(H, B, p[1]); cb = W[437][5][1] end; do local P; z[1] = b; C = K[1]; K[1] = H; W[437][4][1] = N[1]; N[1] = Z; P = W[437][5][1]; W[437][5][1] = W[437][3][1]; W[437][3][1] = P end; w = m(w, 2952790016) elseif 8 > h and 6 < h then if aY == nil then W[437][3][1] = ''; K[1] = (950253377 - J); p[1] = {(942472934 - J), (940367552 - J), (940367548 - J), (943363518 - J), (J - 940367342), (J - 940323802), (940367590 - J)}; B = {} end; R, c, u, k, W[437][2][1], I = n, W[437][2][1], R, I, u, k; v, w = m(0x10000000, w), v elseif not (h ~= 5) then if aY == nil then W[437][3][1] = ae(K[1], B, p[1]); aY = W[437][3][1] end; do local P; H = R; P = z[1]; z[1] = C; C = P; P = t[1]; t[1] = y; y = P end; w = m(w, 0xe812c68e) end elseif 95523 == x then if not (h <= 6) and 8 > h then I = 500; R = I; Z = R; V = Z > M[1]; R = V; b = R; do local P; t[1] = V; S = Y; W[437][3][1] = K[1]; k = e; P = l; l = O; O = P; P = i[1]; i[1] = W[437][2][1]; W[437][2][1] = P end; w = m(1744830464, w) elseif not (h ~= 10) then while W[198] do W[1069] = W[213] end; if not b then do local P; K[1] = W[437][5][1]; Y = S; P = W[437][2][1]; W[437][2][1] = z[1]; z[1] = P; P = d; d = n; n = X; X = P end; v, w = m(0x48079946, w), v else do local P; P = d; d = X; X = P; P = W[437][2][1]; W[437][2][1] = z[1]; z[1] = P; P = W[437][5][1]; W[437][5][1] = S; S = P end; v = m(0xd8079946, v) end end elseif 1916188 == x then if h < 18 and 16 < h then do local P; M[1] = C; P = W[437][4][1]; W[437][4][1] = n; n = P; P = K[1]; K[1] = q; q = P end; v, w = w, m(v, 2818572288) elseif not (h <= 3 or h >= 5) then M[1] = bo[1]; H = (if not W[89] then W[482] else cG); R = M[1][H]; Y = R; B = Y; X, z[1], C, t[1], i[1] = z[1], X, y, H, c; w = m(0x581919c9, w) end elseif not (271573 ~= x) then if not (16 <= h or 14 >= h) then X = (if R then not W[89] else W[89]); if not X then do local P; H = B; y = U; P = W[437][4][1]; W[437][4][1] = o[1]; o[1] = e; e = P end; v, w = m(w, 0x2010dd11), v else do local P; y = U; U = z[1]; H = B; P = b; b = q; q = P; P = T; T = O; O = o[1]; o[1] = e; e = W[437][4][1]; W[437][4][1] = P end; v = m(v, 0x3010dd11) end end end elseif s == 2 then if not (x ~= 1260940) then if not (23 ~= h) then if S then do local P; O = c; K[1] = N[1]; P = q; q = X; X = P end; v = m(v, 805306368) else do local P; K[1] = N[1]; O = t[1]; t[1] = c; P = k; k = U; U = P; P = q; q = X; X = P end; v = m(v, 2550989281) end elseif not (h <= 16 or h >= 18) then S, p[1], M[1], k, O, U, V, t[1] = O, V, B, U, t[1], k, p[1], S; v, w = w, m(0x800d01e1, v) end elseif x == 1728876 then if 29 == h then if bk == nil then M[1] = (J - 3889170248); o[1] = {198, 235}; q = {(J - 3891315297), (3894043201 - J), (J - 3894042903), (3894944073 - J), (J - 3894042827), (3894082813 - J), (J - 3894042979)}; B = '' end; p[1], n, S, W[437][2][1], R = H, W[437][2][1], p[1], n, V; w = m(0x18153c7d, w) end elseif 892495 == x then if 16 == h then if W[213] == 719886 then if bq == nil then R = {216}; q = {(2150832516 - J), (J - 2148376020), (2148376372 - J), (2151383948 - J), (2148376328 - J), (2148402818 - J), (J - 2148376046)}; M[1] = (J - 2131848731); B = '' end; I, W[437][3][1], N[1], b, K[1], X = K[1], b, X, W[437][3][1], I, N[1]; w = m(w, 2818572288) else W[1039] = W[213] end elseif not (h <= 4 or h >= 6) then if bq == nil then B = ae(M[1], R, q); bq = B end; W[437][3][1], W[437][4][1], p[1], Y, O, B, c, i[1], t[1] = p[1], Y, W[437][3][1], W[437][4][1], i[1], t[1], T, o[1], B; v = m(0x88000000, v) elseif not (21 <= h or 19 >= h) then V = bo[1]; g = bv; local iF, hz = V, g; c = iF[hz]; K[1] = c; I = not c; if I then do local P; T = U; U = l; P = d; d = N[1]; N[1] = P end; w = m(806866875, w) else M[1], B, y, U, H, T, N[1], z[1], l, d = N[1], z[1], k, l, K[1], U, d, B, Z, M[1]; v = m(v, 0x8817cfbb) end end elseif not (1825791 ~= x) then if not (h ~= 24) then if by == nil then B = {66, 141, 41, 191}; K[1] = (J - 3212050667); W[437][3][1] = ''; p[1] = {(3223051418 - J), (3224266440 - J), (3223051268 - J), (J - 3221106070), (3223051348 - J), (J - 3223051042), (3223083712 - J)} end; do local P; R = l; P = q; q = g; g = P end; w = m(0x8805c3c4, w) elseif h == 9 then if by == nil then W[437][3][1] = af(K[1], B, p[1]); by = W[437][3][1] end; k, S, p[1], B = S, k, B, p[1]; w = m(0x38000000, w) elseif not (14 ~= h) then if bZ == nil then W[437][3][1] = ''; K[1] = (1885456139 - J); p[1] = {(185 + 27) - 27, 144, (90 - 19) + 19, 23}; B = {(J - 1880873748), (1880874182 - J), (1881494388 - J), (1880935844 - J), (1884752620 - J), (1880874230 - J), (1880874078 - J)} end; do local P; P = g; g = i[1]; i[1] = P; P = N[1]; N[1] = W[437][4][1]; W[437][4][1] = z[1]; z[1] = P end; w = m(w, 536870912) elseif not (h <= 9) and 11 > h then if bZ == nil then W[437][3][1] = ad(B, p[1], K[1]); bZ = W[437][3][1] end; z[1], B, U, c, t[1], b, n = t[1], H, c, U, z[1], I, B; v = m(v, 0x18186e4c) end elseif 416740 == x then if not (9 <= h or 7 >= h) then W[208] = getfenv(); W[86] = string; W[55] = string.char; I, n, W[437][5][1], g, u = n, I, u, X, g; v = m(v, 0xf0000000) elseif 22 == h then W[29] = W[55](((247 + 256 - 145) - (((247 + 256 - 145)) // 256) * 256), ((170 + 256 - 59) - (((170 + 256 - 59)) // 256) * 256), ((29 + 256 - 171) - (((29 + 256 - 171)) // 256) * 256), ((82 + 256 - 229) - (((82 + 256 - 229)) // 256) * 256), ((58 + 256 - 217) - (((58 + 256 - 217)) // 256) * 256), ((93 + 256 - 233) - (((93 + 256 - 233)) // 256) * 256)); W[132] = W[86][W[29]]; W[437][3][1], W[437][2][1], z[1], k = l, O, k, z[1]; v = m(1073741824, v) elseif 31 > h and h > 29 then if cG == nil then u = (J - 4011234840); e = {(J - 4026948527), (4026948613 - J), (4029960147 - J), (4027007709 - J), (4027751669 - J), (J - 4026948531), (J - 4026948483)}; K[1] = ''; V = {82, 26, 216} end; do local P; W[437][4][1] = C; C = g; g = W[437][5][1]; W[437][5][1] = M[1]; P = q; q = p[1]; p[1] = P end; v = m(0x10000000, v) elseif 28 == h then if cG == nil then K[1] = ad(e, V, u); cG = K[1] end; X, S, B, c, b = p[1], b, c, B, S; v = m(v, 0xd8000000) elseif h == 7 then if aN == nil then V = {53, 160, 164, 186}; u = (J - 938521728); e = {(939941005 - J), (939998109 - J), (939940953 - J), (J - 937507585), (939940911 - J), (J - 939940707), (939945287 - J)}; K[1] = '' end; do local P; M[1] = t[1]; P = H; H = Z; Z = P; P = n; n = N[1]; N[1] = P end; w = m(0xa81114ea, w) end elseif not (x ~= 274451) then if 4 == h then Z = C; e = Z; n = (if C then not W[89] else W[213] == 719886); if not n then p[1], o[1], q = o[1], p[1], O; w = m(0x30070629, w) else do local P; q = W[437][2][1]; W[437][2][1] = W[437][3][1]; W[437][3][1] = N[1]; N[1] = O; U = n; n = l; P = C; C = M[1]; M[1] = P; P = i[1]; i[1] = p[1]; p[1] = o[1]; o[1] = P end; v, w = m(3221685801, w), v end end end elseif s == 5 then if x == 1527566 then if not (h ~= 18) then if aN == nil then K[1] = af(u, V, e); aN = K[1] end; l, d, p[1], V, Y = d, N[1], y, Y, V; w = m(w, 4160749568) elseif 13 == h then if cw == nil then e = {(1746358123 - J), (J - 1744526519), (1746416093 - J), (1746358211 - J), (J - 1746357959), (1749126907 - J), (1746358033 - J)}; K[1] = ''; Y = {34, (122 + 29) - 29, 190, (22 - 22) + 22, (37 + 23) - 23, 68, (162 + 12) - 12, (223 + 14) - 14}; u = (1756705194 - J) end; do local P; y = Y; P = K[1]; K[1] = i[1]; i[1] = P; P = k; k = C; C = P end; v = m(v, 0x8000000) elseif not (h ~= 12) then if cw == nil then i[1] = ah(u, e, y); cw = i[1] end; do local P; t[1] = o[1]; Y = R; P = Z; Z = n; n = P end; w = m(4160749568, w) elseif not (19 ~= h) then if dU == nil then i[1] = ''; e = {(J - 2551664255), (J - 2549178449), (J - 2551651037), (J - 2551664323), (2551664403 - J), (2552501479 - J), (2551664643 - J)}; u = (J - 2540660416); y = {5, 114, 102, (31 + 16) - 16, (230 + 16) - 16, 134, 8, 37, 129, 167, 45, 18, 76, 53, 202, (60 - 26) + 26, (141 - 29) + 29, 67, 53, (225 + 4) - 4, 203, 181, 49, 246, 241, 246, 92, 74, 25, 131, 220, (28 + 6) - 6, 40, 236, 75, (223 - 1) + 1, 156, 241, 189, 107, 136, 8} end; S, d, W[437][4][1], C = W[437][4][1], C, S, d; w = m(w, 0x38000000) elseif not (20 ~= h) then if dU == nil then i[1] = ah(u, e, y); dU = i[1] end; b, u, e, o[1], p[1], O, X = X, g, p[1], B, e, u, b; w = m(w, 2550272642) end elseif 1972283 == x then if not (24 ~= h) then if by == nil then K[1] = (3234198351 - J); p[1] = {(J - 3223197600), (3224412932 - J), (3223197760 - J), (J - 3221252562), (J - 3223197670), (3223197976 - J), (J - 3223165306)}; B = {66, (141 + 3) - 3, (41 - 23) + 23, 191}; W[437][3][1] = '' end; do local P; R = l; P = g; g = q; q = P end; w = m(w, 0x88000000) elseif h == 9 then if by == nil then W[437][3][1] = af(K[1], B, p[1]); by = W[437][3][1] end; k, S, p[1], B = S, k, B, p[1]; v = m(939901892, v) elseif not (14 ~= h) then if bZ == nil then W[437][3][1] = ''; B = {(J - 1881020240), (J - 1881020276), (J - 1880400070), (J - 1880958614), (1884899112 - J), (J - 1881020228), (J - 1881020380)}; K[1] = (1885602631 - J); p[1] = {185, 144, 90, 23} end; N[1], W[437][4][1], z[1], g, i[1] = W[437][4][1], z[1], N[1], i[1], g; v = m(0x2005c3c4, v) elseif not (h ~= 10) then if bZ == nil then W[437][3][1] = ad(B, p[1], K[1]); bZ = W[437][3][1] end; z[1], B, U, c, t[1], b, n = t[1], H, c, U, z[1], I, B; w = m(w, 0x181dad88) end end elseif s == 6 then if 1790025 > x and x > 1731798 then if 30 == h then while W[198] do W[941] = W[213] end; g = W[208][bk]; K[1] = bj; l = (if not W[198] then g else W[471])[(if W[89] then K[1] else W[445])]; Z = (if W[213] == 719886 then l else W[477])(); y = bo[1]; q = bZ; o[1] = y[(if W[198] then W[466] else q)]; u = (if not W[89] then W[499] else W[496]); u = (if not W[198] then Z - o[1] else W[439]); I, M[1], n, p[1], g, K[1], W[437][2][1], W[437][4][1] = M[1], n, X, W[437][2][1], K[1], g, p[1], Y; v = m(4160749568, v) elseif not (2 <= h or 0 >= h) then if W[213] == 719886 then V = u; K[1] = bo[1]; g = cw; l = K[1][(if not W[198] then g else W[464])]; M[1] = (152651 + (-152651)); Z = M[1]; N[1] = (if Z ~= l then not W[198] else not W[89]); n, W[437][3][1] = W[437][3][1], n; v = m(2818572288, v) else W[1047] = W[213] end elseif not (h ~= 20) then y = not N[1]; U = y; q = U; T = not y; if T then c, V, B, X, U, b, W[437][4][1], R, i[1], C, l, g, e, q, N[1], t[1], d, T, Y, k, I, z[1], Z, S, n, o[1], W[437][5][1], y, H = W[437][5][1], o[1], C, T, n, V, I, Z, k, y, S, u, U, b, l, e, M[1], O, B, z[1], N[1], g, K[1], q, W[437][4][1], d, i[1], H, c; v = m(v, 0x1809a826) else do local P; Y = U; P = z[1]; z[1] = I; I = P; P = V; V = W[437][5][1]; W[437][5][1] = P; P = k; k = l; l = P end; v = m(0x80000000, v) end elseif 4 == h then o[1] = (-205006 + (205066)); u = o[1] <= W[437][5][1]; n = u; T = not u; if T then o[1], V, z[1], X, T, N[1], R, H, I, U, e, k, Z, n, q, b = V, o[1], T, n, z[1], Z, l, b, k, e, M[1], I, N[1], q, i[1], H; v = m(v, 0xa807a8b6) else do local P; X = q; R = l; U = e; e = M[1]; P = H; H = b; b = P; P = Z; Z = N[1]; N[1] = P; P = k; k = I; I = P end; v = m(3355476687, v) end end elseif not (x >= 1359835) and 1351019 < x then if not (h ~= 18) then while W[198] do W[971] = W[213] end; Y = bo[1]; z[1] = bS; Z = Y[(if W[213] ~= 719886 then W[454] else z[1])]; K[1] = Z; M[1], B, y, H, z[1], l, d = d, z[1], k, K[1], B, Z, M[1]; w = m(3087984691, w) elseif not (6 <= h or 4 >= h) then if W[213] == 719886 then if not H then do local P; Z = Y; k = W[437][4][1]; W[437][4][1] = q; q = H; P = c; c = M[1]; M[1] = R; R = P; P = T; T = X; X = P; P = y; y = S; S = P end; v, w = m(0xd00ee833, w), v else k, R, K[1], X, M[1], T = W[437][4][1], M[1], H, T, R, X; v = m(0x300ee833, v) end else W[1068] = W[213] end elseif not (3 ~= h) then o[1], W[437][3][1], Z, c, y, S, q, B, R, Y = W[437][3][1], k, Y, R, B, y, K[1], S, c, q; w = m(w, 0x38156aa4) elseif h == 31 then o[1], T, W[437][3][1], M[1], k, y, l, B, N[1], K[1], q, p[1], Y, H, c = W[437][3][1], I, k, p[1], c, B, q, N[1], y, R, l, M[1], W[437][4][1], T, t[1]; w = m(135146605, w) end elseif not (339268 ~= x) then if 8 == h then I = (if W[213] == 719886 then W else W[462]); I = (if not W[89] then W[462] else (if Z ~= R then W[89] else not W[89])); C = (if I then not W[89] else W[213] == 719886); u = (if C then W[198] else W[89]); if not u then do local P; B = k; c = H; Y = R; R = l; l = W[437][5][1]; P = z[1]; z[1] = u; u = P; P = I; I = N[1]; N[1] = P end; v, w = m(2147483648, w), v else t[1], z[1], B, Z, Y, R, p[1], k, N[1], I, U, u, c, l = p[1], u, k, b, R, H, t[1], U, I, N[1], Z, z[1], l, W[437][5][1]; v = m(1746351663, v) end elseif 24 == h then W[905] = W[213] + 112; C = W[208][bk]; g = (if W[213] ~= 719886 then W[487] else bj); p[1] = (if W[89] then C else W[471])[(if not W[89] then W[489] else g)]; Y = p[1](); c = bo[1]; d = bZ; e = (if W[213] == 719886 then W[454] else W[447]); e = (if not W[198] then d else W[453]); B = (if W[89] then W[449] else W); B = (if W[198] then W else e); c[B] = Y; p[1], b, g, U, t[1], Y, S, y, C, W[437][2][1], z[1], Z, R, O, T, q, I, i[1], d, l, c, X, K[1], M[1], W[437][3][1], o[1], n, H, u, B, W[437][4][1], k = S, p[1], M[1], z[1], B, b, W[437][4][1], Y, i[1], C, W[437][2][1], c, e, X, K[1], O, d, T, W[437][3][1], t[1], U, N[1], I, Z, u, g, R, n, o[1], l, y, q; w = m(1477970902, w) elseif not (h ~= 5) then Y = (if not W[89] then W[485] else dy[1]); C = (if not W[198] then Y else W[494])(u); d = 401; Y = d; C = (if U == Y then not W[198] else W[198]); g = C; z[1] = not C; if z[1] then do local P; V = k; k = g; P = z[1]; z[1] = W[437][4][1]; W[437][4][1] = M[1]; M[1] = B; B = l; l = P end; w = m(2417018738, w) else W[437][4][1], M[1], B, V, k = M[1], B, W[437][4][1], k, g; v = m(0xf817362f, v) end elseif 26 == h then g, l, b, z[1], O, W[437][2][1], W[437][4][1], d, B = W[437][4][1], z[1], M[1], B, W[437][2][1], O, d, V, l; v = m(3624978290, v) end elseif 243123 == x then if not (9 ~= h) then if aV == nil then K[1] = (J - 1195891688); n = {(J - 1208202640), (J - 1207358930), (1208219300 - J), (J - 1208202566), (1208202822 - J), (1210825664 - J), (1208202778 - J)}; p[1] = {(242 + 18) - 18, 84, 174, 68, 42}; W[437][3][1] = '' end; do local P; l = t[1]; I = d; P = X; X = n; n = P; P = c; c = g; g = P; P = U; U = V; V = P end; w = m(w, 3221225472) elseif 17 == h then if aV == nil then W[437][3][1] = ah(K[1], X, p[1]); aV = W[437][3][1] end; do local P; H = T; P = K[1]; K[1] = g; g = P; P = W[437][4][1]; W[437][4][1] = C; C = P end; w = m(0x20000000, w) elseif h == 21 then while W[198] do W[940] = W[213] end; if bj == nil then X = {(J - 2818815286), (2818959104 - J), (J - 2818815334), (J - 2818569510), (J - 2818815270), (J - 2818815392), (J - 2818812374)}; p[1] = {181, 113, (208 + 11) - 11, 157, 250}; W[437][3][1] = ''; g = (2831752235 - J) end; b, d, T, p[1], R, O = R, W[437][5][1], c, O, b, p[1]; w = m(0x88000000, w) elseif h == 4 then W[964] = W[213] + 225; if bj == nil then W[437][3][1] = af(g, O, X); bj = W[437][3][1] end; do local P; W[437][5][1] = z[1]; z[1] = C; C = b; P = y; y = S; S = P end; w = m(w, 671088640) elseif not (1 ~= h) then if bv == nil then W[437][3][1] = ''; g = (J - 119657231); X = {(J - 134460640), (J - 134460754), (J - 131239344), (134497998 - J), (137756588 - J), (134460942 - J), (134460948 - J)}; O = {123, (4 + 5) - 5, 55, 135, 131, 248, 78, (2 + 20) - 20} end; do local P; t[1] = T; b = M[1]; T = q; c = z[1]; P = B; B = W[437][3][1]; W[437][3][1] = P end; v = m(538035760, v) end elseif 1186667 == x then if h == 8 then while W[198] do W[935] = W[213] end; I = Z ~= R; C = (if I then not W[89] else not W[198]); u = not C; if not u then do local P; c = H; B = k; Y = R; R = l; l = W[437][5][1]; P = z[1]; z[1] = u; u = P; P = N[1]; N[1] = I; I = P end; w = m(0x8017362f, w) else t[1], z[1], B, Z, Y, R, p[1], k, N[1], I, U, u, c, l = p[1], u, k, b, R, H, t[1], U, I, N[1], Z, z[1], l, W[437][5][1]; v = m(0x68000000, v) end elseif not (h <= 23 or h >= 25) then C = W[208][bk]; g = bj; p[1] = (if not W[198] then C else W[495])[(if not W[198] then g else W[468])]; Y = p[1](); c = (if not W[198] then W[447] else W[476]); c = (if not W[198] then bo[1] else W[479]); d = bZ; e = d; B = e; c[B] = Y; p[1], b, g, U, t[1], Y, S, y, C, W[437][2][1], z[1], Z, R, O, T, q, I, i[1], d, l, c, X, K[1], M[1], W[437][3][1], o[1], n, H, u, B, W[437][4][1], k = S, p[1], M[1], z[1], B, b, W[437][4][1], Y, i[1], C, W[437][2][1], c, e, X, K[1], O, d, T, W[437][3][1], t[1], U, N[1], I, Z, u, g, R, n, o[1], l, y, q; v = m(v, 0x580f3df9) elseif not (h ~= 5) then Y = (if not W[89] then W[451] else dy[1]); C = (if not W[198] then Y else W)(u); d = 401; Y = d; C = (if U == Y then not W[198] else W[213] ~= 719886); g = C; z[1] = (if not W[89] then W[486] else not C); if not z[1] then do local P; V = k; k = g; P = W[437][4][1]; W[437][4][1] = M[1]; M[1] = B; B = P end; w = m(0xf8000000, w) else do local P; V = k; k = g; P = l; l = z[1]; z[1] = W[437][4][1]; W[437][4][1] = M[1]; M[1] = B; B = P end; v = m(v, 2416439645) end elseif 26 == h then do local P; g = W[437][4][1]; W[437][4][1] = d; d = V; b = M[1]; P = B; B = l; l = z[1]; z[1] = P; P = O; O = W[437][2][1]; W[437][2][1] = P end; v, w = w, m(0xd807f15d, v) end elseif not (1807689 <= x or 1749248 >= x) then if 16 == h then while W[198] do W[999] = W[213] end; H, n, Y, e, W[437][5][1], Z, W[437][3][1], l, T, S, y = S, l, Z, Y, o[1], e, T, n, W[437][3][1], y, q; v = m(v, 0xc80fc7f9) elseif not (31 ~= h) then do local P; W[437][5][1] = o[1]; z[1] = U; X = S; o[1] = i[1]; i[1] = k; P = Z; Z = e; e = Y; Y = P; P = I; I = W[437][4][1]; W[437][4][1] = T; T = P; P = n; n = l; l = P; P = H; H = u; u = P end; v, w = w, m(3625958601, v) elseif h < 10 and 8 < h then U = (if W[213] ~= 719886 then W else W[438]); U = (if W[198] then 2889359 else true); e = U; k = bo[1]; b = bS; local gL, gt, gz = k, b, e; gL[gt] = gz; do local P; z[1] = U; P = H; H = u; u = P; P = I; I = T; T = P end; v, w = m(w, 1610612736), v elseif 5 == h then do local P; o[1] = i[1]; X = S; i[1] = k; P = W[437][4][1]; W[437][4][1] = I; I = P end; v = m(v, 0x81fbcc9) end elseif not (x <= 1862385) and 1911413 > x then if not (7 ~= h) then z[1], l, W[437][3][1], n, H, W[437][4][1] = l, z[1], H, W[437][4][1], W[437][3][1], n; w = m(2684354560, w) elseif not (h ~= 19) then W[933] = W[213] + 117; do local P; N[1] = z[1]; P = i[1]; i[1] = Z; Z = P end; v = m(v, 0x18000000) elseif not (16 ~= h) then y = W[208][aV]; W[437][2][1] = (if not W[89] then W else W[208][aN]); o[1] = cb; local gu, gG = W[437][2][1], o[1]; b = gu[gG]; I = 5; R = I; i[1] = R; t[1] = (if W[213] == 719886 then W[474] else W[458]); t[1] = (if W[89] then bg[1] else W[464]); local hd = (if W[89] then y else W); g = hd(b, i[1], t[1]); return end elseif 1006865 == x then if not (30 ~= h) then if bk == nil then B = ae(M[1], o[1], q); bk = B end; do local P; z[1] = K[1]; K[1] = b; P = X; X = W[437][4][1]; W[437][4][1] = P end; v, w = m(2818572288, w), v elseif not (h <= 10) and h < 12 then if dT == nil then q = {(1477402022 - J), (1478538898 - J), (J - 1477401680), (1480941638 - J), (J - 1477401744), (J - 1477401618), (1477411900 - J)}; M[1] = (1481969207 - J); B = ''; o[1] = {250, 92, 20, 39} end; do local P; V = c; u = C; b = O; C = e; e = y end; v = m(671088640, v) elseif h < 15 and h > 13 then if dT == nil then B = af(M[1], o[1], q); dT = B end; K[1], I, T, R, o[1] = I, K[1], R, o[1], T; v, w = w, m(0xf002c35e, v) end end elseif s == 0 then if not (533738 <= x or 451277 >= x) then if h == 17 then Y, S, d, c, K[1], X, n = W[437][5][1], p[1], n, X, S, c, d; v = m(0xf8000000, v) elseif h == 3 then do local P; S = p[1]; p[1] = u; u = N[1]; P = l; l = z[1]; z[1] = P; P = n; n = c; c = X; X = W[437][4][1]; W[437][4][1] = P; P = H; H = W[437][3][1]; W[437][3][1] = P end; w = m(w, 2149305079) elseif h < 15 and not (h <= 13) then return end elseif x == 119651 then if 4 == h then return elseif h == 6 then T, l, q = I, q, l; v, w = w, m(0xc01b46c9, v) end elseif x == 272146 then if h == 29 then R = d; (if W[213] == 719886 then K[1] else W[479])[(if W[213] ~= 719886 then W[480] else R)] = Z; z[1] = em[1]; Z = z[1](); z[1] = bo[1]; d = cw; e = (if W[213] == 719886 then d else W[464]); K[1] = e; local kh, il = z[1], K[1]; R = kh[il]; C = (-680523 + (680524)); H = C + R; z[1][K[1]] = (if W[213] ~= 719886 then W else H); R = cf[1]; C = dU; H = bB[1]; d = bO; e = (if W[89] then W[437] else W[488]); e = (if not W[198] then d else W[498]); p[1] = e; g = (if W[213] == 719886 then H else W[499])[(if W[213] ~= 719886 then W[456] else p[1])]; k = {}; do local P; P = W[437][2][1]; W[437][2][1] = l; l = P end; w = m(3355443200, w) elseif not (h ~= 4) then M[1] = aU; X = bP[1]; d = (if W[213] == 719886 then W[477] else W[469]); d = (if W[198] then W[453] else aY); e = d; i[1] = e; t[1] = X .. i[1]; local jS, io, jx = k, M[1], t[1]; jS[io] = jx; M[1] = aL; X = al[1]; (if W[213] ~= 719886 then W[473] else k)[(if not W[89] then W else M[1])] = X; M[1] = bq; k[M[1]] = (if W[89] then Z else W[469]); z[1], K[1] = R(C, g(H, k)); R = bo[1]; C = cw; H = (if W[213] == 719886 then R else W[500])[(if W[213] == 719886 then C else W[495])]; p[1] = 1; g = (if W[213] ~= 719886 then W[494] else H - p[1]); H, N[1], Z, z[1], g = g, V, z[1], Z, H; v = m(v, 0x3006c1c7) end elseif x == 289079 then if 11 == h then S = (483479 + (-483474)); k = (if W[89] then W[470] else W); k = (if W[198] then W[473] else W[437][5][1] >= S); H = k; O, U, W[437][4][1], T, b, q = W[437][4][1], z[1], T, O, q, b; v = m(269521139, v) elseif not (h <= 8 or h >= 10) then Y = H; W[437][3][1] = (if not W[198] then W[440] else W[464]); W[437][3][1] = (if W[213] ~= 719886 then W else Y); if H then do local P; l = S; B = M[1]; P = o[1]; o[1] = d; d = P; P = R; R = e; e = P end; w = m(w, 0x181090f3) else B, K[1], S, i[1], l, e, y, N[1], t[1], d, I, Z, R, o[1], W[437][5][1], Y = M[1], W[437][5][1], N[1], R, S, Y, t[1], I, y, o[1], Z, b, e, d, K[1], i[1]; v = m(454048, v) end elseif not (h ~= 10) then W[437][1][1] = bo[1]; d = (if W[89] then W[450] else W[474]); d = (if not W[89] then W else by); Y = d; W[437][4][1] = Y; y = W[437][1][1][(if W[198] then W else W[437][4][1])]; p[1] = #y; do local P; S = N[1]; P = y; y = t[1]; t[1] = P; P = e; e = Y; Y = P end; v = m(2417004787, v) elseif not (24 ~= h) then d = (if W[198] then W else (18409 + (-18409))); e = d; T = e; O = p[1] > T; e = O; W[437][3][1] = (if W[213] ~= 719886 then W[492] else e); do local P; N[1] = I; I = Z; Z = b; P = K[1]; K[1] = W[437][5][1]; W[437][5][1] = P; P = Y; Y = i[1]; i[1] = P end; v, w = m(w, 2282155424), v end elseif not (x >= 1383799) and x > 1370466 then if 11 == h then if W[213] == 719886 then S = (if W[213] == 719886 then W[442] else W[500]); S = (if W[213] == 719886 then (483479 + (-483474)) else W[463]); k = (if W[437][5][1] >= S then not W[198] else W[198]); H = (if not W[198] then W else W[469]); H = (if W[213] ~= 719886 then W[464] else k); do local P; U = z[1]; P = W[437][4][1]; W[437][4][1] = T; T = O; O = P; P = q; q = b; b = P end; v, w = w, m(v, 0x10000000) else W[1059] = W[213] end elseif h == 9 then if W[213] == 719886 then Y = H; W[437][3][1] = Y; if H then do local P; l = S; B = M[1]; P = R; R = e; e = P; P = d; d = o[1]; o[1] = P end; w = m(w, 0x18000000) else B, K[1], S, i[1], l, e, y, N[1], t[1], d, I, Z, R, o[1], W[437][5][1], Y = M[1], W[437][5][1], N[1], R, S, Y, t[1], I, y, o[1], Z, b, e, d, K[1], i[1]; v = m(v, 1473875) end else W[978] = W[213] end elseif 10 == h then W[437][1][1] = (if W[89] then W else W[499]); W[437][1][1] = (if W[198] then W[447] else bo[1]); d = by; Y = d; W[437][4][1] = Y; local jQ, ih = W[437][1][1], W[437][4][1]; y = jQ[ih]; p[1] = #y; do local P; S = N[1]; P = e; e = Y; Y = P; P = t[1]; t[1] = y; y = P end; v, w = w, m(2415919104, v) elseif 24 == h then d = (18409 + (-18409)); e = (if W[213] == 719886 then d else W); T = e; O = (if not W[89] then W[499] else p[1] > T); e = O; W[437][3][1] = (if not W[89] then W else e); do local P; N[1] = I; I = Z; Z = b; P = Y; Y = i[1]; i[1] = P; P = K[1]; K[1] = W[437][5][1]; W[437][5][1] = P end; v = m(v, 2283175251) end elseif not (x <= 200699 or x >= 214782) then if h == 2 then I = 400; z[1] = I; do local P; P = C; C = M[1]; M[1] = P; P = q; q = W[437][3][1]; W[437][3][1] = N[1]; N[1] = P end; v = m(4160749568, v) elseif h == 29 then W[956] = W[213] + 694; i[1] = M[1] >= z[1]; e = i[1]; do local P; U = n; n = l; P = W[437][2][1]; W[437][2][1] = q; q = P; P = o[1]; o[1] = i[1]; i[1] = P end; w = m(0x8000000, w) elseif not (h ~= 28) then repeat Z = e; b = Z; if e then p[1], C, Z, R, l, t[1] = C, p[1], R, Z, t[1], W[437][3][1]; v = m(0xb8000000, v) else do local P; l = t[1]; k = T; T = W[437][3][1]; P = C; C = p[1]; p[1] = P; P = Z; Z = R; R = P end; v = m(0x18000000, v) end until W[89] elseif not (h <= 10) and not (h >= 12) then do local P; O = W[437][5][1]; W[437][5][1] = T; T = K[1]; K[1] = t[1]; P = y; y = e; e = P end; w = m(w, 0x60024319) elseif not (31 ~= h) then t[1], S, y, l, O, T, i[1], W[437][2][1], W[437][5][1], W[437][3][1], k = V, Y, e, W[437][5][1], l, K[1], W[437][2][1], i[1], k, T, y; v = m(0xa8024319, v) end elseif not (x <= 1690700 or x >= 1724673) then if 29 == h then W[1025] = W[213] + 171; do local P; q = b; b = W[437][5][1]; W[437][5][1] = i[1]; i[1] = R; R = N[1]; N[1] = I; I = Z; Z = K[1]; t[1] = U; U = n; n = W[437][4][1]; W[437][4][1] = z[1]; z[1] = g; l = S; S = X; X = T; T = O; P = H; H = B; B = C; C = y; y = P; P = o[1]; o[1] = d; d = e; e = Y; Y = c; c = V; V = P end; w = m(w, 0x301893f2) end end end continue until false end end else if an >= 608 then W[(198 + 374) - 374] = false end end end end end end end end; return kb(W[514][13], ao, ay, i, l, o, H, R, S, aC, W[514][6], W[514][10], W[514][9], N, b, I, ax, K, W[514][1], W[514][7], W[514][19], q, n, C, W[514][8], B, W[514][15], T, W[514][5], M, W[514][12], e, ...) end; W[514][9][1] = W[514][2][1]; W[514][2][1] = W[54][aV]; W[514][11][1] = W[54][aN]; g = cb; y = g; local eP, gA = W[514][11][1], y; O = eP[gA]; W[514][4][1] = 5; p = (if W[101] ~= 256603 then W[571] else W[514][2][1])(O, W[514][4][1], W[514][9][1]); W[514][11][1] = {}; X, p = p, X; E = true; w = m(0x3, w) elseif not (7 ~= h) then y = cJ; O = not W[4]; local hs, hQ, gJ = W[514][11][1], y, O; hs[hQ] = gJ; do local P; P = d; d = y; y = P end; E = true; w = m(56942702, w) end elseif not (x ~= 1333997) then if h == 22 then if cG == nil then W[514][20][1] = ad(d, W[514][16][1], W[514][17][1]); cG = W[514][20][1] end; do local P; z = c; P = t; t = O; O = P end; E = true; v = m(20, v) elseif 2 == h then if bf == nil then W[514][17][1] = (48083148 - J); W[514][20][1] = ''; d = {(J - 42687683), (J - 39336955), (J - 42627403), (42687985 - J), (42688079 - J), (44905491 - J), (J - 42687863)}; W[514][16][1] = {(171 + 7) - 7} end; X, W[514][20][1], W[514][23][1], V, t = Z, t, V, W[514][23][1], W[514][20][1]; E = true; v = m(0xe, v) elseif h == 12 then if bf == nil then t = ah(W[514][17][1], d, W[514][16][1]); bf = t end; do local P; p = W[514][20][1]; W[514][20][1] = W[514][22][1]; W[514][22][1] = W[514][23][1]; P = X; X = y; y = P end; E = true; v = m(64757530, v) end end elseif s == 2 then if not (x ~= 889333) then if not (h ~= 2) then z = (136622 + (-136622)); T[1] = z; W[514][9][1] = (if not W[4] then W[575] else X) >= T[1]; W[514][2][1] = K[1] <= e[1]; W[514][11][1] = (if not W[120] then (if e[1] <= K[1] then W[4] else not W[4]) else W[552]); g = (if W[514][9][1] then W[101] ~= 256603 else W[101] == 256603); d = W[514][9][1] and W[514][2][1]; W[514][4][1] = g and (if W[101] == 256603 then W[514][11][1] else W[547]); p = d or W[514][4][1]; Y = not p; if Y then do local P; O = g; P = k; k = t; t = d; d = P end; E = true; w = m(9, w) else u, t, O, k, Z, d = Z, d, g, t, u, k; E = true; v = m(0x317a3f6, v) end elseif not (h ~= 11) then do local P; c = X; X = t; W[514][23][1] = W[514][21][1]; W[514][21][1] = Y; Y = d; y = U; g = z; d = k; k = p; P = Z; Z = W[514][22][1]; W[514][22][1] = O; O = u; u = W[514][20][1]; W[514][20][1] = P end; E = true; w = m(31470184, w) end elseif x == 625480 then if not (h ~= 13) then if aU == nil then Z = ah(W[514][17][1], W[514][20][1], W[514][16][1]); aU = Z end; k, W[514][22][1], Y, O, U = Y, c, k, U, O; E = true; v = m(v, 0x7) elseif not (h ~= 10) then if bK == nil then W[514][16][1] = {161, 91, 160, 30, (174 - 19) + 19, 84}; W[514][17][1] = (J - 3537153); Z = ''; W[514][20][1] = {(20015381 - J), (21875959 - J), (20015509 - J), (J - 16896745), (20015381 - J), (20015503 - J), (20035223 - J)} end; do local P; W[514][23][1] = z; d = X; X = W[514][20][1]; W[514][20][1] = g; g = W[514][21][1]; P = U; U = Y; Y = P end; E = true; v = m(v, 30) elseif not (h ~= 20) then if bK == nil then Z = af(W[514][17][1], W[514][16][1], X); bK = Z end; do local P; c = t; W[514][21][1] = V; V = X end; E = true; w = m(0x8, w) elseif 29 > h and h > 27 then repeat if bS == nil then Z = ''; V = {(J - 20015369), (20015551 - J), (J - 18685455), (20037125 - J), (21515465 - J), (20015641 - J), (20015477 - J)}; W[514][17][1] = (30920816 - J); W[514][16][1] = {130, 9, 157, (121 - 13) + 13} end; do local P; X = W[514][21][1]; W[514][21][1] = Z; P = k; k = W[514][22][1]; W[514][22][1] = P; P = g; g = d; d = P end; E = true; w = m(0x1c230d5, w) until W[4] end elseif x == 382004 then if 26 == h then if bv == nil then V = af(W[514][17][1], W[514][16][1], k); bv = V end; V, O, y = y, Z, V; E = true; w = m(0x1b, w) elseif h == 1 then while W[120] do W[934] = W[101] end; if cb == nil then W[514][17][1] = (J - 1961202); W[514][16][1] = {164, 50, 156, 48, 155}; k = {(14359666 - J), (12224158 - J), (J - 12223972), (14294466 - J), (J - 12224054), (12247862 - J), (12224378 - J)}; y = '' end; z, c, Y = Y, W[514][22][1], z; E = true; v = m(v, 0x214886f) end elseif 1126504 < x and x < 1136455 then if not (h >= 4) and h > 2 then W[514][19][1] = (if not W[4] then W[535] else M[1])[(if W[101] == 256603 then H[1] else W[561])]; local gI = (if W[101] ~= 256603 then W[551] else W[514][19][1]); W[514][7][1] = gI(); q[1][W[514][8][1]] = (if not W[120] then W[514][7][1] else W); W[514][8][1] = cw; M[1] = (975176 + (-975176)); q[1][W[514][8][1]] = (if W[101] ~= 256603 then W else M[1]); W[514][8][1] = (if not W[4] then W[515] else cG); M[1] = (if not W[4] then W else W); M[1] = (if not W[4] then W[516] else not W[4]); q[1][W[514][8][1]] = M[1]; b[1] = q[1]; W[514][23][1], d, p = p, W[514][20][1], W[514][23][1]; E = true; w = m(w, 0x1f) elseif not (28 ~= h) then W[514][8][1] = function(...) local gH = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c, I, S for aH = 669, 781, 7 do if 760 <= aH then if aH < 767 then if 760 == aH then W[(704 + 183) - 183] = aH ~= 774 end else if aH <= 767 then if 767 >= aH then H = function(...) local m = bit32.bxor; local et, eC, eH, eo local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C = nil, nil, nil, nil, nil, nil, nil, nil, {}, nil, nil, nil, {}, nil, {} W[463] = {}; for ak = 1, 4 do W[463][ak] = {} end; local K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay = ... C[1] = ao; o = ay; local O, U = (if W[207] then 103834 else 4083300320), 0xf652b1fc repeat local J = m(O, U); local x = J // 128; local h = J % 128; local s = (x // 7 + 696221) % 7; if s == 5 then if 1317932 == x then if not (h <= 11 or h >= 14) then if cZ == nil then W[463][4][1] = af(e[1], b, o); cZ = W[463][4][1] end; do local P; C[1] = o; P = X; X = u; u = P end; O = m(O, 0x1c) elseif not (18 <= h or 15 >= h) then if cN == nil then e[1] = (J - 159259412); W[463][4][1] = ''; b = {223, 182, 24, (29 + 16) - 16, 226, (194 - 15) + 15}; C[1] = {(171947933 - J), (168695511 - J), (J - 168695311), (172365445 - J), (J - 168695183), (168750017 - J), (168695317 - J)} end; do local P; P = c[1]; c[1] = S; S = P end; O = m(0x7a94395, O) elseif not (h <= 3 or h >= 9) then W[930] = W[217] + 115; if cN == nil then W[463][4][1] = ae(e[1], b, C[1]); cN = W[463][4][1] end; do local P; y = I; P = Y; Y = e[1]; e[1] = P; P = W[463][2][1]; W[463][2][1] = b; b = P end; U = m(U, 128533395) elseif 22 == h then l = n[1]; Z = {}; b = cZ; Z[b] = (if not W[207] then e[1] else W[480]); b = cN; X = eH; Z[b] = X; b = eC; X = {}; S = et; y = (if W[184] then W else W[481]); y = (if W[207] then W[524] else eo); H = y; X[S] = (if W[217] ~= 442505 then W[473] else H); local jq, it, jM = Z, b, X; jq[it] = jM; b = cy; (if not W[207] then Z else W[503])[(if not W[207] then b else W[525])] = u; return l(Z) end elseif not (x <= 1571557) and 1876409 > x then if h == 12 then if cZ == nil then W[463][4][1] = af(e[1], b, o); cZ = W[463][4][1] end; u, X, C[1] = X, u, o; O = m(O, 128533404) elseif h > 15 and 19 > h then if W[217] == 442505 then if cN == nil then W[463][4][1] = ''; e[1] = (J - 219634324); C[1] = {(J - 225817603), (J - 229070025), (J - 229070223), (232740357 - J), (J - 229070095), (J - 229015519), (J - 229070219)}; b = {223, 182, (24 - 9) + 9, 29, 226, 194} end; S, c[1] = c[1], S; U = m(U, 21) else W[953] = W[217] end elseif h == 5 then if cN == nil then W[463][4][1] = ae(e[1], b, C[1]); cN = W[463][4][1] end; e[1], b, y, W[463][2][1], Y = Y, W[463][2][1], I, b, e[1]; U = m(0x13, U) elseif not (h ~= 22) then l = n[1]; Z = {}; b = cZ; Z[b] = e[1]; b = cN; X = (if not W[184] then W[510] else W); X = (if W[207] then W[468] else eH); Z[b] = (if not W[184] then W[504] else X); b = eC; X = {}; S = et; y = (if W[217] ~= 442505 then W else eo); H = (if not W[184] then W else W[464]); H = (if W[184] then y else W[476]); (if W[217] == 442505 then X else W[484])[(if not W[207] then S else W[482])] = H; Z[b] = (if W[217] == 442505 then X else W[505]); b = (if W[217] == 442505 then W else W[473]); b = (if not W[184] then W[470] else cy); Z[b] = u; return l(Z) end end elseif s == 6 then if not (x ~= 680204) then if not (28 ~= h) then W[179] = getfenv(); W[135] = string; W[183] = string.char; H, l, W[463][2][1], C[1], y, u = C[1], H, I, l, u, y; U = m(16, U) elseif not (12 ~= h) then W[211] = W[183](((223 + 256 - 121) - (((223 + 256 - 121)) // 256) * 256), ((231 + 256 - 120) - (((231 + 256 - 120)) // 256) * 256), ((29 + 256 - 171) - (((29 + 256 - 171)) // 256) * 256), ((68 + 256 - 215) - (((68 + 256 - 215)) // 256) * 256), ((241 + 256 - 144) - (((241 + 256 - 144)) // 256) * 256), ((196 + 256 - 80) - (((196 + 256 - 80)) // 256) * 256)); W[92] = W[135][W[211]]; W[463][2][1], Y, b, X, Z, y = b, X, W[463][2][1], Y, y, Z; O = m(O, 7) elseif not (11 ~= h) then if cy == nil then c[1] = (90764882 - J); y = ''; Z = {(J - 87065876), (89016198 - J), (J - 87019190), (J - 87065898), (J - 87065950), (90737132 - J), (J - 87065914)}; B = {(70 + 30) - 30, 103, 49, (194 - 29) + 29} end; c[1], H = H, c[1]; U = m(U, 33139868) end elseif not (x ~= 1494050) then if 22 > h and not (h <= 19) then if eo == nil then e[1] = ad(W[463][2][1], B, W[463][4][1]); eo = e[1] end; W[463][1][1], Z, e[1], o = u, I, o, e[1]; O, U = m(0x6, U), O elseif not (h ~= 19) then if eC == nil then W[463][4][1] = (J - 179903604); o = ''; B = {(20 - 13) + 13, 178, 91, 144, (222 + 15) - 15, 234, 26}; W[463][2][1] = {(191238446 - J), (192512842 - J), (191265032 - J), (191238516 - J), (191238504 - J), (191773056 - J), (191238608 - J)} end; I, b = b, B; U = m(U, 0x5d79c16) end elseif x > 626340 and x < 646434 then if not (h ~= 23) then if cy == nil then y = ah(H, Z, B); cy = y end; Y, c[1], I, y, H, e[1] = c[1], Y, Z, H, e[1], y; O = m(O, 0x7) elseif h < 17 and h > 14 then if eH == nil then I = {(80292623 - J), (80292629 - J), (83425549 - J), (J - 80243131), (83837353 - J), (J - 80292365), (J - 80292487)}; B = {246, (182 - 20) + 20, 37, (141 - 2) + 2}; e[1] = ''; y = (J - 72182921) end; c[1], u, H, y, o = o, c[1], y, H, u; U = m(0x12, U) elseif 2 == h then if eH == nil then e[1] = ad(I, B, H); eH = e[1] end; y, I, S, b, u, l = l, u, b, S, I, y; U = m(U, 0x11) elseif h == 19 then if eo == nil then e[1] = ''; H = (J - 64695607); u = {(80292668 - J), (80292720 - J), (83698182 - J), (80300202 - J), (83004940 - J), (J - 80292484), (80292688 - J)}; B = {148, 160, 153, 103, 208, 121, 33, (42 - 2) + 2, 113, 109, 77, 7, 175, (252 - 30) + 30, 29, 185} end; u, l, H, W[463][2][1], W[463][4][1], S = W[463][2][1], S, C[1], u, H, l; U = m(0xfaf3b86, U) end end elseif s == 3 then if 1926427 > x and 1859302 < x then if 5 == h then if eC == nil then o = ah(W[463][4][1], W[463][2][1], b); eC = o end; do local P; P = W[463][1][1]; W[463][1][1] = c[1]; c[1] = P end; U = m(0x7, U) elseif not (2 ~= h) then if et == nil then o = ''; W[463][4][1] = (261834964 - J); b = {175, 172, 190, 103, 232, (142 + 19) - 19, (135 + 4) - 4, 184, 50, 209, 4, 5}; W[463][2][1] = {(J - 245666461), (246517121 - J), (J - 246516991), (248631995 - J), (J - 246516771), (246573265 - J), (246517087 - J)} end; do local P; P = W[463][1][1]; W[463][1][1] = X; X = P; P = y; y = o; o = P end; U = m(1, U) elseif not (3 ~= h) then if et == nil then y = ae(W[463][4][1], b, W[463][2][1]); et = y end; do local P; u = W[463][1][1]; P = e[1]; e[1] = W[463][4][1]; W[463][4][1] = P; P = Z; Z = W[463][2][1]; W[463][2][1] = P; P = o; o = c[1]; c[1] = P end; O = m(13, O) elseif h == 14 then if cZ == nil then y = ''; Z = {(J - 246516981), (247927859 - J), (J - 246516779), (J - 243656911), (J - 246516833), (J - 246516989), (246557313 - J)}; b = {235, 102, 61}; e[1] = (253446501 - J) end; do local P; W[463][3][1] = W[463][4][1]; W[463][4][1] = y; P = o; o = Z; Z = P end; U = m(79665922, U) end end end if W[184] then continue end until false end end else if not (aH <= 774) then if 781 >= aH then return l(...) end else if aH >= 774 then l = H end end end end else if 718 <= aH then if aH < 746 then if not (aH > 725) then if aH > 718 then if not (725 ~= aH) then W[aH - 518] = not true end else if not (aH > 718) then W[aH + 56] = aH + 8833 end end else if not (aH <= 732) then W[(862 + 429) - 429] = aH + 7589 else W[aH - 548] = not false end end else if not (aH >= 753) then if 746 <= aH then W[(217 + 319) - 319] = 442505 end else W[(aH - aH) + 806] = aH + 9782 end end else if not (aH >= 704) then if aH > 676 then if aH <= 683 then if 683 == aH then L = aH + 590 end else if aH > 690 then if 697 == aH then ab = aH ~= 683 end else if aH >= 690 then W[(782 + 118) - 118] = aH + 8265 end end end else if not (aH < 676) then W[(672 + 408) - 408] = aH + 3592 else if 669 <= aH then W = {} end end end else if 704 < aH then W[aH + 110] = aH + 2505 else W[(646 + 102) - 102] = aH + 8421 end end end end end end; return gH(W[514][13], ao, ay, o, R, aC, W[514][6], N, b, I, ax, W[514][1], q, n, C, W[514][15], W[514][5], ...) end; q[1] = (if W[101] == 256603 then W[514][8][1] else W); M[1] = function(...) local hh = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H for am = 446, 239, -9 do if am < 356 then if 284 >= am then if am < 266 then if not (am >= 257) then if am < 248 then if am <= 239 then return b(...) end else if not (am > 248) then b = l end end else l = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t = nil, {}, {}, nil, {}, nil, nil, {}, nil, nil, {}, nil, {}, nil, nil, {}, {}, {} W[556] = {}; for ak = 1, 3 do W[556][ak] = {} end; local M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx = ... u[1] = ba; q[1] = aa; S[1] = bm; l[1] = be; e[1] = bp; H[1] = bx; local k, K = (if not W[120] then 0xd45dc598 else 67022), (if W[74] then 0xfc133599 else 699904) while true do local J = m(k, K); local x = J // 1024; local h = J % 1024; local s = (x // 4 + 526154) % 13; if s == 8 then if not (x ~= 660412) then if 1 == h then W[137] = getfenv(); W[229] = string; W[180] = string.char; O[1], B, b, W[556][3][1], I, X = X, O[1], I, t[1], b, B; K = m(K, 0xe) elseif h == 15 then W[208] = W[180](((237 + 256 - 135) - (((237 + 256 - 135)) // 256) * 256), ((221 + 256 - 110) - (((221 + 256 - 110)) // 256) * 256), ((248 + 256 - 134) - (((248 + 256 - 134)) // 256) * 256), ((192 + 256 - 83) - (((192 + 256 - 83)) // 256) * 256), ((0 + 256 - 159) - (((0 + 256 - 159)) // 256) * 256), ((10 + 256 - 150) - (((10 + 256 - 150)) // 256) * 256)); W[25] = W[229][W[208]]; Y[1], W[556][1][1], B, W[556][2][1], y, O[1] = O[1], B, Y[1], Z, I, y; k = m(2123347988, k) end end elseif s == 11 then if not (1421394 ~= x) then if 29 > h and h > 26 then if aN == nil then O[1] = ''; X = (J - 1439641170); W[556][3][1] = {(124 - 4) + 4, 164, (2 + 6) - 6, 77}; y = {(1456719034 - J), (J - 1455507296), (J - 1455507326), (1456624828 - J), (1455507572 - J), (J - 1455443570), (1455507700 - J)} end; X, I, W[556][1][1] = W[556][1][1], B, X; k, K = m(K, 4), k elseif not (31 ~= h) then if aN == nil then O[1] = ae(W[556][1][1], W[556][3][1], y); aN = O[1] end; I, Y[1], W[556][1][1], C, o = Y[1], I, o, W[556][1][1], C; k = m(20, k) elseif 11 == h then if bR == nil then O[1] = ''; W[556][3][1] = {66, 8, (72 + 18) - 18, 107, 220}; C = (J - 1452203599); y = {(1455507542 - J), (1456358336 - J), (J - 1455507258), (1456139354 - J), (1455507562 - J), (1455507554 - J), (1455548728 - J)} end; t[1], y, B, W[556][3][1], W[556][1][1], X = I, X, Y[1], W[556][1][1], W[556][3][1], y; K = m(30, K) elseif not (h ~= 21) then if bR == nil then O[1] = af(C, W[556][1][1], X); bR = O[1] end; do local P; P = t[1]; t[1] = O[1]; O[1] = P; P = y; y = o; o = P end; k = m(k, 0x51a3300e) end end elseif s == 1 then if not (x ~= 120990) then if h == 27 then b = (if not W[74] then W else W[137][aN]); o = bR; W[556][3][1] = o; B = b[W[556][3][1]]; O[1] = function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c, I, S for al = 823, 911, 4 do if not (al <= 879) then if not (al > 891) then if 887 < al then else if not (al >= 887) then W[732] = al + 3274 else W[77] = not true end end else if not (al > 899) then if 895 >= al then if not (895 ~= al) then end else if not (al ~= 899) then W[(780 + 247) - 247] = al + 4615 end end else if not (al < 911) then return aS(...) else if not (al > 903) then if 903 <= al then B = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c = nil, nil, nil, nil, nil, nil, nil, nil, nil W[470] = {}; for ak = 1, 3 do W[470][ak] = {} end; local q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao = ... local I, X = 1092091565, 0x4c021c8f repeat local J = m(I, X); local x = J % 8388608; local h = J // 8388608; if 187776 >= x then if x ~= 187777 then if h > 26 and not (h >= 28) then Z = W[32][aV]; B = function(...) local iG = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y for j = 85, 190, 7 do if j <= 120 then if not (j < 120) then if 120 >= j then ab = j ~= 169 end else if not (j >= 106) then if j < 92 then L = j - j + 0 else if j >= 99 then if j <= 99 then W = {} end else if 92 >= j then L = j - j + 0 end end end else if not (j < 113) then if not (j > 113) then W[(j - j) + 868] = j + 7240 end else if j ~= 107 then L = j + 491 end end end end else if j > 141 then if not (j < 183) then if j > 183 then if j ~= 191 then return aO(...) end else if not (j > 183) then aO = ab end end else if 162 >= j then if j > 155 then if j <= 162 then W[j + 582] = j + 488 end else if j < 155 then if j <= 148 then W[(742 + 343) - 343] = j ~= 99 end else if 155 <= j then W[j - 8] = j == j end end end else if j >= 176 then if j ~= 177 then ab = function(...) local m = bit32.bxor; local ee, fm, fW, gg, fk, eb, fr, fF, fY local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n = nil, nil, {}, nil, nil, nil, nil, {}, nil, nil, {}, nil, nil, nil, nil, {}, nil, nil, nil, nil, {}, nil, nil, nil, {}, nil, nil, nil, nil, nil, nil, {} W[524] = {}; for ak = 1, 8 do W[524][ak] = {} end; local ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co, cP, db, ap, cf, dd, al, dZ = ... local v, w = 2934067120, 0x36ef151c while true do local J = m(v, w); local x = J % 134217728; local h = J // 134217728; if 419869 < x then if 1013270 > x then if x < 500395 then if x < 468427 then if not (16 ~= h) then while W[69] do W[1076] = W[176] end; do local P; X = l; R[1] = k; k = I; I = t; P = y; y = T; T = V; V = P; P = c; c = q; q = P end; w = m(w, 0x78000000) elseif not (11 ~= h) then d = aY; W[524][5][1] = d; c = W[524][5][1]; do local P; I = t; P = T; T = y; y = P; P = q; q = c; c = P end; w = m(w, 0xa0000000) elseif not (31 ~= h) then H[1][z] = q; y = bT; z = y; X = ao[1]; H[1][z] = X; z = fW; X = W[67][cq]; W[524][6][1] = cL; W[524][4][1] = X[W[524][6][1]]; W[524][6][1], l, e, W[524][7][1], N, c = W[524][7][1], R[1], N, W[524][6][1], c, e; v = m(0xb8000000, v) elseif h == 8 then y = (533321 + (85866679)); K = y; i[1] = W[67][cq]; q = fY; d = i[1][q]; y = (860006 + (-860006)); I = y; N = W[67][cq]; V = fm; W[524][2][1] = N[V]; W[524][6][1], X, O[1], Z, e, y, i[1], U, K = X, W[524][6][1], z, i[1], y, e, W[524][5][1], K, U; w = m(w, 3489660928) elseif not (h <= 17 or h >= 19) then g = W[67][bk]; e = bj; Y = e; n[1] = g[Y]; C = n[1](); y = dZ[1]; W[524][8][1] = C - y; l = 1000; B = W[524][8][1] * l; X = W[524][4][1](U, d(I, W[524][2][1](B))); H[1][O[1]] = X; O[1] = gg; W[524][6][1] = bP[1]; H[1][O[1]] = W[524][6][1]; p, n[1], U, N = n[1], p, N, U; v = m(v, 3623923307) end else if not (468427 ~= x) then if not (h <= 27 or h >= 30) then if fY == nil then W[524][1][1] = {(121 - 5) + 5, (51 - 8) + 8, 58}; V = (3896602824 - J); d = {(3892782640 - J), (3893813992 - J), (J - 3892782304), (J - 3889837678), (J - 3892782344), (3892782624 - J), (3892844400 - J)}; W[524][3][1] = '' end; do local P; P = l; l = Z; Z = P end; w = m(w, 1744830464) elseif not (h ~= 16) then if fY == nil then W[524][3][1] = af(V, W[524][1][1], d); fY = W[524][3][1] end; C, V, t, S[1], W[524][5][1], W[524][8][1], W[524][6][1] = U, W[524][6][1], S[1], p, W[524][8][1], W[524][5][1], V; v = m(v, 2550792958) end end end else if x < 875180 then if 576819 >= x then if x >= 576819 then if h == 29 then repeat if fW == nil then n[1] = {(3892891102 - J), (3894349680 - J), (J - 3892890748), (3893823072 - J), (3892891104 - J), (J - 3892890746), (3892901636 - J)}; W[524][3][1] = ''; C = (J - 3882766690); W[524][1][1] = {(63 - 25) + 25} end; T, V, N, K = K, N, V, T; v = m(v, 3355443200) until W[147] elseif not (4 ~= h) then if fW == nil then W[524][3][1] = af(C, W[524][1][1], n[1]); fW = W[524][3][1] end; l, U, y, n[1], k, t, g, N = o, g, c, N, t, k, U, n[1]; w = m(w, 2147483648) elseif not (20 ~= h) then u[1] = co[1]; V = fk; T = bp[1]; q = bO; b = T[q]; H[1] = {}; I = aU; i[1] = I; l = cc[1]; X, n[1], O[1], z, d, W[524][8][1], c = d, W[524][8][1], S[1], i[1], X, n[1], p; v = m(v, 2013265920) elseif h == 27 then H[1][z] = l; z = aL; l = cf[1]; H[1][z] = l; z = bq; l = ba[1]; H[1][z] = l; I = bf; z = I; l = al[1]; H[1][z] = l; z = bd; do local P; i[1] = B; B = Y end; v = m(0x70118a86, v) end else if not (x > 500395) then if not (h >= 25) and not (h <= 23) then if bT == nil then W[524][3][1] = af(e, W[524][1][1], C); bT = W[524][3][1] end; i[1], k, W[524][5][1], T, C, p, W[524][8][1], y, c, O[1], Z, V = c, y, W[524][8][1], O[1], Z, V, p, q, i[1], t, C, e; v, w = w, m(3088211036, v) end end end else if 690169 >= x then if x ~= 690170 then if not (h <= 3 or h >= 5) then repeat if fm == nil then W[524][5][1] = (545384988 - J); W[524][3][1] = ''; y = {(J - 537561002), (540255254 - J), (J - 537561052), (J - 536017870), (J - 537561058), (537561252 - J), (537593104 - J)}; W[524][1][1] = {(206 + 9) - 9, 77, 172, 192, 147} end; do local P; z = O[1]; P = H[1]; H[1] = n[1]; n[1] = P; P = d; d = t; t = P; P = C; C = N; N = P end; v = m(268435456, v) until W[147] elseif not (7 <= h or 5 >= h) then if fm == nil then W[524][3][1] = af(W[524][5][1], W[524][1][1], y); fm = W[524][3][1] end; X, z, b, c, T = b, T, X, n[1], z; w = m(w, 0xe0000000) elseif h == 26 then if bd == nil then W[524][5][1] = (J - 3487267193); y = {(3492385064 - J), (J - 3490350918), (3490351164 - J), (3492600522 - J), (3490351258 - J), (J - 3490315976), (3490351180 - J)}; W[524][1][1] = {176}; W[524][3][1] = '' end; do local P; n[1] = y; P = W[524][6][1]; W[524][6][1] = u[1]; u[1] = P end; v = m(1073741824, v) elseif not (h ~= 18) then if bd == nil then W[524][3][1] = ae(W[524][5][1], W[524][1][1], n[1]); bd = W[524][3][1] end; do local P; Z = K; K = b; b = I; P = W[524][8][1]; W[524][8][1] = R[1]; R[1] = P end; v = m(0x20000000, v) elseif not (h >= 23) and 21 < h then if cL == nil then W[524][5][1] = (J - 2948878222); n[1] = {(J - 2953479978), (2953480286 - J), (2955520362 - J), (J - 2953450048), (2953804766 - J), (2953480266 - J), (J - 2953480050)}; W[524][3][1] = ''; W[524][1][1] = {17, 96, 203} end; do local P; p = d; d = l; P = q; q = Z; Z = P end; v = m(v, 1746815423) end end else if 862005 <= x then if h == 3 then if bq == nil then W[524][1][1] = {(174 + 18) - 18}; d = {(J - 403515004), (405217104 - J), (J - 403491118), (403515268 - J), (403515362 - J), (403682814 - J), (403515388 - J)}; W[524][3][1] = ''; W[524][6][1] = (413090604 - J) end; S[1], u[1], O[1], y, t, T, U = y, T, t, S[1], O[1], u[1], W[524][7][1]; v, w = w, m(3088785439, v) end else if 11 < h and h < 13 then if eb == nil then d = {(1611411252 - J), (J - 1611411030), (J - 1608633396), (1611420074 - J), (1613246884 - J), (J - 1611411094), (J - 1611411138)}; k = (1625558048 - J); W[524][1][1] = {165}; W[524][3][1] = '' end; do local P; t = K; W[524][5][1] = y; C = o; P = I; I = V; V = P end; v = m(v, 2417680258) elseif not (31 <= h or 29 >= h) then if eb == nil then W[524][3][1] = ad(d, W[524][1][1], k); eb = W[524][3][1] end; U, W[524][6][1], y, p, M = W[524][6][1], U, I, M, p; v, w = m(2283462530, w), v elseif not (16 <= h or 14 >= h) then if ee == nil then W[524][3][1] = ''; k = (2015441567 - J); d = {(J - 2014064210), (2014064504 - J), (2016671178 - J), (J - 2014009018), (2015435108 - J), (2014064468 - J), (2014064578 - J)}; W[524][1][1] = {(196 - 12) + 12, 223, (186 + 8) - 8, 233, 248, (39 - 7) + 7, 150, 32, 131, 110} end; do local P; o = H[1]; H[1] = M; I = t; P = W[524][7][1]; W[524][7][1] = k; k = P end; w = m(w, 0x401adf82) elseif not (7 ~= h) then if ee == nil then W[524][3][1] = ad(d, W[524][1][1], W[524][7][1]); ee = W[524][3][1] end; N, k, l, W[524][6][1], K, I, V, W[524][7][1] = l, W[524][6][1], N, k, I, C, W[524][7][1], V; v, w = m(3490384656, w), v end end end end else if x == 875180 then if not (19 ~= h) then W[67] = getfenv(); W[231] = string; W[81] = string.char; c, W[524][8][1], H[1], X, I = X, b, I, c, H[1]; w = m(w, 536870912) elseif 23 == h then W[28] = W[81](((39 + 256 - 193) - (((39 + 256 - 193)) // 256) * 256), ((158 + 256 - 47) - (((158 + 256 - 47)) // 256) * 256), ((225 + 256 - 111) - (((225 + 256 - 111)) // 256) * 256), ((169 + 256 - 60) - (((169 + 256 - 60)) // 256) * 256), ((159 + 256 - 62) - (((159 + 256 - 62)) // 256) * 256), ((139 + 256 - 23) - (((139 + 256 - 23)) // 256) * 256)); W[128] = W[231][W[28]]; b, X, e, Y, V, p, S[1] = e, V, S[1], p, X, Y, k; w = m(2281701376, w) elseif 7 > h and h > 5 then if bT == nil then W[524][1][1] = {222}; C = {(J - 806181389), (806656273 - J), (806181749 - J), (808931977 - J), (806181593 - J), (806181775 - J), (806205641 - J)}; W[524][3][1] = ''; K = (J - 794066615) end; do local P; W[524][6][1] = T; P = i[1]; i[1] = S[1]; S[1] = P; P = e; e = K; K = o; o = P end; v = m(0xf0022cba, v) end end end end else if not (x >= 1656757) then if 1443626 <= x then if x <= 1443626 then if x == 1443626 then if not (20 ~= h) then if W[176] == 621356 then if bq == nil then W[524][3][1] = ah(W[524][6][1], d, W[524][1][1]); bq = W[524][3][1] end; do local P; W[524][7][1] = K; K = O[1]; P = d; d = N; N = P; P = Y; Y = R[1]; R[1] = P end; v = m(3489660928, v) else W[1019] = W[176] end elseif 14 == h then if W[176] == 621356 then if fr == nil then W[524][1][1] = {226}; W[524][3][1] = ''; W[524][6][1] = (1893362887 - J); N = {(J - 1880491583), (J - 1880491667), (J - 1877196337), (1880507191 - J), (1883960067 - J), (1880491871 - J), (1880491977 - J)} end; u[1], d, K, B, Z = d, u[1], Z, Y, K; v, w = m(1207959552, w), v else W[1034] = W[176] end elseif not (7 ~= h) then repeat if fr == nil then W[524][3][1] = ad(N, W[524][1][1], W[524][6][1]); fr = W[524][3][1] end; Y, p, t, y, i[1] = i[1], I, y, t, T; v = m(0x10000000, v) until W[147] elseif 5 == h then if bk == nil then W[524][6][1] = (J - 658403970); W[524][1][1] = {140, 252}; N = {(J - 668589845), (J - 672532111), (672532355 - J), (675734075 - J), (672532305 - J), (J - 672504989), (672532303 - J)}; W[524][3][1] = '' end; do local P; I = W[524][7][1]; P = V; V = y; y = P end; w = m(w, 2415919104) elseif not (h ~= 23) then while W[69] do W[1088] = W[176] end; if bk == nil then W[524][3][1] = ae(W[524][6][1], W[524][1][1], N); bk = W[524][3][1] end; W[524][7][1], H[1], n[1], O[1] = u[1], n[1], H[1], W[524][6][1]; v = m(4027435550, v) end end else if 1503577 < x then if not (x < 1574444) then if 13 == h then if aL == nil then W[524][3][1] = ah(k, N, W[524][1][1]); aL = W[524][3][1] end; T, U = U, T; v = m(v, 2013265920) elseif h == 2 then if bf == nil then k = (J - 268942894); W[524][1][1] = {217}; N = {(J - 270009825), (J - 267159623), (270012195 - J), (J - 270009835), (270010115 - J), (272040893 - J), (270010035 - J)}; W[524][3][1] = '' end; o, i[1], C, p, W[524][8][1], W[524][6][1] = i[1], o, T, W[524][8][1], p, g; v, w = m(0xd0000000, w), v elseif h == 24 then if bf == nil then W[524][3][1] = ah(k, N, W[524][1][1]); bf = W[524][3][1] end; do local P; T = W[524][5][1]; P = n[1]; n[1] = V; V = k; k = P; P = R[1]; R[1] = l; l = P end; v = m(0xf0000000, v) elseif 6 == h then if fk == nil then W[524][3][1] = ''; N = {(J - 803860571), (J - 806880811), (J - 806880717), (809304757 - J), (J - 806880747), (806918881 - J), (806880965 - J)}; W[524][1][1] = {112, 189, 211, 207, 192, 14, 235, (249 - 7) + 7, 139, 117, 79, (61 - 4) + 4, 195, (48 + 3) - 3, 178, 100, (48 - 14) + 14, (140 + 25) - 25, 242, 101, 84, 115, 58, 226, 240, 68, 85, (23 + 25) - 25, 139, 57, (210 + 13) - 13, 152, 37, (103 - 23) + 23, 38, 33, 113, 78, (183 - 16) + 16, (5 + 29) - 29, 209, 105, 115, 209, 147, 190, 66, (55 - 25) + 25}; V = (J - 795702565) end; do local P; W[524][5][1] = V; P = W[524][6][1]; W[524][6][1] = d; d = P end; w = m(0x78000000, w) elseif h == 9 then if fk == nil then W[524][3][1] = ae(W[524][5][1], W[524][1][1], N); fk = W[524][3][1] end; do local P; g = p; V = O[1]; O[1] = z; P = i[1]; i[1] = b; b = P; P = y; y = N; N = Y; Y = P end; w = m(1746043349, w) end end else if not (x < 1503577) then if not (12 ~= h) then while W[69] do W[1031] = W[176] end; if eb == nil then W[524][3][1] = ''; k = (J - 1597969428); W[524][1][1] = {(165 + 28) - 28}; d = {(1612116402 - J), (1612116446 - J), (J - 1609338546), (1612125224 - J), (1613952034 - J), (J - 1612116244), (1612116338 - J)} end; do local P; W[524][5][1] = y; C = o; t = K; P = I; I = V; V = P end; v, w = w, m(v, 0x90000000) elseif not (h <= 29 or h >= 31) then if eb == nil then W[524][3][1] = ad(d, W[524][1][1], k); eb = W[524][3][1] end; do local P; y = I; P = M; M = p; p = P; P = W[524][6][1]; W[524][6][1] = U; U = P end; v = m(v, 2281701376) elseif not (15 ~= h) then if ee == nil then k = (J - 2013392277); d = {(2014769634 - J), (J - 2014769340), (2017376328 - J), (J - 2014714168), (2016140258 - J), (2014769618 - J), (J - 2014769266)}; W[524][3][1] = ''; W[524][1][1] = {196, (223 + 16) - 16, 186, 233, 248, 39, 150, 32, 131, (110 + 3) - 3} end; do local P; o = H[1]; I = t; H[1] = M; P = W[524][7][1]; W[524][7][1] = k; k = P end; v = m(v, 1073741824) elseif not (h ~= 7) then if ee == nil then W[524][3][1] = ad(d, W[524][1][1], W[524][7][1]); ee = W[524][3][1] end; do local P; K = I; I = C; P = l; l = N; N = P; P = k; k = W[524][6][1]; W[524][6][1] = P; P = W[524][7][1]; W[524][7][1] = V; V = P end; w = m(w, 3490829458) end end end end else if x >= 1363526 then if x <= 1363526 then if h == 27 then if cL == nil then W[524][3][1] = ad(n[1], W[524][1][1], W[524][5][1]); cL = W[524][3][1] end; do local P; I = H[1]; H[1] = S[1]; P = Z; Z = W[524][8][1]; W[524][8][1] = C; C = P end; v = m(3221225472, v) elseif not (3 ~= h) then while W[69] do W[984] = W[176] end; if cq == nil then n[1] = {(404016767 - J), (404055839 - J), (404016727 - J), (J - 401524537), (J - 404016605), (J - 404016539), (404033477 - J)}; W[524][5][1] = (416960486 - J); W[524][1][1] = {147, (182 - 7) + 7, 83, 220}; W[524][3][1] = '' end; d, W[524][5][1], S[1], X, t, C, M = X, C, z, d, M, W[524][5][1], t; w = m(3623878656, w) elseif not (h >= 25) and 23 < h then if cq == nil then W[524][3][1] = af(C, W[524][1][1], n[1]); cq = W[524][3][1] end; do local P; P = Z; Z = b; b = P end; v = m(0x281c0375, v) end else if 1441527 <= x then if h == 15 then if aY == nil then W[524][3][1] = ''; V = (2024406314 - J); Z = {(J - 2014707266), (2014864996 - J), (J - 2014645606), (J - 2014707232), (2014707700 - J), (2017406608 - J), (J - 2014707220)}; W[524][1][1] = {} end; do local P; q = k; t = N; N = z; P = i[1]; i[1] = V; V = K; K = P end; w = m(2147483648, w) elseif not (h ~= 31) then if aY == nil then W[524][3][1] = ah(i[1], Z, W[524][1][1]); aY = W[524][3][1] end; e, R[1], W[524][7][1], z, S[1], W[524][5][1] = W[524][5][1], S[1], M, N, R[1], c; w = m(w, 536870912) elseif not (h ~= 27) then if aU == nil then i[1] = (J - 3611834521); W[524][3][1] = ''; Z = {(3625320294 - J), (3626180274 - J), (J - 3625267694), (J - 3625319946), (J - 3625320016), (3628953384 - J), (3625320382 - J)}; W[524][1][1] = {7} end; do local P; k = O[1]; O[1] = W[524][5][1]; P = e; e = l; l = P; P = z; z = K; K = P end; w = m(w, 3221225472) elseif 3 == h then if aU == nil then W[524][3][1] = ah(i[1], Z, W[524][1][1]); aU = W[524][3][1] end; do local P; W[524][5][1] = B; c = t; t = H[1]; H[1] = C end; v = m(v, 1612110954) end end end else if x ~= 1013271 then if 24 == h then if bT == nil then W[524][3][1] = af(e, W[524][1][1], C); bT = W[524][3][1] end; i[1], k, W[524][5][1], T, C, p, W[524][8][1], y, c, O[1], Z, V = c, y, W[524][8][1], O[1], Z, V, p, q, i[1], t, C, e; w = m(3088746721, w) end end end end else if not (x > 1709923) then if not (x > 1656757) then if x >= 1656757 then if 21 == h then l = bB[1]; t = l; R[1] = t; if not l then do local P; S[1] = M; o = q; q = c; p = O[1]; P = g; g = U; U = P; P = N; N = e; e = P; P = i[1]; i[1] = T; T = P end; w = m(0x28000000, w) else do local P; p = O[1]; o = q; q = c; S[1] = M; P = U; U = g; g = P end; v = m(v, 402653184) end elseif 22 == h then do local P; c = W[524][6][1]; M = o; o = S[1]; W[524][6][1] = R[1]; P = N; N = e; e = P; P = I; I = b; b = P; P = i[1]; i[1] = T; T = P; P = C; C = W[524][7][1]; W[524][7][1] = P end; v = m(941489162, v) elseif 16 == h then do local P; c = W[524][6][1]; M = o; o = S[1]; Y = U; W[524][6][1] = R[1]; P = t; t = C; C = W[524][7][1]; W[524][7][1] = W[524][5][1]; W[524][5][1] = P; P = b; b = I; I = T; T = P end; w = m(w, 0x701a92a8) end end else if 20 == h then W[972] = W[176] + 880; if bj == nil then W[524][3][1] = ae(u[1], W[524][1][1], Z); bj = W[524][3][1] end; Z, M, o = o, d, Z; v = m(v, 2147483648) elseif not (4 ~= h) then if fF == nil then o = {(538580856 - J), (538580968 - J), (541278670 - J), (J - 538577050), (538987092 - J), (J - 538580772), (J - 538580666)}; W[524][1][1] = {1}; u[1] = (550219672 - J); W[524][3][1] = '' end; do local P; d = H[1]; N = t; P = u[1]; u[1] = k; k = P end; v = m(v, 0xf0000000) elseif not (h <= 24 or h >= 27) then repeat if fF == nil then W[524][3][1] = ad(o, W[524][1][1], k); fF = W[524][3][1] end; l, H[1], o, d = W[524][5][1], l, d, o; w = m(0xb00ce63a, w) until W[147] end end else if not (x ~= 1822004) then if not (h ~= 9) then if gg == nil then W[524][1][1] = {47}; W[524][3][1] = ''; O[1] = (1224194018 - J); N = {(J - 1206314801), (1209781561 - J), (1209781607 - J), (1211791237 - J), (J - 1209781421), (J - 1209727529), (1209781647 - J)} end; do local P; P = C; C = c; c = P; P = k; k = O[1]; O[1] = P; P = t; t = V; V = P end; v, w = m(w, 1879048192), v elseif not (7 ~= h) then repeat if gg == nil then W[524][3][1] = ae(k, W[524][1][1], N); gg = W[524][3][1] end; l, U, b, H[1] = b, H[1], l, U; v = m(v, 134217728) until W[147] elseif 6 == h then if bO == nil then W[524][3][1] = ''; W[524][1][1] = {33, 201, 230, (240 - 18) + 18, (144 + 13) - 13, 197, 63, 19, 74, 204}; N = {(807144145 - J), (807128399 - J), (807128425 - J), (810947653 - J), (807128381 - J), (807185305 - J), (807128419 - J)}; k = (813316894 - J) end; do local P; P = I; I = H[1]; H[1] = P; P = W[524][5][1]; W[524][5][1] = C; C = P; P = o; o = q; q = P end; v = m(0xa01f8ff1, v) end end end end end else if not (x > 309654) then if 205469 >= x then if x > 202161 then if not (x > 205469) then if not (h <= 14 or h >= 16) then if bj == nil then W[524][3][1] = ''; W[524][1][1] = {236, (174 + 11) - 11, 109, 209, (35 + 26) - 26}; Z = {(2016718248 - J), (2013471490 - J), (J - 2013471374), (2016261130 - J), (2013471610 - J), (2013528814 - J), (2013471554 - J)}; i[1] = (J - 2011598231) end; do local P; P = i[1]; i[1] = u[1]; u[1] = P end; v = m(3625530878, v) end end else if not (x > 202161) then if h == 17 then n[1][O[1]] = c; O[1] = o(T, b(k, n[1])); return end end end else if x >= 309654 then if x ~= 309655 then if not (h ~= 18) then if bO == nil then W[524][3][1] = ae(k, W[524][1][1], N); bO = W[524][3][1] end; p, W[524][8][1], O[1], M, T = O[1], W[524][5][1], p, V, W[524][8][1]; v = m(0x18000000, v) elseif h == 17 then if aL == nil then k = (2294784991 - J); W[524][3][1] = ''; W[524][1][1] = {(32 - 4) + 4}; N = {(J - 2282010999), (2282288237 - J), (2282057241 - J), (2282011189 - J), (J - 2282010811), (2282508259 - J), (J - 2282010913)} end; i[1], W[524][5][1], u[1], V, p, z = z, c, p, Z, C, i[1]; v = m(v, 3759980474) end end else if 279237 <= x then if x ~= 279238 then if not (18 ~= h) then if bO == nil then W[524][3][1] = ae(k, W[524][1][1], N); bO = W[524][3][1] end; p, W[524][8][1], O[1], M, T = O[1], W[524][5][1], p, V, W[524][8][1]; w = m(402717523, w) elseif not (17 ~= h) then if aL == nil then k = (2294754574 - J); W[524][3][1] = ''; N = {(2281980644 - J), (2282257820 - J), (J - 2281934402), (2281980772 - J), (J - 2281980394), (2282477842 - J), (2281980730 - J)}; W[524][1][1] = {(32 - 25) + 25} end; i[1], W[524][5][1], u[1], V, p, z = z, c, p, Z, C, i[1]; w = m(w, 3759949033) end end else if x <= 251165 then if 30 == h then W[524][5][1] = W[524][6][1]; c = W[524][5][1]; k = not W[524][6][1]; if not k then do local P; S[1] = Z; U = t; t = X; P = o; o = u[1]; u[1] = P; P = b; b = T; T = P; P = i[1]; i[1] = I; I = P; P = p; p = k; k = P end; w = m(1879380843, w) else do local P; U = t; P = k; k = p; p = P end; v = m(v, 0x68000000) end elseif not (19 ~= h) then X, t, R[1], b, k, y, o, i[1], V, T, u[1], S[1] = l, X, k, T, i[1], V, u[1], I, y, b, o, Z; w = m(0xc005136b, w) end end end end end else if x >= 419869 then if x ~= 419870 then if not (h ~= 9) then while W[69] do W[936] = W[176] end; O[1] = eb; W[524][6][1] = bx[1]; H[1][O[1]] = W[524][6][1]; O[1] = fr; W[524][6][1] = ax[1]; H[1][O[1]] = W[524][6][1]; O[1] = fF; W[524][6][1] = dd[1]; i[1] = W[524][6][1]; W[524][7][1] = i[1]; if W[524][6][1] then K, N, R[1], H[1], X = X, H[1], y, N, K; v, w = m(0xf8000000, w), v else K, z, N, R[1], c, H[1], W[524][7][1], X = X, q, H[1], y, W[524][7][1], N, c, K; v = m(0x50000000, v) end elseif not (h ~= 22) then W[524][5][1], N, n[1], i[1], z, R[1], c, l, W[524][7][1], y, Y = l, q, N, R[1], n[1], i[1], W[524][7][1], Y, c, X, S[1]; v = m(939883948, v) elseif 3 == h then do local P; W[524][5][1] = l; P = i[1]; i[1] = R[1]; R[1] = P end; v = m(1207959552, v) elseif not (10 ~= h) then while W[69] do W[955] = W[176] end; W[524][4][1] = ee; R[1] = W[524][4][1]; c = R[1]; N, n[1], z, l, y, Y = z, N, n[1], Y, X, S[1]; w = m(w, 0xd8057dac) end end else if h == 17 then W[524][4][1] = bB[1]; K = aY; T = W[524][4][1] .. K; t = T; W[524][6][1] = t; do local P; Y = U; P = t; t = W[524][7][1]; W[524][7][1] = W[524][5][1]; W[524][5][1] = P; P = I; I = T; T = P end; w = m(0x78076ea2, w) end end end end end end end else if not (j ~= 169) then W[j + 676] = j + 4388 end end end end else if not (j > 134) then if 127 >= j then W[(j - j) + 176] = 621356 else if j ~= 135 then W[j - 65] = false end end else if j >= 141 then W[(j - j) + 644] = j + 4369 end end end end end end; return iG(q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ...) end; H = Z(B); return end end else if not (x >= 1434146) then if not (x < 568515) then if not (h ~= 28) then if aV == nil then b = {244, 108, 59, 191, 104}; c = (J - 231982192); B = {(J - 235449506), (J - 233994112), (235501116 - J), (235449782 - J), (235449588 - J), (238264272 - J), (J - 235449466)}; Y = '' end; do local P; W[470][3][1] = u; P = o; o = H; H = P end; X = m(0x6000000, X) elseif not (h ~= 16) then if aV == nil then Y = ah(c, B, b); aV = Y end; B, c, l = l, B, c; I = m(I, 0x58a7143) end end else if x <= 1434146 then if not (h ~= 26) then W[32] = getfenv(); W[52] = string; W[13] = string.char; do local P; P = Y; Y = Z; Z = P; P = b; b = c; c = P end; X = m(X, 0x3800000) elseif h == 29 then repeat W[44] = W[13](((243 + 256 - 141) - (((243 + 256 - 141)) // 256) * 256), ((203 + 256 - 92) - (((203 + 256 - 92)) // 256) * 256), ((253 + 256 - 139) - (((253 + 256 - 139)) // 256) * 256), ((254 + 256 - 145) - (((254 + 256 - 145)) // 256) * 256), ((247 + 256 - 150) - (((247 + 256 - 150)) // 256) * 256), ((29 + 256 - 169) - (((29 + 256 - 169)) // 256) * 256)); W[55] = W[52][W[44]]; o, Z, B, H, u, Y = Z, o, Y, u, H, B; I = m(10309345, I) until W[68] end end end end until false end end else aS = B end end end end else if 859 >= al then if al >= 831 then if not (al < 851) then if al > 855 then if al >= 859 then W[(al - al) + 899] = al + 2263 end else if not (al > 851) then if not (al < 851) then ab = al ~= 887 end else if not (al > 855) then W[(al - al) + 68] = not false end end end else if not (al <= 843) then if al ~= 848 then W[(620 + 360) - 360] = al + 4786 end else if 843 <= al then W[680] = al ~= 831 else if al > 835 then L = al + 435 else if not (al <= 831) then if 835 == al then W[(al - al) + 628] = al + 2940 end else if not (al < 831) then W = {} end end end end end end else if not (al < 827) then if not (al < 827) then L = al - al + 1 end else if 823 == al then L = al - al + 1 end end end else if al < 871 then if al >= 867 then if al <= 867 then W[al - 697] = 451852 end else if 863 >= al then W[al - 150] = al + 6674 end end else if al >= 879 then if al ~= 880 then W[628] = al + 3281 end else if al <= 871 then W[(al - al) + 718] = al + 6863 else if al <= 875 then W[(al - al) + 774] = al + 8973 end end end end end end end end)(M, V, T, e, u, z, N, p, n, l, v, F, aT, S, bb, w, aR, aX, ao, ay, aC, H, q, ax, ...) end; local kl = B; W[556][2][1] = kl(O[1]); return end end end continue end end end else if 266 < am then if am >= 284 then if 284 <= am then W[(am - am) + 74] = true end else if not (am ~= 275) then W[am + 361] = am + 8665 end end else if am == 266 then W[(am - am) + 673] = am + 6485 end end end else if 338 <= am then if am >= 347 then if not (am > 347) then W[(120 + 49) - 49] = am ~= am end else if am ~= 339 then W[am + 547] = am + 2262 end end else if 311 >= am then if 293 >= am then W[am + 524] = am ~= 392 else if 311 <= am then W[(882 + 256) - 256] = am + 167 else if am ~= 303 then W[(am - am) + 670] = am ~= 356 end end end else if 320 >= am then W[am + 507] = am + 6488 else if am <= 329 then W[(866 + 479) - 479] = am + 9525 end end end end end else if not (am >= 428) then if not (am < 383) then if am <= 383 then if 383 >= am then W[76] = 393137 end else if not (am <= 392) then if not (am < 410) then if 410 >= am then if am ~= 411 then W[632] = am + 9434 end else if not (am ~= 419) then L = am + 68 end end else if am ~= 402 then ab = am ~= 401 end end else if 392 <= am then W[(am - am) + 867] = am + 2072 end end end else if am >= 374 then if 374 == am then end else if am < 365 then if am ~= 357 then W[601] = am + 4623 end else if am <= 365 then W[am + 350] = am + 2131 end end end end else if not (am <= 428) then if am <= 437 then if am ~= 438 then W = {} end else L = am - am + 0 end else if not (am ~= 428) then W[(651 + 300) - 300] = am + 1718 end end end end end end; return hh(W[514][13], ao, ay, o, R, aC, W[514][6], N, b, I, ax, W[514][1], q, n, C, W[514][8], W[514][15], W[514][5], ...) end; W[514][8][1] = M[1]; H[1] = function(...) local gH = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u for aB = 934, 883, -3 do if aB <= 916 then if not (aB >= 895) then if not (aB > 883) then if not (aB < 883) then return L(...) end else if not (aB <= 889) then if aB <= 892 then W[(713 + 232) - 232] = aB + 1762 end else if not (aB <= 886) then if aB >= 889 then aF = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil W[531] = {}; for ak = 1, 4 do W[531][ak] = {} end; local N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP = ... q = bx; Z = bB; y = ac; e = bg; Y = bP; local K, V = (if W[71] then 1921423242 else 1436817), 2009631217 repeat local J = m(K, V); local x = J % 4194304; local h = J // 4194304; local s = (x + 891560) % 7; if s == 3 then if not (x <= 405635 or x >= 628102) then if h == 9 then B = W[162][aN]; W[531][1][1] = bJ; i = B[W[531][1][1]]; local hk = (if not W[71] then W[584] else i); X = hk(); do local P; U = O; Z = k; O = S; S = W[531][4][1]; W[531][4][1] = X; W[531][3][1] = c; c = H; H = I; I = C; k = e; e = q; P = l; l = Y; Y = P end; K = m(K, 121795847) elseif h == 5 then return end elseif not (925307 ~= x) then if not (21 ~= h) then W[162] = getfenv(); W[41] = string; W[94] = string.char; do local P; W[531][1][1] = q; q = o; P = t; t = c; c = P end; V = m(29360128, V) elseif not (20 <= h or 17 >= h) then W[135] = W[94](((174 + 256 - 72) - (((174 + 256 - 72)) // 256) * 256), ((168 + 256 - 57) - (((168 + 256 - 57)) // 256) * 256), ((21 + 256 - 163) - (((21 + 256 - 163)) // 256) * 256), ((247 + 256 - 138) - (((247 + 256 - 138)) // 256) * 256), ((205 + 256 - 108) - (((205 + 256 - 108)) // 256) * 256), ((244 + 256 - 128) - (((244 + 256 - 128)) // 256) * 256)); W[93] = W[41][W[135]]; do local P; W[531][2][1] = O; o = U; U = c; P = I; I = X; X = P end; V = m(V, 51750488) end end elseif s == 0 then if 745407 < x and x < 891470 then if h == 3 then if bv == nil then O = ad(U, u, y); bv = O end; W[531][1][1], U, u, e, t, I = e, t, I, H, u, U; K = m(K, 0x800000) elseif not (3 <= h or 0 >= h) then k = (if W[4] then W else W[205] == 213131); B = k; W[531][2][1] = (if not W[71] then W[579] else W[571]); W[531][2][1] = (if W[205] ~= 213131 then W[593] else aR[1]); d = bv; q = (if W[71] then W else W); q = (if W[205] ~= 213131 then W[560] else d); W[531][2][1][q] = (if W[205] == 213131 then B else W[537]); B = aa[1]; k = (if W[205] ~= 213131 then W[570] else B)(S, Z, W[531][1][1], i, c); B = aT[1]; k = bM; W[531][2][1] = B[k]; W[531][3][1], W[531][2][1], H, i, O, Z, I = Z, i, W[531][4][1], W[531][2][1], I, W[531][3][1], O; V = m(121634816, V) elseif 28 == h then q = cr; local hJ = i; e = hJ(B, q); u = cM; U = e[u]; C = cO; l = U[(if W[205] ~= 213131 then W[534] else C)]; H = (if W[205] == 213131 then l else W[582])(U, S); k, Y, W[531][4][1], I, H, W[531][1][1], d = W[531][1][1], C, q, H, d, k, I; K = m(K, 0x2000000) elseif not (h ~= 20) then H = W[71]; B = H; local de = B; Y, l, I, S, e, C, O, q, U, W[531][4][1] = (if de then l else l), (if de then Y else Y), (if de then H else H), (if de then S else W[531][4][1]), (if de then e else k), (if de then I else I), (if de then U else U), (if de then q else e), (if de then O else O), (if de then W[531][4][1] else S); V = m(V, (if de then 0x6800000 else 48131400)) elseif not (h ~= 14) then do local P; H = c; X = W[531][4][1]; q = e; e = k; c = W[531][3][1]; k = Z; W[531][4][1] = S; S = U end; V = m(V, 0x1df4a5b) end elseif not (x <= 1035062 or x >= 1257286) then if h == 21 then if cr == nil then q = (J - 84283106); l = {(11 + 30) - 30, (93 + 3) - 3, 119, 162, 71, 82, 140}; O = {(J - 88353337), (J - 89235403), (89235465 - J), (92467029 - J), (J - 89235255), (89291863 - J), (J - 89235259)}; e = '' end; do local P; P = c; c = W[531][1][1]; W[531][1][1] = P; P = i; i = W[531][2][1]; W[531][2][1] = e; e = P end; V = m(V, 68238856) elseif not (h ~= 5) then if cr == nil then W[531][2][1] = ae(q, l, O); cr = W[531][2][1] end; do local P; S = e; e = d; b = o; d = Y; P = u; u = X; X = W[531][3][1]; W[531][3][1] = P end; V = m(0x6c00000, V) elseif not (30 ~= h) then if aN == nil then l = {109, (86 + 21) - 21, 237, 7}; q = (143050516 - J); O = {(J - 126984025), (128466529 - J), (J - 126984027), (128296265 - J), (126984255 - J), (J - 126984043), (J - 126933399)}; W[531][2][1] = '' end; c, W[531][4][1], O, U = W[531][4][1], c, U, O; K = m(K, 89210376) elseif 11 == h then if aN == nil then W[531][2][1] = af(q, l, U); aN = W[531][2][1] end; do local P; B = W[531][1][1]; H = X; P = u; u = l; l = P; P = y; y = q; q = P end; V = m(122764808, V) elseif h == 22 then if bv == nil then U = {(J - 93429661), (93429823 - J), (J - 93199367), (J - 93428429), (95501957 - J), (J - 93429729), (J - 93429519)}; u = {205, (232 - 26) + 26, (208 + 18) - 18, 135, 254, 254, 244, 147}; W[531][2][1] = ''; y = (104268620 - J) end; do local P; P = W[531][2][1]; W[531][2][1] = O; O = P end; K, V = m(89836925, V), K end end elseif s == 1 then if not (x ~= 40456) then if h == 21 then while W[4] do W[1033] = W[205] end; if cr == nil then e = ''; O = {(89002959 - J), (88120893 - J), (J - 88120831), (91352413 - J), (J - 88120639), (J - 88064433), (J - 88120643)}; q = (93073190 - J); l = {11, 93, 119, 162, 71, 82, (140 + 18) - 18} end; do local P; P = c; c = W[531][1][1]; W[531][1][1] = P; P = i; i = W[531][2][1]; W[531][2][1] = e; e = P end; V = m(V, 0x4000000) elseif not (6 <= h or 4 >= h) then if cr == nil then W[531][2][1] = ae(q, l, O); cr = W[531][2][1] end; S, e, d, u, X, W[531][3][1], b = e, d, Y, X, W[531][3][1], u, o; K, V = V, m(0x6d13e08, K) elseif not (h <= 28 or h >= 31) then if aN == nil then O = {(125869743 - J), (127351913 - J), (J - 125869411), (J - 124557503), (J - 125869513), (J - 125869427), (J - 125818783)}; l = {109, (86 + 28) - 28, 237, 7}; q = (141935900 - J); W[531][2][1] = '' end; do local P; P = U; U = O; O = P; P = W[531][4][1]; W[531][4][1] = c; c = P end; K, V = m(0x5400000, V), K elseif not (h ~= 11) then if aN == nil then W[531][2][1] = af(q, l, U); aN = W[531][2][1] end; q, B, l, H, u, y = y, W[531][1][1], u, X, l, q; K = m(121634816, K) elseif h == 22 then if bv == nil then y = (J - 81476284); u = {205, (232 - 23) + 23, 208, (135 - 12) + 12, 254, 254, (244 + 16) - 16, 147}; W[531][2][1] = ''; U = {(92315243 - J), (92315207 - J), (92545537 - J), (J - 92313813), (94387341 - J), (92315175 - J), (92315385 - J)} end; W[531][2][1], O = O, W[531][2][1]; K = m(88863605, K) end elseif x > 1248051 and not (x >= 1372742) then if 9 == h then B = W[162][aN]; W[531][1][1] = (if W[71] then bJ else W[573]); local gD, im = B, W[531][1][1]; i = gD[im]; X = (if W[205] ~= 213131 then W[540] else i)(); do local P; W[531][3][1] = c; c = H; Z = k; k = e; e = q; H = I; I = C; U = O; O = S; S = W[531][4][1]; W[531][4][1] = X; P = l; l = Y; Y = P end; K = m(0x75f4a5b, K) elseif h == 5 then return end end elseif s == 4 then if not (x ~= 682009) then if not (23 ~= h) then if cO == nil then O = {(97151082 - J), (J - 94490946), (97159932 - J), (J - 97150774), (J - 97150788), (98845046 - J), (J - 97150954)}; d = ''; b = (105112770 - J); q = {141, 29, 160, (91 - 22) + 22} end; Z, e, b, o, Y, l, C = o, Y, C, Z, e, q, b; V = m(0x3c00000, V) elseif not (h <= 23) and 25 > h then if cO == nil then d = ah(C, O, l); cO = d end; d, e = e, d; K = m(0x7800000, K) elseif not (6 ~= h) then if bJ == nil then O = {(J - 25847726), (29699846 - J), (J - 25847730), (J - 23959808), (J - 25847764), (J - 25847822), (25896916 - J)}; e = ''; l = {14, 246, 80, 117}; C = (J - 10018405) end; q, H, o = b, o, H; V = m(96468992, V) elseif not (h ~= 17) then if bJ == nil then e = af(C, l, O); bJ = e end; do local P; i = W[531][1][1]; W[531][1][1] = H; P = t; t = U; U = P; P = q; q = C; C = P end; K, V = m(V, 0x11bc819), K end elseif 1816611 == x then if not (h ~= 30) then if bM == nil then B = ''; q = {242, (241 + 20) - 20, (41 + 25) - 25, (175 + 14) - 14, 1, 156, 23, 18, (223 - 18) + 18, 83}; i = {(J - 125694568), (127645882 - J), (J - 127645534), (127920424 - J), (J - 127645582), (127694078 - J), (J - 127645678)}; b = (139622043 - J) end; do local P; P = Z; Z = o; o = P end; K = m(K, 96468992) elseif not (h ~= 9) then if bM == nil then B = ae(b, q, i); bM = B end; do local P; O = i; c = S; P = Y; Y = y; y = P; P = C; C = W[531][2][1]; W[531][2][1] = P end; V = m(V, 0x10af39) end end elseif s == 2 then if not (x <= 1366541 or x >= 1531998) then if not (31 ~= h) then do local P; H = c; c = W[531][4][1]; k = Z; X = S; S = U; W[531][4][1] = W[531][3][1]; P = d; d = C; C = P; P = e; e = Y; Y = P end; V = m(0x6812713, V) end end elseif s == 5 then if 726810 == x then if not (h <= 7) and not (h >= 10) then if cM == nil then O = {(38475751 - J), (38475673 - J), (39450367 - J), (38514693 - J), (40496063 - J), (38475723 - J), (J - 38475357)}; b = (J - 29904277); B = ''; q = {141, 231, 67, (153 + 24) - 24, 125, 45, (135 - 4) + 4, 233, 72, 218, (248 - 7) + 7} end; do local P; W[531][4][1] = y; W[531][3][1] = U; P = t; t = X; X = P; P = I; I = c; c = P end; V = m(71303168, V) elseif not (h ~= 24) then if cM == nil then B = ad(O, q, b); cM = B end; do local P; U = d; d = B; y = l; P = W[531][2][1]; W[531][2][1] = e; e = P end; V = m(V, 63012611) end end end if not W[4] then continue end until false end end else if aB ~= 887 then L = aF end end end end else if aB <= 904 then if 898 <= aB then if 904 <= aB then if aB <= 904 then W[aB - 699] = 213131 end else if 898 < aB then if not (aB < 901) then W[(aB - aB) + 814] = aB + 9480 end else if not (aB > 898) then W[aB - 244] = aB + 8452 end end end else if not (aB < 895) then W[(aB - aB) + 817] = aB + 5439 end end else if not (aB >= 916) then if 910 >= aB then if not (aB >= 910) then if aB >= 907 then W[aB - 903] = aB ~= aB end else if aB ~= 911 then W[(614 + 349) - 349] = aB ~= 904 end end else if not (913 ~= aB) then W[(aB - aB) + 71] = not false end end else W[(650 + 27) - 27] = aB ~= 931 end end end else if not (aB >= 922) then W[(678 + 244) - 244] = aB + 1690 else if not (aB <= 931) then if not (aB < 934) then W = {} end else if aB <= 925 then if not (aB >= 925) then if 922 <= aB then ab = aB ~= 910 end else if 925 <= aB then L = aB + 43 end end else if 928 < aB then if 931 <= aB then W[aB - 159] = aB ~= 892 end else if not (aB > 928) then W[(aB - aB) + 662] = aB + 4158 end end end end end end end end; return gH(W[514][13], ao, ay, o, R, aC, W[514][6], N, b, I, ax, W[514][1], q, n, C, W[514][8], W[514][15], W[514][5], M, ...) end; W[514][3][1] = H[1]; M[1] = (if W[120] then W[560] else W[514][3][1]); W[514][19][1] = function(...) local iY = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y for D = 627, 798, 9 do if not (D >= 699) then if D > 636 then if not (D < 672) then if 681 < D then if not (690 ~= D) then W[636] = D ~= 645 end else if 681 > D then if D ~= 673 then L = D + 708 end else if D <= 681 then ab = D ~= 771 end end end else if D <= 645 then W = {} else if D < 663 then W[616] = D + 8865 else if 663 >= D then W[D + 139] = D + 2670 end end end end else if not (D <= 627) then if not (636 ~= D) then L = D - D + 0 end else if not (D ~= 627) then L = D - D + 0 end end end else if 717 >= D then if 708 >= D then if not (D < 708) then W[(699 + 504) - 504] = D + 8064 else if D ~= 700 then W[D - 557] = true end end else if 717 >= D then W[877] = D + 6051 end end else if D > 744 then if not (D > 762) then if 753 >= D then if not (D < 753) then W[(D - D) + 872] = D + 6574 end else W[881] = D ~= 789 end else if D <= 780 then if 771 < D then aI = function(...) local m = bit32.bxor; local ge local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O = nil, nil, nil, nil, {}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil W[545] = {}; for ak = 1, 4 do W[545][ak] = {} end; local g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba = ... l[1] = ba; local q, i = (if W[142] then 0x98aff811 else 836683), (if W[90] then 1116892 else 0x20a39f55) while q do local J = m(q, i); local x = J % 134217728; local h = J // 134217728; local s = (x // 7 + 196397) % 7; if s == 3 then if not (x ~= 1004736) then if not (25 <= h or 23 >= h) then if br == nil then O = {169, 171, 140}; B = {(3222230211 - J), (J - 3221308119), (J - 3222178733), (3222230419 - J), (J - 3222230041), (3223436901 - J), (3222230301 - J)}; Y = (J - 3221593339); X = '' end; S, B, C, u = C, u, S, B; q = m(q, 1744984109) end end elseif s == 5 then if x == 1172476 then if h == 12 then I = W[545][4][1]; Y = y(c, S, I); b = Y; l[1] = b; Y = W[35][aV]; B = function(...) local gF = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c for a = 360, 520, 8 do if 472 > a then if a <= 384 then if 368 <= a then if a >= 376 then if 384 > a then if not (376 ~= a) then W[(a - a) + 791] = a ~= 432 end else if 384 >= a then W[(a - a) + 837] = a + 7204 end end else if 368 <= a then L = a + 372 end end else if a == 360 then W = {} end end else if 440 > a then if 416 < a then if 432 <= a then if 432 <= a then W[(a - a) + 103] = true end else if not (a < 424) then end end else if a > 400 then if not (a <= 408) then W[a + 191] = a + 5840 else if not (a > 408) then W[a + 284] = a + 2167 end end else if 392 < a then if 400 <= a then W[a + 256] = a + 6619 end else if 392 >= a then ab = a ~= 432 end end end end else if not (a > 456) then if not (a <= 440) then if not (a <= 448) then W[a + 215] = a ~= 400 else W[a + 352] = a ~= 488 end else if a == 440 then W[(37 + 256) - 256] = not true end end else if a <= 464 then end end end end else if a > 512 then if 520 == a then return H(...) end else if a <= 488 then if a >= 480 then if a <= 480 then if a <= 480 then W[(a - a) + 699] = a + 7186 end else if a == 488 then W[a + 386] = a + 6032 end end else if a <= 472 then W[(a - a) + 744] = a + 887 end end else if not (a < 512) then if not (a > 512) then H = u end else if 496 >= a then if a >= 496 then W[105] = 737209 end else if 504 <= a then u = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e = {}, nil, nil, nil, {}, {}, {}, nil, nil, nil, nil, nil, nil W[479] = {}; for ak = 1, 4 do W[479][ak] = {} end; local i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay = ... local X, t = 0xbc0b1bbc, 0x9e03992f while X do local J = m(X, t); local x = J % 33554432; local h = J // 33554432; if not (x < 1436504) then if x ~= 1436505 then if not (h ~= 18) then if cb == nil then o[1] = af(Z, Y, W[479][4][1]); cb = o[1] end; Z, W[479][2][1], y, c, I = I, y, W[479][2][1], W[479][4][1], Z; X, t = t, m(X, 301989888) elseif not (h ~= 27) then y = W[48][aN]; W[479][2][1] = cb; H = W[479][2][1]; W[479][3][1] = y[H]; e = (839160 + (-839148)); Z = (function(cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B for aZ = 345, 375, 2 do if 367 < aZ then if not (aZ < 371) then if aZ <= 373 then if not (aZ <= 371) then if not (aZ < 373) then B = ab end else if aZ ~= 372 then ab = function(...) local m = bit32.bxor; local o, Y, u = nil, nil, nil W[528] = {}; for ak = 1, 2 do W[528][ak] = {} end; local S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p = ... local Z, H = 0xb5fe9021, 3154035387 while Z do local J = m(Z, H); local x = J % 33554432; local h = J // 33554432; local s = (x + 982683) % 11; if s == 2 then if not (x >= 392812) and 20208 < x then if 7 == h then o = true; Y = o; u = not Y; if u then do local P; W[528][2][1] = Y; P = o; o = u; u = P end; Z, H = H, m(0xc17d67b, Z) else do local P; W[528][2][1] = u; u = Y; Y = o end; Z = m(0x24000000, Z) end elseif 21 == h then u, o = Y, u; H = m(H, 840423035) end end elseif s == 1 then if x == 1541345 then if 12 == h then u, o, Y = W[528][2][1], u, o; H = m(370660987, H) elseif not (h ~= 1) then return end end end end end end end else return B(...) end else W[784] = aZ ~= 345 end else if 355 <= aZ then if not (aZ >= 365) then if not (aZ <= 361) then if 363 <= aZ then W[aZ - 266] = true end else if 361 > aZ then if aZ >= 357 then if aZ >= 359 then if aZ ~= 360 then W[aZ - 181] = 176718 end else if not (aZ < 357) then W[aZ - 172] = false end end else ab = aZ ~= 349 end else if 361 == aZ then W[aZ + 260] = aZ + 2262 end end end else if not (aZ <= 365) then W[aZ + 504] = aZ + 1770 else W[686] = aZ + 8196 end end else if not (aZ < 351) then if 353 <= aZ then if not (353 ~= aZ) then L = aZ + 334 end else W[741] = aZ + 3910 end else if 345 >= aZ then if aZ <= 345 then L = aZ - aZ + 1 end else if 347 < aZ then if 349 == aZ then W = {} end else if 347 <= aZ then L = aZ - aZ + 1 end end end end end end end end)(cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, ...) end end)(i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay); l[1] = W[479][3][1](e, Z); return end end else if 557715 == x then if not (h ~= 17) then W[48] = getfenv(); W[194] = string; W[182] = string.char; e, l[1], o[1], B[1] = B[1], o[1], l[1], e; t = m(t, 939524096) elseif h == 13 then W[138] = W[182](((209 + 256 - 107) - (((209 + 256 - 107)) // 256) * 256), ((200 + 256 - 89) - (((200 + 256 - 89)) // 256) * 256), ((132 + 256 - 18) - (((132 + 256 - 18)) // 256) * 256), ((229 + 256 - 120) - (((229 + 256 - 120)) // 256) * 256), ((60 + 256 - 219) - (((60 + 256 - 219)) // 256) * 256), ((134 + 256 - 18) - (((134 + 256 - 18)) // 256) * 256)); W[11] = W[194][W[138]]; e, W[479][2][1], I = I, e, S; t = m(t, 0x36000000) elseif not (h <= 21 or h >= 25) then if aN == nil then u = ''; I = {(738755280 - J), (J - 738740232), (J - 738749772), (J - 738755210), (J - 738754998), (742550264 - J), (738755390 - J)}; c = {217, 228, 141, 251}; l[1] = (748713119 - J) end; do local P; W[479][4][1] = y; y = u; u = e; e = l[1]; P = Y; Y = b[1]; b[1] = P end; t = m(t, 0x12000000) elseif not (h ~= 31) then repeat if aN == nil then y = ah(e, I, c); aN = y end; o[1], e, H, W[479][2][1], W[479][3][1], Z, u = u, Z, W[479][2][1], H, c, e, o[1]; t = m(201326592, t) until W[103] elseif not (25 ~= h) then if cb == nil then y = ''; W[479][3][1] = {78, 158, 38, 74, 243}; Z = (J - 836724326); I = {(J - 839418400), (843140120 - J), (J - 839418354), (J - 839399572), (839418594 - J), (J - 839418330), (J - 839379052)} end; I, l[1], y, W[479][3][1], Y, W[479][4][1], o[1] = W[479][4][1], b[1], o[1], Y, W[479][3][1], I, y; X = m(X, 0x161d69cb) end end end end end end end end end end end end end; return gF(g, R, M, V, T, z, N, p, n, v, l, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ...) end; c = (if not W[90] then Y else W[565])(B); Y = W[35][aV]; B = function(...) local jT = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o for az = 17, 97, 5 do if az > 37 then if not (az < 57) then if 82 <= az then if az < 92 then if not (az > 82) then if az >= 82 then W[az + 735] = az + 6157 end else if az == 87 then aF = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y = nil, nil, {}, nil, nil, nil, nil, nil, nil, nil, nil, {} W[328] = {}; for ak = 1, 4 do W[328][ak] = {} end; local U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao = ... local e, q = 0x1627ba81, 0x178ee64a while e do local J = m(e, q); local x = J // 64; local h = J % 64; local s = (x + 574488) % 19; if s == 10 then if x == 1760318 then if not (h ~= 19) then if aN == nil then W[328][1][1] = (128423486 - J); c = ''; o = {(J - 109735562), (J - 112660240), (112660566 - J), (113010936 - J), (112660596 - J), (112689618 - J), (J - 112660336)}; S = {59, 123, 116, 39} end; do local P; W[328][4][1] = Z; P = o; o = l; l = P end; q = m(20, q) elseif not (7 ~= h) then if aN == nil then c = ae(W[328][1][1], S, l); aN = c end; do local P; P = S; S = l; l = P end; q = m(0x6, q) elseif not (h ~= 1) then W[328][4][1] = W[14][aN]; H = bR; B = H; o = W[328][4][1][B]; u[1] = (function(az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c, I for G = 122, 224, 6 do if not (G > 164) then if 140 >= G then if 122 < G then if G >= 140 then W[G + 642] = G + 2852 else if 134 > G then if G >= 128 then W[(G - G) + 775] = G + 476 end else if G ~= 135 then L = G + 484 end end end else if 122 >= G then W = {} end end else if G <= 152 then if not (G > 146) then if not (146 ~= G) then W[(G - G) + 605] = G + 6924 end else if G ~= 153 then ab = G ~= 164 end end else if 158 >= G then if 158 <= G then W[(848 + 428) - 428] = G + 7499 end else if not (164 ~= G) then W[(G - G) + 122] = false end end end end else if 218 <= G then if G < 224 then if 218 >= G then aM = B end else if 224 == G then return aM(...) end end else if not (G <= 200) then if G <= 206 then if 206 <= G then W[(877 + 270) - 270] = G + 3059 end else B = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g = {}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil W[413] = {}; for ak = 1, 4 do W[413][ak] = {} end; local n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg = ... local R, z = 0xa4d34b52, 0xa6dbb235 repeat local J = m(R, z); local x = J % 33554432; local h = J // 33554432; local s = (x // 13 + 894695) % 11; if s == 1 then if x == 1219959 then if not (1 ~= h) then S = (-456978 + (456979)); W[413][3][1] = S; t, i = 48, 1; c = W[413][3][1]; C = t; U = C; W[413][1][1] = i; do local P; d = W[413][2][1]; P = K; K = c; c = W[413][3][1]; W[413][3][1] = P; P = U; U = S; S = P end; z = m(z, 201557591) end end elseif s == 5 then if not (1113479 <= x or 812781 >= x) then if 3 == h then W[413][3][1] = bJ; W[413][1][1] = Z[W[413][3][1]]; U = 0.25; C = U; O = C; d = W[413][1][1](O); Z = y + K; C = Z; K = C; B, H, i, W[413][1][1], y, b, k, S, e, Z, X, Y, u, W[413][4][1] = W[413][1][1], B, q, y, W[413][2][1], W[413][4][1], Z, Y, i, k, b, H, g, S; R = m(0x81ddb12, R) elseif not (8 ~= h) then return end elseif 1186778 > x and 1088051 < x then if not (7 ~= h) then k = 0; W[413][3][1] = W[413][1][1] >= k; B = S >= K; O = K >= S; d = not W[413][3][1]; b = W[413][3][1] and B; H = d and O; I = b or H; y = not I; if y then do local P; W[413][2][1] = B; B = W[413][4][1]; g = u; P = H; H = Y; Y = S; S = P; P = i; i = e; e = P end; z = m(67995717, z) else W[413][2][1], e, Y, i, S, g, B = B, i, S, e, Y, u, W[413][4][1]; R = m(R, 0x12000000) end elseif not (14 ~= h) then W[413][1][1], S, q, W[413][2][1], X, Z, k, b, H = W[413][2][1], H, e, W[413][1][1], b, k, Z, X, S; R = m(R, 0x240d8845) end end elseif s == 0 then if not (x >= 1873602) and x > 1492818 then if not (h ~= 5) then W[413][1][1], i, O, y, W[413][2][1], q, l, Z, B, k, b, S = W[413][2][1], S, e, W[413][1][1], y, O, b, k, i, Z, X, B; z = m(z, 0x1a105357) elseif 28 == h then o[1] = K; Z = W[77][aV]; W[413][3][1] = function(...) local iM = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B for aq = 288, 228, -4 do if not (aq >= 272) then if not (aq > 252) then if 244 <= aq then if 244 < aq then if aq > 248 then if 252 == aq then W[(aq - aq) + 75] = true end else if aq ~= 249 then W[726] = aq + 9400 end end else if aq ~= 245 then W[(44 + 479) - 479] = aq ~= aq end end else if aq <= 232 then if 232 <= aq then if not (aq < 232) then aS = b end else if aq ~= 229 then return aS(...) end end else if not (aq >= 240) then if 236 == aq then b = function(...) local m = bit32.bxor; local gp, eS, gi, fx, eU, fU, gh, fG, eN, ek, fq local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k = {}, nil, nil, nil, {}, nil, nil, {}, {}, nil, nil, nil, nil, {}, nil, nil, {}, nil, nil W[472] = {}; for ak = 1, 4 do W[472][ak] = {} end; local V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp = ... local U, g = 3200191268, 2946786684 while U do local J = m(U, g); local x = J % 16777216; local h = J // 16777216; local s = (x // 9 + 507007) % 17; if s == 5 then if not (x ~= 664385) then if not (h ~= 31) then if fU == nil then H[1] = (J - 517821747); q[1] = {(106 + 4) - 4, 175, 18, (92 - 17) + 17, 221, 231, 63, (37 + 16) - 16, 189, 86, 60}; c[1] = ''; l[1] = {(J - 520757854), (J - 520757920), (J - 516793762), (520762846 - J), (522601902 - J), (J - 520757908), (J - 520757920)} end; Z, O, q[1], Y, S, W[472][1][1], H[1] = W[472][2][1], Y, S, O, q[1], H[1], W[472][1][1]; U, g = g, m(U, 33554432) elseif not (h ~= 29) then if fU == nil then c[1] = ad(l[1], S, W[472][1][1]); fU = c[1] end; do local P; y = Z; P = O; O = e; e = P end; U = m(0x1000000, U) elseif h == 28 then if gp == nil then l[1] = {(470906528 - J), (470426662 - J), (J - 470426240), (471196770 - J), (J - 470426180), (470482332 - J), (470426490 - J)}; S = {140, 78, 90, 124, 29, 113, 146}; W[472][1][1] = (476486564 - J); c[1] = '' end; b, u, c[1], O, W[472][4][1], C, X[1] = C, X[1], u, W[472][4][1], O, W[472][3][1], c[1]; U = m(U, 0x17000000) elseif 11 == h then W[1068] = W[51] + 195; if gp == nil then X[1] = ae(W[472][1][1], S, l[1]); gp = X[1] end; do local P; W[472][2][1] = b; P = t; t = C; C = P; P = k; k = X[1]; X[1] = P; P = H[1]; H[1] = Y; Y = P end; U = m(U, 0x40f3161) end end elseif s == 12 then if not (x ~= 1797720) then if 17 == h then W[138] = getfenv(); W[228] = string; W[197] = string.char; H[1], t, o[1], W[472][2][1], c[1], k, B = o[1], B, H[1], c[1], S, t, k; U = m(U, 385875968) elseif not (6 ~= h) then W[129] = W[197](((138 + 256 - 36) - (((138 + 256 - 36)) // 256) * 256), ((17 + 256 - 162) - (((17 + 256 - 162)) // 256) * 256), ((243 + 256 - 129) - (((243 + 256 - 129)) // 256) * 256), ((161 + 256 - 52) - (((161 + 256 - 52)) // 256) * 256), ((144 + 256 - 47) - (((144 + 256 - 47)) // 256) * 256), ((239 + 256 - 123) - (((239 + 256 - 123)) // 256) * 256)); W[182] = W[228][W[129]]; W[472][1][1], k, I = u, I, k; U, g = g, m(0x2000000, U) elseif 4 == h then W[1043] = W[51] + 407; if ek == nil then B = ''; C = {(J - 68906409), (J - 68270769), (68956353 - J), (68906731 - J), (J - 68906505), (68989349 - J), (J - 68906479)}; b = {(254 + 24) - 24, 97, (5 - 3) + 3, (131 + 5) - 5, (144 + 10) - 10, (61 - 30) + 30, (174 - 30) + 30, 12, (83 - 10) + 10, (207 - 8) + 8}; c[1] = (J - 54362327) end; t, y, c[1], l[1] = y, t, l[1], c[1]; g = m(g, 0xe0ebf9c) end end elseif s == 15 then if 354343 == x then if h == 3 then if eU == nil then t = {(54364894 - J), (J - 50685774), (J - 50685778), (53928368 - J), (50686104 - J), (50729996 - J), (50686244 - J)}; u = (J - 44917341); W[472][3][1] = {122, 0, 103, 123, 99, (197 + 2) - 2, 172, 148, 221, 88}; C = '' end; W[472][3][1], W[472][4][1], q[1] = q[1], l[1], W[472][3][1]; g = m(g, 251658240) elseif not (h ~= 12) then if eU == nil then C = ae(u, q[1], t); eU = C end; Y, C, u, b, l[1], H[1], W[472][3][1], c[1] = W[472][3][1], c[1], H[1], Z, B, u, Y, C; U = m(0x6000000, U) elseif 10 == h then if gi == nil then c[1] = ''; H[1] = (175024051 - J); q[1] = {78, (161 + 27) - 27, 54, 248, 65, 80, 230, 19, 90, 167, 180, 195}; t = {(168126692 - J), (J - 164203176), (J - 168071244), (J - 168126394), (168126670 - J), (171422216 - J), (J - 168126390)} end; do local P; B = b; k = W[472][1][1]; P = I; I = l[1]; l[1] = P end; U, g = m(0x8000000, g), U elseif 2 == h then if W[51] == 707428 then if gi == nil then c[1] = ah(H[1], t, q[1]); gi = c[1] end; O, t, e, l[1], W[472][1][1] = e, I, O, t, l[1]; U = m(U, 0x1d0f4b66) else W[937] = W[51] end end end elseif s == 11 then if 974721 == x then if h == 31 then if fG == nil then u = af(C, W[472][3][1], c[1]); fG = u end; c[1], t = t, c[1]; g = m(g, 134217728) elseif 23 == h then if gh == nil then t = {(389290032 - J), (386850860 - J), (386850840 - J), (390322078 - J), (J - 386850658), (J - 386811890), (386850906 - J)}; C = (387105119 - J); W[472][3][1] = {115, 60, 64, 123, (30 + 19) - 19, 56, 138, 96, 90, 165, (65 + 6) - 6, 34, 216, (197 - 7) + 7, (23 + 2) - 2}; u = '' end; W[472][2][1], C, u, Y, O = Y, O, C, W[472][2][1], u; U = m(369098752, U) elseif 1 == h then if gh == nil then O = ae(u, W[472][3][1], t); gh = O end; do local P; l[1] = B; B = y; P = Z; Z = X[1]; X[1] = P; P = O; O = C; C = P end; g = m(34322342, g) end end elseif s == 4 then if x == 168506 then if h < 2 and not (h <= 0) then if fx == nil then u = ah(C, c[1], W[472][3][1]); fx = u end; W[472][1][1], W[472][2][1] = W[472][2][1], W[472][1][1]; g = m(g, 0x1c000000) elseif 29 == h then if eN == nil then W[472][3][1] = {248, (100 + 27) - 27, 162, (55 - 30) + 30}; C = (495044633 - J); u = ''; c[1] = {(486707981 - J), (486707833 - J), (490173047 - J), (J - 486675121), (487187039 - J), (486708001 - J), (486707813 - J)} end; do local P; q[1] = b; P = y; y = O; O = P; P = t; t = e; e = P end; U = m(U, 0x9000000) elseif not (23 <= h or 19 >= h) then if eN == nil then u = ad(c[1], W[472][3][1], C); eN = u end; Y, H[1], W[472][1][1], X[1], O = H[1], Y, X[1], O, W[472][1][1]; g = m(g, 234881024) elseif not (26 ~= h) then if W[51] == 707428 then if fG == nil then c[1] = {(J - 436375909), (438567423 - J), (J - 436376117), (J - 432507641), (J - 436376021), (436376263 - J), (J - 436370109)}; W[472][3][1] = {(53 + 25) - 25, 54, 104, 221, 80, (2 + 7) - 7, 116, 4, 155, 240, 55, (132 - 22) + 22, 90}; u = ''; C = (J - 428393463) end; do local P; P = t; t = B; B = P end; g = m(g, 84692411) else W[911] = W[51] end end end elseif s == 16 then if 432684 == x then if not (h ~= 17) then if fq == nil then C = af(u, W[472][3][1], e); fq = C end; do local P; P = c[1]; c[1] = e; e = P; P = W[472][1][1]; W[472][1][1] = I; I = P end; U = m(U, 33554432) elseif h > 17 and not (h >= 20) then if fx == nil then u = (320480129 - J); W[472][3][1] = {200, (229 - 26) + 26, 60, 82, 229, 186, (188 - 11) + 11, 54, 169, (244 - 13) + 13, 21}; c[1] = {(319199947 - J), (321024165 - J), (319232199 - J), (J - 319199723), (J - 319199533), (321448769 - J), (319199971 - J)}; C = '' end; do local P; O = k; P = H[1]; H[1] = Y; Y = P; P = u; u = C; C = P end; g = m(g, 302254102) end elseif 332320 == x then if not (h ~= 15) then C = F[1]; u = bM; B = u; H[1] = C[B]; c[1] = gp; q[1] = H[1](C, c[1]); o[1] = gh; W[472][2][1] = q[1][o[1]]; O = fq; e = W[472][2][1][O]; X[1] = fx; do local P; I = W[472][2][1]; W[472][2][1] = S; P = k; k = y; y = P end; g = m(0x16000000, g) elseif not (h ~= 25) then k = e[X[1]]; W[472][4][1] = k; B = fG; C = B; H[1] = ek; c[1] = W[472][4][1][H[1]]; q[1] = eU; o[1] = c[1][q[1]]; u = eN; I = u; o[1][I] = C; B = aR[1]; C = B; H[1] = fU; c[1] = W[472][4][1][H[1]]; q[1] = eS; do local P; b = B; W[472][3][1] = C; P = t; t = O; O = P end; U = m(469762048, U) elseif 5 == h then if W[51] == 707428 then o[1] = c[1][q[1]]; I = gi; t = o[1][I]; e = eN; t[e] = W[472][3][1]; return else W[966] = W[51] end end end elseif s == 1 then if not (x ~= 1429956) then if not (h ~= 10) then if ek == nil then B = ah(l[1], C, b); ek = B end; W[472][2][1], H[1], B, u, C = H[1], W[472][2][1], C, l[1], B; g = m(18863174, g) end end elseif s == 9 then if 656770 == x then if 11 == h then if eS == nil then B = {(185206195 - J), (187252039 - J), (J - 185206103), (J - 184041715), (185206377 - J), (185206337 - J), (J - 185195945)}; b = {8, 56, 98, 11, (178 + 27) - 27, 37, 205, 170, 87, 223}; C = ''; u = (185546322 - J) end; b, Y, H[1], e, y, W[472][1][1] = W[472][1][1], e, y, Y, H[1], b; U = m(0x3000000, U) elseif not (8 ~= h) then if eS == nil then C = af(u, W[472][1][1], B); eS = C end; do local P; P = W[472][2][1]; W[472][2][1] = y; y = e; e = B; B = P end; g = m(g, 167772160) elseif not (h ~= 2) then if bM == nil then W[472][1][1] = {168, 17, 30, 182, 33, 208, 138, 51, (187 + 22) - 22, 67}; u = (J - 22838056); C = ''; e = {(J - 34211087), (J - 34211063), (34215709 - J), (J - 34161923), (34631671 - J), (J - 34211155), (J - 34210989)} end; o[1], Y, S, q[1] = Y, q[1], k, o[1]; U = m(U, 117440512) elseif not (5 ~= h) then if bM == nil then C = ad(e, W[472][1][1], u); bM = C end; Y, B, Z, X[1], W[472][1][1] = Z, Y, B, W[472][1][1], X[1]; U, g = m(g, 0xa000000), U elseif 15 == h then if fq == nil then X[1] = {50, 174, (185 + 7) - 7, 243, 175, (25 + 5) - 5, (219 + 8) - 8, (145 - 1) + 1, 237, 235, 212, 98, 0}; e = {(J - 252314933), (256089523 - J), (252315049 - J), (256019291 - J), (J - 252314931), (J - 252314881), (252347835 - J)}; C = ''; u = (263534237 - J) end; X[1], k, W[472][3][1] = q[1], O, X[1]; g = m(0x1e0c9fae, g) end end elseif s == 10 then if not (585020 ~= x) then if 10 == h then if ek == nil then B = ah(l[1], C, b); ek = B end; W[472][2][1], H[1], B, u, C = H[1], W[472][2][1], C, l[1], B; g = m(16967870, g) end end end end end end else if aq >= 240 then W[aq - 189] = 707428 end end end end else if 264 < aq then if aq ~= 269 then W[880] = aq + 2247 end else if 264 > aq then if aq > 256 then if aq >= 260 then ab = aq ~= 256 end else if 256 == aq then W[(aq - aq) + 628] = aq + 6959 end end else if 264 == aq then W[aq + 389] = aq ~= 260 end end end end else if 276 < aq then if not (aq >= 288) then if aq > 280 then if aq <= 284 then L = aq - aq + 1 end else if aq ~= 281 then W = {} end end else if aq >= 288 then L = aq - aq + 0 end end else if aq <= 272 then if aq <= 272 then L = aq + 238 end else if not (aq > 276) then W[aq + 453] = aq + 2359 end end end end end end; return iM(o, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, ...) end; W[413][1][1] = Z(W[413][3][1]); Z = W[77][aN]; B, y, W[413][2][1], W[413][4][1], S = S, W[413][2][1], y, X, B; z = m(0x3e105357, z) end end elseif s == 7 then if not (x ~= 305415) then if not (14 ~= h) then if aN == nil then i = ae(X, Y, d); aN = i end; do local P; W[413][1][1] = W[413][3][1]; W[413][2][1] = q; P = H; H = k; k = y; y = P; P = C; C = b; b = P end; R, z = m(436207616, z), R elseif not (h <= 1 or h >= 5) then if bJ == nil then d = {(J - 100968526), (102760698 - J), (J - 100951580), (100968794 - J), (J - 100968598), (102527024 - J), (100968878 - J)}; X = (114848226 - J); Y = {15, 153, 141, 110}; i = '' end; do local P; W[413][4][1] = Z; P = t; t = W[413][2][1]; W[413][2][1] = P; P = e; e = Y; Y = P end; z = m(z, 0x20000000) elseif h == 19 then if bJ == nil then i = ah(X, d, e); bJ = i end; B, c, C, S, Z = C, S, B, c, d; z = m(201326592, z) elseif not (h >= 25) and 20 < h then while W[122] do W[927] = W[71] end; if aV == nil then e = {182, 77, (147 - 2) + 2, 160, 135}; Z = {(704948580 - J), (706368380 - J), (704948570 - J), (J - 702303968), (J - 704948372), (704948682 - J), (J - 704885208)}; i = ''; X = (708580291 - J) end; do local P; P = W[413][4][1]; W[413][4][1] = i; i = P end; R = m(R, 536870912) elseif 3 < h and not (h >= 7) then if W[71] == 191423 then if aV == nil then W[413][4][1] = af(X, e, Z); aV = W[413][4][1] end; W[413][3][1], H, i, W[413][1][1], b, U, c, Y, u = H, Y, U, u, c, i, b, g, W[413][1][1]; z = m(0x8163470, z) else W[1076] = W[71] end end end elseif s == 8 then if not (588135 ~= x) then if 1 == h then W[77] = getfenv(); W[115] = string; W[22] = string.char; do local P; W[413][3][1] = l; P = S; S = d; d = P; P = i; i = H; H = P end; R = m(0x4000000, R) elseif h == 3 then W[65] = W[22](((179 + 256 - 77) - (((179 + 256 - 77)) // 256) * 256), ((12 + 256 - 157) - (((12 + 256 - 157)) // 256) * 256), ((93 + 256 - 235) - (((93 + 256 - 235)) // 256) * 256), ((236 + 256 - 127) - (((236 + 256 - 127)) // 256) * 256), ((65 + 256 - 224) - (((65 + 256 - 224)) // 256) * 256), ((4 + 256 - 144) - (((4 + 256 - 144)) // 256) * 256)); W[70] = W[115][W[65]]; b, C = C, b; R = m(R, 201326592) elseif h == 5 then if aN == nil then X = (176898604 - J); i = ''; Y = {156, 75, 130, 59}; Z = {(168706770 - J), (168360534 - J), (168360452 - J), (171598784 - J), (J - 168360248), (168385840 - J), (J - 168360170)} end; b, u, Z, d = u, b, d, Z; R = m(R, 0x160c5060) end end end until false end end else if 188 < G then if not (G < 200) then if G >= 200 then W[(G - G) + 662] = G ~= 218 end else W[(G - G) + 818] = G + 4200 end else if not (G <= 170) then if 182 > G then if G ~= 177 then W[G - 105] = 191423 end else if not (G <= 182) then if G ~= 189 then W[G + 493] = G ~= 158 end else if G <= 182 then W[(40 + 93) - 93] = G == G end end end else if 170 >= G then W[(837 + 249) - 249] = G + 6216 end end end end end end end end)(az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, ...) end end)(U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao); W[328][3][1] = o(u[1]); return end end elseif s == 0 then if not (x ~= 435571) then if not (h <= 8 or h >= 14) then W[14] = getfenv(); W[8] = string; W[150] = string.char; do local P; W[328][2][1] = I; I = l; l = y[1]; P = u[1]; u[1] = b; b = P end; e, q = q, m(21, e) elseif not (h ~= 30) then W[223] = W[150](((78 + 256 - 232) - (((78 + 256 - 232)) // 256) * 256), ((76 + 256 - 221) - (((76 + 256 - 221)) // 256) * 256), ((52 + 256 - 194) - (((52 + 256 - 194)) // 256) * 256), ((152 + 256 - 43) - (((152 + 256 - 43)) // 256) * 256), ((65 + 256 - 224) - (((65 + 256 - 224)) // 256) * 256), ((209 + 256 - 93) - (((209 + 256 - 93)) // 256) * 256)); W[156] = W[8][W[223]]; do local P; W[328][3][1] = b; P = S; S = W[328][2][1]; W[328][2][1] = P; P = o; o = l; l = P end; q = m(13, q) elseif 19 == h then if bR == nil then W[328][2][1] = ''; c = (J - 15846180); S = {219, (134 + 31) - 31, 92, 28, 163}; o = {(27876732 - J), (J - 27876316), (31329678 - J), (J - 27855816), (29432920 - J), (J - 27876454), (J - 27876436)} end; B, H, W[328][1][1], Y, I, c = H, B, c, I, Y, W[328][2][1]; e = m(0x17, e) elseif 4 == h then repeat if bR == nil then c = ad(o, S, W[328][1][1]); bR = c end; do local P; P = Z; Z = H; H = B; B = P end; q = m(0x71e5357, q) until W[104] end end end end end end end else if 92 >= az then if az ~= 93 then o = aF end else if az >= 97 then return o(...) end end end else if not (az > 62) then if not (az >= 62) then if 57 <= az then W[az + 703] = az + 8472 end else W[(169 + 495) - 495] = false end else if az >= 72 then if 77 > az then if az ~= 73 then W[(104 + 25) - 25] = not false end else W[(az - az) + 694] = az + 7469 end else if 67 >= az then W[az + 170] = 443366 end end end end else if not (az <= 42) then if 52 <= az then if not (az < 52) then W[(802 + 276) - 276] = az + 7950 end else if 47 <= az then W[(766 + 106) - 106] = az + 8480 end end else if az ~= 43 then ab = az ~= 87 end end end else if az < 27 then if 22 <= az then if not (az < 22) then L = az - az + 1 end else if az ~= 18 then L = az - az + 0 end end else if not (az <= 32) then if az ~= 38 then W[(752 + 453) - 453] = az + 7337 end else if 32 <= az then if az ~= 33 then L = az + 492 end else if az == 27 then W = {} end end end end end end end; return jT(g, R, M, V, T, z, N, p, n, v, l, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ...) end; W[545][4][1], o = o, W[545][4][1]; i = m(805306368, i) elseif h == 10 then c = Y(B); Y = (if W[49] ~= 189086 then W[558] else W[578]); Y = (if not W[90] then W[35][aV] else W[564]); B = function(...) local gv = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c, I, S for r = 1036, 928, -6 do if 952 >= r then if 934 < r then if r <= 940 then if r >= 940 then S = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t = {}, {}, nil, nil, nil, {}, nil, nil, {}, nil, nil, nil, nil, nil, nil, nil, nil, nil W[501] = {}; for ak = 1, 4 do W[501][ak] = {} end; local M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm = ... local k, K = 0x9de9ae6f, 3052276985 while true do local J = m(k, K); local x = J % 67108864; local h = J // 67108864; local s = (x + 628312) % 13; if s == 3 then if x == 1213401 then if not (h ~= 2) then B = n[1]; q = bM; o[1] = q; b[1] = B[o[1]]; H = cr; W[501][1][1] = b[1](B, H); Y[1] = cM; W[501][2][1] = W[501][1][1][Y[1]]; l = cO; do local P; X = B; Z = S; S = H; P = W[501][2][1]; W[501][2][1] = y; y = P end; K = m(1476395008, K) elseif 20 == h then W[501][2][1] = y[l]; t = bb[1]; O = W[501][2][1](y, t); S, X = X, S; k = m(470868403, k) end end elseif s == 11 then if not (x ~= 1415715) then if 29 == h then if cM == nil then W[501][3][1] = af(S, e, H); cM = W[501][3][1] end; do local P; W[501][2][1] = W[501][1][1]; W[501][1][1] = W[501][3][1]; W[501][3][1] = e; P = o[1]; o[1] = I; I = P end; K = m(0x18000000, K) elseif 27 == h then if bM == nil then H = {(1813849194 - J), (J - 1813355042), (J - 1813355038), (1817009196 - J), (J - 1813354904), (1813370084 - J), (J - 1813354798)}; W[501][3][1] = {(80 - 29) + 29, 34, (207 + 29) - 29, 251, (190 + 12) - 12, 73, (83 - 16) + 16, 113, (192 - 20) + 20, 221}; W[501][1][1] = ''; S = (J - 1801744988) end; do local P; P = H; H = Z; Z = W[501][1][1]; W[501][1][1] = P; P = b[1]; b[1] = l; l = P end; K = m(K, 0x3c000000) elseif not (20 ~= h) then if bM == nil then Z = ae(S, W[501][3][1], W[501][1][1]); bM = Z end; do local P; C = Z; c[1] = W[501][3][1]; P = W[501][1][1]; W[501][1][1] = u; u = P end; k = m(0x580719fa, k) end end elseif s == 0 then if x == 500374 then if 17 > h and h > 9 then W[158] = getfenv(); W[226] = string; W[195] = string.char; H, W[501][1][1], u, Y[1], O = Y[1], B, O, H, u; K = m(K, 1543503872) elseif not (h ~= 29) then W[235] = W[195](((72 + 256 - 226) - (((72 + 256 - 226)) // 256) * 256), ((231 + 256 - 120) - (((231 + 256 - 120)) // 256) * 256), ((81 + 256 - 223) - (((81 + 256 - 223)) // 256) * 256), ((249 + 256 - 140) - (((249 + 256 - 140)) // 256) * 256), ((197 + 256 - 100) - (((197 + 256 - 100)) // 256) * 256), ((181 + 256 - 65) - (((181 + 256 - 65)) // 256) * 256)); W[17] = W[226][W[235]]; Z, X = X, Z; K = m(0x3c000000, K) elseif 13 < h and not (h >= 19) then if cO == nil then S = {108, (30 + 18) - 18, (141 + 18) - 18, 172}; C = {(1208460113 - J), (J - 1207025519), (1208473223 - J), (J - 1208459813), (J - 1208459681), (1210845807 - J), (J - 1208459807)}; O = (J - 1193070736); c[1] = '' end; O, C, b[1], o[1], u, W[501][3][1] = b[1], o[1], u, C, O, X; k, K = m(K, 939524096), k elseif not (h ~= 28) then if cO == nil then c[1] = ah(u, o[1], S); cO = c[1] end; W[501][2][1], S, W[501][4][1], I, e, Y[1], H = I, e, H, Y[1], S, q, c[1]; K = m(K, 0x601645c0) end end elseif s == 2 then if 1173334 == x then if not (7 <= h or 3 >= h) then if cr == nil then u = (281976865 - J); e = {(91 + 12) - 12, 138, 128, (67 + 6) - 6, (163 - 5) + 5, 72, 92}; o[1] = {(J - 269608639), (J - 269608617), (269889731 - J), (J - 269552655), (270633167 - J), (269608975 - J), (J - 269608667)}; H = '' end; do local P; P = o[1]; o[1] = W[501][3][1]; W[501][3][1] = P end; K = m(K, 0x1c000000) elseif not (h ~= 3) then if cr == nil then H = ad(W[501][3][1], e, u); cr = H end; b[1], q, u, S = S, C, b[1], u; K = m(K, 1677721600) elseif 26 == h then if cM == nil then H = ''; S = (J - 1729475199); W[501][3][1] = {(J - 1746003567), (1746983371 - J), (J - 1746003677), (1749978039 - J), (J - 1746003673), (J - 1746003585), (1746034103 - J)}; e = {(188 + 9) - 9, 148, 223, (142 + 29) - 29, 125, 233, 97, 68, 239, 77, 210} end; B, Y[1], H, W[501][4][1], W[501][3][1] = W[501][2][1], W[501][4][1], W[501][3][1], Y[1], H; k = m(k, 0x1c047d75) end elseif not (382777 <= x or 156257 >= x) then if not (h ~= 19) then return end end end end end end else if 952 <= r then if not (r > 952) then W[714] = r + 9504 end else if not (r < 946) then end end end else if r <= 928 then if 928 == r then return aF(...) end else if r >= 934 then aF = S end end end else if 1018 >= r then if not (r >= 982) then if r < 976 then if r >= 970 then W[r - 235] = r ~= 1024 else if 958 >= r then if not (r ~= 958) then W[r - 312] = r + 5061 end else if not (964 ~= r) then W[r - 764] = false end end end else if r ~= 977 then W[(r - r) + 840] = r + 1963 end end else if 1012 <= r then if r > 1012 then if r ~= 1019 then W[r - 313] = r ~= 940 end else if not (r ~= 1012) then ab = r ~= 988 end end else if r >= 1006 then if r ~= 1007 then W[(603 + 8) - 8] = r + 6791 end else if 982 >= r then if r <= 982 then W[117] = true end else if r < 1000 then if not (r > 988) then if r >= 988 then W[r - 816] = 419747 end else if r >= 994 then W[772] = r + 1055 end end else if 1000 >= r then W[728] = r ~= 928 end end end end end end else if 1030 <= r then if not (r >= 1036) then if not (r > 1030) then L = r + 189 end else if r >= 1036 then W = {} end end else if 1024 == r then W[884] = r + 3140 end end end end end end; return gv(g, R, M, V, T, z, N, p, n, v, l, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ...) end; local ht = Y; c = ht(B); do local P; P = W[545][1][1]; W[545][1][1] = Y; Y = P; P = O; O = o; o = S; S = P end; i = m(i, 939818491) end end elseif s == 2 then if 855277 == x then if h == 21 then if br == nil then X = ah(Y, u, O); br = X end; C, X, Z = Z, C, X; q = m(0x40072054, q) end end elseif s == 0 then if not (666809 ~= x) then if h < 559 and 28 < h then if W[49] == 189086 then if bW == nil then O = {(180 + 2) - 2, 109, 104, 240, (95 - 24) + 24, (131 + 1) - 1, 185, 84, 170}; Y = (3905450567 - J); Z = ''; u = {(J - 3892980776), (3893040130 - J), (3892981144 - J), (J - 3891644136), (3892980970 - J), (3892981068 - J), (3892994094 - J)} end; do local P; P = X; X = W[545][1][1]; W[545][1][1] = P end; q, i = m(i, 3489660928), q else W[1003] = W[49] end elseif h > 6 and 9 > h then if bW == nil then Z = af(Y, O, u); bW = Z end; do local P; W[545][4][1] = b; b = I; P = X; X = W[545][1][1]; W[545][1][1] = P end; q = m(q, 0x18000000) elseif not (h >= 7) and not (h <= 3) then if aV == nil then O = {132, 101, 148, 190, 133}; Z = ''; u = {(J - 533725118), (537537782 - J), (J - 537537696), (539409766 - J), (J - 537537584), (J - 537496184), (537537822 - J)}; Y = (546831178 - J) end; b, c = c, b; i = m(0x38000000, i) elseif 0 < h and 4 > h then if aV == nil then Z = ae(Y, O, u); aV = Z end; W[545][3][1], I, Y, X = c, C, X, Y; q = m(0x70000000, q) elseif not (h ~= 13) then B = W[35][ge]; local gE = B; W[545][3][1] = gE(l[1]); o = br; y = W[545][3][1][o]; S, I = (889766 + (-889765)), 200; c, W[545][4][1], I, e = W[545][3][1], I, e, W[545][4][1]; i = m(0x81bcf45, i) end end elseif s == 6 then if not (1863085 ~= x) then if h == 20 then if bV == nil then c = (2697940928 - J); e = {(2686217826 - J), (2686217896 - J), (J - 2684278980), (J - 2686167018), (2689401782 - J), (J - 2686217550), (J - 2686217498)}; O = {137, 241, 15, 70, 217}; X = '' end; do local P; W[545][1][1] = H; P = B; B = S; S = P; P = c; c = Z; Z = P end; q = m(402653184, q) elseif 24 > h and h > 21 then if bV == nil then X = ad(e, O, Z); bV = X end; do local P; P = Y; Y = o; o = B; B = e; e = P end; q, i = m(i, 0x60000000), q elseif h == 27 then if ge == nil then X = ''; B = {(3628375840 - J), (J - 3625741734), (J - 3625741604), (3629044910 - J), (J - 3625741644), (J - 3625736358), (3625741842 - J)}; O = {85, 184, 67, 174, 57, (94 + 4) - 4, 128, 244}; Z = (3639460135 - J) end; do local P; P = Y; Y = Z; Z = P end; i = m(i, 0x50000000) elseif not (17 ~= h) then if ge == nil then X = ae(Y, O, B); ge = X end; do local P; P = b; b = C; C = P end; i = m(i, 0x4813396d) end elseif not (652435 <= x or 327128 >= x) then if h == 23 then e = (if W[90] then W[589] else W); e = (if W[49] ~= 189086 then W else W[35][bW]); O = bV; b = O; B = b; c = e[(if W[90] then W[584] else B)]; local iw = (if not W[90] then c else W[576]); W[545][4][1] = iw(); Z, X, Y, B, W[545][3][1], u, y = y, B, u, X, W[545][1][1], Y, Z; q, i = i, m(q, 0xf0000000) elseif 9 == h then do local P; W[545][1][1] = e; e = W[545][3][1]; P = X; X = B; B = P; P = y; y = I; I = Z; Z = P; P = Y; Y = u; u = P end; i = m(i, 538135514) end elseif 812868 == x then if h == 23 then W[35] = getfenv(); W[180] = string; W[99] = string.char; do local P; P = H; H = Y; Y = P end; i = m(0x70000000, i) elseif h == 25 then while W[90] do W[964] = W[49] end; W[50] = W[99](((63 + 256 - 217) - (((63 + 256 - 217)) // 256) * 256), ((210 + 256 - 99) - (((210 + 256 - 99)) // 256) * 256), ((31 + 256 - 173) - (((31 + 256 - 173)) // 256) * 256), ((26 + 256 - 173) - (((26 + 256 - 173)) // 256) * 256), ((244 + 256 - 147) - (((244 + 256 - 147)) // 256) * 256), ((26 + 256 - 166) - (((26 + 256 - 166)) // 256) * 256)); W[157] = W[180][W[50]]; do local P; P = S; S = c; c = P; P = I; I = o; o = P; P = B; B = C; C = P end; i = m(0x68100ae9, i) end end elseif s == 1 then if not (x <= 1227267 or x >= 1462780) then if not (16 <= h or 12 >= h) then W[545][1][1] = not W[90]; local cK = W[545][1][1]; Y, Z, b, B, c, I, y, e, X, W[545][1][1], W[545][3][1] = (if cK then Y else u), (if cK then Z else b), (if cK then b else c), (if cK then B else X), (if cK then c else I), (if cK then y else y), (if cK then I else Z), (if cK then W[545][1][1] else W[545][1][1]), (if cK then X else B), (if cK then e else Y), (if cK then W[545][3][1] else e); q = m(q, (if cK then 3490925530 else 0xd01139ca)) end elseif not (305101 ~= x) then if h == 23 then return end end end if W[49] == 189086 then continue end end end else if 771 <= D then W[(D - D) + 802] = D + 6764 end end else if D <= 789 then if D >= 789 then Y = aI end else if D ~= 799 then return Y(...) end end end end else if D >= 744 then if D == 744 then W[712] = D + 5421 end else if D <= 726 then if 726 <= D then W[D - 677] = 189086 end else if D ~= 736 then W[(D - D) + 90] = false end end end end end end end end; return iY(W[514][13], ao, ay, o, H, R, aC, W[514][6], N, b, I, ax, W[514][1], q, n, C, W[514][8], W[514][15], W[514][5], M, ...) end; p, y, d, t, g, u = u, d, y, g, t, p; E = true; w = m(w, 6) elseif 26 == h then W[930] = W[101] + 373; H[1] = W[514][19][1]; W[514][7][1] = function(...) local iB = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c, I for au = 338, 398, 3 do if 368 > au then if 350 >= au then if au <= 341 then if au >= 341 then if not (341 ~= au) then W[(774 + 212) - 212] = au ~= 386 end else if not (au > 338) then W = {} end end else if au > 344 then if 347 >= au then W[au + 538] = au ~= 398 else if au <= 350 then ab = au ~= 383 end end else if au >= 344 then L = au + 898 end end end else if not (au < 356) then if not (au <= 359) then if 365 > au then if 362 == au then W[(43 + 11) - 11] = 198546 end else if au ~= 366 then W[au + 507] = au ~= 365 end end else if not (au >= 359) then if au ~= 357 then W[(767 + 250) - 250] = au + 5978 end else if not (359 ~= au) then W[au + 447] = au ~= 371 end end end else W[(au - au) + 762] = au + 9054 end end else if au <= 377 then if au > 374 then if not (377 ~= au) then W[au + 427] = au + 2810 end else if 374 > au then if not (au >= 371) then if au ~= 369 then W[636] = au + 4411 end else if au ~= 372 then W[(au - au) + 837] = au + 1012 end end else if au ~= 375 then W[au - 310] = au == au end end end else if not (au <= 380) then if au >= 389 then if 392 < au then if 398 > au then if au == 395 then B = aO end else return B(...) end else if au < 392 then if 389 <= au then W[774] = au + 6130 end else aO = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z = nil, nil, nil, {}, nil, nil, {}, {}, nil, nil, {}, nil, nil, nil, nil, nil, nil, nil, nil, nil, {}, nil, nil, nil, nil, nil, nil, nil, {} W[336] = {}; for ak = 1, 4 do W[336][ak] = {} end; local w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co, cP, db, ap, cf = ... z[1] = db; B[1] = ap; i[1] = cf; local N, F = (if W[43] ~= 198546 then 20114 else 2847871388), 0x93ee8f89 while true do local J = m(N, F); local x = J // 512; local h = J % 512; local s = (x + 26871) % 17; if s == 2 then if 322260 == x then if not (30 <= h or 28 >= h) then g, W[336][1][1], Y, l, O, C, X, k, I, o, u, W[336][2][1], R, T, d, W[336][3][1], M, b, y = C, d, k, V, t, o, b, W[336][2][1], W[336][1][1], R, T, Y, g, u, X, I, W[336][3][1], O, e; F = m(F, 587359757) elseif 17 == h then while W[167] do W[969] = W[43] end; Y = W[20][aN]; C = bJ; u = C; O = Y[u]; local jg = (if W[43] == 198546 then O else W[366]); T = jg(); g = (if i[1] then not W[64] else W[64]); local df = g; o, u, l, b, I, y, X, R, M, T = (if df then o else R), (if df then T else T), (if df then V else V), (if df then I else I), (if df then b else X), (if df then y else e), (if df then X else b), (if df then R else o), (if df then M else t), (if df then u else u); F = m(F, (if df then 1 else 1055244828)) elseif not (h ~= 16) then do local P; y = e; M = W[336][3][1]; W[336][3][1] = t; P = g; g = o; o = R; R = P; P = W[336][1][1]; W[336][1][1] = d; d = X; X = I; I = P; P = W[336][2][1]; W[336][2][1] = k; k = P end; F = m(1055244827, F) end end elseif s == 13 then if not (x ~= 1272401) then if not (16 ~= h) then W[963] = W[43] + 255; if dN == nil then d = ah(C, t, u); dN = d end; do local P; c = X; P = W[336][1][1]; W[336][1][1] = O; O = P; P = I; I = u; u = P; P = K; K = W[336][3][1]; W[336][3][1] = P end; N = m(N, 0x31f52e0b) end elseif x == 1542939 then if not (29 <= h or 27 >= h) then if bR == nil then g = ae(W[336][2][1], W[336][3][1], t); bR = g end; do local P; C = u; X = W[336][4][1]; u = q; P = I; I = c; c = P end; N = m(0x2, N) elseif not (31 <= h or 29 >= h) then if bn == nil then W[336][3][1] = {(255 - 2) + 2, 102, 56, 231, (3 + 2) - 2}; W[336][2][1] = (J - 789692262); t = {(J - 789984545), (789984947 - J), (791224025 - J), (790015567 - J), (793110331 - J), (789984947 - J), (J - 789984671)}; g = '' end; do local P; P = W[336][2][1]; W[336][2][1] = V; V = P end; N = m(N, 29) elseif not (h ~= 3) then if bn == nil then g = ad(t, W[336][3][1], V); bn = g end; do local P; M = W[336][1][1]; W[336][1][1] = o; P = k; k = V; V = P; P = X; X = O; O = P end; F = m(F, 15) elseif not (12 ~= h) then repeat if aN == nil then g = ''; W[336][3][1] = {(123 - 9) + 9, (114 - 25) + 25, 225, 152}; t = {(789984811 - J), (793735353 - J), (J - 789984549), (J - 788942251), (J - 789984577), (J - 789984621), (J - 789939887)}; k = (792398628 - J) end; do local P; P = X; X = O; O = P end; F = m(F, 14) until W[64] elseif not (h ~= 2) then if aN == nil then g = af(k, W[336][3][1], t); aN = g end; do local P; R = y; P = u; u = K; K = P; P = O; O = g; g = P end; F = m(F, 492237847) end elseif not (1403879 ~= x) then if not (16 ~= h) then T = H[1]; if not H[1] then do local P; V = o; P = g; g = C; C = y; y = c; c = P end; F = m(416683037, F) else C, g, y, c = g, C, c, y; N, F = F, m(N, 416683016) end end end elseif s == 1 then if not (1128178 ~= x) then if not (h <= 30 or h >= 511) then t = W[20][bk]; T = (if W[64] then bj else W[397]); k = t[(if W[167] then W[373] else T)]; local ic = (if not W[167] then k else W[336]); I = ic(); c = I < b; u = c; R, O = O, R; N = m(0xfeb1002, N) end elseif 1266201 == x then if not (27 <= h or 24 >= h) then do local P; P = T; T = W[336][4][1]; W[336][4][1] = P; P = O; O = R; R = P end; F = m(0x4c9d606, F) end elseif not (x >= 1644369) and 1574442 < x then if not (h <= 22) and 25 > h then W[989] = W[43] + 423; T = (if W[167] then W[357] else Z[1]); do local P; V = o; P = C; C = c; c = P end; N, F = m(21, F), N elseif not (h <= 12 or h >= 15) then W[336][1][1] = T; O = (if W[43] ~= 198546 then W[369] else W[381]); O = (if W[167] then W[340] else W[336][1][1]); R = not T; local gP = R; if gP then b, q, t, O, Y = Y, O, g, W[336][2][1], b else b, q, Y = Y, W[336][2][1], b end; N, F = F, m((if gP then 0xa else 0x1b), N) elseif not (22 ~= h) then u = W[20][bw]; local hf = (if W[167] then W[384] else u); q = hf(S[1]); k = bn; l = k ~= q; y = (if W[43] ~= 198546 then W[389] else W); y = (if not W[64] then W else not l); W[336][1][1] = (if not W[64] then W else y); O = W[336][1][1]; do local P; t = g; P = q; q = O; O = P end; F = m(F, 0x11) elseif not (h <= 6 or h >= 8) then t = q; R = (if q then W[167] else not W[167]); local dB = R; Y, u, c, y, X, C, d, W[336][3][1] = (if dB then u else u), (if dB then Y else Y), (if dB then X else X), (if dB then y else d), (if dB then c else c), (if dB then d else W[336][3][1]), (if dB then C else C), (if dB then W[336][3][1] else y); F = m((if dB then 0x32a7c617 else 978185736), F) end end elseif s == 7 then if 1051769 == x then if not (5 ~= h) then u = d; W[336][3][1] = not Y; local dt = W[336][3][1]; b, c, I, X, t, k, K, g, W[336][4][1] = (if dt then b else c), (if dt then c else b), (if dt then W[336][4][1] else W[336][4][1]), (if dt then X else k), (if dt then t else I), (if dt then k else X), (if dt then g else g), (if dt then K else K), (if dt then I else t); N = m((if dt then 0x15 else 113033244), N) elseif 16 == h then do local P; P = X; X = k; k = P; P = W[336][4][1]; W[336][4][1] = T; T = t; t = P; P = b; b = c; c = P end; F = m(0xd9e060d, F) end elseif not (757958 ~= x) then if h == 27 then if bj == nil then I = {53, 165, (210 - 11) + 11, 246, (177 + 23) - 23}; t = {(388074530 - J), (388444312 - J), (388074722 - J), (389836666 - J), (J - 388074312), (388074614 - J), (388081994 - J)}; d = ''; C = (J - 372005711) end; do local P; X = e; e = d; P = o; o = t; t = P; P = c; c = O; O = P end; N = m(13, N) elseif 23 > h and not (h <= 21) then if bj == nil then e = af(C, I, o); bj = e end; U, b, d, O = l, O, I, b; F = m(F, 0x12) elseif h == 4 then c, K = false, (if W[64] then false else 3613237); Y = K; K = nil; u = (if not W[64] then W[377] else W[354]); u = (if W[43] ~= 198546 then W else K); H[1], Z[1], S[1] = c, Y, u; c = W[20][aN]; K = bR; Y = K; u = c[(if W[64] then Y else W[386])]; y = (function(cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, dD, ef, eJ, eI, eB, eK) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y for aw = 370, 334, -2 do if aw <= 354 then if aw > 340 then if 352 < aw then if aw ~= 355 then W[(762 + 132) - 132] = aw + 2527 end else if aw <= 346 then if 344 <= aw then if not (aw >= 346) then if 344 <= aw then W[aw + 341] = aw + 9454 end else if aw <= 346 then W[(aw - aw) + 876] = aw ~= 360 end end else if not (aw < 342) then W[aw + 436] = aw + 5793 end end else if aw > 350 then if not (352 ~= aw) then W[815] = aw + 5689 end else if not (aw > 348) then if 348 == aw then W[(150 + 409) - 409] = not false end else if not (350 ~= aw) then W[aw - 161] = aw ~= aw end end end end end else if aw >= 338 then if aw > 338 then if 340 == aw then W[(229 + 107) - 107] = 894099 end else if aw == 338 then aO = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e = nil, nil, nil, {}, nil, nil, nil, nil, nil, nil, {}, nil, nil W[516] = {}; for ak = 1, 4 do W[516][ak] = {} end; local i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be = ... local X, t = 0xfa99f4ed, 3734656462 while true do local J = m(X, t); local x = J % 67108864; local h = J // 67108864; local s = (x + 911497) % 19; if s == 8 then if not (x ~= 237859) then if h < 13 and 2 < h then W[148] = getfenv(); W[158] = string; W[50] = string.char; do local P; P = o; o = c; c = P end; X = m(X, 1946157056) elseif not (23 <= h or 18 >= h) then W[10] = W[50](((120 + 256 - 18) - (((120 + 256 - 18)) // 256) * 256), ((37 + 256 - 182) - (((37 + 256 - 182)) // 256) * 256), ((221 + 256 - 107) - (((221 + 256 - 107)) // 256) * 256), ((6 + 256 - 153) - (((6 + 256 - 153)) // 256) * 256), ((228 + 256 - 131) - (((228 + 256 - 131)) // 256) * 256), ((6 + 256 - 146) - (((6 + 256 - 146)) // 256) * 256)); W[67] = W[158][W[10]]; do local P; P = l; l = I; I = P end; t = m(t, 337273682) end end elseif s == 6 then if 1832242 == x then if h == 17 then if aV == nil then H = ''; y = {(7 + 25) - 25, (253 + 19) - 19, (202 - 8) + 8, (24 + 8) - 8, 65}; e = (J - 1130865272); S[1] = {(1142683115 - J), (J - 1142682883), (J - 1139579661), (J - 1142679481), (1144542291 - J), (1142683155 - J), (J - 1142682889)} end; W[516][4][1], S[1], c = I, c, S[1]; t = m(t, 1610612736) elseif h == 9 then if aV == nil then H = ad(c, y, e); aV = H end; do local P; P = o; o = W[516][4][1]; W[516][4][1] = P end; t = m(738342723, t) elseif h == 2 then u = W[148][aV]; b = aX[1]; B, W[516][4][1], e, S[1], c = W[516][4][1], B, S[1], c, e; t = m(t, 0x70023743) elseif h > 26 and not (h >= 346) then e = be[1]; l = d[1]; W[516][4][1], B = u(b, e, l); F[1] = W[516][4][1]; ax[1] = B; o = W[229] == 894099; B = o; W[516][4][1] = B; M[1] = W[516][4][1]; return end end elseif s == 18 then if 426591 < x and 1782857 > x then if h == 17 then if aV == nil then H = ''; y = {(7 - 4) + 4, 253, 202, (24 + 30) - 30, 65}; e = (1154356523 - J); S[1] = {(1142539050 - J), (J - 1142538818), (1145642134 - J), (1142542314 - J), (1144398226 - J), (1142539090 - J), (1142538906 - J)} end; do local P; W[516][4][1] = I; P = S[1]; S[1] = c; c = P end; X, t = t, m(X, 1610757955) elseif h == 9 then if aV == nil then H = ad(c, y, e); aV = H end; do local P; P = W[516][4][1]; W[516][4][1] = o; o = P end; X, t = t, m(X, 0x2c000000) elseif 2 == h then u = W[148][aV]; b = aX[1]; do local P; P = W[516][4][1]; W[516][4][1] = B; B = P; P = S[1]; S[1] = c; c = e; e = P end; t = m(t, 0x70000000) elseif h == 30 then e = be[1]; l = d[1]; W[516][4][1], B = u(b, e, l); F[1] = W[516][4][1]; ax[1] = B; o = not W[189]; B = o; W[516][4][1] = B; M[1] = W[516][4][1]; return end end end end end end end else if not (aw > 334) then if aw == 334 then return aI(...) end else if aw == 336 then aI = aO end end end end else if not (aw <= 362) then if 366 < aw then if aw < 370 then if aw >= 368 then L = aw - aw + 0 end else if not (aw > 370) then L = aw - aw + 1 end end else if 366 <= aw then if not (366 ~= aw) then W = {} end else if aw ~= 365 then L = aw + 453 end end end else if aw > 356 then if not (aw > 358) then if not (aw < 358) then W[(aw - aw) + 884] = aw + 7359 end else if aw > 360 then W[(718 + 381) - 381] = aw + 7118 else if not (aw < 360) then ab = aw ~= 356 end end end else if aw ~= 357 then W[(aw - aw) + 869] = aw + 4758 end end end end end end)(cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, dD, ef, eJ, eI, eB, eK, ...) end end)(w, B, aR, aX, ao, H, ay, aC, ax, ba, aa, bm, be, Z, i, bp, bx, bB, ac, bg, bP, bo, S, cc, co, cP, z); local jl = u; k = jl(y); Y = W[20][bk]; K = bj; u = K; q, K, o, d, U = K, U, d, o, C; N, F = F, m(N, 15) elseif h == 11 then y = Y[(if W[64] then u else W[349])]; local hS = (if W[167] then W[384] else y); k = hS(); q = (291305 + (-291005)); X = q; W[336][4][1] = k + X; c = W[336][4][1]; d, V, k, t, W[336][2][1], K = W[336][2][1], K, t, k, d, V; N = m(N, 0x8) elseif not (h ~= 3) then Y = not H[1]; d = (if W[43] ~= 198546 then W[360] else Y); I, o, W[336][1][1] = y, W[336][1][1], o; N = m(N, 926514694) end end elseif s == 11 then if x == 271898 then if not (h ~= 15) then do local P; P = C; C = u; u = P; P = b; b = Y; Y = P; P = W[336][1][1]; W[336][1][1] = U; U = P end; F = m(19, F) elseif not (28 ~= h) then V = W[20][bE]; W[336][1][1] = (if W[167] then W[390] else dN); local hK, gu = S[1], W[336][1][1]; K = hK[gu]; local gI = (if not W[167] then V else W); I = gI(K); t = I; do local P; e = O; P = C; C = V; V = P; P = W[336][3][1]; W[336][3][1] = c; c = P end; F = m(F, 20) elseif not (h ~= 8) then repeat Y = t; U = (if W[43] == 198546 then W[391] else W[342]); U = (if W[43] == 198546 then Y else W[348]); T = (if W[43] == 198546 then W[339] else W[390]); T = (if W[43] ~= 198546 then W[385] else U); do local P; o = C; C = b; b = W[336][4][1]; P = T; T = K; K = P end; N = m(N, 0xe) until W[64] elseif not (h >= 7) and h > 5 then if not Y then do local P; P = V; V = W[336][3][1]; W[336][3][1] = o; o = y; y = P; P = I; I = t; t = q; q = P; P = l; l = b; b = P end; F = m(0x1d548204, F) else I, q, V, o, y = q, I, o, y, V; N, F = F, m(0x7, N) end elseif not (1 ~= h) then I = (if not W[167] then cy else W[340]); local jH, hu = S[1], I; C = jH[hu]; U = C; K = U; do local P; P = b; b = l; l = P; P = V; V = W[336][3][1]; W[336][3][1] = P; P = t; t = I; I = P end; N, F = m(F, 492077571), N end end elseif s == 12 then if 1648478 > x and not (x <= 1645173) then if h == 21 then if cy == nil then t = {(J - 843104678), (J - 839224866), (J - 843044516), (J - 843104556), (J - 843104674), (845741350 - J), (843104790 - J)}; k = (J - 836536201); W[336][3][1] = {(105 - 28) + 28, 254, (204 + 8) - 8, 68}; O = '' end; O, y, k, C, V, b, c = c, b, C, k, W[336][2][1], V, O; N, F = F, m(0xc, N) elseif not (25 ~= h) then if W[43] == 198546 then if cy == nil then c = ah(C, t, W[336][3][1]); cy = c end; do local P; o = U; P = X; X = k; k = Y; Y = P end; N = m(8, N) else W[1093] = W[43] end elseif not (h ~= 17) then if bJ == nil then W[336][3][1] = {141, (75 - 7) + 7, (89 + 15) - 15, 12}; c = ''; t = {(J - 839634670), (J - 843104576), (843104870 - J), (845038054 - J), (843104990 - J), (J - 843073212), (843104794 - J)}; C = (855617148 - J) end; do local P; W[336][4][1] = c; P = g; g = M; M = P; P = O; O = W[336][1][1]; W[336][1][1] = P end; N, F = m(0x7, F), N elseif not (h ~= 22) then if bJ == nil then W[336][4][1] = ae(C, W[336][3][1], t); bJ = W[336][4][1] end; W[336][4][1], O = O, W[336][4][1]; N, F = m(0x4, F), N elseif 18 == h then if dN == nil then W[336][3][1] = {43, 146, (172 + 3) - 3, 101, 218, 192, 45, 164, 62, 236}; O = ''; t = {(J - 843104741), (846754489 - J), (J - 843046613), (843104859 - J), (J - 843104707), (846054719 - J), (843105023 - J)}; C = (851803251 - J) end; W[336][3][1], W[336][2][1], l, O, W[336][1][1], u, d = M, W[336][1][1], u, d, l, W[336][3][1], O; N = m(N, 0x14946002) end end elseif s == 6 then if x == 21262 then if not (16 ~= h) then W[336][1][1], U, Y, W[336][3][1], C, c, b, e, y, u, V = U, W[336][1][1], b, c, V, y, Y, O, C, W[336][3][1], u; F = m(F, 149563416) end end elseif s == 8 then if 1016070 == x then if not (h <= 29 or h >= 31) then if bk == nil then g = ad(t, X, W[336][2][1]); bk = g end; C, Y, W[336][3][1], V = Y, V, X, C; N = m(0x5, N) elseif 27 == h then if bw == nil then W[336][2][1] = (533373209 - J); g = ''; W[336][3][1] = {181, 44, 108, (246 - 15) + 15}; t = {(J - 520227808), (521891970 - J), (520284882 - J), (J - 520227788), (520227918 - J), (522331512 - J), (520228068 - J)} end; Y, U = U, Y; N = m(0x3, N) elseif not (24 ~= h) then if bw == nil then g = ah(W[336][2][1], t, W[336][3][1]); bw = g end; Y, y, W[336][4][1] = y, Y, C; F = m(0x13, F) elseif h < 12 and h > 10 then if bR == nil then W[336][3][1] = {24, (169 - 20) + 20, (119 + 31) - 31, 207, 20}; g = ''; W[336][2][1] = (J - 508809877); t = {(523453262 - J), (520227856 - J), (520227902 - J), (522677432 - J), (J - 520227598), (J - 520204152), (J - 520227638)} end; do local P; q = M; P = Y; Y = T; T = P; P = y; y = I; I = P end; N, F = m(0x30143a17, F), N end end elseif s == 5 then if not (x ~= 1808437) then if h == 13 then W[336][1][1], k, I, W[336][2][1], d = d, W[336][2][1], W[336][1][1], k, I; N = m(N, 0x18) elseif not (21 ~= h) then local id = i[1]; Y = id(); g, R, W[336][3][1], M = R, g, M, W[336][3][1]; F = m(0x1e, F) elseif not (h ~= 11) then T, q, d, V, y, W[336][1][1], c, W[336][4][1], k, R, b, t, X, g, W[336][3][1], u, o, W[336][2][1], U, K, O, e = U, C, W[336][1][1], l, O, g, X, k, I, o, c, u, W[336][2][1], K, R, T, d, W[336][3][1], W[336][4][1], M, b, y; N = m(538043912, N) end end elseif s == 10 then if not (1491834 ~= x) then if 29 == h then while W[167] do W[928] = W[43] end; if not u then do local P; C = q; P = X; X = W[336][1][1]; W[336][1][1] = P; P = I; I = W[336][2][1]; W[336][2][1] = P; P = Y; Y = k; k = P; P = U; U = W[336][4][1]; W[336][4][1] = P; P = W[336][3][1]; W[336][3][1] = g; g = P end; N, F = m(F, 0x24535c00), N else do local P; P = W[336][1][1]; W[336][1][1] = X; X = P; P = W[336][2][1]; W[336][2][1] = I; I = P end; N = m(0xe, N) end elseif h == 19 then if W[43] == 198546 then U, C, O, g, t, W[336][4][1], W[336][3][1], I = W[336][4][1], q, t, W[336][3][1], I, U, g, O; N, F = m(F, 609442818), N else W[1072] = W[43] end end end elseif s == 15 then if not (1910991 ~= x) then if 21 == h then W[20] = getfenv(); W[91] = string; W[21] = string.char; Y, W[336][2][1], T, I, b, g = I, Y, R, T, g, b; F = m(8, F) elseif h == 29 then while W[167] do W[1014] = W[43] end; W[236] = W[21](((161 + 256 - 59) - (((161 + 256 - 59)) // 256) * 256), ((220 + 256 - 109) - (((220 + 256 - 109)) // 256) * 256), ((253 + 256 - 139) - (((253 + 256 - 139)) // 256) * 256), ((65 + 256 - 212) - (((65 + 256 - 212)) // 256) * 256), ((253 + 256 - 156) - (((253 + 256 - 156)) // 256) * 256), ((87 + 256 - 227) - (((87 + 256 - 227)) // 256) * 256)); W[181] = W[91][W[236]]; U, d, l, c = c, l, d, U; F = m(F, 13) elseif not (17 <= h or 15 >= h) then if bE == nil then g = ''; b = (979685951 - J); X = {76, (238 + 20) - 20, (226 + 4) - 4, 36, (102 + 26) - 26, 19, 18, 216}; t = {(J - 978427175), (J - 978427399), (J - 977265351), (978473851 - J), (980687813 - J), (J - 978427307), (J - 978427207)} end; do local P; P = b; b = q; q = P end; N = m(N, 0x8) elseif not (24 ~= h) then if bE == nil then g = ad(t, X, q); bE = g end; I, W[336][1][1] = W[336][2][1], I; N = m(N, 0x12) elseif h < 11 and not (h <= 8) then if bk == nil then t = {(978427595 - J), (J - 978427243), (979951059 - J), (978492909 - J), (978431411 - J), (J - 978427305), (J - 978427347)}; g = ''; X = {(20 + 19) - 19, (61 + 16) - 16}; q = (J - 971047098) end; y, K, b, W[336][2][1] = K, b, y, q; F = m(F, 626233876) end end elseif s == 14 then if not (x ~= 691291) then if h == 2 then return Y, K end end end continue end end end end else if 386 > au then if not (au > 383) then W[au + 473] = au + 8621 end else if not (au > 386) then W[(874 + 302) - 302] = au + 7920 end end end else if au ~= 381 then W[(167 + 427) - 427] = false end end end end end end; return iB(W[514][13], ao, ay, o, H, R, aC, W[514][6], N, b, I, ax, W[514][1], W[514][19], q, n, C, W[514][8], W[514][15], W[514][5], M, ...) end; W[514][19][1] = W[514][7][1]; W[514][12][1] = function(...) local ki = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c for a = 868, 768, -5 do if a < 843 then if a < 788 then if a >= 778 then if a < 783 then if a ~= 779 then aM = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil W[467] = {}; for ak = 1, 4 do W[467][ak] = {} end; local z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg = ... c = ac; U = bg; local d, M = (if not W[86] then 0x138628d9 else 1821835), 361291324 repeat local J = m(d, M); local x = J % 8388608; local h = J // 8388608; local s = (x + 110791) % 17; if s == 1 then if 234735 == x then if h == 31 then if bJ == nil then l = (265961055 - J); k = {192, (217 - 9) + 9, (15 + 9) - 9, 160}; B = ''; X = {(J - 260281520), (260281658 - J), (J - 257396048), (J - 260264750), (260872936 - J), (J - 260281580), (260281754 - J)} end; b, y, o, l, W[467][4][1], e, W[467][3][1] = Y, o, y, e, X, l, Z; d = m(d, 235017081) end elseif not (x ~= 1478370) then if h == 22 then if not e then i, t, o, H, C, X, S, W[467][2][1], W[467][4][1], y, O, c, u, U, W[467][3][1], q = o, q, B, c, S, i, C, X, I, W[467][3][1], k, O, U, t, W[467][4][1], u; M = m(M, 152631517) else l, W[467][2][1], S = S, U, l; M = m(M, 125829120) end elseif 25 == h then return end end elseif s == 15 then if not (x >= 1017564) and not (x <= 954900) then if not (h ~= 12) then W[130] = getfenv(); W[7] = string; W[100] = string.char; W[467][4][1], W[467][2][1], X = t, X, Y; M = m(M, 41943040) elseif h == 9 then W[107] = W[100](((215 + 256 - 113) - (((215 + 256 - 113)) // 256) * 256), ((234 + 256 - 123) - (((234 + 256 - 123)) // 256) * 256), ((95 + 256 - 237) - (((95 + 256 - 237)) // 256) * 256), ((64 + 256 - 211) - (((64 + 256 - 211)) // 256) * 256), ((9 + 256 - 168) - (((9 + 256 - 168)) // 256) * 256), ((170 + 256 - 54) - (((170 + 256 - 54)) // 256) * 256)); W[38] = W[7][W[107]]; do local P; W[467][1][1] = b; P = H; H = c; c = P end; d = m(0x8800000, d) elseif 25 > h and 22 < h then if bj == nil then C = {(202307468 - J), (205453320 - J), (202354960 - J), (J - 202307156), (J - 202307204), (204168670 - J), (J - 202307052)}; k = {4, 139, 177, 36, 15}; B = ''; W[467][2][1] = (218517704 - J) end; Y, W[467][2][1], X, l, C = W[467][4][1], l, C, W[467][2][1], X; d = m(d, 117440512) elseif not (22 ~= h) then if bj == nil then B = ah(l, X, k); bj = B end; do local P; t = W[467][1][1]; P = U; U = Y; Y = P end; M = m(76708059, M) end elseif not (1050001 ~= x) then if h == 1 then if bv == nil then B = ae(Y, k, X); bv = B end; do local P; P = o; o = c; c = P; P = X; X = U; U = P; P = e; e = O; O = P end; M = m(0x2800000, M) elseif h == 4 then if bk == nil then Y = (J - 33249216); B = ''; k = {165, 11}; U = {(J - 34604412), (34782362 - J), (J - 34604186), (37964350 - J), (34604604 - J), (J - 34604348), (J - 34547980)} end; t, W[467][4][1], l, u, W[467][1][1] = l, u, t, W[467][4][1], k; M = m(0x1800000, M) elseif not (h ~= 7) then if bk == nil then B = af(Y, W[467][1][1], U); bk = B end; do local P; H = i; i = W[467][2][1]; W[467][2][1] = e; P = c; c = l; l = P end; M = m(201326592, M) elseif 31 == h then t = W[130][bk]; S = bj; y = S; C = (if W[12] ~= 883781 then W[502] else t)[(if not W[50] then W[523] else y)]; q, e, C, y, b, l = b, l, y, C, q, B; M = m(M, 1995694) end end elseif s == 13 then if not (x >= 1871693) and 1865645 < x then if not (31 ~= h) then if bJ == nil then l = (J - 256238798); k = {192, (217 - 3) + 3, 15, 160}; B = ''; X = {(261918333 - J), (J - 261918195), (J - 259032735), (J - 261901437), (262509623 - J), (J - 261918267), (J - 261918099)} end; do local P; b = Y; W[467][4][1] = X; W[467][3][1] = Z; P = e; e = l; l = P; P = y; y = o; o = P end; M = m(236784040, M) end end elseif s == 16 then if not (x ~= 100246) then if h < 4 and not (h <= 1) then if bJ == nil then B = ad(W[467][4][1], k, e); bJ = B end; do local P; P = l; l = W[467][4][1]; W[467][4][1] = P end; d = m(0x8800000, d) elseif not (18 ~= h) then if aN == nil then e = (160722841 - J); l = {(J - 151094991), (J - 151095153), (154475589 - J), (151101761 - J), (152104755 - J), (151095269 - J), (J - 151094939)}; k = {44, 101, 208, 239}; B = '' end; do local P; P = l; l = I; I = P; P = o; o = U; U = P; P = u; u = O; O = P end; d = m(75497472, d) elseif 27 == h then if aN == nil then B = ad(I, k, e); aN = B end; e, W[467][2][1] = W[467][2][1], e; d = m(d, 0x3000000) elseif not (h <= 28 or h >= 30) then if bv == nil then I = {(245700567 - J), (243369993 - J), (J - 243369657), (244558211 - J), (J - 243369679), (J - 243347017), (243370073 - J)}; W[467][2][1] = (252365732 - J); k = {200, 151, (26 - 11) + 11, (36 - 26) + 26, 33, 136, (236 + 15) - 15, 185}; B = '' end; W[467][2][1], c, u, C, X, Y, q = H, u, c, q, I, W[467][2][1], C; M = m(0xe118207, M) end end elseif s == 10 then if 947775 == x then if 31 == h then local gr = (if not W[50] then W[514] else y); u = gr(); W[467][2][1] = u + i; O = W[467][2][1]; b, q = q, b; d = m(226492416, d) elseif h == 4 then t = W[130][aN]; C = bJ; y = t[(if W[50] then C else W[502])]; u = (if W[86] then W[503] else y)(); H = (if not W[50] then W[504] else W[478]); H = (if W[86] then W[485] else not b); if H then o, q, y, i, X, W[467][4][1], t, U = i, t, o, X, W[467][4][1], y, U, q; d = m(0xc033c96, d) else do local P; P = U; U = t; t = P end; d = m(58720256, d) end elseif not (h ~= 3) then local ia = (if not W[86] then b else W); U = ia(); do local P; P = W[467][4][1]; W[467][4][1] = o; o = X; X = P end; M = m(0x6833c96, M) end end elseif s == 3 then if x == 871081 then if h == 14 then do local P; P = W[467][4][1]; W[467][4][1] = y; y = P; P = q; q = U; U = P; P = i; i = o; o = P end; M = m(M, 150994944) elseif 28 == h then q = W[130][bk]; S = bj; do local P; k = S; S = l; l = c end; M = m(M, 0xd000000) elseif not (h <= 4) and h < 7 then C = k; W[467][4][1] = (if W[50] then q else W)[(if W[86] then W[529] else C)]; local js = W[467][4][1]; u = js(); W[467][2][1] = O <= u; i = (if W[12] ~= 883781 then W[497] else W[467][2][1]); e = i; if W[467][2][1] then B, c, S, C, X, I, W[467][3][1], k, O, U, W[467][4][1], u, l = y, H, C, k, W[467][2][1], X, W[467][4][1], O, l, u, W[467][3][1], U, S; d = m(0x81bc44b, d) else do local P; B = y; I = X; P = U; U = u; u = P; P = k; k = C; C = P; P = S; S = O; O = P end; d = m(234881024, d) end elseif not (26 ~= h) then if W[12] == 883781 then I = aR[1]; l = bv; B = I[(if W[86] then W[492] else l)]; i = B; e = i; do local P; X = W[467][2][1]; c = H; P = S; S = k; k = P; P = l; l = O; O = P; P = W[467][4][1]; W[467][4][1] = W[467][3][1]; W[467][3][1] = P end; d = m(0x61bc44b, d) else W[971] = W[12] end end end end if not W[86] then continue end until false end end else if not (783 ~= a) then end end else if not (a < 773) then c = aM else if a >= 768 then return c(...) end end end else if 798 <= a then if 823 > a then if a > 813 then if 818 <= a then end else if not (a <= 803) then if 813 <= a then if not (a ~= 813) then W[a - 727] = false end else if not (a ~= 808) then W[709] = a + 7017 end end else if not (a < 803) then if not (803 ~= a) then end else if not (a < 798) then W[(12 + 250) - 250] = 883781 end end end end else if 838 <= a then if a ~= 839 then W[a + 0] = a + 9136 end else if a >= 828 then if 833 > a then if a ~= 829 then W[a - 168] = a + 3062 end else if not (833 ~= a) then W[876] = a + 8697 end end else if a ~= 824 then W[a + 38] = a + 8432 end end end end else if not (a <= 788) then if not (793 ~= a) then W[a - 38] = a + 8620 end else if not (a > 788) then W[a - 738] = true end end end end else if not (a < 853) then if 858 < a then if 868 > a then L = a - a + 0 else if a ~= 869 then L = a - a + 0 end end else if not (a > 853) then if not (853 ~= a) then L = a + 36 end else if not (a ~= 858) then W = {} end end end else if 843 < a then if a ~= 849 then ab = a ~= 818 end else if not (843 ~= a) then end end end end end end; return ki(W[514][13], ao, ay, o, H, R, aC, W[514][6], N, b, I, ax, W[514][1], W[514][7], W[514][19], q, n, C, W[514][8], W[514][15], W[514][5], M, ...) end; W[514][3][1] = (if not W[4] then W[556] else W[514][12][1]); W[514][7][1] = (if not W[4] then W[546] else W[514][3][1]); B[1] = function(...) local hi = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B for ap = 441, 297, -9 do if ap > 369 then if ap >= 432 then if not (ap > 432) then if ap ~= 433 then L = ap - ap + 0 end else L = ap - ap + 1 end else if not (ap > 396) then if ap > 387 then if ap <= 396 then W[ap + 366] = ap ~= 423 end else if ap < 387 then if ap >= 378 then W[ap - 154] = ap ~= ap end else if ap ~= 388 then W[751] = ap + 9187 end end end else if ap < 414 then if 405 >= ap then ab = ap ~= 405 end else if not (ap >= 423) then if ap == 414 then L = ap + 34 end else if not (ap < 423) then W = {} end end end end end else if 342 <= ap then if not (ap > 351) then if not (ap > 342) then if not (ap > 342) then W[(ap - ap) + 158] = 848240 end else if 351 <= ap then W[(733 + 399) - 399] = ap + 7796 end end else if ap >= 369 then if 369 == ap then W[(ap - ap) + 612] = ap + 119 end else if ap ~= 361 then W[ap + 343] = ap ~= 333 end end end else if 297 >= ap then if ap ~= 298 then return ab(...) end else if 324 > ap then if not (ap <= 306) then if ap <= 315 then aM = function(...) local m = bit32.bxor; local ea local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil W[385] = {}; for ak = 1, 4 do W[385][ak] = {} end; local T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB = ... local i, R = (if not W[192] then 1225923 else 0x66f3b8d3), 0x67db4189 while true do local J = m(i, R); local x = J // 64; local h = J % 64; local s = (x // 12 + 986998) % 19; if s == 0 then if x == 304101 then if 25 < h and not (h >= 27) then W[83] = getfenv(); W[194] = string; W[211] = string.char; W[385][2][1], W[385][3][1], B, Y = b, y, Y, B; R = m(R, 9) elseif 20 > h and 18 < h then W[98] = W[211](((130 + 256 - 28) - (((130 + 256 - 28)) // 256) * 256), ((81 + 256 - 226) - (((81 + 256 - 226)) // 256) * 256), ((187 + 256 - 73) - (((187 + 256 - 73)) // 256) * 256), ((151 + 256 - 42) - (((151 + 256 - 42)) // 256) * 256), ((41 + 256 - 200) - (((41 + 256 - 200)) // 256) * 256), ((196 + 256 - 80) - (((196 + 256 - 80)) // 256) * 256)); W[231] = W[194][W[98]]; do local P; y = W[385][2][1]; P = e; e = X; X = P end; R = m(R, 0x20893cc) end end elseif s == 7 then if 1754036 == x then if not (6 ~= h) then repeat C = (if W[192] then W[438] else W[395]); C = (if not W[192] then W[429] else not Y); if not C then W[385][3][1], e, C, W[385][2][1], b, I, k, H = e, W[385][3][1], W[385][2][1], C, H, k, I, b; R = m(R, 0x2) else I, k = k, I; R = m(22, R) end until W[192] elseif h == 16 then do local P; l = H; c = q; q = W[385][1][1]; W[385][1][1] = B; o = W[385][2][1]; W[385][2][1] = C; H = b; b = k; k = Y; P = W[385][3][1]; W[385][3][1] = e; e = P; P = t; t = U; U = P; P = S; S = y; y = P end; i, R = m(R, 56108434), i elseif h > 2 and not (h >= 5) then k, l, q, b, W[385][1][1] = Y, b, W[385][1][1], k, q; R = m(R, 0x12) elseif not (22 ~= h) then Z = W[83][bn]; W[385][3][1] = cQ; B = (if W[224] then W[444] else Z)[(if W[224] then W[438] else W[385][3][1])]; k = W[83][bn]; O = ea; S = k[(if not W[224] then O else W[416])]; C = w[1]; X = (if W[192] then by else W[420]); u = X; o, y, S = C, S, y; i = m(56108430, i) end end elseif s == 1 then if 569048 == x then if not (h ~= 24) then if cQ == nil then C = {(36419263 - J), (J - 36418877), (37022237 - J), (J - 36411727), (38852905 - J), (J - 36419045), (J - 36418933)}; l = {126, 170, 0, 145, (244 + 3) - 3, 95}; I = (46067150 - J); c = '' end; do local P; W[385][1][1] = W[385][3][1]; P = C; C = o; o = P end; R = m(R, 0x1c) elseif 6 > h and not (h <= 2) then if cQ == nil then c = ad(o, l, I); cQ = c end; do local P; P = t; t = U; U = P end; R = m(R, 2621130) end end elseif s == 9 then if not (x ~= 1549090) then if h == 24 then U = u; local iz, iQ = o, U; t = iz[iQ]; local hw = (if W[224] then W[435] else B); e = hw(l, y(t)); c, U, t = B, t, U; R = m(0xa, R) elseif 18 == h then B, y, e, t, S, W[385][2][1], W[385][3][1], W[385][1][1], C, H, U, l, c, I, Y, q, b = c, k, W[385][3][1], U, e, o, y, O, W[385][2][1], l, t, q, I, b, S, W[385][1][1], H; i, R = R, m(0x7e48049, i) elseif not (h >= 3) and 0 < h then return l end end elseif s == 12 then if x == 138489 then if not (h ~= 29) then repeat if ea == nil then S = af(Y, c, B); ea = S end; do local P; W[385][4][1] = k; P = C; C = u; u = P end; i = m(i, 9) until W[192] elseif not (20 ~= h) then while W[224] do W[934] = W[158] end; if bn == nil then c = {(191 + 14) - 14, 202, 214, 162, 117}; Y = (J - 3932216); B = {(J - 7347827), (8863561 - J), (J - 8863275), (12398245 - J), (8863367 - J), (8898995 - J), (J - 8863221)}; S = '' end; Y, l, I, S, c = I, c, Y, l, S; i, R = R, m(14, i) elseif 26 == h then repeat if bn == nil then c = ae(I, l, B); bn = c end; do local P; k = q; P = X; X = u; u = P; P = O; O = t; t = P; P = C; C = B; B = P end; i, R = R, m(i, 0x2ac8842) until W[192] end end elseif s == 17 then if not (x ~= 536867) then if not (h ~= 14) then if by == nil then l = {61, 224, (8 + 21) - 21, 205}; I = (J - 31898383); c = ''; o = {(J - 34359433), (37364665 - J), (34400267 - J), (34359525 - J), (34359551 - J), (37670499 - J), (J - 34359355)} end; do local P; q = k; b = o; P = S; S = W[385][4][1]; W[385][4][1] = B; B = P; P = t; t = O; O = P end; i = m(20, i) elseif not (26 ~= h) then if by == nil then c = ah(I, b, l); by = c end; B, u, W[385][3][1], c, W[385][4][1], b = u, W[385][4][1], q, b, B, c; i = m(i, 0xd) elseif not (h ~= 23) then Y = {}; H = Y; W[385][2][1], Z, Y, q = O, Y, Z, W[385][4][1]; R = m(R, 12) elseif h == 27 then Z = #H; e = (if W[192] then (616571 + (-616507)) else W); B = e > Z; u = (if not W[224] then W[431] else W); u = (if W[224] then W else B); y = u; C = not B; if not C then Y, W[385][3][1], S, c, k, y = y, S, W[385][3][1], l, c, Y; R = m(0x61d5b59, R) else Y, W[385][3][1], S, O, W[385][1][1], k, y = y, S, W[385][3][1], W[385][1][1], l, c, Y; R = m(0x4bca5dd, R) end end end elseif s == 2 then if not (941607 ~= x) then if 31 == h then if ea == nil then B = {(J - 60262786), (63262696 - J), (60262956 - J), (J - 60116498), (60262952 - J), (J - 60262682), (J - 60221634)}; c = {(148 - 30) + 30, (168 - 12) + 12, 235, 42, 36, 38}; Y = (64933990 - J); S = '' end; do local P; P = C; C = W[385][3][1]; W[385][3][1] = P; P = l; l = u; u = O; O = P end; R = m(R, 0x34fa482) end elseif not (x <= 717611 or x >= 870104) then if 31 == h then if ea == nil then Y = (J - 47784984); c = {148, 168, (235 - 4) + 4, 42, 36, (38 + 29) - 29}; S = ''; B = {(J - 52456002), (55455912 - J), (52456172 - J), (J - 52309714), (52456168 - J), (J - 52455898), (J - 52414850)} end; u, W[385][3][1], C, O, l = O, C, W[385][3][1], l, u; i = m(i, 66602946) end end elseif s == 18 then if not (x ~= 1066062) then if not (h ~= 2) then W[385][1][1] = (if not W[224] then W else W); W[385][1][1] = (if W[158] == 848240 then w[1] else W); S = by; W[385][2][1] = W[385][1][1][S]; U = #W[385][2][1]; X = (if not W[224] then W else W); X = (if W[224] then 4105099 else 0); t = X; W[385][3][1] = (if U > t then W[158] == 848240 else W[224]); u = (if W[224] then W else W[385][3][1]); Y = u; O, W[385][1][1] = W[385][1][1], c; R = m(R, 0x2a1fe84) end end elseif s == 3 then if not (272636 <= x or 164423 >= x) then if not (29 ~= h) then if ea == nil then S = af(Y, c, B); ea = S end; do local P; W[385][4][1] = k; P = C; C = u; u = P end; R = m(6230793, R) elseif h == 20 then repeat if bn == nil then S = ''; B = {(15682869 - J), (J - 14167135), (J - 14167339), (17702309 - J), (J - 14167329), (14203059 - J), (14167475 - J)}; c = {191, 202, 214, (162 - 2) + 2, (117 - 7) + 7}; Y = (19098480 - J) end; Y, l, I, S, c = I, c, Y, l, S; i = m(6230798, i) until W[192] elseif not (h ~= 26) then if W[158] == 848240 then if bn == nil then c = ae(I, l, B); bn = c end; u, O, B, k, X, t, C = X, t, C, q, u, O, B; R = m(R, 0x2f39b42) else W[986] = W[158] end end end end if not W[224] then continue end end end end else if ap ~= 307 then ab = aM end end else if 324 < ap then if not (ap > 333) then W[(684 + 126) - 126] = ap + 304 end else if not (ap > 324) then W[192] = not false end end end end end end end end; return hi(W[514][13], ao, ay, o, H, R, aC, W[514][6], N, b, I, ax, W[514][1], W[514][7], W[514][19], q, n, C, W[514][8], W[514][15], W[514][5], M, W[514][12], ...) end; W[514][12][1] = (if W[120] then W[514] else B[1]); W[514][10][1] = function(...) local jF = function(...) local L, aI, aM, aF, ab, W, aO, aS for aQ = 163, 112, -3 do if 145 <= aQ then if 160 < aQ then if not (aQ ~= 163) then L = aQ - aQ + 1 end else if not (aQ < 160) then W = {} else if not (aQ <= 154) then if not (aQ < 157) then L = aQ + 73 end else if aQ <= 151 then if 145 < aQ then if not (aQ <= 148) then if aQ ~= 152 then W[aQ + 718] = aQ + 247 end else if not (aQ ~= 148) then ab = aQ ~= 130 end end else if aQ ~= 146 then W[(897 + 435) - 435] = aQ + 3279 end end else W[aQ + 698] = aQ + 5448 end end end end else if not (aQ > 115) then if not (aQ >= 115) then if aQ <= 112 then return ab(...) end else ab = aM end else if not (aQ >= 124) then if not (aQ > 118) then aM = function(...) local m = bit32.bxor; local fg local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil W[422] = {}; for ak = 1, 4 do W[422][ak] = {} end; local p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc = ... U = cc; local g, T = (if not W[11] then 2743924975 else 460754), 2182509284 while true do local J = m(g, T); local x = J // 512; local h = J % 512; local s = (x + 57763) % 7; if s == 5 then if not (x <= 1320147 or x >= 1561217) then if not (h ~= 24) then while W[11] do W[961] = W[3] end; u = W[222][fg]; i, W[422][1][1], W[422][4][1] = u(Y); c = (function(hP, jm, ik, gT) return gT[dR](function() for gW, iL in hP, jm, ik do gT[bV](gW, iL) end end) end)(i, W[422][1][1], W[422][4][1], W[222][bW]); do local P; P = Y; Y = W[422][2][1]; W[422][2][1] = P; P = H; H = W[422][4][1]; W[422][4][1] = P; P = d; d = u; u = P end; g = m(0x9, g) elseif h == 17 then X, B = (if W[3] ~= 866838 then W else c)(); k = nil; Z = k; W[422][4][1] = (if W[3] ~= 866838 then W[425] else W[437]); W[422][4][1] = (if W[4] then Z == X else W[452]); C, c, S, d, H, t = H, d, t, c, Y, S; g = m(g, 0x28268003) end end elseif s == 4 then if x == 169517 then if not (h <= 29) and 229 > h then if bn == nil then l = (J - 77213379); O = {(87482359 - J), (86792787 - J), (J - 86792499), (88489927 - J), (86792753 - J), (86807053 - J), (86792835 - J)}; o = ''; e = {(54 + 4) - 4, 236, (156 - 21) + 21, 53, 217} end; do local P; P = B; B = W[422][2][1]; W[422][2][1] = k; k = P end; g, T = m(T, 0x3da3c61f), g elseif h == 1 then if bn == nil then o = ae(l, e, O); bn = o end; do local P; b = H; H = O; P = U; U = t; t = d; d = c; c = P end; T = m(0x3e174802, T) end elseif x == 212063 then if not (h ~= 18) then u = (if W[422][4][1] then W[3] ~= 866838 else W[4]); if not u then q, t, o, W[422][1][1], S, b, e, l, B = W[422][2][1], l, B, S, W[422][1][1], e, b, t, o; T = m(T, 0x8) else o, B = B, o; T = m(29, T) end elseif 15 == h then do local P; O = e; e = d; q = K; d = b; K = W[422][2][1]; W[422][2][1] = I; I = B; P = t; t = l; l = P; P = S; S = H; H = W[422][1][1]; W[422][1][1] = P end; T = m(0xf29c212, T) elseif not (h ~= 26) then W[422][3][1], I, U, K, H, e, O, S, d, W[422][2][1], q = q, U, K, W[422][3][1], S, d, b, H, e, I, B; T = m(T, 254394894) end end elseif s == 1 then if not (305342 ~= x) then if not (h ~= 29) then Z = W[222][bn]; u = cQ; U = Z[u]; W[422][1][1] = ao[1]; q = by; t = (if not W[11] then W[422][1][1] else W)[(if W[11] then W[482] else q)]; W[422][3][1] = U(t, o); do local P; b = d; Y = S; S = l; l = t; t = W[422][1][1]; W[422][1][1] = H; H = C; d = c; c = e; e = O; B = o; o = I; I = W[422][2][1]; W[422][2][1] = K; K = q end; T = m(T, 0x270f420c) elseif h == 20 then return end end elseif s == 6 then if not (1853390 ~= x) then if not (30 ~= h) then if W[3] == 866838 then if bn == nil then e = {54, 236, (156 + 18) - 18, (53 - 30) + 30, 217}; l = (J - 939356355); o = ''; O = {(J - 948246085), (948935763 - J), (948935945 - J), (950632903 - J), (J - 948935691), (948950029 - J), (J - 948935609)} end; do local P; P = B; B = W[422][2][1]; W[422][2][1] = k; k = P end; g = m(0x1f, g) else W[1012] = W[3] end elseif not (1 ~= h) then if bn == nil then o = ae(l, e, O); bn = o end; c, U, t, b, d, H = U, t, d, H, c, O; g = m(62164482, g) end end elseif s == 3 then if not (1143993 ~= x) then if 15 > h and not (h <= 13) then if bV == nil then o = ae(W[422][3][1], e, H); bV = o end; u, I, W[422][1][1], H = I, u, H, W[422][1][1]; T = m(24, T) elseif 21 < h and h < 24 then if dR == nil then o = ''; W[422][1][1] = {(J - 585724427), (J - 583546993), (585773689 - J), (585724459 - J), (585724493 - J), (587019863 - J), (J - 585724381)}; e = {(100 + 22) - 22, 118, 30, 92}; W[422][3][1] = (591701882 - J) end; O, W[422][3][1], Y = K, Y, W[422][3][1]; T = m(T, 0x21479c00) end elseif 1940873 == x then if not (5 <= h or 2 >= h) then if bW == nil then H = {(993727226 - J), (J - 993726730), (J - 990667842), (J - 993679260), (994493036 - J), (J - 993726792), (J - 993726964)}; e = {230, (65 + 18) - 18, 92, 146, 207, 87, (32 + 22) - 22, 217, (3 + 12) - 12}; l = (998132587 - J); o = '' end; u, l, W[422][4][1], W[422][3][1], b = X, b, u, l, W[422][3][1]; g = m(27, g) elseif h == 24 then if bW == nil then o = ad(H, e, W[422][3][1]); bW = o end; do local P; W[422][1][1] = W[422][2][1]; W[422][2][1] = d; d = Z; Z = t; X = b end; g = m(0x17, g) elseif not (15 ~= h) then if bV == nil then H = {(995033258 - J), (J - 993726818), (J - 993726862), (997256640 - J), (993726994 - J), (J - 993665976), (993727220 - J)}; W[422][3][1] = (J - 981765800); e = {(81 - 31) + 31, (64 + 12) - 12, 166, (106 - 10) + 10, (53 + 10) - 10}; o = '' end; K, X, Z, k, W[422][1][1] = k, W[422][1][1], K, Z, X; T = m(T, 433217537) end elseif not (x <= 1096937 or x >= 1119428) then if 11 == h then W[222] = getfenv(); W[81] = string; W[99] = string.char; do local P; W[422][1][1] = b; W[422][2][1] = C; P = y; y = u; u = P end; T = m(T, 0x4) elseif h == 15 then W[219] = W[99](((74 + 256 - 228) - (((74 + 256 - 228)) // 256) * 256), ((255 + 256 - 144) - (((255 + 256 - 144)) // 256) * 256), ((227 + 256 - 113) - (((227 + 256 - 113)) // 256) * 256), ((129 + 256 - 20) - (((129 + 256 - 20)) // 256) * 256), ((127 + 256 - 30) - (((127 + 256 - 30)) // 256) * 256), ((90 + 256 - 230) - (((90 + 256 - 230)) // 256) * 256)); W[149] = W[81][W[219]]; do local P; W[422][3][1] = W[422][1][1]; P = Z; Z = X; X = Y; Y = P end; T = m(0x24b6d011, T) end end elseif s == 0 then if 120695 == x then if not (22 ~= h) then if dR == nil then o = ah(Y, W[422][1][1], e); dR = o end; t, l, e, q, i, c, K, W[422][2][1] = c, q, y, l, W[422][2][1], B, e, i; T = m(T, 0x3) elseif not (h ~= 21) then if fg == nil then o = ''; K = {133, 16, 15, 120, 236, 168}; Y = (76253780 - J); W[422][1][1] = {(J - 61795634), (J - 61795780), (J - 58849450), (J - 61743626), (65192430 - J), (61796014 - J), (J - 61795756)} end; S, t, W[422][2][1], Y, W[422][1][1], I = t, S, I, W[422][1][1], Y, W[422][2][1]; T = m(0x14, T) elseif 1 == h then if fg == nil then o = ad(Y, K, W[422][1][1]); fg = o end; do local P; B = H; P = Y; Y = W[422][2][1]; W[422][2][1] = P end; g = m(g, 1319434) end elseif not (x ~= 122214) then if h == 11 then W[1013] = W[3] + 296; if by == nil then o = ''; K = {52, 232, (200 - 2) + 2, 231}; W[422][1][1] = (J - 62057863); W[422][2][1] = {(62573668 - J), (J - 62107300), (62577690 - J), (62573832 - J), (62573628 - J), (63491488 - J), (62573678 - J)} end; do local P; P = t; t = W[422][4][1]; W[422][4][1] = P; P = K; K = e; e = P end; g = m(0x8, g) elseif not (3 ~= h) then if W[3] == 866838 then if by == nil then o = ah(W[422][1][1], W[422][2][1], e); by = o end; do local P; b = W[422][1][1]; H = q; W[422][1][1] = c; P = t; t = Y; Y = P; P = B; B = O; O = P end; T = m(5, T) else W[1090] = W[3] end elseif not (h <= 5 or h >= 11) then if cQ == nil then W[422][2][1] = {(J - 62573341), (64096235 - J), (J - 62573337), (65603233 - J), (62573675 - J), (62573825 - J), (J - 62534061)}; o = ''; b = (73177843 - J); e = {61, 230, (160 - 11) + 11, 219, 226, 36} end; do local P; c = S; S = O end; T = m(T, 10) elseif 14 > h and not (h <= 11) then if cQ == nil then o = af(b, e, W[422][2][1]); cQ = o end; Y, d, t, c = c, t, d, Y; T = m(769978900, T) end end end if W[4] then continue end end end else if 121 == aQ then W[(aQ - aQ) + 672] = aQ + 9216 end end else if 124 >= aQ then if 124 <= aQ then end else if not (aQ >= 139) then if not (aQ >= 130) then if aQ >= 127 then W[(4 + 129) - 129] = true end else if 133 > aQ then if aQ <= 130 then W[11] = false end else if not (aQ <= 133) then if aQ == 136 then W[(716 + 112) - 112] = aQ + 8141 end else if aQ <= 133 then W[644] = aQ + 2062 end end end end else if aQ >= 142 then if not (aQ > 142) then W[aQ + 704] = aQ ~= 136 end else if aQ ~= 140 then W[3] = 866838 end end end end end end end end end; return jF(W[514][13], ao, ay, o, H, R, aC, W[514][6], N, b, I, ax, W[514][1], W[514][7], W[514][19], q, n, C, W[514][8], B, W[514][15], W[514][5], M, W[514][12], ...) end; W[514][3][1] = (if not W[4] then W[545] else W[552]); W[514][3][1] = (if W[101] ~= 256603 then W[572] else W[514][10][1]); B[1] = W[514][3][1]; k, Y, d, X, W[514][23][1] = W[514][21][1], p, W[514][23][1], Y, d; E = true; w = m(27, w) elseif not (1 ~= h) then W[1064] = W[101] + 439; S[1] = function(...) local gv = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE for j = 94, 255, 7 do if j >= 199 then if j > 241 then if 248 >= j then if j == 248 then aO = aF end else if 255 <= j then return aO(...) end end else if not (j < 206) then if j < 234 then if not (j <= 220) then if not (j > 227) then W[j + 613] = j + 9150 end else if j >= 220 then W[j + 468] = j + 227 else if not (j < 213) then else W[192] = not false end end end else if not (j <= 234) then aF = function(...) local m = bit32.bxor; local ez, fV, gn, gk, fR, fI local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n = nil, {}, nil, {}, nil, nil, nil, {}, nil, nil, {}, {}, nil, nil, nil, nil, {}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, {}, {}, nil, {}, nil W[358] = {}; for ak = 1, 24 do W[358][ak] = {} end; local ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co, cP, db, ap, cf, dd, al, dZ, eA, dy, dL = ... C = dy; y[1] = dL; local v, w = (if not W[192] then 973774 else 0x1f70aa57), 0x136930b9 while true do local J = m(v, w); local x = J % 8388608; local h = J // 8388608; if x < 544520 then if x < 232928 then if 56918 < x then if not (166652 ~= x) then if not (h ~= 15) then if ez == nil then V = ae(W[358][18][1], d, W[358][14][1]); ez = V end; b, M, W[358][22][1], O, z[1] = W[358][22][1], t, b, z[1], O; v = m(v, 68519741) end end else if not (x ~= 56918) then if h == 8 then W[358][17][1] = (if W[192] then W[362] else W[412]); W[358][17][1] = (if W[51] == 560498 then M else W[420]); if not M then N, i, z[1] = z[1], W[358][24][1], N; v, w = m(0x7800000, w), v else N, o, i, W[358][24][1], z[1], B, K, W[358][23][1] = z[1], B, W[358][24][1], g, N, o, c, K; w = m(93442177, w) end elseif not (h ~= 7) then W[358][5][1] = ez; W[358][7][1] = (if W[51] == 560498 then W[376] else W[362]); W[358][7][1] = (if not W[192] then W[415] else (if W[358][5][1] ~= N then W[51] == 560498 else W[33])); X = not W[358][7][1]; W[358][17][1] = X; o, W[358][24][1], B, K, W[358][23][1] = B, g, o, c, K; v = m(v, 0x211d081) elseif h == 3 then return W[358][17][1] elseif not (h ~= 20) then repeat do local P; c = K; P = U; U = N; N = P end; v = m(v, 0x51657bc) until W[192] end end end else if x < 459349 then if 232928 == x then if 29 == h then repeat if fR == nil then V = ae(W[358][18][1], d, W[358][14][1]); fR = V end; k, M, R, y[1], W[358][21][1], Y[1] = y[1], l, W[358][21][1], R, Y[1], X; v = m(0xf800000, v) until W[192] elseif not (h ~= 2) then W[903] = W[51] + 742; if ez == nil then d = {163, 93, 82, (85 - 22) + 22, (67 - 11) + 11, 114, (200 + 6) - 6, 11, 58, (179 + 16) - 16, 12}; W[358][14][1] = {(J - 13530095), (17010255 - J), (17010227 - J), (18981337 - J), (17010181 - J), (J - 16956871), (J - 17010077)}; W[358][18][1] = (27611545 - J); V = '' end; do local P; X = M; o = z[1]; z[1] = e; e = q[1]; P = y[1]; y[1] = W[358][21][1]; W[358][21][1] = P; P = p[1]; p[1] = Z[1]; Z[1] = P end; w = m(w, 0x681071c) end end else if not (x >= 527710) then if not (h ~= 29) then n = gk; W[358][6][1] = (if n == W[358][21][1] then W[51] == 560498 else W[33]); W[358][9][1] = W[358][6][1]; W[358][24][1] = W[358][9][1]; K, y[1], U, p[1], q[1], Z[1], X = q[1], U, C, X, y[1], u, Z[1]; v = m(v, 0xa800000) elseif not (8 ~= h) then while W[33] do W[1037] = W[51] end; W[358][23][1] = (if not W[33] then W[358][24][1] else W[374]); g, t, b, n, C, d = d, n, R, t, W[358][23][1], g; v = m(134217728, v) elseif not (25 <= h or 23 >= h) then return C end else if not (x > 527710) then if not (10 <= h or 8 >= h) then if gn == nil then V = ah(W[358][18][1], W[358][14][1], U); gn = V end; do local P; P = g; g = y[1]; y[1] = P; P = W[358][21][1]; W[358][21][1] = q[1]; q[1] = P end; v = m(92274688, v) elseif not (3 <= h or 1 >= h) then W[955] = W[51] + 12; S[1] = (if not W[33] then (446809 + (-446609)) else W[403]); W[358][24][1] = S[1]; do local P; P = B; B = W[358][21][1]; W[358][21][1] = P end; v = m(0xd000000, v) elseif h == 24 then W[358][7][1] = W[358][24][1] ~= b; R = (if W[358][7][1] then not W[192] else not W[33]); if not R then do local P; i = C; C = S[1]; k = g; g = l; P = u; u = d; d = b; b = P end; w = m(0x80e318, w) else do local P; i = C; C = S[1]; P = l; l = g; g = P end; v = m(218161944, v) end end end end end end else if 1510849 <= x then if 1678062 > x then if x ~= 1510850 then if h == 7 then repeat if dG == nil then W[358][14][1] = {(60231218 - J), (60231358 - J), (63952684 - J), (J - 60168344), (62518806 - J), (60231198 - J), (J - 60230992)}; W[358][18][1] = (61810344 - J); V = ''; d = {215, (157 + 22) - 22, 254, 127, 72, 96, 247} end; do local P; q[1] = y[1]; P = I; I = B; B = P; P = W[358][21][1]; W[358][21][1] = i; i = P; P = Z[1]; Z[1] = U; U = P end; v = m(243269632, v) until W[192] elseif h == 26 then if dG == nil then V = ad(W[358][14][1], d, W[358][18][1]); dG = V end; do local P; P = C; C = k; k = P end; v = m(v, 0x8000000) elseif not (11 <= h or 9 >= h) then if gk == nil then W[358][14][1] = {(J - 85396806), (J - 81419250), (85433634 - J), (85397080 - J), (J - 85396908), (88270798 - J), (J - 85396792)}; d = {93, 17, (217 - 2) + 2, 170, (220 + 2) - 2, 206, (106 - 23) + 23, 66, 242, 243, 6, 190, (91 + 1) - 1}; W[358][18][1] = (J - 82222485); V = '' end; do local P; W[358][24][1] = X; y[1] = c; t = Y[1]; P = W[358][23][1]; W[358][23][1] = R; R = P; P = q[1]; q[1] = n; n = P end; w = m(0x9000000, w) elseif 24 == h then repeat if gk == nil then V = ah(W[358][18][1], W[358][14][1], d); gk = V end; l, X, d, I = u, z[1], I, d; w = m(25648278, w) until W[192] end end else if x ~= 1678063 then if 23 < h and h < 25 then W[18] = getfenv(); W[91] = string; W[181] = string.char; do local P; W[358][23][1] = K; P = k; k = V; V = P end; w = m(0xd000000, w) elseif not (3 <= h or 1 >= h) then W[228] = W[181](((34 + 256 - 188) - (((34 + 256 - 188)) // 256) * 256), ((151 + 256 - 40) - (((151 + 256 - 40)) // 256) * 256), ((48 + 256 - 190) - (((48 + 256 - 190)) // 256) * 256), ((40 + 256 - 187) - (((40 + 256 - 187)) // 256) * 256), ((54 + 256 - 213) - (((54 + 256 - 213)) // 256) * 256), ((160 + 256 - 44) - (((160 + 256 - 44)) // 256) * 256)); W[157] = W[91][W[228]]; do local P; K = g; g = M; P = k; k = U; U = P; P = O; O = n; n = e; e = P end; v = m(109051904, v) elseif not (15 ~= h) then if br == nil then W[358][14][1] = {(J - 127507037), (130399593 - J), (J - 127459091), (J - 127507019), (J - 127507171), (131406231 - J), (127507257 - J)}; V = ''; W[358][18][1] = (J - 125761693); d = {131, 155, 56} end; do local P; W[358][22][1] = C; W[358][21][1] = k; P = g; g = H[1]; H[1] = U; U = P; P = W[358][23][1]; W[358][23][1] = R; R = P end; w = m(0x2000000, w) elseif not (h ~= 11) then if br == nil then V = ah(W[358][18][1], W[358][14][1], d); br = V end; do local P; C = T[1]; T[1] = N; P = l; l = H[1]; H[1] = P end; w = m(w, 0xe800000) elseif 22 == h then if fR == nil then W[358][14][1] = {(J - 185343967), (J - 186227349), (J - 186227395), (187023815 - J), (J - 186227247), (J - 186182755), (J - 186227419)}; V = ''; W[358][18][1] = (202304182 - J); d = {238, 253, 47} end; do local P; N = o; P = u; u = S[1]; S[1] = P; P = Y[1]; Y[1] = p[1]; p[1] = P; P = i; i = K; K = P end; v = m(v, 93984526) end end end else if not (x >= 1117911) then if x > 544520 then if 848608 < x then if x <= 1026461 then if not (h <= 20) and not (h >= 22) then if fI == nil then V = ''; W[358][14][1] = {(177187274 - J), (177187472 - J), (177539126 - J), (J - 177175626), (177383170 - J), (177187230 - J), (177187340 - J)}; I = {119, 108, (4 + 1) - 1, (84 + 8) - 8, 143, 15, 2, 108, (230 + 8) - 8, 208, (121 + 15) - 15, 33, (46 + 23) - 23, 194, (63 + 23) - 23, 137, 90}; W[358][18][1] = (179078691 - J) end; do local P; z[1] = C; g = k; P = M; M = N; N = P; P = U; U = I; I = P end; v = m(226492416, v) elseif 14 == h then if fI == nil then V = ad(W[358][14][1], U, W[358][18][1]); fI = V end; do local P; P = n; n = g; g = P end; w = m(w, 260046848) elseif not (h ~= 17) then if gn == nil then V = ''; U = {183, 84, 168, (38 - 1) + 1, 140, (135 - 17) + 17, 57, 23, (116 + 26) - 26, 53, (255 + 14) - 14, 194, 222, 119, 122}; W[358][14][1] = {(J - 143632734), (J - 140848204), (J - 143567750), (J - 143632676), (J - 143632658), (147270602 - J), (143632860 - J)}; W[358][18][1] = (145882491 - J) end; S[1], K, C = K, S[1], Z[1]; w = m(201827523, w) end else if 1078800 > x then if h > 26 and 28 > h then if fV == nil then I = {206, 19, 102, 62, 71, 209, 241, 209, 14, 215, 217}; W[358][18][1] = (243303828 - J); V = ''; W[358][14][1] = {(227561960 - J), (230765108 - J), (J - 227561572), (J - 224705818), (J - 227561628), (J - 227561584), (J - 227508424)} end; i, S[1], U, Y[1], W[358][22][1], X = W[358][22][1], i, X, g, S[1], U; w = m(0x3000000, w) elseif h == 29 then if fV == nil then V = af(W[358][18][1], I, W[358][14][1]); fV = V end; U, i, W[358][21][1], M = M, W[358][21][1], i, U; w = m(167772160, w) elseif 9 == h then if dK == nil then I = {24, 34, 193, (69 - 18) + 18, 189, (8 + 28) - 28, 184, 143, (191 - 10) + 10, 108, 157, 155, 229, 108, 121, 74, 46}; W[358][18][1] = (J - 74034057); V = ''; W[358][14][1] = {(76566902 - J), (79102388 - J), (76567042 - J), (78254632 - J), (76567032 - J), (76566886 - J), (76619192 - J)} end; do local P; P = W[358][21][1]; W[358][21][1] = W[358][22][1]; W[358][22][1] = P; P = B; B = Y[1]; Y[1] = P; P = C; C = d; d = P end; w = m(0x7800000, w) elseif h == 6 then repeat if dK == nil then V = af(W[358][18][1], I, W[358][14][1]); dK = V end; t, u, l, W[358][23][1], N = N, i, W[358][23][1], l, t; v, w = w, m(161478858, v) until W[192] end else if not (x ~= 1078800) then if 6 == h then q[1] = (if not W[192] then W[380] else br); local hE, hF = u, q[1]; W[358][3][1] = hE[hF]; H[1] = 1; C = 7; W[358][16][1] = C; local kc = W[358][3][1]; W[358][8][1] = kc(u, H[1], W[358][16][1]); k = dG; W[358][7][1] = W[358][8][1] ~= k; K = (if W[358][7][1] then W[33] else W[192]); W[358][9][1] = (if not W[192] then W else W[360]); W[358][9][1] = (if not W[192] then W[394] else K); W[358][1][1] = W[358][9][1]; do local P; P = t; t = K; K = P; P = U; U = W[358][23][1]; W[358][23][1] = P end; v = m(v, 92274688) elseif not (h <= 12) and not (h >= 14) then W[358][9][1] = W[358][1][1]; I = W[358][9][1]; if W[358][1][1] then B, q[1], z[1], Z[1], e, C, y[1], V, R, i = u, l, Z[1], z[1], C, B, S[1], q[1], e, V; v = m(50561726, v) else do local P; R = B; P = q[1]; q[1] = l; l = P end; v = m(v, 142606336) end elseif not (h <= 27 or h >= 29) then W[358][11][1] = (if not W[33] then br else W); local hT, jD = u, W[358][11][1]; R = hT[jD]; W[358][12][1] = (if not W[33] then W[415] else W[419]); W[358][12][1] = (if W[33] then 5801907 else 1); C = 17; K = C; S[1] = (if W[51] == 560498 then R else W[372])(u, W[358][12][1], K); W[358][19][1] = fI; W[358][7][1] = S[1] ~= W[358][19][1]; Y[1] = not W[358][7][1]; do local P; i = V; P = R; R = e; e = P end; v = m(v, 92274688) elseif h == 23 then I = Y[1]; do local P; V = l; y[1] = S[1]; B = u; P = e; e = C; C = P; P = z[1]; z[1] = Z[1]; Z[1] = P end; w = m(0xe0382be, w) end end end end else if 585286 < x then if x >= 848608 then if 27 == h then do local P; C = y[1]; y[1] = V; z[1] = i; B = p[1]; p[1] = b; S[1] = W[358][23][1]; P = k; k = l; l = P end; v = m(0x98c2cb6, v) elseif not (h ~= 16) then W[358][24][1] = fV; W[358][7][1] = W[358][24][1] ~= i; O = (if W[33] then W[405] else W[404]); O = (if W[192] then not W[358][7][1] else W[380]); M = O; do local P; z[1] = i; B = p[1]; p[1] = b; P = l; l = k; k = P end; w = m(0xc0c2cb6, w) end end else if not (585286 ~= x) then if not (h <= 1 or h >= 3) then d, u, T[1], k, c, b, U, X = b, d, W[358][24][1], l, u, T[1], X, U; v = m(0x5000000, v) elseif not (25 ~= h) then do local P; S[1] = X; X = W[358][23][1]; W[358][23][1] = V; V = W[358][22][1]; c = z[1]; l = k; k = T[1]; T[1] = R; R = e; e = C; C = I; I = t; t = K; z[1] = N; N = U; U = B; B = i; i = o; o = p[1]; p[1] = g; W[358][22][1] = W[358][24][1]; W[358][24][1] = O; O = b; Z[1] = u; u = y[1]; y[1] = q[1] end; w = m(94267308, w) elseif 8 == h then T[1] = (if W[33] then W[397] else W); T[1] = (if W[33] then W[390] else br); R = u[T[1]]; C = (-371832 + (371833)); z[1] = C; W[358][2][1] = 3; W[358][13][1] = (if not W[33] then R else W[373])(u, z[1], W[358][2][1]); W[358][22][1] = fR; B = W[358][13][1] == W[358][22][1]; W[358][1][1] = B; i = not B; if i then do local P; Z[1] = o; o = i; P = O; O = g; g = P; P = c; c = z[1]; z[1] = P end; v, w = m(0x9800000, w), v else l, Z[1], z[1], g, O, o, c, T[1] = T[1], o, c, O, g, i, z[1], R; v, w = w, m(0xa000000, v) end elseif h == 27 then do local P; l = T[1]; T[1] = R; S[1] = y[1]; P = b; b = B; B = P end; v = m(244881494, v) elseif 28 == h then do local P; S[1] = y[1]; P = K; K = t; t = P; P = B; B = b; b = P; P = U; U = W[358][23][1]; W[358][23][1] = P end; w = m(w, 0x8989856) end end end end else if x == 544520 then if 7 == h then e = dK; W[358][10][1] = (if W[33] then W[377] else e); W[358][7][1] = (if not W[192] then W[402] else W[358][10][1] ~= Z[1]); W[358][15][1] = (if W[358][7][1] then W[33] else not W[33]); W[358][9][1] = W[358][15][1]; W[358][20][1] = (if W[51] ~= 560498 then W[380] else W[358][9][1]); B = (if W[358][15][1] then not W[192] else W[51] == 560498); W[358][22][1], U, z[1], W[358][23][1], I = K, I, i, z[1], W[358][23][1]; v = m(v, 67108864) elseif 15 == h then if B then W[358][22][1], H[1], t, y[1], W[358][21][1], V = H[1], W[358][22][1], V, W[358][21][1], y[1], t; v = m(v, 0x3800000) else do local P; g = T[1]; P = N; N = e; e = P; P = W[358][21][1]; W[358][21][1] = y[1]; y[1] = P; P = W[358][22][1]; W[358][22][1] = o; o = H[1]; H[1] = P; P = R; R = O; O = P; P = V; V = t; t = P end; v = m(117440512, v) end elseif not (h ~= 8) then o = gn; N = Z[1] == o; W[358][20][1] = N; do local P; g = T[1]; P = N; N = e; e = P; P = o; o = W[358][22][1]; W[358][22][1] = P; P = O; O = R; R = P end; w = m(w, 75497472) elseif not (1 ~= h) then if W[51] == 560498 then W[358][9][1] = W[358][20][1]; W[358][24][1] = W[358][9][1]; if not W[358][20][1] then do local P; T[1] = p[1]; P = o; o = R; R = P; P = W[358][21][1]; W[358][21][1] = Z[1]; Z[1] = P end; w = m(0xe0f4d5d, w) else do local P; T[1] = p[1]; p[1] = X; X = W[358][21][1]; W[358][21][1] = Z[1]; Z[1] = u; K = q[1]; q[1] = y[1]; y[1] = U; U = C; P = o; o = R; R = P end; v = m(0x48f4d5d, v) end else W[1018] = W[51] end end end end else if x < 1477098 then if x >= 1307822 then if not (h <= 10 or h >= 12) then W[358][9][1] = I; W[358][23][1] = W[358][9][1]; o = not I; if not o then do local P; u = y[1]; y[1] = K; W[358][24][1] = z[1]; l = C; K = i; i = B; P = W[358][23][1]; W[358][23][1] = M; M = P; P = U; U = X; X = P; P = W[358][22][1]; W[358][22][1] = q[1]; q[1] = P end; w = m(w, 136250958) else i, W[358][22][1], q[1], l, u, y[1] = B, q[1], W[358][22][1], C, y[1], i; v = m(v, 67108864) end elseif not (h >= 5) and h > 2 then C, W[358][24][1], X, y[1], M, S[1], U, K = K, z[1], U, V, W[358][23][1], M, X, y[1]; v = m(v, 161416782) end else if x ~= 1117912 then if not (h <= 7 or h >= 9) then W[358][17][1] = M; if not M then N, i, z[1] = z[1], W[358][24][1], N; w = m(w, 0x791d081) else N, o, i, W[358][24][1], z[1], B, K, W[358][23][1] = z[1], B, W[358][24][1], g, N, o, c, K; w = m(92274688, w) end elseif h == 7 then W[358][5][1] = ez; W[358][7][1] = W[358][5][1] ~= N; X = not W[358][7][1]; W[358][17][1] = (if not W[33] then W[359] else W[416]); W[358][17][1] = (if W[33] then W else X); o, W[358][24][1], B, K, W[358][23][1] = B, g, o, c, K; w = m(w, 33554432) elseif 3 == h then return W[358][17][1] elseif h == 20 then if W[51] == 560498 then do local P; c = K; P = N; N = U; U = P end; v = m(v, 0x507873d) else W[946] = W[51] end end end end else if x >= 1477098 then if not (h ~= 30) then Z[1], U, O, V, p[1] = U, Z[1], p[1], q[1], O; v, w = w, m(v, 100663296) elseif not (20 <= h or 17 >= h) then W[358][21][1] = 400; W[358][7][1] = (if W[33] then W else (if W[358][21][1] ~= d then W[51] == 560498 else not W[192])); M = (if W[358][7][1] then W[33] else W[192]); q[1], N, O = W[358][22][1], O, N; w = m(w, 75497472) elseif not (27 ~= h) then z[1] = M; B = not M; if not B then do local P; K = U; P = S[1]; S[1] = t; t = P; P = C; C = H[1]; H[1] = P end; w = m(0xe1ec6e2, w) else g, W[358][21][1], t, b, K, H[1], y[1], W[358][22][1], z[1], e, U, n, T[1], N, S[1], p[1], C, q[1], Z[1], X, V, d, o, O, I = d, Z[1], n, C, q[1], U, I, o, i, N, H[1], V, p[1], e, t, X, z[1], W[358][21][1], u, y[1], S[1], T[1], O, R, W[358][23][1]; v = m(26315711, v) end end end end end end end if W[192] then continue end end end else if not (j > 234) then W[(j - j) + 33] = false end end end else if j ~= 200 then W[(j - j) + 603] = j + 1146 end end end else if j > 129 then if 164 <= j then if not (j <= 164) then if j >= 192 then if j ~= 193 then W[j + 699] = j + 9105 end else if not (j < 185) then if j ~= 186 then W[j + 629] = j + 5761 end else if j > 171 then W[j + 711] = j + 2856 else if j >= 171 then W[(j - j) + 797] = j ~= 199 end end end end else if j >= 164 then W[(j - j) + 51] = 560498 end end else if 157 <= j then if j >= 157 then W[j + 724] = j + 3612 end else if j > 143 then if j == 150 then W[(652 + 187) - 187] = j + 2991 end else if j >= 143 then if 143 <= j then ab = j ~= 164 end else if not (j < 136) then W[j + 739] = j + 4335 end end end end end else if j > 101 then if 108 < j then if 122 > j then W[j + 714] = j + 7955 else if j < 129 then if 122 >= j then L = j + 285 end else if 129 == j then W[(732 + 319) - 319] = j + 4063 end end end else if 108 <= j then W[j + 647] = j ~= 129 end end else if 94 < j then if 101 == j then W = {} end else if j <= 94 then L = j - j + 1 end end end end end end end; return gv(W[514][13], ao, ay, o, H, R, aC, W[514][6], W[514][10], N, b, I, ax, W[514][1], W[514][7], W[514][19], q, n, C, W[514][8], B, W[514][15], W[514][5], M, W[514][12], ...) end; W[514][10][1] = (if W[101] == 256603 then S[1] else W); i[1] = function(...) local hV = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c for aA = 953, 919, -2 do if not (aA >= 935) then if not (aA > 929) then if not (aA >= 923) then if 919 < aA then if aA ~= 922 then Z = Y end else if not (aA > 919) then return Z(...) end end else if 927 >= aA then if 925 > aA then if aA ~= 924 then Y = function(...) local m = bit32.bxor; local fX, eu, eh, ew, fn local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil W[397] = {}; for ak = 1, 7 do W[397][ak] = {} end; local ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co, cP, db, ap, cf, dd, al, dZ, eA, dy, dL, ex, ey, el, em, aG, gS = ... Z = dL; e = ex; o = ey; W[397][2][1] = el; K = em; W[397][3][1] = aG; U = gS; local v, w = (if W[81] ~= 268703 then 1051891 else 0x662c9ef1), 0x381a4ae7 while true do local J = m(v, w); local x = J // 1024; local h = J % 1024; local s = (x + 385022) % 19; if s == 11 then if 189207 == x then if 7 < h and not (h >= 9) then if cJ == nil then q = ''; c = (205460653 - J); e = {103, (1 + 16) - 16, 0, 105, 202, 139, 150, 156}; Z = {(193748015 - J), (194143333 - J), (193747979 - J), (195371155 - J), (193748039 - J), (J - 193747775), (193795327 - J)} end; do local P; i = V; V = d; d = Z; P = l; l = g; g = P; P = H; H = q; q = P; P = W[397][5][1]; W[397][5][1] = Y; Y = P end; v = m(v, 4) elseif 12 == h then if cJ == nil then H = af(c, e, d); cJ = H end; do local P; P = V; V = R; R = P; P = I; I = H; H = P; P = W[397][5][1]; W[397][5][1] = B; B = P end; v = m(1722198021, v) end elseif 698445 == x then if h == 30 then W[991] = W[81] + 533; W[397][1][1] = ac[1]; M = (if W[81] ~= 268703 then W[401] else dw); do local P; Z = K; b = p; P = t; t = R; R = P; P = X; X = u; u = P; P = z; z = c; c = P end; v = m(27, v) elseif not (6 <= h or 4 >= h) then i = W[397][1][1][M]; t = not i; O = not t; if not O then g, W[397][7][1], t, p = W[397][7][1], t, g, o; w = m(w, 0xa) else T, z, W[397][6][1], H, i, o, R, t, p, K, n, c, M, g = H, R, W[397][7][1], t, M, Z, z, g, o, i, c, n, k, W[397][6][1]; w = m(0x3a359407, w) end elseif 15 == h then M = (if not W[103] then not W[103] else W[418]); W[397][1][1] = M; i = (if not W[103] then ac[1] else W[427]); W[397][7][1] = dw; i[W[397][7][1]] = W[397][1][1]; W[397][1][1] = (if not W[103] then W[413] else W[454]); W[397][1][1] = (if W[81] == 268703 then cf[1] else W[449]); Y = cR; M = Y; z, K, o, R, n, c = R, M, Z, z, c, n; v = m(0x13, v) elseif h == 28 then W[924] = W[81] + 107; i = ca; W[397][7][1] = (if W[4] then W[397][1][1] else W[417])(K, H, C, z, W[397][2][1], i); do local P; T = H; H = W[397][7][1]; P = W[397][6][1]; W[397][6][1] = g; g = P end; v = m(709979142, v) end elseif x > 609007 and 685958 > x then if not (8 ~= h) then c = e; local he, hC = d, c; g = he[hC]; H = not g; e = H; u = e; do local P; K = O; P = q; q = t; t = P; P = u; u = M; M = P end; v = m(3, v) elseif not (11 ~= h) then N = M; local dj = M; Y, I, q, i, g, R, M, p, W[397][4][1] = (if dj then Y else W[397][4][1]), (if dj then M else M), (if dj then g else g), (if dj then R else R), (if dj then q else q), (if dj then i else i), (if dj then I else I), (if dj then U else U), (if dj then W[397][4][1] else Y); w = m((if dj then 0x4 else 0x12), w) elseif not (h ~= 15) then K = (if W[81] == 268703 then W[435] else W[414]); K = (if W[81] == 268703 then cI else W[430]); t = d[(if W[4] then K else W[402])]; C = (if t then not W[4] else W[4]); e = (if W[4] then C else W[444]); N = e; Y, W[397][4][1] = W[397][4][1], Y; w = m(w, 22) elseif not (h <= 24 or h >= 26) then e = N; y = e; B = (if N then not W[4] else W[81] == 268703); local gM = B; if gM then O, V, b, k, e = Y, e, W[397][6][1], N, V else W[397][4][1], b, V, k, Y, O = Y, t, e, N, V, W[397][4][1] end; w = m((if gM then 9 else 0x7c01e01b), w) elseif 16 == h then while W[103] do W[1054] = W[81] end; l, W[397][6][1], b, U, O, t, W[397][4][1], Y, S, B, W[397][5][1] = S, O, t, g, B, W[397][5][1], b, e, l, W[397][4][1], M; w = m(w, 0x69d6f40b) end elseif not (1161342 ~= x) then if not (22 ~= h) then do local P; W[397][7][1] = u; C = b; P = z; z = H; H = P end; v = m(v, 0x29434c09) end end elseif s == 4 then if not (x ~= 602507) then if not (12 ~= h) then if bv == nil then o = ah(Y, n, u); bv = o end; u, O, k, z, p, g, e = e, z, g, O, I, k, u; v = m(v, 0x4) elseif 8 == h then if fn == nil then Y = (622971818 - J); e = {3, (58 - 8) + 8, 221, 145, (37 + 30) - 30, (81 - 11) + 11, 241, (176 - 24) + 24, 195, (198 + 12) - 12, 118, 164, 69, 123, 17, 25, (130 - 28) + 28}; o = ''; n = {(616967319 - J), (619059901 - J), (616967357 - J), (J - 613353709), (J - 616967055), (J - 616966955), (J - 616926595)} end; z, g, c, W[397][5][1] = c, W[397][5][1], z, g; v = m(v, 28) elseif not (h <= 19) and h < 21 then if fn == nil then o = af(Y, e, n); fn = o end; W[397][5][1], S, y, K, q, I, W[397][6][1] = W[397][6][1], K, q, S, y, g, W[397][5][1]; w = m(11, w) elseif h == 31 then if aU == nil then Y = (628147540 - J); n = {(J - 616967194), (J - 616967146), (619250712 - J), (J - 616907520), (618770328 - J), (J - 616967162), (616967222 - J)}; o = ''; e = {159} end; B, M, e, N, H = N, H, B, e, b; v = m(v, 1740449797) end elseif not (x <= 988633 or x >= 1105219) then if not (h ~= 23) then if bK == nil then o = ae(c, n, Z); bK = o end; do local P; b = W[397][7][1]; W[397][4][1] = B; B = d; Y = i; P = k; k = I; I = P; P = q; q = o; o = P end; w = m(12, w) elseif h == 27 then if dr == nil then Z = {(J - 1131208690), (J - 1131208656), (1133853464 - J), (J - 1131158454), (1133570172 - J), (J - 1131208694), (1131208904 - J)}; q = ''; n = {31, 237, 37, 219, 6, 195, 240, 26, (151 - 17) + 17}; c = (J - 1131191688) end; p, X, W[397][4][1] = W[397][4][1], p, X; w = m(9, w) elseif h > 17 and h < 19 then if dr == nil then q = ad(Z, n, c); dr = q end; do local P; W[397][7][1] = l; P = N; N = t; t = P; P = e; e = n; n = P end; v = m(v, 31) elseif not (h ~= 13) then if ca == nil then c = (J - 1120641785); e = {(117 + 1) - 1, 162, 107, 139, (107 + 26) - 26, 153, 178}; Z = {(1131208874 - J), (1131208742 - J), (J - 1130327510), (J - 1131198192), (1132456570 - J), (J - 1131208522), (J - 1131208528)}; q = '' end; do local P; d = o; o = O; O = b; P = y; y = p; p = P end; v, w = m(w, 0x11), v elseif h == 28 then if ca == nil then q = ad(Z, e, c); ca = q end; do local P; T = N; l = z; P = U; U = S; S = P; P = k; k = H; H = P end; v, w = w, m(0x48e0bc14, v) end elseif not (335842 ~= x) then if h == 20 then W[954] = W[81] + 154; if dK == nil then z = {(343902425 - J), (347730109 - J), (J - 343902075), (344571307 - J), (343902361 - J), (343902327 - J), (J - 343892629)}; b = (359369485 - J); C = ''; S = {199, 44, 101, 80, 65, 50, 203, 205, 189, 23, 120, 141, 242, 2, 122, 194, 174} end; do local P; W[397][6][1] = q; q = p; e = U; U = W[397][7][1]; P = u; u = K; K = P end; w = m(w, 454988827) end end elseif s == 7 then if not (1692407 ~= x) then if not (h ~= 30) then if bV == nil then k = ah(b, z, d); bV = k end; do local P; n = l; P = B; B = b; b = P end; w = m(10, w) elseif not (20 ~= h) then if cR == nil then z = {(J - 1730785771), (J - 1733024581), (J - 1733024767), (1734732065 - J), (1733025041 - J), (1733041067 - J), (1733024871 - J)}; d = {210, (13 + 2) - 2}; k = ''; B = (1746831399 - J) end; do local P; N = W[397][4][1]; W[397][4][1] = U; P = K; K = g; g = P; P = b; b = i; i = P end; w = m(w, 0x4bf70805) end end elseif s == 9 then if 1363082 == x then if not (17 ~= h) then if eh == nil then o = ''; t = {(J - 1395795818), (1396402226 - J), (J - 1395795828), (J - 1393175006), (1395796010 - J), (1395796094 - J), (1395840704 - J)}; u = {231, 159, 79, 230, (143 + 13) - 13, (47 - 8) + 8, 130, 114, (106 + 19) - 19, 148, (59 - 26) + 26, 25, 191, 84, (15 + 17) - 17, 21, 47, 99, 202, 85, (195 - 6) + 6, (197 - 3) + 3, 9, (131 - 2) + 2, 142, (56 + 4) - 4, 33, 214, (215 - 3) + 3, (253 + 21) - 21, 199, 65, 57, 140, (44 + 13) - 13, (243 + 1) - 1, 175, (194 + 10) - 10, (22 + 31) - 31, (63 - 11) + 11, 11, 44, 99, 158, 50, 188, (117 + 12) - 12}; W[397][7][1] = (1400329196 - J) end; do local P; V = R; P = d; d = S; S = P; P = n; n = t; t = y; y = P end; w = m(0x4c18301c, w) elseif h > 12 and h < 14 then if eh == nil then o = af(W[397][7][1], u, n); eh = o end; do local P; P = Y; Y = W[397][7][1]; W[397][7][1] = z; z = P; P = U; U = Z; Z = P end; w = m(14, w) elseif not (3 ~= h) then if bv == nil then Y = (J - 1381206530); n = {(J - 1395795890), (J - 1394335292), (J - 1395751662), (J - 1395795930), (1395796006 - J), (1396382532 - J), (J - 1395795752)}; u = {(44 + 3) - 3, 206, 221, 102, 102, 8, 0, 231}; o = '' end; do local P; W[397][4][1] = i; P = B; B = K; K = P; P = W[397][5][1]; W[397][5][1] = c; c = P; P = X; X = O; O = P end; v, w = m(w, 2012480527), v end end elseif s == 14 then if not (1777344 ~= x) then if not (31 ~= h) then Y = not W[103]; U = Y; W[397][1][1] = U; X = ac[1]; u, g, l = l, d, u; v = m(0xc, v) elseif not (19 ~= h) then Y = bv; V = (if W[81] == 268703 then Y else W); R = V; X[R] = (if not W[103] then W[397][1][1] else W[431]); W[397][1][1] = (if W[103] then W[459] else cf[1]); U = dV; X = ca; R = W[397][1][1](U, Z, u, g, W[397][2][1], X); W[397][1][1] = W[69][aN]; Y = bR; V = Y; U = V; X = (if not W[4] then W[455] else W[397][1][1])[(if not W[103] then U else W[402])]; R = (if not W[4] then W[429] else W[403]); R = (if not W[4] then W[452] else dx); p = l[R]; local gr = (if W[4] then X else W[401]); W[397][4][1] = gr(p); t, N, X, i, I = g, I, i, X, N; v = m(v, 0x19) elseif not (h <= 9 or h >= 11) then W[397][1][1] = not W[103]; O = not W[397][1][1]; local cH = O; u, Z, H, I, C, k, U, d, g, M, z, W[397][5][1] = (if cH then W[397][5][1] else C), (if cH then I else Z), (if cH then Z else H), (if cH then H else I), (if cH then u else u), (if cH then z else k), (if cH then M else U), (if cH then b else d), (if cH then T else T), (if cH then U else M), (if cH then k else z), (if cH then C else W[397][5][1]); w = m((if cH then 0x82fbc0b else 0x13), w) elseif 25 == h then W[397][1][1] = W[69][bW]; U = bV; i = W[397][1][1][U]; R = (if W[103] then W[403] else i)(); I, d, M, U, z, Z, k = Z, b, U, M, k, I, z; w = m(w, 8) elseif not (h <= 16 or h >= 18) then Z, u, b, U, T, C, M, k, I, z = I, C, d, M, g, u, U, z, Z, k; v = m(v, 0x1b) end elseif 204866 == x then if not (h ~= 30) then if bq == nil then M = ''; T = {(182 - 26) + 26}; V = (J - 197435063); Y = {(209782889 - J), (212612753 - J), (209815087 - J), (J - 209782697), (J - 209782711), (211549859 - J), (209782995 - J)} end; M, t, H, o = o, H, t, M; w = m(w, 31349778) end elseif not (x ~= 1353758) then if h == 17 then if not H then do local P; d = K; z = W[397][4][1]; W[397][4][1] = R; W[397][6][1] = y; i = W[397][7][1]; y = l; P = S; S = V; V = P; P = c; c = q; q = P; P = M; M = e; e = P; P = C; C = T; T = u; u = P end; w = m(29, w) else do local P; z = W[397][4][1]; i = W[397][7][1]; P = y; y = l; l = P; P = V; V = S; S = P; P = q; q = c; c = P end; v = m(5, v) end elseif 21 > h and not (h <= 19) then do local P; d = K; K = T; T = u; W[397][6][1] = l; l = g; W[397][4][1] = R; P = p; p = y; y = P; P = M; M = e; e = P end; w = m(w, 0x1a) elseif 12 == h then repeat do local P; K = e; e = z; l = g; g = u; W[397][7][1] = k; k = B; z = y; y = p; p = H; H = C; C = b; P = W[397][5][1]; W[397][5][1] = Y; Y = P; P = X; X = Z; Z = P end; v = m(v, 1023593491) until W[4] elseif 14 == h then if W[81] == 268703 then o = {}; W[397][6][1] = aU; H = (if W[81] ~= 268703 then 8270865 else 2); o[W[397][6][1]] = H; V = aL; W[397][6][1] = V; (if W[81] ~= 268703 then W[406] else o)[(if W[4] then W[397][6][1] else W)] = X; W[397][6][1] = bq; local hl, jG, ii = o, W[397][6][1], W[397][2][1]; hl[jG] = ii; V = bf; M = V; W[397][6][1] = M; H = 504; o[W[397][6][1]] = (if not W[4] then W[398] else H); W[397][6][1] = bd; H = {}; U = aU; z = false; H[U] = z; u, Z, z, K, k, g, X = k, X, K, z, B, C, Z; v = m(0x14, v) else W[947] = W[81] end elseif not (h ~= 26) then repeat U = aL; K = fn; (if W[81] == 268703 then H else W[398])[(if W[81] ~= 268703 then W[441] else U)] = K; (if W[81] ~= 268703 then W[446] else o)[(if not W[4] then W[403] else W[397][6][1])] = H; return o until W[4] end elseif 785240 == x then if not (19 <= h or 17 >= h) then if bK == nil then Z = {(J - 803098519), (J - 804085531), (J - 804085531), (807474603 - J), (804086001 - J), (804092475 - J), (804085999 - J)}; T = {61, 62, 179, 176, 170, 198}; c = (806755007 - J); o = '' end; u, q, e, X, n = e, X, u, q, T; v = m(v, 1820426245) end end elseif s == 10 then if 1545065 == x then if not (h ~= 1) then if br == nil then H = ''; c = {(1582146618 - J), (J - 1582146362), (J - 1581482412), (1582166968 - J), (1584671278 - J), (1582146744 - J), (1582146592 - J)}; Y = (1587510366 - J); V = {233, 215, 217} end; R, C, N, c, S = C, R, c, N, Z; v = m(31, v) elseif 30 == h then if W[81] == 268703 then if br == nil then H = ad(N, V, Y); br = H end; do local P; Z = g; g = O; O = N; P = H; H = S; S = P; P = X; X = C; C = P end; v = m(v, 0xb) else W[1038] = W[81] end elseif not (21 ~= h) then if bd == nil then O = {(J - 1582146504), (1583599866 - J), (J - 1582146486), (J - 1579439036), (J - 1582146382), (J - 1582146530), (1582168558 - J)}; Y = (J - 1567865475); V = {74}; S = '' end; o, p, S, U, N, c = K, U, T, p, c, S; w = m(w, 0xf) elseif not (27 <= h or 25 >= h) then if bd == nil then c = af(Y, V, O); bd = c end; do local P; K = X; e = i; P = H; H = W[397][4][1]; W[397][4][1] = P end; v = m(0x6cea0c07, v) end elseif 274022 == x then if not (7 ~= h) then if not t then t, C, U, g, X, V = U, H, t, u, R, C; w = m(1126728718, w) else do local P; V = C; g = u; X = R end; v, w = m(w, 1126728732), v end end elseif not (x ~= 219093) then if 12 == h then if bq == nil then o = ah(V, Y, T); bq = o end; S, W[397][7][1], l, V, B = W[397][7][1], u, p, B, V; v = m(355755028, v) end end elseif s == 16 then if not (1105601 ~= x) then if 26 == h then W[1002] = W[81] + 672; if aU == nil then o = ad(n, N, Y); aU = o end; T, W[397][5][1], n, o, Z, N = W[397][5][1], T, Z, N, n, o; v = m(v, 12) elseif not (23 <= h or 21 >= h) then if dw == nil then o = {106, 230, 92, 158, (58 - 3) + 3, 141, 196, 107}; N = ''; Y = (1146900213 - J); Z = {(J - 1129659651), (1132135651 - J), (J - 1132135383), (1135119799 - J), (J - 1132135375), (J - 1132120349), (1132135657 - J)} end; c, g, T, R, t, Z = T, U, c, M, Z, t; w = m(w, 16) elseif not (h ~= 6) then if dw == nil then N = ae(Y, o, t); dw = N end; y, M, i, S, C, u, b, k, c = c, u, W[397][5][1], C, S, y, k, e, t; v = m(0x19, v) elseif not (453 <= h or 30 >= h) then while W[103] do W[1090] = W[81] end; if dC == nil then N = ''; o = {223, 39, 32, 39}; Y = (J - 1127160388); c = {(J - 1132135432), (1133659296 - J), (J - 1132135420), (1132981520 - J), (J - 1132135238), (1132135700 - J), (1132155988 - J)} end; I, R, V, W[397][7][1] = V, W[397][7][1], I, R; w = m(w, 0x6eff2c1b) end elseif x < 846302 and x > 836667 then if 13 < h and 15 > h then if fX == nil then b = (J - 857864223); C = ''; S = {130, 73, 169, 168, (88 + 30) - 30, 47, 68, (100 + 3) - 3, (176 - 6) + 6, 8, 182, (180 - 18) + 18, (134 - 7) + 7, 5, 216, 59, 171, 153, 188, (45 + 13) - 13, 31, 181, 253, 125, 206, 177, 63, (181 + 7) - 7, 216, 130, 126, (119 + 24) - 24, 137, 182, 52, 27, (30 - 27) + 27, (177 - 25) + 25, 95, 229, (211 + 12) - 12, (101 - 9) + 9, 247, (32 - 30) + 30, 223, 35, 24, 98, 218, 52, 174, (134 + 12) - 12, 47, 101, 240, 233, (210 - 17) + 17, 203, 71, (79 - 18) + 18, (183 + 13) - 13, 192, 14}; z = {(J - 864615207), (864615643 - J), (J - 861792911), (864676597 - J), (865675755 - J), (J - 864615235), (864615447 - J)} end; do local P; n = k; P = Z; Z = M; M = P; P = i; i = W[397][5][1]; W[397][5][1] = P; P = l; l = S; S = P end; w = m(23, w) elseif not (h >= 26) and 24 < h then if fX == nil then C = ad(z, l, b); fX = C end; do local P; P = d; d = l; l = P; P = S; S = i; i = P end; w = m(w, 2) elseif not (h <= 26 or h >= 28) then while W[103] do W[920] = W[81] end; if bO == nil then d = {27, (92 - 5) + 5, 15, 55, 236, 127, 155, 42, (236 - 23) + 23, (212 - 25) + 25}; z = {(J - 864615204), (J - 864615354), (J - 861466158), (864637596 - J), (867891112 - J), (J - 864615280), (J - 864615250)}; b = (868016585 - J); C = '' end; do local P; k = C; P = n; n = U; U = P end; v = m(v, 0xc) elseif not (h ~= 23) then if bO == nil then k = ad(z, d, b); bO = k end; Z, C, e, T, W[397][6][1], V, B = B, e, W[397][6][1], N, W[397][5][1], T, Z; v = m(26, v) elseif 14 > h and 12 < h then if bV == nil then k = ''; z = {(J - 864615342), (J - 861998462), (864665312 - J), (J - 864615272), (J - 864615294), (868168106 - J), (864615482 - J)}; b = (J - 855927028); d = {54, (192 + 7) - 7, (13 + 25) - 25, 82, (129 - 27) + 27} end; q, Y, c, Z, S, C = S, Z, C, Y, q, n; w = m(w, 1422073875) end elseif 829930 == x then if 29 == h then W[918] = W[81] + 204; if bR == nil then Y = (J - 844354109); c = ''; V = {(191 - 29) + 29, (9 + 16) - 16, 164, 171, 124}; O = {(J - 849848280), (852226854 - J), (849848386 - J), (J - 849769964), (J - 849848220), (J - 849848190), (849876822 - J)} end; do local P; T = o; P = S; S = M; M = P end; w = m(w, 0x12) elseif not (h <= 14) and h < 16 then if bR == nil then c = af(Y, V, O); bR = c end; d, W[397][5][1], R, W[397][4][1], O = R, b, d, O, W[397][4][1]; v = m(v, 0x174701a) end end elseif s == 18 then if x > 354472 and 493514 > x then if not (h <= 23 or h >= 25) then repeat if bf == nil then T = {254}; o = ''; B = (J - 398995441); Y = {(409678097 - J), (410744767 - J), (409706041 - J), (409677961 - J), (J - 409677843), (413102045 - J), (J - 409677765)} end; B, W[397][7][1] = W[397][7][1], B; v = m(v, 1000434705) until W[4] end elseif 290028 == x then if 10 > h and h > 8 then I = B; i = I; V = (if not W[103] then W[458] else W[451]); V = (if not W[103] then not B else W[443]); local gO = V; if gO then Z, q, u, X, p, W[397][5][1], W[397][7][1], I, V, l, o, M = k, l, o, V, I, W[397][7][1], W[397][5][1], S, X, M, u, q else do local P; P = W[397][7][1]; W[397][7][1] = W[397][5][1]; W[397][5][1] = P; P = M; M = q; q = P end end; v, w = w, m(v, (if gO then 8 else 4)) elseif h == 13 then U = dx; W[397][6][1] = d[U]; i = (if W[4] then W[397][6][1] else W[427]); Z, q, u, X, p, I, V, l, o = k, l, o, V, I, S, X, q, u; v = m(v, 0xc) elseif h == 1 then p = i; u = p; if i then S, o, n, z = z, n, o, e; v = m(0x10, v) else do local P; K = c; c = I; S = z; z = e; e = p; I = b; P = n; n = o; o = P; P = B; B = X; X = P; P = t; t = q; q = P; P = M; M = u; u = P end; v = m(v, 0x3461a00a) end elseif not (h ~= 17) then if W[81] == 268703 then V = cJ; p = V; B, e, O, c, X, I = X, p, c, I, B, b; w = m(878813209, w) else W[974] = W[81] end end end elseif s == 1 then if not (x ~= 1500634) then if 4 == h then i = (-922293 + (922294)); local iK, gB, gw = p, u, i; iK[gB] = gw; u = aL; p[u] = d; u = bq; p[u] = W[397][2][1]; W[397][7][1] = (if not W[4] then W else W); W[397][7][1] = (if not W[4] then W[440] else bf); y = (if W[81] ~= 268703 then W[441] else W[397][7][1]); u = y; local gL, gt, gz = p, u, q; gL[gt] = gz; u = bd; p[u] = S; return p elseif 1 == h then do local P; k = g; P = B; B = p; p = P end; w = m(0x1c, w) elseif h == 29 then g, H, Z, i = W[397][5][1], i, z, Z; v, w = w, m(23, v) elseif not (h >= 11) and h > 9 then repeat p = (155014 + (-154614)); y = (if W[81] == 268703 then W[411] else W); y = (if W[103] then W[453] else p); u = (if W[81] ~= 268703 then W[443] else W[399]); u = (if not W[4] then W else y); H = q == u; do local P; Y = b; W[397][5][1] = k; P = O; O = e; e = P; P = p; p = S; S = P end; v = m(v, 0xc) until W[4] elseif not (h ~= 6) then U = (if W[81] ~= 268703 then W else W); U = (if W[81] == 268703 then H else W[400]); g = (if W[4] then W[445] else W[406]); g = (if W[81] ~= 268703 then W[436] else not H); if g then y, W[397][7][1], z, k, S, Z, W[397][5][1], C = W[397][7][1], y, N, W[397][4][1], Z, S, C, W[397][5][1]; v = m(901947406, v) else do local P; k = W[397][4][1]; b = o; K = R; R = p; W[397][4][1] = N; z = u; u = S; p = X; S = Z; P = y; y = W[397][7][1]; W[397][7][1] = P; P = W[397][5][1]; W[397][5][1] = C; C = P end; v = m(v, 0x51d1680c) end end end elseif s == 15 then if 1245497 == x then if not (h ~= 27) then if not y then do local P; N = I; g = T; e = t; t = W[397][6][1]; W[397][6][1] = u; u = W[397][5][1]; W[397][5][1] = C; C = l; l = W[397][7][1]; W[397][7][1] = d; d = b; I = B; B = H; H = Z; M = U; U = o; o = q; P = k; k = z; z = P; P = X; X = i; i = P end; w = m(w, 0x66a5d005) else do local P; e = t; N = n; P = d; d = W[397][6][1]; W[397][6][1] = P end; v = m(v, 7) end elseif 28 == h then U = W[4]; W[397][1][1] = U; X = (if W[81] == 268703 then W[425] else W); X = (if W[4] then ew else W[432]); W[397][6][1][X] = (if W[81] ~= 268703 then W else W[397][1][1]); u, M, W[397][6][1] = W[397][6][1], q, u; w = m(w, 545252355) end elseif x == 266465 then if 9 == h then W[397][5][1] = b[(if W[81] == 268703 then d else W)]; W[397][6][1][B] = (if W[103] then W[411] else W[397][5][1]); B = bd; u = (if not W[4] then W[402] else W); u = (if W[81] == 268703 then cY else W[436]); W[397][6][1][B] = u; local iJ = (if W[4] then X else W[456]); B = iJ(W[397][4][1], W[397][6][1]); q, S = p(O, B, W[397][3][1]); p = W[69][bw]; local jX = p; O = jX(S); W[397][4][1] = bK; N = (if W[4] then W[407] else W[398]); N = (if not W[103] then W[397][4][1] == O else W); local bi = N; o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, O, q, t, k, U, i, d, K, g, R, M, V, N, p, n, W[397][4][1], W[397][5][1], W[397][6][1], W[397][7][1] = (if bi then V else k), (if bi then Y else W[397][7][1]), (if bi then u else b), (if bi then Z else V), (if bi then l else d), (if bi then e else b), (if bi then B else p), (if bi then H else K), (if bi then C else c), (if bi then X else u), (if bi then S else M), (if bi then y else N), (if bi then b else R), (if bi then X else W[397][5][1]), (if bi then O else g), (if bi then q else B), (if bi then t else C), (if bi then k else H), (if bi then U else l), (if bi then i else e), (if bi then d else S), (if bi then K else W[397][6][1]), (if bi then g else W[397][4][1]), (if bi then R else X), (if bi then M else n), (if bi then V else U), (if bi then N else z), (if bi then p else O), (if bi then n else i), (if bi then W[397][4][1] else Y), (if bi then W[397][5][1] else q), (if bi then W[397][6][1] else Z), (if bi then W[397][7][1] else y); v = m((if bi then 6 else 0x1c5ef00c), v) elseif not (16 <= h or 14 >= h) then p = bx[1]; local jP = p; O = jP(q, S); U = (if W[81] ~= 268703 then W[442] else not O); do local P; C = c; c = W[397][5][1]; P = H; H = R; R = P; P = Y; Y = U; U = P end; v = m(0x7f1f141a, v) end end elseif s == 17 then if 510598 == x then if not (17 ~= h) then if eh == nil then o = ''; W[397][7][1] = (527385580 - J); t = {(522852536 - J), (523458610 - J), (J - 522852212), (J - 520231390), (522852394 - J), (522852478 - J), (J - 522807650)}; u = {(231 + 18) - 18, (159 + 5) - 5, 79, (230 + 13) - 13, 143, 47, 130, 114, 106, 148, (59 - 18) + 18, 25, 191, 84, 15, 21, (47 - 3) + 3, 99, (202 - 18) + 18, 85, (195 - 4) + 4, (197 + 1) - 1, 9, 131, 142, 56, 33, 214, 215, 253, 199, 65, 57, 140, 44, 243, (175 + 18) - 18, 194, 22, (63 + 28) - 28, (11 + 13) - 13, 44, 99, 158, 50, 188, 117} end; V, S, y, d, n, t = R, d, n, S, t, y; w = m(w, 28) elseif not (13 ~= h) then if eh == nil then o = af(W[397][7][1], u, n); eh = o end; do local P; P = W[397][7][1]; W[397][7][1] = z; z = Y; Y = P; P = Z; Z = U; U = P end; w = m(w, 1276653582) elseif not (h <= 2 or h >= 4) then if bv == nil then o = ''; Y = (537441796 - J); n = {(J - 522852274), (524313034 - J), (522896664 - J), (J - 522852314), (522852390 - J), (523438916 - J), (J - 522852136)}; u = {44, 206, 221, 102, 102, 8, 0, 231} end; X, c, K, W[397][4][1], W[397][5][1], O, B = O, W[397][5][1], B, i, c, X, K; w = m(w, 1005335567) end elseif x == 552474 then if not (h <= 13 or h >= 15) then W[397][1][1] = dr; T = (if not W[4] then W[445] else W); T = (if W[81] == 268703 then W[397][1][1] ~= b else W[427]); C = (if W[81] == 268703 then not T else W[411]); I = C; o, c, B, g, X, k, t, n, b = b, g, n, c, M, t, Z, B, k; v = m(30, v) elseif not (16 ~= h) then l = I; if not C then l, i, t, R, H, C, B, M, Y, e = i, B, C, V, e, Y, l, K, t, H; w = m(25, w) else do local P; M = K; R = V; P = e; e = H; H = P; P = t; t = C; C = P end; v, w = m(w, 23), v end elseif not (h <= 6 or h >= 8) then k, n, H, l, i, V, U, C, o, B, Y, u = o, u, U, i, B, X, H, Y, k, l, C, n; v = m(v, 8) elseif not (9 ~= h) then do local P; V = X; X = p; P = d; d = U; U = H; H = P; P = k; k = o; o = g; g = P; P = z; z = c; c = P; P = n; n = u; u = P end; v, w = m(0x300bd800, w), v elseif not (16 <= h or 14 >= h) then I = H; B = I; z, d, H, o, c, g, X = c, H, d, g, z, o, p; v = m(0x300bd806, v) end elseif not (15382 ~= x) then if h == 26 then do local P; M = k; P = i; i = K; K = P end; w = m(275052568, w) end end elseif s == 3 then if not (1824548 ~= x) then if 21 == h then if Y then V, W[397][4][1], g, i, l, z, n, W[397][7][1] = z, i, l, W[397][4][1], g, I, W[397][7][1], n; v = m(v, 0x4) else do local P; V = z; t = o; X = i; i = W[397][4][1]; W[397][4][1] = l; l = H; H = g; P = u; u = O; O = P; P = d; d = K; K = P; P = W[397][7][1]; W[397][7][1] = n; n = P end; v = m(19, v) end elseif 18 > h and 16 < h then repeat o, d, W[397][7][1], l, B, X, U, g, V, I, N, W[397][4][1], H, e, u, Z, b, O, p, k, n, t, i = b, V, W[397][4][1], d, p, B, N, Y, K, e, U, g, i, l, O, z, n, u, W[397][7][1], H, k, o, Z; v = m(v, 885782555) until W[4] elseif 6 == h then o, d, V, I, z, e = b, V, d, e, H, I; w = m(w, 0x9) elseif not (15 ~= h) then p = {}; W[397][7][1] = aU; y = W[397][7][1]; u = y; do local P; b = n; P = N; N = U; U = P; P = K; K = l; l = P end; v = m(v, 0x34cbf80b) end elseif not (x ~= 59182) then if not (h ~= 18) then if aL == nil then X = ae(B, U, Z); aL = X end; u, z, V = q, V, z; w = m(w, 14) elseif h == 28 then if aN == nil then U = {110, (30 + 17) - 17, (103 + 26) - 26, 128}; B = (J - 43854553); Z = {(J - 60602233), (J - 60602215), (J - 57387743), (60656097 - J), (61033597 - J), (60602651 - J), (60602475 - J)}; X = '' end; do local P; t = e; e = d; P = i; i = y; y = N; N = P end; v, w = m(31, w), v elseif not (3 ~= h) then if aN == nil then X = ad(Z, U, B); aN = X end; do local P; q = X; k = H; P = g; g = u; u = P end; w = m(w, 0x17) elseif not (20 ~= h) then if dV == nil then U = {87, 152}; Z = {(63143789 - J), (J - 60602373), (J - 60602183), (63309901 - J), (J - 60602347), (60615511 - J), (60602627 - J)}; B = (75965070 - J); q = '' end; n, d, M, C, t, l, k, H = l, O, t, k, M, n, C, o; w = m(0xd, w) elseif h == 25 then if dV == nil then q = ae(B, U, Z); dV = q end; do local P; W[397][5][1] = R; P = C; C = Y; Y = P; P = U; U = K; K = P end; v, w = w, m(0x2224d017, v) end elseif 251975 == x then if 15 == h then if dK == nil then C = af(b, S, z); dK = C end; do local P; p = n; P = d; d = y; y = P end; v = m(v, 0x3ce9e001) end end elseif s == 12 then if 1461391 == x then if not (18 <= h or 16 >= h) then return end elseif 496590 == x then if 11 == h then while W[103] do W[973] = W[81] end; if bw == nil then I = ''; c = (518688839 - J); e = {95, 174, (92 - 1) + 1, 100}; y = {(J - 504718544), (J - 508507950), (J - 508507946), (509250344 - J), (508508222 - J), (J - 508489984), (508508394 - J)} end; W[397][5][1], e, U, q, Y, g, z = U, Y, W[397][5][1], M, g, e, y; v = m(v, 7) elseif 12 == h then if bw == nil then I = ae(c, g, z); bw = I end; do local P; y = W[397][6][1]; S = g; P = B; B = i; i = P end; w = m(0x1a, w) elseif 22 == h then if cL == nil then I = ''; c = (517933364 - J); S = {46, (41 - 18) + 18, (87 + 16) - 16}; z = {(J - 508508051), (511991849 - J), (J - 508452383), (J - 508507951), (J - 508508035), (510057175 - J), (J - 508507975)} end; do local P; g = e; M = V; P = C; C = I; I = P; P = R; R = y; y = P end; w = m(0x6, w) elseif 16 == h then if cL == nil then C = ah(c, z, S); cL = C end; u, p, T, M, b = M, T, p, b, c; v, w = m(w, 170962948), v end end elseif s == 6 then if not (x ~= 1643823) then if not (h ~= 1) then U, W[397][7][1], B, l, o, I, n = o, l, I, W[397][7][1], U, B, Z; v = m(0x4ef5881f, v) end elseif x == 1471740 then if not (h <= 1 or h >= 3) then do local P; U = g; t = W[397][5][1]; W[397][5][1] = M; P = W[397][4][1]; W[397][4][1] = W[397][6][1]; W[397][6][1] = P end; w = m(15, w) elseif not (13 ~= h) then repeat Y = ew; V = Y; t = V; local iq, is = d, t; W[397][7][1] = iq[is]; i = (if W[103] then W else not W[397][7][1]); V = i; l, W[397][4][1], O, d, N, S, B = S, d, B, W[397][4][1], T, l, O; v = m(6, v) until W[4] elseif 11 == h then y = V; do local P; T = N; P = d; d = W[397][4][1]; W[397][4][1] = P end; w = m(366416912, w) end elseif 204730 > x and not (x <= 192766) then if h == 5 then g = (if W[4] then cc[1] else W[428]); local jo = (if W[4] then g else W); y = jo(W[397][1][1], W[397][3][1]); y = W[69][cq]; R = cL; K = y[R]; q = 2; I = q * W[397][1][1]; u = 10; g = K(I, u); W[397][7][1] = g; W[397][1][1] = W[397][7][1]; do local P; P = V; V = T; T = l; l = P end; v, w = m(w, 15), v elseif not (h ~= 10) then do local P; c = Z; Z = W[397][6][1]; C = k; b = u; u = O; O = l; l = U; U = n; n = V; W[397][6][1] = t; t = W[397][5][1]; W[397][5][1] = X; k = o; z = N; N = y; y = H; H = B; B = q; q = W[397][7][1]; W[397][7][1] = Y; Y = M; M = S; S = e; e = W[397][4][1]; W[397][4][1] = g; o = p; p = K; K = d; d = T; T = i end; w = m(0x1c89d41b, w) elseif not (h ~= 17) then e, b, z = b, e, d; v = m(0x1, v) elseif 16 == h then W[397][7][1], X, N = i, N, X; v, w = w, m(0x3, v) elseif not (20 <= h or 18 >= h) then g = 9; y = k >= g; e = y; R = e; if not y then c, W[397][5][1], B, g, R, o, H, C, l, S, M, W[397][7][1], Y = W[397][7][1], B, W[397][5][1], l, H, g, R, Y, o, M, S, z, W[397][6][1]; w = m(0x5ebd0c02, w) else do local P; c = W[397][7][1]; W[397][7][1] = z; P = W[397][5][1]; W[397][5][1] = B; B = P; P = o; o = g; g = P; P = W[397][6][1]; W[397][6][1] = Y; Y = P end; w = m(1020126237, w) end end elseif not (1369159 ~= x) then if not (h ~= 27) then if W[81] == 268703 then R, i, T, C, U, q, O, n, u = I, U, n, H, t, O, q, T, g; v = m(v, 0x4) else W[962] = W[81] end elseif not (h ~= 9) then i, k, N, n, V, T, B, W[397][4][1], W[397][5][1], y, l, b, H, u, q, K, g, O, p, R, Y, X, U, o, I, M, S, t, e, d, Z, W[397][6][1] = o, I, z, t, n, d, C, B, U, N, O, q, y, b, T, l, W[397][4][1], g, e, X, W[397][7][1], W[397][5][1], p, K, V, Y, M, W[397][6][1], S, k, c, Z; w = m(w, 1603037208) elseif not (h ~= 31) then while W[103] do W[1052] = W[81] end; C = co[1]; e = eh; K, H, u = y, u, K; v = m(v, 12) elseif not (h >= 20) and 18 < h then while W[103] do W[981] = W[81] end; W[397][4][1] = bp[1]; N = bO; X = W[397][4][1][N]; p = {}; B = aU; V = (if W[103] then W[414] else aL); local ja, gs = i, V; b = ja[gs]; d = (-579759 + (579760)); local hW, gX = b, d; W[397][5][1] = hW[gX]; p[B] = (if not W[4] then W[449] else W[397][5][1]); B = aL; V = aL; b = i[(if not W[4] then W[419] else V)]; d = (if W[103] then W[457] else W[425]); d = (if W[4] then (155057 + (-155055)) else W[418]); W[397][5][1] = b[(if W[81] ~= 268703 then W[431] else d)]; p[B] = (if not W[4] then W[418] else W[397][5][1]); B = bq; V = aL; e, q, U, g, o, W[397][6][1], p, H = o, U, q, H, e, p, W[397][6][1], S; v = m(v, 28) elseif 15 == h then b = (if W[81] ~= 268703 then W[455] else i)[(if not W[103] then V else W[454])]; d = (-925569 + (925572)); W[397][5][1] = b[(if not W[103] then d else W)]; W[397][6][1][B] = (if W[4] then W[397][5][1] else W[434]); B = bf; V = (if W[81] == 268703 then W else W); V = (if W[81] == 268703 then aL else W[399]); b = (if not W[103] then i else W[404])[(if W[81] == 268703 then V else W[458])]; d = (442189 + (-442185)); do local P; S = u; u = V; y = O; O = o; V = c; P = H; H = R; R = P; P = n; n = Y; Y = P; P = p; p = C; C = P end; w = m(w, 1137874950) end end elseif s == 13 then if 1543605 == x then if h == 22 then while W[103] do W[1065] = W[81] end; W[69] = getfenv(); W[71] = string; W[82] = string.char; do local P; W[397][6][1] = l; W[397][7][1] = i; W[397][5][1] = S; i = p; p = g end; v, w = w, m(18, v) elseif h == 4 then W[165] = W[82](((224 + 256 - 122) - (((224 + 256 - 122)) // 256) * 256), ((236 + 256 - 125) - (((236 + 256 - 125)) // 256) * 256), ((239 + 256 - 125) - (((239 + 256 - 125)) // 256) * 256), ((208 + 256 - 99) - (((208 + 256 - 99)) // 256) * 256), ((139 + 256 - 42) - (((139 + 256 - 42)) // 256) * 256), ((58 + 256 - 198) - (((58 + 256 - 198)) // 256) * 256)); W[146] = W[71][W[165]]; do local P; g = b; P = i; i = y; y = P end; w = m(w, 0x52b7dc1a) end elseif not (x ~= 745738) then if h == 4 then if dC == nil then N = af(Y, o, c); dC = N end; do local P; U = K; e = n; t = o; n = X; X = S; K = z; P = H; H = N; N = P end; v = m(2, v) elseif not (h ~= 6) then if eu == nil then Y = (767601972 - J); H = ''; c = {(763635769 - J), (763733211 - J), (763689165 - J), (J - 763635671), (763635925 - J), (766745611 - J), (J - 763635577)}; t = {192, 192, 226, 129, 173, 57, (115 - 6) + 6, 87, 65, 90, (25 + 29) - 29, 179} end; do local P; z = e; P = u; u = W[397][7][1]; W[397][7][1] = P end; v = m(v, 0x1a) elseif h == 28 then if eu == nil then H = ah(Y, c, t); eu = H end; l, n, t, V = n, l, V, t; v, w = w, m(0x73c98c1d, v) end end elseif s == 8 then if not (1347598 <= x or 1262712 >= x) then if not (8 ~= h) then X = {}; V = aU; U = 1; do local P; p = X; P = I; I = e; e = P end; v = m(0x5, v) elseif 13 == h then p[V] = (if not W[4] then W[437] else U); V = (if not W[4] then W else W); V = (if not W[103] then aL else W[423]); p[V] = d; V = bq; p[V] = W[397][2][1]; V = bf; u = 400; W[397][7][1] = u; U = (if W[81] == 268703 then W[397][7][1] else W); (if W[103] then W else p)[(if W[103] then W[449] else V)] = U; V = bd; U = dK; local jI, iy, jA = p, V, U; jI[iy] = jA; V = bT; U = br; y, V, U, g, X, W[397][6][1] = U, g, y, V, c, i; w = m(0x3, w) elseif not (14 ~= h) then S = (if W[4] then M else W[450])[(if not W[4] then W[449] else y)]; u = 13; W[397][7][1] = u; n = W[397][7][1]; local ig = S; q = ig(M, n); p[g] = (if W[103] then W else q); return p elseif 9 == h then repeat R, S = S, R; v = m(v, 2) until W[4] elseif not (h ~= 11) then do local P; M = C; P = t; t = W[397][5][1]; W[397][5][1] = P; P = d; d = N; N = P end; w = m(1112509454, w) end elseif not (x ~= 1788605) then if not (9 ~= h) then if cY == nil then d = {(1831531636 - J), (1833668006 - J), (J - 1831506602), (J - 1831531366), (1831531596 - J), (1834825306 - J), (1831531762 - J)}; e = {106}; I = ''; c = (J - 1816183839) end; d, W[397][4][1], N, R, y = y, R, O, W[397][4][1], d; w = m(w, 29) elseif not (20 ~= h) then if cY == nil then I = ah(c, y, e); cY = I end; do local P; O = C; P = W[397][7][1]; W[397][7][1] = t; t = P end; w = m(0x5, w) elseif h == 17 then if bW == nil then I = ''; y = {(J - 1830613996), (J - 1831531354), (J - 1831531354), (1835406166 - J), (J - 1831531356), (J - 1831500976), (J - 1831531296)}; e = {218, 95, 188, (228 + 24) - 24, 163, (20 - 6) + 6, 42, 193, 52}; c = (1840832229 - J) end; b, Y, C, t, k, g = u, g, q, k, t, Y; w = m(19, w) elseif h == 2 then W[1015] = W[81] + 604; if bW == nil then I = ae(c, e, y); bW = I end; do local P; Z = S; P = b; b = V; V = P end; v = m(v, 0x7365cc09) end elseif x == 330165 then if not (h ~= 11) then W[397][5][1], O, I, t, Z, W[397][7][1], X, c, n, u, C, T, o, B = W[397][7][1], Z, n, u, K, W[397][5][1], M, T, c, U, o, I, C, X; w = m(0x4d14e81a, w) elseif h == 18 then I, X, B, n, u, l, U = n, u, M, I, X, U, l; v, w = m(w, 0xf), v elseif 30 > h and h > 28 then W[397][6][1] = W[69][bW]; V = bV; B = V; S = B; y = W[397][6][1][(if W[4] then S else W[453])]; local iO = (if W[81] ~= 268703 then W[456] else y); e = iO(); t, X, C, o, B, l = X, B, o, C, l, U; w = m(0x4, w) elseif not (h ~= 25) then W[397][7][1], n, u, H, W[397][5][1], M, T, y, p, o, N, U, I, K, t, C, X = W[397][5][1], I, t, K, W[397][7][1], X, n, u, S, C, p, y, T, H, N, o, B; v = m(2072272906, v) end elseif 287662 == x then if not (29 ~= h) then if bR == nil then Y = (J - 289071677); O = {(J - 294565848), (296944422 - J), (294565954 - J), (294644302 - J), (294566046 - J), (294566076 - J), (294594390 - J)}; V = {191, (9 + 30) - 30, 164, 171, (124 + 30) - 30}; c = '' end; S, T, M = M, o, S; v = m(v, 0x23291012) elseif not (15 ~= h) then if bR == nil then c = af(Y, V, O); bR = c end; do local P; W[397][5][1] = b; P = O; O = W[397][4][1]; W[397][4][1] = P; P = R; R = d; d = P end; v = m(v, 576544794) end elseif not (1829037 ~= x) then if h == 31 then W[397][6][1] = (if W[4] then W else W[429]); W[397][6][1] = (if W[4] then W[69][dC] else W); p = fX; U = W[397][6][1](p); u, W[397][5][1], g, b, o, l = S, l, o, O, g, W[397][5][1]; v, w = w, m(v, 12) elseif h == 19 then W[397][6][1] = true; W[397][5][1] = (if W[103] then W[420] else not W[397][6][1]); if not W[397][5][1] then do local P; S = p; p = N; N = t; P = X; X = y; y = U; U = P; P = H; H = K; K = P; P = W[397][5][1]; W[397][5][1] = W[397][7][1]; W[397][7][1] = P; P = I; I = T; T = P end; w = m(0x7b846001, w) else do local P; S = p; p = N; N = t; P = K; K = H; H = P; P = U; U = y; y = P end; v = m(0x7b846018, v) end end end elseif s == 5 then if not (x ~= 732981) then if 17 == h then if cR == nil then k = ae(B, d, z); cR = k end; l, W[397][4][1], b, U = X, b, W[397][4][1], d; v = m(v, 0x13) elseif h == 2 then if W[81] == 268703 then if bT == nil then k = ''; B = (J - 743557348); z = {(J - 750572321), (753226939 - J), (750579209 - J), (750572591 - J), (750572671 - J), (754361747 - J), (J - 750572419)}; U = {97} end; V, W[397][7][1], d, T, H, p, X = T, t, u, V, p, H, k; w = m(w, 4) else W[1074] = W[81] end elseif not (h ~= 6) then if bT == nil then X = ah(B, z, U); bT = X end; W[397][5][1], N, z, Z = N, W[397][4][1], Z, z; v = m(0xb, v) elseif not (h ~= 13) then if aL == nil then Z = {(J - 746818086), (J - 750572492), (750572752 - J), (751827886 - J), (750572804 - J), (J - 750526248), (J - 750572456)}; U = {55}; B = (J - 746357715); X = '' end; b, W[397][4][1], y, Y, R = R, y, Y, W[397][5][1], b; v = m(v, 790653983) end elseif not (168320 ~= x) then if not (h ~= 8) then b, k, p, Z, H, W[397][4][1], K, V, X, n, M, u, R, o = o, R, X, q, V, z, k, H, u, W[397][6][1], p, Z, M, n; w = m(w, 0x5) elseif not (10 ~= h) then Z, H, V, M, R, o = q, V, H, R, M, n; v = m(v, 0x10) elseif h == 26 then S = (if not W[4] then W[413] else br); W[397][6][1] = M[S]; p = 1; e = (if W[4] then W[412] else W[455]); e = (if not W[103] then 12 else 3534242); local hU = W[397][6][1]; I = hU(M, p, e); l = eu; c = I == l; W[397][7][1] = c; U = (if W[81] ~= 268703 then W else W[397][7][1]); do local P; X = z; n = W[397][6][1]; P = K; K = k; k = P end; v, w = m(w, 23), v elseif not (h ~= 13) then if U then K, q, C, y, I = y, p, I, K, C; v = m(0x4414f805, v) else do local P; W[397][6][1] = i; i = b; q = p; N = M; p = X; X = c; P = g; g = V; V = P; P = C; C = u; u = I; I = e; e = P; P = Z; Z = t; t = P; P = y; y = U; U = K; K = n; n = P; P = S; S = R; R = P end; v = m(v, 1142224902) end end end elseif s == 0 then if 568258 < x and not (x >= 594112) then if h < 10 and 8 < h then if bf == nil then o = ah(W[397][7][1], Y, T); bf = o end; do local P; u = T; P = Y; Y = q; q = P end; w = m(0x17, w) elseif not (h ~= 30) then if ew == nil then W[397][7][1] = (605525418 - J); o = ''; u = {(179 + 21) - 21, 114, 94, 185, 242, 246, 29, (78 + 18) - 18, 212, 82}; q = {(601632467 - J), (600464609 - J), (J - 600464371), (602331307 - J), (600464661 - J), (600506093 - J), (J - 600464305)} end; q, b, t = t, W[397][6][1], q; w = m(w, 2) elseif not (28 ~= h) then if ew == nil then o = ae(W[397][7][1], u, t); ew = o end; do local P; W[397][6][1] = X; X = O; T = V; P = y; y = c; c = P; P = B; B = n; n = P; P = N; N = M; M = P end; v = m(5, v) elseif not (26 <= h or 24 >= h) then if dx == nil then o = ''; W[397][7][1] = (614729162 - J); u = {(112 - 17) + 17, 70, 161, 198, 120, (145 - 15) + 15, 228}; t = {(600464434 - J), (601530422 - J), (J - 600464376), (J - 600120850), (600464656 - J), (J - 600464272), (600507988 - J)} end; do local P; O = g; g = M; P = q; q = i; i = P; P = T; T = K; K = P; P = k; k = b; b = P end; v, w = w, m(v, 6) elseif not (h <= 30 or h >= 801) then if dx == nil then o = af(W[397][7][1], u, t); dx = o end; do local P; P = l; l = S; S = P; P = W[397][6][1]; W[397][6][1] = Z; Z = P; P = X; X = Y; Y = P end; w = m(0x3ce0440e, w) end elseif 1807730 == x then if not (9 <= h or 7 >= h) then do local P; b = o; o = n; n = W[397][6][1]; W[397][4][1] = z; K = k; k = R; R = M; M = p; p = X; X = u; u = Z; Z = q; P = V; V = H; H = P end; w = m(w, 0x6413c805) elseif not (h ~= 10) then Z, H, V, M, R, o = q, V, H, R, M, n; w = m(1679018000, w) elseif not (26 ~= h) then S = br; W[397][6][1] = M[S]; p = 1; e = (if W[81] ~= 268703 then W[397] else W[411]); e = (if W[81] == 268703 then 12 else 3964406); local iA = (if not W[103] then W[397][6][1] else W[437]); I = iA(M, p, e); l = eu; c = (if W[103] then W[412] else W[407]); c = (if not W[4] then W else I == l); W[397][7][1] = (if W[81] ~= 268703 then W[451] else c); U = W[397][7][1]; do local P; X = z; n = W[397][6][1]; P = K; K = k; k = P end; w = m(0x6413c817, w) elseif h == 13 then local bL = U; u, Z, I, S, y, e, X, C, q, t, U, i, K, g, R, V, N, p, n, W[397][6][1] = (if bL then u else I), (if bL then Z else t), (if bL then C else e), (if bL then S else R), (if bL then K else U), (if bL then e else C), (if bL then X else c), (if bL then I else u), (if bL then p else p), (if bL then t else Z), (if bL then U else K), (if bL then i else b), (if bL then y else n), (if bL then g else V), (if bL then R else S), (if bL then V else g), (if bL then N else M), (if bL then p else X), (if bL then n else y), (if bL then W[397][6][1] else i); v, w = m((if bL then 537341957 else 537341958), w), v end elseif 271656 == x then if not (2 ~= h) then Y = (116238 + (-116233)); V = Y; W[397][1][1] = (if W[81] ~= 268703 then W[422] else W); W[397][1][1] = (if W[103] then W[400] else V); i = (if W[103] then W else C == W[397][1][1]); local dp = i; c, I, S, q, t, k, i, M, W[397][6][1] = (if dp then M else M), (if dp then I else W[397][6][1]), (if dp then S else c), (if dp then q else V), (if dp then t else i), (if dp then X else X), (if dp then i else t), (if dp then c else S), (if dp then W[397][6][1] else I); w = m((if dp then 7 else 6), w) elseif not (5 ~= h) then do local P; W[397][7][1] = t; t = i; q = V; P = S; S = M; M = P; P = n; n = W[397][6][1]; W[397][6][1] = I; I = P end; v = m(v, 22) elseif h == 4 then W[397][7][1], k, X, n, V, T, B, W[397][4][1], W[397][5][1], y, l, e, H, u, q, K, g, O, p, Y, N, U, o, I, M, S, t, b, z, Z, W[397][6][1] = T, C, z, U, I, d, H, B, t, N, O, q, y, o, e, l, W[397][4][1], u, b, i, W[397][5][1], p, K, n, Y, M, W[397][6][1], S, k, c, g; v = m(478794775, v) elseif not (20 <= h or 18 >= h) then t = (-572442 + (572443)); W[397][1][1] = t; b, o, Z = o, b, g; w = m(2, w) elseif not (17 ~= h) then repeat Y = true; q = (if W[103] then W else Y); t = q; do local P; P = e; e = o; o = T; T = P; P = C; C = I; I = P end; v = m(2963478, v) until W[4] end elseif not (x ~= 849142) then if not (22 <= h or 20 >= h) then if cq == nil then Y = (J - 861615897); c = ''; W[397][4][1] = {(J - 868820274), (869521660 - J), (J - 869521384), (871048230 - J), (869521568 - J), (J - 869506610), (869521482 - J)}; V = {56, (223 - 11) + 11, 196, 237} end; do local P; X = V; P = n; n = l; l = P end; v, w = m(0x1c, w), v elseif not (9 ~= h) then if cq == nil then c = ae(Y, X, W[397][4][1]); cq = c end; X, i, W[397][5][1], T, o = T, W[397][5][1], M, X, c; v = m(0x19, v) elseif h == 16 then if cI == nil then Y = (J - 863525331); T = {(143 - 5) + 5, 104, 136}; o = ''; W[397][4][1] = {(J - 869521189), (J - 869521323), (870737905 - J), (869530923 - J), (872502077 - J), (869521433 - J), (J - 869521235)} end; W[397][6][1], V, p, M, l, y, q = y, n, l, Z, p, q, W[397][6][1]; v, w = w, m(15, v) elseif not (h ~= 31) then if cI == nil then o = ad(W[397][4][1], T, Y); cI = o end; do local P; Z = W[397][4][1]; c = Y; P = W[397][5][1]; W[397][5][1] = y; y = P end; w = m(w, 0x1c3eb80d) end elseif 797699 < x and 806099 > x then if 14 == h then U = 14; W[397][4][1] = (if k <= U then W[4] else not W[4]); R = (if not W[4] then W[442] else W[397][4][1]); do local P; C = W[397][6][1]; P = H; H = R; R = P; P = M; M = S; S = P; P = l; l = g; g = P end; v = m(0x6270e81f, v) end end end continue end end end else if not (aA > 925) then if 925 >= aA then W[(4 + 31) - 31] = not false end else if 927 >= aA then W[(aA - aA) + 867] = aA + 160 end end end else if aA ~= 930 then W[(aA - aA) + 890] = aA ~= 951 end end end else if not (aA <= 931) then if aA >= 933 then W[(aA - aA) + 635] = aA + 7646 end else if not (aA ~= 931) then W[aA - 828] = false end end end else if not (aA <= 949) then if not (aA > 951) then if aA >= 951 then W = {} end else if not (aA > 953) then L = aA - aA + 1 end end else if aA < 941 then if not (aA <= 935) then if not (aA < 939) then if aA ~= 940 then W[aA - 136] = aA ~= 951 end else W[aA - 856] = 268703 end else if not (aA > 935) then W[aA - 96] = aA + 8404 end end else if not (aA >= 945) then if aA >= 943 then if not (943 ~= aA) then W[aA - 212] = aA + 4954 end else if 941 >= aA then W[(aA - aA) + 795] = aA + 8389 end end else if aA > 945 then if not (aA > 947) then if 947 <= aA then L = aA + 542 end else W[aA - 80] = aA ~= 949 end else if 945 <= aA then ab = aA ~= 953 end end end end end end end end; return hV(W[514][13], ao, ay, o, H, R, S, aC, W[514][6], W[514][10], N, b, I, ax, W[514][1], W[514][7], W[514][19], q, n, C, W[514][8], B, W[514][15], W[514][5], M, W[514][12], ...) end; S[1] = (if not W[120] then W[556] else W); S[1] = (if W[4] then i[1] else W); K[1] = function(...) local ha = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o for aj = 310, 346, 2 do if aj >= 322 then if not (aj <= 334) then if not (aj > 344) then if aj > 342 then if not (aj > 344) then ab = o end else if aj >= 340 then if 342 <= aj then if aj ~= 343 then o = function(...) local m = bit32.bxor; local fB, fE, fH, eT, en, fs, fS local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n = {}, {}, nil, nil, nil, {}, nil, nil, {}, nil, nil, nil, {}, nil, nil, nil, {}, nil, nil, nil, {}, {}, {}, nil, {}, nil, nil, nil, nil, nil, nil, nil W[508] = {}; for ak = 1, 28 do W[508][ak] = {} end; local ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co, cP, db, ap, cf, dd, al, dZ, eA, dy, dL, ex, ey, el, em, aG = ... K[1] = ex; d[1] = ey; e[1] = el; W[508][3][1] = em; c[1] = aG; local v, w = (if W[50] then 3230376657 else 683169), 3566530780 repeat local J = m(v, w); local x = J // 256; local h = J % 256; if 917200 <= x then if 1288046 < x then if 1732139 >= x then if x > 1557458 then if 1700064 < x then if x <= 1710412 then if 2 == h then V, O, C, t, g = C, t, g, O, V; w = m(w, 16) elseif h == 1 then do local P; W[508][27][1] = M; u = N; M = Z; P = n; n = B; B = P; P = g; g = H; H = C; C = P; P = V; V = W[508][25][1]; W[508][25][1] = P; P = O; O = t; t = P end; w = m(0x1c, w) elseif 18 == h then M = 1904; g = M == k; W[508][10][1] = g; T = (if W[117] ~= 405284 then W[559] else W[562]); T = (if W[117] ~= 405284 then W[563] else W[508][10][1]); do local P; W[508][27][1] = M; u = N; M = Z; P = H; H = g; g = P; P = V; V = W[508][25][1]; W[508][25][1] = P; P = n; n = B; B = P end; v = m(0xf, v) elseif not (h ~= 29) then W[1040] = W[117] + 733; if T then l, N, W[508][27][1], T = W[508][27][1], T, l, g; w = m(3, w) else O, t, S, p, u, C, N, W[508][27][1], W[508][25][1], M, X, W[508][28][1], z, T = W[508][25][1], O, C, W[508][27][1], M, S, T, l, t, u, W[508][28][1], z, X, g; v = m(0xa498814, v) end elseif 30 == h then W[508][11][1] = be[1]; M = en; return W[508][11][1](M, d[1], W[508][16][1], K[1], e[1], W[508][3][1], c[1]) end else if x == 1732139 then if h == 23 then if cq == nil then W[508][22][1] = ah(p, W[508][8][1], W[508][28][1]); cq = W[508][22][1] end; N, n, O = n, N, V; w = m(105052938, w) end end end else if x >= 1700064 then if 8 > h and h > 6 then g, M, z, B = B, y, g, z; w = m(w, 0x182a0300) elseif not (5 ~= h) then t, I, W[508][26][1], N, z, O, l, T, k, M, H, X, B, g, Z = N, k, C, g, I, U, W[508][26][1], V, M, B, z, l, O, t, H; v = m(282811415, v) end else if 1615461 >= x then if x ~= 1615462 then if h < 28 and not (h <= 26) then do local P; P = B; B = W[508][27][1]; W[508][27][1] = P; P = W[508][26][1]; W[508][26][1] = l; l = P end; w = m(w, 1) elseif 26 == h then W[508][2][1] = aL; W[508][27][1] = H[(if W[117] ~= 405284 then W[547] else W[508][2][1])]; W[508][26][1] = (if W[508][16][1] ~= W[508][27][1] then not W[150] else not W[50]); S = (if not W[50] then W[561] else W[520]); S = (if not W[50] then W[546] else not W[508][26][1]); N, W[508][26][1], W[508][28][1], C = W[508][26][1], N, C, M; w = m(18, w) elseif h == 8 then repeat W[508][10][1] = (if not W[150] then W else W[561]); W[508][10][1] = (if W[117] == 405284 then S else W[535]); W[508][6][1] = W[508][10][1]; T, U, Z, V, g, W[508][27][1] = V, Z, U, W[508][27][1], l, T; v, w = w, m(v, 11) until W[50] elseif h == 3 then W[508][10][1] = (if W[117] ~= 405284 then W[519] else W[520]); W[508][10][1] = (if not W[50] then W[552] else W[508][6][1]); W[508][15][1] = W[508][10][1]; if not W[508][6][1] then do local P; l = H; H = W[508][27][1]; W[508][27][1] = O; P = W[508][28][1]; W[508][28][1] = I; I = P; P = p; p = g; g = P; P = B; B = C; C = P; P = W[508][26][1]; W[508][26][1] = u; u = P end; w = m(w, 0xf65b709) else do local P; l = H; H = W[508][27][1]; P = p; p = g; g = P end; v = m(v, 0xa) end elseif not (9 ~= h) then W[508][9][1] = bq; U = l[W[508][9][1]]; N = (if U ~= K[1] then not W[150] else not W[50]); B = not N; W[508][10][1] = B; W[508][15][1] = W[508][10][1]; C, W[508][28][1], u, I, W[508][26][1], W[508][27][1], B = B, I, W[508][26][1], W[508][28][1], u, O, C; w = m(0xf65b703, w) end end else if 1662082 < x then if not (x >= 1674792) then if not (x < 1673975) then if x == 1673975 then if 14 == h then Z, W[508][25][1], W[508][27][1], C, z, B, I, u = g, C, u, W[508][25][1], I, W[508][27][1], z, B; v = m(v, 0x14) elseif 12 == h then S = bd; local jz, hN = b[1], S; W[508][15][1] = jz[hN]; W[508][9][1] = (if W[117] == 405284 then aU else W[559]); l = (if W[50] then W[508][15][1] else W[518])[(if W[117] == 405284 then W[508][9][1] else W[553])]; W[508][10][1] = l; t = W[508][10][1]; do local P; P = W[508][27][1]; W[508][27][1] = u; u = B; B = P; P = W[508][25][1]; W[508][25][1] = C; C = P end; v = m(22, v) elseif h < 27 and not (h <= 25) then p = t; N = 5; W[508][11][1] = N; k = d[1] ~= W[508][11][1]; W[508][25][1] = (if not W[50] then W[558] else not k); W[508][18][1] = W[508][25][1]; W[508][13][1] = not W[508][25][1]; if not W[508][13][1] then g, C, B, W[508][28][1], l, Z, t, X, U, z = S, Z, X, l, W[508][27][1], C, z, B, n, t; w = m(w, 13) else do local P; P = z; z = t; t = P; P = Z; Z = C; C = P end; w = m(w, 0x18) end elseif not (h ~= 2) then do local P; g = S; U = n; S = p; W[508][28][1] = l; l = W[508][27][1]; P = O; O = u; u = P; P = X; X = B; B = P end; w = m(370150918, w) elseif not (h ~= 23) then do local P; S = p; W[508][27][1] = M; M = C; P = B; B = k; k = P; P = O; O = u; u = P end; w = m(370150929, w) end end else if h > 15 and not (h >= 17) then W[508][10][1] = W[508][5][1]; W[508][14][1] = W[508][10][1]; if not W[508][5][1] then V, H, z, t, u, W[508][26][1], n, g, B, S = z, t, n, W[508][26][1], S, C, V, B, g, N; w = m(w, 304045068) else H, C, W[508][26][1] = t, W[508][26][1], C; w = m(w, 0x6) end elseif not (22 ~= h) then T = 300; W[508][10][1] = T; do local P; t = C; P = z; z = V; V = P end; w = m(w, 0xa03db18) end end else if not (x < 1674792) then if 23 < h and h < 25 then do local P; y = W[508][28][1]; Z = p; p = g; P = I; I = z; z = P; P = k; k = O; O = P end; w = m(0x4df14, w) end end end else if x >= 1662082 then if not (h ~= 27) then while W[150] do W[970] = W[117] end; W[508][16][1] = bg[1]; R[1] = dJ; W[508][7][1] = (if not W[50] then W[516] else W[508][16][1])[(if W[117] == 405284 then R[1] else W)]; W[508][12][1] = (283444 + (-283443)); o[1] = W[508][7][1] + W[508][12][1]; (if not W[150] then W[508][16][1] else W[516])[(if W[50] then R[1] else W)] = o[1]; R[1] = bg[1]; do local P; P = l; l = V; V = P end; v = m(7, v) elseif 28 == h then W[508][7][1] = dJ; W[508][12][1] = (if W[117] == 405284 then R[1] else W[512])[(if W[117] == 405284 then W[508][7][1] else W)]; W[508][16][1] = W[508][12][1]; W[508][7][1] = (if W[117] ~= 405284 then W else bx[1]); W[508][12][1] = bO; local jp, iE = W[508][7][1], W[508][12][1]; o[1] = jp[iE]; q[1] = {}; do local P; p = u; N = l; P = O; O = V; V = P; P = z; z = H; H = P end; w = m(w, 0xa) elseif h == 22 then while W[150] do W[1089] = W[117] end; i[1] = aU; Y[1] = (if W[50] then (441014 + (-441014)) else W[518]); local jO, hH, iZ = q[1], i[1], Y[1]; jO[hH] = iZ; i[1] = aL; do local P; P = p; p = T; T = P end; v = m(31, v) elseif not (9 ~= h) then local gJ, hg, jR = q[1], i[1], W[508][16][1]; gJ[hg] = jR; i[1] = bq; q[1][i[1]] = K[1]; i[1] = bf; q[1][i[1]] = d[1]; i[1] = bd; q[1][i[1]] = (if W[117] ~= 405284 then W[542] else e[1]); R[1] = o[1](W[508][7][1], q[1]); o[1] = (645558 + (-645557)); q[1] = W[17][bk]; i[1] = bj; Y[1] = q[1][(if W[50] then i[1] else W[518])]; W[508][7][1], W[508][12][1] = o[1], Y[1](); O, n, u, l = g, W[508][26][1], M, O; w = m(0x1c, w) elseif not (h <= 20 or h >= 22) then o[1] = bg[1]; q[1] = (if not W[150] then W[566] else W[543]); q[1] = (if W[117] ~= 405284 then W else bv); i[1] = o[1][(if not W[150] then q[1] else W[564])]; do local P; t = N; P = U; U = p; p = P; P = V; V = n; n = P end; v = m(v, 65925132) end else if not (x > 1615764) then if not (4 ~= h) then W[508][15][1] = fH; k = (if W[508][15][1] ~= Y[1] then not W[150] else not W[50]); W[508][9][1] = not k; W[508][10][1] = (if W[50] then W[508][9][1] else W[511]); y = (if W[50] then W[566] else W[520]); y = (if W[150] then W[522] else W[508][10][1]); p, t, S, l, X = S, X, p, M, V; w = m(529007134, w) end end end end end end end else if x <= 1430102 then if not (x < 1344688) then if 1430102 > x then if not (x <= 1344688) then if not (x <= 1345052) then if x <= 1363193 then if x <= 1363193 then if h < 9 and 7 < h then if cR == nil then u = (362105767 - J); W[508][22][1] = ''; W[508][8][1] = {(J - 348579863), (J - 348977397), (348977565 - J), (349616477 - J), (348977639 - J), (J - 348913037), (348977559 - J)}; O = {76, 236} end; do local P; H = W[508][26][1]; W[508][25][1] = X; P = C; C = Z; Z = P end; v = m(23, v) elseif not (31 ~= h) then if cR == nil then W[508][22][1] = ae(u, O, W[508][8][1]); cR = W[508][22][1] end; do local P; X = l; k = I; P = n; n = C; C = W[508][28][1]; W[508][28][1] = P; P = S; S = M; M = P end; w = m(w, 0x4) elseif not (27 ~= h) then if bZ == nil then W[508][8][1] = {(348977640 - J), (349040240 - J), (348985548 - J), (J - 348977432), (J - 348977396), (349503792 - J), (348977468 - J)}; O = {(137 - 30) + 30, (134 - 13) + 13, 253, 178}; W[508][22][1] = ''; u = (J - 341154237) end; z, p, O, l, n = p, z, n, W[508][28][1], O; w = m(w, 0x1c) elseif not (7 ~= h) then if bZ == nil then W[508][22][1] = ah(u, W[508][8][1], n); bZ = W[508][22][1] end; do local P; W[508][26][1] = k; k = U; P = H; H = C; C = P; P = Z; Z = t; t = P end; w = m(0x12, w) elseif 21 == h then if aU == nil then u = (J - 342936692); W[508][8][1] = {(348977498 - J), (J - 348977278), (J - 346624336), (348992960 - J), (351246626 - J), (348977588 - J), (348977590 - J)}; W[508][22][1] = ''; n = {(195 - 14) + 14} end; I, k, u, N, V, W[508][26][1], l = C, N, W[508][26][1], k, l, u, V; v, w = w, m(v, 0x50d8b12) end end else if x <= 1412401 then if h == 15 then W[508][11][1] = W[17][bw]; u = W[508][11][1](Y[1]); W[508][18][1] = bK; W[508][19][1] = (if W[50] then W[551] else W[519]); W[508][19][1] = (if not W[50] then W[517] else u == W[508][18][1]); W[508][10][1] = W[508][19][1]; k = W[508][10][1]; do local P; W[508][25][1] = H; H = O; P = M; M = S; S = P end; v = m(v, 29) elseif not (18 ~= h) then W[508][13][1] = not k; if not W[508][13][1] then do local P; n = T; P = z; z = u; u = P end; w = m(25, w) else u, W[508][27][1], t, g, W[508][28][1], y, Z, N, C, B, T, U, W[508][25][1], O, M, I, l, n, W[508][26][1], X, p, H = I, p, g, l, k, H, u, W[508][26][1], W[508][27][1], X, N, C, V, z, W[508][28][1], y, M, T, W[508][25][1], B, S, t; v = m(379215119, v) end elseif h < 12 and not (h <= 10) then k = W[17][aV]; W[508][11][1] = function(...) local gF = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B for D = 428, 524, 6 do if 458 < D then if D > 488 then if D >= 524 then if not (D > 524) then return o(...) end else if D >= 500 then if not (D <= 506) then if D <= 512 then if D ~= 513 then aM = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S = {}, nil, nil, {}, nil, nil, {}, nil, nil, {}, {} W[553] = {}; for ak = 1, 2 do W[553][ak] = {} end; local k, U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co, cP, db, ap = ... local y, O = 0x67dfe509, 0x349b4119 while true do local J = m(y, O); local x = J // 1024; local h = J % 1024; local s = (x + 222476) % 19; if s == 1 then if not (1282196 <= x or 1279473 >= x) then if h == 22 then if cz == nil then S[1] = {(76 - 28) + 28, 121, 180, 191, 201, 24, (198 - 24) + 24, 45, (41 - 25) + 25, 52}; Z[1] = (1319747220 - J); Y = ''; H = {(1310766179 - J), (1310766117 - J), (1314004039 - J), (J - 1310717977), (1313782323 - J), (1310766285 - J), (1310766337 - J)} end; B[1], l, S[1], o[1] = o[1], S[1], l, B[1]; O = m(O, 0x8) elseif 593 > h and not (h <= 27) then if cz == nil then Y = ad(H, l, Z[1]); cz = Y end; Y, H, c, B[1] = B[1], c, H, Y; O = m(0x5, O) elseif not (h >= 29) and h > 26 then u = bb[1]; Y = cz; H = Y; W[553][2][1] = u[H]; I[1] = K[1]; return W[553][2][1](u, I[1]) end end elseif s == 13 then if not (1364265 ~= x) then if 21 > h and not (h <= 0) then W[153] = getfenv(); W[48] = string; W[36] = string.char; do local P; W[553][2][1] = I[1]; P = b; b = l; l = c; c = P end; y = m(y, 0x7) elseif not (h ~= 23) then W[98] = W[36](((82 + 256 - 236) - (((82 + 256 - 236)) // 256) * 256), ((12 + 256 - 157) - (((12 + 256 - 157)) // 256) * 256), ((139 + 256 - 25) - (((139 + 256 - 25)) // 256) * 256), ((156 + 256 - 47) - (((156 + 256 - 47)) // 256) * 256), ((38 + 256 - 197) - (((38 + 256 - 197)) // 256) * 256), ((32 + 256 - 172) - (((32 + 256 - 172)) // 256) * 256)); W[104] = W[48][W[98]]; do local P; I[1] = b; P = c; c = u; u = P end; O = m(493096961, O) end end elseif s == 0 then if not (1296650 ~= x) then if not (h ~= 22) then while W[111] do W[1051] = W[64] end; if cz == nil then Z[1] = (1336750740 - J); Y = ''; H = {(1327769699 - J), (J - 1327769607), (J - 1324531685), (1327817747 - J), (1330785843 - J), (1327769805 - J), (1327769857 - J)}; S[1] = {76, 121, 180, (191 + 25) - 25, 201, 24, 198, (45 + 30) - 30, (41 + 17) - 17, 52} end; do local P; P = l; l = S[1]; S[1] = P; P = o[1]; o[1] = B[1]; B[1] = P end; O = m(17079304, O) elseif not (h ~= 30) then repeat if cz == nil then Y = ad(H, l, Z[1]); cz = Y end; do local P; P = Y; Y = B[1]; B[1] = P; P = c; c = H; H = P end; O = m(O, 17079301) until W[130] elseif not (h ~= 27) then u = bb[1]; Y = cz; H = Y; W[553][2][1] = u[H]; I[1] = K[1]; return W[553][2][1](u, I[1]) end end end end end end else if not (D > 518) then o = aM end end else if not (D <= 500) then if D ~= 507 then W[D + 143] = D + 6539 end else if 500 <= D then W[D - 370] = not false end end end else W[617] = D ~= 524 end end else if D > 464 then if D < 476 then ab = D ~= 452 else if 482 <= D then if D > 482 then if D ~= 489 then W[D - 424] = 458030 end else if D ~= 483 then W[846] = D + 3765 end end else if D == 476 then W[111] = false end end end else if D ~= 465 then W[(D - D) + 867] = D + 3059 end end end else if D <= 428 then if D ~= 429 then L = D - D + 1 end else if 434 < D then if D < 446 then if D == 440 then W = {} end else if not (D < 458) then if D == 458 then W[(D - D) + 855] = D + 8690 end else if 452 > D then W[D + 374] = D + 2996 else L = D + 685 end end end else if D == 434 then L = D - D + 0 end end end end end end; return gF(o, ao, W[508][12], e, Y, ay, aC, ax, K, W[508][7], ba, aa, bm, c, be, R, bp, bx, q, W[508][16], bB, ac, bg, bP, W[508][3], d, bo, cc, co, cP, db, ap, cf, b, dd, al, dZ, eA, i, dy, dL, ...) end; u, X = k(W[508][11][1]); k = u; W[508][13][1] = (if u then W[117] ~= 405284 else W[117] == 405284); local cE = W[508][13][1]; B, I, S, X, O, U, g, V, n, W[508][25][1], W[508][26][1], W[508][27][1] = (if cE then W[508][25][1] else B), (if cE then W[508][26][1] else I), (if cE then I else W[508][26][1]), (if cE then g else X), (if cE then y else y), (if cE then W[508][28][1] else U), (if cE then X else g), (if cE then B else W[508][25][1]), (if cE then W[508][27][1] else n), (if cE then V else V), (if cE then S else S), (if cE then n else W[508][27][1]); w = m((if cE then 6252318 else 0x1c), w) elseif not (h ~= 23) then W[508][11][1] = W[17][bw]; local jv = (if not W[150] then W[508][11][1] else W); z = jv(X); W[508][18][1] = (if not W[150] then bn else W[521]); l = z ~= W[508][18][1]; X, g, U = g, X, W[508][28][1]; v = m(v, 6) elseif 17 == h then W[508][19][1] = (if W[150] then W[513] else W[554]); W[508][19][1] = (if not W[150] then not l else W[543]); k = (if W[50] then W[508][19][1] else W[508]); do local P; P = V; V = B; B = P; P = W[508][27][1]; W[508][27][1] = n; n = P; P = S; S = I; I = P end; v = m(v, 6252292) end end end else if not (x > 1345052) then if not (25 ~= h) then if ds == nil then W[508][8][1] = {(344333406 - J), (J - 342702774), (344349566 - J), (344333432 - J), (344333402 - J), (344596362 - J), (J - 344333178)}; W[508][22][1] = ''; T = {(193 + 31) - 31, 190, (78 - 11) + 11, 233, 109, 126, (116 + 12) - 12, (148 + 15) - 15}; u = (J - 331919836) end; M, X, W[508][26][1] = W[508][27][1], W[508][26][1], T; v, w = w, m(0x10, v) elseif not (9 ~= h) then if ds == nil then W[508][22][1] = ah(u, W[508][8][1], W[508][26][1]); ds = W[508][22][1] end; do local P; P = B; B = V; V = W[508][28][1]; W[508][28][1] = P; P = W[508][26][1]; W[508][26][1] = O; O = P end; w = m(0x18, w) elseif h == 17 then if bq == nil then u = (J - 338787947); W[508][8][1] = {(344333394 - J), (J - 342563924), (344339260 - J), (344333458 - J), (344333504 - J), (344871918 - J), (344333488 - J)}; O = {(188 + 1) - 1}; W[508][22][1] = '' end; do local P; T = l; P = V; V = X; X = P; P = g; g = N; N = W[508][28][1]; W[508][28][1] = P end; v = m(30, v) elseif not (15 ~= h) then if bq == nil then W[508][22][1] = ah(u, W[508][8][1], O); bq = W[508][22][1] end; do local P; P = V; V = y; y = P; P = S; S = T; T = P; P = t; t = p; p = P end; w = m(w, 44062749) end end end else if x ~= 1344689 then if not (h ~= 17) then if by == nil then W[508][22][1] = ad(W[508][8][1], p, M); by = W[508][22][1] end; do local P; P = U; U = V; V = P end; w = m(4, w) elseif not (21 ~= h) then if bw == nil then W[508][22][1] = ''; p = {(123 - 21) + 21, (94 - 13) + 13, (227 - 10) + 10, 173}; M = (J - 332353646); W[508][8][1] = {(344240328 - J), (J - 344239908), (J - 340638848), (344273418 - J), (347078226 - J), (J - 344240016), (J - 344239894)} end; u, W[508][25][1], n, V, z, p = n, V, u, W[508][25][1], p, z; w = m(w, 0x3) elseif 22 == h then if bw == nil then W[508][22][1] = ad(W[508][8][1], z, M); bw = W[508][22][1] end; do local P; P = Z; Z = W[508][25][1]; W[508][25][1] = P; P = X; X = H; H = P end; w = m(0x4, w) elseif not (18 ~= h) then if bd == nil then z = {45}; M = (J - 341830075); W[508][8][1] = {(J - 342624997), (J - 344239893), (344240339 - J), (345799635 - J), (344240363 - J), (344283541 - J), (344240299 - J)}; W[508][22][1] = '' end; do local P; I = y; y = l; P = z; z = O; O = P end; v = m(10, v) elseif 24 == h then if bd == nil then W[508][22][1] = ae(M, O, W[508][8][1]); bd = W[508][22][1] end; do local P; T = z; l = Z; Z = V; P = W[508][26][1]; W[508][26][1] = p; p = P end; w = m(0x1750014, w) end end end else if x <= 1430102 then if h == 21 then W[983] = W[117] + 70; W[508][6][1] = k; W[508][13][1] = not k; if not W[508][13][1] then W[508][27][1], V, Z, H, n, z, T = H, z, n, g, W[508][27][1], V, t; w = m(225719054, w) else V, Z, z, T = z, g, V, t; w = m(w, 0x9) end elseif 28 == h then do local P; g = W[508][26][1]; W[508][26][1] = N; N = l; W[508][28][1] = C; C = M; P = T; T = V; V = B; B = H; H = Z; Z = U; U = n; n = W[508][27][1]; W[508][27][1] = P end; v = m(v, 225719071) end end end else if x >= 1334562 then if not (x < 1334562) then if not (h ~= 21) then W[508][1][1] = nil; H = (if W[117] == 405284 then W else W[568]); H = (if W[50] then dH else W[567]); return W[508][1][1], H elseif h == 1 then do local P; P = T; T = z; z = P end; v, w = w, m(0x1b, v) elseif 27 > h and not (h <= 25) then W[508][17][1] = be[1]; I = fs; return W[508][17][1](I, d[1], W[508][16][1], K[1], e[1], W[508][3][1], c[1]) end end else if not (x ~= 1318738) then if not (14 <= h or 12 >= h) then repeat W[17] = getfenv(); W[91] = string; W[226] = string.char; do local P; W[508][26][1] = B; P = H; H = y; y = P; P = t; t = C; C = P end; v = m(0xc, v) until W[50] elseif not (h <= 0 or h >= 2) then W[68] = W[226](((158 + 256 - 56) - (((158 + 256 - 56)) // 256) * 256), ((145 + 256 - 34) - (((145 + 256 - 34)) // 256) * 256), ((168 + 256 - 54) - (((168 + 256 - 54)) // 256) * 256), ((219 + 256 - 110) - (((219 + 256 - 110)) // 256) * 256), ((149 + 256 - 52) - (((149 + 256 - 52)) // 256) * 256), ((191 + 256 - 75) - (((191 + 256 - 75)) // 256) * 256)); W[145] = W[91][W[68]]; do local P; W[508][28][1] = V; P = C; C = X; X = P; P = T; T = p; p = P; P = l; l = u; u = P end; v = m(0x3, v) elseif not (h >= 3) and 1 < h then if bS == nil then z = (339288144 - J); W[508][8][1] = {(337596951 - J), (338543843 - J), (J - 337596831), (J - 334312055), (J - 337596917), (337596959 - J), (J - 337544131)}; W[508][22][1] = ''; u = {100, (57 - 3) + 3, 119, 133} end; B, l, u, V, W[508][25][1], p = l, I, p, N, n, u; v = m(0x6, v) elseif h == 4 then if bS == nil then W[508][22][1] = af(z, p, W[508][8][1]); bS = W[508][22][1] end; do local P; P = M; M = z; z = P end; v, w = w, m(275836688, v) end end end end else if x <= 1472456 then if x <= 1451588 then if not (x < 1451588) then if x == 1451588 then if 19 > h and 17 < h then if bv == nil then u = (J - 359848207); W[508][22][1] = ''; W[508][8][1] = {(375296581 - J), (371606745 - J), (371606783 - J), (375344743 - J), (371606735 - J), (J - 371541227), (371606785 - J)}; O = {(219 - 28) + 28, 63, 206, 72, 6, (99 + 9) - 9, (52 - 11) + 11, 54} end; do local P; l = S; S = C; C = z; z = k end; w = m(w, 25) elseif 11 == h then if bv == nil then W[508][22][1] = ae(u, O, W[508][8][1]); bv = W[508][22][1] end; do local P; I = C; W[508][27][1] = M; P = p; p = N; N = P; P = S; S = B; B = P; P = W[508][25][1]; W[508][25][1] = T; T = P end; v = m(31, v) elseif not (h <= 19) and h < 21 then if W[117] == 405284 then if fs == nil then W[508][8][1] = {(J - 371606545), (J - 369987883), (371662697 - J), (J - 371606413), (J - 371606541), (372688765 - J), (J - 371606399)}; O = {(47 + 27) - 27, (79 - 26) + 26, 142, 76, 181, 55, 180}; u = (373371501 - J); W[508][22][1] = '' end; do local P; M = W[508][25][1]; P = S; S = N; N = P; P = W[508][28][1]; W[508][28][1] = U; U = I; I = P end; w = m(w, 0x4) else W[1003] = W[117] end elseif not (h ~= 16) then repeat if fs == nil then W[508][22][1] = ah(u, W[508][8][1], O); fs = W[508][22][1] end; do local P; C = y; y = H; n = B end; w = m(0x2eabd18, w) until W[50] end end else if 12 == h then if bn == nil then O = {101, 71, 210, 231, 136}; W[508][22][1] = ''; W[508][8][1] = {(J - 366839435), (J - 368160723), (J - 368160573), (370563241 - J), (J - 368160719), (368221285 - J), (J - 368160543)}; M = (375272141 - J) end; do local P; B = X; P = l; l = W[508][26][1]; W[508][26][1] = P end; v = m(v, 0x16) elseif not (h <= 25) and h < 27 then repeat if bn == nil then W[508][22][1] = ae(M, O, W[508][8][1]); bn = W[508][22][1] end; do local P; P = W[508][28][1]; W[508][28][1] = O; O = P end; w = m(20, w) until W[50] elseif 14 == h then if W[117] == 405284 then if cG == nil then W[508][22][1] = ''; W[508][8][1] = {(368160805 - J), (368886243 - J), (368160863 - J), (371161119 - J), (368160947 - J), (J - 368160729), (368175231 - J)}; W[508][28][1] = {22, 239, (41 - 3) + 3}; M = (379069906 - J) end; do local P; z = T; T = O; O = k; P = l; l = p; p = P end; w = m(w, 0x17a0de11) else W[1071] = W[117] end end end else if 1472456 <= x then if not (x > 1472456) then if h < 22 and not (h <= 20) then S = (if not W[150] then W[524] else W[548]); S = (if W[117] == 405284 then W[117] == 405284 else W[555]); n = S; W[508][2][1] = n; B = bg[1]; W[508][15][1] = ds; B[W[508][15][1]] = (if W[117] ~= 405284 then W[534] else W[508][2][1]); n = W[17][bk]; B = (if W[150] then W[554] else W); B = (if W[117] ~= 405284 then W[516] else bj); W[508][15][1] = n[(if W[117] == 405284 then B else W[521])]; W[508][2][1] = W[508][15][1](); W[508][10][1] = W[508][2][1]; W[508][12][1], n = (if W[117] == 405284 then W[508][10][1] else W), 1; do local P; P = S; S = n; n = P end; v = m(379940619, v) end end else if 19 == h then if W[117] == 405284 then if fS == nil then W[508][8][1] = {(J - 371747960), (374807456 - J), (J - 371747992), (373813622 - J), (J - 371747918), (371748342 - J), (371767208 - J)}; z = (J - 359661486); W[508][22][1] = ''; C = {(33 + 22) - 22} end; do local P; W[508][28][1] = z; W[508][25][1] = V; n = t; P = C; C = Z; Z = P; P = S; S = p; p = P end; v = m(v, 5) else W[1039] = W[117] end elseif not (22 ~= h) then if fS == nil then W[508][22][1] = af(W[508][28][1], Z, W[508][8][1]); fS = W[508][22][1] end; g, B, W[508][26][1], t, u = W[508][26][1], u, g, X, Z; v = m(0x1f, v) elseif 10 > h and h > 8 then if dT == nil then W[508][22][1] = ''; W[508][8][1] = {(J - 367965328), (371748178 - J), (J - 371747978), (375151958 - J), (J - 371747970), (J - 371695806), (371748190 - J)}; W[508][28][1] = (388105145 - J); u = {(136 - 25) + 25, 45, (74 - 15) + 15, 180} end; t, X = N, t; w = m(w, 0x12) elseif h == 27 then if dT == nil then W[508][22][1] = ae(W[508][28][1], u, W[508][8][1]); dT = W[508][22][1] end; y, W[508][26][1] = W[508][26][1], y; w = m(29, w) elseif not (h <= 5 or h >= 7) then if bj == nil then W[508][28][1] = (387019531 - J); W[508][8][1] = {(375727741 - J), (371748255 - J), (371748145 - J), (371992443 - J), (371748253 - J), (371750895 - J), (J - 371748091)}; u = {(163 - 22) + 22, 129, 149, (161 - 28) + 28, (208 - 18) + 18}; W[508][22][1] = '' end; do local P; P = I; I = X; X = B; B = P end; w = m(w, 0x15e4e207) end end end else if not (x < 1557458) then if x <= 1557458 then if 10 == h then B = W[508][15][1]; if not W[508][15][1] then y, W[508][27][1], t, g, W[508][28][1], u, k, C, N, I, X = S, g, X, N, k, C, W[508][28][1], u, I, W[508][27][1], z; w = m(349486601, w) else do local P; y = S; P = z; z = C; C = P end; w = m(w, 26) end elseif not (16 ~= h) then W[508][1][1] = (if W[50] then W[527] else W[540]); W[508][1][1] = (if W[117] ~= 405284 then W[513] else aU); local ir, iT = l, W[508][1][1]; W[508][25][1] = ir[iT]; W[508][17][1] = 1; N = (if W[150] then W[528] else W[508][25][1] ~= W[508][17][1]); X = not N; W[508][10][1] = X; W[508][21][1] = W[508][10][1]; W[508][13][1] = (if X then W[150] else W[50]); if not W[508][13][1] then W[508][27][1], g, u, C, N, t = g, N, z, u, W[508][27][1], C; v, w = m(0x4, w), v else W[508][27][1], t, C, g, u = g, z, u, W[508][27][1], C; w = m(0x16, w) end elseif 6 == h then W[508][23][1] = aU; W[508][24][1] = l[(if W[150] then W[568] else W[508][23][1])]; I = 2; W[508][5][1] = (if not W[50] then W[536] else I); N = (if W[508][5][1] ~= W[508][24][1] then W[50] else not W[50]); W[508][14][1] = (if W[117] == 405284 then W[524] else W[563]); W[508][14][1] = (if not W[50] then W else not N); W[508][10][1] = W[508][14][1]; W[508][21][1] = W[508][10][1]; g, u, N, t = N, t, g, u; v = m(v, 18) elseif h == 20 then W[508][10][1] = W[508][21][1]; B = W[508][10][1]; do local P; P = X; X = t; t = P; P = I; I = N; N = P; P = k; k = W[508][28][1]; W[508][28][1] = P end; w = m(0x14d4be17, w) end end else if not (1507410 ~= x) then if not (h <= 6) and h < 8 then if br == nil then W[508][22][1] = ad(W[508][8][1], W[508][28][1], g); br = W[508][22][1] end; do local P; C = W[508][28][1]; P = u; u = y; y = P; P = g; g = z; z = P end; w = m(19414804, w) end end end end end end else if 1792153 < x then if x >= 1956265 then if h == 31 then do local P; P = B; B = C; C = P end; v = m(2, v) elseif not (h >= 30) and 28 < h then p = W[17][bk]; X = bj; do local P; T = W[508][27][1]; W[508][27][1] = C; P = W[508][28][1]; W[508][28][1] = n; n = P; P = k; k = H; H = P end; w = m(0x13, w) elseif h == 14 then k = p[X]; b[1] = k(); W[508][11][1] = (if W[117] == 405284 then W else W[543]); W[508][11][1] = (if W[117] == 405284 then bg[1] else W[569]); u = bZ; W[508][11][1][u] = b[1]; W[508][26][1], n, z, p, t = U, t, p, z, n; v, w = m(w, 0x1d), v elseif not (h <= 18 or h >= 20) then if W[117] == 405284 then b[1] = nil; z = 200; l = (if z ~= i[1] then W[50] else W[117] ~= 405284); X = (if l then W[117] ~= 405284 else W[117] == 405284); W[508][10][1] = (if W[117] == 405284 then W[522] else W[563]); W[508][10][1] = (if W[117] ~= 405284 then W[534] else X); k = W[508][10][1]; local dk = X; B, H, I, S, y, C, M, p, W[508][25][1] = (if dk then I else I), (if dk then H else O), (if dk then B else B), (if dk then S else M), (if dk then p else p), (if dk then n else n), (if dk then M else S), (if dk then y else y), (if dk then W[508][25][1] else H); w = m((if dk then 0x854981c else 0x8549801), w) else W[935] = W[117] end end else if x == 1846480 then if 30 > h and 28 < h then if aV == nil then W[508][22][1] = ''; W[508][28][1] = {176, 140, 68, 197, 255}; p = (J - 458808916); W[508][8][1] = {(472698914 - J), (476289914 - J), (472699000 - J), (475915200 - J), (472699036 - J), (472699146 - J), (472731850 - J)} end; U, z, M = M, n, U; w = m(0x14, w) elseif not (h <= 8 or h >= 10) then if aV == nil then W[508][22][1] = af(p, W[508][28][1], W[508][8][1]); aV = W[508][22][1] end; W[508][27][1], V, p, g = C, S, g, p; v = m(0x15ce0310, v) end end end else if 1738840 >= x then if 1738840 > x then if not (x > 1732801) then if not (h ~= 19) then H = q[1][I]; W[508][11][1], u = (-668941 + (668942)), (779495 + (-779493)); W[508][18][1] = (if not W[150] then W[554] else W[531]); W[508][18][1] = (if W[50] then -u else W); local iW = (if W[150] then W[570] else H); W[508][19][1] = iW(q[1], W[508][11][1], W[508][18][1]); W[508][6][1] = fB; t = fS; W[508][2][1] = (if W[150] then W[544] else W); W[508][2][1] = (if W[50] then t else W[564]); O = R[1] .. W[508][2][1]; C = W[508][6][1] .. O; W[508][15][1] = W[508][19][1] .. C; i[1], Y[1] = b[1](X, W[508][15][1], W[508][3][1]); b[1] = (if not W[50] then W else bg[1]); X = cw; I = (if not W[150] then b[1] else W)[(if not W[50] then W[510] else X)]; H = (117533 + (-117532)); U, X, W[508][25][1], I, W[508][27][1], T, M = N, I, W[508][27][1], X, T, U, Z; w = m(w, 14) elseif not (h ~= 29) then W[508][11][1] = X - H; local jn, jk, hG = b[1], I, W[508][11][1]; jn[jk] = hG; W[508][13][1] = not i[1]; if W[508][13][1] then T, I = I, T; v = m(v, 0x1b514118) else do local P; N = W[508][25][1]; p = I; I = T; P = k; k = O; O = P end; v = m(v, 0x7a96802) end end end else if 1738840 == x then if not (h ~= 20) then while W[150] do W[1027] = W[117] end; W[508][10][1] = M; u = W[508][10][1]; W[508][13][1] = not M; if not W[508][13][1] then p, t, l, V, y, I, X, W[508][26][1], T, k, N = t, W[508][26][1], N, I, n, l, T, k, W[508][27][1], X, p; w = m(316784413, w) else do local P; V = I; P = p; p = t; t = P; P = l; l = N; N = W[508][27][1]; W[508][27][1] = P end; w = m(w, 0x6) end elseif not (19 <= h or 17 >= h) then W[508][17][1] = 400; p = i[1] == W[508][17][1]; W[508][21][1] = (if W[50] then p else W[522]); if not p then do local P; P = W[508][26][1]; W[508][26][1] = T; T = N; N = t; t = P; P = X; X = k; k = P end; v, w = m(w, 316784392), v else do local P; P = N; N = t; t = P end; v = m(316784415, v) end end end end else if x < 1781666 then if x ~= 1749363 then if 25 == h then Y[1] = not i[1]; W[508][13][1] = (if Y[1] then W[117] ~= 405284 else not W[150]); if W[508][13][1] then do local P; N = T; T = t; t = V; V = W[508][28][1]; P = U; U = O; O = P end; v, w = m(31, w), v else U, t, V, N, S, W[508][26][1], W[508][25][1], y, O, T = O, V, W[508][28][1], W[508][25][1], y, p, T, S, U, t; v = m(v, 0xf) end elseif h == 6 then B, u, I, p, C, W[508][26][1], z, O, H, X, U, t, Z, V, S, W[508][25][1], n, l, y, W[508][28][1], k, W[508][27][1] = U, X, k, t, H, V, u, W[508][25][1], l, I, y, n, p, Z, N, B, S, W[508][27][1], z, O, T, C; v = m(v, 0x159bee0b) elseif h == 22 then W[1082] = W[117] + 199; do local P; g = V; V = W[508][26][1]; P = S; S = X; X = P; P = T; T = Z; Z = P; P = n; n = l; l = P end; w = m(w, 0x1b) elseif not (13 ~= h) then q[1] = dL[1]; o[1] = q[1](); i[1] = bx[1]; Y[1] = (if W[117] ~= 405284 then W[564] else W); Y[1] = (if W[117] ~= 405284 then W[536] else bO); b[1] = i[1][Y[1]]; T = {}; I = aU; H = (if W[117] ~= 405284 then W[515] else ac[1]); do local P; W[508][28][1] = B; P = k; k = g; g = P end; v = m(385801500, v) end end else if not (x <= 1781666) then if 1792153 == x then if not (h ~= 16) then if dU == nil then W[508][27][1] = {116, 170, 45, 203, 206, 247, 153, 6, 7, 99, 147, 42, 153, 222, 27, 127, (156 + 9) - 9, 116, 190, 157, (148 - 13) + 13, (239 + 30) - 30, 183, (224 + 25) - 25, 52, 254, 112, 115, (113 - 12) + 12, 137, 17, (163 - 2) + 2, 2, 174, 177, (113 + 10) - 10, (194 + 3) - 3, 60, 12, 236, 10, 1}; p = (468861395 - J); W[508][8][1] = {(J - 458791155), (458791319 - J), (461438773 - J), (458794617 - J), (461295349 - J), (458791303 - J), (J - 458791033)}; W[508][22][1] = '' end; do local P; V = z; P = W[508][27][1]; W[508][27][1] = C; C = P; P = H; H = l; l = P end; v = m(v, 26) elseif h == 10 then if dU == nil then W[508][22][1] = ad(W[508][8][1], C, p); dU = W[508][22][1] end; do local P; P = l; l = W[508][27][1]; W[508][27][1] = n; n = P end; w = m(21, w) elseif not (31 ~= h) then repeat if fH == nil then W[508][8][1] = {(458791350 - J), (459139088 - J), (458791300 - J), (459834346 - J), (J - 458791038), (J - 458791100), (458852292 - J)}; W[508][22][1] = ''; C = {(35 - 17) + 17, 97, (99 + 28) - 28, 221, 78, (68 - 29) + 29, 86}; p = (463212475 - J) end; W[508][26][1], N, O, z = O, g, W[508][26][1], y; v = m(10, v) until W[50] elseif not (h <= 20 or h >= 22) then if fH == nil then W[508][22][1] = af(p, C, W[508][8][1]); fH = W[508][22][1] end; W[508][27][1], O, I, M, p, W[508][28][1] = I, M, W[508][27][1], O, W[508][28][1], p; v = m(9, v) elseif 29 > h and not (h <= 27) then if bK == nil then W[508][22][1] = ''; W[508][8][1] = {(458791313 - J), (458791339 - J), (458865279 - J), (458795825 - J), (459297445 - J), (J - 458790983), (458791203 - J)}; C = {129, (50 + 25) - 25, (51 - 2) + 2, 173, 189, 152}; W[508][28][1] = (J - 455112215) end; U, C, H, W[508][26][1] = H, W[508][26][1], U, C; w = m(w, 451166980) end end else if 1781666 <= x then if h > 29 and 31 > h then repeat if aL == nil then H = {50}; W[508][22][1] = ''; W[508][8][1] = {(456106703 - J), (458110217 - J), (456117263 - J), (J - 456106339), (456106663 - J), (456498847 - J), (J - 456106285)}; M = (472481811 - J) end; X, O, U, y = y, U, O, X; v, w = m(w, 0x1d), v until W[50] elseif 3 == h then if aL == nil then W[508][22][1] = ah(M, W[508][8][1], H); aL = W[508][22][1] end; u, O, W[508][28][1], U, l, W[508][27][1] = O, u, W[508][27][1], l, U, W[508][28][1]; v, w = m(0xa, w), v elseif not (h ~= 9) then if cw == nil then W[508][8][1] = {(J - 456106268), (458269942 - J), (456106512 - J), (457906376 - J), (456106568 - J), (456106662 - J), (J - 456098714)}; W[508][22][1] = ''; H = {(176 - 3) + 3, 194, 21, 46, 19, 35, 180, 199}; M = (J - 442895113) end; I, M, l, W[508][26][1], W[508][25][1], W[508][28][1], p = V, p, W[508][25][1], W[508][28][1], l, W[508][26][1], M; v, w = m(w, 16), v elseif not (25 ~= h) then W[1043] = W[117] + 430; if cw == nil then W[508][22][1] = af(p, H, W[508][8][1]); cw = W[508][22][1] end; do local P; t = u; P = S; S = B; B = P; P = W[508][27][1]; W[508][27][1] = H; H = P end; v = m(0x773b09, v) end end end end end end end else if 993948 <= x then if 1128017 > x then if 1022713 < x then if x <= 1069252 then if not (20 <= h or 18 >= h) then l, S, u, C, W[508][25][1], M = W[508][25][1], C, M, S, l, u; v = m(v, 0xf) elseif 28 == h then do local P; p = O; O = l; P = W[508][28][1]; W[508][28][1] = z; z = X; X = P end; w = m(21, w) elseif not (h ~= 9) then W[508][18][1] = dy[1]; M = cR; W[508][19][1] = (if not W[150] then W else W); W[508][19][1] = (if not W[150] then M else W[530]); W[508][6][1] = en; return W[508][18][1](W[508][19][1], W[508][6][1], d[1], W[508][16][1], K[1]) elseif h == 3 then B, u, I = u, I, B; v, w = m(28, w), v elseif not (h >= 229) and 30 < h then return b[1] end end else if 1022713 <= x then if h == 4 then W[508][19][1] = bf; W[508][6][1] = (if not W[50] then W[516] else b[1])[(if W[50] then W[508][19][1] else W[513])]; W[508][2][1] = 500; z = (if W[508][6][1] >= W[508][2][1] then not W[150] else not W[50]); W[508][18][1] = z; do local P; W[508][27][1] = M; M = C; P = B; B = k; k = P end; v = m(2, v) elseif 7 > h and h > 5 then g = W[508][18][1]; if W[508][18][1] then do local P; n = W[508][26][1]; P = W[508][27][1]; W[508][27][1] = t; t = P; P = y; y = O; O = P; P = V; V = I; I = P; P = B; B = z; z = P; P = Z; Z = u; u = P end; w = m(w, 13) else Z, O, u, I, V, y = u, y, Z, V, I, O; v = m(v, 31) end elseif h == 25 then W[508][15][1] = 1901; W[508][9][1] = (if W[508][15][1] == S then W[50] else not W[50]); W[508][10][1] = W[508][9][1]; g = W[508][10][1]; do local P; n = W[508][26][1]; P = W[508][27][1]; W[508][27][1] = t; t = P; P = z; z = B; B = P end; v = m(v, 0x12) elseif not (12 <= h or 10 >= h) then W[508][28][1] = g; W[508][13][1] = not g; local cV = W[508][13][1]; Z, S, C, k, g, V, T, z, W[508][25][1], W[508][28][1] = (if cV then W[508][25][1] else W[508][25][1]), (if cV then k else k), (if cV then g else V), (if cV then S else S), (if cV then z else z), (if cV then V else g), (if cV then W[508][28][1] else W[508][28][1]), (if cV then W[508][27][1] else W[508][27][1]), (if cV then Z else Z), (if cV then u else u); v = m(v, (if cV then 360953097 else 360953098)) end else if 993948 >= x then if not (23 ~= h) then W[508][4][1] = (if not W[150] then W[508][1][1] else W[526])(T, W[508][3][1]); W[508][25][1] = W[17][cq]; W[508][17][1] = cL; I = (if W[150] then W[562] else W[508][25][1])[(if not W[50] then W[518] else W[508][17][1])]; W[508][21][1] = 2; W[508][23][1] = W[508][21][1] * W[508][7][1]; t = 8; W[508][24][1] = t; W[508][1][1] = I(W[508][23][1], W[508][24][1]); W[508][10][1] = W[508][1][1]; W[508][7][1] = W[508][10][1]; u, C, V = T, z, u; w = m(w, 6) elseif not (18 <= h or 16 >= h) then do local P; l = H; z = W[508][27][1]; W[508][27][1] = N; N = k; k = I; I = X; X = u; u = M; H = C; T = S; S = n; C = y; y = U; U = W[508][25][1]; W[508][25][1] = O; O = B; B = Z; Z = V; V = t; n = p; p = W[508][28][1]; W[508][28][1] = W[508][26][1] end; v = m(0x16761e04, v) elseif 13 == h then W[508][1][1] = 1; p = (if W[117] == 405284 then W[557] else W[514]); p = (if W[150] then W[554] else (if W[508][1][1] ~= d[1] then W[50] else W[150])); Z = (if p then not W[50] else not W[150]); W[508][13][1] = not Z; local dF = W[508][13][1]; l, H, C, t, U, g, p, W[508][25][1] = (if dF then l else H), (if dF then H else l), (if dF then U else U), (if dF then C else C), (if dF then W[508][25][1] else W[508][25][1]), (if dF then p else p), (if dF then k else k), (if dF then t else t); w = m(w, (if dF then 0x6 else 5)) elseif h == 11 then W[508][25][1], W[508][27][1], p, T, l, M, z, H, B, n, C, W[508][26][1], t = B, t, W[508][26][1], z, H, C, W[508][25][1], Z, n, l, W[508][28][1], p, W[508][27][1]; v = m(460832273, v) elseif 8 == h then do local P; T = W[508][25][1]; M = C; W[508][25][1] = H; H = Z; P = p; p = W[508][26][1]; W[508][26][1] = P; P = n; n = B; B = P end; w = m(460832285, w) end end end end else if 1163634 > x then if not (x < 1128017) then if h == 13 then W[508][1][1] = co[1]; W[508][25][1] = 0.75; W[508][17][1] = W[17][cq]; I = eT; W[508][21][1] = (if not W[50] then W else W[508][17][1])[(if not W[150] then I else W)]; W[508][23][1] = W[508][21][1](); t = 0.5; W[508][24][1] = t; W[508][5][1] = W[508][23][1] * W[508][24][1]; W[508][14][1] = (if not W[150] then W[564] else W[531]); W[508][14][1] = (if W[150] then W[513] else W[508][25][1] + W[508][5][1]); T = W[508][7][1] * W[508][14][1]; do local P; W[508][27][1] = C; P = H; H = O; O = P end; v = m(505203994, v) end end else if not (x < 1226921) then if x >= 1275714 then if x <= 1275714 then if 14 == h then W[508][14][1] = (if W[50] then W else W[553]); W[508][14][1] = (if W[50] then W[508][10][1] else W[516]); do local P; u = S; S = N; P = z; z = n; n = P; P = B; B = g; g = P end; v, w = m(w, 404522770), v end else if x >= 1288046 then if 23 == h then W[944] = W[117] + 487; if eT == nil then W[508][22][1] = ae(W[508][28][1], t, W[508][8][1]); eT = W[508][22][1] end; do local P; P = W[508][25][1]; W[508][25][1] = N; N = P; P = T; T = M; M = P end; w = m(0x1a, w) elseif not (h ~= 13) then if bk == nil then W[508][28][1] = (J - 316353866); W[508][22][1] = ''; t = {9, 143}; W[508][8][1] = {(331713186 - J), (J - 329739778), (J - 329739736), (329808650 - J), (329739952 - J), (329801438 - J), (J - 329739650)} end; do local P; Z = N; g = u; P = H; H = W[508][27][1]; W[508][27][1] = B; B = P; P = l; l = U; U = P end; w = m(0x165e7611, w) end end end else if 1226921 >= x then if not (3 ~= h) then X, W[508][25][1], I, O, M, t, H = W[508][27][1], M, H, t, W[508][25][1], O, X; v, w = w, m(v, 23) elseif not (h <= 4 or h >= 6) then S, X, I, U, W[508][26][1], z, M, H = z, I, U, H, C, M, S, X; w = m(16, w) elseif not (20 ~= h) then repeat W[508][15][1] = (if W[50] then W[537] else W[549]); W[508][15][1] = (if W[50] then dT else W); k = Y[1] ~= W[508][15][1]; W[508][9][1] = not k; W[508][10][1] = (if not W[50] then W[557] else W[508][9][1]); W[508][28][1] = W[508][10][1]; S, I, U, W[508][26][1], z, M = z, U, I, C, M, S; v, w = w, m(1, v) until W[50] elseif not (22 <= h or 20 >= h) then W[953] = W[117] + 647; local di = W[508][28][1]; u, B, y, C, O, g, M, n, W[508][27][1] = (if di then y else y), (if di then B else g), (if di then u else y), (if di then X else X), (if di then M else M), (if di then g else B), (if di then M else u), (if di then O else O), (if di then T else T); w = m((if di then 189286674 else 189286672), w) end end end else if x ~= 1163635 then if h == 7 then if aU == nil then W[508][22][1] = ad(W[508][8][1], n, W[508][26][1]); aU = W[508][22][1] end; do local P; U = X; X = W[508][27][1]; P = n; n = I; I = W[508][26][1]; W[508][26][1] = P end; v = m(v, 0x1d) elseif not (27 <= h or 25 >= h) then repeat if aY == nil then I = (304262473 - J); W[508][8][1] = {(297890581 - J), (297890443 - J), (300215987 - J), (J - 297868321), (298264223 - J), (297890365 - J), (J - 297890173)}; W[508][26][1] = {}; W[508][22][1] = '' end; do local P; W[508][28][1] = W[508][26][1]; P = p; p = S; S = P end; w = m(292875795, w) until W[50] end end end end end else if not (x <= 917200) then if 920194 >= x then if 21 == h then repeat if bf == nil then W[508][22][1] = ad(W[508][8][1], T, M); bf = W[508][22][1] end; W[508][27][1], I, V, p, z = z, W[508][27][1], H, W[508][28][1], I; w = m(28, w) until W[50] elseif 10 > h and h > 8 then if fB == nil then T = {243, 155, 203, 179, (181 + 30) - 30}; W[508][8][1] = {(235569858 - J), (236343614 - J), (235622760 - J), (J - 235569548), (J - 235569532), (236677550 - J), (235569912 - J)}; W[508][22][1] = ''; M = (240369379 - J) end; Z, X, z, u, p = u, Z, p, M, z; w = m(w, 0xeb9861b) end end else if x <= 917200 then if not (h >= 5) and h > 3 then do local P; p = T; X = M; P = n; n = y; y = P end; v = m(0xe798d13, v) end end end end end else if not (x > 470934) then if x < 65194 then if 46492 <= x then if not (x <= 46492) then if not (x < 53927) then if 30 == h then W[508][2][1] = S; W[508][10][1] = W[508][2][1]; W[508][7][1] = (if W[150] then W else W[508][10][1]); u, I, p, C, W[508][26][1], M, O, X, U, t, W[508][25][1], V, S, Z, n, N, W[508][27][1], W[508][28][1], k, y = p, N, k, W[508][27][1], Z, y, U, t, I, n, T, u, W[508][28][1], g, W[508][25][1], l, S, z, O, X; v = m(v, 0xff83b0f) end end else if not (10 <= h or 8 >= h) then if aY == nil then W[508][22][1] = ad(W[508][8][1], W[508][28][1], I); aY = W[508][22][1] end; M, W[508][25][1], S, W[508][26][1], Z = Z, S, W[508][25][1], t, M; v, w = w, m(4, v) elseif not (h ~= 13) then if dJ == nil then I = (J - 2933753); W[508][22][1] = ''; W[508][8][1] = {(11901976 - J), (14997794 - J), (11902114 - J), (J - 10086216), (J - 11901730), (J - 11901802), (11903080 - J)}; W[508][28][1] = {122} end; B, H, y = p, y, H; w = m(21, w) elseif 24 == h then if dJ == nil then W[508][22][1] = af(I, W[508][28][1], W[508][8][1]); dJ = W[508][22][1] end; do local P; C = B; t = T; p = W[508][25][1]; P = Z; Z = U; U = P end; v = m(v, 0xe) elseif not (h <= 21 or h >= 23) then if cq == nil then I = (J + 128419); W[508][28][1] = {27, 64, 94, 136}; W[508][22][1] = ''; W[508][8][1] = {(J - 11901741), (J - 7997225), (11909885 - J), (11902091 - J), (J - 11901777), (12561247 - J), (J - 11901827)} end; B, I, T, p = z, p, O, I; v = m(450606849, v) end end else if 43109 < x then if 45828 <= x then if 18 == h then if fB == nil then W[508][22][1] = ah(u, W[508][8][1], T); fB = W[508][22][1] end; do local P; W[508][28][1] = I; P = p; p = y; y = P end; w = m(30, w) elseif 12 == h then if fE == nil then W[508][22][1] = ''; T = {103, (124 - 29) + 29, 129, 230}; W[508][8][1] = {(12379465 - J), (11732061 - J), (J - 11731779), (12292493 - J), (J - 11731903), (J - 11692661), (J - 11731781)}; u = (25443518 - J) end; t, k, N, g = N, g, t, n; v, w = m(w, 20), v elseif not (25 <= h or 23 >= h) then if fE == nil then W[508][22][1] = ae(u, T, W[508][8][1]); fE = W[508][22][1] end; do local P; H = W[508][27][1]; W[508][27][1] = X; P = t; t = l; l = P end; v = m(v, 339023873) end end else if not (20 ~= h) then W[508][1][1] = W[17][bk]; S = bj; local hq, ij = W[508][1][1], S; W[508][17][1] = hq[ij]; I = W[508][17][1](); W[508][21][1] = I - W[508][12][1]; do local P; g = y; P = l; l = W[508][28][1]; W[508][28][1] = P; P = U; U = u; u = P end; v = m(v, 8) elseif not (h <= 27 or h >= 29) then W[508][23][1] = bg[1]; W[508][24][1] = ds; local kf, hI = W[508][23][1], W[508][24][1]; W[508][5][1] = kf[hI]; k, z, W[508][28][1] = W[508][28][1], u, k; v = m(433912844, v) end end end else if 231261 < x then if 248975 < x then if x >= 470934 then if 470934 <= x then if not (h <= 25 or h >= 27) then W[508][13][1] = not y; local dh = W[508][13][1]; B, S, y, C, M, T, N, n, W[508][27][1] = (if dh then W[508][27][1] else y), (if dh then n else S), (if dh then B else B), (if dh then I else C), (if dh then Z else M), (if dh then y else W[508][27][1]), (if dh then W[508][26][1] else W[508][26][1]), (if dh then S else n), (if dh then T else T); v = m((if dh then 0x502fd1d else 0x11585e0f), v) end end else if 290749 < x then if 391448 >= x then if not (h <= 27 or h >= 29) then if bk == nil then W[508][22][1] = ae(W[508][28][1], t, W[508][8][1]); bk = W[508][22][1] end; W[508][26][1], W[508][27][1], U, y, Z, T, V = W[508][27][1], W[508][25][1], y, U, T, Z, p; v = m(9, v) elseif not (h ~= 21) then if bO == nil then t = {52, 40, (176 - 9) + 9, 185, 72, 178, 195, 68, (62 - 27) + 27, 242}; W[508][28][1] = (J - 84154024); W[508][8][1] = {(J - 100210604), (100210860 - J), (101371752 - J), (J - 100146552), (103752942 - J), (100210730 - J), (100210800 - J)}; W[508][22][1] = '' end; u, z, M, W[508][25][1], W[508][27][1], N = W[508][26][1], M, z, W[508][27][1], T, n; v = m(13, v) elseif not (25 <= h or 23 >= h) then if bO == nil then W[508][22][1] = ad(W[508][8][1], t, W[508][28][1]); bO = W[508][22][1] end; V, W[508][26][1], g, T = g, z, U, V; w = m(0x8, w) elseif not (17 <= h or 15 >= h) then if dr == nil then W[508][22][1] = ''; W[508][28][1] = (112275549 - J); W[508][8][1] = {(J - 100210597), (J - 97875925), (100212585 - J), (J - 100210657), (100210915 - J), (100993689 - J), (J - 100210631)}; t = {72, 250, 223, (71 + 29) - 29, 223, 2, 190, 101, 14} end; H, I = I, H; v = m(v, 149676032) end end else if 290749 == x then if not (h ~= 20) then if by == nil then M = (J - 60069467); W[508][22][1] = ''; W[508][8][1] = {(74432007 - J), (74431833 - J), (75594175 - J), (74493803 - J), (75884253 - J), (J - 74431631), (74431825 - J)}; p = {(116 + 26) - 26, 162, (127 - 24) + 24, 55} end; n, N, W[508][26][1], z = B, T, z, W[508][26][1]; w = m(w, 0x10eb0d05) end end end end else if x ~= 248976 then if not (h >= 2) and 0 < h then if W[117] == 405284 then if bj == nil then W[508][22][1] = ae(W[508][28][1], u, W[508][8][1]); bj = W[508][22][1] end; k, g, u, z, W[508][28][1], n, M = g, k, n, I, M, u, W[508][28][1]; w = m(25, w) else W[945] = W[117] end elseif h == 24 then if cL == nil then n = {226, (102 - 30) + 30, 54}; W[508][8][1] = {(J - 60602557), (63737673 - J), (J - 63737489), (65488825 - J), (63737679 - J), (63772537 - J), (63737681 - J)}; M = (68168174 - J); W[508][22][1] = '' end; do local P; P = T; T = W[508][25][1]; W[508][25][1] = P end; v = m(0x15, v) elseif 12 < h and h < 14 then if cL == nil then W[508][22][1] = ae(M, n, W[508][8][1]); cL = W[508][22][1] end; n, U, l, H, W[508][26][1] = U, H, W[508][26][1], n, l; w = m(w, 16) elseif not (29 ~= h) then repeat if ce == nil then M = (66591512 - J); W[508][8][1] = {(J - 63737418), (66375234 - J), (J - 63737412), (63821954 - J), (J - 63737498), (J - 63737542), (J - 63698570)}; W[508][22][1] = ''; H = {170, (23 + 25) - 25, 29, 255} end; do local P; P = W[508][27][1]; W[508][27][1] = t; t = y; y = P; P = u; u = X; X = P end; v, w = m(31, w), v until W[50] elseif not (h <= 1) and not (h >= 3) then if ce == nil then W[508][22][1] = af(M, H, W[508][8][1]); ce = W[508][22][1] end; do local P; V = n; n = t; P = O; O = X; X = z; z = P; P = W[508][26][1]; W[508][26][1] = W[508][28][1]; W[508][28][1] = P end; v = m(v, 0x18e32d1c) end end end else if x < 113882 then if 65194 < x then if not (74112 ~= x) then if h == 5 then do local P; W[508][26][1] = U; p = z; z = T; T = W[508][27][1]; W[508][27][1] = B; N = W[508][25][1]; B = C; P = n; n = t; t = W[508][28][1]; W[508][28][1] = P; P = k; k = H; H = O; O = P end; w = m(0x1cf82916, w) end end else if not (x > 65194) then if not (h ~= 27) then X = not W[150]; O = X; W[508][9][1] = O; M = (if W[150] then W else W); M = (if not W[50] then W[535] else bg[1]); H = bS; local jf, hZ, jV = M, H, W[508][9][1]; jf[hZ] = jV; W[508][9][1] = 1; W[508][28][1] = (if W[508][9][1] ~= d[1] then not W[150] else W[117] ~= 405284); O = (if W[508][28][1] then W[150] else W[50]); local dg = O; l, H, y, X, t, p, W[508][25][1], W[508][26][1], W[508][28][1] = (if dg then W[508][25][1] else W[508][25][1]), (if dg then H else p), (if dg then W[508][28][1] else W[508][28][1]), (if dg then l else X), (if dg then n else n), (if dg then p else H), (if dg then X else W[508][26][1]), (if dg then W[508][26][1] else l), (if dg then y else y); v = m(v, (if dg then 0xafef005 else 0xafef00e)) end end end else if 173040 < x then if x < 231261 then if not (x < 202604) then if not (3 ~= h) then W[508][13][1] = not B; local dm = W[508][13][1]; u, Z, l, B, y, C, M, T, N = (if dm then y else y), (if dm then k else Z), (if dm then B else B), (if dm then l else l), (if dm then u else u), (if dm then N else N), (if dm then Z else k), (if dm then C else T), (if dm then T else C); w = m(w, (if dm then 8 else 29)) elseif h == 30 then W[508][28][1] = B; W[508][10][1] = W[508][28][1]; b[1] = (if W[117] == 405284 then W[508][10][1] else W[509]); do local P; P = N; N = T; T = P; P = Z; Z = M; M = P end; w = m(21, w) elseif not (11 ~= h) then do local P; O = W[508][26][1]; W[508][26][1] = V; P = U; U = C; C = P; P = Z; Z = N; N = P end; w = m(0x16, w) elseif not (h ~= 29) then W[508][13][1] = not b[1]; if W[508][13][1] then O, Z, k, T, p, B, H, U, W[508][27][1], W[508][25][1], M, X, u, W[508][28][1], y, g, I, n, z, S, V = u, W[508][27][1], g, W[508][28][1], y, Z, N, C, B, T, U, W[508][25][1], O, M, I, l, n, W[508][26][1], X, p, H; v = m(0xa7c1d0a, v) else do local P; P = W[508][27][1]; W[508][27][1] = T; T = P; P = y; y = W[508][26][1]; W[508][26][1] = P; P = X; X = B; B = P end; v = m(v, 17) end elseif not (12 ~= h) then W[508][11][1] = true; W[508][28][1] = W[508][11][1]; Z = bg[1]; W[508][18][1] = ds; Z[W[508][18][1]] = W[508][28][1]; W[508][28][1] = (if W[117] ~= 405284 then W else W[563]); W[508][28][1] = (if W[150] then W else #Y[1]); W[508][11][1] = 65536; Z = W[508][11][1] <= W[508][28][1]; if Z then W[508][28][1], g, U, N = g, W[508][28][1], N, U; v = m(169070096, v) else do local P; z = T; P = g; g = W[508][28][1]; W[508][28][1] = P; P = u; u = N; N = U; U = P end; v = m(v, 169070110) end end end else if not (h ~= 23) then X = (if W[50] then be[1] else W); W[508][27][1] = dr; return X(W[508][27][1], d[1], W[508][16][1], K[1], e[1], W[508][3][1], c[1]) elseif not (h <= 6 or h >= 8) then repeat do local P; M = W[508][26][1]; W[508][26][1] = X; X = W[508][28][1]; W[508][28][1] = k; k = y; y = N; N = V; V = W[508][25][1]; W[508][25][1] = S; S = p; p = n; n = W[508][27][1]; W[508][27][1] = B; B = l; P = C; C = u; u = P; P = H; H = O; O = t; t = U; U = P end; v, w = w, m(v, 212713750) until W[50] end end else if x >= 173040 then if x ~= 173041 then if 17 == h then if W[117] == 405284 then W[508][2][1] = al[1]; n = W[508][2][1](o[1]); y, S, Z, X, W[508][27][1], p, O = p, O, l, W[508][27][1], X, y, S; w = m(w, 0x1d) else W[959] = W[117] end elseif not (h <= 11 or h >= 13) then I, W[508][25][1], g, p = W[508][25][1], I, p, g; w = m(0x19, w) elseif 21 == h then W[508][2][1] = 202; k = W[508][2][1] ~= i[1]; n = not k; W[508][10][1] = n; y = W[508][10][1]; if not n then p, W[508][26][1], t, S, W[508][25][1], l, X = S, t, X, W[508][25][1], p, M, V; w = m(93087247, w) else W[508][26][1], p, W[508][25][1] = t, W[508][25][1], p; w = m(w, 0x1a046411) end end end else if x > 113882 then if 151918 > x then if not (x > 121571) then if not (h >= 8) and not (h <= 6) then V = not W[150]; O = V; W[508][2][1] = O; W[508][28][1] = bg[1]; W[508][15][1] = (if not W[150] then bS else W[522]); (if W[117] == 405284 then W[508][28][1] else W)[(if W[117] ~= 405284 then W else W[508][15][1])] = W[508][2][1]; V = (if not W[150] then W[557] else W[525]); V = (if W[50] then 1 else 6348943); W[508][2][1] = V; k = (if d[1] ~= W[508][2][1] then W[117] == 405284 else W[150]); O = not k; local cB = O; B, H, I, X, C, O, t, k, M, z, N, W[508][26][1] = (if cB then B else C), (if cB then H else B), (if cB then k else k), (if cB then X else U), (if cB then C else H), (if cB then O else W[508][26][1]), (if cB then N else N), (if cB then I else M), (if cB then z else z), (if cB then M else I), (if cB then t else t), (if cB then W[508][26][1] else O); v = m(v, (if cB then 0xb1f0f09 else 150036240)) end else if not (x < 142699) then if 7 == h then W[508][2][1] = 401; S = (if W[508][2][1] == i[1] then W[50] else W[150]); T = S; B, y = y, B; w = m(0x5, w) elseif h == 2 then if S then W[508][28][1], z, V, T, p = T, p, n, W[508][28][1], z; w = m(0x1095c201, w) else W[508][28][1], z, I, W[508][25][1], O, V, T, M, p, t = T, p, W[508][27][1], M, t, n, W[508][28][1], W[508][25][1], z, O; v = m(v, 0x1095c207) end end end end else if not (h ~= 31) then if cG == nil then W[508][22][1] = af(M, W[508][28][1], W[508][8][1]); cG = W[508][22][1] end; N, u = u, N; w = m(w, 21) elseif not (10 ~= h) then if W[117] == 405284 then if en == nil then W[508][28][1] = {21, 42, (80 - 20) + 20, 28, 121, 76, 82, (226 - 21) + 21}; M = (51681248 - J); W[508][22][1] = ''; W[508][8][1] = {(J - 38890803), (42666315 - J), (38891033 - J), (39234597 - J), (J - 38890915), (38891115 - J), (J - 38888203)} end; do local P; P = T; T = W[508][28][1]; W[508][28][1] = P; P = z; z = y; y = P; P = n; n = t; t = P end; w = m(w, 0x1d) else W[936] = W[117] end elseif not (23 ~= h) then if en == nil then W[508][22][1] = af(M, T, W[508][8][1]); en = W[508][22][1] end; do local P; W[508][27][1] = p; P = W[508][26][1]; W[508][26][1] = I; I = P end; v, w = m(0x14, w), v elseif not (4 <= h or 2 >= h) then if bf == nil then W[508][8][1] = {(J - 38890794), (J - 38890866), (42456668 - J), (38906026 - J), (40700144 - J), (J - 38890904), (J - 38890816)}; M = (42616479 - J); T = {148}; W[508][22][1] = '' end; do local P; P = I; I = W[508][27][1]; W[508][27][1] = P end; w = m(w, 0xc5bec16) end end else if x <= 113882 then if not (h ~= 24) then if bK == nil then W[508][22][1] = ad(W[508][8][1], W[508][26][1], W[508][28][1]); bK = W[508][22][1] end; Z, u, W[508][26][1], X, O, B = X, O, B, N, H, W[508][26][1]; v = m(v, 5) elseif not (h ~= 29) then if cQ == nil then W[508][28][1] = (J - 16192267); W[508][22][1] = ''; B = {228, 164, (99 + 2) - 2, 19, (13 + 19) - 19, (23 + 20) - 20}; W[508][8][1] = {(29154042 - J), (32492170 - J), (29153824 - J), (31575440 - J), (29153838 - J), (J - 29153680), (29188986 - J)} end; do local P; H = X; P = S; S = W[508][28][1]; W[508][28][1] = z; z = P; P = W[508][26][1]; W[508][26][1] = W[508][27][1]; W[508][27][1] = P end; v = m(104336656, v) end end end end end end end end else if x > 647891 then if 658678 < x then if 748485 >= x then if 748485 <= x then if x ~= 748486 then if not (h <= 27 or h >= 29) then W[508][10][1] = W[508][14][1]; W[508][4][1] = W[508][10][1]; W[508][13][1] = not W[508][14][1]; local dq = W[508][13][1]; u, y, U, g, V, z, N, W[508][25][1], W[508][27][1] = (if dq then u else W[508][25][1]), (if dq then y else S), (if dq then U else z), (if dq then W[508][27][1] else g), (if dq then V else W[508][27][1]), (if dq then z else U), (if dq then N else V), (if dq then W[508][25][1] else u), (if dq then g else g); v = m((if dq then 0xd else 0x6), v) elseif 17 == h then z = 30; W[508][4][1] = (if W[117] == 405284 then W[524] else W); W[508][4][1] = (if W[117] == 405284 then z else W); do local P; N = V; V = g; y = S; P = u; u = W[508][25][1]; W[508][25][1] = P; P = z; z = U; U = P end; w = m(w, 11) elseif not (26 ~= h) then Z = (if W[508][4][1] <= W[508][21][1] then W[50] else W[150]); local dE = Z; B, S, C, k, M, N, n, W[508][26][1] = (if dE then B else k), (if dE then W[508][26][1] else W[508][26][1]), (if dE then C else W[508][27][1]), (if dE then k else B), (if dE then W[508][27][1] else N), (if dE then N else n), (if dE then n else V), (if dE then l else l); w = m((if dE then 0x1c else 442340375), w) elseif not (h ~= 6) then do local P; l = n; n = V; C = z; z = N; W[508][27][1] = y; V = u; u = T; y = M; P = Z; Z = W[508][25][1]; W[508][25][1] = P; P = H; H = O; O = P; P = k; k = B; B = P end; v, w = w, m(v, 71391499) elseif not (17 <= h or 15 >= h) then B, u, C, M, O, H, V, n, W[508][27][1], k = k, T, z, n, H, O, u, V, M, B; w = m(0x4415901, w) end end else if h == 14 then if W[117] == 405284 then W[508][2][1] = nil; O = (if not W[50] then W[514] else bS); return W[508][2][1], O else W[926] = W[117] end elseif 20 == h then C, B, z, k, t = t, C, k, z, B; v = m(0x7, v) elseif 19 == h then do local P; P = C; C = H; H = t; t = P end; v = m(v, 65949700) end end else if x > 806831 then if x == 856824 then if not (h ~= 16) then if dr == nil then W[508][22][1] = ah(W[508][28][1], W[508][8][1], t); dr = W[508][22][1] end; do local P; U = t; P = N; N = T; T = W[508][28][1]; W[508][28][1] = P end; v, w = m(w, 22), v elseif h < 7 and h > 5 then W[508][27][1] = bg[1]; W[508][25][1] = bS; O = W[508][27][1][(if W[50] then W[508][25][1] else W)]; W[508][13][1] = not O; if W[508][13][1] then g, k, z, W[508][28][1], y, O, U, u, B, H, T, V, C = u, V, H, C, g, y, B, O, k, N, U, T, W[508][28][1]; v = m(v, 0x144e7a1d) else do local P; P = u; u = g; g = P; P = T; T = k; k = P; P = C; C = W[508][28][1]; W[508][28][1] = P end; v = m(v, 0x1f) end elseif not (h <= 24 or h >= 26) then W[508][27][1] = (if W[117] ~= 405284 then W[544] else be[1]); W[508][25][1] = dr; O = (if W[50] then (944515 + (-944515)) else W[526]); return W[508][27][1](W[508][25][1], d[1], O, K[1], e[1], W[508][3][1], c[1]) elseif 18 == h then do local P; z = H; H = N; P = B; B = U; U = P; P = V; V = k; k = P; P = y; y = u; u = P end; v = m(v, 340687369) end end else if not (x > 806831) then if h == 17 then W[508][11][1] = aY; u = (if W[117] == 405284 then W[552] else W[565]); u = (if W[50] then H .. W[508][11][1] else W[512]); T[I] = (if not W[50] then W else u); l, t, B, z, W[508][28][1] = t, l, W[508][25][1], W[508][28][1], z; v = m(v, 0x8) elseif h == 25 then I = aL; H = ap[1]; local jZ, gY, jN = T, I, H; jZ[gY] = jN; t = bq; I = t; (if not W[150] then T else W[548])[(if W[50] then I else W[556])] = o[1]; do local P; P = C; C = W[508][28][1]; W[508][28][1] = P end; w = m(31, w) elseif h < 7 and h > 5 then q[1] = b[1](i[1], T); i[1] = (if W[117] ~= 405284 then W[533] else bg[1]); Y[1] = cw; b[1] = i[1][(if not W[150] then Y[1] else W[525])]; T = (-471828 + (471829)); I = b[1] + T; local jc, jB, ke = i[1], Y[1], I; jc[jB] = ke; b[1] = cP[1]; t = dU; do local P; P = W[508][27][1]; W[508][27][1] = X; X = T; T = P; P = O; O = C; C = P end; v = m(13, v) elseif h == 11 then X = t; I = br; do local P; P = U; U = C; C = P; P = n; n = B; B = P; P = y; y = S; S = P end; v = m(0x163f6e18, v) end end end end else if 655450 >= x then if not (x < 655450) then if h == 30 then while W[150] do W[901] = W[117] end; H, W[508][26][1], X, W[508][25][1], W[508][27][1], V, k, n = p, X, W[508][25][1], W[508][26][1], H, k, V, g; v = m(v, 0x18) elseif 21 == h then repeat do local P; N = Z; n = y; W[508][27][1] = p; p = T; U = X; X = M; y = g; g = k; k = V; P = u; u = S; S = P end; w = m(w, 0x9870702) until W[50] elseif not (h ~= 6) then W[508][9][1] = nil; O = ce; return W[508][9][1], O end end else if x ~= 658679 then if not (5 <= h or 3 >= h) then W[508][27][1] = W[508][2][1]; local cX = W[508][2][1]; I, S, y, O, t, k, g, M, p, W[508][27][1] = (if cX then M else M), (if cX then I else I), (if cX then y else W[508][28][1]), (if cX then O else k), (if cX then W[508][27][1] else W[508][27][1]), (if cX then k else O), (if cX then g else y), (if cX then S else S), (if cX then y else g), (if cX then t else t); w = m((if cX then 0x1382de1c else 327549194), w) end end end end else if not (x < 591010) then if not (x < 617329) then if 647891 > x then if x ~= 617330 then if h == 28 then do local P; P = g; g = H; H = P; P = S; S = T; T = k; k = P end; v = m(11, v) elseif not (h ~= 23) then while W[150] do W[1031] = W[117] end; M = (if W[117] == 405284 then W[566] else W[546]); M = (if not W[50] then 6430574 else 202); W[508][2][1] = M; k = (if not W[150] then W else W[556]); k = (if W[50] then i[1] == W[508][2][1] else W[510]); n = not k; local eg = n; l, I, O, M, z, p = (if eg then Z else p), (if eg then M else M), (if eg then O else Z), (if eg then I else I), (if eg then p else z), (if eg then z else O); v, w = w, m((if eg then 17 else 31), v) elseif not (6 ~= h) then do local P; P = l; l = z; z = p; p = O; O = P; P = U; U = H; H = P end; w = m(w, 0xbc88117) elseif not (h ~= 8) then do local P; Z = l; P = X; X = W[508][27][1]; W[508][27][1] = P; P = y; y = p; p = g; g = P; P = S; S = O; O = P; P = I; I = W[508][25][1]; W[508][25][1] = P; P = U; U = H; H = P end; v = m(0xbc8811d, v) end end else if h == 25 then W[1075] = W[117] + 28; if br == nil then W[508][22][1] = ''; g = (J - 164181973); W[508][28][1] = {(233 - 28) + 28, (142 - 22) + 22, (18 + 8) - 8}; W[508][8][1] = {(J - 165860044), (165860126 - J), (167130564 - J), (J - 165801972), (168316142 - J), (165860376 - J), (J - 165859878)} end; W[508][26][1], S, z, N, X = N, B, X, W[508][26][1], z; w = m(w, 518160670) end end else if not (x <= 591010) then if x == 601020 then if not (h ~= 23) then W[508][28][1] = be[1]; W[508][15][1] = dr; return W[508][28][1](W[508][15][1], d[1], W[508][16][1], K[1], e[1], W[508][3][1], c[1]) elseif 28 == h then do local P; U = X; X = n; y = Z; n = H; H = O; O = z; C = B; B = W[508][28][1]; W[508][28][1] = p; p = I; V = k; k = N; N = l; I = t; t = T; Z = M; M = g; P = u; u = S; S = W[508][27][1]; W[508][27][1] = W[508][26][1]; W[508][26][1] = W[508][25][1]; W[508][25][1] = P end; w = m(100737037, w) elseif not (h ~= 18) then while W[150] do W[904] = W[117] end; W[508][9][1] = 404; I = W[508][9][1] ~= i[1]; O = not I; W[508][10][1] = (if W[150] then W[534] else W[561]); W[508][10][1] = (if W[117] ~= 405284 then W[526] else O); W[508][25][1] = W[508][10][1]; W[508][13][1] = not O; if W[508][13][1] then do local P; C = S; P = W[508][25][1]; W[508][25][1] = M; M = P; P = z; z = I; I = P end; w = m(0x16, w) else C, W[508][25][1], M, I, z = S, I, W[508][25][1], z, M; v = m(v, 0x13a3e406) end elseif not (h >= 5) and 3 < h then H = 405; z = (if i[1] ~= H then W[50] else W[117] ~= 405284); W[508][1][1] = not z; W[508][10][1] = (if W[150] then W[544] else W[541]); W[508][10][1] = (if not W[50] then W[549] else W[508][1][1]); M = (if W[117] == 405284 then W[508][10][1] else W[561]); do local P; P = W[508][25][1]; W[508][25][1] = z; z = P end; w = m(w, 329507856) end end else if x >= 591010 then if h == 28 then do local P; z = O; S = t; t = I; O = W[508][27][1]; W[508][27][1] = T; P = C; C = l; l = P; P = U; U = u; u = P end; v = m(0x1a, v) elseif 18 == h then I, k, S, Z, W[508][26][1], l, O, z, t, H, C = U, z, t, W[508][26][1], Z, C, W[508][27][1], O, I, l, H; v, w = m(7, w), v elseif 7 > h and not (h <= 5) then W[508][11][1] = W[50]; g = W[508][11][1]; Z = bg[1]; N = cG; W[508][18][1] = N; (if W[117] ~= 405284 then W else Z)[(if not W[50] then W[550] else W[508][18][1])] = g; do local P; k = W[508][27][1]; I = U; P = W[508][26][1]; W[508][26][1] = Z; Z = P; P = C; C = H; H = P end; v = m(v, 19) elseif not (h ~= 21) then g = (if W[150] then W[526] else W[569]); g = (if W[117] == 405284 then W[17][bn] else W[550]); N = (if not W[50] then W[530] else W[551]); N = (if W[117] ~= 405284 then W[535] else cQ); W[508][11][1] = (if W[117] == 405284 then W[535] else W[516]); W[508][11][1] = (if not W[150] then N else W[530]); W[508][26][1] = g[(if W[117] == 405284 then W[508][11][1] else W[563])]; W[508][18][1] = bg[1]; W[508][19][1] = by; W[508][6][1] = W[508][18][1][W[508][19][1]]; local iC = (if W[117] ~= 405284 then W[521] else W[508][26][1]); W[508][2][1] = iC(W[508][6][1], W[508][16][1]); g = aU; W[508][11][1] = b[1][(if not W[150] then g else W[527])]; W[508][26][1] = (if not W[50] then W[541] else W[557]); W[508][26][1] = (if W[117] ~= 405284 then 1143978 else 2); W[508][28][1] = (if W[508][26][1] ~= W[508][11][1] then W[50] else not W[50]); W[508][18][1] = not W[508][28][1]; if not W[508][18][1] then O, N, t, S, k, p, B, g, U, W[508][27][1], W[508][25][1], M, X, u, W[508][28][1], z, V, n, y, T, I = I, k, S, W[508][28][1], g, Z, W[508][26][1], u, l, X, O, N, W[508][25][1], z, M, t, n, y, B, p, C; v, w = m(424961546, w), v else X, u, V, z, W[508][27][1], H = u, X, z, H, y, p; w = m(w, 1) end elseif 20 == h then W[508][11][1] = W[17][bw]; N = bd; W[508][26][1] = N; W[508][18][1] = (if not W[50] then W[567] else b[1])[(if W[50] then W[508][26][1] else W[521])]; local ib = (if not W[150] then W[508][11][1] else W[555]); W[508][19][1] = ib(W[508][18][1]); W[508][6][1] = bn; W[508][28][1] = W[508][19][1] ~= W[508][6][1]; W[508][2][1] = (if W[50] then not W[508][28][1] else W[568]); do local P; y = Z; P = W[508][26][1]; W[508][26][1] = C; C = P; P = O; O = W[508][28][1]; W[508][28][1] = P end; w = m(w, 0x3085410) end end end end else if 551399 <= x then if not (x < 551399) then if not (h <= 12 or h >= 14) then W[508][23][1] = (if W[117] ~= 405284 then W[511] else fE); W[508][25][1] = (if W[508][23][1] ~= Y[1] then W[117] == 405284 else W[150]); W[508][24][1] = not W[508][25][1]; W[508][21][1] = W[508][24][1]; do local P; P = k; k = X; X = P; P = W[508][26][1]; W[508][26][1] = T; T = t; t = P end; v, w = m(23, w), v elseif not (26 ~= h) then u = W[508][21][1]; y, I, X, W[508][26][1] = n, W[508][27][1], W[508][26][1], X; w = m(19, w) elseif not (9 ~= h) then W[508][13][1] = (if u then W[117] ~= 405284 else W[117] == 405284); local dO = W[508][13][1]; u, Z, S, V, n, W[508][25][1], W[508][28][1] = (if dO then u else Z), (if dO then Z else u), (if dO then N else t), (if dO then V else N), (if dO then n else V), (if dO then W[508][28][1] else W[508][28][1]), (if dO then W[508][25][1] else W[508][25][1]); v = m((if dO then 0x19 else 2), v) elseif not (h <= 15 or h >= 17) then do local P; N = Z; W[508][27][1] = H; Z = z; n = I; I = p; p = W[508][28][1]; W[508][28][1] = M; U = l; l = W[508][25][1]; W[508][25][1] = W[508][26][1]; W[508][26][1] = X; X = y; y = g; P = k; k = S; S = u; u = t; t = V; V = P; P = C; C = T; T = P end; v = m(v, 0x8c18204) elseif 11 == h then if W[117] == 405284 then do local P; P = u; u = Z; Z = P end; v = m(v, 0x8974d10) else W[937] = W[117] end end end else if not (h ~= 13) then if cQ == nil then W[508][22][1] = af(S, B, W[508][8][1]); cQ = W[508][22][1] end; do local P; g = Z; P = k; k = C; C = P end; v = m(v, 29) elseif not (16 ~= h) then if dH == nil then W[508][8][1] = {(J - 126146179), (128938825 - J), (126198215 - J), (126146527 - J), (J - 126146191), (129964189 - J), (J - 126146197)}; W[508][22][1] = ''; B = {79, 136, (177 + 31) - 31, 58, 61, 220, 58}; S = (139062081 - J) end; do local P; y = k; P = u; u = W[508][26][1]; W[508][26][1] = P; P = t; t = B; B = W[508][25][1]; W[508][25][1] = P end; w = m(7, w) elseif h > 22 and h < 24 then if dH == nil then W[508][22][1] = ah(S, W[508][8][1], t); dH = W[508][22][1] end; k, X, I, l = C, l, W[508][26][1], I; v = m(v, 3) elseif h == 20 then while W[150] do W[1014] = W[117] end; if eT == nil then t = {(164 - 31) + 31, 108, 124, (186 + 21) - 21, 73, 34}; W[508][8][1] = {(127402435 - J), (J - 126146131), (J - 126146207), (128835893 - J), (J - 126146303), (126205575 - J), (J - 126146179)}; S = (140909441 - J); W[508][22][1] = '' end; do local P; N = T; C = W[508][25][1]; W[508][25][1] = V; T = g; P = S; S = W[508][28][1]; W[508][28][1] = P; P = B; B = k; k = P end; v, w = w, m(v, 0x1423b903) end end end end end end continue until false end end else W[aj + 356] = aj + 100 end else if 338 > aj then if 336 <= aj then W[811] = aj + 8716 end else if 338 == aj then W[aj + 280] = aj + 4825 end end end end else if 346 == aj then return ab(...) end end else if 326 <= aj then if 328 > aj then if aj <= 326 then W[669] = aj ~= 320 end else if aj >= 332 then if 332 >= aj then if aj ~= 333 then W[(738 + 83) - 83] = aj + 4954 end else if not (aj ~= 334) then W[(150 + 463) - 463] = not true end end else if not (aj < 330) then if not (330 ~= aj) then W[50] = not false end else if aj == 328 then W[(aj - aj) + 117] = 405284 end end end end else if 324 > aj then if aj >= 322 then W[(aj - aj) + 655] = aj + 4848 end else if 324 <= aj then W[708] = aj + 5325 end end end end else if 314 <= aj then if aj <= 314 then if 314 <= aj then W[(aj - aj) + 824] = aj + 2459 end else if 316 >= aj then if aj == 316 then ab = aj ~= 328 end else if 318 >= aj then if not (318 ~= aj) then W[(673 + 148) - 148] = aj ~= 334 end else if aj <= 320 then W[(663 + 254) - 254] = aj + 8859 end end end end else if 310 >= aj then if aj >= 310 then W = {} end else if aj ~= 313 then L = aj + 682 end end end end end end; return ha(W[514][13], ao, ay, i, o, H, R, S, aC, W[514][6], W[514][10], N, b, I, ax, W[514][1], W[514][7], W[514][19], q, n, C, W[514][8], B, W[514][15], W[514][5], M, W[514][12], ...) end; i[1] = K[1]; K[1] = (if N[1] then W[120] else W[4]); e[1] = K[1]; if not K[1] then do local P; W[514][20][1] = U; U = O; P = W[514][23][1]; W[514][23][1] = y; y = P end; E = true; w = m(w, 35528934) else W[514][23][1], U, g, u, y, V, W[514][20][1] = y, O, V, U, W[514][23][1], g, u; E = true; v = m(0x21e20f8, v) end end elseif not (x ~= 1005273) then if not (25 ~= h) then if aL == nil then W[514][16][1] = {241}; W[514][23][1] = {(32168954 - J), (J - 31115954), (J - 32129896), (32168936 - J), (32168866 - J), (34512706 - J), (32168926 - J)}; k = ''; W[514][17][1] = (45313580 - J) end; do local P; W[514][21][1] = W[514][20][1]; c = z; W[514][22][1] = p; P = k; k = g; g = P; P = W[514][23][1]; W[514][23][1] = O; O = P end; E = true; w = m(9, w) elseif 16 == h then if aL == nil then g = ah(W[514][17][1], O, W[514][16][1]); aL = g end; do local P; p = d; d = c; P = V; V = t; t = P end; E = true; w = m(w, 20) elseif not (h <= 3 or h >= 5) then o[1] = function(...) local ix = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H for Q = 498, 336, -9 do if not (Q > 390) then if Q > 381 then W[Q + 492] = Q + 3066 else if not (Q <= 345) then if not (Q >= 381) then if not (Q >= 363) then if Q == 354 then aO = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i = {}, nil, {}, nil, nil, nil, nil, nil, {}, {}, nil, nil, {}, nil, nil, nil, {}, nil, nil, {}, {} W[467] = {}; for ak = 1, 4 do W[467][ak] = {} end; local z, N, p, n, v, F, aT, bb, w, aR, aX = ... B = aX; local d, M = (if not W[20] then 802975289 else 1816853), 0x2ddb4fd2 while true do local J = m(d, M); local x = J % 16777216; local h = J // 16777216; local s = (x // 5 + 240963) % 13; if s == 12 then if not (467435 ~= x) then if not (2 ~= h) then W[98] = getfenv(); W[171] = string; W[141] = string.char; y, B, W[467][1][1] = B, y, Y; d = m(d, 150994944) elseif 11 == h then W[152] = W[141](((42 + 256 - 196) - (((42 + 256 - 196)) // 256) * 256), ((66 + 256 - 211) - (((66 + 256 - 211)) // 256) * 256), ((208 + 256 - 94) - (((208 + 256 - 94)) // 256) * 256), ((206 + 256 - 97) - (((206 + 256 - 97)) // 256) * 256), ((141 + 256 - 44) - (((141 + 256 - 44)) // 256) * 256), ((177 + 256 - 61) - (((177 + 256 - 61)) // 256) * 256)); W[125] = W[171][W[152]]; S, c[1], W[467][4][1], u[1], W[467][1][1], Y, i[1] = u[1], k, I[1], S, i[1], c[1], W[467][1][1]; M = m(0x10d4887, M) end end elseif s == 5 then if x == 635753 then if h == 2 then W[467][2][1] = l; S = W[467][2][1] * b; C = 9187; do local P; O = Y; Y = W[467][3][1]; X = o[1]; P = S; S = W[467][4][1]; W[467][4][1] = P end; M = m(134217728, M) elseif not (h ~= 10) then U[1] = C + W[467][4][1]; X = U[1]; l = X; b, X = (if W[64] == 680671 then l else W), 3; W[467][2][1] = b - (b // X) * X; W[467][4][1] = 0; S = (if W[64] ~= 680671 then W[499] else W[467][2][1] ~= W[467][4][1]); C = not S; t = not C; if t then S, W[467][4][1], Z, W[467][3][1], e[1] = W[467][4][1], S, e[1], H, Z; M = m(0xe000000, M) else Z, e[1] = e[1], Z; d = m(0xc000000, d) end elseif 9 > h and not (h <= 4) then do local P; W[467][3][1] = H; k = S; S = W[467][4][1]; P = i[1]; i[1] = e[1]; e[1] = P; P = u[1]; u[1] = l; l = P; P = U[1]; U[1] = q[1]; q[1] = P end; M = m(117440512, M) elseif not (4 ~= h) then Z, U[1], k, l, H, S, W[467][1][1], u[1], q[1], i[1], o[1], e[1] = S, q[1], W[467][4][1], u[1], Z, U[1], W[467][3][1], l, W[467][1][1], e[1], y, i[1]; d = m(d, 169189575) elseif not (1 ~= h) then W[467][2][1] = 786417; S = b - (b // W[467][2][1]) * W[467][2][1]; X = S; S = b - X; C = (if not W[133] then W[525] else W[521]); C = (if not W[20] then 11 else 7163338); q[1] = C * X; U[1] = 10713; c[1] = U[1] + q[1]; l = (if W[20] then 1749136 else 786417); W[467][3][1] = c[1] - (c[1] // l) * l; O = (if W[64] ~= 680671 then W[470] else W[524]); O = (if W[64] == 680671 then S + W[467][3][1] else W[484]); W[467][2][1] = O; u[1] = W[467][2][1]; b = (if W[133] then u[1] else W[479]); Z, H, W[467][1][1], S, q[1], o[1] = S, Z, q[1], W[467][3][1], W[467][1][1], y; M = m(471179463, M) end end elseif s == 0 then if 1840046 == x then if not (29 ~= h) then repeat S, W[467][1][1] = W[467][1][1], S; d = m(d, 318767104) until W[133] elseif not (14 ~= h) then W[952] = W[64] + 335; H = aY; u[1] = (if W[64] == 680671 then H else W[487]); W[467][2][1] = (if W[133] then u[1] else W[493]); Z = b .. W[467][2][1]; return Z end end elseif s == 3 then if x < 1054567 and not (x <= 644207) then if 10 == h then if aY == nil then o[1] = {(J - 168454381), (169975123 - J), (J - 168430495), (J - 168454293), (168454691 - J), (172108633 - J), (J - 168454283)}; H = {}; O = ''; b = (J - 158104109) end; b, H, W[467][2][1], W[467][1][1], y = y, W[467][1][1], X, H, b; d, M = m(M, 0x1000000), d elseif not (h <= 10 or h >= 13) then if aY == nil then O = ah(y, o[1], W[467][1][1]); aY = O end; q[1], c[1], I[1], i[1] = c[1], q[1], i[1], O; d = m(d, 0xa000000) elseif 1 == h then W[467][2][1] = (468733 + (-468696)); S = b * W[467][2][1]; C = 731; U[1] = C + S; Z = U[1]; b, e[1] = Z, 41; W[467][2][1] = e[1]; S = b * W[467][2][1]; C = 12347; U[1] = C + S; Z = U[1]; b = Z; e[1] = 43; Y = e[1]; do local P; W[467][3][1] = B; P = o[1]; o[1] = Z; Z = P; P = Y; Y = l; l = P end; M = m(M, 0x303da05) end end end if not W[20] then continue end end end end else if 363 < Q then if not (Q ~= 372) then W[(64 + 296) - 296] = 680671 end else if 363 >= Q then W[Q - 230] = Q == Q end end end else if Q ~= 382 then W[(680 + 223) - 223] = Q ~= 390 end end else if Q >= 345 then u = aO else if not (Q ~= 336) then return u(...) end end end end else if Q <= 453 then if 417 < Q then if 444 > Q then if 426 < Q then if Q <= 435 then ab = Q ~= 372 end else if Q <= 426 then W[Q - 406] = Q ~= Q end end else if 453 <= Q then W[Q + 237] = Q + 2401 else if 444 == Q then W[(Q - Q) + 619] = Q + 8777 end end end else if Q < 408 then if not (399 ~= Q) then W[(779 + 120) - 120] = Q ~= 498 end else if Q > 408 then if Q == 417 then W[808] = Q + 7138 end else W[(692 + 422) - 422] = Q + 3405 end end end else if 462 >= Q then if not (462 ~= Q) then L = Q + 378 end else if 489 < Q then if Q ~= 499 then L = Q - Q + 0 end else if not (Q < 489) then if not (489 ~= Q) then L = Q - Q + 1 end else if 480 > Q then if not (Q < 471) then W[(886 + 253) - 253] = Q + 1661 end else if not (Q ~= 480) then W = {} end end end end end end end end end; return ix(ao, ay, R, aC, N, ax, W[514][1], n, C, W[514][15], ...) end; W[514][3][1] = o[1]; R[1] = (if W[120] then W[522] else W[544]); R[1] = (if W[120] then W[514] else W[514][3][1]); W[514][6][1] = function(...) local hL = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H for G = 718, 680, -2 do if 704 >= G then if not (G >= 690) then if not (G <= 680) then if G >= 686 then if G < 688 then if not (G ~= 686) then W[(212 + 416) - 416] = not true end else W[(694 + 167) - 167] = G + 529 end else if 682 >= G then if G ~= 683 then Z = l end else if not (G ~= 684) then l = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U = nil, nil, nil, nil, {}, nil, {}, {}, {}, nil, {}, nil, nil, nil, nil, nil, nil, nil, nil, nil W[401] = {}; for ak = 1, 4 do W[401][ak] = {} end; local T, z, N, p, n, v, F, aT, bb, w, aR, aX = ... C = aX; local i, R = (if not W[212] then 0x70f86dc4 else 1194002), 0x72a58276 repeat local J = m(i, R); local x = J % 4194304; local h = J // 4194304; local s = (x // 12 + 938758) % 7; if s == 1 then if not (x ~= 1503086) then if h == 8 then S[1] = 9187; t = S[1]; Y = (if not W[212] then U - t else W[422]); c[1] = 43; W[401][1][1] = Y / c[1]; u = W[401][1][1]; b = u; U = b; t = (if W[223] == 901418 then W[461] else W[432]); t = (if not W[212] then 12347 else 4000988); Y = (if W[211] then W[417] else W[423]); Y = (if W[211] then U - t else W); c[1] = (if not W[211] then W else W[402]); c[1] = (if W[212] then 7100486 else 41); W[401][1][1] = (if not W[212] then W else W[455]); W[401][1][1] = (if not W[211] then W else Y / c[1]); u = W[401][1][1]; U, u = u, 731; t = (if W[212] then W else W[444]); t = (if W[223] ~= 901418 then W[402] else U - u); Y = 37; c[1] = (if not W[212] then W else W[449]); c[1] = (if not W[212] then t / Y else W[405]); return c[1] end end elseif s == 6 then if x == 1685855 then if not (h >= 25) and not (h <= 21) then U, H[1], S[1], W[401][1][1], Y, y, W[401][3][1], Z, t, B[1], o, C, W[401][2][1] = B[1], W[401][1][1], q, H[1], Z, W[401][3][1], o, Y, e, O, U, W[401][2][1], C; i = m(0x78f5631, i) elseif not (h <= 25 or h >= 27) then q = 786417; b = q; u = (if W[212] then W[405] else W[412]); u = (if W[223] == 901418 then b else W[446]); O = B[1] - (B[1] // u) * u; W[401][3][1] = O; O = (if not W[212] then W else W[451]); O = (if W[223] ~= 901418 then W[436] else B[1] - W[401][3][1]); q = 10713; Z = (if W[223] ~= 901418 then W else q); c[1] = W[401][3][1] - Z; W[401][1][1] = (if W[223] ~= 901418 then 6972308 else 142985); H[1] = (if W[211] then W[448] else W[435]); H[1] = (if W[211] then W[401][1][1] * c[1] else W[420]); Y = 786417; o = H[1] - (H[1] // Y) * Y; W[401][4][1] = O + o; u = W[401][4][1]; b = (if W[223] ~= 901418 then W else u); U, S[1], y, W[401][3][1] = B[1], q, W[401][3][1], y; i = m(33554432, i) elseif 19 > h and not (h <= 14) then U = (if W[212] then W[418] else W[445]); U = (if W[211] then b else W[452]); do local P; t = O; P = W[401][3][1]; W[401][3][1] = o; o = P end; i, R = R, m(0x4400000, i) elseif h == 3 then Y, Z, B[1] = Z, Y, e; R = m(47142449, R) end end elseif s == 5 then if not (x ~= 946726) then if not (20 ~= h) then do local P; y = U; P = e; e = O; O = P; P = H[1]; H[1] = W[401][1][1]; W[401][1][1] = P; P = I; I = b; b = P; P = W[401][2][1]; W[401][2][1] = C; C = P end; i, R = m(60279673, R), i end end elseif s == 2 then if not (x <= 1777708 or x >= 1962250) then if h == 9 then repeat W[27] = getfenv(); W[59] = string; W[225] = string.char; c[1], W[401][2][1], o, U, I, u = U, l[1], u, c[1], o, I; R = m(0x5800000, R) until W[211] elseif 31 == h then while W[212] do W[915] = W[223] end; W[9] = W[225](((202 + 256 - 100) - (((202 + 256 - 100)) // 256) * 256), ((7 + 256 - 152) - (((7 + 256 - 152)) // 256) * 256), ((15 + 256 - 157) - (((15 + 256 - 157)) // 256) * 256), ((165 + 256 - 56) - (((165 + 256 - 56)) // 256) * 256), ((54 + 256 - 213) - (((54 + 256 - 213)) // 256) * 256), ((242 + 256 - 126) - (((242 + 256 - 126)) // 256) * 256)); W[192] = W[59][W[9]]; do local P; P = B[1]; B[1] = b; b = S[1]; S[1] = P; P = O; O = X; X = P end; i = m(0x1800000, i) elseif not (h ~= 25) then while W[212] do W[1096] = W[223] end; if bE == nil then b = {236, 54, (115 + 31) - 31, 177, (237 + 14) - 14, (196 + 17) - 17, 44, 152}; e = {(J - 106819427), (107894579 - J), (106868547 - J), (106819543 - J), (J - 106819279), (109771571 - J), (106819585 - J)}; U = (115639079 - J); k = '' end; B[1], l[1], Z, W[401][2][1], C, O, W[401][4][1] = C, O, W[401][2][1], Z, B[1], H[1], u; R = m(130023424, R) elseif not (h <= 5 or h >= 7) then if bE == nil then k = ah(U, e, b); bE = k end; do local P; W[401][3][1] = S[1]; P = Y; Y = o; o = P; P = C; C = W[401][4][1]; W[401][4][1] = P; P = l[1]; l[1] = t; t = P end; i = m(0x50e31fd, i) end elseif not (x <= 1289322 or x >= 1324022) then if not (h <= 16 or h >= 19) then W[401][4][1] = (if not W[211] then W[438] else W[404]); W[401][4][1] = (if W[211] then W[27][bE] else W); W[401][3][1] = W[401][4][1](B[1]); W[401][2][1] = (if W[211] then W[401][3][1] else W[452]); B[1], W[401][3][1] = W[401][2][1], (-355856 + (355859)); W[401][4][1] = B[1] - (B[1] // W[401][3][1]) * W[401][3][1]; O = 0; W[401][1][1], H[1], I, u, e, O, W[401][2][1] = t, l[1], W[401][2][1], W[401][4][1], O, e, I; R = m(R, 29360128) elseif not (21 ~= h) then W[401][1][1] = (if u ~= e then W[223] == 901418 else W[223] ~= 901418); Z = not W[401][1][1]; if not Z then do local P; W[401][4][1] = y; P = W[401][1][1]; W[401][1][1] = q; q = X; X = P; P = b; b = I; I = P end; i, R = m(R, 0xca6710), i else W[401][1][1], q, X, W[401][4][1] = q, X, W[401][1][1], y; i = m(6138985, i) end end end end if not W[212] then continue end until false end end end end else if 680 >= G then return Z(...) end end else if 694 < G then if G <= 698 then if G <= 696 then if 696 >= G then W[(G - G) + 211] = true end else W[G + 182] = G + 8528 end else if 704 > G then if not (G <= 700) then if 702 >= G then W[G + 79] = G + 8071 end else if G == 700 then W[(223 + 510) - 510] = 901418 end end else if G >= 704 then W[G + 37] = G + 4476 end end end else if not (G >= 692) then if G ~= 691 then W[G + 175] = G + 2692 end else if G < 694 then if G ~= 693 then end else W[(839 + 4) - 4] = G + 4504 end end end end else if 714 >= G then if G > 710 then if 712 >= G then if G >= 712 then W[(881 + 466) - 466] = G + 6382 end else if G ~= 715 then L = G + 100 end end else if not (G <= 708) then if G == 710 then ab = G ~= 700 end else if not (G >= 708) then W[G - 48] = G + 5187 else if 708 <= G then W[877] = G ~= 708 end end end end else if G > 716 then if 718 >= G then W = {} end else if 716 <= G then end end end end end end; return hL(ao, ay, o, R, aC, N, ax, W[514][1], n, C, W[514][15], ...) end; o[1] = W[514][6][1]; I[1] = aC[1]; u = (if not W[120] then bM else W[530]); W[514][5][1] = u; W[514][13][1] = (if W[120] then W[575] else I[1])[(if not W[4] then W[549] else W[514][5][1])]; b[1] = eV; W[514][6][1] = W[514][13][1](I[1], b[1]); W[514][5][1] = W[54][ca]; do local P; c = U; U = p; p = u; u = y; P = Z; Z = V; V = P end; E = true; w = m(w, 0x1e) elseif not (h <= 25 or h >= 27) then W[514][3][1] = W[514][5][1]; W[514][13][1] = (if not W[4] then W[523] else W[566]); W[514][13][1] = (if W[120] then W[552] else W[514][3][1]); Z = not W[514][5][1]; if not Z then g, p, k, Y, X, V = V, X, p, t, k, g; E = true; w = m(0x393d1ff, w) else do local P; Y = t; P = X; X = k; k = p; p = P end; E = true; w = m(58918585, w) end end elseif x == 402199 then if 5 < h and not (h >= 7) then do local P; k = y; W[514][20][1] = Y; y = d; P = W[514][23][1]; W[514][23][1] = c; c = Z; Z = P; P = g; g = V; V = P; P = t; t = u; u = P end; E = true; v = m(v, 22) elseif not (h ~= 4) then repeat do local P; W[514][20][1] = Y; P = c; c = W[514][23][1]; W[514][23][1] = P end; E = true; v = m(v, 16) until W[4] elseif not (h ~= 20) then W[514][4][1] = 500; V = W[514][4][1] > W[514][13][1]; W[514][3][1] = (if W[101] == 256603 then W else W[568]); W[514][3][1] = (if W[101] ~= 256603 then W[540] else V); W[514][21][1] = W[514][3][1]; do local P; P = V; V = g; g = P; P = k; k = y; y = P; P = Z; Z = c; c = P end; E = true; v = m(v, 4) elseif h == 16 then local gQ = W[514][21][1]; if gQ then W[514][20][1], p, X, k, c = c, k, Z, p, W[514][20][1] else do local P; X = Z; P = W[514][20][1]; W[514][20][1] = z; z = c; c = U; U = P; P = k; k = p; p = P end end; E = true; v = m(v, (if gQ then 0x1a else 0x25f48a0)) elseif h == 10 then W[514][20][1], z, y, V, p, g, c, U = z, W[514][20][1], p, g, y, V, U, c; E = true; w = m(0x25f48b2, w) end elseif 1712321 == x then if not (h ~= 6) then if aY == nil then c = {(J - 54794047), (56193195 - J), (J - 54794043), (58033549 - J), (J - 54794259), (54794369 - J), (J - 54743207)}; W[514][17][1] = (70174158 - J); W[514][16][1] = {}; X = '' end; do local P; P = V; V = Y; Y = P; P = c; c = U; U = P; P = u; u = p; p = P end; E = true; v = m(30, v) elseif h == 24 then if aY == nil then X = af(W[514][17][1], W[514][16][1], U); aY = X end; X, g = g, X; E = true; v = m(0x6, v) elseif h == 30 then W[1087] = W[101] + 753; if gq == nil then W[514][17][1] = (63609873 - J); g = ''; W[514][16][1] = {(203 - 13) + 13, 47, 168, (8 + 12) - 12, 146}; U = {(J - 54794129), (J - 54794047), (J - 52704993), (J - 54776959), (57650763 - J), (54794465 - J), (54794519 - J)} end; W[514][20][1], W[514][21][1], X, V, W[514][22][1] = W[514][22][1], X, V, W[514][21][1], W[514][20][1]; E = true; w = m(w, 0x8) elseif 22 == h then if gq == nil then g = ad(U, W[514][16][1], W[514][17][1]); gq = g end; O, Y = Y, O; E = true; w = m(w, 27) elseif h == 13 then if bJ == nil then W[514][16][1] = {222, (116 + 9) - 9, 72, (202 - 9) + 9}; g = ''; W[514][17][1] = (60951876 - J); U = {(57060974 - J), (54794444 - J), (54794310 - J), (57090754 - J), (54794294 - J), (J - 54793240), (J - 54794168)} end; W[514][22][1], c, O, X, V, d = X, V, d, W[514][22][1], c, O; E = true; v = m(6979477, v) end elseif not (x <= 1197075 or x >= 1285688) then if h == 3 then b[1] = (if W[4] then W[54][dQ] else W[515]); W[514][3][1] = (if W[101] == 256603 then W else W); W[514][3][1] = (if W[4] then b[1] else W); W[514][13][1] = W[514][3][1]; g, V = V, g; E = true; v, w = m(w, 1103686), v end end elseif s == 7 then if not (x <= 1517363 or x >= 1522425) then if not (11 ~= h) then W[1058] = W[101] + 353; K[1], e[1] = i[1](p, W[514][21][1], X); p = not K[1]; y = (if p then W[101] ~= 256603 else W[4]); if not y then do local P; z = V; V = W[514][20][1]; U = W[514][21][1] end; E = true; w = m(23, w) else t, c, O, W[514][22][1], g, W[514][23][1], p, k, y, X, U, d, V, z, Y = W[514][22][1], W[514][20][1], u, W[514][21][1], V, y, t, X, g, d, p, c, Z, Y, W[514][23][1]; E = true; v = m(496719, v) end elseif h < 29 and 27 < h then p = bS; U = e[1] == p; W[514][3][1] = U; X = W[514][3][1]; y = (if U then W[120] else W[4]); if y then do local P; P = U; U = W[514][23][1]; W[514][23][1] = P; P = t; t = g; g = P end; E = true; v = m(v, 0xcb6224) else do local P; W[514][20][1] = d; P = U; U = W[514][23][1]; W[514][23][1] = t; t = y; y = g; g = u; u = P end; E = true; v = m(0xcb6232, v) end end elseif not (1765294 ~= x) then if not (h ~= 21) then if bv == nil then W[514][17][1] = (J - 44605192); g = {(56489488 - J), (57093586 - J), (56489486 - J), (J - 54566558), (56489510 - J), (56489500 - J), (56499418 - J)}; V = ''; W[514][16][1] = {238, 36, 208, 139, 214, 96, 16, (250 - 29) + 29} end; g, W[514][22][1], k, z = k, z, g, W[514][22][1]; E = true; w = m(65499983, w) end elseif not (1922941 ~= x) then if 23 == h then if W[101] == 256603 then t = W[514][9][1]; do local P; Y = c; P = d; d = Z; Z = P end; E = true; w = m(0x376bcc7, w) else W[1021] = W[101] end end end elseif s == 12 then if 63499 > x and x > 52572 then if 14 > h and not (h <= 12) then if ft == nil then t = ''; U = {(1707766 - J), (J - 1707522), (J - 132902), (1714566 - J), (4843166 - J), (1707830 - J), (1707938 - J)}; W[514][17][1] = (J + 7987145); W[514][16][1] = {(20 - 13) + 13, 22, 226, 181, 137, 241, 218, (180 - 7) + 7, (59 + 10) - 10, (22 + 24) - 24} end; do local P; P = V; V = z; z = P; P = g; g = U; U = P end; E = true; v = m(0x8a7c4a, v) end elseif 380611 == x then if 10 < h and 12 > h then X, z, O, d, u, W[514][23][1] = u, d, W[514][23][1], z, y, O; E = true; w = m(0x3, w) elseif 22 == h then repeat t = W[54][bw]; U = t(n[1]); W[514][4][1] = bK; V = (if not W[4] then W else W[514][4][1]) == (if not W[4] then W[522] else U); W[514][3][1] = V; W[514][11][1] = W[514][3][1]; do local P; X = y; P = O; O = W[514][23][1]; W[514][23][1] = P end; E = true; v = m(0x1e, v) until W[4] elseif not (8 ~= h) then z = (if W[4] then W[554] else W); z = (if W[101] == 256603 then W[514][11][1] else W); g = not W[514][11][1]; local eM = g; Z, d, g, W[514][23][1] = (if eM then d else Z), (if eM then W[514][23][1] else W[514][23][1]), (if eM then Z else g), (if eM then g else d); E = true; v = m(v, (if eM then 0x1c else 0x2)) elseif h == 10 then X = aY; W[514][23][1] = (if n[1] == X then not W[120] else W[101] ~= 256603); W[514][14][1] = (if W[514][23][1] then not W[4] else W[4]); z = W[514][14][1]; do local P; P = Z; Z = W[514][23][1]; W[514][23][1] = g; g = P end; E = true; v = m(v, 0x1e) elseif not (h ~= 20) then if z then do local P; y = d; P = t; t = U; U = P; P = g; g = X; X = P; P = O; O = u; u = P end; E = true; v, w = w, m(34453403, v) else do local P; y = d; P = X; X = g; g = P; P = t; t = U; U = u; u = O; O = P end; E = true; v = m(v, 0x20db797) end end elseif not (x ~= 1042967) then if not (17 ~= h) then if dw == nil then W[514][17][1] = (J - 19704190); z = {(J - 29494012), (33375040 - J), (J - 33374780), (34243182 - J), (J - 33374746), (33413962 - J), (33374966 - J)}; W[514][16][1] = {162, (27 + 16) - 16, (173 - 20) + 20, (114 - 16) + 16, 142, 147, 68, 253}; u = '' end; z, g = g, z; E = true; v, w = m(w, 10), v elseif not (h ~= 27) then if dw == nil then u = ae(W[514][17][1], W[514][16][1], g); dw = u end; do local P; p = Y; P = g; g = W[514][23][1]; W[514][23][1] = P; P = y; y = z; z = P; P = k; k = W[514][20][1]; W[514][20][1] = P end; E = true; v = m(21, v) elseif 15 > h and 13 < h then if dC == nil then W[514][17][1] = (J - 28197398); W[514][16][1] = {184, 151, (48 - 9) + 9, 39}; W[514][23][1] = {(J - 31281085), (33375043 - J), (33375173 - J), (34504407 - J), (J - 33374937), (J - 33373245), (33375051 - J)}; u = '' end; do local P; P = t; t = k; k = X; X = P; P = V; V = g; g = P end; E = true; v = m(0x18, v) elseif h == 22 then if dC == nil then u = ae(W[514][17][1], W[514][16][1], W[514][23][1]); dC = u end; u, k = k, u; E = true; v = m(1546703, v) end elseif x == 1549370 then if 30 == h then repeat if bE == nil then Y = ''; W[514][17][1] = (63140289 - J); z = {(49579961 - J), (52458885 - J), (49639729 - J), (J - 49579653), (49580125 - J), (52740187 - J), (49579989 - J)}; W[514][16][1] = {(116 - 30) + 30, 28, 254, 136, (41 + 6) - 6, 66, 210, 26} end; Z, y, Y, u = y, Z, u, Y; E = true; w = m(w, 0x14) until W[4] elseif 10 == h then if bE == nil then u = ah(W[514][17][1], z, W[514][16][1]); bE = u end; U, X, W[514][20][1], W[514][23][1], V, k = W[514][20][1], V, U, k, X, W[514][23][1]; E = true; w = m(0x309c5bb, w) end end elseif s == 9 then if not (x >= 1631468) and x > 1611992 then if not (20 ~= h) then if cw == nil then t = ad(c, W[514][16][1], W[514][17][1]); cw = t end; do local P; P = p; p = O; O = P; P = W[514][22][1]; W[514][22][1] = X; X = P end; E = true; v, w = w, m(34561008, v) end end elseif s == 4 then if not (x ~= 1633610) then if not (21 <= h or 19 >= h) then W[54] = getfenv(); W[138] = string; W[207] = string.char; do local P; W[514][20][1] = g; g = V; P = X; X = p; p = P end; E = true; w = m(w, 0x1c) elseif h > 7 and h < 9 then W[186] = W[207](((152 + 256 - 50) - (((152 + 256 - 50)) // 256) * 256), ((182 + 256 - 71) - (((182 + 256 - 71)) // 256) * 256), ((149 + 256 - 35) - (((149 + 256 - 35)) // 256) * 256), ((245 + 256 - 136) - (((245 + 256 - 136)) // 256) * 256), ((154 + 256 - 57) - (((154 + 256 - 57)) // 256) * 256), ((220 + 256 - 104) - (((220 + 256 - 104)) // 256) * 256)); W[147] = W[138][W[186]]; z, U, g, Z, k, t = Z, k, t, z, U, g; E = true; v = m(2, v) elseif not (h <= 9) and 11 > h then if cw == nil then W[514][17][1] = (57415656 - J); t = ''; k = {(J - 52275431), (52275671 - J), (52895795 - J), (J - 52247821), (52976447 - J), (52275615 - J), (52275637 - J)}; W[514][16][1] = {95, 90, (178 + 9) - 9, 180, 97, 119, 128, (114 + 5) - 5} end; g, Y, W[514][21][1], z, U, W[514][22][1], c, p = z, p, U, g, y, c, k, Y; E = true; v = m(78206, v) end elseif 820165 == x then if h == 19 then if ds == nil then g = ''; W[514][17][1] = (32357020 - J); k = {(J - 22290472), (J - 26245286), (J - 26245104), (28770352 - J), (J - 26245152), (26308678 - J), (J - 26245258)}; W[514][16][1] = {(195 + 14) - 14, 86, 104, (251 - 18) + 18, (177 + 23) - 23, 85, (4 + 11) - 11, 167} end; z, Y, t = t, W[514][21][1], z; E = true; w = m(w, 0x15) elseif 5 < h and not (h >= 7) then if ds == nil then g = ae(W[514][17][1], W[514][16][1], k); ds = g end; do local P; W[514][21][1] = u; P = W[514][23][1]; W[514][23][1] = W[514][20][1]; W[514][20][1] = c; c = P end; E = true; w = m(w, 0x2) elseif not (4 ~= h) then if W[101] == 256603 then if bk == nil then k = {(26245331 - J), (26746789 - J), (26245341 - J), (J - 24256295), (J - 26245055), (J - 26245269), (J - 26222133)}; W[514][17][1] = (J - 25371935); g = ''; W[514][16][1] = {238, 118} end; O, u, g, k, z, y = z, Z, y, O, k, g; E = true; w = m(29, w) else W[946] = W[101] end elseif h == 25 then if W[101] == 256603 then if bk == nil then y = af(W[514][17][1], W[514][16][1], z); bk = y end; W[514][20][1], O, z, V, g, X = O, W[514][20][1], g, X, z, V; E = true; v = m(v, 32115210) else W[1071] = W[101] end end elseif not (x ~= 1067750) then if 28 == h then do local P; X = t; d = Z; Z = z; c = W[514][21][1]; W[514][21][1] = W[514][23][1]; W[514][23][1] = W[514][20][1]; W[514][20][1] = g; g = y; y = p; k = V; V = u; u = U; P = W[514][22][1]; W[514][22][1] = O; O = P end; E = true; v, w = w, m(39538719, v) end elseif not (194087 ~= x) then if not (h >= 17) and not (h <= 15) then if ep == nil then W[514][16][1] = {(130 + 16) - 16, (104 + 2) - 2, 32, 34, (7 + 9) - 9, 213, 158, 43, 170, 116, 216, 38, 173, (186 + 31) - 31, 92, 30, 201, (60 + 6) - 6, 216, (40 - 22) + 22, (103 + 16) - 16, 227, 174, 151, 31, 86, (153 - 8) + 8, 233, 43, 109, 140, 30, 138, 112, 36, 178, 110, 7, 249, (220 + 22) - 22, 198, 242, 20, 231, 247, (187 - 2) + 2, 2, 199}; W[514][17][1] = (J + 119229); V = {(J - 5758355), (6210977 - J), (J - 6210793), (8941289 - J), (6210927 - J), (6264017 - J), (6210937 - J)}; W[514][21][1] = '' end; k, W[514][20][1], Y, O, W[514][23][1], d = Y, W[514][23][1], k, d, W[514][20][1], O; E = true; w = m(w, 0x1a) elseif not (h ~= 10) then if ep == nil then W[514][21][1] = ae(W[514][17][1], W[514][16][1], V); ep = W[514][21][1] end; do local P; g = V; P = W[514][20][1]; W[514][20][1] = W[514][23][1]; W[514][23][1] = p; p = Y; Y = P end; E = true; w = m(w, 14720740) end end elseif s == 6 then if x == 250773 then if not (h ~= 19) then if ca == nil then g = {(8024846 - J), (J - 8024754), (J - 7761556), (8071300 - J), (11679348 - J), (8024958 - J), (8024832 - J)}; W[514][17][1] = (J - 5399125); y = ''; W[514][16][1] = {225, 245, 23, 216, 109, 165, 161} end; k, t, Z, u, d = c, u, p, t, k; E = true; w = m(0x18, w) elseif not (h <= 10) and h < 12 then if ca == nil then y = ad(g, W[514][16][1], W[514][17][1]); ca = y end; do local P; P = O; O = t; t = P end; E = true; v = m(15, v) elseif h == 4 then if W[101] == 256603 then if bd == nil then W[514][17][1] = (13786372 - J); W[514][16][1] = {238}; g = {(J - 4801427), (J - 8024485), (J - 8024697), (8452845 - J), (8024965 - J), (J - 7981667), (8024843 - J)}; y = '' end; y, V, t, U, k, Y = Y, k, W[514][21][1], t, V, y; E = true; v = m(v, 31) else W[1049] = W[101] end elseif h == 27 then if bd == nil then Y = ae(W[514][17][1], W[514][16][1], g); bd = Y end; do local P; P = O; O = V; V = P; P = z; z = g; g = P end; E = true; w = m(42923493, w) end elseif not (x <= 1511516 or x >= 1517356) then if h > 24 and 26 > h then repeat I[1] = q[1]; W[514][13][1] = W[54][bk]; do local P; P = k; k = Y; Y = P end; E = true; w = m(0xee93ab, w) until W[4] end end elseif s == 16 then if x == 245270 then if not (10 ~= h) then W[514][11][1] = dH; W[514][3][1] = W[514][11][1]; W[514][2][1] = W[514][3][1]; V, y, p, d = W[514][20][1], d, y, p; E = true; v = m(25, v) elseif 18 < h and 20 > h then W[514][3][1] = W[514][2][1]; p = W[514][3][1]; if not W[514][2][1] then do local P; P = k; k = t; t = X; X = P; P = Y; Y = y; y = P end; E = true; w = m(0x4, w) else t, O, y, p, k, Y, X, V = X, V, Y, y, t, p, k, O; E = true; v = m(v, 0x11) end elseif 23 == h then if W[101] == 256603 then V = ce; p = V; O, p, Y, V = V, Y, p, O; E = true; w = m(0x15, w) else W[959] = W[101] end elseif h == 2 then W[514][4][1] = (if W[101] == 256603 then W[514][8][1] else W[571])(l[1], Y); l[1] = W[54][dC]; T[1] = ep; W[514][9][1] = (if W[101] == 256603 then l[1] else W[571])(T[1]); return elseif 5 > h and not (h <= 3) then do local P; P = d; d = X; X = P; P = y; y = Y; Y = P end; E = true; v = m(0x2967ca0, v) end elseif not (176166 <= x or 166490 >= x) then if h < 4 and 2 < h then K[1] = not (if not W[120] then N[1] else W); e[1] = K[1]; local gU = K[1]; if gU then W[514][21][1], X, t, u, U, W[514][23][1], c, k = X, g, W[514][21][1], k, y, c, W[514][23][1], u else do local P; U = y; P = g; g = W[514][21][1]; W[514][21][1] = X; X = P end end; E = true; w = m(w, (if gU then 0x5 else 10)) elseif 10 > h and h > 8 then c = W[54][bw]; V = c(n[1]); U = bK; d = (if W[120] then W[562] else U) == (if not W[4] then W[576] else V); W[514][18][1] = not (if not W[4] then W[563] else d); e[1] = W[514][18][1]; t, u, W[514][23][1], c, k = g, k, c, W[514][23][1], u; E = true; v = m(v, 15) elseif not (6 ~= h) then W[514][3][1] = (if W[101] == 256603 then W[542] else W[522]); W[514][3][1] = (if not W[120] then e[1] else W[567]); l[1] = W[514][3][1]; local gV = e[1]; if gV then U, O, c, Y, W[514][21][1], u = W[514][21][1], u, U, O, c, Y else do local P; P = O; O = u; u = P; P = W[514][21][1]; W[514][21][1] = c; c = U; U = P end end; E = true; v = m(v, (if gV then 1316648 else 0x14173b)) end elseif not (623086 <= x or 576810 >= x) then if 5 == h then y = aY; k = (if W[4] then (if W[4] then n[1] else W) ~= y else W[571]); W[514][18][1] = not k; Z = W[514][18][1]; d, Y = Y, d; E = true; w = m(w, 0x1e) elseif h == 27 then W[514][20][1] = (if Z then not W[4] else W[101] == 256603); local ei = W[514][20][1]; t, k, d, V, z, p = (if ei then k else k), (if ei then t else t), (if ei then p else p), (if ei then V else z), (if ei then z else V), (if ei then d else d); E = true; v = m(v, (if ei then 0x18 else 0x13)) elseif h > 2 and h < 4 then do local P; u = d; c = W[514][23][1]; d = t; t = X; X = y; y = W[514][20][1]; W[514][20][1] = W[514][22][1]; W[514][23][1] = k; W[514][22][1] = g; g = z; P = Z; Z = W[514][21][1]; W[514][21][1] = P end; E = true; w = m(w, 0x1f16c92) elseif not (h ~= 8) then do local P; P = Y; Y = W[514][20][1]; W[514][20][1] = P; P = Z; Z = V; V = P end; E = true; v = m(4, v) elseif not (h ~= 12) then V = (if W[101] ~= 256603 then W else W); V = (if W[4] then (930952 + (-930951)) else W[560]); y, z = (-192213 + (192216)), (737672 + (-737671)); W[514][18][1] = z; K[1] = V; W[514][3][1] = (if not W[120] then y else W); e[1], W[514][3][1] = W[514][3][1], W[514][18][1]; p = W[514][3][1]; p, U, X, u = X, y, p, W[514][23][1]; E = true; w = m(w, 0x9dd02e) end elseif not (1405047 ~= x) then if h == 14 then if cb == nil then y = ae(W[514][17][1], W[514][16][1], k); cb = y end; do local P; P = z; z = W[514][23][1]; W[514][23][1] = P end; E = true; v = m(v, 0x12) elseif not (28 ~= h) then W[1011] = W[101] + 807; if cJ == nil then W[514][16][1] = {18, 102, (250 - 23) + 23, 67, 95, 20, 106, (117 - 26) + 26}; y = ''; W[514][17][1] = (47987191 - J); k = {(J - 44961385), (48895125 - J), (44961781 - J), (45539903 - J), (J - 44961337), (44961615 - J), (45010973 - J)} end; do local P; P = O; O = Y; Y = W[514][23][1]; W[514][23][1] = P; P = p; p = g; g = P end; E = true; v = m(v, 0xf) elseif 19 == h then if cJ == nil then y = af(W[514][17][1], W[514][16][1], k); cJ = y end; do local P; t = c; P = W[514][20][1]; W[514][20][1] = W[514][23][1]; W[514][23][1] = P end; E = true; w = m(8, w) elseif 27 == h then if ce == nil then k = {(J - 44961366), (47770336 - J), (44999946 - J), (44961780 - J), (J - 44961322), (45562756 - J), (44961774 - J)}; y = ''; W[514][17][1] = (52814642 - J); W[514][16][1] = {170, 33, 1, (233 - 18) + 18} end; W[514][23][1], d, W[514][21][1], k, V = W[514][21][1], V, W[514][23][1], d, k; E = true; w = m(w, 0x1) elseif not (h <= 25 or h >= 27) then if ce == nil then y = ah(W[514][17][1], V, W[514][16][1]); ce = y end; do local P; c = g; P = y; y = W[514][21][1]; W[514][21][1] = P; P = t; t = W[514][20][1]; W[514][20][1] = P; P = k; k = d; d = P end; E = true; v, w = w, m(v, 49334794) end end elseif s == 3 then if not (x ~= 455696) then if 19 == h then do local P; P = u; u = y; y = P; P = V; V = X; X = P end; E = true; w = m(14, w) elseif h == 29 then g, X = X, g; E = true; v, w = w, m(12, v) elseif not (h <= 16 or h >= 18) then p, W[514][21][1] = 0, 1; X = {}; W[514][18][1] = aU; X[W[514][18][1]] = W[514][1][1]; W[514][18][1] = aL; X[W[514][18][1]] = (if W[4] then W[514][15][1] else W[562]); W[514][18][1] = bq; V = aY; l[1] = V; T[1] = N[1] .. l[1]; X[W[514][18][1]] = (if W[120] then W[519] else T[1]); W[514][18][1] = bf; (if not W[120] then X else W)[(if W[120] then W[552] else W[514][18][1])] = n[1]; do local P; P = g; g = W[514][22][1]; W[514][22][1] = P end; E = true; v = m(v, 37267514) end elseif not (x ~= 143583) then if not (h ~= 29) then repeat T[1] = aY; d = (if not W[120] then W[522] else W[570]); d = (if not W[120] then T[1] ~= n[1] else W[561]); W[514][9][1] = (if d then not W[4] else not W[120]); l[1] = W[514][9][1]; Y, u = u, Y; E = true; w = m(19, w) until W[4] elseif not (h ~= 14) then t = (if l[1] then W[120] else not W[120]); if not t then y, W[514][21][1], V, p = U, V, W[514][21][1], u; E = true; w = m(26, w) else V, W[514][20][1], y, W[514][21][1], u, t, g, p, c, Z, Y, W[514][23][1] = W[514][20][1], Z, U, V, t, O, c, W[514][23][1], Y, W[514][21][1], k, u; E = true; w = m(w, 0x9899fd) end elseif h == 20 then while W[120] do W[962] = W[101] end; K[1] = eD; X = ft; e[1] = X; local ji = (if W[4] then W[514][8][1] else W[533]); W[514][23][1] = ji(K[1], e[1]); K[1] = (if not W[4] then W[576] else W[553]); K[1] = (if W[4] then W[54][dC] else W[523]); do local P; P = c; c = Y; Y = P end; E = true; v = m(v, 0x2) elseif not (h ~= 22) then if W[101] == 256603 then e[1] = ep; W[514][23][1] = K[1](e[1]); return else W[1061] = W[101] end elseif not (h <= 29 or h >= 31) then while W[120] do W[1007] = W[101] end; V, W[514][20][1], u, t, g, Z, Y = W[514][20][1], Z, t, u, Y, V, k; E = true; v, w = m(w, 10000877), v end elseif x == 190529 then if not (h <= 20 or h >= 22) then do local P; P = W[514][21][1]; W[514][21][1] = Y; Y = P; P = k; k = W[514][22][1]; W[514][22][1] = P end; E = true; v = m(30, v) elseif 11 == h then g, k, W[514][22][1], W[514][21][1], c = k, W[514][21][1], c, g, W[514][22][1]; E = true; w = m(w, 27) elseif not (h <= 15) and 17 > h then l[1] = (if W[4] then eD else W[566]); T[1] = dH; W[514][20][1] = (if e[1] ~= (if W[101] == 256603 then T[1] else W) then not W[120] else W[101] ~= 256603); W[514][9][1] = (if W[514][20][1] then not W[4] else W[4]); W[514][3][1] = W[514][9][1]; W[514][2][1] = (if W[120] then W[540] else W); W[514][2][1] = (if W[4] then W[514][3][1] else W[539]); local dP = W[514][9][1]; c, k, U, d, p, W[514][20][1], W[514][22][1] = (if dP then k else k), (if dP then c else c), (if dP then U else p), (if dP then p else U), (if dP then W[514][21][1] else W[514][20][1]), (if dP then W[514][20][1] else W[514][22][1]), (if dP then W[514][22][1] else W[514][21][1]); E = true; w = m(w, (if dP then 0x9 else 8)) elseif not (h <= 24 or h >= 26) then X, W[514][20][1], W[514][22][1], d, p, U, g, O = g, W[514][22][1], p, U, W[514][20][1], d, X, Z; E = true; w = m(0x2acaf3, w) elseif h < 25 and h > 23 then X, V, y, p, d, g, O = g, W[514][20][1], d, y, p, X, Z; E = true; v, w = m(w, 0x2acaeb), v end elseif not (1401601 <= x or 1391017 >= x) then if not (h >= 23) and not (h <= 21) then g, u, O, y, k, Y, V, W[514][20][1], Z, p, W[514][23][1] = c, V, p, X, Z, y, W[514][23][1], k, W[514][21][1], O, u; E = true; v, w = w, m(v, 0x7) elseif h < 12 and h > 10 then repeat W[514][21][1], g, k, Y, W[514][20][1], Z, p = c, p, Z, X, k, W[514][20][1], O; E = true; v = m(v, 22) until W[4] elseif not (17 ~= h) then H[1] = W[54][ce]; W[514][19][1] = ca; local gs, ip = H[1], W[514][19][1]; W[514][7][1] = gs[ip]; W[514][3][1] = (if not W[4] then W[577] else W[536]); W[514][3][1] = (if W[101] == 256603 then W[514][7][1] else W); M[1] = W[514][3][1]; W[514][21][1], g = g, O; E = true; v = m(0xc, v) elseif not (30 <= h or 28 >= h) then q[1] = (if W[120] then W[542] else M[1]); W[514][20][1], t = t, W[514][20][1]; E = true; v, w = m(4886020, w), v end end elseif s == 1 then if not (x <= 145604 or x >= 163497) then if not (h <= 12 or h >= 14) then if bM == nil then t = af(W[514][17][1], W[514][16][1], z); bM = t end; z, Z, g, W[514][21][1], W[514][20][1] = W[514][20][1], d, W[514][21][1], g, z; E = true; v, w = w, m(v, 9) elseif h == 4 then if bj == nil then W[514][16][1] = {(170 - 21) + 21, 69, 4, (94 + 20) - 20, 135}; W[514][17][1] = (J + 5353184); t = ''; W[514][20][1] = {(J - 5222191), (8795917 - J), (5222483 - J), (J - 3995201), (J - 5222139), (J - 5222209), (J - 5204071)} end; W[514][21][1], t, X = X, W[514][21][1], t; E = true; v, w = w, m(0x13, v) elseif h == 23 then W[1001] = W[101] + 428; if bj == nil then X = af(W[514][17][1], W[514][16][1], W[514][20][1]); bj = X end; X, t, p, u = u, p, t, X; E = true; w = m(2, w) elseif not (h ~= 21) then if aU == nil then W[514][17][1] = (11784268 - J); u = ''; W[514][20][1] = {(J - 5222374), (8877898 - J), (5248088 - J), (5222552 - J), (J - 5222180), (5494030 - J), (5222444 - J)}; W[514][16][1] = {(129 - 8) + 8} end; do local P; c = Z; Z = u end; E = true; w = m(w, 25085688) end elseif 1119702 == x then if 7 == h then repeat if dQ == nil then u = ah(W[514][17][1], V, W[514][16][1]); dQ = u end; k, z, Z, W[514][20][1], g = t, W[514][20][1], g, z, Z; E = true; w = m(w, 0x10) until W[4] elseif not (h ~= 23) then if bq == nil then u = ''; W[514][16][1] = {142}; W[514][17][1] = (38705627 - J); V = {(35830642 - J), (J - 35070354), (J - 35786916), (35830542 - J), (35830518 - J), (38718776 - J), (J - 35830454)} end; p, z, u, V = z, p, V, u; E = true; w = m(w, 0x13) elseif 4 == h then if bq == nil then V = ah(W[514][17][1], u, W[514][16][1]); bq = V end; W[514][21][1], g, u = U, u, g; E = true; v = m(v, 25120529) end elseif not (x ~= 389840) then if not (h ~= 14) then if bw == nil then W[514][17][1] = (12981011 - J); W[514][21][1] = ''; g = {(12474995 - J), (13081565 - J), (J - 12432891), (J - 12474805), (J - 12474743), (15627191 - J), (12474967 - J)}; W[514][16][1] = {62, (143 + 14) - 14, (91 - 22) + 22, 6} end; do local P; V = d; P = t; t = W[514][21][1]; W[514][21][1] = P; P = X; X = W[514][20][1]; W[514][20][1] = P end; E = true; v = m(0x18, v) elseif 22 == h then if bw == nil then t = ah(W[514][17][1], g, W[514][16][1]); bw = t end; do local P; Z = p; P = Y; Y = W[514][21][1]; W[514][21][1] = P end; E = true; w = m(0x2, w) elseif 20 == h then if W[101] == 256603 then if aV == nil then W[514][16][1] = {150, 29, 186, 78, (106 + 14) - 14}; t = ''; W[514][17][1] = (J - 9824333); g = {(J - 12474705), (12991165 - J), (J - 12474873), (J - 12473705), (12475045 - J), (J - 12474797), (12534019 - J)} end; g, u, p, X, O, k, W[514][20][1] = k, W[514][20][1], Y, O, X, g, u; E = true; w = m(0x1e, w) else W[1069] = W[101] end elseif not (h ~= 10) then if aV == nil then t = af(W[514][17][1], W[514][16][1], k); aV = t end; t, g = g, t; E = true; v = m(v, 19800761) end elseif x > 1523202 and 1538448 > x then if not (h ~= 30) then do local P; P = O; O = g; g = P; P = W[514][20][1]; W[514][20][1] = y; y = P end; E = true; w = m(2, w) elseif not (28 ~= h) then W[514][11][1] = 3; W[514][22][1] = (if l[1] < (if W[4] then W[514][11][1] else W[568]) then W[101] == 256603 else not W[4]); W[514][21][1] = (if W[514][22][1] then W[101] ~= 256603 else not W[120]); if W[514][21][1] then U, Y, k, y, V = Y, y, V, U, k; E = true; w = m(w, 18) else U, Y, y = Y, y, U; E = true; v = m(24, v) end elseif not (4 ~= h) then W[514][11][1] = W[54][aN]; g = bJ; W[514][22][1] = (if W[120] then W[557] else W[552]); W[514][22][1] = (if W[101] ~= 256603 then W else g); local iR, jC = W[514][11][1], W[514][22][1]; X = iR[jC]; W[514][4][1] = X(l[1]); k, V = V, k; E = true; v = m(v, 10) elseif h == 14 then W[514][11][1] = K[1] + u; K[1] = W[514][11][1]; do local P; d = X; Z = W[514][20][1]; z = g; g = W[514][22][1]; W[514][20][1] = c; W[514][22][1] = U; U = y; X = u; u = O; p = k; k = V; V = Y; Y = W[514][21][1]; W[514][21][1] = W[514][23][1] end; E = true; v = m(v, 56279020) end elseif x > 1357782 and not (x >= 1372715) then if h == 16 then W[514][20][1], Y, X, y, g, W[514][21][1], V, U, W[514][22][1], O, W[514][23][1], k = W[514][23][1], W[514][20][1], W[514][21][1], z, p, X, g, k, y, V, O, U; E = true; w = m(w, 7580428) elseif 24 == h then do local P; P = z; z = W[514][20][1]; W[514][20][1] = P; P = W[514][21][1]; W[514][21][1] = X; X = P end; E = true; v = m(31, v) elseif 7 == h then repeat W[514][20][1], Z, V, g, k, y, W[514][22][1], d, c, O, W[514][23][1], u, Y = W[514][23][1], z, W[514][20][1], y, V, k, p, t, u, g, O, c, U; E = true; v, w = m(w, 46737028), v until W[4] elseif not (h <= 28 or h >= 30) then if W[101] == 256603 then y, W[514][22][1], W[514][23][1] = W[514][23][1], p, y; E = true; v = m(v, 7580419) else W[929] = W[101] end end end elseif s == 13 then if x < 1819433 and 1777659 < x then if not (5 <= h or 3 >= h) then if by == nil then t = ''; W[514][16][1] = {(229 - 27) + 27, 75, (213 + 6) - 6, 50}; U = {(59397799 - J), (J - 57718017), (J - 57718091), (61176125 - J), (57718307 - J), (57762059 - J), (57718365 - J)}; W[514][17][1] = (65209229 - J) end; W[514][21][1], O, g, V = O, W[514][21][1], V, g; E = true; w = m(w, 0x6fa323) end end end else local dv = m(aT, aR); local gx = dv // 32; dv = dv % 32; if 1295739 == gx then if not (dv ~= 14) then local s = (x // 11 + 128985) % 17; if s == 5 then if not (x >= 1296954) and x > 1295711 then if not (9 ~= h) then W[514][21][1], z, u, g, y, W[514][20][1], k, Y, V, t, Z, p, W[514][23][1] = c, g, Y, p, k, t, Z, u, W[514][23][1], O, d, W[514][21][1], V; E = true; w = m(10159728, w) elseif h > 23 and h < 25 then z, d, X, O, u = g, u, Y, d, O; E = true; w = m(w, 12) end end end end end end continue end end end else if not (ac >= 552) then return aF(...) else if ac == 552 then aF = b end end end else if not (ac >= 588) then if 579 == ac then W[4] = not false end else if ac <= 588 then W[(ac - ac) + 831] = ac + 1387 end end end else if ac > 669 then if 696 < ac then if not (ac <= 705) then if 714 < ac then if not (ac >= 732) then if 723 >= ac then W[(623 + 106) - 106] = ac + 8481 end else if not (ac <= 732) then if ac ~= 742 then W = {} end else if not (732 ~= ac) then L = ac + 829 end end end else if ac == 714 then ab = ac ~= 597 end end else if not (ac > 705) then W[ac + 151] = ac + 4444 end end else if ac >= 687 then if 687 >= ac then W[624] = ac + 390 else if ac <= 696 then W[ac - 44] = ac ~= 588 end end else if not (ac > 678) then W[ac + 212] = ac ~= 570 end end end else if 606 >= ac then if not (ac <= 597) then if not (ac < 606) then W[669] = ac ~= 615 end else if 597 <= ac then W[(ac - ac) + 792] = ac + 9890 end end else if not (ac <= 615) then if ac < 642 then if ac < 633 then if 624 == ac then W[101] = 256603 end else if ac ~= 634 then W[ac - 33] = ac + 3373 end end else if ac < 669 then if not (ac >= 651) then if not (ac ~= 642) then W[ac + 182] = ac + 542 end else if 660 <= ac then W[693] = ac ~= 660 else W[770] = ac + 4752 end end else W[(ac - ac) + 763] = ac ~= 588 end end else if ac >= 615 then W[828] = ac ~= 669 end end end end end end end)(bI, bG, bz, bD, ...) end end)(u, S, X, b);
    W[476][4][1] = H[1];
    b[1] = W[476][4][1];
    q = (function(f, bH, a, aj, bQ) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H for ai = 473, 557, 4 do if 509 < ai then if ai < 537 then if ai < 533 then if not (ai < 529) then if not (ai < 529) then W[(ai - ai) + 85] = 361254 end else if not (ai <= 513) then if 521 <= ai then if ai > 521 then if 525 <= ai then W[ai + 175] = ai + 8008 end else if ai ~= 522 then W[ai + 231] = ai + 5046 end end else if not (ai ~= 517) then W[799] = ai ~= 509 end end else if ai >= 513 then W[ai + 331] = ai + 7792 end end end else if not (ai < 533) then W[ai + 320] = ai ~= 553 end end else if 553 <= ai then if ai > 553 then if ai <= 557 then return ab(...) end else if not (ai < 553) then ab = u end end else if not (ai <= 537) then if ai < 549 then if 545 > ai then if not (ai < 541) then W[ai + 65] = ai ~= 505 end else if 545 <= ai then W[(732 + 294) - 294] = ai + 2128 end end else if not (549 ~= ai) then u = function(...) local m = bit32.bxor; local eW, fp, gl, fP, fd, eY, fa, gf, fe, fD, gj, fO, gd, dA, du, eX, fh, fc, es, eF, eR, fL, bU, fK, fb, go, fw, fv, gc, dM local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n = {}, nil, nil, {}, nil, {}, nil, nil, {}, nil, {}, {}, {}, {}, nil, nil, {}, nil, {}, {}, nil, {}, {}, {}, nil, {}, nil, nil, nil, {}, {}, {} W[476] = {}; for ak = 1, 34 do W[476][ak] = {} end; local ao, ay, aC, ax, ba, aa, bm, be = ... W[476][23][1] = aa; W[476][27][1] = bm; W[476][6][1] = be; local E = true local v, aT, w, aR = (if W[78] then 624054 else 3976342376), (if W[85] ~= 361254 then 387137 else 0x94bc326c), 3798571882, (if W[146] then 0x96b3e379 else 1497429) while aT do local J = m(v, w); local x = J // 256; local h = J % 256; if E then local s = (x // 13 + 95135) % 13; if s == 7 then if x == 1467514 then if not (3 ~= h) then if gd == nil then I = {(J - 375683514), (376044360 - J), (375683718 - J), (J - 374090930), (375683704 - J), (375683804 - J), (J - 375666554)}; O = {121, 147, 99, 0, 10, 124, (179 + 29) - 29, 97, 182, 232}; z = (J - 364544836); W[476][32][1] = '' end; Y, H, t, V, u, i = T, t, H, i, I, V; E = true; w = m(30, w) elseif h == 29 then if gd == nil then W[476][32][1] = af(z, O, u); gd = W[476][32][1] end; do local P; P = V; V = W[476][34][1]; W[476][34][1] = P end; E = true; v, w = m(w, 10), v elseif h == 23 then if W[85] == 361254 then if bV == nil then z = (J - 359175174); u = {(J - 375683554), (379118936 - J), (J - 375683474), (378455204 - J), (J - 375683374), (J - 375683458), (J - 375636592)}; W[476][32][1] = ''; O = {20, 197, 113, (121 - 6) + 6, 192} end; W[476][32][1], z, R, H = H, R, z, W[476][32][1]; E = true; w = m(0x17989505, w) else W[1093] = W[85] end end elseif not (x ~= 1086253) then if not (h ~= 6) then if aU == nil then z = ae(I, O, t); aU = z end; do local P; W[476][32][1] = z; z = T; P = t; t = W[476][34][1]; W[476][34][1] = i; i = P end; E = true; v = m(0x1d, v) elseif not (28 <= h or 26 >= h) then W[958] = W[85] + 552; if bM == nil then W[476][32][1] = ''; I = (J - 275366705); O = {187, (200 + 29) - 29, 86, 206, 169, 115, (55 - 11) + 11, 227, 245, 195}; i = {(J - 275595214), (J - 278080714), (J - 278080792), (278171464 - J), (J - 278080630), (J - 278053432), (J - 278080646)} end; T, B, R = u, R, B; E = true; v = m(v, 0x1e) elseif not (5 ~= h) then if bM == nil then W[476][32][1] = ae(I, O, i); bM = W[476][32][1] end; do local P; C = B; P = z; z = I; I = i; i = t; t = P end; E = true; w = m(w, 0x6f75706) end elseif not (x <= 98136) and x < 122384 then if 8 == h then if cR == nil then l = ah(H, W[476][33][1], O); cR = l end; do local P; P = H; H = i; i = P; P = W[476][34][1]; W[476][34][1] = W[476][33][1]; W[476][33][1] = P; P = O; O = B; B = P end; E = true; v = m(v, 22) elseif not (30 ~= h) then if go == nil then B = {(249 + 11) - 11, 70, (18 + 15) - 15, 255, (234 - 9) + 9, 245, 40, 209, 2, 215, 18, (54 - 10) + 10}; i = (J - 29408020); l = ''; W[476][34][1] = {(J - 31299919), (33446193 - J), (J - 31260917), (J - 31299961), (J - 31300041), (32629359 - J), (J - 31299931)} end; W[476][32][1], I, Y = Y, W[476][34][1], W[476][32][1]; E = true; v, w = w, m(0xe56780e, v) end end elseif s == 9 then if not (x <= 533819 or x >= 551380) then if h == 24 then do local P; W[476][33][1] = u; u = R; R = B; P = Y; Y = W[476][32][1]; W[476][32][1] = P; P = V; V = z; z = P end; E = true; v, w = w, m(0x13, v) elseif not (h <= 17 or h >= 19) then V, R, W[476][33][1], u, t, z = z, W[476][33][1], t, R, u, V; E = true; v = m(0x1ec7561d, v) elseif not (h >= 12) and not (h <= 10) then W[476][4][1] = {}; W[476][15][1] = W[476][4][1]; W[476][25][1] = W[476][15][1]; W[476][33][1], t = t, W[476][33][1]; E = true; v = m(v, 0x1ec75604) end elseif x == 1962198 then if not (h ~= 18) then if fw == nil then B = ah(O, W[476][32][1], V); fw = B end; V, z, W[476][31][1], i, B, u = H, I, i, V, u, B; E = true; w = m(7, w) elseif 20 < h and 22 > h then if eW == nil then W[476][32][1] = {(J - 500062014), (502322812 - J), (J - 502322596), (504239826 - J), (J - 502322536), (502342462 - J), (502322860 - J)}; u = ''; i = {(172 - 24) + 24, 168, 255, 76, 184, (107 - 19) + 19, 197, 120, (210 - 7) + 7, (141 - 6) + 6, 145, (57 + 24) - 24, 51, 204, 143, 246}; O = (J - 493505774) end; l, W[476][32][1], z, O, W[476][34][1], i = z, W[476][34][1], l, i, W[476][32][1], O; E = true; v = m(v, 28) elseif h < 10 and 8 < h then if eW == nil then u = ae(i, O, W[476][34][1]); eW = u end; i, W[476][34][1], W[476][31][1], T, I = T, W[476][31][1], W[476][34][1], i, u; E = true; v = m(0x9c2b507, v) end elseif not (x <= 317592) and x < 432502 then if not (h ~= 17) then u, W[476][34][1], W[476][33][1], I, T, t, i, B = W[476][34][1], u, I, W[476][33][1], t, T, B, i; E = true; w = m(0x10, w) elseif not (25 ~= h) then M[1] = W[119][aV]; d[1] = (function(gK, eG, eO, ec, dW, az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, bH, a, aj) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b for ar = 562, 682, 6 do if 616 >= ar then if ar > 604 then if 616 > ar then if ar <= 610 then W[ar - 3] = ar ~= 586 end else if ar ~= 617 then W[ar + 90] = ar + 7080 end end else if not (ar > 580) then if not (ar > 574) then if 574 <= ar then W = {} else if ar > 562 then L = ar - ar + 1 else if ar ~= 563 then L = ar - ar + 0 end end end else if ar ~= 581 then W[ar + 211] = ar ~= 568 end end else if ar <= 592 then if 592 > ar then if not (ar ~= 586) then L = ar + 620 end else W[(ar - ar) + 689] = ar + 5897 end else if 604 > ar then if not (ar < 598) then W[732] = ar + 8822 end else ab = ar ~= 652 end end end end else if 640 < ar then if ar < 670 then if not (ar <= 646) then if ar >= 664 then if not (ar > 664) then W[ar - 48] = ar + 5245 end else if not (ar >= 658) then if not (ar < 652) then W[128] = ar == ar end else W[744] = ar + 6904 end end else if ar ~= 647 then W[ar - 17] = ar ~= 562 end end else if ar > 670 then if not (ar < 682) then if not (682 ~= ar) then return Z(...) end else if 676 == ar then Z = Y end end else if 670 >= ar then Y = function(...) local m = bit32.bxor; local fo local o, Y, u, Z, l, b, B, H, c, I, S, y, e = {}, {}, nil, nil, nil, nil, nil, nil, {}, {}, nil, nil, {} W[350] = {}; for ak = 1, 3 do W[350][ak] = {} end; local i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao = ... local X, t = (if not W[132] then 0xf0780339 else 663917), 4202122095 repeat local J = m(X, t); local x = J % 33554432; local h = J // 33554432; local s = (x + 448800) % 11; if s == 8 then if 1001558 == x then if not (5 ~= h) then W[9] = getfenv(); W[188] = string; W[148] = string.char; y, W[350][1][1], b, Z, I[1], c[1] = b, Z, y, l, c[1], I[1]; t = m(t, 1006632960) elseif not (h ~= 27) then W[199] = W[148](((196 + 256 - 94) - (((196 + 256 - 94)) // 256) * 256), ((3 + 256 - 148) - (((3 + 256 - 148)) // 256) * 256), ((26 + 256 - 168) - (((26 + 256 - 168)) // 256) * 256), ((149 + 256 - 40) - (((149 + 256 - 40)) // 256) * 256), ((73 + 256 - 232) - (((73 + 256 - 232)) // 256) * 256), ((243 + 256 - 127) - (((243 + 256 - 127)) // 256) * 256)); W[129] = W[188][W[199]]; do local P; W[350][2][1] = e[1]; W[350][3][1] = W[350][1][1]; e[1] = I[1]; I[1] = S end; t = m(t, 203376707) end end elseif s == 10 then if not (567442 <= x or 519001 >= x) then if 29 == h then if bU == nil then W[350][2][1] = ad(I[1], W[350][3][1], b); bU = W[350][2][1] end; do local P; W[350][1][1] = Z; P = I[1]; I[1] = W[350][3][1]; W[350][3][1] = P; P = W[350][2][1]; W[350][2][1] = o[1]; o[1] = P end; X = m(0x1c000000, X) elseif h == 19 then Y[1] = (if not W[132] then W[395] else W); Y[1] = (if W[128] then W[9][bU] else W[372]); W[350][2][1] = W[9][dM]; e[1] = {}; y = {}; B = fo; l = B; H = (function(bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, dD) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c, I, S for f = 489, 649, 8 do if 569 > f then if 505 >= f then if 497 <= f then if f < 505 then if f ~= 498 then W[f + 313] = f ~= 649 end else if not (f > 505) then L = f + 669 end end else if not (f < 489) then W = {} end end else if not (f >= 529) then if f > 513 then if f >= 521 then W[f + 212] = f + 8578 end else W[790] = f + 2598 end else if f >= 545 then if 545 >= f then if 545 <= f then W[(793 + 319) - 319] = f + 1117 end else if f >= 561 then if 561 == f then W[(f - f) + 612] = f ~= 577 end else if f ~= 554 then W[(715 + 86) - 86] = f + 8521 end end end else if f >= 537 then if 537 >= f then W[f + 160] = f + 7822 end else if not (f < 529) then ab = f ~= 513 end end end end end else if f > 593 then if not (f > 617) then if 609 >= f then if 601 < f then if 609 >= f then W[609] = f ~= 553 end else if 601 >= f then W[(605 + 342) - 342] = f + 5108 end end else if f ~= 618 then W[f - 462] = not true end end else if 649 > f then if not (f < 633) then if f < 641 then if f ~= 634 then I = function(...) local m = bit32.bxor; local eQ local o, Y, u, Z, l, b, B, H, c, I, S = nil, nil, nil, nil, nil, nil, nil, nil, {}, {}, nil W[443] = {}; for ak = 1, 3 do W[443][ak] = {} end; local k, U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR = ... local y, O = 0xa4285c50, 0xac12c3cf while true do local J = m(y, O); local x = J // 128; local h = J % 128; if x <= 1078591 then if not (h ~= 31) then W[82] = getfenv(); W[214] = string; W[31] = string.char; H, b, S, W[443][3][1], B = S, B, H, o, b; y, O = O, m(0x4, y) elseif not (h <= 24) and not (h >= 28) then W[43] = W[31](((204 + 256 - 102) - (((204 + 256 - 102)) // 256) * 256), ((72 + 256 - 217) - (((72 + 256 - 217)) // 256) * 256), ((211 + 256 - 97) - (((211 + 256 - 97)) // 256) * 256), ((39 + 256 - 186) - (((39 + 256 - 186)) // 256) * 256), ((185 + 256 - 88) - (((185 + 256 - 88)) // 256) * 256), ((185 + 256 - 69) - (((185 + 256 - 69)) // 256) * 256)); W[191] = W[214][W[43]]; I[1], W[443][1][1], Z, u, B = u, l, I[1], B, Z; O = m(O, 0x9) elseif 18 == h then if eQ == nil then Z = (140007387 - J); c[1] = ''; W[443][3][1] = {(138437227 - J), (J - 138059547), (J - 138059423), (141162575 - J), (138059745 - J), (138066579 - J), (J - 138059441)}; S = {144, 8} end; u, W[443][1][1], c[1], b, W[443][3][1] = W[443][1][1], b, W[443][3][1], u, c[1]; O = m(31, O) elseif not (15 <= h or 0 >= h) then if eQ == nil then W[443][3][1] = ae(Z, S, c[1]); eQ = W[443][3][1] end; do local P; W[443][2][1] = c[1]; P = W[443][3][1]; W[443][3][1] = S; S = P end; y = m(0x15, y) elseif not (h ~= 24) then H = R[1]; I[1] = eQ; W[443][1][1] = (-512141 + (512166)); u = W[443][1][1]; Y = H(I[1], u); return end end end end end else if f <= 641 then ab = I end end else if 625 == f then W[f + 53] = f ~= 649 end end else return ab(...) end end else if f <= 569 then if f == 569 then W[f - 490] = 799447 end else if f > 577 then if f >= 593 then if f ~= 594 then end else if 585 == f then W[f + 238] = f + 3566 end end else if f ~= 578 then W[(9 + 110) - 110] = true end end end end end end end)(bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, dD, ...) end end)(i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao); local hB, kg, hr = y, l, H; hB[kg] = hr; l = Y[1](W[350][2][1](e[1], y)); return end end elseif s == 0 then if not (x <= 1031564 or x >= 1049494) then if 29 == h then repeat if fo == nil then W[350][3][1] = {226, 144, (149 - 20) + 20, 90, 23, 227, 219, 55, 168, 252}; c[1] = ''; o[1] = {(J - 974127062), (975883522 - J), (974127174 - J), (J - 970749626), (974127248 - J), (J - 974126886), (J - 974102062)}; b = (J - 960247157) end; l, e[1], W[350][2][1], c[1], I[1] = W[350][2][1], I[1], o[1], e[1], c[1]; X = m(704643072, X) until W[128] elseif h == 8 then repeat if fo == nil then I[1] = af(b, W[350][3][1], W[350][2][1]); fo = I[1] end; o[1], Z, b = u, b, Z; t = m(905969664, t) until W[128] elseif h == 19 then W[961] = W[130] + 202; if dM == nil then Z = (J - 624326106); W[350][3][1] = {(49 + 8) - 8, 103, 166, (64 - 12) + 12, (171 - 23) + 23, 6, (198 + 20) - 20, (56 + 1) - 1, 91, (124 + 18) - 18, (86 - 7) + 7, 20}; W[350][2][1] = {(638583020 - J), (J - 638094210), (J - 638551362), (J - 638582566), (638582968 - J), (641640530 - J), (638583036 - J)}; I[1] = '' end; b, Z = Z, b; X, t = t, m(X, 0x30000000) elseif h == 11 then if dM == nil then I[1] = ah(b, W[350][2][1], W[350][3][1]); dM = I[1] end; do local P; P = I[1]; I[1] = W[350][2][1]; W[350][2][1] = P end; t = m(t, 0x34000000) elseif 17 == h then if bU == nil then W[350][3][1] = {43, 28, 55, 60, (241 - 17) + 17, 55, (214 + 16) - 16, 75, 98, 68}; I[1] = {(J - 571473712), (J - 571473932), (571718618 - J), (J - 571469280), (573352750 - J), (J - 571473758), (J - 571473700)}; b = (585441343 - J); W[350][2][1] = '' end; o[1], Y[1] = Y[1], o[1]; X = m(404221135, X) end end end continue until false end end end end else if ar < 640 then if 628 >= ar then if not (ar > 622) then if ar ~= 623 then W[ar + 232] = ar ~= 574 end else if not (ar < 628) then W[(132 + 291) - 291] = ar ~= ar end end else if 634 <= ar then W[ar + 60] = ar + 4045 end end else if ar ~= 641 then W[(ar - ar) + 130] = 507102 end end end end end end)(gK, eG, eO, ec, dW, az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, bH, a, aj, ...) end end)(W[476][23], W[476][27], ao, ay, aC, y, W[476][3], q, ax, k, W[476][19], W[476][8], p, X, ba, W[476][6], W[476][28], N, K, U); local hY = (if not W[78] then M[1] else W[511]); W[476][11][1] = hY(d[1]); u, W[476][34][1], W[476][33][1], I, i, B = W[476][34][1], u, I, W[476][33][1], B, i; E = true; w = m(w, 0x18) elseif h == 1 then M[1] = W[119][es]; W[476][15][1] = M[1]; d[1] = W[476][15][1]; if M[1] then l, W[476][33][1], C, O, W[476][31][1] = W[476][33][1], l, O, C, R; E = true; w = m(w, 192092940) else l, W[476][33][1], B, C, O, V, W[476][31][1] = W[476][33][1], l, V, O, C, B, R; E = true; v = m(192092943, v) end end elseif not (x <= 1966133) and not (x >= 1972483) then if not (h ~= 17) then if aL == nil then Y = ah(W[476][31][1], W[476][34][1], B); aL = Y end; t, z, W[476][34][1], R, W[476][33][1], I = I, R, W[476][33][1], z, W[476][34][1], t; E = true; w = m(0x7, w) elseif h == 22 then if du == nil then B = {181, 90, 187, (250 + 30) - 30, 222, 134, 191, (216 + 26) - 26, (24 - 13) + 13, 84, 43, 179, (102 + 10) - 10, 197, 84, 252}; W[476][31][1] = (509627128 - J); W[476][33][1] = {(504832393 - J), (J - 504832113), (505357191 - J), (J - 504814863), (508358943 - J), (504832487 - J), (504832399 - J)}; Y = '' end; do local P; P = l; l = I; I = P; P = z; z = V; V = P end; E = true; w = m(0x314511e, w) end elseif 532624 == x then if not (2 ~= h) then if bd == nil then l = ah(O, T, W[476][33][1]); bd = l end; do local P; R = i; I = t; P = l; l = W[476][32][1]; W[476][32][1] = P end; E = true; v = m(v, 29) elseif not (h ~= 31) then if fh == nil then W[476][33][1] = {(171 - 5) + 5, 66, (8 + 3) - 3, 90}; O = (137304479 - J); W[476][32][1] = ''; T = {(J - 136351638), (136351952 - J), (136858710 - J), (136367284 - J), (139405104 - J), (136351956 - J), (J - 136351578)} end; do local P; P = Y; Y = u; u = P; P = R; R = T; T = P end; E = true; v, w = w, m(v, 0x13) elseif not (h <= 11 or h >= 13) then if fh == nil then W[476][32][1] = ad(R, W[476][33][1], O); fh = W[476][32][1] end; z, W[476][32][1], W[476][31][1], Y, T = W[476][31][1], Y, z, T, W[476][32][1]; E = true; w = m(3, w) elseif 15 == h then if fp == nil then W[476][33][1] = {242, (32 + 23) - 23, 239, 115, 72, 115}; O = (J - 121204260); T = ''; R = {(J - 136351598), (J - 136351604), (140163948 - J), (136367394 - J), (138297268 - J), (136351878 - J), (136351948 - J)} end; C, W[476][31][1], I, t = W[476][34][1], I, W[476][31][1], B; E = true; v, w = m(w, 188428560), v end elseif not (1521618 ~= x) then if not (11 ~= h) then repeat if dA == nil then O = ''; l = {(255 - 20) + 20, 17, 92, (175 + 27) - 27, (23 + 4) - 4, (66 + 26) - 26}; t = {(390348080 - J), (389534436 - J), (389534442 - J), (389801796 - J), (J - 389534104), (389557210 - J), (J - 389533986)}; z = (J - 382622268) end; do local P; B = W[476][34][1]; P = V; V = i; i = P; P = H; H = Y; Y = l; l = P end; E = true; w = m(w, 0x1) until W[146] elseif not (h ~= 10) then if dA == nil then O = ae(z, Y, t); dA = O end; O, Y, T, V, I = I, H, V, Y, O; E = true; v = m(v, 15) elseif 5 == h then if fb == nil then z = (J - 385357293); t = {(389534304 - J), (J - 387305792), (389574858 - J), (J - 389534044), (389534322 - J), (392091138 - J), (389534400 - J)}; V = {19, 188, 137, 166, 143}; I = '' end; do local P; W[476][34][1] = W[476][32][1]; P = u; u = z; z = P; P = i; i = l; l = P end; E = true; w = m(246094350, w) end elseif not (x <= 1521758 or x >= 1565557) then if not (21 ~= h) then W[476][34][1], I, l, R, O, W[476][32][1], T, B, W[476][31][1], u = W[476][32][1], R, W[476][34][1], I, B, W[476][31][1], l, O, u, H; E = true; w = m(w, 0x16) elseif not (h ~= 26) then W[476][34][1], H, O, T, B = H, W[476][34][1], B, l, O; E = true; v = m(8, v) elseif not (h ~= 18) then do local P; l = T; P = H; H = W[476][32][1]; W[476][32][1] = W[476][34][1]; W[476][34][1] = C; C = P; P = B; B = O; O = P end; E = true; v = m(v, 171073306) elseif h == 3 then B, H, I = I, C, B; E = true; v = m(8, v) elseif 11 == h then do local P; P = i; i = l; l = P end; E = true; w = m(w, 328620820) end end elseif s == 5 then if 122751 == x then if h == 6 then i = cr; W[476][10][1] = (if W[146] then z else W[507])(W[476][22][1], i); R = cM; W[476][16][1] = W[476][10][1][R]; W[476][9][1] = cO; W[476][15][1] = W[476][9][1]; W[476][31][1] = W[476][15][1]; W[476][14][1] = W[476][16][1][(if W[85] == 361254 then W[476][31][1] else W[534])]; W[476][15][1] = Z[1]; t = W[476][15][1]; W[476][30][1] = (if not W[78] then W[508] else W[500]); W[476][30][1] = (if W[85] ~= 361254 then W[504] else not Z[1]); if W[476][30][1] then z, i = i, z; E = true; v = m(v, 29) else do local P; P = T; T = V; V = P; P = i; i = z; z = P end; E = true; v = m(26, v) end elseif 27 == h then W[476][29][1] = cR; W[476][15][1] = (if not W[78] then W else W[491]); W[476][15][1] = (if W[78] then W[523] else W[476][29][1]); t = W[476][15][1]; V, T = T, V; E = true; v = m(v, 0x7) elseif h == 28 then return W[476][14][1](W[476][16][1], t) elseif h > 3 and 5 > h then do local P; P = W[476][32][1]; W[476][32][1] = T; T = B; B = P end; E = true; w = m(482870287, w) end elseif not (x ~= 1042785) then if not (h >= 27) and h > 25 then do local P; W[476][32][1] = H; H = C; C = W[476][33][1]; O = I; I = l; l = u; u = B; B = W[476][34][1]; P = W[476][31][1]; W[476][31][1] = t; t = P end; E = true; w = m(0xea39802, w) elseif h == 4 then W[476][9][1] = (if W[85] == 361254 then eR else W[517]); W[476][15][1] = W[476][9][1]; M[1], d[1] = W[476][15][1], (-548978 + (548988)); W[476][11][1] = W[476][3][1](M[1], d[1]); do local P; W[476][32][1] = H; H = B; B = W[476][34][1]; P = R; R = l; l = P end; E = true; v = m(v, 7) elseif h == 3 then do local P; O = l; l = u; u = W[476][33][1]; P = I; I = R; R = P; P = C; C = H; H = P end; E = true; v = m(v, 245602331) end elseif 1432506 == x then if 8 == h then while W[78] do W[930] = W[85] end; if eF == nil then l = {135, 61, (238 + 6) - 6, 46, (213 - 14) + 14, 43, (218 + 20) - 20, 213, 34, 195, 137, 160, 54}; t = {(366721645 - J), (369014205 - J), (366721713 - J), (368685891 - J), (366721623 - J), (J - 366721395), (J - 366668139)}; H = (J - 355779875); R = '' end; W[476][32][1], z, Y = Y, O, W[476][32][1]; E = true; w = m(w, 9) elseif not (h >= 2) and not (h <= 0) then if eF == nil then R = af(H, l, t); eF = R end; do local P; P = u; u = W[476][33][1]; W[476][33][1] = P; P = B; B = T; T = P end; E = true; w = m(w, 8) elseif not (h ~= 9) then if fK == nil then t = {(J - 366721392), (J - 366721374), (367655474 - J), (J - 366687370), (366869938 - J), (366721722 - J), (J - 366721368)}; l = {201, 157, 73, (104 + 26) - 26, 138, 226, 92, 237, 56, 236, 130, 109, 103}; R = ''; H = (J - 363357481) end; do local P; P = C; C = T; T = i; i = P; P = t; t = B; B = P end; E = true; v = m(v, 0x10) elseif 25 == h then if fK == nil then R = ad(B, l, H); fK = R end; do local P; P = V; V = t; t = P; P = W[476][33][1]; W[476][33][1] = W[476][32][1]; W[476][32][1] = T; T = P end; E = true; w = m(95543300, w) end elseif 84729 == x then if h == 24 then M[1] = W[119][eF]; W[476][15][1] = M[1]; d[1] = W[476][15][1]; if M[1] then do local P; Y = C; C = I; P = W[476][31][1]; W[476][31][1] = T; T = P; P = i; i = H; H = P end; E = true; v = m(v, 23) else do local P; Y = C; C = I; P = T; T = W[476][31][1]; W[476][31][1] = P; P = i; i = H; H = W[476][32][1]; W[476][32][1] = l; l = P end; E = true; v = m(16, v) end elseif 15 == h then W[476][11][1] = W[119][eF]; S[1] = W[119][bU]; o[1] = (if W[85] ~= 361254 then W[498] else W[476][11][1])(S[1]); W[476][15][1] = o[1]; d[1] = (if W[146] then W[517] else W); d[1] = (if not W[78] then W[476][15][1] else W[495]); do local P; P = l; l = H; H = W[476][32][1]; W[476][32][1] = P end; E = true; w = m(7, w) elseif h == 8 then W[476][30][1] = (if d[1] then W[78] else W[146]); if W[476][30][1] then W[476][32][1], R, O, B, I, Y, W[476][34][1], W[476][31][1], t = O, B, Y, t, l, W[476][32][1], W[476][31][1], T, R; E = true; v = m(474012934, v) else do local P; I = l; P = Y; Y = O; O = P end; E = true; v = m(13, v) end elseif not (h ~= 5) then M[1] = (if W[85] == 361254 then W[484] else W[480]); M[1] = (if not W[146] then W[528] else fL); d[1] = (-440190 + (440200)); local gE = W[476][3][1]; W[476][11][1] = gE(M[1], d[1]); R, W[476][34][1], W[476][31][1], B = B, W[476][31][1], T, R; E = true; w = m(w, 0x1c40dd06) end elseif not (x <= 1467623 or x >= 1483379) then if h == 31 then if es == nil then z = af(W[476][32][1], O, t); es = z end; W[476][31][1], W[476][32][1], W[476][34][1] = i, W[476][34][1], W[476][32][1]; E = true; w = m(w, 0x3) elseif not (h <= 27) and 29 > h then if aU == nil then O = {(11 + 15) - 15}; z = ''; t = {(375915215 - J), (J - 375893325), (375893699 - J), (378879429 - J), (J - 375893325), (J - 375842449), (375893759 - J)}; W[476][34][1] = (J - 366984861) end; i, W[476][34][1], W[476][33][1], I, V = V, I, W[476][32][1], W[476][34][1], W[476][33][1]; E = true; w = m(w, 116687642) end end elseif s == 6 then if not (1943982 <= x or 1903701 >= x) then if 11 == h then repeat do local P; Y = C; P = t; t = O; O = P end; E = true; v = m(v, 0x3) until W[146] elseif not (8 ~= h) then b[1] = W[119][bU]; W[476][9][1] = (if not W[78] then bf else W[495]); n[1] = W[476][9][1]; e[1] = W[476][7][1][(if not W[78] then n[1] else W[509])]; g[1] = b[1](e[1]); n[1] = bq; local eP, gA = W[476][7][1], n[1]; e[1] = eP[gA]; W[476][15][1] = e[1]; c[1] = (if W[85] ~= 361254 then W[479] else W[522]); c[1] = (if not W[146] then W[477] else W[476][15][1]); W[476][30][1] = not (if W[146] then e[1] else W[519]); if W[476][30][1] then T, l, W[476][34][1], O, u, H = O, W[476][34][1], l, T, H, u; E = true; v = m(0x1034a507, v) else do local P; I = W[476][34][1]; W[476][34][1] = l; P = H; H = u; u = W[476][31][1]; W[476][31][1] = P; P = O; O = T; T = P; P = W[476][32][1]; W[476][32][1] = R; R = P end; E = true; v = m(v, 0xe63ae01) end end elseif 1134400 == x then if not (h ~= 16) then while W[78] do W[944] = W[85] end; if cr == nil then R = ah(V, W[476][33][1], l); cr = R end; do local P; P = l; l = W[476][32][1]; W[476][32][1] = P end; E = true; v = m(0x7, v) elseif 23 == h then if ce == nil then R = ''; V = (J - 290190882); W[476][33][1] = {(290406526 - J), (293937716 - J), (290441378 - J), (290406578 - J), (J - 290406260), (293358232 - J), (J - 290406304)}; W[476][32][1] = {(43 - 4) + 4, 214, (247 - 17) + 17, 77} end; W[476][31][1], i, B, C, u = u, B, i, Y, C; E = true; v, w = w, m(0x15, v) elseif not (h >= 3) and not (h <= 1) then if ce == nil then R = ah(V, W[476][33][1], W[476][32][1]); ce = R end; do local P; P = W[476][31][1]; W[476][31][1] = l; l = P; P = V; V = t; t = P end; E = true; w = m(0x5ce461d, w) end elseif not (x ~= 1628054) then if not (15 ~= h) then if dl == nil then i = (428199211 - J); H = {2, 85, (24 - 8) + 8, 53, 28, (193 + 25) - 25, (194 - 19) + 19}; t = ''; W[476][34][1] = {(416781908 - J), (417859846 - J), (416846728 - J), (J - 416781756), (J - 416781804), (419443744 - J), (J - 416781626)} end; W[476][32][1], u, C, B, W[476][33][1], T = B, W[476][33][1], T, W[476][32][1], u, C; E = true; w = m(w, 28) elseif not (h ~= 19) then if dl == nil then t = ah(i, W[476][34][1], H); dl = t end; do local P; R = z; I = W[476][32][1]; z = B; B = H; V = O; P = T; T = C; C = P end; E = true; w = m(w, 20) elseif 7 == h then if aL == nil then t = ''; i = (419163206 - J); W[476][34][1] = {(416782052 - J), (418393666 - J), (J - 416776496), (416782084 - J), (416781890 - J), (419028788 - J), (416782068 - J)}; B = {154} end; do local P; W[476][31][1] = i; P = l; l = z; z = P; P = t; t = Y; Y = P end; E = true; w = m(w, 113293078) end elseif 483580 == x then if not (25 ~= h) then return end elseif 974014 == x then if h == 25 then if dM == nil then T = ae(W[476][33][1], I, C); dM = T end; do local P; z = t; P = R; R = O; O = P end; E = true; v = m(0x6, v) elseif not (h ~= 31) then if eR == nil then W[476][33][1] = (258808773 - J); C = {(J - 249347438), (249347750 - J), (252485162 - J), (J - 249308824), (252782480 - J), (J - 249347372), (J - 249347420)}; I = {140, (222 - 8) + 8}; T = '' end; do local P; t = W[476][31][1]; W[476][31][1] = W[476][32][1]; P = W[476][33][1]; W[476][33][1] = C; C = P end; E = true; v = m(13, v) elseif not (h ~= 18) then if eR == nil then T = ad(W[476][33][1], I, C); eR = T end; do local P; P = W[476][33][1]; W[476][33][1] = t; t = P; P = z; z = B; B = P; P = V; V = O; O = P end; E = true; w = m(w, 31) elseif not (13 ~= h) then if bW == nil then t = {(249347642 - J), (249347806 - J), (J - 245770168), (249379544 - J), (252124106 - J), (J - 249347534), (249347850 - J)}; T = ''; C = (254002783 - J); I = {236, 183, (194 + 21) - 21, (168 - 5) + 5, 71, (184 + 31) - 31, (15 + 1) - 1, 203, 59} end; do local P; P = T; T = C; C = P end; E = true; v = m(v, 0xe) elseif 3 == h then if bW == nil then C = ad(t, I, T); bW = C end; W[476][33][1], T, i, u, R, l, z = z, W[476][33][1], V, R, u, I, T; E = true; v, w = w, m(0xf7b11b, v) end end elseif s == 11 then if not (x ~= 1192763) then if not (h ~= 24) then if fL == nil then B = ''; W[476][34][1] = {(J - 305347301), (306241129 - J), (305347441 - J), (J - 302818397), (305347461 - J), (305347491 - J), (J - 305299395)}; i = (J - 304887261); T = {115, 152} end; do local P; P = T; T = H; H = P; P = B; B = W[476][33][1]; W[476][33][1] = P end; E = true; w = m(9, w) elseif h == 17 then if fL == nil then W[476][33][1] = af(i, H, W[476][34][1]); fL = W[476][33][1] end; do local P; C = V; P = t; t = l; l = W[476][33][1]; W[476][33][1] = P end; E = true; v = m(v, 25) elseif h == 8 then while W[78] do W[1059] = W[85] end; if dQ == nil then H = {192, (163 - 10) + 10, 45, 213, (142 - 23) + 23, 248, 201, 34, 211, 75, 211, 164}; i = (308738889 - J); W[476][34][1] = {(305347405 - J), (307182997 - J), (J - 305347333), (308635813 - J), (J - 305347303), (305347513 - J), (J - 305304411)}; l = '' end; O, W[476][32][1] = W[476][32][1], O; E = true; w = m(w, 4) elseif h == 12 then if dQ == nil then l = af(i, H, W[476][34][1]); dQ = l end; do local P; P = t; t = l; l = z; z = O; O = P end; E = true; v, w = w, m(v, 182758659) end elseif 786158 == x then if 5 == h then W[476][33][1], T, u, t, V, W[476][31][1], C, i, H, z, O, W[476][32][1] = W[476][31][1], C, V, O, i, W[476][33][1], u, W[476][32][1], z, T, t, H; E = true; w = m(w, 113910812) elseif 12 == h then do local P; P = C; C = u; u = P; P = z; z = V; V = P end; E = true; v = m(25, v) elseif not (22 <= h or 20 >= h) then W[476][2][1] = W[476][5][1]; c[1][W[476][33][1]] = (if W[85] ~= 361254 then W[514] else W[476][2][1]); do local P; P = T; T = u; u = P; P = V; V = i; i = P end; E = true; v = m(v, 0xd) elseif 24 == h then C, Y, V, i, l, u, t, z, W[476][32][1], T, H = T, l, u, V, W[476][31][1], C, W[476][32][1], H, z, t, i; E = true; v = m(v, 0x1d0aae04) end end elseif s == 4 then if x == 757165 then if h > 23 and 25 > h then repeat if gf == nil then R = ad(W[476][33][1], V, t); gf = R end; i, H, Y, t, W[476][33][1], W[476][32][1], O = H, i, W[476][31][1], O, W[476][32][1], W[476][33][1], t; E = true; v, w = w, m(v, 15) until W[146] elseif h == 23 then if fw == nil then W[476][32][1] = {(193834400 - J), (J - 191831510), (J - 193821646), (J - 193834202), (J - 193834252), (194278532 - J), (J - 193834186)}; O = (197940797 - J); V = {44, 211, 96, 100}; R = '' end; do local P; B = R; W[476][34][1] = Y; P = C; C = l; l = P; P = T; T = H; H = i; i = P end; E = true; w = m(w, 377322245) end elseif not (928527 ~= x) then if not (24 ~= h) then if gl == nil then C = ''; l = {186, 72, 116, (174 - 17) + 17, 227, 250, 82}; z = (J - 234846000); t = {(J - 237292345), (237703055 - J), (J - 237702689), (237917969 - J), (J - 237702797), (237717001 - J), (237703033 - J)} end; do local P; V = H; W[476][32][1] = W[476][31][1]; H = z; P = C; C = u; u = R; R = P end; E = true; v = m(v, 6) elseif not (31 <= h or 29 >= h) then if gl == nil then R = ae(H, l, t); gl = R end; u, W[476][32][1] = W[476][32][1], u; E = true; v = m(v, 468759830) end elseif x == 931906 then if h == 27 then do local P; B = I; P = l; l = t; t = H; H = P end; E = true; w = m(0x14, w) elseif h == 15 then while W[78] do W[918] = W[85] end; W[476][8][1] = (function(ec, dW, az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS for r = 304, 352, 3 do if r <= 331 then if r <= 322 then if r >= 313 then if not (r < 322) then if not (r < 322) then W[(r - r) + 843] = r + 7160 end else if r >= 316 then if not (r < 319) then if r <= 319 then L = r + 578 end else if 316 <= r then W[r + 495] = r + 8806 end end else if 313 >= r then W[r + 556] = r + 4024 end end end else if 307 <= r then if r > 307 then W = {} else L = r - r + 0 end else if not (r < 304) then L = r - r + 1 end end end else if not (r >= 328) then ab = r ~= 343 else if r > 328 then W[r - 220] = 898299 else if 328 == r then W[(r - r) + 216] = r == r end end end end else if not (r >= 343) then if r <= 334 then if 334 == r then W[r - 226] = not true end else if 340 <= r then if not (r < 340) then W[(r - r) + 663] = r + 885 end else if 337 == r then W[r + 524] = r + 1721 end end end else if not (r > 349) then if r > 343 then if 349 > r then if r ~= 347 then L = function(...) local m = bit32.bxor; local eq local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X = nil, nil, nil, {}, nil, nil, {}, nil, nil, {}, {}, {}, nil, nil W[320] = {}; for ak = 1, 3 do W[320][ak] = {} end; local d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb = ... I[1] = bb; local C, k = (if W[108] then 1890206 else 280743110), 211428562 while C do local J = m(C, k); local x = J // 512; local h = J % 512; if 921844 > x then if x <= 592272 then if h == 5 then if bU == nil then Y = {(303243468 - J), (J - 303243138), (J - 299375554), (J - 303191374), (303836746 - J), (J - 303243034), (J - 303243172)}; c = (306765809 - J); B[1] = {(22 - 10) + 10, 255, 157, 102, (160 - 1) + 1, (138 - 27) + 27, 231, 108, 162, 94}; l = '' end; do local P; X = o; o = W[320][2][1]; W[320][2][1] = S[1]; P = Z[1]; Z[1] = B[1]; B[1] = c; c = P end; k = m(k, 0x7) elseif h == 2 then if bU == nil then l = ad(Y, Z[1], B[1]); bU = l end; l, o, Y, e = e, Y, o, l; k = m(k, 0x10) elseif not (18 ~= h) then W[320][2][1] = W[83][bU]; l = W[320][2][1](y[1]); W[320][2][1] = l(); X = (if W[216] then W[337] else W[374]); X = (if W[111] ~= 898299 then W[355] else eq); H = (if not W[108] then W[343] else W[357]); H = (if W[216] then X else W[373]); b = W[320][2][1][H]; c = R[1]; W[320][3][1] = g[1]; return b(c, W[320][3][1]) end end else if not (x > 921844) then if x <= 921844 then if not (20 ~= h) then W[83] = getfenv(); W[50] = string; W[188] = string.char; y[1], W[320][2][1], I[1] = I[1], Z[1], y[1]; C = m(9, C) elseif not (29 ~= h) then W[219] = W[188](((141 + 256 - 39) - (((141 + 256 - 39)) // 256) * 256), ((162 + 256 - 51) - (((162 + 256 - 51)) // 256) * 256), ((221 + 256 - 107) - (((221 + 256 - 107)) // 256) * 256), ((228 + 256 - 119) - (((228 + 256 - 119)) // 256) * 256), ((27 + 256 - 186) - (((27 + 256 - 186)) // 256) * 256), ((30 + 256 - 170) - (((30 + 256 - 170)) // 256) * 256)); W[236] = W[50][W[219]]; do local P; W[320][3][1] = o; P = u; u = I[1]; I[1] = Y; Y = P end; k = m(k, 15) elseif h == 18 then W[959] = W[111] + 254; if eq == nil then l = {(J - 471983981), (474664571 - J), (471984181 - J), (J - 471309313), (J - 471984097), (471984319 - J), (472029529 - J)}; Y = ''; B[1] = {68, 50, 131}; W[320][3][1] = (473905977 - J) end; o, W[320][3][1], Z[1], Y, c, l = e, c, I[1], l, W[320][3][1], Y; k = m(k, 8) elseif not (26 ~= h) then if eq == nil then l = af(c, B[1], Y); eq = l end; e, H, S[1] = S[1], X, H; C, k = m(k, 0xe32c81f), C end end else if not (x ~= 1054961) then if not (h <= 4) and not (h >= 11) then if bU == nil then l = ''; c = (J - 536617497); Y = {(J - 540139838), (J - 540139906), (544007752 - J), (540191932 - J), (540733514 - J), (J - 540139802), (J - 540139940)}; B[1] = {(22 + 9) - 9, 255, 157, 102, (160 + 23) - 23, 138, 231, (108 + 24) - 24, 162, 94} end; do local P; X = o; o = W[320][2][1]; W[320][2][1] = S[1]; P = Z[1]; Z[1] = B[1]; B[1] = c; c = P end; C = m(C, 0x3222c207) elseif not (4 <= h or 0 >= h) then if bU == nil then l = ad(Y, Z[1], B[1]); bU = l end; do local P; P = Y; Y = o; o = P; P = l; l = e; e = P end; C = m(0x3222c210, C) elseif h == 18 then W[320][2][1] = (if W[111] == 898299 then W[83][bU] else W); l = W[320][2][1](y[1]); W[320][2][1] = l(); X = eq; H = X; b = W[320][2][1][H]; c = R[1]; W[320][3][1] = g[1]; return b(c, W[320][3][1]) end end end end if not W[108] then continue end end end end else if r >= 349 then aF = L end end else if not (r < 343) then W[r + 421] = r + 5743 end end else return aF(...) end end end end end)(ec, dW, az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, ...) end end)(W[476][23], W[476][27], ao, ay, aC, y, ax, W[476][19], X, ba, W[476][6], W[476][28], K, U); W[476][15][1] = W[476][8][1]; W[476][19][1], k[1] = (if not W[146] then W[539] else W[476][15][1]), (80732 + (-80726)); p[1] = {}; q[1] = (if W[78] then W[534] else W[508]); q[1] = (if not W[78] then aU else W[520]); W[476][3][1] = {}; (if W[146] then p[1] else W[530])[(if W[146] then q[1] else W)] = W[476][3][1]; W[476][9][1] = (if W[78] then W[485] else aL); q[1] = W[476][9][1]; W[476][3][1] = {}; p[1][q[1]] = W[476][3][1]; q[1] = W[476][28][1](k[1], p[1]); W[476][3][1] = bd; N[1] = (if W[78] then W[535] else q[1])[(if W[146] then W[476][3][1] else W)]; W[476][8][1] = W[476][19][1](N[1]); W[476][9][1] = fh; p[1] = W[476][9][1]; q[1] = (if not W[146] then W[499] else W[476][8][1])[(if not W[78] then p[1] else W[511])]; k[1] = q[1]; q[1] = (-311529 + (316871)); do local P; W[476][31][1] = H; T = u; u = t; I = W[476][32][1]; P = i; i = V; V = P end; E = true; w = m(5, w) elseif not (h ~= 10) then while W[78] do W[1094] = W[85] end; p[1] = q[1]; W[476][3][1] = false; W[476][33][1], T = T, W[476][33][1]; E = true; w = m(0x6, w) elseif not (12 ~= h) then repeat q[1] = W[476][3][1]; N[1] = (function(bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c, I, S for aK = 1015, 913, -6 do if not (aK < 961) then if not (aK > 997) then if not (aK < 985) then if 991 < aK then if aK ~= 998 then W[aK - 833] = 888930 end else if 985 >= aK then if not (aK < 985) then W[639] = aK + 1884 end else if not (aK < 991) then W[aK - 898] = not true end end end else if not (aK < 979) then if aK >= 979 then W[aK - 376] = aK + 2828 end else if 973 > aK then if aK > 961 then W[aK - 862] = not false else if aK ~= 962 then W[aK - 255] = aK + 4935 end end else if 973 >= aK then W[(756 + 144) - 144] = aK ~= 913 end end end end else if 1015 <= aK then if aK ~= 1016 then W = {} end else if aK > 1003 then L = aK + 884 else if not (aK > 1003) then ab = aK ~= 985 end end end end else if not (aK <= 943) then if 949 < aK then W[aK - 91] = aK + 9142 else if aK == 949 then W[(aK - aK) + 801] = aK + 3127 end end else if aK > 937 then if not (aK > 943) then W[aK - 238] = aK + 833 end else if 925 <= aK then if aK < 937 then if aK <= 925 then if not (aK < 925) then aF = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X = nil, nil, {}, {}, nil, {}, {}, nil, nil, nil, {}, nil, nil, nil W[556] = {}; for ak = 1, 4 do W[556][ak] = {} end; local d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC = ... b[1] = ay; u[1] = aC; local C, k = (if W[164] == 888930 then 2664780615 else 1817340), 0x994bc04a repeat local J = m(C, k); local x = J // 128; local h = J % 128; local s = (x + 684433) % 11; if s == 2 then if not (456170 ~= x) then if 8 == h then return end elseif not (x ~= 1369907) then if 19 == h then if aN == nil then B[1] = ah(I, c, X); aN = B[1] end; o, B[1], S[1], H, c = H, c, W[556][4][1], o, B[1]; C = m(C, 201133318) end end elseif s == 7 then if not (943035 ~= x) then if not (h ~= 3) then if cb == nil then X = af(y, c, I); cb = X end; X, W[556][3][1], c, W[556][2][1], B[1] = W[556][2][1], e, B[1], c, X; C = m(C, 5) elseif h == 6 then if aV == nil then y = (121426814 - J); W[556][2][1] = {3, 104, 13, 61, 206}; B[1] = ''; I = {(120708573 - J), (120708733 - J), (122028119 - J), (120749987 - J), (120918355 - J), (120708599 - J), (J - 120708343)} end; do local P; P = c; c = I; I = P; P = y; y = Z[1]; Z[1] = P end; k = m(k, 10) elseif not (13 <= h or 10 >= h) then if aV == nil then B[1] = ad(c, W[556][2][1], Z[1]); aV = B[1] end; W[556][3][1], W[556][2][1], X, Z[1], y, I = X, y, W[556][3][1], I, W[556][2][1], Z[1]; k = m(k, 0x16) elseif not (h <= 22) and h < 128 then if aN == nil then I = (129847090 - J); B[1] = ''; y = {135, 176, 242, 108}; c = {(120708507 - J), (122479045 - J), (J - 120675885), (J - 120708469), (120708703 - J), (123966095 - J), (120708545 - J)} end; y, X = X, y; k = m(222446601, k) end end elseif s == 6 then if not (998694 ~= x) then if h > 12 and not (h >= 16) then W[134] = getfenv(); W[116] = string; W[57] = string.char; W[556][2][1], I, H = e, H, I; C = m(14, C) elseif h == 3 then W[177] = W[57](((70 + 256 - 224) - (((70 + 256 - 224)) // 256) * 256), ((180 + 256 - 69) - (((180 + 256 - 69)) // 256) * 256), ((3 + 256 - 145) - (((3 + 256 - 145)) // 256) * 256), ((8 + 256 - 155) - (((8 + 256 - 155)) // 256) * 256), ((49 + 256 - 208) - (((49 + 256 - 208)) // 256) * 256), ((25 + 256 - 165) - (((25 + 256 - 165)) // 256) * 256)); W[239] = W[116][W[177]]; do local P; e = B[1]; W[556][1][1] = Z[1]; Z[1] = S[1]; S[1] = Y; P = H; H = o; o = P end; k = m(9, k) elseif 10 == h then if cb == nil then I = {(J - 127832607), (131174399 - J), (127832863 - J), (127845901 - J), (J - 127832641), (J - 127832753), (J - 127794489)}; y = (142882914 - J); Z[1] = {207, 46, 40, 56, 47}; c = '' end; Z[1], B[1], c, W[556][4][1], o, X = X, W[556][1][1], Z[1], o, S[1], c; k = m(11488905, k) end end elseif s == 3 then if not (x ~= 204073) then if not (h ~= 21) then if W[164] == 888930 then l = not W[93]; W[556][3][1] = l; z[1] = W[556][3][1]; W[556][3][1] = (if not W[93] then W[134][aN] else W); l = cb; W[556][2][1] = (if not W[93] then W[556][3][1] else W)[(if not W[93] then l else W[601])]; y = function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l for aG = 409, 521, 7 do if 479 <= aG then if not (aG >= 521) then if aG <= 507 then if 500 < aG then if not (507 ~= aG) then u = function(...) local m = bit32.bxor; local o, Y, u = nil, nil, nil W[514] = {}; for ak = 1, 2 do W[514][ak] = {} end; local S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p = ... local Z, H = 890316641, 441572196 while true do local J = m(Z, H); local x = J // 512; local h = J % 512; local s = (x // 12 + 266794) % 11; if s == 4 then if not (1548414 ~= x) then if h == 5 then u = not W[129]; o = u; Y = not o; local eE = Y; o, Y, u, W[514][2][1] = (if eE then u else u), (if eE then Y else o), (if eE then u else Y), (if eE then o else W[514][2][1]); H = m((if eE then 28 else 0x3), H) elseif h < 20 and 5 < h then u, Y = Y, u; H = m(0x12, H) elseif not (h ~= 20) then repeat o, u = u, o; H = m(H, 0x11) until W[107] elseif not (h ~= 25) then return end end end end end end else if 479 < aG then if not (aG > 486) then if not (aG ~= 486) then W[aG - 325] = 885914 end else if aG > 493 then if aG >= 500 then W[aG - 371] = not true end else if not (aG > 493) then W[864] = aG + 1076 end end end else if aG ~= 480 then W[(aG - aG) + 107] = aG == aG end end end else Z = u end else if aG ~= 522 then return Z(...) end end else if 430 <= aG then if 458 < aG then if not (aG <= 465) then if aG == 472 then W[656] = aG + 5746 end else if 465 <= aG then W[aG + 270] = aG + 3337 end end else if aG > 430 then if aG >= 444 then if not (aG >= 451) then ab = aG ~= 521 else if 458 <= aG then if 458 >= aG then W[693] = aG + 5020 end else if aG ~= 452 then W[(798 + 245) - 245] = aG + 7989 end end end else if 437 <= aG then W[(839 + 368) - 368] = aG + 4425 end end else if aG <= 430 then L = aG + 596 end end end else if 416 < aG then if 423 <= aG then W[aG + 453] = aG + 7395 end else if not (aG < 416) then if not (aG < 416) then W = {} end else if aG ~= 410 then L = aG - aG + 0 end end end end end end end)(d, K, g, R, M, V, T, z, u, N, p, n, v, F, aT, bb, w, aR, aX, ao, b, ...) end; local iX = (if not W[93] then W[556][2][1] else W[614]); Z[1] = iX(u[1], y); o = (if W[164] ~= 888930 then W[559] else (169769 + (-166646))); l = o; W[556][3][1] = l; F[1] = W[556][3][1]; W[556][3][1] = (if not W[105] then W[600] else W[134][aV]); l = function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H for at = 394, 534, 7 do if 436 > at then if not (at > 408) then if at <= 401 then if at < 401 then if not (394 ~= at) then W = {} end else W[(at - at) + 787] = at + 9621 end else if 408 <= at then L = at + 31 end end else if at <= 415 then if not (415 ~= at) then W[at + 272] = at + 616 end else if not (at > 422) then if 422 == at then ab = at ~= 471 end else if 429 >= at then W[at + 278] = at ~= 513 end end end end else if at >= 499 then if not (at <= 527) then if at == 534 then return aI(...) end else if 499 < at then if at >= 513 then if at < 520 then W[(899 + 227) - 227] = at ~= 450 else if 520 < at then if not (at ~= 527) then aI = u end else if not (at < 520) then u = function(...) local m = bit32.bxor; local fM, ga local o, Y, u, Z, l, b, B, H, c, I, S = nil, nil, {}, nil, nil, nil, {}, nil, nil, nil, nil W[547] = {}; for ak = 1, 3 do W[547][ak] = {} end; local k, U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX = ... local y, O = 2046704817, 0x49ecbd2b while y do local J = m(y, O); local x = J % 134217728; local h = J // 134217728; if x >= 1454511 then if 1454511 >= x then if h == 9 then if ga == nil then u[1] = ad(Y, H, l); ga = u[1] end; B[1], o, S, c, Y, W[547][3][1], Z = o, B[1], c, S, Z, H, Y; y = m(0xf0000000, y) elseif not (h <= 21) and 24 > h then repeat if fM == nil then W[547][3][1] = {(201 - 23) + 23, 37, (167 - 13) + 13, 245, 150, 47, 88}; Z = {(J - 3088462194), (3091181824 - J), (3088462440 - J), (J - 3085451448), (3088462328 - J), (3088462436 - J), (3088524526 - J)}; l = (J - 3081260723); u[1] = '' end; Z, Y = Y, Z; O = m(O, 0x40000000) until W[53] elseif 31 == h then if fM == nil then u[1] = af(l, W[547][3][1], Y); fM = u[1] end; do local P; P = Y; Y = S; S = b; b = P end; y = m(0x38000000, y) elseif h == 24 then c = W[40][ga]; o = fM; Z = o; Y = aX[1]; B[1] = c(Z, Y); return end end else if x <= 1212826 then if 8 > h and 0 < h then W[40] = getfenv(); W[216] = string; W[163] = string.char; l, S, Y, I, b = Y, I, l, b, S; O = m(2550136832, O) elseif 21 == h then W[61] = W[163](((137 + 256 - 35) - (((137 + 256 - 35)) // 256) * 256), ((156 + 256 - 45) - (((156 + 256 - 45)) // 256) * 256), ((169 + 256 - 55) - (((169 + 256 - 55)) // 256) * 256), ((34 + 256 - 181) - (((34 + 256 - 181)) // 256) * 256), ((119 + 256 - 22) - (((119 + 256 - 22)) // 256) * 256), ((82 + 256 - 222) - (((82 + 256 - 222)) // 256) * 256)); W[86] = W[216][W[61]]; do local P; P = B[1]; B[1] = l; l = P end; y, O = O, m(y, 3892314112) elseif not (9 <= h or 6 >= h) then if ga == nil then c = ''; l = {(J - 1074954503), (J - 1074954557), (1078445509 - J), (J - 1074919927), (1076656143 - J), (J - 1074954555), (J - 1074954511)}; H = {29, 20, 238, 56, 200, (230 + 12) - 12, 202, 238, 45}; Y = (1076676755 - J) end; do local P; P = Y; Y = l; l = P; P = c; c = u[1]; u[1] = P end; O = m(0x804b035, O) end end end end end end end end else W[at + 363] = at ~= 415 end else if at <= 499 then W[at + 249] = at + 517 end end end else if 471 > at then if not (at >= 457) then if 443 >= at then if at <= 436 then if at >= 436 then W[at + 184] = at + 230 end else if not (at > 443) then W[at + 337] = at + 7408 end end else if at ~= 451 then W[at + 236] = at ~= 492 end end else if not (at >= 464) then if at ~= 458 then W[(3 + 196) - 196] = 558875 end else if 464 >= at then W[at + 258] = at ~= 408 end end end else if 478 >= at then if not (at > 471) then W[(142 + 300) - 300] = at ~= at else if at <= 478 then W[at + 146] = at + 5250 end end else if at <= 485 then if not (at ~= 485) then W[53] = true end else W[701] = at + 192 end end end end end end end)(d, K, g, R, M, V, T, z, u, N, p, n, v, F, aT, bb, w, aR, aX, ao, b, ...) end; local iN = W[556][3][1]; W[556][2][1] = iN(l); do local P; Y = B[1]; P = l; l = W[556][3][1]; W[556][3][1] = P end; C = m(0x2f4619d, C) else W[917] = W[164] end end end end continue until false end end else if aK == 931 then W[708] = aK + 2469 end end else if aK ~= 938 then W[aK - 135] = aK + 2120 end end else if 913 < aK then if not (919 ~= aK) then l = aF end else if not (aK < 913) then return l(...) end end end end end end end end)(bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, ...) end end)(W[476][23], W[476][27], ao, ay, aC, y, W[476][3], q, ax, k, W[476][19], W[476][8], p, X, ba, W[476][6], W[476][28], K, U); W[476][15][1] = N[1]; W[476][3][1] = W[476][15][1]; do local P; W[476][32][1] = R; O = V; P = z; z = Y; Y = T; T = B; B = P end; E = true; v = m(v, 381461273) until W[146] end elseif not (x ~= 1463417) then if not (3 ~= h) then W[476][19][1] = (if not W[146] then W[500] else W[512]); W[476][19][1] = (if W[85] ~= 361254 then W[495] else y[1]); if y[1] then do local P; P = u; u = i; i = P end; E = true; v, w = m(w, 0xe), v else i, V, t, R, u, C, O, I, W[476][34][1] = t, I, u, C, i, V, W[476][34][1], R, O; E = true; v = m(v, 17) end elseif not (h >= 14) and not (h <= 12) then W[476][8][1] = (770469 + (-770466)); k[1] = (if (if W[85] ~= 361254 then W[498] else W[476][8][1]) > (if W[146] then W[476][6][1] else W[476]) then W[146] else not W[146]); W[476][15][1] = k[1]; do local P; P = I; I = V; V = P; P = R; R = C; C = P end; E = true; v = m(0x11, v) elseif h == 28 then W[476][19][1] = (if W[85] ~= 361254 then W else W[476][15][1]); i, t, C, O, I, W[476][34][1] = t, i, I, W[476][34][1], C, O; E = true; v, w = m(14, w), v elseif h == 18 then if W[476][19][1] then t, i, I, l, C = i, t, C, O, I; E = true; v = m(24218907, v) else do local P; l = i; i = t; t = H; H = O; P = Y; Y = V; V = P; P = I; I = C; C = P end; E = true; v = m(0x1718d0b, v) end end elseif not (1507343 <= x or 1468379 >= x) then if not (15 ~= h) then W[476][24][1], W[476][12][1], i = W[476][21][1](W[476][25][1]); W[476][13][1] = (function(hy, jy, jt, gN) return gN[dR](function() for hb, hM in hy, jy, jt do gN[bV](hb, hM) end end) end)(W[476][24][1], W[476][12][1], i, W[119][bW]); do local P; P = V; V = W[476][33][1]; W[476][33][1] = P; P = W[476][32][1]; W[476][32][1] = C; C = P end; E = true; w = m(w, 0x13) elseif not (h ~= 28) then if W[85] == 361254 then W[476][33][1], W[476][5][1] = W[476][13][1](); W[476][2][1] = nil; W[476][20][1] = W[476][33][1] == W[476][2][1]; u = (if W[476][20][1] then W[78] else W[85] == 361254); W[476][30][1] = (if u then W[85] ~= 361254 else W[146]); if not W[476][30][1] then do local P; W[476][31][1] = l; l = Y; P = T; T = V; V = W[476][32][1]; W[476][32][1] = t; t = P; P = z; z = H; H = P end; E = true; w = m(w, 487239184) else W[476][31][1], l, W[476][33][1], W[476][32][1], T, t = W[476][33][1], Y, l, t, W[476][32][1], T; E = true; v = m(0x1d0aae19, v) end else W[1002] = W[85] end end end elseif s == 3 then if not (1606881 ~= x) then if h == 21 then M[1] = {}; d[1] = fP; W[476][11][1] = W[146]; M[1][d[1]] = W[476][11][1]; W[476][9][1] = fD; W[476][15][1] = (if W[78] then W[523] else W[531]); W[476][15][1] = (if not W[146] then W else W[476][9][1]); d[1] = W[476][15][1]; W[476][9][1] = W[85] == 361254; W[476][11][1] = (if W[146] then W[502] else W); W[476][11][1] = (if W[85] ~= 361254 then W[521] else W[476][9][1]); (if W[85] == 361254 then M[1] else W[538])[(if W[146] then d[1] else W[523])] = W[476][11][1]; d[1] = fd; W[476][11][1] = W[85] == 361254; M[1][d[1]] = W[476][11][1]; u, t, B, z, T = B, Y, u, T, z; E = true; v, w = w, m(15, v) elseif h == 26 then d[1] = gj; W[476][11][1] = (if W[146] then W else W); W[476][11][1] = (if W[78] then W[502] else W[85] == 361254); M[1][d[1]] = (if not W[78] then W[476][11][1] else W); do local P; P = u; u = O; O = B; B = P; P = C; C = i; i = P end; E = true; w = m(434097161, w) end elseif not (x ~= 1678536) then if h == 11 then if fb == nil then I = ah(u, t, V); fb = I end; do local P; W[476][32][1] = l; H = u; u = R; R = Y; l = T end; E = true; v = m(19, v) elseif not (h ~= 24) then if aV == nil then I = ''; H = (J - 422493474); t = {(432880003 - J), (429705273 - J), (J - 429705115), (432443301 - J), (J - 429705151), (J - 429649897), (429705343 - J)}; V = {60, 49, (9 - 4) + 4, 177, 153} end; do local P; P = z; z = i; i = R; R = P end; E = true; w = m(6, w) elseif not (h ~= 30) then if aV == nil then I = ae(H, V, t); aV = I end; I, H, z, W[476][32][1], B = B, z, W[476][32][1], H, I; E = true; v = m(20, v) elseif not (h >= 11) and 9 < h then if eX == nil then W[476][32][1] = (J - 418113775); B = ''; V = {164, (36 + 4) - 4, 16, 104, 2, 57, 179, 54, 142, (107 - 2) + 2, 70}; t = {(J - 429705203), (433153499 - J), (429705389 - J), (J - 425729633), (429705291 - J), (429705405 - J), (429766581 - J)} end; T, u, W[476][34][1], z = u, z, l, W[476][34][1]; E = true; v, w = m(w, 15), v elseif not (h ~= 5) then if eX == nil then B = af(W[476][32][1], V, t); eX = B end; I, V, T, B, O, W[476][33][1] = T, O, I, W[476][33][1], V, B; E = true; w = m(w, 527705614) end elseif not (203681 ~= x) then if not (h ~= 31) then W[1082] = W[85] + 254; if fp == nil then T = ad(R, W[476][33][1], O); fp = T end; l, I, V, u = V, u, l, I; E = true; w = m(w, 4) elseif h == 27 then if fa == nil then W[476][33][1] = {43, 180, (195 + 6) - 6, 40}; O = (63412687 - J); R = {(J - 52142342), (55423692 - J), (J - 52099374), (J - 52142156), (J - 52142164), (55328484 - J), (52142548 - J)}; T = '' end; do local P; P = z; z = Y; Y = W[476][32][1]; W[476][32][1] = P; P = W[476][33][1]; W[476][33][1] = W[476][31][1]; W[476][31][1] = P end; E = true; v = m(v, 0x1c) elseif not (h <= 6 or h >= 8) then if fa == nil then T = ah(O, R, W[476][31][1]); fa = T end; do local P; H = l; P = z; z = C; C = P end; E = true; w = m(2, w) elseif h == 5 then if cO == nil then R = {(J - 52142286), (52142592 - J), (55239956 - J), (52150168 - J), (52758234 - J), (J - 52142274), (J - 52142128)}; T = ''; W[476][31][1] = {149, (173 - 26) + 26, 150, 52}; O = (65048714 - J) end; R, t, V, O, W[476][32][1] = W[476][32][1], V, t, R, O; E = true; v = m(10, v) elseif not (h ~= 15) then if cO == nil then T = ad(O, W[476][31][1], W[476][32][1]); cO = T end; do local P; B = R; R = H; H = I; I = z; P = W[476][33][1]; W[476][33][1] = W[476][32][1]; W[476][32][1] = P end; E = true; v = m(v, 408729607) end elseif 863497 < x and not (x >= 916629) then if h < 26 and h > 24 then W[476][24][1] = X[1]; W[476][12][1] = ca; c[1][W[476][12][1]] = W[476][24][1]; W[476][12][1] = W[119][dM]; V = {}; W[476][21][1] = ca; V[W[476][21][1]] = X[1]; W[476][21][1] = dQ; (if W[85] == 361254 then V else W[493])[(if not W[146] then W else W[476][21][1])] = X[1]; W[476][21][1] = ce; local iV, jr, ka = V, W[476][21][1], c[1]; iV[jr] = ka; W[476][21][1] = fK; V[W[476][21][1]] = (if not W[78] then X[1] else W[493]); W[476][21][1] = dA; do local P; P = W[476][33][1]; W[476][33][1] = H; H = P end; E = true; v = m(v, 2) elseif not (28 <= h or 26 >= h) then V[W[476][21][1]] = b[1]; W[476][21][1] = du; (if W[85] == 361254 then V else W[481])[(if not W[146] then W[494] else W[476][21][1])] = e[1]; W[476][21][1] = {}; W[476][26][1] = fO; W[476][21][1][W[476][26][1]] = n[1]; z, R = R, z; E = true; w = m(w, 251750151) end elseif not (1343750 ~= x) then if not (h ~= 31) then W[922] = W[85] + 844; if gf == nil then W[476][32][1] = {142, 147, 206, 11, 3}; W[476][33][1] = {(J - 343999940), (344000172 - J), (344709432 - J), (J - 343949858), (347637092 - J), (J - 343999792), (J - 343999848)}; R = ''; t = (J - 343481051) end; O, W[476][32][1], V = B, V, W[476][32][1]; E = true; w = m(w, 0x1f0cab07) end elseif not (1903140 ~= x) then if not (3 ~= h) then W[476][32][1], B, Y, t = Y, t, W[476][32][1], B; E = true; w = m(13, w) elseif h == 14 then d[1] = (function(f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, dD, ef, eJ, eI, eB, eK) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H for f = 1034, 880, -7 do if f > 908 then if f >= 964 then if not (f <= 1013) then if not (f <= 1020) then if 1027 >= f then W[f - 383] = f ~= 1013 else if not (f < 1034) then W = {} end end else if not (f > 1020) then L = f + 395 end end else if f >= 985 then if 999 > f then if 992 > f then if f == 985 then W[882] = f ~= 915 end else W[(f - f) + 213] = 345284 end else if 999 >= f then if f <= 999 then W[(788 + 398) - 398] = f + 1265 end else if not (f < 1013) then if f <= 1013 then ab = f ~= 964 end else if 1006 <= f then W[f - 325] = f + 1559 end end end end else if 978 > f then if f >= 971 then if f <= 971 then W[f - 243] = f + 1159 end else if not (964 ~= f) then W[f - 110] = f + 1435 end end else if not (f > 978) then W[686] = f + 3956 end end end end else if f < 922 then if 915 >= f then W[8] = not false end else if f > 922 then if f > 929 then if 950 > f then if f <= 936 then W[221] = not true else if not (943 ~= f) then W[(886 + 230) - 230] = f ~= 1020 end end else if 950 < f then if f <= 957 then W[(618 + 438) - 438] = f + 9547 end else if not (f > 950) then W[638] = f ~= 915 end end end else if f ~= 930 then W[(f - f) + 768] = f ~= 908 end end else W[f - 90] = f ~= 978 end end end else if not (f >= 901) then if 887 > f then if f >= 880 then return Z(...) end else if f > 887 then if not (f < 894) then aI = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil W[342] = {}; for ak = 1, 6 do W[342][ak] = {} end; local ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co, cP, db, ap, cf, dd = ... R = dd; local v, w = (if not W[221] then 0xc839a93e else 1571061), (if W[8] then 0xc12cbc28 else 168693) while true do local J = m(v, w); local x = J // 256; local h = J % 256; local s = (x + 625097) % 13; if s == 9 then if 680437 == x then if not (29 <= h or 27 >= h) then do local P; R = T; C = K; K = z; z = H; H = W[342][5][1]; V = W[342][6][1]; W[342][5][1] = q; q = U; M = o; o = X; P = S; S = y; y = c; c = i; i = n; n = W[342][4][1]; W[342][4][1] = W[342][3][1]; W[342][3][1] = l; l = I; I = p; p = Z; Z = g; g = P; P = u; u = B; B = t; t = k; k = P; P = Y; Y = d; d = P; P = O; O = e; e = P end; w = m(w, 0x1fcf2218) elseif not (21 ~= h) then W[342][1][1] = N; U, W[342][4][1] = W[342][1][1], 13; q = T * W[342][4][1]; u = 821; e = U * u; p = q + e; Y = 60493; do local P; C = Y; V = K; X = i; i = W[342][6][1]; P = M; M = n; n = P end; w = m(w, 0xb) elseif not (h ~= 30) then y = p + C; c = 1000000007; I = y - (y // c) * c; i = I; q = 7; u = q * i; e = 7331; p = U * e; t, S, N, q, R = q, N, S, t, T; w = m(16, w) elseif not (h ~= 14) then C = p + u; y = 74239; c = C + y; W[342][3][1] = (if W[8] then 5 else 4445555); I = W[342][3][1]; l = I * c; Z = 2167; H = U * Z; W[342][2][1] = l + H; W[342][3][1] = 1000000007; W[342][5][1] = W[342][3][1]; V = (if W[213] ~= 345284 then W else W); V = (if W[213] == 345284 then W[342][2][1] - (W[342][2][1] // W[342][5][1]) * W[342][5][1] else W[369]); do local P; W[342][6][1] = H; H = W[342][5][1]; P = M; M = y; y = P; P = W[342][3][1]; W[342][3][1] = W[342][4][1]; W[342][4][1] = P end; w = m(w, 25) elseif not (h ~= 23) then W[342][3][1] = V; W[342][1][1] = W[342][3][1]; i = (if W[213] ~= 345284 then W else W[393]); i = (if W[213] == 345284 then W[342][1][1] else W[387]); W[342][3][1] = 2; t = U - (U // W[342][3][1]) * W[342][3][1]; W[342][4][1] = 0; u = W[342][4][1]; y = (if not W[8] then W[381] else t ~= u); e = not y; if not e then S, t, N, e, K, W[342][6][1], T, O, k = t, S, O, W[342][6][1], N, k, X, B, e; v, w = m(w, 163312137), v else S, t, B, k, K, W[342][6][1], O = t, S, O, W[342][6][1], N, k, B; v, w = m(w, 0x1b928403), v end end end elseif s == 8 then if 595221 == x then if not (h ~= 22) then Y = R; l = (157909 + (-157908)); p, l = l, (-67396 + (67400)); V = (if not W[221] then W[374] else W[344]); V = (if W[213] ~= 345284 then W[353] else l); k = (-844741 + (844742)); W[342][6][1], H, o, R, Y, W[342][5][1], T, d, e = R, X, e, d, T, H, Y, c, o; w = m(20, w) elseif not (h <= 1 or h >= 4) then W[1069] = W[213] + 710; W[342][1][1] = p; t, C, R = W[342][1][1], V, k; do local P; W[342][4][1] = z; c = N; N = W[342][6][1]; W[342][6][1] = V; W[342][3][1] = S; S = n; n = Z; Z = g end; w = m(13, w) elseif 14 < h and 16 > h then d = (99167 + (-99167)); I = (if R >= d then not W[221] else not W[8]); q = C >= t; u = C <= t; e = (if I then W[213] ~= 345284 else W[213] == 345284); do local P; z = C; P = W[342][4][1]; W[342][4][1] = y; y = P; P = l; l = W[342][3][1]; W[342][3][1] = P; P = d; d = I; I = P end; v = m(v, 10) elseif 5 == h then O = (if not W[221] then d and q else W[349]); Y = e and u; c = (if W[213] ~= 345284 then W[385] else W[373]); c = (if W[221] then W[350] else O or Y); if c then V, l, g, H, d, W[342][4][1], C = N, H, R, l, W[342][4][1], d, W[342][6][1]; w = m(w, 28) else b, N, l, g, H, d, X, W[342][4][1], t, c, W[342][6][1], I = N, t, H, R, l, W[342][4][1], c, d, W[342][6][1], b, I, M; v = m(57991193, v) end elseif not (h >= 26) and h > 23 then b, N, O, g, M, y, t, c, p, W[342][6][1], I = V, t, g, p, y, c, C, b, O, I, M; v = m(v, 0x374e00c) end end elseif s == 7 then if not (252423 ~= x) then if h == 30 then do local P; X = c; c = T; W[342][5][1] = W[342][3][1]; W[342][3][1] = O; O = I; P = y; y = N; N = P; P = Z; Z = l; l = P; P = V; V = U; U = P; P = C; C = p; p = P end; w = m(0x1c, w) elseif h == 16 then repeat S = 19; u = S * i; k = 60493; p = (if not W[221] then W[405] else W); p = (if W[213] ~= 345284 then W[380] else k * U); C = (if not W[221] then W[349] else W[346]); C = (if W[213] == 345284 then p + u else W[366]); M = (if W[221] then W[372] else W[378]); M = (if not W[221] then 97 else 2635019); c = C + M; W[342][4][1] = (if W[8] then 1000000007 else 2557737); B = W[342][4][1]; Z = c - (c // B) * B; W[342][5][1] = Z; W[342][1][1] = W[342][5][1]; i = W[342][1][1]; do local P; O = B; P = c; c = T; T = P end; v = m(v, 13) until W[8] elseif not (h ~= 29) then Z, t, Y, i, W[342][3][1], U, V, T, d, X, C, l, p, O, k = t, Z, d, l, C, V, U, u, q, T, p, i, W[342][3][1], k, O; w = m(w, 351576592) elseif 2 == h then S = (if not W[221] then 31 else 8121017); u = S * i; k = (if not W[8] then W[399] else W[369]); k = (if W[213] == 345284 then 74239 else 7652157); C = k * V; p = C + u; M = 4093; X = M + p; W[342][4][1] = 1000000007; O = W[342][4][1]; Z = X - (X // O) * O; do local P; Y = q; P = O; O = k; k = P; P = W[342][3][1]; W[342][3][1] = p; p = P end; v = m(v, 351576593) end end elseif s == 10 then if not (1235489 <= x or 1201597 >= x) then if not (11 ~= h) then do local P; y = Z; Y = T; k = l; T = W[342][6][1]; Z = X; X = z; z = W[342][5][1]; W[342][5][1] = S; S = K; K = e; e = U; U = q; W[342][6][1] = t; t = d; d = o; o = N; N = i; i = p; p = V; V = C; C = g; g = I end; v, w = m(w, 0x5fe6310), v elseif not (8 <= h or 4 >= h) then K = 23; k = K * u; W[342][4][1] = 74239; O = W[342][4][1]; g = O * q; d = g + k; o = 60493; z = (if W[8] then d + o else W[378]); l = 1000000007; W[342][3][1] = z - (z // l) * l; N, M, y = M, N, z; w = m(w, 9) elseif not (h <= 11 or h >= 13) then W[958] = W[213] + 54; S = W[342][3][1]; W[342][1][1] = S; R = W[342][1][1]; S = N + Z; W[342][1][1] = S; N = W[342][1][1]; do local P; Y = T; P = V; V = u; u = P; P = S; S = n; n = P end; w = m(13, w) elseif not (h <= 0 or h >= 2) then do local P; W[342][6][1] = X; T = R; R = Z; B = u; Z = p; p = I; u = k; k = t; t = N; N = b; b = y; I = n; n = i; i = c; c = o; o = M; M = l; l = W[342][4][1]; W[342][4][1] = S; y = Y; Y = d; d = V; S = e; e = O; O = g; P = U; U = q; q = K; K = C; C = W[342][5][1]; W[342][5][1] = H; H = W[342][3][1]; W[342][3][1] = P end; w = m(w, 0x1bc5d30e) elseif not (4 ~= h) then repeat return R until W[8] end elseif not (x >= 439029) and 272271 < x then if not (15 ~= h) then N, T, Y, i, C, o, l = Y, o, K, C, i, T, q; w = m(w, 0x14) elseif not (27 ~= h) then if W[213] == 345284 then Z, l = X, 17; Z, X, e, Y, p, C = e, Y, Z, X, C, p; v = m(v, 7) else W[1054] = W[213] end elseif 29 > h and 27 < h then B = l * u; p = 3517; Z = (if W[221] then W else W[349]); Z = (if not W[8] then W else U * p); W[342][2][1] = B + Z; e, X = X, e; w = m(0x80bd711, w) end end elseif s == 12 then if not (897904 ~= x) then if not (h <= 12 or h >= 14) then if W[213] == 345284 then H = 6841; V = H * X; c = W[342][2][1] + V; W[342][4][1] = 49081; N = W[342][4][1]; T = c + N; W[342][4][1] = 1000000007; C = (if W[213] == 345284 then W else W); C = (if W[213] == 345284 then W[342][4][1] else W[371]); e = T - (T // C) * C; z = e; K, d, S, t, C, q, B, V = S, B, Y, W[342][6][1], V, U, d, C; w = m(28, w) else W[1081] = W[213] end elseif not (17 ~= h) then W[342][1][1] = z; u = W[342][1][1]; z = (if not W[221] then S + o else W[357]); W[342][1][1] = z; S = W[342][1][1]; do local P; W[342][6][1] = o; U = Z; Z = y; o = B end; v = m(0x181da71a, v) end end elseif s == 4 then if x == 1235987 then if h == 20 then do local P; N = y; y = B; B = I; W[342][5][1] = W[342][3][1]; W[342][3][1] = O; T = X; P = k; k = e; e = P; P = l; l = Z; Z = P end; w = m(w, 0x11061404) end end elseif s == 3 then if not (1519269 ~= x) then if not (19 ~= h) then W[342][5][1] = Z; i = W[342][5][1]; Z, t, Y, i, T, d, l = t, Z, d, l, u, Y, i; w = m(0x1e, w) elseif not (13 ~= h) then O = (if W[221] then 8445437 else 1); C = 3; W[342][3][1] = 1; W[342][1][1] = O; W[342][5][1], W[342][1][1] = W[342][1][1], C; S = W[342][1][1]; W[342][1][1] = (if not W[221] then W[385] else W[384]); W[342][1][1] = (if W[221] then W[343] else W[342][3][1]); T = W[342][1][1]; do local P; u = l; P = M; M = Z; Z = P; P = V; V = U; U = P end; v, w = m(22, w), v elseif 27 == h then W[342][4][1] = (if W[8] then 0 else 8977296); X = (if W[221] then W[342] else W[342][4][1]); k = (if W[213] ~= 345284 then W[391] else T >= X); t = S >= W[342][5][1]; i = W[342][5][1] >= S; e = not k; W[342][2][1] = k and t; H = e and i; V = W[342][2][1] or H; n = not V; if n then X, N, C, z, g, q = z, g, N, X, C, k; w = m(21, w) else B, Y, W[342][5][1], I, o, X, C, z, g, q = t, o, z, g, Y, W[342][5][1], N, X, C, k; v = m(0x12960214, v) end elseif not (h >= 15) and not (h <= 13) then K, W[342][3][1], N, Z, W[342][5][1], I, U, T, e, o, S, i, t, p, d, C, q, k, X, V, l = S, t, o, y, X, N, e, Y, K, Z, W[342][5][1], C, W[342][6][1], i, W[342][3][1], V, U, T, d, p, q; v, w = m(w, 0x280720b), v end elseif not (x >= 1453623) and 1244042 < x then if not (11 ~= h) then do local P; y = Z; Y = T; Z = X; X = z; z = W[342][5][1]; T = W[342][6][1]; W[342][6][1] = t; k = l; W[342][5][1] = S; S = K; K = e; e = U; U = q; t = d; d = o; o = N; N = i; i = p; p = V; V = C; C = g; g = I end; v = m(v, 0x2807210) elseif 5 == h then K = 23; k = K * u; W[342][4][1] = 74239; O = W[342][4][1]; g = O * q; d = g + k; o = (if W[221] then 4550592 else 60493); z = d + o; l = 1000000007; W[342][3][1] = z - (z // l) * l; do local P; y = z; P = N; N = M; M = P end; v = m(v, 125702409) elseif not (12 ~= h) then S = W[342][3][1]; W[342][1][1] = S; R = W[342][1][1]; S = (if not W[221] then W[377] else W[361]); S = (if not W[8] then W else N + Z); W[342][1][1] = (if W[213] == 345284 then S else W); N = W[342][1][1]; S, Y, n, V, u = n, T, S, u, V; v = m(125702413, v) elseif not (1 ~= h) then do local P; B = u; W[342][6][1] = X; T = R; R = Z; u = k; k = t; t = N; N = b; b = y; y = Y; Y = d; d = V; Z = p; p = I; I = n; n = i; i = c; c = o; o = M; M = l; l = W[342][4][1]; W[342][4][1] = S; S = e; e = O; O = g; P = W[342][3][1]; W[342][3][1] = U; U = q; q = K; K = C; C = W[342][5][1]; W[342][5][1] = H; H = P end; v = m(v, 482066958) elseif 3 < h and h < 5 then return R end elseif not (1176433 ~= x) then if h < 21 and h > 19 then Z, y, e, W[342][5][1], N, l, T, W[342][3][1], k, B = l, B, k, W[342][3][1], y, Z, X, O, e, I; v = m(v, 304707076) end end end if W[8] then continue end end end end else if f == 887 then Z = aI end end end else if f >= 908 then if not (f > 908) then W[674] = f + 7070 end else if not (f < 901) then W[(856 + 121) - 121] = f ~= 943 end end end end end end)(f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, dD, ef, eJ, eI, eB, eK, ...) end end)(W[476][23], W[476][27], ao, ay, M, aC, y, W[476][3], q, ax, k, W[476][19], W[476][8], p, X, ba, W[476][6], W[476][28], N, K, U); W[476][15][1] = (if not W[78] then W[527] else W); W[476][15][1] = (if W[146] then d[1] else W[490]); M[1] = (if W[78] then W[495] else W[476][15][1]); do local P; l = Y; P = W[476][31][1]; W[476][31][1] = I; I = O; O = P end; E = true; v = m(16, v) elseif h == 30 then W[476][11][1] = (function(eG, eO, ec, dW, az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o for aa = 700, 788, 4 do if not (aa < 772) then if not (aa < 784) then if 788 > aa then aF = ab else if aa ~= 789 then return aF(...) end end else if 772 < aa then if aa <= 776 then W[612] = aa ~= 772 else if aa == 780 then ab = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H = nil, {}, {}, nil, {}, {}, nil, nil W[497] = {}; for ak = 1, 2 do W[497][ak] = {} end; local O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR = ... u[1] = aR; local c, e = (if W[230] then 9405 else 0x5143110), 0x6fbaa509 while true do local J = m(c, e); local x = J // 1024; local h = J % 1024; local s = (x // 12 + 308938) % 17; if s == 14 then if not (x ~= 1747877) then if h < 27 and not (h <= 0) then Z = (142364 + (-142191)); Y[1] = Z * u[1]; o = (if not W[230] then W else W[556]); o = (if W[215] then 91827364 else 5007516); b[1] = (if W[107] == 395973 then o + Y[1] else W); H = b[1]; u[1], B = H, 181; Z = (if W[215] then B else W); Y[1] = Z * u[1]; do local P; W[497][2][1] = u[1]; u[1] = H; P = o; o = l[1]; l[1] = P; P = Z; Z = b[1]; b[1] = P end; e = m(6, e) elseif not (31 ~= h) then l[1] = 192837465; Z = Y[1] + l[1]; u[1] = Z; o = u[1]; W[497][2][1], b[1] = o, 191; Y[1] = W[497][2][1] * b[1]; l[1] = 564738291; Z = Y[1] + l[1]; u[1] = Z; o = (if W[230] then W[500] else u[1]); W[497][2][1] = o; return W[497][2][1] end end end if not W[230] then continue end end end end end else if aa ~= 773 then W[642] = aa + 8448 end end end else if 744 <= aa then if not (aa > 760) then if 756 > aa then if not (aa < 752) then if aa ~= 753 then W[215] = true end else if not (aa <= 744) then if not (aa > 748) then W[aa - 128] = aa ~= 784 end else if not (aa ~= 744) then W[aa + 97] = aa + 142 end end end else if 760 > aa then if aa ~= 757 then W[aa - 113] = aa + 5416 end else if aa ~= 761 then W[(aa - aa) + 862] = aa + 3250 end end end else if aa > 764 then if aa >= 768 then W[(814 + 507) - 507] = aa + 4725 end else if not (764 ~= aa) then end end end else if aa > 724 then if aa <= 728 then if aa ~= 729 then W[aa - 498] = aa ~= aa end else if 736 > aa then if 732 == aa then W[aa + 134] = aa + 2842 end else if 736 >= aa then W[aa - 629] = 395973 else if 740 == aa then W[aa + 36] = aa ~= 772 end end end end else if not (aa < 708) then if not (aa > 712) then if not (aa <= 708) then if aa <= 712 then W[(aa - aa) + 851] = aa ~= 768 end else if aa ~= 709 then W = {} end end else if not (aa > 720) then if not (aa < 720) then if not (aa > 720) then L = aa + 241 end else if aa ~= 717 then W[799] = aa ~= 740 end end else if aa <= 724 then ab = aa ~= 780 end end end else if aa < 704 then if not (700 ~= aa) then L = aa - aa + 1 end else if aa ~= 705 then L = aa - aa + 1 end end end end end end end end)(eG, eO, ec, dW, az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, ...) end end)(W[476][23], W[476][27], ao, ay, M, d, aC, y, W[476][3], q, ax, k, W[476][19], W[476][8], p, X, ba, W[476][6], W[476][28], N, K, U); W[476][15][1] = (if not W[78] then W[515] else W[528]); W[476][15][1] = (if W[78] then W[493] else W[476][11][1]); d[1] = W[476][15][1]; S[1] = {}; W[476][11][1] = S[1]; S[1] = U[1]; o[1] = M[1](S[1]); W[476][17][1] = W[119][dl]; local gZ = (if W[85] == 361254 then W[476][17][1] else W[476]); W[476][7][1] = gZ(); (if W[85] == 361254 then W[476][7][1] else W[539])[(if W[146] then W[476][11][1] else W)] = o[1]; o[1] = d[1](S[1]); W[476][7][1] = (function(bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, dD, ef, eJ, eI, eB, eK, je) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B for D = 663, 711, 3 do if 678 > D then if 675 > D then if not (D <= 669) then if D ~= 673 then W[D + 101] = D + 5021 end else if not (D <= 663) then if 666 < D then if 669 <= D then W = {} end else if D ~= 667 then L = D - D + 0 end end else if D ~= 664 then L = D - D + 0 end end end else if D ~= 676 then L = D + 28 end end else if not (D < 699) then if 699 < D then if D >= 711 then if D ~= 712 then return aI(...) end else if D < 705 then W[(727 + 201) - 201] = D + 3072 else if not (D > 705) then if D >= 705 then ab = function(...) local m = bit32.bxor; local ed, ev, fJ, fi local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i = {}, nil, nil, nil, {}, nil, nil, nil, nil, {}, nil, nil, nil, nil, {}, nil, nil, nil, nil, {}, nil W[411] = {}; for ak = 1, 4 do W[411][ak] = {} end; local z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo = ... local d, M = (if not W[32] then 0x353e7abb else 187111), 523079594 repeat local J = m(d, M); local x = J % 33554432; local h = J // 33554432; local s = (x // 9 + 210511) % 17; if s == 16 then if x == 683602 then if 24 == h then t = bd; l[1] = (if W[218] ~= 231700 then W[436] else W[411][3][1])[(if W[118] then t else W[431])]; do local P; c = O; O = W[411][4][1]; P = W[411][3][1]; W[411][3][1] = I[1]; I[1] = P end; d = m(0x10000000, d) elseif not (h ~= 16) then return l[1] end elseif not (x ~= 1069310) then if not (10 ~= h) then if bf == nil then o[1] = af(e, W[411][1][1], W[411][3][1]); bf = o[1] end; do local P; Y = W[411][1][1]; P = q; q = H; H = P; P = X; X = c; c = P end; d = m(d, 637534208) elseif 25 == h then while W[32] do W[1031] = W[218] end; if fJ == nil then W[411][3][1] = {(839930235 - J), (841682687 - J), (J - 839929927), (842404549 - J), (839930259 - J), (839930219 - J), (J - 839899347)}; Y = {84, (112 + 31) - 31, 124, 86, (178 - 14) + 14, (80 - 9) + 9, 142}; o[1] = ''; e = (J - 832661934) end; do local P; B = I[1]; P = k; k = O; O = P end; d = m(d, 0x2c000000) elseif 15 == h then if fJ == nil then o[1] = af(e, Y, W[411][3][1]); fJ = o[1] end; b, e, k, t = k, t, b, e; d = m(d, 572327298) end end elseif s == 14 then if not (618865 ~= x) then if 12 == h then if W[218] == 231700 then if aL == nil then o[1] = ah(B, W[411][3][1], O); aL = o[1] end; W[411][4][1], W[411][3][1], k = Z, b, W[411][3][1]; d = m(d, 234881024) else W[909] = W[218] end elseif 11 == h then if aU == nil then o[1] = ''; O = {49}; k = {(J - 369717540), (369843330 - J), (J - 369717516), (J - 367930996), (J - 369717470), (369717828 - J), (369746528 - J)}; B = (J - 356605582) end; X, H, u, C[1], W[411][3][1] = W[411][3][1], X, C[1], u, O; d, M = m(570425344, M), d elseif not (27 <= h or 25 >= h) then repeat if aU == nil then o[1] = af(B, W[411][3][1], k); aU = o[1] end; O, u, b, H = W[411][1][1], H, Y, u; M = m(807084335, M) until W[118] end end elseif s == 7 then if not (x <= 863098) and x < 943406 then if h == 30 then if fi == nil then t = (1015740622 - J); Y = {246, 111, 90, 204, 238, 142, (197 + 25) - 25, 33, 75, (195 - 12) + 12}; o[1] = ''; W[411][3][1] = {(1007506973 - J), (1007896917 - J), (1007553897 - J), (1007506911 - J), (J - 1007506647), (1010059973 - J), (1007507045 - J)} end; do local P; y = B; P = q; q = k; k = U[1]; U[1] = P; P = S; S = l[1]; l[1] = P end; M = m(973078528, M) elseif 3 == h then if fi == nil then o[1] = ah(t, W[411][3][1], Y); fi = o[1] end; q, e, W[411][1][1], u, k, Y, S, B = S, k, u, i, e, q, Y, X; M = m(436207616, M) elseif not (h ~= 14) then u = ac[1]; U[1] = (-733763 + (733765)); l[1] = {}; e = aU; do local P; X = t; P = B; B = H; H = P; P = W[411][1][1]; W[411][1][1] = O; O = q; q = P end; d = m(d, 0x6000000) elseif h == 13 then O = v[1]; q = aY; C[1] = (if W[218] == 231700 then W[423] else W); C[1] = (if W[218] == 231700 then O .. q else W[474]); b = {}; W[411][1][1] = 1; H, o[1], W[411][1][1], X = W[411][1][1], X, H, o[1]; M = m(771751936, M) elseif not (26 ~= h) then B = fJ; b[H] = (if W[32] then W[418] else B); H = 2; (if W[218] == 231700 then b else W)[(if W[118] then H else W)] = C[1]; l[1][e] = (if not W[32] then b else W[439]); do local P; i = O; O = l[1]; l[1] = H; P = e; e = q; q = P; P = u; u = y; y = P end; d = m(d, 907342338) end elseif not (434736 ~= x) then if h == 14 then while W[32] do W[948] = W[218] end; W[411][2][1], t, l[1], X, e, I[1], Z, O, u, o[1], Y, i = u, i, X, l[1], O, e, U[1], I[1], Y, W[411][2][1], o[1], q; d = m(d, 0x32000000) elseif not (22 ~= h) then W[411][2][1], u, o[1], Y = u, Y, W[411][2][1], o[1]; M = m(M, 704643072) elseif 3 == h then I[1] = aY; t = I[1]; do local P; Z = U[1]; P = l[1]; l[1] = X; X = P end; d = m(d, 0x28000000) elseif not (h ~= 23) then C[1] = aY; u = t .. C[1]; (if W[218] == 231700 then e else W)[(if not W[118] then W[464] else l[1])] = u; W[411][2][1] = y(Z, e); o[1] = bf; c = o[1]; y = c; local jd, gy = W[411][2][1], y; Z = jd[gy]; e = 200; O = (if Z == e then W[218] == 231700 else W[218] ~= 231700); l[1] = (if O then not W[118] else not W[32]); local dY = l[1]; c, e, X, U[1], W[411][2][1], W[411][3][1] = (if dY then e else e), (if dY then X else X), (if dY then c else c), (if dY then I[1] else I[1]), (if dY then W[411][2][1] else W[411][3][1]), (if dY then W[411][3][1] else W[411][2][1]); d, M = m(M, (if dY then 102498580 else 0x341ffb3f)), d end end elseif s == 12 then if x < 1721214 and not (x <= 1677327) then if not (1 ~= h) then if W[218] == 231700 then q = aL; i = (if not W[118] then W else W); i = (if W[218] == 231700 then be[1] else W); W[411][2][1] = aY; c = (if not W[118] then W[444] else W[440]); c = (if not W[32] then W[411][2][1] else W[426]); e = c; C[1] = (if W[218] ~= 231700 then W[474] else W[449]); C[1] = (if not W[118] then W[416] else i .. e); b = {ed, cY, C[1]}; O[q] = (if not W[118] then W[445] else b); q = bf; b = W[143][fi]; c = (if W[32] then W[462] else W[422]); c = (if not W[32] then b else W[466]); i = c; if b then do local P; I[1] = k; P = q; q = X; X = P; P = b; b = S; S = P end; d = m(d, 505349454) else do local P; I[1] = e; e = O; O = k; t = i; i = X; X = q; P = b; b = S; S = P end; d = m(773784910, d) end else W[1023] = W[218] end end end elseif s == 13 then if not (x <= 1735741 or x >= 1745720) then if not (h ~= 20) then W[411][3][1], U[1], t, i, W[411][2][1], Z = W[411][2][1], t, U[1], Z, W[411][3][1], i; d, M = M, m(1935216, d) end end elseif s == 10 then if not (x <= 1194229 or x >= 1206201) then if h == 2 then if ev == nil then W[411][3][1] = {(19 - 3) + 3, (80 + 10) - 10}; B = (69741616 - J); k = {(J - 68309081), (J - 68308971), (69060427 - J), (J - 68244831), (69119255 - J), (68309233 - J), (68309259 - J)}; o[1] = '' end; do local P; W[411][1][1] = e; Z = W[411][3][1]; S = O; P = W[411][4][1]; W[411][4][1] = U[1]; U[1] = P; P = B; B = k; k = P end; d, M = m(M, 838860800), d elseif not (27 ~= h) then if ev == nil then o[1] = ad(B, Z, k); ev = o[1] end; e, i, b, W[411][3][1] = y, b, i, B; M = m(0x1e000000, M) elseif not (21 <= h or 17 >= h) then if bf == nil then o[1] = ''; k = (673255982 - J); Z = {15}; W[411][3][1] = {(J - 672288791), (673240275 - J), (J - 672288667), (675351897 - J), (J - 672288607), (672288927 - J), (672332695 - J)} end; O, k, W[411][1][1], e = W[411][1][1], e, Z, k; M = m(M, 1006764192) end end elseif s == 0 then if x == 501388 then if 20 < h and not (h >= 22) then if aY == nil then e = ''; c = {(708122479 - J), (705144465 - J), (705144527 - J), (708437137 - J), (705144655 - J), (J - 705136985), (705144617 - J)}; t = (720779277 - J); Z = {} end; do local P; P = Z; Z = C[1]; C[1] = P end; M = m(738197504, M) elseif not (3 ~= h) then if aY == nil then e = ae(t, C[1], c); aY = e end; O, Z, Y, b, U[1] = Z, H, U[1], W[411][1][1], b; d = m(336765587, d) end elseif not (1377311 ~= x) then if not (h ~= 9) then if ed == nil then c = {(303374426 - J), (J - 303367128), (303367270 - J), (304913432 - J), (303367354 - J), (303384052 - J), (303367210 - J)}; e = ''; t = (314525050 - J); C[1] = {152} end; Z, b, k, O = k, O, Z, b; d = m(973078528, d) elseif not (20 ~= h) then if ed == nil then e = ae(t, C[1], c); ed = e end; do local P; P = X; X = I[1]; I[1] = P; P = y; y = q; q = P end; M = m(M, 0x2e13a4f5) elseif h == 3 then if cY == nil then c = {(J - 102040446), (J - 102040464), (J - 101322648), (J - 101981500), (105596468 - J), (J - 102040530), (102040854 - J)}; C[1] = {(198 + 6) - 6}; t = (J - 97543917); e = '' end; do local P; l[1] = X; W[411][3][1] = S; W[411][1][1] = q; q = W[411][4][1]; P = O; O = C[1]; C[1] = P; P = e; e = o[1]; o[1] = P; P = t; t = B; B = P end; d = m(68396277, d) elseif not (h ~= 1) then if cY == nil then o[1] = ad(c, O, B); cY = o[1] end; l[1], W[411][1][1], t, U[1] = W[411][1][1], l[1], U[1], t; M = m(M, 671088640) elseif 22 > h and not (h <= 20) then if W[218] == 231700 then if aL == nil then o[1] = ''; O = {(84 - 7) + 7}; c = {(706020560 - J), (J - 704867020), (706056990 - J), (706020456 - J), (706020430 - J), (709100120 - J), (706020426 - J)}; B = (J - 693140440) end; do local P; X = W[411][1][1]; W[411][1][1] = k; P = c; c = W[411][3][1]; W[411][3][1] = P end; M = m(M, 0x321c756e) else W[996] = W[218] end end end elseif s == 11 then if not (1183808 <= x or 1116740 >= x) then if not (27 ~= h) then t, I[1] = c, t; M = m(0x61ba70e, M) end end elseif s == 8 then if x == 1307921 then if 21 == h then W[143] = getfenv(); W[100] = string; W[183] = string.char; Y, W[411][1][1], e, S = e, S, Y, c; d = m(d, 0x20000000) elseif h == 5 then W[178] = W[183](((49 + 256 - 203) - (((49 + 256 - 203)) // 256) * 256), ((12 + 256 - 157) - (((12 + 256 - 157)) // 256) * 256), ((35 + 256 - 177) - (((35 + 256 - 177)) // 256) * 256), ((69 + 256 - 216) - (((69 + 256 - 216)) // 256) * 256), ((233 + 256 - 136) - (((233 + 256 - 136)) // 256) * 256), ((58 + 256 - 198) - (((58 + 256 - 198)) // 256) * 256)); W[119] = W[100][W[178]]; C[1], H, Y, Z, c, l[1], e = Y, l[1], C[1], e, S, H, Z; M = m(503316480, M) elseif not (h ~= 10) then W[1091] = W[218] + 86; if bd == nil then e = ''; Z = {189}; c = {(J - 335536140), (J - 336852060), (336852250 - J), (338622066 - J), (336852288 - J), (J - 336799624), (J - 336852042)}; t = (337311908 - J) end; do local P; W[411][2][1] = O; W[411][4][1] = Y; P = X; X = b; b = P end; M = m(939524096, M) elseif not (22 ~= h) then if bd == nil then e = ae(t, Z, c); bd = e end; do local P; S = l[1]; P = u; u = q; q = P end; d = m(d, 101995421) end elseif 1661199 == x then if h == 13 then U[1], q, W[411][4][1], t, I[1], i, W[411][1][1], k, e, u, Z = t, X, e, c, U[1], Z, u, C[1], W[411][4][1], W[411][1][1], i; M = m(0x2a13375d, M) elseif 20 == h then y = nil; o[1] = ev; X = o[1]; i = X; return y, i end end elseif s == 4 then if not (x >= 434475) and not (x <= 433649) then if not (9 ~= h) then if ed == nil then t = (J - 291266447); e = ''; C[1] = {152}; c = {(302431525 - J), (302424369 - J), (J - 302424227), (303970531 - J), (J - 302424143), (J - 302407445), (J - 302424287)} end; do local P; P = Z; Z = k; k = P; P = b; b = O; O = P end; M = m(974365941, M) elseif h == 20 then if ed == nil then e = ae(t, C[1], c); ed = e end; do local P; P = y; y = q; q = P; P = X; X = I[1]; I[1] = P end; d = m(d, 771751936) elseif 3 == h then if cY == nil then C[1] = {(198 - 1) + 1}; c = {(101097867 - J), (101097849 - J), (J - 100379747), (J - 101038599), (104653567 - J), (J - 101097629), (101097953 - J)}; t = (105594396 - J); e = '' end; W[411][1][1], e, l[1], C[1], q, O, B, t, W[411][3][1], o[1] = q, o[1], X, O, W[411][4][1], C[1], t, B, S, e; d, M = m(M, 67108864), d elseif not (h <= 0 or h >= 2) then if cY == nil then o[1] = ad(c, O, B); cY = o[1] end; l[1], W[411][1][1], t, U[1] = W[411][1][1], l[1], U[1], t; d, M = m(M, 672376053), d elseif 21 == h then repeat if aL == nil then B = (J - 692197539); O = {84}; o[1] = ''; c = {(J - 705077305), (706230845 - J), (J - 705040875), (705077555 - J), (J - 705077435), (708157219 - J), (J - 705077439)} end; do local P; X = W[411][1][1]; W[411][1][1] = k; P = W[411][3][1]; W[411][3][1] = c; c = P end; d = m(d, 839897499) until W[118] end end elseif s == 2 then if not (468052 ~= x) then if 13 == h then U[1], q, W[411][4][1], t, I[1], i, W[411][1][1], k, e, u, Z = t, X, e, c, U[1], Z, u, C[1], W[411][4][1], W[411][1][1], i; d = m(0x2a0d4a06, d) elseif not (20 ~= h) then repeat y = nil; o[1] = ev; X = o[1]; i = X; return y, i until W[118] end end end if W[118] then continue end until false end end else aI = ab end end end else if D <= 699 then W[D - 79] = D ~= 678 end end else if not (D >= 684) then if not (D < 681) then W[619] = D + 4373 else W[(779 + 269) - 269] = D + 9782 end else if not (D > 684) then ab = D ~= 672 else if 696 <= D then if 696 <= D then W[32] = not true end else if not (D > 690) then if D > 687 then W[616] = D + 274 else if D == 687 then W[D - 569] = D == D end end else if not (693 ~= D) then W[D - 475] = 231700 end end end end end end end end end)(bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, dD, ef, eJ, eI, eB, eK, je, ...) end end)(W[476][23], W[476][27], ao, ay, o, M, d, aC, y, W[476][17], W[476][3], q, ax, S, k, W[476][19], W[476][11], W[476][8], p, X, ba, W[476][6], W[476][28], N, K, U); W[476][17][1] = W[476][7][1]; W[476][7][1], Z[1] = W[476][17][1](); if q[1] then do local P; P = H; H = u; u = P end; E = true; w = m(22, w) else W[476][34][1], B, i, R, O, W[476][32][1], T, H, l, I, W[476][31][1] = W[476][32][1], R, C, I, B, W[476][31][1], l, W[476][34][1], i, O, H; E = true; v = m(0x19a40401, v) end elseif not (h <= 7) and 9 > h then W[476][22][1] = not W[78]; W[476][30][1] = (if W[476][22][1] then not W[146] else W[146]); if W[476][30][1] then W[476][34][1], C = C, W[476][34][1]; E = true; v = m(171073309, v) else do local P; P = H; H = W[476][32][1]; W[476][32][1] = P; P = C; C = W[476][34][1]; W[476][34][1] = P end; E = true; v = m(0xa325f12, v) end end elseif 540252 < x and x < 620395 then if 25 == h then if dx == nil then l = af(Y, B, I); dx = l end; do local P; z = H; P = t; t = Y; Y = P end; E = true; w = m(w, 0xa) elseif not (h ~= 19) then while W[78] do W[916] = W[85] end; if ca == nil then I = {(J - 149962420), (J - 149962444), (152894032 - J), (149963064 - J), (150819372 - J), (149962676 - J), (J - 149962280)}; B = {29, 200, (237 + 6) - 6, 95, 135, 209, 118}; t = (J - 138093201); l = '' end; B, W[476][33][1], T = W[476][33][1], B, I; E = true; w = m(25, w) elseif h > 9 and not (h >= 11) then if ca == nil then l = ad(T, W[476][33][1], t); ca = l end; do local P; P = B; B = W[476][32][1]; W[476][32][1] = P end; E = true; v = m(v, 17) elseif h == 27 then if bd == nil then W[476][33][1] = {(38 + 26) - 26}; t = (J - 148150592); T = {(J - 149962370), (J - 148201178), (J - 149918518), (149962776 - J), (149962692 - J), (152244088 - J), (J - 149962478)}; l = '' end; do local P; P = O; O = t; t = P end; E = true; v = m(13676313, v) end end elseif s == 1 then if not (x ~= 1901424) then if not (8 ~= h) then if du == nil then Y = ad(W[476][33][1], B, W[476][31][1]); du = Y end; do local P; H = z; O = l; l = u; P = T; T = W[476][34][1]; W[476][34][1] = W[476][31][1]; W[476][31][1] = P end; E = true; w = m(w, 21) elseif h == 29 then if bU == nil then W[476][33][1] = {(J - 486764368), (490691690 - J), (486764642 - J), (490504632 - J), (J - 486764474), (486764698 - J), (486774694 - J)}; W[476][34][1] = (497910504 - J); Y = ''; B = {12, (154 - 4) + 4, 15, 45, 44, 220, 141, 159, 154, 26} end; O, H, W[476][31][1] = H, W[476][31][1], O; E = true; v, w = m(22, w), v elseif not (12 <= h or 10 >= h) then if bU == nil then Y = af(W[476][34][1], B, W[476][33][1]); bU = Y end; W[476][31][1], W[476][33][1] = W[476][33][1], W[476][31][1]; E = true; w = m(w, 1) elseif not (h ~= 10) then if cM == nil then W[476][31][1] = {(J - 486012961), (486764669 - J), (486764649 - J), (489784635 - J), (J - 486764455), (486764729 - J), (486764571 - J)}; W[476][34][1] = (J - 477469964); B = {(75 + 22) - 22, 221, 120, 120, 254, 162, 0, 91, 83, 178, (255 - 8) + 8}; Y = '' end; do local P; i = R; P = Y; Y = O; O = P end; E = true; v = m(v, 206561041) end elseif not (x ~= 1323619) then if not (h ~= 14) then if bf == nil then O = {80}; W[476][31][1] = {(338846675 - J), (340595687 - J), (J - 338846345), (338965195 - J), (338846569 - J), (J - 338846251), (J - 338827905)}; I = ''; T = (J - 331208321) end; W[476][32][1], i = i, W[476][32][1]; E = true; v = m(5, v) elseif h == 11 then if bf == nil then I = af(T, O, W[476][31][1]); bf = I end; do local P; u = W[476][31][1]; P = V; V = T; T = P end; E = true; v = m(v, 0xa) elseif not (h <= 0) and not (h >= 2) then if gj == nil then u = {(338846666 - J), (339987162 - J), (338846872 - J), (J - 338846374), (J - 338846314), (341961762 - J), (338846482 - J)}; V = (J - 333194989); I = ''; O = {69, 248, (158 - 8) + 8, 56} end; do local P; P = W[476][32][1]; W[476][32][1] = O; O = P; P = u; u = I; I = P; P = T; T = W[476][34][1]; W[476][34][1] = P end; E = true; w = m(12, w) elseif not (h ~= 13) then if gj == nil then u = ah(V, I, W[476][32][1]); gj = u end; R, I, z = W[476][34][1], z, I; E = true; v, w = w, m(v, 27) elseif not (h ~= 22) then if gc == nil then u = ''; W[476][32][1] = {52, 165, 132, 225, (222 - 1) + 1, 158, 55}; z = {(339641821 - J), (J - 338846441), (338846563 - J), (340672291 - J), (J - 338846445), (338863433 - J), (338846511 - J)}; V = (344629578 - J) end; do local P; W[476][34][1] = u; P = W[476][33][1]; W[476][33][1] = t; t = P end; E = true; w = m(0x1f133618, w) end end elseif s == 12 then if not (306720 ~= x) then if not (h <= 30) and h < 401 then W[476][22][1] = not W[476][7][1]; if not W[476][22][1] then do local P; Y = I; P = V; V = W[476][34][1]; W[476][34][1] = T; T = l; l = H; H = W[476][31][1]; W[476][31][1] = i; i = O; O = W[476][32][1]; W[476][32][1] = P end; E = true; w = m(0x19b95b17, w) else do local P; z = O; C = I; P = W[476][34][1]; W[476][34][1] = T; T = P; P = H; H = l; l = P end; E = false; v, w, aT, aR = v, m(w, 22), m(204612372, v), w end end elseif 102897 > x and not (x <= 88787) then if not (h ~= 19) then repeat d[1] = (if W[85] == 361254 then W[521] else W[516]); d[1] = (if W[85] == 361254 then fe else W[534]); W[476][9][1] = (if not W[78] then true else 2898590); W[476][15][1] = W[476][9][1]; W[476][11][1] = (if W[85] ~= 361254 then W[509] else W[476][15][1]); M[1][d[1]] = W[476][11][1]; d[1] = (if not W[78] then gl else W); W[476][11][1] = W[146]; M[1][d[1]] = (if not W[78] then W[476][11][1] else W[476]); W[476][9][1] = gf; d[1], W[476][11][1] = W[476][9][1], not W[78]; local ko, iu, iP = M[1], d[1], W[476][11][1]; ko[iu] = iP; do local P; V = O; R = W[476][31][1]; P = u; u = B; B = I; I = P end; E = true; v, w = w, m(0x1, v) until W[146] elseif not (18 ~= h) then d[1] = eY; W[476][11][1] = (if W[85] ~= 361254 then 8587876 else true); (if W[85] == 361254 then M[1] else W[512])[(if W[78] then W[511] else d[1])] = W[476][11][1]; W[476][9][1] = fa; W[476][15][1] = W[476][9][1]; d[1], W[476][11][1] = W[476][15][1], (if W[146] then true else 5483941); local ie, iD, jw = M[1], d[1], W[476][11][1]; ie[iD] = jw; d[1] = fp; W[476][9][1] = W[146]; W[476][15][1] = (if W[85] == 361254 then W else W[491]); W[476][15][1] = (if W[146] then W[476][9][1] else W[524]); W[476][11][1] = W[476][15][1]; (if W[78] then W[493] else M[1])[(if W[85] ~= 361254 then W[528] else d[1])] = W[476][11][1]; N[1] = M[1]; M[1] = W[119][fc]; d[1] = (if not W[78] then M[1] else W[504])(); local jU, eP = N[1], d[1]; W[476][11][1] = jU[eP]; S[1] = (if W[476][11][1] then W[78] else not W[78]); if S[1] then do local P; O = C; P = I; I = W[476][33][1]; W[476][33][1] = P end; E = true; w = m(w, 0x8) else I, l, W[476][33][1], t, T, O, C, i = W[476][33][1], t, I, l, z, C, i, T; E = true; v = m(92340739, v) end elseif h == 26 then do local P; C = i; i = T; T = l; l = t; t = z end; E = true; w = m(92340739, w) end elseif not (x ~= 727869) then if not (19 ~= h) then if bq == nil then I = ad(W[476][34][1], T, i); bq = I end; z, H, W[476][33][1] = W[476][33][1], z, H; E = true; w = m(w, 4) elseif not (23 ~= h) then while W[78] do W[1052] = W[85] end; if fP == nil then i = (193345675 - J); W[476][34][1] = {(J - 186334384), (189227816 - J), (J - 186334250), (187922322 - J), (186334698 - J), (J - 186334414), (186349210 - J)}; I = ''; T = {109, 135, (49 - 12) + 12, 177, 16} end; do local P; P = z; z = Y; Y = l; l = P; P = u; u = W[476][33][1]; W[476][33][1] = P end; E = true; v = m(0x13, v) elseif not (4 ~= h) then if fP == nil then I = af(i, T, W[476][34][1]); fP = I end; V, B = B, I; E = true; w = m(0x1928061c, w) end elseif not (x ~= 1700125) then if h == 12 then if fD == nil then V = {(J - 435231899), (435514929 - J), (J - 435231863), (438940423 - J), (J - 435231887), (J - 435231951), (435265497 - J)}; O = ''; W[476][31][1] = {146, (123 + 24) - 24, (96 - 28) + 28, 49, 199, 31, (28 - 11) + 11, 230}; C = (J - 423120269) end; do local P; P = W[476][33][1]; W[476][33][1] = t; t = P end; E = true; v, w = m(0x10, w), v elseif 28 == h then if W[85] == 361254 then if fD == nil then O = af(C, W[476][31][1], V); fD = O end; do local P; W[476][34][1] = W[476][31][1]; P = C; C = l; l = P end; E = true; w = m(25, w) else W[1060] = W[85] end elseif not (h ~= 5) then if dR == nil then W[476][34][1] = {120, (30 - 12) + 12, (16 - 8) + 8, 145}; O = ''; l = (J - 419266223); V = {(435232088 - J), (438702936 - J), (435294848 - J), (J - 435231802), (J - 435231816), (436387326 - J), (J - 435232004)} end; z, W[476][34][1], V, l, W[476][32][1], B = C, B, W[476][32][1], W[476][34][1], V, l; E = true; v = m(0x18, v) elseif 29 == h then if dR == nil then O = ah(B, W[476][32][1], l); dR = O end; R, u, W[476][34][1], t, z, W[476][32][1] = z, W[476][34][1], u, W[476][32][1], B, t; E = true; v = m(v, 0xec6cf16) end elseif not (x ~= 144813) then if 28 == h then W[476][9][1] = gd; W[476][15][1] = W[476][9][1]; W[476][26][1] = W[476][15][1]; W[476][18][1] = (function(gK, eG, eO, ec, dW, az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, dD, ef) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE for Q = 442, 340, -6 do if not (Q > 382) then if Q <= 358 then if not (Q < 352) then if Q <= 352 then if 352 == Q then aF = function(...) local m = bit32.bxor; local er local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t = nil, nil, {}, nil, nil, nil, nil, nil, nil, nil, nil, nil, {}, nil, nil, nil, nil, nil W[506] = {}; for ak = 1, 4 do W[506][ak] = {} end; local M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co, cP, db, ap, cf, dd = ... u[1] = ap; O = cf; H = dd; local k, K = (if W[209] then 1998838 else 0x864ba233), 2378724805 repeat local J = m(k, K); local x = J % 8388608; local h = J // 8388608; local s = (x // 13 + 964319) % 13; if s == 11 then if not (x <= 28038 or x >= 269152) then if not (h ~= 23) then W[210] = getfenv(); W[132] = string; W[49] = string.char; Z, W[506][3][1], b, H, B = H, q, B, Z, b; k = m(0xd800000, k) elseif 11 < h and 14 > h then W[213] = W[49](((146 + 256 - 44) - (((146 + 256 - 44)) // 256) * 256), ((203 + 256 - 92) - (((203 + 256 - 92)) // 256) * 256), ((33 + 256 - 175) - (((33 + 256 - 175)) // 256) * 256), ((65 + 256 - 212) - (((65 + 256 - 212)) // 256) * 256), ((209 + 256 - 112) - (((209 + 256 - 112)) // 256) * 256), ((254 + 256 - 138) - (((254 + 256 - 138)) // 256) * 256)); W[83] = W[132][W[213]]; do local P; W[506][1][1] = W[506][3][1]; W[506][3][1] = b end; k = m(0xf800000, k) elseif h == 19 then repeat if dA == nil then I = {198, (249 - 2) + 2, 195, 19, 186, 129}; y = {(J - 159635387), (J - 159635389), (160103873 - J), (159695285 - J), (163152111 - J), (159635695 - J), (159635453 - J)}; B = (160679978 - J); C = '' end; do local P; W[506][4][1] = W[506][3][1]; W[506][3][1] = Z; P = y; y = t; t = P end; k, K = m(0x800000, K), k until W[126] elseif 18 == h then if W[54] == 612556 then if dA == nil then C = ad(t, I, B); dA = C end; H, X = X, H; K = m(K, 226957103) else W[1029] = W[54] end end end elseif s == 3 then if not (1599738 ~= x) then if not (12 ~= h) then c = not b; if c then W[506][3][1], S, q, y, X, W[506][4][1], B, Y = q, y, W[506][3][1], S, B, Y, X, W[506][4][1]; K = m(17197118, K) else S, y = y, S; k = m(0xf86683e, k) end elseif not (20 <= h or 18 >= h) then repeat y = (if not W[209] then W[554] else W); y = (if not W[209] then W[210][er] else W[523]); W[506][3][1] = y(q, u[1], C); do local P; Z = b; W[506][2][1] = q; q = u[1]; u[1] = W[506][3][1]; P = B; B = X; X = P; P = Y; Y = W[506][4][1]; W[506][4][1] = P end; k, K = K, m(k, 261451125) until W[126] elseif not (h ~= 14) then while W[209] do W[909] = W[54] end; y = C; q = (if not W[126] then W[507] else ac[1]); (if not W[209] then q else W[527])[(if W[209] then W else u[1])] = y; do local P; Z = b; W[506][2][1] = W[506][3][1]; P = q; q = u[1]; u[1] = P end; K = m(18181493, K) end elseif x == 23981 then if not (18 <= h or 15 >= h) then W[951] = W[54] + 482; B = du; W[506][4][1] = B; l = (if y ~= W[506][4][1] then W[126] else not W[126]); W[506][3][1] = (if l then W[209] else not W[209]); H = W[506][3][1]; if W[506][3][1] then do local P; W[506][2][1] = H; P = O; O = I; I = P end; k, K = m(K, 0x5000000), k else W[506][1][1], W[506][2][1], I, S, O, o, W[506][4][1] = S, H, O, W[506][4][1], I, W[506][1][1], o; k = m(41943040, k) end elseif not (h <= 23) and 27 > h then do local P; H = X; X = u[1]; u[1] = y; y = S; e[1] = l; S = W[506][4][1]; W[506][4][1] = o; o = W[506][1][1]; b = W[506][2][1]; W[506][1][1] = t; P = I; I = c; c = P end; k = m(k, 186135895) elseif not (23 <= h or 20 >= h) then b, H, u[1], X = W[506][2][1], X, t, u[1]; k, K = K, m(k, 0x8000000) elseif not (h <= 0 or h >= 9) then W[506][1][1] = (if W[209] then W[541] else W[513]); W[506][1][1] = (if not W[209] then dA else W[562]); l = y ~= W[506][1][1]; Y = not l; H = Y; b = H; do local P; e[1] = l; P = W[506][1][1]; W[506][1][1] = u[1]; u[1] = y; y = P; P = I; I = c; c = P end; k, K = K, m(77083991, k) end end elseif s == 0 then if not (x <= 781742) and x < 945434 then if not (13 <= h or 11 >= h) then return end end elseif s == 8 then if 311513 == x then if not (9 ~= h) then if er == nil then C = ''; t = {(77397496 - J), (J - 75808740), (J - 75808898), (77517226 - J), (75809050 - J), (75819364 - J), (75809074 - J)}; I = {163, 18, 63, 77, 159, (37 + 23) - 23}; B = (J - 68015789) end; C, W[506][3][1], Y, q, W[506][4][1], W[506][1][1] = W[506][3][1], W[506][1][1], W[506][4][1], e[1], Y, C; k = m(k, 184549376) elseif 31 == h then if er == nil then W[506][1][1] = ae(B, I, t); er = W[506][1][1] end; do local P; P = y; y = W[506][1][1]; W[506][1][1] = P end; K = m(K, 176160768) elseif h == 10 then if du == nil then I = {163, 132, (201 - 27) + 27, (131 - 1) + 1, 43, (138 - 28) + 28, (81 + 1) - 1, 32, 200, (248 + 23) - 23, 204, 113, 187, 157, 243, 226}; t = {(J - 84197544), (86438878 - J), (J - 84149192), (84197622 - J), (84197732 - J), (84387054 - J), (J - 84197384)}; B = (90666727 - J); y = '' end; y, W[506][4][1], Y, O = O, Y, W[506][4][1], y; K = m(K, 0x8800000) elseif not (27 ~= h) then if du == nil then O = ah(B, t, I); du = O end; q, O, B, u[1], o = u[1], o, q, B, O; K = m(K, 0x5849d74) end end elseif s == 2 then if not (x ~= 1966276) then if 14 > h and h > 11 then c = (if not W[126] then W else not b); if not c then S, y = y, S; K = m(K, 260046848) else do local P; P = B; B = X; X = P; P = y; y = S; S = P; P = W[506][3][1]; W[506][3][1] = q; q = P; P = W[506][4][1]; W[506][4][1] = Y; Y = P end; k, K = m(K, 16777216), k end elseif not (h ~= 19) then W[971] = W[54] + 840; y = (if W[209] then W[538] else W[210][er]); local hX = y; W[506][3][1] = hX(q, u[1], C); W[506][2][1], q, u[1], Z, X, W[506][4][1], B, Y = q, u[1], W[506][3][1], b, B, Y, X, W[506][4][1]; k, K = m(0xf93054b, K), k elseif 14 == h then y = C; q = ac[1]; (if W[126] then q else W[554])[(if W[54] ~= 612556 then W[558] else u[1])] = y; do local P; Z = b; W[506][2][1] = W[506][3][1]; P = u[1]; u[1] = q; q = P end; K = m(18023755, K) end end end continue until false end end else if 358 == Q then W[(Q - Q) + 828] = Q + 4110 end end else if 346 > Q then return ab(...) else if Q <= 346 then ab = aF end end end else if Q <= 364 then if not (Q ~= 364) then W[Q - 238] = not false end else if not (Q < 382) then if Q >= 382 then W[Q + 343] = Q + 2343 end else if Q >= 376 then if not (376 ~= Q) then W[Q - 322] = 612556 end else if Q ~= 371 then W[(209 + 386) - 386] = not true end end end end end else if Q < 436 then if 424 > Q then if not (Q <= 388) then if 400 < Q then if Q < 412 then if Q <= 406 then W[(Q - Q) + 798] = Q + 5751 end else if not (Q < 418) then if not (Q > 418) then W[Q + 396] = Q + 7118 end else if 412 <= Q then L = Q + 748 end end end else if not (Q >= 400) then if not (Q > 394) then W[Q + 376] = Q + 4029 end else if Q ~= 401 then ab = Q ~= 424 end end end else if not (388 ~= Q) then W[(680 + 196) - 196] = Q + 7967 end end else if not (Q >= 430) then if Q <= 424 then W[Q + 441] = Q + 8491 end else if Q ~= 431 then W = {} end end end else if Q <= 436 then if not (Q ~= 436) then L = Q - Q + 1 end else L = Q - Q + 1 end end end end end)(gK, eG, eO, ec, dW, az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, dD, ef, ...) end end)(W[476][23], W[476][27], ao, ay, e, o, M, d, aC, y, b, Z, W[476][17], W[476][3], q, ax, S, k, W[476][19], W[476][7], W[476][11], W[476][8], p, X, ba, n, W[476][6], g, c, W[476][28], N, K, U); (if not W[78] then W[476][21][1] else W[533])[(if W[78] then W[521] else W[476][26][1])] = W[476][18][1]; W[476][24][1] = W[476][12][1](V, W[476][21][1]); W[476][12][1] = W[119][gc]; V = (if not W[78] then W[476][12][1] else W[491])(g[1], W[476][24][1]); W[476][12][1] = eX; V = W[476][8][1][W[476][12][1]]; return g[1](W[476][11][1], k[1], V, K[1], W[476][28][1]) end end elseif s == 2 then if 1035318 > x and x > 1021888 then if not (h ~= 13) then T, B, C, t, V = V, T, t, C, B; E = true; w = m(0x13, w) elseif h == 14 then repeat do local P; P = t; t = C; C = P; P = B; B = W[476][31][1]; W[476][31][1] = T; T = P end; E = true; v, w = m(w, 0x1c), v until W[146] elseif not (31 <= h or 29 >= h) then if W[85] == 361254 then W[476][11][1] = W[119][es]; S[1] = W[119][bU]; local kj = (if not W[78] then W[476][11][1] else W[483]); o[1] = kj(S[1]); W[476][15][1] = o[1]; d[1] = W[476][15][1]; do local P; P = W[476][31][1]; W[476][31][1] = B; B = P end; E = true; v = m(0xc, v) else W[916] = W[85] end elseif not (18 ~= h) then if not d[1] then I, W[476][31][1], i, u, T, R, H = u, T, W[476][32][1], I, W[476][31][1], i, O; E = true; w = m(4216072, w) else do local P; P = T; T = W[476][31][1]; W[476][31][1] = P; P = W[476][32][1]; W[476][32][1] = i; i = P end; E = true; w = m(w, 0x9) end elseif h == 27 then R, B, t, u, W[476][31][1], I, H, W[476][33][1] = u, W[476][33][1], W[476][31][1], I, t, W[476][32][1], O, B; E = true; v, w = m(w, 4216095), v end elseif not (x <= 729175 or x >= 748018) then if not (h ~= 14) then if gc == nil then W[476][34][1] = ae(V, W[476][32][1], z); gc = W[476][34][1] end; do local P; H = O; P = i; i = R; R = P; P = l; l = V; V = P; P = C; C = W[476][33][1]; W[476][33][1] = P end; E = true; v, w = w, m(v, 0x1e) elseif h > 15 and not (h >= 17) then if fe == nil then W[476][34][1] = ''; W[476][32][1] = {(53 + 11) - 11, 26, 170, (192 + 20) - 20, 105, 207}; l = (J - 171508988); z = {(190465267 - J), (J - 186733651), (J - 186733783), (187099621 - J), (J - 186733835), (186755101 - J), (J - 186733665)} end; l, W[476][32][1], t, R = R, t, W[476][32][1], l; E = true; w = m(w, 0x1c) elseif not (12 ~= h) then repeat if fe == nil then W[476][34][1] = ae(R, t, z); fe = W[476][34][1] end; t, O, C, W[476][33][1], Y, W[476][32][1] = W[476][33][1], C, W[476][32][1], t, z, B; E = true; w = m(w, 527581970) until W[146] end end elseif s == 0 then if not (130287 ~= x) then if not (18 ~= h) then if bV == nil then H = af(R, O, u); bV = H end; do local P; P = W[476][33][1]; W[476][33][1] = u; u = P end; E = true; w = m(0x17, w) elseif h == 5 then if fd == nil then O = {95, 198, 51, 249, (102 - 12) + 12, 86, (93 + 31) - 31, (126 + 7) - 7}; W[476][33][1] = {(J - 33353446), (J - 33353236), (37247204 - J), (33410508 - J), (33608754 - J), (J - 33353232), (J - 33353368)}; H = ''; R = (J - 28962595) end; R, B, W[476][34][1], z, C = C, V, z, W[476][34][1], R; E = true; v = m(0x12, v) elseif h == 23 then if fd == nil then H = ad(W[476][33][1], O, C); fd = H end; do local P; V = z; P = W[476][34][1]; W[476][34][1] = W[476][31][1]; W[476][31][1] = P; P = W[476][32][1]; W[476][32][1] = i; i = P; P = H; H = C; C = P end; E = true; v = m(0xd, v) elseif h == 26 then if cR == nil then H = (38872706 - J); W[476][33][1] = {(J - 33353369), (J - 31524277), (J - 33310085), (33353699 - J), (J - 33353393), (33492351 - J), (J - 33353261)}; C = ''; O = {164, 176} end; W[476][31][1], t, B, V, Y, l = Y, B, t, W[476][31][1], V, C; E = true; v = m(0x217512, v) end elseif not (1010608 ~= x) then if not (h ~= 2) then W[119] = getfenv(); W[201] = string; W[206] = string.char; do local P; W[476][33][1] = t; W[476][31][1] = C; W[476][32][1] = T; T = V end; E = true; v, w = m(w, 0x19), v elseif not (h ~= 27) then W[141] = W[206](((184 + 256 - 82) - (((184 + 256 - 82)) // 256) * 256), ((62 + 256 - 207) - (((62 + 256 - 207)) // 256) * 256), ((81 + 256 - 223) - (((81 + 256 - 223)) // 256) * 256), ((48 + 256 - 195) - (((48 + 256 - 195)) // 256) * 256), ((234 + 256 - 137) - (((234 + 256 - 137)) // 256) * 256), ((139 + 256 - 23) - (((139 + 256 - 23)) // 256) * 256)); W[103] = W[201][W[141]]; do local P; t = R; W[476][34][1] = Y; Y = W[476][31][1] end; E = true; w = m(w, 15) elseif not (20 ~= h) then while W[78] do W[1025] = W[85] end; if fv == nil then O = {(J - 256513229), (J - 258715565), (J - 258715633), (259348305 - J), (258715777 - J), (258739827 - J), (J - 258715489)}; W[476][34][1] = {(114 - 19) + 19, 233, 78, 174, 125, 217, 132}; W[476][32][1] = ''; i = (J - 249204378) end; do local P; P = l; l = B; B = P; P = W[476][34][1]; W[476][34][1] = O; O = P; P = u; u = W[476][32][1]; W[476][32][1] = P end; E = true; w = m(w, 18) elseif not (h <= 5) and 7 > h then if fv == nil then u = ae(i, O, W[476][34][1]); fv = u end; do local P; P = I; I = u; u = P; P = H; H = B; B = P end; E = true; v = m(0x14, v) elseif not (18 ~= h) then if bq == nil then W[476][34][1] = {(258715809 - J), (258715669 - J), (261268141 - J), (J - 258705431), (262613615 - J), (J - 258715581), (J - 258715655)}; O = {(185 - 3) + 3}; I = ''; i = (265625561 - J) end; do local P; P = O; O = T; T = P; P = W[476][33][1]; W[476][33][1] = z; z = t; t = P end; E = true; v = m(0x4708d01, v) end elseif not (1788329 <= x or 1708976 >= x) then if not (h <= 7 or h >= 9) then if fO == nil then W[476][33][1] = (J - 450549879); W[476][31][1] = {(169 - 28) + 28, 135, 142, (138 + 16) - 16, 226, 16, (245 - 16) + 16}; O = {(461521441 - J), (457644395 - J), (457644499 - J), (459197681 - J), (457644489 - J), (457660091 - J), (J - 457644087)}; T = '' end; Y, R, C, O = R, Y, O, C; E = true; w = m(w, 7) elseif not (16 <= h or 14 >= h) then if fO == nil then T = ae(W[476][33][1], W[476][31][1], C); fO = T end; W[476][31][1], O, I, t = I, t, W[476][31][1], O; E = true; v, w = w, m(v, 17) elseif h > 29 and h < 31 then if dM == nil then C = {(J - 454399265), (J - 457644101), (457644563 - J), (461477071 - J), (457644535 - J), (457703385 - J), (457644433 - J)}; W[476][33][1] = (J - 442009604); I = {188, 91, 214, (190 - 13) + 13, (183 + 3) - 3, 186, (170 - 22) + 22, (152 + 5) - 5, 22, 86, 123, 0}; T = '' end; do local P; P = V; V = H; H = P end; E = true; w = m(w, 362522375) end elseif not (1299951 <= x or 1265774 >= x) then if h == 9 then do local P; z = V; C = W[476][31][1]; V = O; l = W[476][34][1]; P = i; i = T; T = P end; E = true; w = m(17, w) elseif h == 26 then W[476][24][1] = {}; W[476][15][1] = W[476][24][1]; c[1] = W[476][15][1]; do local P; z = O; l = W[476][34][1]; C = W[476][31][1]; P = i; i = T; T = P end; E = true; v = m(2, v) elseif not (25 <= h or 23 >= h) then b[1] = c[1]; n[1] = X[1]; e[1] = #b[1]; c[1] = (976459 + (-976458)); W[476][24][1] = (if W[146] then c[1] else W[495]) + (if W[85] ~= 361254 then W[500] else e[1]); local iU, ho, hj = b[1], W[476][24][1], n[1]; iU[ho] = hj; n[1] = b[1]; W[476][9][1] = (if W[85] ~= 361254 then W[535] else W[516]); W[476][9][1] = (if not W[146] then W[476] else dA); e[1] = W[476][9][1]; W[476][11][1][e[1]] = (if W[85] == 361254 then n[1] else W[479]); e[1] = W[119][dl]; n[1] = e[1](g[1]); c[1] = {}; W[476][9][1] = fv; W[476][15][1] = W[476][9][1]; W[476][24][1] = W[476][15][1]; W[476][12][1] = W[119][dl]; I = W[476][12][1](); W[476][21][1] = (if W[85] ~= 361254 then W[513] else I)[(if W[78] then W[478] else W[476][11][1])]; c[1][W[476][24][1]] = (if W[85] == 361254 then W[476][21][1] else W); W[476][9][1] = go; W[476][15][1] = (if not W[146] then W[518] else W[476][9][1]); W[476][24][1] = W[476][15][1]; Y, C, u, R, O, t = u, i, Y, t, C, R; E = true; v = m(0x1, v) elseif not (25 ~= h) then W[476][12][1] = W[85] == 361254; local hA, hn, jJ = c[1], W[476][24][1], W[476][12][1]; hA[hn] = jJ; W[476][24][1] = fw; (if W[85] ~= 361254 then W[514] else c[1])[(if W[85] == 361254 then W[476][24][1] else W)] = W[476][28][1]; e[1] = c[1]; W[476][24][1] = {}; c[1] = W[476][24][1]; W[476][21][1] = (if not W[78] then W[119][fb] else W[491]); W[476][26][1] = ce; W[476][18][1] = (if W[78] then W[509] else n[1])[(if W[78] then W[485] else W[476][26][1])]; W[476][15][1] = W[476][18][1]; W[476][25][1] = W[476][15][1]; W[476][30][1] = not W[476][18][1]; if not W[476][30][1] then W[476][33][1], W[476][32][1], Y, t, O, i, R, V, C, T = B, Y, W[476][32][1], T, C, I, V, R, O, t; E = true; w = m(457687819, w) else t, O, i, R, V, C, T = T, C, I, V, R, O, t; E = true; w = m(w, 0x1b47c301) end end end elseif s == 10 then if x == 1669500 then if not (6 ~= h) then I, u, C, H, W[476][34][1], W[476][32][1] = W[476][34][1], l, H, C, W[476][32][1], I; E = true; v = m(v, 11) elseif not (h ~= 13) then repeat W[476][33][1], i, V, O = V, O, W[476][33][1], i; E = true; w = m(w, 254608654) until W[146] end elseif x == 1075802 then if not (29 ~= h) then if cr == nil then B = {(J - 275405340), (277129588 - J), (J - 275379808), (275405474 - J), (275405582 - J), (275472566 - J), (J - 275405262)}; l = {173, 185, 97, 247, 145, 170, (188 - 14) + 14}; R = ''; H = (J - 267744730) end; H, B, I, W[476][33][1], V = V, W[476][33][1], z, B, H; E = true; w = m(w, 0x1251a0d) end elseif x == 1018850 then if not (h ~= 16) then if go == nil then l = ah(i, I, B); go = l end; do local P; W[476][34][1] = R; P = i; i = Y; Y = P; P = u; u = V; V = P end; E = true; v, w = m(w, 0x3), v elseif not (h <= 18 or h >= 20) then if dx == nil then B = {216, 245, 164, 212, 90, 85, 120}; I = {(J - 260825494), (263755436 - J), (260825748 - J), (J - 257370822), (J - 260825528), (J - 260825428), (J - 260802282)}; Y = (267235278 - J); l = '' end; do local P; P = H; H = W[476][32][1]; W[476][32][1] = V; V = t; t = P end; E = true; v = m(125558026, v) end end elseif s == 8 then if not (1517044 ~= x) then if 8 < h and not (h >= 10) then W[476][34][1], W[476][32][1], t, I, V, H, Y, l = t, V, I, H, Y, l, W[476][32][1], W[476][34][1]; E = true; v = m(15, v) elseif 25 == h then W[476][34][1], z, u, t, i, l, B, W[476][32][1], Y, H = l, Y, i, T, u, I, t, H, W[476][32][1], W[476][34][1]; E = true; w = m(0x191db616, w) elseif h == 6 then W[476][8][1] = (function(az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, bH) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o for aJ = 892, 943, 3 do if aJ >= 904 then if aJ < 916 then if not (aJ <= 904) then if not (aJ <= 910) then if aJ ~= 914 then W[(90 + 298) - 298] = not true end else if aJ >= 910 then if not (aJ > 910) then W[(aJ - aJ) + 112] = 98383 end else if not (aJ < 907) then W[(aJ - aJ) + 745] = aJ + 1176 end end end else W[737] = aJ ~= 904 end else if not (aJ >= 931) then if not (aJ <= 919) then if not (aJ < 925) then if not (aJ <= 925) then if aJ >= 928 then W[(725 + 85) - 85] = aJ + 6210 end else if aJ >= 925 then W[aJ - 279] = aJ ~= 940 end end else if not (aJ > 922) then W[(791 + 234) - 234] = aJ + 9275 end end else if not (aJ <= 916) then if aJ ~= 920 then W[aJ - 57] = aJ + 8082 end else if aJ >= 916 then W[805] = aJ ~= 937 end end end else if aJ <= 931 then if aJ <= 931 then W[(110 + 223) - 223] = not false end else if aJ > 940 then return aI(...) else if not (aJ >= 940) then if 934 < aJ then if aJ ~= 938 then aM = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H = nil, nil, {}, nil, {}, nil, nil, nil local O, q, t, k, U, i, d, K, g, R, M, V, T = ... local c, e = (if W[112] ~= 98383 then 212401 else 0xd6735101), 0x166ab21c repeat local J = m(c, e); local x = J % 134217728; local h = J // 134217728; local s = (x // 13 + 469571) % 17; if s == 8 then if x > 1696219 and not (x >= 1696845) then if not (24 ~= h) then u[1] = U[1]; B = nil; b = nil; l[1] = R[1]; Y = (116422 + (-116421)); H = Y; o = l[1] + H; local jE = u[1]; Z = jE(B, b, o); return end end end if W[112] == 98383 then continue end until false end end else if not (aJ > 934) then W[(aJ - aJ) + 814] = aJ + 1388 end end else if 940 <= aJ then aI = aM end end end end end end else if not (aJ <= 898) then if 901 >= aJ then ab = aJ ~= 922 end else if aJ >= 898 then if aJ ~= 899 then W[(aJ - aJ) + 751] = aJ + 8375 end else if aJ > 892 then if aJ <= 895 then L = aJ + 586 end else W = {} end end end end end end)(az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, bH, ...) end end)(W[476][23], W[476][27], ao, ay, aC, y, ax, X, ba, W[476][6], W[476][28], K, U); W[476][19][1] = W[476][8][1]; k[1] = dx; y[1][k[1]] = W[476][19][1]; do local P; z = W[476][32][1]; W[476][32][1] = H; H = T; P = i; i = u; u = P end; E = true; v = m(v, 0x191db61d) end elseif not (x ~= 1133743) then if h == 27 then if cM == nil then O = ae(W[476][34][1], B, W[476][31][1]); cM = O end; B, T, Y, V = Y, V, T, B; E = true; w = m(w, 11) elseif 16 == h then if eY == nil then V = {153, 155, (130 + 25) - 25, 4, 237}; W[476][31][1] = {(290238265 - J), (290238277 - J), (J - 287573887), (290271277 - J), (291914533 - J), (J - 290238091), (J - 290238171)}; O = ''; W[476][34][1] = (J - 277582490) end; I, t, W[476][32][1] = t, I, W[476][34][1]; E = true; v = m(v, 31) elseif not (15 ~= h) then if eY == nil then O = ad(W[476][31][1], V, W[476][32][1]); eY = O end; u, W[476][32][1], C = T, C, W[476][32][1]; E = true; w = m(w, 0x2) elseif not (13 ~= h) then if fc == nil then W[476][31][1] = {(J - 290238002), (292092818 - J), (J - 290238072), (293441390 - J), (J - 290238200), (J - 290237980), (J - 290209954)}; V = {230, 204, 74, (156 - 17) + 17, 19, 133, 133, 166, (1 + 31) - 31, 172, 148, 129, 83, 30, 208, 23}; C = (297540029 - J); O = '' end; do local P; P = V; V = W[476][31][1]; W[476][31][1] = P; P = I; I = B; B = P end; E = true; w = m(0x19, w) elseif not (20 ~= h) then if fc == nil then O = af(C, W[476][31][1], V); fc = O end; do local P; P = l; l = B; B = P end; E = true; w = m(w, 0x8bdb218) end elseif 452846 == x then if not (h ~= 11) then if es == nil then W[476][32][1] = (120601821 - J); W[476][33][1] = ''; t = {(115928596 - J), (119229452 - J), (J - 115928550), (J - 115858692), (115928766 - J), (J - 115928450), (115957048 - J)}; O = {86, 169, 190, 226, (74 + 22) - 22, 6, 234, 57, 60, (79 - 14) + 14, 47, 9, 211, 72, (60 - 13) + 13, 230} end; do local P; P = R; R = V; V = P; P = I; I = u; u = P; P = W[476][33][1]; W[476][33][1] = z; z = P end; E = true; v = m(277823508, v) end elseif not (x >= 1335023) and x > 1326215 then if not (h <= 29 or h >= 31) then W[476][19][1] = ba[1]; W[476][8][1] = (if W[85] == 361254 then W[536] else W[481]); W[476][8][1] = (if W[85] ~= 361254 then W else eW); W[476][9][1] = du; k[1] = (if W[78] then W[501] else W[501]); k[1] = (if W[85] == 361254 then W[476][9][1] else W[507]); U[1], X[1], K[1], W[476][28][1], y[1] = W[476][19][1](W[476][8][1], k[1], W[476][23][1], W[476][27][1]); W[476][19][1] = (if U[1] then not W[146] else W[85] == 361254); W[476][30][1] = not W[476][19][1]; if not W[476][30][1] then do local P; P = H; H = l; l = P; P = i; i = W[476][34][1]; W[476][34][1] = P end; E = true; v, w = m(w, 322169351), v else I, u, W[476][33][1], C, i, V, H, Y, W[476][34][1], O = i, H, V, l, O, I, C, W[476][33][1], Y, W[476][34][1]; E = true; v = m(v, 0x2076f1d) end end elseif 789220 < x and not (x >= 863209) then if h == 15 then O, u, W[476][32][1], I, V, W[476][31][1], R = V, W[476][31][1], R, l, O, u, W[476][32][1]; E = true; v, w = m(w, 509020949), v end end end else local dv = m(aT, aR); local gx = dv // 256; dv = dv % 256; if gx ~= 564228 then if 11 == dv then local s = (x // 13 + 95135) % 13; if s == 12 then if 306720 == x then if not (h ~= 9) then W[476][22][1] = (if not W[146] then W else ax[1]); l = bM; z = W[476][22][1][l]; W[476][31][1], t, B, O, H = B, W[476][32][1], H, t, W[476][31][1]; E = true; v = m(0x5715f0f, v) end end end end end end continue end end end end else W[(ai - ai) + 78] = false end end end else if not (ai <= 497) then if ai > 501 then if ai >= 509 then W[ai + 118] = ai + 2562 else if ai <= 505 then W[(683 + 344) - 344] = ai + 2542 end end else if ai <= 501 then W[626] = ai + 4559 end end else if ai > 489 then if ai < 497 then if not (ai > 493) then ab = ai ~= 541 end else if ai <= 497 then W[146] = ai == ai end end else if not (ai <= 477) then if 485 >= ai then if not (ai > 481) then if ai ~= 482 then W = {} end else if not (485 ~= ai) then L = ai + 483 end end else if ai ~= 490 then W[(669 + 197) - 197] = ai + 7930 end end else if 473 < ai then if ai ~= 478 then L = ai - ai + 1 end else L = ai - ai + 1 end end end end end end end)(f, bH, a, aj, bQ, ...) end end)(u, S, H, X, b);
    W[476][4][1] = q;
    H[1], q = W[476][4][1], (109855 + (31034167642222));
    B = aY;
    W[476][2][1] = (if W[122] then 8086239 else 1);
    l[1] = W[476][2][1];
    return H[1](q, B, l[1]);
  end
elseif not (321115 <= x or 112534 >= x) then
  if not (h <= 17) and 19 > h then
    O, l[1], B, Y = I[1], B, O, k;
    g = m(g, 0x7);
  elseif not (21 ~= h) then
    if W[202] == 321496 then
      S[1] = W[107][fj];
      X[1] = S[1];
      o[1] = fQ;
      S[1] = o[1];
      u[1] = X[1][(if W[202] ~= 321496 then W else S[1])];
      local gC = u[1];
      b[1] = gC(X[1]);
      H[1] = (if b[1] then W[122] else W[41]);
      if not H[1] then
        C, B, t, O, Z, o[1] = o[1], O, C, B, t, Z;
        g = m(0x17, g);
      else
        do
          local P;
          P = C;
          C = o[1];
          o[1] = Z;
          Z = t;
          t = P;
        end
        g = m(0x1f, g);
      end
    else
      W[1060] = W[202];
    end
  end
end
-- [s=10]
if x == 1694013 then
  if not (18 <= h or 15 >= h) then
    if W[202] == 321496 then
      if fC == nil then
        k = '';
        W[476][4][1] = {
          (33 + 3) - 3,
          162,
          217,
          189,
          (216 + 30) - 30,
          253,
          245,
          32,
          (176 - 11) + 11,
          83,
          117,
          31,
          48,
          (109 - 3) + 3,
          (217 + 22) - 22,
          107,
          222,
          223,
          (26 - 11) + 11,
          164,
          148,
          (127 + 23) - 23,
          224,
          134,
          (54 + 5) - 5,
          (248 - 5) + 5,
          62,
          0,
          172,
          78,
          (16 + 30) - 30,
          91,
          121
        };
        Y = {(433667448 - J), (434527032 - J), (433708168 - J), (433667522 - J), (433667352 - J), (435416074 - J), (J - 433667252)};
        t = (J - 419869860);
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
  elseif not (7 <= h or 5 >= h) then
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
    U, g = g, m(U, 0x2);
  end
end
-- [s=14]
if x == 1035525 then
  if not (24 ~= h) then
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
  elseif 25 == h then
    if aY == nil then
      W[476][4][1] = {(265094456 - J), (J - 265094332), (J - 264884358), (J - 265034676), (265703422 - J), (265094642 - J), (265094534 - J)};
      e[1] = (J - 256999192);
      B = {};
      t = '';
    end
    l[1], c, y[1], k, W[476][2][1], Z, C = W[476][2][1], C, k, y[1], l[1], B, c;
    g = m(g, 0x12);
  end
end
-- [s=16]
if 1146614 == x then
  if not (4 ~= h) then
    if fl == nil then
      k = ah(t, Y, W[476][4][1]);
      fl = k;
    end
    e[1], I[1] = I[1], e[1];
    g = m(g, 0x8a7cb15);
  end
elseif 1114588 == x then
  if not (h ~= 4) then
    W[107] = nil;
    W[135] = nil;
    W[89] = nil;
    y[1] = nil;
    g = m(0x3f808b04, g);
  elseif not (h ~= 15) then
    o[1], c, C, O, Z, k = y[1], C, k, Z, O, c;
    U = m(0x73c0616, U);
  end
end

-- site 1: J = x * 32 + h, s = (x // 11 + 128985) % 17, 18 states
-- [s=0]
if not (1510899 ~= x) then
  if not (4 ~= h) then
    W[927] = W[101] + 723;
    W[514][9][1] = bd;
    W[514][2][1] = K[1][(if W[101] == 256603 then W[514][9][1] else W[552])];
    W[514][11][1] = (if not W[4] then W[526] else W[548]);
    W[514][11][1] = (if W[4] then aU else W[559]);
    y = (if W[101] ~= 256603 then W[538] else W[514][2][1])[(if W[101] ~= 256603 then W else W[514][11][1])];
    O = bd;
    W[514][4][1] = K[1][O];
    g = aL;
    p = g;
    local gy, hc = W[514][4][1], p;
    c = gy[hc];
    l[1], T[1] = y, o[1](c);
    W[514][2][1] = function(...)
      local kb = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B for an = 508, 623, 5 do if an < 563 then if not (an <= 538) then if not (an < 548) then if not (an <= 553) then W[(an - an) + 89] = true else if 548 >= an then if an >= 548 then W[an + 205] = an ~= 533 end else if 553 >= an then W[(an - an) + 704] = an + 1931 end end end else if not (an > 543) then end end else if 533 < an then if an == 538 then W[an + 75] = an + 5143 end else if not (an >= 518) then if an <= 508 then if an ~= 509 then L = an - an + 0 end else if an <= 513 then W = {} end end else if 518 >= an then if not (an ~= 518) then W[(799 + 372) - 372] = an + 4067 end else if an >= 533 then if an ~= 534 then ab = an ~= 558 end else if an < 528 then if an <= 523 then L = an + 831 end else if an ~= 529 then W[an + 159] = an ~= 508 end end end end end end end else if not (an > 583) then if not (an <= 573) then if 583 > an then if not (an > 578) then W[856] = an + 5908 end else if 583 == an then W[(an - an) + 897] = an + 4841 end end else if 568 > an then W[(618 + 443) - 443] = an + 2889 else if 568 >= an then if not (an > 568) then W[724] = an + 5714 end else if 573 <= an then W[an + 48] = an + 7345 end end end end else if not (an >= 608) then if 598 >= an then if not (an <= 588) then if not (an < 598) then W[(an - an) + 852] = an + 7812 else W[an + 36] = an + 2401 end else if an == 588 then W[an - 375] = 719886 end end else W[685] = an ~= 618 end else if an >= 618 then if 623 > an then if 618 == an then u = o end else if an == 623 then return u(...) end end else if not (an < 613) then if not (an < 613) then o = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n = {}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, {}, nil, nil, {}, nil, {}, nil, nil, {}, nil, nil, {}, {}, {}, nil W[437] = {}; for ak = 1, 5 do W[437][ak] = {} end; local ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co, cP, db, ap, cf, dd, al, dZ, eA, dy, dL, ex, ey, el, em, aG = ... local v, w = (if W[198] then 1218757 else 3534089793), (if W[198] then 556270 else 0x92a3b5a5) repeat local J = m(v, w); local x = J % 134217728; local h = J // 134217728; local s = (x + 696003) % 7; if s == 3 then if 1981549 == x then if 4 == h then do local P; N[1] = l; M[1] = z[1]; l = Y; Y = b; b = V; c = U; U = q; q = O; O = X; X = I; I = d; d = W[437][3][1]; W[437][3][1] = Z; Z = T; T = K[1]; u = o[1]; o[1] = S; S = W[437][4][1]; W[437][4][1] = y; y = R; R = e; K[1] = p[1]; p[1] = t[1]; t[1] = k; k = H; H = n; n = W[437][2][1]; W[437][2][1] = C; C = i[1]; i[1] = g; g = B; B = W[437][5][1] end; v, w = w, m(v, 0xa0031aff) elseif not (h <= 0) and not (h >= 2) then z[1] = (if not W[198] then false else 7883193); Z = z[1]; K[1] = (if W[198] then W[466] else W[489]); K[1] = (if not W[89] then W[484] else bo[1]); d = cG; t[1], H, u = Y, t[1], H; w = m(w, 3759807359) end elseif 199698 > x and 178427 < x then if 2 == h then R[C] = H; R = 204; u, q = q, u; v = m(0x5010fdbe, v) end elseif 1424599 < x and 1444126 > x then if h == 23 then do local P; g = W[437][4][1]; W[437][4][1] = d; d = V; V = X; b = M[1]; P = U; U = C; C = P; P = W[437][3][1]; W[437][3][1] = N[1]; N[1] = n; n = P; P = W[437][2][1]; W[437][2][1] = O; O = P end; v = m(1879048192, v) elseif not (2 <= h or 0 >= h) then t[1] = (if not W[198] then W[481] else W[481]); t[1] = (if W[213] == 719886 then dT else W); N[1] = (if t[1] ~= K[1] then W[213] == 719886 else W[198]); R = not N[1]; e = R; k = e; U, V, n, W[437][3][1], C, N[1] = C, X, W[437][3][1], N[1], U, n; w = m(w, 3221225472) elseif not (25 ~= h) then if not k then do local P; H = S; S = y; y = q; M[1] = z[1]; P = T; T = W[437][3][1]; W[437][3][1] = P; P = O; O = o[1]; o[1] = P; P = b; b = t[1]; t[1] = V; V = P end; w = m(0x300e66ec, w) else b, V, M[1], o[1], t[1], O = t[1], b, z[1], O, V, o[1]; v = m(v, 1208903404) end end end elseif s == 4 then if not (179369 <= x or 145139 >= x) then if not (h <= 8 or h >= 10) then U = W[437][3][1]; do local P; b = K[1]; z[1] = g; c = O; P = S; S = R; R = P end; w = m(w, 2415919104) elseif not (h ~= 27) then e = (if not W[89] then W[500] else W[439]); e = (if not W[198] then U else W[440]); S = e; g, q, Y, y, H = u, y, H, q, Y; v, w = w, m(1611774235, v) end elseif x == 1329955 then if not (h <= 15 or h >= 17) then H, n, Y, e, W[437][5][1], Z, W[437][3][1], l, T, S, y = S, l, Z, Y, o[1], e, T, n, W[437][3][1], y, q; w = m(0xc8000000, w) elseif 31 == h then do local P; X = S; W[437][5][1] = o[1]; z[1] = U; o[1] = i[1]; i[1] = k; P = l; l = n; n = P; P = T; T = I; I = W[437][4][1]; W[437][4][1] = P; P = e; e = Y; Y = Z; Z = P; P = H; H = u; u = P end; w = m(3624958768, w) elseif not (h ~= 9) then U = W[89]; e = U; k = bo[1]; b = (if not W[198] then bS else W[481]); k[b] = (if W[213] ~= 719886 then W[492] else e); u, z[1], I, T, H = H, U, T, I, u; w = m(w, 0x600fc7f9) elseif not (h <= 4 or h >= 6) then o[1], I, W[437][4][1], i[1], X = i[1], W[437][4][1], I, k, S; w = m(135297840, w) end elseif x == 1209219 then if not (6 <= h or 4 >= h) then if bv == nil then B = ad(X, O, g); bv = B end; W[437][4][1], d, M[1], q = d, W[437][4][1], g, H; v, w = w, m(0xa8000000, v) elseif not (16 ~= h) then if bO == nil then O = {236, (211 + 21) - 21, 155, 91, (50 + 26) - 26, 132, 12, 132, 232, 182}; B = ''; M[1] = (J - 2131964946); X = {(J - 2148692784), (J - 2148692708), (2151072270 - J), (2148758336 - J), (2149496032 - J), (J - 2148692740), (2148692916 - J)} end; g, O, H, o[1] = N[1], o[1], i[1], O; w = m(0xd0000000, w) elseif 10 == h then if bO == nil then B = ad(X, o[1], M[1]); bO = B end; do local P; i[1] = l; N[1] = C; P = V; V = O; O = P; P = e; e = U; U = P; P = g; g = H; H = P end; v, w = m(w, 2550136832), v elseif not (25 ~= h) then if aU == nil then B = ''; M[1] = (J - 3341740793); X = {(J - 3356652268), (J - 3355053558), (3356694988 - J), (3356652420 - J), (J - 3356652182), (3359849224 - J), (3356652494 - J)}; o[1] = {83} end; e, X, W[437][3][1], l, C, Z, N[1] = W[437][3][1], N[1], e, u, S, R, X; w = m(1476395008, w) elseif 18 == h then if aU == nil then B = ah(M[1], N[1], o[1]); aU = B end; C, W[437][3][1], q, N[1] = W[437][3][1], C, N[1], q; v, w = m(0x780812ef, w), v end elseif not (1724916 ~= x) then if h == 18 then Y = bo[1]; z[1] = bS; Z = (if W[213] == 719886 then Y else W[490])[(if W[89] then z[1] else W[484])]; K[1] = Z; M[1], B, y, H, z[1], l, d = d, z[1], k, K[1], B, Z, M[1]; v = m(3087007744, v) elseif not (h ~= 5) then if not H then k, Z, c, S, q, X, y, R, M[1], W[437][4][1], T = W[437][4][1], Y, M[1], y, H, T, S, c, R, q, X; w = m(0xd0000000, w) else do local P; K[1] = H; k = W[437][4][1]; P = T; T = X; X = P; P = M[1]; M[1] = R; R = P end; w = m(805306368, w) end elseif 3 == h then do local P; o[1] = W[437][3][1]; W[437][3][1] = k; Z = Y; Y = q; q = K[1]; P = S; S = y; y = B; B = P; P = R; R = c; c = P end; v = m(0x381b8297, v) elseif not (31 ~= h) then do local P; K[1] = R; Y = W[437][4][1]; o[1] = W[437][3][1]; H = T; W[437][3][1] = k; k = c; T = I; c = t[1]; P = M[1]; M[1] = p[1]; p[1] = P; P = l; l = q; q = P; P = B; B = N[1]; N[1] = y; y = P end; v = m(0x800c45e, v) end end elseif s == 1 then if x == 1400204 then if not (7 ~= h) then if aL == nil then O = (J - 930400156); p[1] = {(940924509 - J), (J - 937202701), (J - 940861203), (J - 940924233), (J - 940924069), (942104117 - J), (J - 940924269)}; y = {13}; i[1] = '' end; N[1], C, W[437][4][1], H, W[437][3][1], V, M[1], R = t[1], W[437][3][1], H, W[437][4][1], C, M[1], V, X; w = m(0x30000000, w) elseif not (h <= 0 or h >= 2) then if aL == nil then i[1] = ah(O, p[1], y); aL = i[1] end; n, Y, K[1], W[437][2][1], X, M[1], g = Y, n, W[437][2][1], K[1], M[1], O, R; w = m(w, 0x40000000) elseif not (9 ~= h) then if bS == nil then i[1] = ''; y = {(35 - 20) + 20, 29, 124, (209 + 31) - 31}; M[1] = (1217312685 - J); p[1] = {(J - 1206276399), (1209359875 - J), (J - 1209359569), (1210377589 - J), (J - 1209359573), (J - 1209339515), (J - 1209359675)} end; y, R, i[1], B, W[437][5][1] = b, d, W[437][5][1], y, i[1]; v, w = w, m(v, 671088640) elseif 12 == h then if bS == nil then W[437][5][1] = ae(M[1], B, p[1]); bS = W[437][5][1] end; d, l, I, C, M[1], b, H = C, I, l, W[437][4][1], H, V, M[1]; v = m(0xe0000000, v) elseif 16 == h then if cb == nil then p[1] = {(J - 2148883817), (2150939117 - J), (2148884099 - J), (J - 2147396985), (2148883899 - J), (2148884095 - J), (2148892921 - J)}; W[437][5][1] = ''; H = (J - 2137891453); B = {128, 220, (42 - 28) + 28, (84 - 22) + 22, 210} end; W[437][3][1], V, t[1], I, O, o[1] = I, z[1], C, W[437][3][1], o[1], c; w = m(0x8198339, w) end elseif not (843445 ~= x) then if not (18 <= h or 16 >= h) then if cb == nil then W[437][5][1] = af(H, B, p[1]); cb = W[437][5][1] end; do local P; z[1] = b; C = K[1]; K[1] = H; W[437][4][1] = N[1]; N[1] = Z; P = W[437][5][1]; W[437][5][1] = W[437][3][1]; W[437][3][1] = P end; w = m(w, 2952790016) elseif 8 > h and 6 < h then if aY == nil then W[437][3][1] = ''; K[1] = (950253377 - J); p[1] = {(942472934 - J), (940367552 - J), (940367548 - J), (943363518 - J), (J - 940367342), (J - 940323802), (940367590 - J)}; B = {} end; R, c, u, k, W[437][2][1], I = n, W[437][2][1], R, I, u, k; v, w = m(0x10000000, w), v elseif not (h ~= 5) then if aY == nil then W[437][3][1] = ae(K[1], B, p[1]); aY = W[437][3][1] end; do local P; H = R; P = z[1]; z[1] = C; C = P; P = t[1]; t[1] = y; y = P end; w = m(w, 0xe812c68e) end elseif 95523 == x then if not (h <= 6) and 8 > h then I = 500; R = I; Z = R; V = Z > M[1]; R = V; b = R; do local P; t[1] = V; S = Y; W[437][3][1] = K[1]; k = e; P = l; l = O; O = P; P = i[1]; i[1] = W[437][2][1]; W[437][2][1] = P end; w = m(1744830464, w) elseif not (h ~= 10) then while W[198] do W[1069] = W[213] end; if not b then do local P; K[1] = W[437][5][1]; Y = S; P = W[437][2][1]; W[437][2][1] = z[1]; z[1] = P; P = d; d = n; n = X; X = P end; v, w = m(0x48079946, w), v else do local P; P = d; d = X; X = P; P = W[437][2][1]; W[437][2][1] = z[1]; z[1] = P; P = W[437][5][1]; W[437][5][1] = S; S = P end; v = m(0xd8079946, v) end end elseif 1916188 == x then if h < 18 and 16 < h then do local P; M[1] = C; P = W[437][4][1]; W[437][4][1] = n; n = P; P = K[1]; K[1] = q; q = P end; v, w = w, m(v, 2818572288) elseif not (h <= 3 or h >= 5) then M[1] = bo[1]; H = (if not W[89] then W[482] else cG); R = M[1][H]; Y = R; B = Y; X, z[1], C, t[1], i[1] = z[1], X, y, H, c; w = m(0x581919c9, w) end elseif not (271573 ~= x) then if not (16 <= h or 14 >= h) then X = (if R then not W[89] else W[89]); if not X then do local P; H = B; y = U; P = W[437][4][1]; W[437][4][1] = o[1]; o[1] = e; e = P end; v, w = m(w, 0x2010dd11), v else do local P; y = U; U = z[1]; H = B; P = b; b = q; q = P; P = T; T = O; O = o[1]; o[1] = e; e = W[437][4][1]; W[437][4][1] = P end; v = m(v, 0x3010dd11) end end end elseif s == 2 then if not (x ~= 1260940) then if not (23 ~= h) then if S then do local P; O = c; K[1] = N[1]; P = q; q = X; X = P end; v = m(v, 805306368) else do local P; K[1] = N[1]; O = t[1]; t[1] = c; P = k; k = U; U = P; P = q; q = X; X = P end; v = m(v, 2550989281) end elseif not (h <= 16 or h >= 18) then S, p[1], M[1], k, O, U, V, t[1] = O, V, B, U, t[1], k, p[1], S; v, w = w, m(0x800d01e1, v) end elseif x == 1728876 then if 29 == h then if bk == nil then M[1] = (J - 3889170248); o[1] = {198, 235}; q = {(J - 3891315297), (3894043201 - J), (J - 3894042903), (3894944073 - J), (J - 3894042827), (3894082813 - J), (J - 3894042979)}; B = '' end; p[1], n, S, W[437][2][1], R = H, W[437][2][1], p[1], n, V; w = m(0x18153c7d, w) end elseif 892495 == x then if 16 == h then if W[213] == 719886 then if bq == nil then R = {216}; q = {(2150832516 - J), (J - 2148376020), (2148376372 - J), (2151383948 - J), (2148376328 - J), (2148402818 - J), (J - 2148376046)}; M[1] = (J - 2131848731); B = '' end; I, W[437][3][1], N[1], b, K[1], X = K[1], b, X, W[437][3][1], I, N[1]; w = m(w, 2818572288) else W[1039] = W[213] end elseif not (h <= 4 or h >= 6) then if bq == nil then B = ae(M[1], R, q); bq = B end; W[437][3][1], W[437][4][1], p[1], Y, O, B, c, i[1], t[1] = p[1], Y, W[437][3][1], W[437][4][1], i[1], t[1], T, o[1], B; v = m(0x88000000, v) elseif not (21 <= h or 19 >= h) then V = bo[1]; g = bv; local iF, hz = V, g; c = iF[hz]; K[1] = c; I = not c; if I then do local P; T = U; U = l; P = d; d = N[1]; N[1] = P end; w = m(806866875, w) else M[1], B, y, U, H, T, N[1], z[1], l, d = N[1], z[1], k, l, K[1], U, d, B, Z, M[1]; v = m(v, 0x8817cfbb) end end elseif not (1825791 ~= x) then if not (h ~= 24) then if by == nil then B = {66, 141, 41, 191}; K[1] = (J - 3212050667); W[437][3][1] = ''; p[1] = {(3223051418 - J), (3224266440 - J), (3223051268 - J), (J - 3221106070), (3223051348 - J), (J - 3223051042), (3223083712 - J)} end; do local P; R = l; P = q; q = g; g = P end; w = m(0x8805c3c4, w) elseif h == 9 then if by == nil then W[437][3][1] = af(K[1], B, p[1]); by = W[437][3][1] end; k, S, p[1], B = S, k, B, p[1]; w = m(0x38000000, w) elseif not (14 ~= h) then if bZ == nil then W[437][3][1] = ''; K[1] = (1885456139 - J); p[1] = {(185 + 27) - 27, 144, (90 - 19) + 19, 23}; B = {(J - 1880873748), (1880874182 - J), (1881494388 - J), (1880935844 - J), (1884752620 - J), (1880874230 - J), (1880874078 - J)} end; do local P; P = g; g = i[1]; i[1] = P; P = N[1]; N[1] = W[437][4][1]; W[437][4][1] = z[1]; z[1] = P end; w = m(w, 536870912) elseif not (h <= 9) and 11 > h then if bZ == nil then W[437][3][1] = ad(B, p[1], K[1]); bZ = W[437][3][1] end; z[1], B, U, c, t[1], b, n = t[1], H, c, U, z[1], I, B; v = m(v, 0x18186e4c) end elseif 416740 == x then if not (9 <= h or 7 >= h) then W[208] = getfenv(); W[86] = string; W[55] = string.char; I, n, W[437][5][1], g, u = n, I, u, X, g; v = m(v, 0xf0000000) elseif 22 == h then W[29] = W[55](((247 + 256 - 145) - (((247 + 256 - 145)) // 256) * 256), ((170 + 256 - 59) - (((170 + 256 - 59)) // 256) * 256), ((29 + 256 - 171) - (((29 + 256 - 171)) // 256) * 256), ((82 + 256 - 229) - (((82 + 256 - 229)) // 256) * 256), ((58 + 256 - 217) - (((58 + 256 - 217)) // 256) * 256), ((93 + 256 - 233) - (((93 + 256 - 233)) // 256) * 256)); W[132] = W[86][W[29]]; W[437][3][1], W[437][2][1], z[1], k = l, O, k, z[1]; v = m(1073741824, v) elseif 31 > h and h > 29 then if cG == nil then u = (J - 4011234840); e = {(J - 4026948527), (4026948613 - J), (4029960147 - J), (4027007709 - J), (4027751669 - J), (J - 4026948531), (J - 4026948483)}; K[1] = ''; V = {82, 26, 216} end; do local P; W[437][4][1] = C; C = g; g = W[437][5][1]; W[437][5][1] = M[1]; P = q; q = p[1]; p[1] = P end; v = m(0x10000000, v) elseif 28 == h then if cG == nil then K[1] = ad(e, V, u); cG = K[1] end; X, S, B, c, b = p[1], b, c, B, S; v = m(v, 0xd8000000) elseif h == 7 then if aN == nil then V = {53, 160, 164, 186}; u = (J - 938521728); e = {(939941005 - J), (939998109 - J), (939940953 - J), (J - 937507585), (939940911 - J), (J - 939940707), (939945287 - J)}; K[1] = '' end; do local P; M[1] = t[1]; P = H; H = Z; Z = P; P = n; n = N[1]; N[1] = P end; w = m(0xa81114ea, w) end elseif not (x ~= 274451) then if 4 == h then Z = C; e = Z; n = (if C then not W[89] else W[213] == 719886); if not n then p[1], o[1], q = o[1], p[1], O; w = m(0x30070629, w) else do local P; q = W[437][2][1]; W[437][2][1] = W[437][3][1]; W[437][3][1] = N[1]; N[1] = O; U = n; n = l; P = C; C = M[1]; M[1] = P; P = i[1]; i[1] = p[1]; p[1] = o[1]; o[1] = P end; v, w = m(3221685801, w), v end end end elseif s == 5 then if x == 1527566 then if not (h ~= 18) then if aN == nil then K[1] = af(u, V, e); aN = K[1] end; l, d, p[1], V, Y = d, N[1], y, Y, V; w = m(w, 4160749568) elseif 13 == h then if cw == nil then e = {(1746358123 - J), (J - 1744526519), (1746416093 - J), (1746358211 - J), (J - 1746357959), (1749126907 - J), (1746358033 - J)}; K[1] = ''; Y = {34, (122 + 29) - 29, 190, (22 - 22) + 22, (37 + 23) - 23, 68, (162 + 12) - 12, (223 + 14) - 14}; u = (1756705194 - J) end; do local P; y = Y; P = K[1]; K[1] = i[1]; i[1] = P; P = k; k = C; C = P end; v = m(v, 0x8000000) elseif not (h ~= 12) then if cw == nil then i[1] = ah(u, e, y); cw = i[1] end; do local P; t[1] = o[1]; Y = R; P = Z; Z = n; n = P end; w = m(4160749568, w) elseif not (19 ~= h) then if dU == nil then i[1] = ''; e = {(J - 2551664255), (J - 2549178449), (J - 2551651037), (J - 2551664323), (2551664403 - J), (2552501479 - J), (2551664643 - J)}; u = (J - 2540660416); y = {5, 114, 102, (31 + 16) - 16, (230 + 16) - 16, 134, 8, 37, 129, 167, 45, 18, 76, 53, 202, (60 - 26) + 26, (141 - 29) + 29, 67, 53, (225 + 4) - 4, 203, 181, 49, 246, 241, 246, 92, 74, 25, 131, 220, (28 + 6) - 6, 40, 236, 75, (223 - 1) + 1, 156, 241, 189, 107, 136, 8} end; S, d, W[437][4][1], C = W[437][4][1], C, S, d; w = m(w, 0x38000000) elseif not (20 ~= h) then if dU == nil then i[1] = ah(u, e, y); dU = i[1] end; b, u, e, o[1], p[1], O, X = X, g, p[1], B, e, u, b; w = m(w, 2550272642) end elseif 1972283 == x then if not (24 ~= h) then if by == nil then K[1] = (3234198351 - J); p[1] = {(J - 3223197600), (3224412932 - J), (3223197760 - J), (J - 3221252562), (J - 3223197670), (3223197976 - J), (J - 3223165306)}; B = {66, (141 + 3) - 3, (41 - 23) + 23, 191}; W[437][3][1] = '' end; do local P; R = l; P = g; g = q; q = P end; w = m(w, 0x88000000) elseif h == 9 then if by == nil then W[437][3][1] = af(K[1], B, p[1]); by = W[437][3][1] end; k, S, p[1], B = S, k, B, p[1]; v = m(939901892, v) elseif not (14 ~= h) then if bZ == nil then W[437][3][1] = ''; B = {(J - 1881020240), (J - 1881020276), (J - 1880400070), (J - 1880958614), (1884899112 - J), (J - 1881020228), (J - 1881020380)}; K[1] = (1885602631 - J); p[1] = {185, 144, 90, 23} end; N[1], W[437][4][1], z[1], g, i[1] = W[437][4][1], z[1], N[1], i[1], g; v = m(0x2005c3c4, v) elseif not (h ~= 10) then if bZ == nil then W[437][3][1] = ad(B, p[1], K[1]); bZ = W[437][3][1] end; z[1], B, U, c, t[1], b, n = t[1], H, c, U, z[1], I, B; w = m(w, 0x181dad88) end end elseif s == 6 then if 1790025 > x and x > 1731798 then if 30 == h then while W[198] do W[941] = W[213] end; g = W[208][bk]; K[1] = bj; l = (if not W[198] then g else W[471])[(if W[89] then K[1] else W[445])]; Z = (if W[213] == 719886 then l else W[477])(); y = bo[1]; q = bZ; o[1] = y[(if W[198] then W[466] else q)]; u = (if not W[89] then W[499] else W[496]); u = (if not W[198] then Z - o[1] else W[439]); I, M[1], n, p[1], g, K[1], W[437][2][1], W[437][4][1] = M[1], n, X, W[437][2][1], K[1], g, p[1], Y; v = m(4160749568, v) elseif not (2 <= h or 0 >= h) then if W[213] == 719886 then V = u; K[1] = bo[1]; g = cw; l = K[1][(if not W[198] then g else W[464])]; M[1] = (152651 + (-152651)); Z = M[1]; N[1] = (if Z ~= l then not W[198] else not W[89]); n, W[437][3][1] = W[437][3][1], n; v = m(2818572288, v) else W[1047] = W[213] end elseif not (h ~= 20) then y = not N[1]; U = y; q = U; T = not y; if T then c, V, B, X, U, b, W[437][4][1], R, i[1], C, l, g, e, q, N[1], t[1], d, T, Y, k, I, z[1], Z, S, n, o[1], W[437][5][1], y, H = W[437][5][1], o[1], C, T, n, V, I, Z, k, y, S, u, U, b, l, e, M[1], O, B, z[1], N[1], g, K[1], q, W[437][4][1], d, i[1], H, c; v = m(v, 0x1809a826) else do local P; Y = U; P = z[1]; z[1] = I; I = P; P = V; V = W[437][5][1]; W[437][5][1] = P; P = k; k = l; l = P end; v = m(0x80000000, v) end elseif 4 == h then o[1] = (-205006 + (205066)); u = o[1] <= W[437][5][1]; n = u; T = not u; if T then o[1], V, z[1], X, T, N[1], R, H, I, U, e, k, Z, n, q, b = V, o[1], T, n, z[1], Z, l, b, k, e, M[1], I, N[1], q, i[1], H; v = m(v, 0xa807a8b6) else do local P; X = q; R = l; U = e; e = M[1]; P = H; H = b; b = P; P = Z; Z = N[1]; N[1] = P; P = k; k = I; I = P end; v = m(3355476687, v) end end elseif not (x >= 1359835) and 1351019 < x then if not (h ~= 18) then while W[198] do W[971] = W[213] end; Y = bo[1]; z[1] = bS; Z = Y[(if W[213] ~= 719886 then W[454] else z[1])]; K[1] = Z; M[1], B, y, H, z[1], l, d = d, z[1], k, K[1], B, Z, M[1]; w = m(3087984691, w) elseif not (6 <= h or 4 >= h) then if W[213] == 719886 then if not H then do local P; Z = Y; k = W[437][4][1]; W[437][4][1] = q; q = H; P = c; c = M[1]; M[1] = R; R = P; P = T; T = X; X = P; P = y; y = S; S = P end; v, w = m(0xd00ee833, w), v else k, R, K[1], X, M[1], T = W[437][4][1], M[1], H, T, R, X; v = m(0x300ee833, v) end else W[1068] = W[213] end elseif not (3 ~= h) then o[1], W[437][3][1], Z, c, y, S, q, B, R, Y = W[437][3][1], k, Y, R, B, y, K[1], S, c, q; w = m(w, 0x38156aa4) elseif h == 31 then o[1], T, W[437][3][1], M[1], k, y, l, B, N[1], K[1], q, p[1], Y, H, c = W[437][3][1], I, k, p[1], c, B, q, N[1], y, R, l, M[1], W[437][4][1], T, t[1]; w = m(135146605, w) end elseif not (339268 ~= x) then if 8 == h then I = (if W[213] == 719886 then W else W[462]); I = (if not W[89] then W[462] else (if Z ~= R then W[89] else not W[89])); C = (if I then not W[89] else W[213] == 719886); u = (if C then W[198] else W[89]); if not u then do local P; B = k; c = H; Y = R; R = l; l = W[437][5][1]; P = z[1]; z[1] = u; u = P; P = I; I = N[1]; N[1] = P end; v, w = m(2147483648, w), v else t[1], z[1], B, Z, Y, R, p[1], k, N[1], I, U, u, c, l = p[1], u, k, b, R, H, t[1], U, I, N[1], Z, z[1], l, W[437][5][1]; v = m(1746351663, v) end elseif 24 == h then W[905] = W[213] + 112; C = W[208][bk]; g = (if W[213] ~= 719886 then W[487] else bj); p[1] = (if W[89] then C else W[471])[(if not W[89] then W[489] else g)]; Y = p[1](); c = bo[1]; d = bZ; e = (if W[213] == 719886 then W[454] else W[447]); e = (if not W[198] then d else W[453]); B = (if W[89] then W[449] else W); B = (if W[198] then W else e); c[B] = Y; p[1], b, g, U, t[1], Y, S, y, C, W[437][2][1], z[1], Z, R, O, T, q, I, i[1], d, l, c, X, K[1], M[1], W[437][3][1], o[1], n, H, u, B, W[437][4][1], k = S, p[1], M[1], z[1], B, b, W[437][4][1], Y, i[1], C, W[437][2][1], c, e, X, K[1], O, d, T, W[437][3][1], t[1], U, N[1], I, Z, u, g, R, n, o[1], l, y, q; w = m(1477970902, w) elseif not (h ~= 5) then Y = (if not W[89] then W[485] else dy[1]); C = (if not W[198] then Y else W[494])(u); d = 401; Y = d; C = (if U == Y then not W[198] else W[198]); g = C; z[1] = not C; if z[1] then do local P; V = k; k = g; P = z[1]; z[1] = W[437][4][1]; W[437][4][1] = M[1]; M[1] = B; B = l; l = P end; w = m(2417018738, w) else W[437][4][1], M[1], B, V, k = M[1], B, W[437][4][1], k, g; v = m(0xf817362f, v) end elseif 26 == h then g, l, b, z[1], O, W[437][2][1], W[437][4][1], d, B = W[437][4][1], z[1], M[1], B, W[437][2][1], O, d, V, l; v = m(3624978290, v) end elseif 243123 == x then if not (9 ~= h) then if aV == nil then K[1] = (J - 1195891688); n = {(J - 1208202640), (J - 1207358930), (1208219300 - J), (J - 1208202566), (1208202822 - J), (1210825664 - J), (1208202778 - J)}; p[1] = {(242 + 18) - 18, 84, 174, 68, 42}; W[437][3][1] = '' end; do local P; l = t[1]; I = d; P = X; X = n; n = P; P = c; c = g; g = P; P = U; U = V; V = P end; w = m(w, 3221225472) elseif 17 == h then if aV == nil then W[437][3][1] = ah(K[1], X, p[1]); aV = W[437][3][1] end; do local P; H = T; P = K[1]; K[1] = g; g = P; P = W[437][4][1]; W[437][4][1] = C; C = P end; w = m(0x20000000, w) elseif h == 21 then while W[198] do W[940] = W[213] end; if bj == nil then X = {(J - 2818815286), (2818959104 - J), (J - 2818815334), (J - 2818569510), (J - 2818815270), (J - 2818815392), (J - 2818812374)}; p[1] = {181, 113, (208 + 11) - 11, 157, 250}; W[437][3][1] = ''; g = (2831752235 - J) end; b, d, T, p[1], R, O = R, W[437][5][1], c, O, b, p[1]; w = m(0x88000000, w) elseif h == 4 then W[964] = W[213] + 225; if bj == nil then W[437][3][1] = af(g, O, X); bj = W[437][3][1] end; do local P; W[437][5][1] = z[1]; z[1] = C; C = b; P = y; y = S; S = P end; w = m(w, 671088640) elseif not (1 ~= h) then if bv == nil then W[437][3][1] = ''; g = (J - 119657231); X = {(J - 134460640), (J - 134460754), (J - 131239344), (134497998 - J), (137756588 - J), (134460942 - J), (134460948 - J)}; O = {123, (4 + 5) - 5, 55, 135, 131, 248, 78, (2 + 20) - 20} end; do local P; t[1] = T; b = M[1]; T = q; c = z[1]; P = B; B = W[437][3][1]; W[437][3][1] = P end; v = m(538035760, v) end elseif 1186667 == x then if h == 8 then while W[198] do W[935] = W[213] end; I = Z ~= R; C = (if I then not W[89] else not W[198]); u = not C; if not u then do local P; c = H; B = k; Y = R; R = l; l = W[437][5][1]; P = z[1]; z[1] = u; u = P; P = N[1]; N[1] = I; I = P end; w = m(0x8017362f, w) else t[1], z[1], B, Z, Y, R, p[1], k, N[1], I, U, u, c, l = p[1], u, k, b, R, H, t[1], U, I, N[1], Z, z[1], l, W[437][5][1]; v = m(0x68000000, v) end elseif not (h <= 23 or h >= 25) then C = W[208][bk]; g = bj; p[1] = (if not W[198] then C else W[495])[(if not W[198] then g else W[468])]; Y = p[1](); c = (if not W[198] then W[447] else W[476]); c = (if not W[198] then bo[1] else W[479]); d = bZ; e = d; B = e; c[B] = Y; p[1], b, g, U, t[1], Y, S, y, C, W[437][2][1], z[1], Z, R, O, T, q, I, i[1], d, l, c, X, K[1], M[1], W[437][3][1], o[1], n, H, u, B, W[437][4][1], k = S, p[1], M[1], z[1], B, b, W[437][4][1], Y, i[1], C, W[437][2][1], c, e, X, K[1], O, d, T, W[437][3][1], t[1], U, N[1], I, Z, u, g, R, n, o[1], l, y, q; v = m(v, 0x580f3df9) elseif not (h ~= 5) then Y = (if not W[89] then W[451] else dy[1]); C = (if not W[198] then Y else W)(u); d = 401; Y = d; C = (if U == Y then not W[198] else W[213] ~= 719886); g = C; z[1] = (if not W[89] then W[486] else not C); if not z[1] then do local P; V = k; k = g; P = W[437][4][1]; W[437][4][1] = M[1]; M[1] = B; B = P end; w = m(0xf8000000, w) else do local P; V = k; k = g; P = l; l = z[1]; z[1] = W[437][4][1]; W[437][4][1] = M[1]; M[1] = B; B = P end; v = m(v, 2416439645) end elseif 26 == h then do local P; g = W[437][4][1]; W[437][4][1] = d; d = V; b = M[1]; P = B; B = l; l = z[1]; z[1] = P; P = O; O = W[437][2][1]; W[437][2][1] = P end; v, w = w, m(0xd807f15d, v) end elseif not (1807689 <= x or 1749248 >= x) then if 16 == h then while W[198] do W[999] = W[213] end; H, n, Y, e, W[437][5][1], Z, W[437][3][1], l, T, S, y = S, l, Z, Y, o[1], e, T, n, W[437][3][1], y, q; v = m(v, 0xc80fc7f9) elseif not (31 ~= h) then do local P; W[437][5][1] = o[1]; z[1] = U; X = S; o[1] = i[1]; i[1] = k; P = Z; Z = e; e = Y; Y = P; P = I; I = W[437][4][1]; W[437][4][1] = T; T = P; P = n; n = l; l = P; P = H; H = u; u = P end; v, w = w, m(3625958601, v) elseif h < 10 and 8 < h then U = (if W[213] ~= 719886 then W else W[438]); U = (if W[198] then 2889359 else true); e = U; k = bo[1]; b = bS; local gL, gt, gz = k, b, e; gL[gt] = gz; do local P; z[1] = U; P = H; H = u; u = P; P = I; I = T; T = P end; v, w = m(w, 1610612736), v elseif 5 == h then do local P; o[1] = i[1]; X = S; i[1] = k; P = W[437][4][1]; W[437][4][1] = I; I = P end; v = m(v, 0x81fbcc9) end elseif not (x <= 1862385) and 1911413 > x then if not (7 ~= h) then z[1], l, W[437][3][1], n, H, W[437][4][1] = l, z[1], H, W[437][4][1], W[437][3][1], n; w = m(2684354560, w) elseif not (h ~= 19) then W[933] = W[213] + 117; do local P; N[1] = z[1]; P = i[1]; i[1] = Z; Z = P end; v = m(v, 0x18000000) elseif not (16 ~= h) then y = W[208][aV]; W[437][2][1] = (if not W[89] then W else W[208][aN]); o[1] = cb; local gu, gG = W[437][2][1], o[1]; b = gu[gG]; I = 5; R = I; i[1] = R; t[1] = (if W[213] == 719886 then W[474] else W[458]); t[1] = (if W[89] then bg[1] else W[464]); local hd = (if W[89] then y else W); g = hd(b, i[1], t[1]); return end elseif 1006865 == x then if not (30 ~= h) then if bk == nil then B = ae(M[1], o[1], q); bk = B end; do local P; z[1] = K[1]; K[1] = b; P = X; X = W[437][4][1]; W[437][4][1] = P end; v, w = m(2818572288, w), v elseif not (h <= 10) and h < 12 then if dT == nil then q = {(1477402022 - J), (1478538898 - J), (J - 1477401680), (1480941638 - J), (J - 1477401744), (J - 1477401618), (1477411900 - J)}; M[1] = (1481969207 - J); B = ''; o[1] = {250, 92, 20, 39} end; do local P; V = c; u = C; b = O; C = e; e = y end; v = m(671088640, v) elseif h < 15 and h > 13 then if dT == nil then B = af(M[1], o[1], q); dT = B end; K[1], I, T, R, o[1] = I, K[1], R, o[1], T; v, w = w, m(0xf002c35e, v) end end elseif s == 0 then if not (533738 <= x or 451277 >= x) then if h == 17 then Y, S, d, c, K[1], X, n = W[437][5][1], p[1], n, X, S, c, d; v = m(0xf8000000, v) elseif h == 3 then do local P; S = p[1]; p[1] = u; u = N[1]; P = l; l = z[1]; z[1] = P; P = n; n = c; c = X; X = W[437][4][1]; W[437][4][1] = P; P = H; H = W[437][3][1]; W[437][3][1] = P end; w = m(w, 2149305079) elseif h < 15 and not (h <= 13) then return end elseif x == 119651 then if 4 == h then return elseif h == 6 then T, l, q = I, q, l; v, w = w, m(0xc01b46c9, v) end elseif x == 272146 then if h == 29 then R = d; (if W[213] == 719886 then K[1] else W[479])[(if W[213] ~= 719886 then W[480] else R)] = Z; z[1] = em[1]; Z = z[1](); z[1] = bo[1]; d = cw; e = (if W[213] == 719886 then d else W[464]); K[1] = e; local kh, il = z[1], K[1]; R = kh[il]; C = (-680523 + (680524)); H = C + R; z[1][K[1]] = (if W[213] ~= 719886 then W else H); R = cf[1]; C = dU; H = bB[1]; d = bO; e = (if W[89] then W[437] else W[488]); e = (if not W[198] then d else W[498]); p[1] = e; g = (if W[213] == 719886 then H else W[499])[(if W[213] ~= 719886 then W[456] else p[1])]; k = {}; do local P; P = W[437][2][1]; W[437][2][1] = l; l = P end; w = m(3355443200, w) elseif not (h ~= 4) then M[1] = aU; X = bP[1]; d = (if W[213] == 719886 then W[477] else W[469]); d = (if W[198] then W[453] else aY); e = d; i[1] = e; t[1] = X .. i[1]; local jS, io, jx = k, M[1], t[1]; jS[io] = jx; M[1] = aL; X = al[1]; (if W[213] ~= 719886 then W[473] else k)[(if not W[89] then W else M[1])] = X; M[1] = bq; k[M[1]] = (if W[89] then Z else W[469]); z[1], K[1] = R(C, g(H, k)); R = bo[1]; C = cw; H = (if W[213] == 719886 then R else W[500])[(if W[213] == 719886 then C else W[495])]; p[1] = 1; g = (if W[213] ~= 719886 then W[494] else H - p[1]); H, N[1], Z, z[1], g = g, V, z[1], Z, H; v = m(v, 0x3006c1c7) end elseif x == 289079 then if 11 == h then S = (483479 + (-483474)); k = (if W[89] then W[470] else W); k = (if W[198] then W[473] else W[437][5][1] >= S); H = k; O, U, W[437][4][1], T, b, q = W[437][4][1], z[1], T, O, q, b; v = m(269521139, v) elseif not (h <= 8 or h >= 10) then Y = H; W[437][3][1] = (if not W[198] then W[440] else W[464]); W[437][3][1] = (if W[213] ~= 719886 then W else Y); if H then do local P; l = S; B = M[1]; P = o[1]; o[1] = d; d = P; P = R; R = e; e = P end; w = m(w, 0x181090f3) else B, K[1], S, i[1], l, e, y, N[1], t[1], d, I, Z, R, o[1], W[437][5][1], Y = M[1], W[437][5][1], N[1], R, S, Y, t[1], I, y, o[1], Z, b, e, d, K[1], i[1]; v = m(454048, v) end elseif not (h ~= 10) then W[437][1][1] = bo[1]; d = (if W[89] then W[450] else W[474]); d = (if not W[89] then W else by); Y = d; W[437][4][1] = Y; y = W[437][1][1][(if W[198] then W else W[437][4][1])]; p[1] = #y; do local P; S = N[1]; P = y; y = t[1]; t[1] = P; P = e; e = Y; Y = P end; v = m(2417004787, v) elseif not (24 ~= h) then d = (if W[198] then W else (18409 + (-18409))); e = d; T = e; O = p[1] > T; e = O; W[437][3][1] = (if W[213] ~= 719886 then W[492] else e); do local P; N[1] = I; I = Z; Z = b; P = K[1]; K[1] = W[437][5][1]; W[437][5][1] = P; P = Y; Y = i[1]; i[1] = P end; v, w = m(w, 2282155424), v end elseif not (x >= 1383799) and x > 1370466 then if 11 == h then if W[213] == 719886 then S = (if W[213] == 719886 then W[442] else W[500]); S = (if W[213] == 719886 then (483479 + (-483474)) else W[463]); k = (if W[437][5][1] >= S then not W[198] else W[198]); H = (if not W[198] then W else W[469]); H = (if W[213] ~= 719886 then W[464] else k); do local P; U = z[1]; P = W[437][4][1]; W[437][4][1] = T; T = O; O = P; P = q; q = b; b = P end; v, w = w, m(v, 0x10000000) else W[1059] = W[213] end elseif h == 9 then if W[213] == 719886 then Y = H; W[437][3][1] = Y; if H then do local P; l = S; B = M[1]; P = R; R = e; e = P; P = d; d = o[1]; o[1] = P end; w = m(w, 0x18000000) else B, K[1], S, i[1], l, e, y, N[1], t[1], d, I, Z, R, o[1], W[437][5][1], Y = M[1], W[437][5][1], N[1], R, S, Y, t[1], I, y, o[1], Z, b, e, d, K[1], i[1]; v = m(v, 1473875) end else W[978] = W[213] end elseif 10 == h then W[437][1][1] = (if W[89] then W else W[499]); W[437][1][1] = (if W[198] then W[447] else bo[1]); d = by; Y = d; W[437][4][1] = Y; local jQ, ih = W[437][1][1], W[437][4][1]; y = jQ[ih]; p[1] = #y; do local P; S = N[1]; P = e; e = Y; Y = P; P = t[1]; t[1] = y; y = P end; v, w = w, m(2415919104, v) elseif 24 == h then d = (18409 + (-18409)); e = (if W[213] == 719886 then d else W); T = e; O = (if not W[89] then W[499] else p[1] > T); e = O; W[437][3][1] = (if not W[89] then W else e); do local P; N[1] = I; I = Z; Z = b; P = Y; Y = i[1]; i[1] = P; P = K[1]; K[1] = W[437][5][1]; W[437][5][1] = P end; v = m(v, 2283175251) end elseif not (x <= 200699 or x >= 214782) then if h == 2 then I = 400; z[1] = I; do local P; P = C; C = M[1]; M[1] = P; P = q; q = W[437][3][1]; W[437][3][1] = N[1]; N[1] = P end; v = m(4160749568, v) elseif h == 29 then W[956] = W[213] + 694; i[1] = M[1] >= z[1]; e = i[1]; do local P; U = n; n = l; P = W[437][2][1]; W[437][2][1] = q; q = P; P = o[1]; o[1] = i[1]; i[1] = P end; w = m(0x8000000, w) elseif not (h ~= 28) then repeat Z = e; b = Z; if e then p[1], C, Z, R, l, t[1] = C, p[1], R, Z, t[1], W[437][3][1]; v = m(0xb8000000, v) else do local P; l = t[1]; k = T; T = W[437][3][1]; P = C; C = p[1]; p[1] = P; P = Z; Z = R; R = P end; v = m(0x18000000, v) end until W[89] elseif not (h <= 10) and not (h >= 12) then do local P; O = W[437][5][1]; W[437][5][1] = T; T = K[1]; K[1] = t[1]; P = y; y = e; e = P end; w = m(w, 0x60024319) elseif not (31 ~= h) then t[1], S, y, l, O, T, i[1], W[437][2][1], W[437][5][1], W[437][3][1], k = V, Y, e, W[437][5][1], l, K[1], W[437][2][1], i[1], k, T, y; v = m(0xa8024319, v) end elseif not (x <= 1690700 or x >= 1724673) then if 29 == h then W[1025] = W[213] + 171; do local P; q = b; b = W[437][5][1]; W[437][5][1] = i[1]; i[1] = R; R = N[1]; N[1] = I; I = Z; Z = K[1]; t[1] = U; U = n; n = W[437][4][1]; W[437][4][1] = z[1]; z[1] = g; l = S; S = X; X = T; T = O; P = H; H = B; B = C; C = y; y = P; P = o[1]; o[1] = d; d = e; e = Y; Y = c; c = V; V = P end; w = m(w, 0x301893f2) end end end continue until false end end else if an >= 608 then W[(198 + 374) - 374] = false end end end end end end end end;
      return kb(W[514][13], ao, ay, i, l, o, H, R, S, aC, W[514][6], W[514][10], W[514][9], N, b, I, ax, K, W[514][1], W[514][7], W[514][19], q, n, C, W[514][8], B, W[514][15], T, W[514][5], M, W[514][12], e, ...);
    end
    W[514][9][1] = W[514][2][1];
    W[514][2][1] = W[54][aV];
    W[514][11][1] = W[54][aN];
    g = cb;
    y = g;
    local eP, gA = W[514][11][1], y;
    O = eP[gA];
    W[514][4][1] = 5;
    p = (if W[101] ~= 256603 then W[571] else W[514][2][1])(O, W[514][4][1], W[514][9][1]);
    W[514][11][1] = {};
    X, p = p, X;
    E = true;
    w = m(0x3, w);
  elseif not (7 ~= h) then
    y = cJ;
    O = not W[4];
    local hs, hQ, gJ = W[514][11][1], y, O;
    hs[hQ] = gJ;
    do
      local P;
      P = d;
      d = y;
      y = P;
    end
    E = true;
    w = m(56942702, w);
  end
elseif not (x ~= 1333997) then
  if h == 22 then
    if cG == nil then
      W[514][20][1] = ad(d, W[514][16][1], W[514][17][1]);
      cG = W[514][20][1];
    end
    do
      local P;
      z = c;
      P = t;
      t = O;
      O = P;
    end
    E = true;
    v = m(20, v);
  elseif 2 == h then
    if bf == nil then
      W[514][17][1] = (48083148 - J);
      W[514][20][1] = '';
      d = {(J - 42687683), (J - 39336955), (J - 42627403), (42687985 - J), (42688079 - J), (44905491 - J), (J - 42687863)};
      W[514][16][1] = {(171 + 7) - 7};
    end
    X, W[514][20][1], W[514][23][1], V, t = Z, t, V, W[514][23][1], W[514][20][1];
    E = true;
    v = m(0xe, v);
  end
end
-- [s=1]
if not (x <= 145604 or x >= 163497) then
  if not (h <= 12 or h >= 14) then
    if bM == nil then
      t = af(W[514][17][1], W[514][16][1], z);
      bM = t;
    end
    z, Z, g, W[514][21][1], W[514][20][1] = W[514][20][1], d, W[514][21][1], g, z;
    E = true;
    v, w = w, m(v, 9);
  elseif h == 4 then
    if bj == nil then
      W[514][16][1] = {(170 - 21) + 21, 69, 4, (94 + 20) - 20, 135};
      W[514][17][1] = (J + 5353184);
      t = '';
      W[514][20][1] = {(J - 5222191), (8795917 - J), (5222483 - J), (J - 3995201), (J - 5222139), (J - 5222209), (J - 5204071)};
    end
    W[514][21][1], t, X = X, W[514][21][1], t;
    E = true;
    v, w = w, m(0x13, v);
  end
elseif 1119702 == x then
  if 7 == h then
    repeat
      if dQ == nil then
        u = ah(W[514][17][1], V, W[514][16][1]);
        dQ = u;
      end
      k, z, Z, W[514][20][1], g = t, W[514][20][1], g, z, Z;
      E = true;
      w = m(w, 0x10);
    until W[4]
  elseif not (h ~= 23) then
    if bq == nil then
      u = '';
      W[514][16][1] = {142};
      W[514][17][1] = (38705627 - J);
      V = {(35830642 - J), (J - 35070354), (J - 35786916), (35830542 - J), (35830518 - J), (38718776 - J), (J - 35830454)};
    end
    p, z, u, V = z, p, V, u;
    E = true;
    w = m(w, 0x13);
  end
end
-- [s=2]
if not (x ~= 889333) then
  if not (h ~= 2) then
    z = (136622 + (-136622));
    T[1] = z;
    W[514][9][1] = (if not W[4] then W[575] else X) >= T[1];
    W[514][2][1] = K[1] <= e[1];
    W[514][11][1] = (if not W[120] then (if e[1] <= K[1] then W[4] else not W[4]) else W[552]);
    g = (if W[514][9][1] then W[101] ~= 256603 else W[101] == 256603);
    d = W[514][9][1] and W[514][2][1];
    W[514][4][1] = g and (if W[101] == 256603 then W[514][11][1] else W[547]);
    p = d or W[514][4][1];
    Y = not p;
    if Y then
      do
        local P;
        O = g;
        P = k;
        k = t;
        t = d;
        d = P;
      end
      E = true;
      w = m(9, w);
    else
      u, t, O, k, Z, d = Z, d, g, t, u, k;
      E = true;
      v = m(0x317a3f6, v);
    end
  elseif not (h ~= 11) then
    do
      local P;
      c = X;
      X = t;
      W[514][23][1] = W[514][21][1];
      W[514][21][1] = Y;
      Y = d;
      y = U;
      g = z;
      d = k;
      k = p;
      P = Z;
      Z = W[514][22][1];
      W[514][22][1] = O;
      O = u;
      u = W[514][20][1];
      W[514][20][1] = P;
    end
    E = true;
    w = m(31470184, w);
  end
elseif x == 625480 then
  if not (h ~= 13) then
    if aU == nil then
      Z = ah(W[514][17][1], W[514][20][1], W[514][16][1]);
      aU = Z;
    end
    k, W[514][22][1], Y, O, U = Y, c, k, U, O;
    E = true;
    v = m(v, 0x7);
  elseif not (h ~= 10) then
    if bK == nil then
      W[514][16][1] = {161, 91, 160, 30, (174 - 19) + 19, 84};
      W[514][17][1] = (J - 3537153);
      Z = '';
      W[514][20][1] = {(20015381 - J), (21875959 - J), (20015509 - J), (J - 16896745), (20015381 - J), (20015503 - J), (20035223 - J)};
    end
    do
      local P;
      W[514][23][1] = z;
      d = X;
      X = W[514][20][1];
      W[514][20][1] = g;
      g = W[514][21][1];
      P = U;
      U = Y;
      Y = P;
    end
    E = true;
    v = m(v, 30);
  end
end
-- [s=3]
if not (x ~= 455696) then
  if 19 == h then
    do
      local P;
      P = u;
      u = y;
      y = P;
      P = V;
      V = X;
      X = P;
    end
    E = true;
    w = m(14, w);
  elseif h == 29 then
    g, X = X, g;
    E = true;
    v, w = w, m(12, v);
  end
elseif not (x ~= 143583) then
  if not (h ~= 29) then
    repeat
      T[1] = aY;
      d = (if not W[120] then W[522] else W[570]);
      d = (if not W[120] then T[1] ~= n[1] else W[561]);
      W[514][9][1] = (if d then not W[4] else not W[120]);
      l[1] = W[514][9][1];
      Y, u = u, Y;
      E = true;
      w = m(19, w);
    until W[4]
  elseif not (h ~= 14) then
    t = (if l[1] then W[120] else not W[120]);
    if not t then
      y, W[514][21][1], V, p = U, V, W[514][21][1], u;
      E = true;
      w = m(26, w);
    else
      V, W[514][20][1], y, W[514][21][1], u, t, g, p, c, Z, Y, W[514][23][1] = W[514][20][1], Z, U, V, t, O, c, W[514][23][1], Y, W[514][21][1], k, u;
      E = true;
      w = m(w, 0x9899fd);
    end
  end
end
-- [s=4]
if not (x ~= 1633610) then
  if not (21 <= h or 19 >= h) then
    W[54] = getfenv();
    W[138] = string;
    W[207] = string.char;
    do
      local P;
      W[514][20][1] = g;
      g = V;
      P = X;
      X = p;
      p = P;
    end
    E = true;
    w = m(w, 0x1c);
  elseif h > 7 and h < 9 then
    W[186] = W[207](((152 + 256 - 50) - (((152 + 256 - 50)) // 256) * 256), ((182 + 256 - 71) - (((182 + 256 - 71)) // 256) * 256), ((149 + 256 - 35) - (((149 + 256 - 35)) // 256) * 256), ((245 + 256 - 136) - (((245 + 256 - 136)) // 256) * 256), ((154 + 256 - 57) - (((154 + 256 - 57)) // 256) * 256), ((220 + 256 - 104) - (((220 + 256 - 104)) // 256) * 256));
    W[147] = W[138][W[186]];
    z, U, g, Z, k, t = Z, k, t, z, U, g;
    E = true;
    v = m(2, v);
  end
elseif 820165 == x then
  if h == 19 then
    if ds == nil then
      g = '';
      W[514][17][1] = (32357020 - J);
      k = {(J - 22290472), (J - 26245286), (J - 26245104), (28770352 - J), (J - 26245152), (26308678 - J), (J - 26245258)};
      W[514][16][1] = {(195 + 14) - 14, 86, 104, (251 - 18) + 18, (177 + 23) - 23, 85, (4 + 11) - 11, 167};
    end
    z, Y, t = t, W[514][21][1], z;
    E = true;
    w = m(w, 0x15);
  elseif 5 < h and not (h >= 7) then
    if ds == nil then
      g = ae(W[514][17][1], W[514][16][1], k);
      ds = g;
    end
    do
      local P;
      W[514][21][1] = u;
      P = W[514][23][1];
      W[514][23][1] = W[514][20][1];
      W[514][20][1] = c;
      c = P;
    end
    E = true;
    w = m(w, 0x2);
  end
end
-- [s=5]
if not (453765 <= x or 448152 >= x) then
  if not (16 ~= h) then
    W[514][11][1] = t;
    N[1], W[514][3][1] = W[514][11][1], T[1];
    t = W[514][3][1];
    if not T[1] then
      do
        local P;
        V = p;
        y = k;
        p = u;
        P = z;
        z = O;
        O = P;
        P = d;
        d = Z;
        Z = W[514][23][1];
        W[514][23][1] = P;
      end
      E = true;
      w = m(24, w);
    else
      d, W[514][23][1] = W[514][23][1], d;
      E = true;
      v, w = w, m(27, v);
    end
  elseif not (h ~= 11) then
    W[514][3][1] = (if not W[120] then W[514][2][1] else W[564]);
    t = W[514][3][1];
    do
      local P;
      V = p;
      y = k;
      p = u;
      P = Z;
      Z = d;
      d = P;
      P = O;
      O = z;
      z = P;
    end
    E = true;
    v, w = m(w, 3), v;
  end
elseif 1296470 == x then
  if h == 5 then
    W[514][3][1] = W[514][13][1];
    q[1] = W[514][3][1];
    local dz = W[514][13][1];
    Y, Z, O, t, d, V, W[514][23][1] = (if dz then W[514][23][1] else O), (if dz then d else d), (if dz then O else V), (if dz then Z else Z), (if dz then X else X), (if dz then V else W[514][23][1]), (if dz then Y else Y);
    E = false;
    v, w, aT, aR = m((if dz then 12 else 29), w), v, w, m((if dz then 107947 else 0x1a5ab), v);
  elseif not (21 <= h or 19 >= h) then
    W[514][8][1] = (if W[4] then W[54][ce] else W[529]);
    M[1] = W[514][8][1];
    X, y, k = k, d, X;
    E = true;
    v, w = m(w, 21), v;
  end
end
-- [s=5]
if not (x >= 1296954) and x > 1295711 then
  if not (9 ~= h) then
    W[514][21][1], z, u, g, y, W[514][20][1], k, Y, V, t, Z, p, W[514][23][1] = c, g, Y, p, k, t, Z, u, W[514][23][1], O, d, W[514][21][1], V;
    E = true;
    w = m(10159728, w);
  elseif h > 23 and h < 25 then
    z, d, X, O, u = g, u, Y, d, O;
    E = true;
    w = m(w, 12);
  end
end
-- [s=6]
if x == 250773 then
  if not (h ~= 19) then
    if ca == nil then
      g = {(8024846 - J), (J - 8024754), (J - 7761556), (8071300 - J), (11679348 - J), (8024958 - J), (8024832 - J)};
      W[514][17][1] = (J - 5399125);
      y = '';
      W[514][16][1] = {225, 245, 23, 216, 109, 165, 161};
    end
    k, t, Z, u, d = c, u, p, t, k;
    E = true;
    w = m(0x18, w);
  elseif not (h <= 10) and h < 12 then
    if ca == nil then
      y = ad(g, W[514][16][1], W[514][17][1]);
      ca = y;
    end
    do
      local P;
      P = O;
      O = t;
      t = P;
    end
    E = true;
    v = m(15, v);
  end
elseif not (x <= 1511516 or x >= 1517356) then
  if h > 24 and 26 > h then
    repeat
      I[1] = q[1];
      W[514][13][1] = W[54][bk];
      do
        local P;
        P = k;
        k = Y;
        Y = P;
      end
      E = true;
      w = m(0xee93ab, w);
    until W[4]
  end
end
-- [s=7]
if not (x <= 1517363 or x >= 1522425) then
  if not (11 ~= h) then
    W[1058] = W[101] + 353;
    K[1], e[1] = i[1](p, W[514][21][1], X);
    p = not K[1];
    y = (if p then W[101] ~= 256603 else W[4]);
    if not y then
      do
        local P;
        z = V;
        V = W[514][20][1];
        U = W[514][21][1];
      end
      E = true;
      w = m(23, w);
    else
      t, c, O, W[514][22][1], g, W[514][23][1], p, k, y, X, U, d, V, z, Y = W[514][22][1], W[514][20][1], u, W[514][21][1], V, y, t, X, g, d, p, c, Z, Y, W[514][23][1];
      E = true;
      v = m(496719, v);
    end
  elseif h < 29 and 27 < h then
    p = bS;
    U = e[1] == p;
    W[514][3][1] = U;
    X = W[514][3][1];
    y = (if U then W[120] else W[4]);
    if y then
      do
        local P;
        P = U;
        U = W[514][23][1];
        W[514][23][1] = P;
        P = t;
        t = g;
        g = P;
      end
      E = true;
      v = m(v, 0xcb6224);
    else
      do
        local P;
        W[514][20][1] = d;
        P = U;
        U = W[514][23][1];
        W[514][23][1] = t;
        t = y;
        y = g;
        g = u;
        u = P;
      end
      E = true;
      v = m(0xcb6232, v);
    end
  end
elseif not (1765294 ~= x) then
  if not (h ~= 21) then
    if bv == nil then
      W[514][17][1] = (J - 44605192);
      g = {(56489488 - J), (57093586 - J), (56489486 - J), (J - 54566558), (56489510 - J), (56489500 - J), (56499418 - J)};
      V = '';
      W[514][16][1] = {238, 36, 208, 139, 214, 96, 16, (250 - 29) + 29};
    end
    g, W[514][22][1], k, z = k, z, g, W[514][22][1];
    E = true;
    w = m(65499983, w);
  end
end
-- [s=8]
if not (564766 ~= x) then
  if not (h <= 3) and 5 > h then
    if eV == nil then
      c = {(J - 18072439), (18072627 - J), (J - 14792593), (18135899 - J), (21308661 - J), (18072611 - J), (J - 18072499)};
      W[514][16][1] = {(17 + 1) - 1, 193, 215, 215, 168, (27 + 31) - 31, 120, 11, 22, 234, 114};
      W[514][17][1] = (26265824 - J);
      t = '';
    end
    do
      local P;
      V = X;
      P = W[514][22][1];
      W[514][22][1] = u;
      u = P;
    end
    E = true;
    v, w = m(w, 22), v;
  elseif not (18 ~= h) then
    if eV == nil then
      t = ad(c, W[514][16][1], W[514][17][1]);
      eV = t;
    end
    z, W[514][21][1], y, X = W[514][21][1], z, Z, t;
    E = true;
    v = m(v, 0x257dbf4);
  end
elseif not (547902 <= x or 482587 >= x) then
  if h == 9 then
    if bS == nil then
      W[514][21][1] = ad(V, W[514][16][1], W[514][17][1]);
      bS = W[514][21][1];
    end
    do
      local P;
      z = U;
      U = W[514][23][1];
      W[514][23][1] = p;
      P = W[514][21][1];
      W[514][21][1] = k;
      k = P;
      P = O;
      O = W[514][22][1];
      W[514][22][1] = P;
    end
    E = true;
    v = m(0x14, v);
  elseif not (29 ~= h) then
    repeat
      if eD == nil then
        k = '';
        W[514][16][1] = {82, 67};
        V = {(15948316 - J), (19763362 - J), (J - 15948186), (J - 13052520), (J - 15948024), (15948322 - J), (15977516 - J)};
        W[514][17][1] = (17854501 - J);
      end
      W[514][23][1], t, O, Z = O, d, W[514][23][1], y;
      E = true;
      v = m(v, 25);
    until W[4]
  end
end
-- [s=9]
if not (x >= 1631468) and x > 1611992 then
  if not (20 ~= h) then
    if cw == nil then
      t = ad(c, W[514][16][1], W[514][17][1]);
      cw = t;
    end
    do
      local P;
      P = p;
      p = O;
      O = P;
      P = W[514][22][1];
      W[514][22][1] = X;
      X = P;
    end
    E = true;
    v, w = w, m(34561008, v);
  end
end
-- [s=10]
if not (x <= 1023989 or x >= 1042760) then
  if not (4 ~= h) then
    W[514][18][1] = (if C[1] then W[101] ~= 256603 else not W[120]);
    X = W[514][18][1];
    c, g, Z, t, X = g, c, t, X, Z;
    E = true;
    v = m(v, 0x1b);
  elseif not (31 ~= h) then
    local dn = t;
    Y, Z, c, k, U, g, z, W[514][21][1], W[514][22][1] = (if dn then Y else z), (if dn then Z else U), (if dn then c else k), (if dn then k else W[514][21][1]), (if dn then U else Z), (if dn then g else W[514][22][1]), (if dn then z else Y), (if dn then W[514][21][1] else g), (if dn then W[514][22][1] else c);
    E = true;
    v = m(v, (if dn then 0xd else 27390447));
  end
elseif not (1694072 <= x or 1643420 >= x) then
  if h == 24 then
    if bJ == nil then
      g = ae(W[514][17][1], W[514][16][1], U);
      bJ = g;
    end
    t, k, y = X, y, Y;
    E = true;
    w = m(22, w);
  elseif not (15 <= h or 13 >= h) then
    if W[101] == 256603 then
      if dJ == nil then
        g = '';
        U = {(55516621 - J), (53373073 - J), (53373055 - J), (53887919 - J), (J - 53372693), (J - 53341725), (53372945 - J)};
        W[514][17][1] = (J - 44034200);
        W[514][16][1] = {233};
      end
      do
        local P;
        P = u;
        u = W[514][21][1];
        W[514][21][1] = g;
        g = P;
      end
      E = true;
      v = m(v, 0x38c6074);
    else
      W[947] = W[101];
    end
  end
end
-- [s=11]
if x == 107397 then
  if not (7 ~= h) then
    W[514][20][1] = (if n[1] then not W[4] else not W[120]);
    e[1] = W[514][20][1];
    do
      local P;
      P = W[514][20][1];
      W[514][20][1] = u;
      u = P;
      P = V;
      V = g;
      g = P;
    end
    E = true;
    v = m(0x1e, v);
  elseif 26 > h and not (h <= 24) then
    W[514][3][1] = (if not W[4] then W else W[560]);
    W[514][3][1] = (if W[101] == 256603 then e[1] else W[525]);
    Z = W[514][3][1];
    W[514][23][1] = not e[1];
    if W[514][23][1] then
      do
        local P;
        W[514][21][1] = t;
        t = W[514][20][1];
        P = d;
        d = V;
        V = P;
        P = W[514][23][1];
        W[514][23][1] = y;
        y = P;
      end
      E = true;
      v, w = m(w, 0x10), v;
    else
      W[514][22][1], V, U, y, k, p, W[514][23][1], W[514][21][1], d, t = k, d, W[514][23][1], U, W[514][22][1], u, y, t, V, W[514][20][1];
      E = true;
      v, w = w, m(1, v);
    end
  end
elseif x < 724352 and 682150 < x then
  if not (22 ~= h) then
    if W[101] == 256603 then
      if cI == nil then
        t = '';
        d = {(J - 19023851), (J - 22495733), (22496131 - J), (23309647 - J), (22496127 - J), (22505437 - J), (J - 22495705)};
        W[514][17][1] = (J - 6816600);
        W[514][16][1] = {(184 - 16) + 16, 77, (55 - 25) + 25};
      end
      W[514][20][1], z, V, d = z, W[514][20][1], d, V;
      E = true;
      w = m(w, 0xd);
    else
      W[1045] = W[101];
    end
  elseif not (27 ~= h) then
    if cI == nil then
      t = ae(W[514][17][1], W[514][16][1], V);
      cI = t;
    end
    X, U, y, Z, O = y, W[514][21][1], X, O, U;
    E = true;
    v = m(0x1a, v);
  end
end
-- [s=12]
if 63499 > x and x > 52572 then
  if 14 > h and not (h <= 12) then
    if ft == nil then
      t = '';
      U = {(1707766 - J), (J - 1707522), (J - 132902), (1714566 - J), (4843166 - J), (1707830 - J), (1707938 - J)};
      W[514][17][1] = (J + 7987145);
      W[514][16][1] = {(20 - 13) + 13, 22, 226, 181, 137, 241, 218, (180 - 7) + 7, (59 + 10) - 10, (22 + 24) - 24};
    end
    do
      local P;
      P = V;
      V = z;
      z = P;
      P = g;
      g = U;
      U = P;
    end
    E = true;
    v = m(0x8a7c4a, v);
  end
elseif 380611 == x then
  if 10 < h and 12 > h then
    X, z, O, d, u, W[514][23][1] = u, d, W[514][23][1], z, y, O;
    E = true;
    w = m(0x3, w);
  elseif 22 == h then
    repeat
      t = W[54][bw];
      U = t(n[1]);
      W[514][4][1] = bK;
      V = (if not W[4] then W else W[514][4][1]) == (if not W[4] then W[522] else U);
      W[514][3][1] = V;
      W[514][11][1] = W[514][3][1];
      do
        local P;
        X = y;
        P = O;
        O = W[514][23][1];
        W[514][23][1] = P;
      end
      E = true;
      v = m(0x1e, v);
    until W[4]
  end
end
-- [s=13]
if x < 1819433 and 1777659 < x then
  if not (5 <= h or 3 >= h) then
    if by == nil then
      t = '';
      W[514][16][1] = {(229 - 27) + 27, 75, (213 + 6) - 6, 50};
      U = {(59397799 - J), (J - 57718017), (J - 57718091), (61176125 - J), (57718307 - J), (57762059 - J), (57718365 - J)};
      W[514][17][1] = (65209229 - J);
    end
    W[514][21][1], O, g, V = O, W[514][21][1], V, g;
    E = true;
    w = m(w, 0x6fa323);
  end
end
-- [s=14]
if 1636532 == x then
  if not (h <= 6) and h < 8 then
    if by == nil then
      t = ae(W[514][17][1], W[514][16][1], U);
      by = t;
    end
    do
      local P;
      P = W[514][20][1];
      W[514][20][1] = y;
      y = P;
    end
    E = true;
    w = m(0x5, w);
  elseif not (h >= 3) and not (h <= 1) then
    if dH == nil then
      W[514][16][1] = {242, 235, (192 + 29) - 29, 85, (78 - 17) + 17, (229 - 16) + 16, 10};
      t = '';
      W[514][17][1] = (59210174 - J);
      U = {(52369153 - J), (52897957 - J), (J - 52366419), (52369201 - J), (52369267 - J), (55823807 - J), (J - 52368813)};
    end
    do
      local P;
      P = W[514][22][1];
      W[514][22][1] = k;
      k = P;
      P = u;
      u = Z;
      Z = P;
    end
    E = true;
    v = m(v, 0x4);
  end
elseif x == 1418111 then
  if 15 == h then
    do
      local P;
      p = W[514][21][1];
      W[514][21][1] = X;
      P = Y;
      Y = y;
      y = P;
      P = U;
      U = O;
      O = P;
    end
    E = true;
    v = m(12399411, v);
  elseif h == 3 then
    c, W[514][21][1], y, p, t, g, Y = g, t, Y, W[514][21][1], X, W[514][22][1], y;
    E = true;
    v = m(v, 29969551);
  end
end
-- [s=15]
if 1074424 == x then
  if h < 19 and h > 17 then
    repeat
      b[1] = bj;
      q[1] = W[514][13][1][b[1]];
      Z, W[514][21][1], k, g, z = W[514][21][1], z, g, k, Z;
      E = true;
      v = m(v, 9);
    until W[4]
  elseif not (27 ~= h) then
    W[514][5][1] = q[1]();
    y = (553952 + (-553952));
    b[1] = y;
    W[514][13][1] = b[1];
    q[1] = {};
    W[514][8][1] = dJ;
    y = (if W[101] == 256603 then W[557] else W[551]);
    y = (if W[120] then W[561] else (928901 + (-928901)));
    M[1] = y;
    do
      local P;
      O = g;
      g = z;
      z = k;
      P = W[514][22][1];
      W[514][22][1] = V;
      V = P;
    end
    E = true;
    w = m(w, 22);
  end
elseif not (x <= 1824314 or x >= 1893916) then
  if h == 3 then
    W[514][21][1], t = t, W[514][21][1];
    E = true;
    v = m(v, 15);
  elseif not (h ~= 12) then
    y = (93785 + (-93785));
    W[514][11][1] = y;
    O = (if (if W[4] then W[514][13][1] else W) > (if not W[4] then W[540] else W[514][11][1]) then not W[120] else not W[4]);
    W[514][3][1] = (if not W[4] then W[516] else W[517]);
    W[514][3][1] = (if W[120] then W[567] else O);
    W[514][21][1] = W[514][3][1];
    W[514][23][1] = not (if not W[120] then O else W[564]);
    if W[514][23][1] then
      Z, d, u, O = u, O, Z, W[514][20][1];
      E = true;
      v = m(v, 0x3b9418a);
    else
      do
        local P;
        k = O;
        O = W[514][20][1];
        P = Z;
        Z = u;
        u = t;
        t = P;
      end
      E = true;
      v = m(0x3b94188, v);
    end
  end
end
-- [s=16]
if x == 245270 then
  if not (10 ~= h) then
    W[514][11][1] = dH;
    W[514][3][1] = W[514][11][1];
    W[514][2][1] = W[514][3][1];
    V, y, p, d = W[514][20][1], d, y, p;
    E = true;
    v = m(25, v);
  elseif 18 < h and 20 > h then
    W[514][3][1] = W[514][2][1];
    p = W[514][3][1];
    if not W[514][2][1] then
      do
        local P;
        P = k;
        k = t;
        t = X;
        X = P;
        P = Y;
        Y = y;
        y = P;
      end
      E = true;
      w = m(0x4, w);
    else
      t, O, y, p, k, Y, X, V = X, V, Y, y, t, p, k, O;
      E = true;
      v = m(v, 0x11);
    end
  end
elseif not (176166 <= x or 166490 >= x) then
  if h < 4 and 2 < h then
    K[1] = not (if not W[120] then N[1] else W);
    e[1] = K[1];
    local gU = K[1];
    if gU then
      W[514][21][1], X, t, u, U, W[514][23][1], c, k = X, g, W[514][21][1], k, y, c, W[514][23][1], u;
    else
      do
        local P;
        U = y;
        P = g;
        g = W[514][21][1];
        W[514][21][1] = X;
        X = P;
      end
    end
    E = true;
    w = m(w, (if gU then 0x5 else 10));
  elseif 10 > h and h > 8 then
    c = W[54][bw];
    V = c(n[1]);
    U = bK;
    d = (if W[120] then W[562] else U) == (if not W[4] then W[576] else V);
    W[514][18][1] = not (if not W[4] then W[563] else d);
    e[1] = W[514][18][1];
    t, u, W[514][23][1], c, k = g, k, c, W[514][23][1], u;
    E = true;
    v = m(v, 15);
  end
end

-- site 2: J = h * 16777216 + x, s = (x + 986075) % 13, 13 states
-- [s=0]
if 1129766 == x then
  if h > 23 and not (h >= 25) then
    Y = W[381][7][1];
    v = m(v, 352690280);
  end
elseif not (x ~= 1805753) then
  if h == 8 then
    if aL == nil then
      W[381][8][1] = (143831990 - J);
      W[381][5][1] = {82};
      X = '';
      k = {(J - 132273530), (J - 136023426), (J - 136023364), (139799862 - J), (136023726 - J), (136055538 - J), (J - 136023310)};
    end
    do
      local P;
      W[381][9][1] = Z;
      P = u;
      u = g;
      g = P;
      P = B[1];
      B[1] = l[1];
      l[1] = P;
      P = q;
      q = O;
      O = P;
    end
    v = m(v, 469762048);
  elseif not (21 <= h or 19 >= h) then
    if aL == nil then
      X = ae(W[381][8][1], W[381][5][1], k);
      aL = X;
    end
    W[381][7][1], l[1], W[381][8][1], H[1], M = z, M, H[1], W[381][8][1], l[1];
    v, w = m(w, 0x5000000), v;
  end
end
-- [s=1]
if not (1054783 ~= x) then
  if 29 == h then
    N = W[381][4][1](I[1]);
    Y = (if W[128] then W[436] else aL);
    (if W[134] == 884890 then B[1] else W[443])[(if W[134] == 884890 then Y else W[390])] = N;
    W[381][7][1] = (-478183 + (478187));
    d = C[1] == W[381][7][1];
    X = (if W[69] then d else W);
    W[381][4][1] = X;
    if d then
      W[381][7][1], y[1], e, o, U, N = e, o, W[381][7][1], y[1], N, U;
      w = m(0xa01ea79, w);
    else
      y[1], W[381][7][1], k, e, o, U, N, t[1] = t[1], e, o, W[381][7][1], y[1], N, U, k;
      v = m(v, 0x1201ea79);
    end
  end
elseif 551891 == x then
  if 2 < h and not (h >= 4) then
    repeat
      X = (if W[128] then W[408] else W[425]);
      X = (if W[134] == 884890 then not W[128] else W[398]);
      t[1] = (if not W[128] then X else W[383]);
      M = t[1];
      l[1] = bp[1];
      W[381][4][1] = (if W[128] then W else cJ);
      (if W[69] then l[1] else W[397])[(if W[69] then W[381][4][1] else W)] = M;
      do
        local P;
        P = W[381][7][1];
        W[381][7][1] = S;
        S = P;
        P = l[1];
        l[1] = o;
        o = P;
      end
      v = m(v, 0x1910d2d6);
    until W[69]
  end
end
-- [s=2]
if not (1716102 <= x or 1665584 >= x) then
  if 18 == h then
    W[381][3][1] = W[101][bw];
    k = bd;
    W[381][1][1] = k;
    local jb, kk = T, W[381][1][1];
    W[381][8][1] = jb[kk];
    local jj = W[381][3][1];
    e = jj(W[381][8][1]);
    k = bK;
    M = k;
    O = M ~= e;
    do
      local P;
      P = B[1];
      B[1] = W[381][9][1];
      W[381][9][1] = P;
      P = z;
      z = S;
      S = P;
      P = g;
      g = V;
      V = P;
    end
    w = m(83886080, w);
  elseif not (h ~= 23) then
    p = (if O then W[128] else W[134] == 884890);
    y[1] = p;
    q = (if W[69] then y[1] else W);
    l[1], Y, X, t[1], R, W[381][8][1], b[1], B[1] = X, B[1], l[1], b[1], W[381][8][1], M, t[1], Y;
    v = m(0x1b1cf54f, v);
  end
elseif not (x ~= 1396125) then
  if not (h ~= 15) then
    while W[128] do
      W[964] = W[134];
    end
    if bK == nil then
      S = ah(i, t[1], W[381][5][1]);
      bK = S;
    end
    S, Y, t[1], X = X, t[1], Y, S;
    w = m(w, 0x1f000000);
  elseif 16 == h then
    if dX == nil then
      W[381][5][1] = {(85 + 10) - 10, 240, 219, (245 + 17) - 17, 166};
      X = '';
      i = (J - 258516166);
      Y = {(J - 269831462), (J - 267756266), (269867980 - J), (J - 269831522), (J - 269831512), (270102986 - J), (269831592 - J)};
    end
    do
      local P;
      Z = z;
      P = B[1];
      B[1] = t[1];
      t[1] = P;
    end
    w = m(w, 34780580);
  end
end
-- [s=3]
if 1007660 == x then
  if not (h ~= 18) then
    if bf == nil then
      R = ad(t[1], W[381][5][1], i);
      bf = R;
    end
    do
      local P;
      u = W[381][8][1];
      d = T;
      P = I[1];
      I[1] = O;
      O = P;
    end
    v = m(184549376, v);
  elseif 25 == h then
    if bK == nil then
      W[381][5][1] = {164, 121, 117, 156, (178 - 26) + 26, 203};
      i = (J - 417420109);
      R = '';
      t[1] = {(420438183 - J), (422522229 - J), (J - 420432779), (420438137 - J), (420438297 - J), (422620633 - J), (J - 420438001)};
    end
    e, T, R, S = S, b[1], W[381][7][1], R;
    w = m(w, 0x161a2db1);
  end
elseif 1344650 < x and 1359340 > x then
  if not (14 <= h or 12 >= h) then
    do
      local P;
      P = U;
      U = C[1];
      C[1] = P;
      P = n;
      n = l[1];
      l[1] = P;
    end
    v = m(v, 488533131);
  end
end
-- [s=4]
if 1855690 == x then
  if not (h <= 18 or h >= 20) then
    if br == nil then
      X = (J - 307074776);
      W[381][5][1] = {113, (76 + 20) - 20, 8};
      N = {(J - 317371253), (J - 320622745), (320622989 - J), (322502727 - J), (J - 320622763), (320639503 - J), (320622999 - J)};
      S = '';
    end
    do
      local P;
      o = W[381][7][1];
      T = C[1];
      P = W[381][6][1];
      W[381][6][1] = d;
      d = l[1];
      l[1] = q;
      q = P;
    end
    v, w = m(286989194, w), v;
  end
end
-- [s=5]
if not (478016 ~= x) then
  if not (h ~= 2) then
    if br == nil then
      S = ae(X, W[381][5][1], N);
      br = S;
    end
    N, W[381][6][1] = W[381][6][1], N;
    w = m(w, 0x1a09d6f6);
  end
elseif x == 565649 then
  if 7 == h then
    q = (520941 + (-520937));
    U = (if W[128] then W else N ~= q);
    V = (if U then W[128] else W[69]);
    B[1] = V;
    l[1] = B[1];
    u = (if V then W[128] else W[134] == 884890);
    if u then
      do
        local P;
        n = y[1];
        y[1] = R;
        z = Z;
        c = W[381][8][1];
        W[381][8][1] = i;
        P = K;
        K = S;
        S = P;
      end
      v = m(v, 0x6000000);
    else
      do
        local P;
        c = W[381][8][1];
        z = Z;
        n = y[1];
        y[1] = R;
        W[381][8][1] = i;
        Z = b[1];
        P = S;
        S = K;
        K = P;
        P = q;
        q = U;
        U = P;
      end
      v = m(0x1c000000, v);
    end
  elseif not (h <= 0 or h >= 2) then
    W[1037] = W[134] + 415;
    W[381][4][1] = (if W[69] then W else W[399]);
    W[381][4][1] = (if W[134] == 884890 then (690290 + (-690285)) else W);
    U = (if not W[69] then W[415] else N ~= W[381][4][1]);
    O = (if U then W[128] else not W[128]);
    B[1] = (if W[69] then W[414] else W[396]);
    B[1] = (if W[69] then O else W);
    l[1] = B[1];
    q, Z, U = U, b[1], q;
    w = m(w, 0x1a000000);
  end
end
-- [s=6]
if not (x ~= 1505030) then
  if 16 == h then
    N = bm[1];
    k = (if not W[128] then W[383] else W);
    k = (if W[128] then W[412] else bT);
    W[381][4][1] = k;
    K = T[(if W[134] ~= 884890 then W else W[381][4][1])];
    t[1] = N(K);
    W[381][9][1], W[381][8][1], g = g, W[381][6][1], W[381][9][1];
    v = m(v, 0x17000000);
  elseif not (h ~= 7) then
    do
      local P;
      H[1] = k;
      U = V;
      V = g;
      g = C[1];
      C[1] = l[1];
      R = u;
      l[1] = X;
      X = W[381][9][1];
      u = W[381][8][1];
      W[381][8][1] = M;
      W[381][6][1] = o;
      o = d;
      d = t[1];
      t[1] = Z;
      Z = n;
      n = i;
      i = e;
      e = b[1];
      b[1] = N;
      N = q;
      q = p;
      p = y[1];
      y[1] = I[1];
      I[1] = z;
      z = S;
      S = B[1];
      B[1] = c;
      c = Y;
      Y = O;
      O = W[381][7][1];
    end
    w = m(w, 167930440);
  end
elseif x == 478667 then
  if not (11 ~= h) then
    if bT == nil then
      q = ad(I[1], W[381][5][1], X);
      bT = q;
    end
    b[1], t[1], S, K, n = Y, S, b[1], n, K;
    w = m(w, 352321536);
  elseif h < 31 and not (h <= 29) then
    if cI == nil then
      X = (515145813 - J);
      q = '';
      I[1] = {(503795270 - J), (506253532 - J), (503795200 - J), (J - 500482960), (503795154 - J), (J - 503794936), (J - 503744828)};
      W[381][5][1] = {35, (126 + 13) - 13, (28 - 21) + 21};
    end
    k, q, g = O, g, q;
    v, w = m(w, 152547592), v;
  end
end
-- [s=7]
if not (387967 ~= x) then
  if h == 7 then
    k = bf;
    N = k;
    local hO, kd = T, N;
    W[381][4][1] = hO[kd];
    k = 200;
    K = k;
    t[1] = W[381][4][1] == K;
    u = t[1];
    W[381][9][1] = not t[1];
    if not W[381][9][1] then
      do
        local P;
        B[1] = i;
        e = q;
        b[1] = Z;
        P = U;
        U = p;
        p = P;
        P = t[1];
        t[1] = N;
        N = P;
        P = K;
        K = W[381][6][1];
        W[381][6][1] = P;
      end
      w = m(w, 0x1b01eba2);
    else
      do
        local P;
        B[1] = i;
        e = q;
        b[1] = Z;
        P = t[1];
        t[1] = N;
        N = P;
      end
      v = m(v, 0xf000000);
    end
  elseif 8 == h then
    do
      local P;
      R = W[381][8][1];
      q = u;
      Z = n;
      W[381][8][1] = M;
      P = g;
      g = l[1];
      l[1] = X;
      X = V;
      V = P;
      P = z;
      z = S;
      S = P;
      P = o;
      o = K;
      K = W[381][6][1];
      W[381][6][1] = P;
      P = y[1];
      y[1] = U;
      U = p;
      p = P;
      P = Y;
      Y = W[381][9][1];
      W[381][9][1] = B[1];
      B[1] = P;
      P = t[1];
      t[1] = b[1];
      b[1] = P;
    end
    w = m(w, 67174331);
  end
elseif not (1513208 ~= x) then
  if not (2 ~= h) then
    if br == nil then
      S = ae(X, W[381][5][1], N);
      br = S;
    end
    N, W[381][6][1] = W[381][6][1], N;
    w = m(w, 0x1a198b4e);
  end
end
-- [s=8]
if not (x ~= 522297) then
  if not (h ~= 15) then
    repeat
      if bK == nil then
        S = ah(i, t[1], W[381][5][1]);
        bK = S;
      end
      S, Y, t[1], X = X, t[1], Y, S;
      w = m(0x1f12b5a4, w);
    until W[69]
  elseif not (h <= 15) and 17 > h then
    if dX == nil then
      X = '';
      i = (J - 257642338);
      Y = {(J - 268957634), (271033068 - J), (268994152 - J), (J - 268957694), (J - 268957684), (269229158 - J), (J - 268957742)};
      W[381][5][1] = {(85 + 14) - 14, 240, (219 + 16) - 16, 245, 166};
    end
    do
      local P;
      Z = z;
      P = t[1];
      t[1] = B[1];
      B[1] = P;
    end
    v = m(v, 33554432);
  end
elseif not (1446961 ~= x) then
  if h == 11 then
    if aY == nil then
      Y = {(J - 185996334), (J - 185996254), (186501628 - J), (J - 185983120), (187636638 - J), (185996564 - J), (J - 185996084)};
      X = '';
      i = (J - 177801445);
      W[381][5][1] = {};
    end
    t[1], g, b[1], e, p, c = e, c, p, t[1], i, g;
    w = m(67108864, w);
  elseif h == 15 then
    if aY == nil then
      X = ad(Y, W[381][5][1], p);
      aY = X;
    end
    do
      local P;
      z = k;
      W[381][8][1] = o;
      P = U;
      U = W[381][6][1];
      W[381][6][1] = P;
      P = q;
      q = V;
      V = P;
    end
    w = m(0x1704be02, w);
  end
end
-- [s=9]
if not (x <= 1221448 or x >= 1234332) then
  if 11 == h then
    if W[134] == 884890 then
      if aY == nil then
        Y = {(185772598 - J), (J - 185772512), (186277886 - J), (J - 185759378), (187412896 - J), (J - 185772368), (J - 185772342)};
        W[381][5][1] = {};
        i = (193967487 - J);
        X = '';
      end
      t[1], g, b[1], e, p, c = e, c, p, t[1], i, g;
      w = m(w, 0x404be02);
    else
      W[1027] = W[134];
    end
  elseif not (15 ~= h) then
    if aY == nil then
      X = ad(Y, W[381][5][1], p);
      aY = X;
    end
    do
      local P;
      W[381][8][1] = o;
      z = k;
      P = q;
      q = V;
      V = P;
      P = W[381][6][1];
      W[381][6][1] = U;
      U = P;
    end
    v = m(0x17000000, v);
  end
elseif not (218982 ~= x) then
  if not (h ~= 2) then
    p = (if W[134] ~= 884890 then 6681788 else 3);
    I[1] = p;
    X = I[1];
    W[381][4][1] = X;
    do
      local P;
      O = S;
      R = U;
      M = q;
      P = I[1];
      I[1] = t[1];
      t[1] = P;
      P = d;
      d = W[381][8][1];
      W[381][8][1] = P;
    end
    v, w = m(0x4000000, w), v;
  elseif not (h ~= 6) then
    z = W[381][4][1];
    g = not W[381][4][1];
    if g then
      W[381][8][1], O, W[381][6][1], C[1], W[381][9][1] = C[1], W[381][9][1], n, W[381][8][1], O;
      w = m(0x14000000, w);
    else
      W[381][8][1], C[1], n, O, W[381][6][1], i, W[381][9][1], u, V = C[1], i, V, W[381][9][1], n, W[381][8][1], u, O, b[1];
      v = m(0xb000000, v);
    end
  end
end
-- [s=10]
if not (x ~= 650856) then
  if not (h ~= 6) then
    if cJ == nil then
      g = ad(e, W[381][5][1], H[1]);
      cJ = g;
    end
    y[1], o, l[1], q, Y = q, Y, T, y[1], g;
    v = m(v, 402653184);
  elseif not (30 ~= h) then
    if bw == nil then
      W[381][5][1] = {213, 74, 108, (96 + 17) - 17};
      e = {(J - 503967205), (504603721 - J), (J - 503937601), (503967445 - J), (503967473 - J), (506442853 - J), (J - 503967301)};
      Y = '';
      H[1] = (508650500 - J);
    end
    do
      local P;
      b[1] = k;
      P = N;
      N = e;
      e = P;
      P = I[1];
      I[1] = q;
      q = P;
      P = H[1];
      H[1] = X;
      X = P;
    end
    w = m(0xa000000, w);
  end
elseif 1176134 == x then
  if not (h ~= 23) then
    y[1], g, k, W[381][9][1], I[1], z, t[1], W[381][8][1], b[1] = t[1], R, y[1], O, z, I[1], k, b[1], W[381][8][1];
    w = m(353543456, w);
  elseif not (15 ~= h) then
    g, W[381][9][1], t[1], z, R, I[1], W[381][8][1], O, d, M, b[1] = R, O, z, I[1], U, t[1], d, S, b[1], q, W[381][8][1];
    w = m(152216864, w);
  end
end
-- [s=11]
if not (x >= 985797) and x > 832751 then
  if h == 24 then
    if eL == nil then
      W[381][6][1] = {(J - 403611013), (403718295 - J), (J - 403611013), (J - 401357241), (J - 403611055), (403611101 - J), (J - 403594033)};
      W[381][5][1] = {86, 246, 12, 233, 86, 78, 233, 101};
      X = (J - 398832765);
      S = '';
    end
    do
      local P;
      g = M;
      P = z;
      z = p;
      p = P;
      P = i;
      i = e;
      e = P;
    end
    v = m(v, 335544320);
  elseif not (12 ~= h) then
    if eL == nil then
      S = af(X, W[381][5][1], W[381][6][1]);
      eL = S;
    end
    Y, W[381][9][1], y[1], o, W[381][6][1], I[1] = y[1], o, Y, W[381][9][1], I[1], W[381][6][1];
    v, w = w, m(0x13000000, v);
  end
elseif 262365 == x then
  if not (7 ~= h) then
    k = bf;
    N = k;
    W[381][4][1] = T[(if W[134] == 884890 then N else W)];
    k = 200;
    K = k;
    t[1] = W[381][4][1] == K;
    u = t[1];
    W[381][9][1] = not t[1];
    if not W[381][9][1] then
      do
        local P;
        e = q;
        b[1] = Z;
        B[1] = i;
        P = N;
        N = t[1];
        t[1] = P;
        P = U;
        U = p;
        p = P;
        P = W[381][6][1];
        W[381][6][1] = K;
        K = P;
      end
      w = m(w, 0x1b000000);
    else
      do
        local P;
        B[1] = i;
        b[1] = Z;
        e = q;
        P = N;
        N = t[1];
        t[1] = P;
      end
      v = m(0xf01eba2, v);
    end
  elseif 9 > h and h > 7 then
    do
      local P;
      R = W[381][8][1];
      Z = n;
      W[381][8][1] = M;
      q = u;
      P = l[1];
      l[1] = X;
      X = V;
      V = g;
      g = P;
      P = t[1];
      t[1] = b[1];
      b[1] = P;
      P = K;
      K = W[381][6][1];
      W[381][6][1] = o;
      o = P;
      P = y[1];
      y[1] = U;
      U = p;
      p = P;
      P = S;
      S = z;
      z = P;
      P = B[1];
      B[1] = Y;
      Y = W[381][9][1];
      W[381][9][1] = P;
    end
    w = m(w, 0x4011419);
  end
end
-- [s=12]
if 1620229 == x then
  if not (h >= 27) and not (h <= 25) then
    W[1024] = W[134] + 550;
    B[1], W[381][7][1], q, K, I[1], u, d = W[381][7][1], B[1], u, Y, o, I[1], c;
    w = m(w, 83886080);
  elseif h < 288 and not (h <= 30) then
    M = (754391 + (-754371));
    T = M ~= Z;
    t[1] = (if T then not W[69] else W[134] == 884890);
    if t[1] then
      I[1], X, t[1], W[381][9][1], q = W[381][9][1], t[1], X, q, I[1];
      w = m(w, 352321536);
    else
      C[1], I[1], z, X, t[1], H[1], Z, K, Y, l[1], n, q, y[1] = Z, W[381][9][1], n, t[1], X, q, C[1], l[1], p, K, y[1], I[1], H[1];
      v = m(302173895, v);
    end
  end
end

-- site 3: J = x * 256 + h, s = (x + 337936) % 17, 12 states
-- [s=0]
if x == 1025005 then
  if not (30 ~= h) then
    k = (if not W[137] then W[594] else l)(q);
    U[1] = aL;
    Z[1] = (if not W[137] then W[558] else W[551][3][1])[(if W[49] then W else U[1])];
    return k, Z[1];
  end
end
-- [s=1]
if x == 1485740 then
  if not (4 ~= h) then
    if cz == nil then
      O = '';
      C = {(J - 380349341), (380408561 - J), (J - 380349415), (J - 377760361), (380349479 - J), (J - 380349231), (380408961 - J)};
      W[551][1][1] = (395042988 - J);
      X = {217, 212, (55 - 24) + 24, 182, 199, 66, 93, 49, (208 - 30) + 30, (227 - 12) + 12};
    end
    W[551][3][1], u = u, W[551][3][1];
    d = m(d, 207968797);
  end
end
-- [s=2]
if not (x ~= 1624869) then
  if not (27 ~= h) then
    if dN == nil then
      b[1] = {(119 - 24) + 24, 150, (249 + 13) - 13, 203, (133 - 22) + 22, 100, 45, 138, (57 - 27) + 27, 136};
      X = {(415966492 - J), (418979616 - J), (416002422 - J), (415966562 - J), (J - 415966482), (418879848 - J), (J - 415966400)};
      y = (422078926 - J);
      B = '';
    end
    t, O, c, W[551][1][1], S, W[551][2][1], k, W[551][4][1] = W[551][1][1], W[551][4][1], S, k, c, W[551][3][1], t, y;
    d, M = M, m(d, 0x17);
  elseif not (12 ~= h) then
    if dN == nil then
      B = ah(W[551][4][1], X, b[1]);
      dN = B;
    end
    do
      local P;
      W[551][3][1] = W[551][4][1];
      P = W[551][2][1];
      W[551][2][1] = u;
      u = P;
      P = O;
      O = S;
      S = P;
    end
    M = m(M, 0x15);
  end
end
-- [s=4]
if x == 394734 then
  if not (60 <= h or 30 >= h) then
    W[551][4][1], l, b[1], q, W[551][2][1], O = l, b[1], W[551][4][1], O, X, y;
    M = m(15, M);
  elseif not (16 ~= h) then
    I = (104028 + (-104028));
    t = I;
    do
      local P;
      X = Z[1];
      Z[1] = I;
      U[1] = Y;
      P = S;
      S = C;
      C = P;
    end
    d = m(d, 181475101);
  end
elseif 1607191 == x then
  if not (13 ~= h) then
    W[904] = W[161] + 453;
    u = dN;
    O = S[(if W[161] ~= 405888 then W[590] else u)];
    k = b[1](O);
    U[1] = k;
    W[551][4][1] = U[1];
    local dS = k;
    l, I, S, e, t, W[551][3][1], W[551][4][1] = (if dS then l else U[1]), (if dS then W[551][4][1] else t), (if dS then I else e), (if dS then W[551][3][1] else W[551][3][1]), (if dS then t else W[551][4][1]), (if dS then e else I), (if dS then S else S);
    d = m(d, (if dS then 0x5 else 511965458));
  elseif not (8 ~= h) then
    do
      local P;
      q = O;
      W[551][2][1] = X;
      X = Z[1];
      Z[1] = t;
      t = I;
      O = y;
      l = b[1];
      b[1] = W[551][4][1];
      W[551][4][1] = U[1];
      U[1] = Y;
      P = S;
      S = C;
      C = W[551][3][1];
      W[551][3][1] = P;
    end
    M = m(M, 0x1452ee05);
  end
end
-- [s=6]
if x == 454015 then
  if not (h <= 7 or h >= 9) then
    if cN == nil then
      W[551][3][1] = af(W[551][1][1], X, S);
      cN = W[551][3][1];
    end
    do
      local P;
      Y = y;
      b[1] = t;
      y = U[1];
      P = O;
      O = W[551][3][1];
      W[551][3][1] = P;
      P = l;
      l = e;
      e = i;
      i = P;
    end
    d = m(28, d);
  elseif 20 == h then
    if fu == nil then
      W[551][1][1] = (131471754 - J);
      X = {
        206,
        38,
        105,
        (139 + 3) - 3,
        158,
        93,
        136,
        (159 + 2) - 2,
        169,
        (179 + 24) - 24,
        88,
        249,
        46,
        (188 - 25) + 25,
        (38 + 12) - 12,
        178,
        (72 - 18) + 18,
        98,
        209,
        236,
        (254 - 3) + 3,
        81,
        79,
        (55 + 11) - 11,
        (237 - 9) + 9,
        65,
        185,
        244,
        52,
        239,
        96,
        76,
        (166 - 10) + 10,
        238,
        79,
        81,
        252,
        104
      };
      O = '';
      S = {(J - 116227637), (118511785 - J), (116227907 - J), (J - 113077165), (J - 116227767), (116228011 - J), (116273277 - J)};
    end
    do
      local P;
      P = B;
      B = y;
      y = P;
      P = H;
      H = u;
      u = P;
    end
    M = m(M, 11);
  end
elseif not (353273 ~= x) then
  if not (h >= 21) and 18 < h then
    if bE == nil then
      W[551][3][1] = ae(Y, X, S);
      bE = W[551][3][1];
    end
    I, W[551][2][1], H, Z[1], U[1] = U[1], Z[1], o, W[551][2][1], I;
    d = m(25, d);
  elseif h == 13 then
    if cN == nil then
      W[551][3][1] = '';
      S = {(J - 90437658), (92238294 - J), (J - 90437648), (J - 87866508), (90438138 - J), (90438010 - J), (J - 90400106)};
      Y = (J - 79066706);
      X = {255, 85, (80 - 19) + 19, (31 - 25) + 25, (127 - 9) + 9, (85 - 10) + 10};
    end
    do
      local P;
      W[551][1][1] = Y;
      k = c;
      P = H;
      H = q;
      q = u;
      u = P;
      P = I;
      I = e;
      e = P;
    end
    M = m(59672069, M);
  end
end
-- [s=7]
if x == 840953 then
  if 13 == h then
    W[937] = W[161] + 648;
    X = t;
    z[1] = X;
    l = aX[1];
    u = (if W[137] then W[585] else W[591]);
    u = (if not W[137] then W[603] else cz);
    q = l[(if not W[49] then u else W[594])];
    C = cy;
    W[551][4][1] = C;
    k = W[551][4][1];
    t = b[1][(if W[137] then k else W[560])];
    X = q(l, t);
    l = W[152][bE];
    C = aU;
    W[551][4][1] = C;
    u = (if W[161] ~= 405888 then W[606] else W[577]);
    u = (if not W[49] then W[551][4][1] else W[602]);
    q = X[(if W[161] == 405888 then u else W[556])];
    do
      local P;
      c = B;
      P = X;
      X = W[551][3][1];
      W[551][3][1] = P;
      P = U[1];
      U[1] = t;
      t = i;
      i = P;
    end
    M = m(58135571, M);
  end
end
-- [s=8]
if 1271887 == x then
  if h == 21 then
    W[152] = getfenv();
    W[201] = string;
    W[191] = string.char;
    B, H, U[1], c, I, q = I, U[1], H, q, B, c;
    d, M = m(M, 0x17), d;
  elseif not (2 ~= h) then
    W[120] = W[191](((209 + 256 - 107) - (((209 + 256 - 107)) // 256) * 256), ((62 + 256 - 207) - (((62 + 256 - 207)) // 256) * 256), ((136 + 256 - 22) - (((136 + 256 - 22)) // 256) * 256), ((143 + 256 - 34) - (((143 + 256 - 34)) // 256) * 256), ((142 + 256 - 45) - (((142 + 256 - 45)) // 256) * 256), ((251 + 256 - 135) - (((251 + 256 - 135)) // 256) * 256));
    W[141] = W[201][W[120]];
    I, H = H, I;
    M = m(M, 18);
  end
end
-- [s=9]
if not (x ~= 46171) then
  if not (1 ~= h) then
    if cy == nil then
      S = ae(l, b[1], X);
      cy = S;
    end
    do
      local P;
      P = t;
      t = Y;
      Y = P;
      P = B;
      B = S;
      S = P;
      P = W[551][1][1];
      W[551][1][1] = k;
      k = P;
    end
    d = m(3, d);
  elseif 2 == h then
    while W[49] do
      W[1075] = W[161];
    end
    if cZ == nil then
      X = {(J - 11819685), (11819929 - J), (J - 8787643), (11869153 - J), (13142039 - J), (J - 11819693), (11819885 - J)};
      b[1] = {206, 208, 111};
      B = '';
      l = (17659194 - J);
    end
    I, H, W[551][4][1], S, W[551][3][1], t, U[1] = U[1], t, O, W[551][3][1], S, H, I;
    d = m(29, d);
  end
end
-- [s=10]
if 1481929 > x and not (x <= 1334714) then
  if not (h ~= 7) then
    if fy == nil then
      W[551][3][1] = (J - 365518973);
      X = {(369049658 - J), (369049846 - J), (371614038 - J), (369073794 - J), (372983840 - J), (369049666 - J), (369049694 - J)};
      y = '';
      k = {170, 37, (185 - 20) + 20, 133, 29, 101, 24, 189, (40 + 25) - 25};
    end
    do
      local P;
      U[1] = c;
      W[551][4][1] = u;
      P = I;
      I = H;
      H = b[1];
      b[1] = P;
    end
    d = m(d, 0x1d);
  elseif h == 26 then
    if fy == nil then
      y = ad(X, k, W[551][3][1]);
      fy = y;
    end
    do
      local P;
      B = W[551][3][1];
      u = q;
      W[551][3][1] = l;
      P = U[1];
      U[1] = C;
      C = t;
      t = P;
    end
    M = m(17, M);
  end
end
-- [s=12]
if not (x ~= 1756918) then
  if h > 24 and h < 26 then
    if cz == nil then
      O = af(W[551][1][1], X, C);
      cz = O;
    end
    M = m(M, 0x10);
  elseif not (9 ~= h) then
    if aU == nil then
      C = {(J - 449771008), (449771246 - J), (451758168 - J), (449789970 - J), (450348966 - J), (449771064 - J), (J - 449770852)};
      W[551][1][1] = (457943118 - J);
      X = {117};
      O = '';
    end
    k, X, y, Z[1] = y, Z[1], k, X;
    d = m(22, d);
  end
end
-- [s=15]
if 795418 == x then
  if h == 13 then
    if W[161] == 405888 then
      X = t;
      z[1] = X;
      l = (if not W[137] then W[613] else aX[1]);
      u = (if W[161] ~= 405888 then W else cz);
      q = l[u];
      C = cy;
      W[551][4][1] = C;
      k = W[551][4][1];
      t = (if W[161] ~= 405888 then W else b[1])[(if W[161] ~= 405888 then W[568] else k)];
      X = q(l, t);
      l = (if W[161] == 405888 then W else W[612]);
      l = (if W[161] ~= 405888 then W[607] else W[152][bE]);
      C = (if W[49] then W[598] else W);
      C = (if not W[49] then aU else W[589]);
      W[551][4][1] = C;
      u = W[551][4][1];
      q = X[u];
      W[551][3][1], X, U[1], c, t, i = X, W[551][3][1], t, B, i, U[1];
      d, M = M, m(d, 58783507);
    else
      W[943] = W[161];
    end
  end
end
-- [s=16]
if 564525 == x then
  if h == 9 then
    if W[161] == 405888 then
      if fN == nil then
        S = ah(W[551][1][1], C, b[1]);
        fN = S;
      end
      U[1], W[551][1][1], t, H, l = W[551][3][1], l, W[551][2][1], U[1], W[551][1][1];
      M = m(M, 1);
    else
      W[1085] = W[161];
    end
  elseif not (h <= 7 or h >= 9) then
    if cy == nil then
      b[1] = {(19 - 2) + 2, (11 + 17) - 17, (247 + 22) - 22, (236 - 6) + 6};
      l = (155902126 - J);
      C = {(144716099 - J), (144518563 - J), (144518487 - J), (148458937 - J), (144518565 - J), (J - 144500847), (J - 144518307)};
      S = '';
    end
    y, O, t, W[551][3][1], W[551][1][1], X, o = W[551][1][1], t, O, X, y, C, W[551][4][1];
    d, M = M, m(136934921, d);
  end
end

-- site 4: J = h * 134217728 + x, s = (x + 696003) % 7, 7 states
-- [s=0]
if not (533738 <= x or 451277 >= x) then
  if h == 17 then
    Y, S, d, c, K[1], X, n = W[437][5][1], p[1], n, X, S, c, d;
    v = m(0xf8000000, v);
  elseif h == 3 then
    do
      local P;
      S = p[1];
      p[1] = u;
      u = N[1];
      P = l;
      l = z[1];
      z[1] = P;
      P = n;
      n = c;
      c = X;
      X = W[437][4][1];
      W[437][4][1] = P;
      P = H;
      H = W[437][3][1];
      W[437][3][1] = P;
    end
    w = m(w, 2149305079);
  end
elseif x == 119651 then
  if 4 == h then
    return;
  elseif h == 6 then
    T, l, q = I, q, l;
    v, w = w, m(0xc01b46c9, v);
  end
end
-- [s=1]
if x == 1400204 then
  if not (7 ~= h) then
    if aL == nil then
      O = (J - 930400156);
      p[1] = {(940924509 - J), (J - 937202701), (J - 940861203), (J - 940924233), (J - 940924069), (942104117 - J), (J - 940924269)};
      y = {13};
      i[1] = '';
    end
    N[1], C, W[437][4][1], H, W[437][3][1], V, M[1], R = t[1], W[437][3][1], H, W[437][4][1], C, M[1], V, X;
    w = m(0x30000000, w);
  elseif not (h <= 0 or h >= 2) then
    if aL == nil then
      i[1] = ah(O, p[1], y);
      aL = i[1];
    end
    n, Y, K[1], W[437][2][1], X, M[1], g = Y, n, W[437][2][1], K[1], M[1], O, R;
    w = m(w, 0x40000000);
  end
elseif not (843445 ~= x) then
  if not (18 <= h or 16 >= h) then
    if cb == nil then
      W[437][5][1] = af(H, B, p[1]);
      cb = W[437][5][1];
    end
    do
      local P;
      z[1] = b;
      C = K[1];
      K[1] = H;
      W[437][4][1] = N[1];
      N[1] = Z;
      P = W[437][5][1];
      W[437][5][1] = W[437][3][1];
      W[437][3][1] = P;
    end
    w = m(w, 2952790016);
  elseif 8 > h and 6 < h then
    if aY == nil then
      W[437][3][1] = '';
      K[1] = (950253377 - J);
      p[1] = {(942472934 - J), (940367552 - J), (940367548 - J), (943363518 - J), (J - 940367342), (J - 940323802), (940367590 - J)};
      B = {};
    end
    R, c, u, k, W[437][2][1], I = n, W[437][2][1], R, I, u, k;
    v, w = m(0x10000000, w), v;
  end
end
-- [s=2]
if not (x ~= 1260940) then
  if not (23 ~= h) then
    if S then
      do
        local P;
        O = c;
        K[1] = N[1];
        P = q;
        q = X;
        X = P;
      end
      v = m(v, 805306368);
    else
      do
        local P;
        K[1] = N[1];
        O = t[1];
        t[1] = c;
        P = k;
        k = U;
        U = P;
        P = q;
        q = X;
        X = P;
      end
      v = m(v, 2550989281);
    end
  elseif not (h <= 16 or h >= 18) then
    S, p[1], M[1], k, O, U, V, t[1] = O, V, B, U, t[1], k, p[1], S;
    v, w = w, m(0x800d01e1, v);
  end
elseif x == 1728876 then
  if 29 == h then
    if bk == nil then
      M[1] = (J - 3889170248);
      o[1] = {198, 235};
      q = {(J - 3891315297), (3894043201 - J), (J - 3894042903), (3894944073 - J), (J - 3894042827), (3894082813 - J), (J - 3894042979)};
      B = '';
    end
    p[1], n, S, W[437][2][1], R = H, W[437][2][1], p[1], n, V;
    w = m(0x18153c7d, w);
  end
end
-- [s=3]
if 1981549 == x then
  if 4 == h then
    do
      local P;
      N[1] = l;
      M[1] = z[1];
      l = Y;
      Y = b;
      b = V;
      c = U;
      U = q;
      q = O;
      O = X;
      X = I;
      I = d;
      d = W[437][3][1];
      W[437][3][1] = Z;
      Z = T;
      T = K[1];
      u = o[1];
      o[1] = S;
      S = W[437][4][1];
      W[437][4][1] = y;
      y = R;
      R = e;
      K[1] = p[1];
      p[1] = t[1];
      t[1] = k;
      k = H;
      H = n;
      n = W[437][2][1];
      W[437][2][1] = C;
      C = i[1];
      i[1] = g;
      g = B;
      B = W[437][5][1];
    end
    v, w = w, m(v, 0xa0031aff);
  elseif not (h <= 0) and not (h >= 2) then
    z[1] = (if not W[198] then false else 7883193);
    Z = z[1];
    K[1] = (if W[198] then W[466] else W[489]);
    K[1] = (if not W[89] then W[484] else bo[1]);
    d = cG;
    t[1], H, u = Y, t[1], H;
    w = m(w, 3759807359);
  end
elseif 199698 > x and 178427 < x then
  if 2 == h then
    R[C] = H;
    R = 204;
    u, q = q, u;
    v = m(0x5010fdbe, v);
  end
end
-- [s=4]
if not (179369 <= x or 145139 >= x) then
  if not (h <= 8 or h >= 10) then
    U = W[437][3][1];
    do
      local P;
      b = K[1];
      z[1] = g;
      c = O;
      P = S;
      S = R;
      R = P;
    end
    w = m(w, 2415919104);
  elseif not (h ~= 27) then
    e = (if not W[89] then W[500] else W[439]);
    e = (if not W[198] then U else W[440]);
    S = e;
    g, q, Y, y, H = u, y, H, q, Y;
    v, w = w, m(1611774235, v);
  end
elseif x == 1329955 then
  if not (h <= 15 or h >= 17) then
    H, n, Y, e, W[437][5][1], Z, W[437][3][1], l, T, S, y = S, l, Z, Y, o[1], e, T, n, W[437][3][1], y, q;
    w = m(0xc8000000, w);
  elseif 31 == h then
    do
      local P;
      X = S;
      W[437][5][1] = o[1];
      z[1] = U;
      o[1] = i[1];
      i[1] = k;
      P = l;
      l = n;
      n = P;
      P = T;
      T = I;
      I = W[437][4][1];
      W[437][4][1] = P;
      P = e;
      e = Y;
      Y = Z;
      Z = P;
      P = H;
      H = u;
      u = P;
    end
    w = m(3624958768, w);
  end
end
-- [s=5]
if x == 1527566 then
  if not (h ~= 18) then
    if aN == nil then
      K[1] = af(u, V, e);
      aN = K[1];
    end
    l, d, p[1], V, Y = d, N[1], y, Y, V;
    w = m(w, 4160749568);
  elseif 13 == h then
    if cw == nil then
      e = {(1746358123 - J), (J - 1744526519), (1746416093 - J), (1746358211 - J), (J - 1746357959), (1749126907 - J), (1746358033 - J)};
      K[1] = '';
      Y = {34, (122 + 29) - 29, 190, (22 - 22) + 22, (37 + 23) - 23, 68, (162 + 12) - 12, (223 + 14) - 14};
      u = (1756705194 - J);
    end
    do
      local P;
      y = Y;
      P = K[1];
      K[1] = i[1];
      i[1] = P;
      P = k;
      k = C;
      C = P;
    end
    v = m(v, 0x8000000);
  end
elseif 1972283 == x then
  if not (24 ~= h) then
    if by == nil then
      K[1] = (3234198351 - J);
      p[1] = {(J - 3223197600), (3224412932 - J), (3223197760 - J), (J - 3221252562), (J - 3223197670), (3223197976 - J), (J - 3223165306)};
      B = {66, (141 + 3) - 3, (41 - 23) + 23, 191};
      W[437][3][1] = '';
    end
    do
      local P;
      R = l;
      P = g;
      g = q;
      q = P;
    end
    w = m(w, 0x88000000);
  elseif h == 9 then
    if by == nil then
      W[437][3][1] = af(K[1], B, p[1]);
      by = W[437][3][1];
    end
    k, S, p[1], B = S, k, B, p[1];
    v = m(939901892, v);
  end
end
-- [s=6]
if 1790025 > x and x > 1731798 then
  if 30 == h then
    while W[198] do
      W[941] = W[213];
    end
    g = W[208][bk];
    K[1] = bj;
    l = (if not W[198] then g else W[471])[(if W[89] then K[1] else W[445])];
    Z = (if W[213] == 719886 then l else W[477])();
    y = bo[1];
    q = bZ;
    o[1] = y[(if W[198] then W[466] else q)];
    u = (if not W[89] then W[499] else W[496]);
    u = (if not W[198] then Z - o[1] else W[439]);
    I, M[1], n, p[1], g, K[1], W[437][2][1], W[437][4][1] = M[1], n, X, W[437][2][1], K[1], g, p[1], Y;
    v = m(4160749568, v);
  elseif not (2 <= h or 0 >= h) then
    if W[213] == 719886 then
      V = u;
      K[1] = bo[1];
      g = cw;
      l = K[1][(if not W[198] then g else W[464])];
      M[1] = (152651 + (-152651));
      Z = M[1];
      N[1] = (if Z ~= l then not W[198] else not W[89]);
      n, W[437][3][1] = W[437][3][1], n;
      v = m(2818572288, v);
    else
      W[1047] = W[213];
    end
  end
elseif not (x >= 1359835) and 1351019 < x then
  if not (h ~= 18) then
    while W[198] do
      W[971] = W[213];
    end
    Y = bo[1];
    z[1] = bS;
    Z = Y[(if W[213] ~= 719886 then W[454] else z[1])];
    K[1] = Z;
    M[1], B, y, H, z[1], l, d = d, z[1], k, K[1], B, Z, M[1];
    w = m(3087984691, w);
  elseif not (6 <= h or 4 >= h) then
    if W[213] == 719886 then
      if not H then
        do
          local P;
          Z = Y;
          k = W[437][4][1];
          W[437][4][1] = q;
          q = H;
          P = c;
          c = M[1];
          M[1] = R;
          R = P;
          P = T;
          T = X;
          X = P;
          P = y;
          y = S;
          S = P;
        end
        v, w = m(0xd00ee833, w), v;
      else
        k, R, K[1], X, M[1], T = W[437][4][1], M[1], H, T, R, X;
        v = m(0x300ee833, v);
      end
    else
      W[1068] = W[213];
    end
  end
end

-- site 5: J = x * 128 + h, s = (x // 7 + 696221) % 7, 3 states
-- [s=3]
if 1926427 > x and 1859302 < x then
  if 5 == h then
    if eC == nil then
      o = ah(W[463][4][1], W[463][2][1], b);
      eC = o;
    end
    do
      local P;
      P = W[463][1][1];
      W[463][1][1] = c[1];
      c[1] = P;
    end
    U = m(0x7, U);
  elseif not (2 ~= h) then
    if et == nil then
      o = '';
      W[463][4][1] = (261834964 - J);
      b = {175, 172, 190, 103, 232, (142 + 19) - 19, (135 + 4) - 4, 184, 50, 209, 4, 5};
      W[463][2][1] = {(J - 245666461), (246517121 - J), (J - 246516991), (248631995 - J), (J - 246516771), (246573265 - J), (246517087 - J)};
    end
    do
      local P;
      P = W[463][1][1];
      W[463][1][1] = X;
      X = P;
      P = y;
      y = o;
      o = P;
    end
    U = m(1, U);
  end
end
-- [s=5]
if 1317932 == x then
  if not (h <= 11 or h >= 14) then
    if cZ == nil then
      W[463][4][1] = af(e[1], b, o);
      cZ = W[463][4][1];
    end
    do
      local P;
      C[1] = o;
      P = X;
      X = u;
      u = P;
    end
    O = m(O, 0x1c);
  elseif not (18 <= h or 15 >= h) then
    if cN == nil then
      e[1] = (J - 159259412);
      W[463][4][1] = '';
      b = {223, 182, 24, (29 + 16) - 16, 226, (194 - 15) + 15};
      C[1] = {(171947933 - J), (168695511 - J), (J - 168695311), (172365445 - J), (J - 168695183), (168750017 - J), (168695317 - J)};
    end
    do
      local P;
      P = c[1];
      c[1] = S;
      S = P;
    end
    O = m(0x7a94395, O);
  end
elseif not (x <= 1571557) and 1876409 > x then
  if h == 12 then
    if cZ == nil then
      W[463][4][1] = af(e[1], b, o);
      cZ = W[463][4][1];
    end
    u, X, C[1] = X, u, o;
    O = m(O, 128533404);
  elseif h > 15 and 19 > h then
    if W[217] == 442505 then
      if cN == nil then
        W[463][4][1] = '';
        e[1] = (J - 219634324);
        C[1] = {(J - 225817603), (J - 229070025), (J - 229070223), (232740357 - J), (J - 229070095), (J - 229015519), (J - 229070219)};
        b = {223, 182, (24 - 9) + 9, 29, 226, 194};
      end
      S, c[1] = c[1], S;
      U = m(U, 21);
    else
      W[953] = W[217];
    end
  end
end
-- [s=6]
if not (x ~= 680204) then
  if not (28 ~= h) then
    W[179] = getfenv();
    W[135] = string;
    W[183] = string.char;
    H, l, W[463][2][1], C[1], y, u = C[1], H, I, l, u, y;
    U = m(16, U);
  elseif not (12 ~= h) then
    W[211] = W[183](((223 + 256 - 121) - (((223 + 256 - 121)) // 256) * 256), ((231 + 256 - 120) - (((231 + 256 - 120)) // 256) * 256), ((29 + 256 - 171) - (((29 + 256 - 171)) // 256) * 256), ((68 + 256 - 215) - (((68 + 256 - 215)) // 256) * 256), ((241 + 256 - 144) - (((241 + 256 - 144)) // 256) * 256), ((196 + 256 - 80) - (((196 + 256 - 80)) // 256) * 256));
    W[92] = W[135][W[211]];
    W[463][2][1], Y, b, X, Z, y = b, X, W[463][2][1], Y, y, Z;
    O = m(O, 7);
  end
elseif not (x ~= 1494050) then
  if 22 > h and not (h <= 19) then
    if eo == nil then
      e[1] = ad(W[463][2][1], B, W[463][4][1]);
      eo = e[1];
    end
    W[463][1][1], Z, e[1], o = u, I, o, e[1];
    O, U = m(0x6, U), O;
  elseif not (h ~= 19) then
    if eC == nil then
      W[463][4][1] = (J - 179903604);
      o = '';
      B = {(20 - 13) + 13, 178, 91, 144, (222 + 15) - 15, 234, 26};
      W[463][2][1] = {(191238446 - J), (192512842 - J), (191265032 - J), (191238516 - J), (191238504 - J), (191773056 - J), (191238608 - J)};
    end
    I, b = b, B;
    U = m(U, 0x5d79c16);
  end
end

-- site 6: J = x * 1024 + h, s = (x // 4 + 526154) % 13, 3 states
-- [s=1]
if not (x ~= 120990) then
  if h == 27 then
    b = (if not W[74] then W else W[137][aN]);
    o = bR;
    W[556][3][1] = o;
    B = b[W[556][3][1]];
    O[1] = function(...)
      return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c, I, S for al = 823, 911, 4 do if not (al <= 879) then if not (al > 891) then if 887 < al then else if not (al >= 887) then W[732] = al + 3274 else W[77] = not true end end else if not (al > 899) then if 895 >= al then if not (895 ~= al) then end else if not (al ~= 899) then W[(780 + 247) - 247] = al + 4615 end end else if not (al < 911) then return aS(...) else if not (al > 903) then if 903 <= al then B = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c = nil, nil, nil, nil, nil, nil, nil, nil, nil W[470] = {}; for ak = 1, 3 do W[470][ak] = {} end; local q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao = ... local I, X = 1092091565, 0x4c021c8f repeat local J = m(I, X); local x = J % 8388608; local h = J // 8388608; if 187776 >= x then if x ~= 187777 then if h > 26 and not (h >= 28) then Z = W[32][aV]; B = function(...) local iG = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y for j = 85, 190, 7 do if j <= 120 then if not (j < 120) then if 120 >= j then ab = j ~= 169 end else if not (j >= 106) then if j < 92 then L = j - j + 0 else if j >= 99 then if j <= 99 then W = {} end else if 92 >= j then L = j - j + 0 end end end else if not (j < 113) then if not (j > 113) then W[(j - j) + 868] = j + 7240 end else if j ~= 107 then L = j + 491 end end end end else if j > 141 then if not (j < 183) then if j > 183 then if j ~= 191 then return aO(...) end else if not (j > 183) then aO = ab end end else if 162 >= j then if j > 155 then if j <= 162 then W[j + 582] = j + 488 end else if j < 155 then if j <= 148 then W[(742 + 343) - 343] = j ~= 99 end else if 155 <= j then W[j - 8] = j == j end end end else if j >= 176 then if j ~= 177 then ab = function(...) local m = bit32.bxor; local ee, fm, fW, gg, fk, eb, fr, fF, fY local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n = nil, nil, {}, nil, nil, nil, nil, {}, nil, nil, {}, nil, nil, nil, nil, {}, nil, nil, nil, nil, {}, nil, nil, nil, {}, nil, nil, nil, nil, nil, nil, {} W[524] = {}; for ak = 1, 8 do W[524][ak] = {} end; local ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, bP, bo, cc, co, cP, db, ap, cf, dd, al, dZ = ... local v, w = 2934067120, 0x36ef151c while true do local J = m(v, w); local x = J % 134217728; local h = J // 134217728; if 419869 < x then if 1013270 > x then if x < 500395 then if x < 468427 then if not (16 ~= h) then while W[69] do W[1076] = W[176] end; do local P; X = l; R[1] = k; k = I; I = t; P = y; y = T; T = V; V = P; P = c; c = q; q = P end; w = m(w, 0x78000000) elseif not (11 ~= h) then d = aY; W[524][5][1] = d; c = W[524][5][1]; do local P; I = t; P = T; T = y; y = P; P = q; q = c; c = P end; w = m(w, 0xa0000000) elseif not (31 ~= h) then H[1][z] = q; y = bT; z = y; X = ao[1]; H[1][z] = X; z = fW; X = W[67][cq]; W[524][6][1] = cL; W[524][4][1] = X[W[524][6][1]]; W[524][6][1], l, e, W[524][7][1], N, c = W[524][7][1], R[1], N, W[524][6][1], c, e; v = m(0xb8000000, v) elseif h == 8 then y = (533321 + (85866679)); K = y; i[1] = W[67][cq]; q = fY; d = i[1][q]; y = (860006 + (-860006)); I = y; N = W[67][cq]; V = fm; W[524][2][1] = N[V]; W[524][6][1], X, O[1], Z, e, y, i[1], U, K = X, W[524][6][1], z, i[1], y, e, W[524][5][1], K, U; w = m(w, 3489660928) elseif not (h <= 17 or h >= 19) then g = W[67][bk]; e = bj; Y = e; n[1] = g[Y]; C = n[1](); y = dZ[1]; W[524][8][1] = C - y; l = 1000; B = W[524][8][1] * l; X = W[524][4][1](U, d(I, W[524][2][1](B))); H[1][O[1]] = X; O[1] = gg; W[524][6][1] = bP[1]; H[1][O[1]] = W[524][6][1]; p, n[1], U, N = n[1], p, N, U; v = m(v, 3623923307) end else if not (468427 ~= x) then if not (h <= 27 or h >= 30) then if fY == nil then W[524][1][1] = {(121 - 5) + 5, (51 - 8) + 8, 58}; V = (3896602824 - J); d = {(3892782640 - J), (3893813992 - J), (J - 3892782304), (J - 3889837678), (J - 3892782344), (3892782624 - J), (3892844400 - J)}; W[524][3][1] = '' end; do local P; P = l; l = Z; Z = P end; w = m(w, 1744830464) elseif not (h ~= 16) then if fY == nil then W[524][3][1] = af(V, W[524][1][1], d); fY = W[524][3][1] end; C, V, t, S[1], W[524][5][1], W[524][8][1], W[524][6][1] = U, W[524][6][1], S[1], p, W[524][8][1], W[524][5][1], V; v = m(v, 2550792958) end end end else if x < 875180 then if 576819 >= x then if x >= 576819 then if h == 29 then repeat if fW == nil then n[1] = {(3892891102 - J), (3894349680 - J), (J - 3892890748), (3893823072 - J), (3892891104 - J), (J - 3892890746), (3892901636 - J)}; W[524][3][1] = ''; C = (J - 3882766690); W[524][1][1] = {(63 - 25) + 25} end; T, V, N, K = K, N, V, T; v = m(v, 3355443200) until W[147] elseif not (4 ~= h) then if fW == nil then W[524][3][1] = af(C, W[524][1][1], n[1]); fW = W[524][3][1] end; l, U, y, n[1], k, t, g, N = o, g, c, N, t, k, U, n[1]; w = m(w, 2147483648) elseif not (20 ~= h) then u[1] = co[1]; V = fk; T = bp[1]; q = bO; b = T[q]; H[1] = {}; I = aU; i[1] = I; l = cc[1]; X, n[1], O[1], z, d, W[524][8][1], c = d, W[524][8][1], S[1], i[1], X, n[1], p; v = m(v, 2013265920) elseif h == 27 then H[1][z] = l; z = aL; l = cf[1]; H[1][z] = l; z = bq; l = ba[1]; H[1][z] = l; I = bf; z = I; l = al[1]; H[1][z] = l; z = bd; do local P; i[1] = B; B = Y end; v = m(0x70118a86, v) end else if not (x > 500395) then if not (h >= 25) and not (h <= 23) then if bT == nil then W[524][3][1] = af(e, W[524][1][1], C); bT = W[524][3][1] end; i[1], k, W[524][5][1], T, C, p, W[524][8][1], y, c, O[1], Z, V = c, y, W[524][8][1], O[1], Z, V, p, q, i[1], t, C, e; v, w = w, m(3088211036, v) end end end else if 690169 >= x then if x ~= 690170 then if not (h <= 3 or h >= 5) then repeat if fm == nil then W[524][5][1] = (545384988 - J); W[524][3][1] = ''; y = {(J - 537561002), (540255254 - J), (J - 537561052), (J - 536017870), (J - 537561058), (537561252 - J), (537593104 - J)}; W[524][1][1] = {(206 + 9) - 9, 77, 172, 192, 147} end; do local P; z = O[1]; P = H[1]; H[1] = n[1]; n[1] = P; P = d; d = t; t = P; P = C; C = N; N = P end; v = m(268435456, v) until W[147] elseif not (7 <= h or 5 >= h) then if fm == nil then W[524][3][1] = af(W[524][5][1], W[524][1][1], y); fm = W[524][3][1] end; X, z, b, c, T = b, T, X, n[1], z; w = m(w, 0xe0000000) elseif h == 26 then if bd == nil then W[524][5][1] = (J - 3487267193); y = {(3492385064 - J), (J - 3490350918), (3490351164 - J), (3492600522 - J), (3490351258 - J), (J - 3490315976), (3490351180 - J)}; W[524][1][1] = {176}; W[524][3][1] = '' end; do local P; n[1] = y; P = W[524][6][1]; W[524][6][1] = u[1]; u[1] = P end; v = m(1073741824, v) elseif not (h ~= 18) then if bd == nil then W[524][3][1] = ae(W[524][5][1], W[524][1][1], n[1]); bd = W[524][3][1] end; do local P; Z = K; K = b; b = I; P = W[524][8][1]; W[524][8][1] = R[1]; R[1] = P end; v = m(0x20000000, v) elseif not (h >= 23) and 21 < h then if cL == nil then W[524][5][1] = (J - 2948878222); n[1] = {(J - 2953479978), (2953480286 - J), (2955520362 - J), (J - 2953450048), (2953804766 - J), (2953480266 - J), (J - 2953480050)}; W[524][3][1] = ''; W[524][1][1] = {17, 96, 203} end; do local P; p = d; d = l; P = q; q = Z; Z = P end; v = m(v, 1746815423) end end else if 862005 <= x then if h == 3 then if bq == nil then W[524][1][1] = {(174 + 18) - 18}; d = {(J - 403515004), (405217104 - J), (J - 403491118), (403515268 - J), (403515362 - J), (403682814 - J), (403515388 - J)}; W[524][3][1] = ''; W[524][6][1] = (413090604 - J) end; S[1], u[1], O[1], y, t, T, U = y, T, t, S[1], O[1], u[1], W[524][7][1]; v, w = w, m(3088785439, v) end else if 11 < h and h < 13 then if eb == nil then d = {(1611411252 - J), (J - 1611411030), (J - 1608633396), (1611420074 - J), (1613246884 - J), (J - 1611411094), (J - 1611411138)}; k = (1625558048 - J); W[524][1][1] = {165}; W[524][3][1] = '' end; do local P; t = K; W[524][5][1] = y; C = o; P = I; I = V; V = P end; v = m(v, 2417680258) elseif not (31 <= h or 29 >= h) then if eb == nil then W[524][3][1] = ad(d, W[524][1][1], k); eb = W[524][3][1] end; U, W[524][6][1], y, p, M = W[524][6][1], U, I, M, p; v, w = m(2283462530, w), v elseif not (16 <= h or 14 >= h) then if ee == nil then W[524][3][1] = ''; k = (2015441567 - J); d = {(J - 2014064210), (2014064504 - J), (2016671178 - J), (J - 2014009018), (2015435108 - J), (2014064468 - J), (2014064578 - J)}; W[524][1][1] = {(196 - 12) + 12, 223, (186 + 8) - 8, 233, 248, (39 - 7) + 7, 150, 32, 131, 110} end; do local P; o = H[1]; H[1] = M; I = t; P = W[524][7][1]; W[524][7][1] = k; k = P end; w = m(w, 0x401adf82) elseif not (7 ~= h) then if ee == nil then W[524][3][1] = ad(d, W[524][1][1], W[524][7][1]); ee = W[524][3][1] end; N, k, l, W[524][6][1], K, I, V, W[524][7][1] = l, W[524][6][1], N, k, I, C, W[524][7][1], V; v, w = m(3490384656, w), v end end end end else if x == 875180 then if not (19 ~= h) then W[67] = getfenv(); W[231] = string; W[81] = string.char; c, W[524][8][1], H[1], X, I = X, b, I, c, H[1]; w = m(w, 536870912) elseif 23 == h then W[28] = W[81](((39 + 256 - 193) - (((39 + 256 - 193)) // 256) * 256), ((158 + 256 - 47) - (((158 + 256 - 47)) // 256) * 256), ((225 + 256 - 111) - (((225 + 256 - 111)) // 256) * 256), ((169 + 256 - 60) - (((169 + 256 - 60)) // 256) * 256), ((159 + 256 - 62) - (((159 + 256 - 62)) // 256) * 256), ((139 + 256 - 23) - (((139 + 256 - 23)) // 256) * 256)); W[128] = W[231][W[28]]; b, X, e, Y, V, p, S[1] = e, V, S[1], p, X, Y, k; w = m(2281701376, w) elseif 7 > h and h > 5 then if bT == nil then W[524][1][1] = {222}; C = {(J - 806181389), (806656273 - J), (806181749 - J), (808931977 - J), (806181593 - J), (806181775 - J), (806205641 - J)}; W[524][3][1] = ''; K = (J - 794066615) end; do local P; W[524][6][1] = T; P = i[1]; i[1] = S[1]; S[1] = P; P = e; e = K; K = o; o = P end; v = m(0xf0022cba, v) end end end end else if not (x >= 1656757) then if 1443626 <= x then if x <= 1443626 then if x == 1443626 then if not (20 ~= h) then if W[176] == 621356 then if bq == nil then W[524][3][1] = ah(W[524][6][1], d, W[524][1][1]); bq = W[524][3][1] end; do local P; W[524][7][1] = K; K = O[1]; P = d; d = N; N = P; P = Y; Y = R[1]; R[1] = P end; v = m(3489660928, v) else W[1019] = W[176] end elseif 14 == h then if W[176] == 621356 then if fr == nil then W[524][1][1] = {226}; W[524][3][1] = ''; W[524][6][1] = (1893362887 - J); N = {(J - 1880491583), (J - 1880491667), (J - 1877196337), (1880507191 - J), (1883960067 - J), (1880491871 - J), (1880491977 - J)} end; u[1], d, K, B, Z = d, u[1], Z, Y, K; v, w = m(1207959552, w), v else W[1034] = W[176] end elseif not (7 ~= h) then repeat if fr == nil then W[524][3][1] = ad(N, W[524][1][1], W[524][6][1]); fr = W[524][3][1] end; Y, p, t, y, i[1] = i[1], I, y, t, T; v = m(0x10000000, v) until W[147] elseif 5 == h then if bk == nil then W[524][6][1] = (J - 658403970); W[524][1][1] = {140, 252}; N = {(J - 668589845), (J - 672532111), (672532355 - J), (675734075 - J), (672532305 - J), (J - 672504989), (672532303 - J)}; W[524][3][1] = '' end; do local P; I = W[524][7][1]; P = V; V = y; y = P end; w = m(w, 2415919104) elseif not (h ~= 23) then while W[69] do W[1088] = W[176] end; if bk == nil then W[524][3][1] = ae(W[524][6][1], W[524][1][1], N); bk = W[524][3][1] end; W[524][7][1], H[1], n[1], O[1] = u[1], n[1], H[1], W[524][6][1]; v = m(4027435550, v) end end else if 1503577 < x then if not (x < 1574444) then if 13 == h then if aL == nil then W[524][3][1] = ah(k, N, W[524][1][1]); aL = W[524][3][1] end; T, U = U, T; v = m(v, 2013265920) elseif h == 2 then if bf == nil then k = (J - 268942894); W[524][1][1] = {217}; N = {(J - 270009825), (J - 267159623), (270012195 - J), (J - 270009835), (270010115 - J), (272040893 - J), (270010035 - J)}; W[524][3][1] = '' end; o, i[1], C, p, W[524][8][1], W[524][6][1] = i[1], o, T, W[524][8][1], p, g; v, w = m(0xd0000000, w), v elseif h == 24 then if bf == nil then W[524][3][1] = ah(k, N, W[524][1][1]); bf = W[524][3][1] end; do local P; T = W[524][5][1]; P = n[1]; n[1] = V; V = k; k = P; P = R[1]; R[1] = l; l = P end; v = m(0xf0000000, v) elseif 6 == h then if fk == nil then W[524][3][1] = ''; N = {(J - 803860571), (J - 806880811), (J - 806880717), (809304757 - J), (J - 806880747), (806918881 - J), (806880965 - J)}; W[524][1][1] = {112, 189, 211, 207, 192, 14, 235, (249 - 7) + 7, 139, 117, 79, (61 - 4) + 4, 195, (48 + 3) - 3, 178, 100, (48 - 14) + 14, (140 + 25) - 25, 242, 101, 84, 115, 58, 226, 240, 68, 85, (23 + 25) - 25, 139, 57, (210 + 13) - 13, 152, 37, (103 - 23) + 23, 38, 33, 113, 78, (183 - 16) + 16, (5 + 29) - 29, 209, 105, 115, 209, 147, 190, 66, (55 - 25) + 25}; V = (J - 795702565) end; do local P; W[524][5][1] = V; P = W[524][6][1]; W[524][6][1] = d; d = P end; w = m(0x78000000, w) elseif h == 9 then if fk == nil then W[524][3][1] = ae(W[524][5][1], W[524][1][1], N); fk = W[524][3][1] end; do local P; g = p; V = O[1]; O[1] = z; P = i[1]; i[1] = b; b = P; P = y; y = N; N = Y; Y = P end; w = m(1746043349, w) end end else if not (x < 1503577) then if not (12 ~= h) then while W[69] do W[1031] = W[176] end; if eb == nil then W[524][3][1] = ''; k = (J - 1597969428); W[524][1][1] = {(165 + 28) - 28}; d = {(1612116402 - J), (1612116446 - J), (J - 1609338546), (1612125224 - J), (1613952034 - J), (J - 1612116244), (1612116338 - J)} end; do local P; W[524][5][1] = y; C = o; t = K; P = I; I = V; V = P end; v, w = w, m(v, 0x90000000) elseif not (h <= 29 or h >= 31) then if eb == nil then W[524][3][1] = ad(d, W[524][1][1], k); eb = W[524][3][1] end; do local P; y = I; P = M; M = p; p = P; P = W[524][6][1]; W[524][6][1] = U; U = P end; v = m(v, 2281701376) elseif not (15 ~= h) then if ee == nil then k = (J - 2013392277); d = {(2014769634 - J), (J - 2014769340), (2017376328 - J), (J - 2014714168), (2016140258 - J), (2014769618 - J), (J - 2014769266)}; W[524][3][1] = ''; W[524][1][1] = {196, (223 + 16) - 16, 186, 233, 248, 39, 150, 32, 131, (110 + 3) - 3} end; do local P; o = H[1]; I = t; H[1] = M; P = W[524][7][1]; W[524][7][1] = k; k = P end; v = m(v, 1073741824) elseif not (h ~= 7) then if ee == nil then W[524][3][1] = ad(d, W[524][1][1], W[524][7][1]); ee = W[524][3][1] end; do local P; K = I; I = C; P = l; l = N; N = P; P = k; k = W[524][6][1]; W[524][6][1] = P; P = W[524][7][1]; W[524][7][1] = V; V = P end; w = m(w, 3490829458) end end end end else if x >= 1363526 then if x <= 1363526 then if h == 27 then if cL == nil then W[524][3][1] = ad(n[1], W[524][1][1], W[524][5][1]); cL = W[524][3][1] end; do local P; I = H[1]; H[1] = S[1]; P = Z; Z = W[524][8][1]; W[524][8][1] = C; C = P end; v = m(3221225472, v) elseif not (3 ~= h) then while W[69] do W[984] = W[176] end; if cq == nil then n[1] = {(404016767 - J), (404055839 - J), (404016727 - J), (J - 401524537), (J - 404016605), (J - 404016539), (404033477 - J)}; W[524][5][1] = (416960486 - J); W[524][1][1] = {147, (182 - 7) + 7, 83, 220}; W[524][3][1] = '' end; d, W[524][5][1], S[1], X, t, C, M = X, C, z, d, M, W[524][5][1], t; w = m(3623878656, w) elseif not (h >= 25) and 23 < h then if cq == nil then W[524][3][1] = af(C, W[524][1][1], n[1]); cq = W[524][3][1] end; do local P; P = Z; Z = b; b = P end; v = m(0x281c0375, v) end else if 1441527 <= x then if h == 15 then if aY == nil then W[524][3][1] = ''; V = (2024406314 - J); Z = {(J - 2014707266), (2014864996 - J), (J - 2014645606), (J - 2014707232), (2014707700 - J), (2017406608 - J), (J - 2014707220)}; W[524][1][1] = {} end; do local P; q = k; t = N; N = z; P = i[1]; i[1] = V; V = K; K = P end; w = m(2147483648, w) elseif not (h ~= 31) then if aY == nil then W[524][3][1] = ah(i[1], Z, W[524][1][1]); aY = W[524][3][1] end; e, R[1], W[524][7][1], z, S[1], W[524][5][1] = W[524][5][1], S[1], M, N, R[1], c; w = m(w, 536870912) elseif not (h ~= 27) then if aU == nil then i[1] = (J - 3611834521); W[524][3][1] = ''; Z = {(3625320294 - J), (3626180274 - J), (J - 3625267694), (J - 3625319946), (J - 3625320016), (3628953384 - J), (3625320382 - J)}; W[524][1][1] = {7} end; do local P; k = O[1]; O[1] = W[524][5][1]; P = e; e = l; l = P; P = z; z = K; K = P end; w = m(w, 3221225472) elseif 3 == h then if aU == nil then W[524][3][1] = ah(i[1], Z, W[524][1][1]); aU = W[524][3][1] end; do local P; W[524][5][1] = B; c = t; t = H[1]; H[1] = C end; v = m(v, 1612110954) end end end else if x ~= 1013271 then if 24 == h then if bT == nil then W[524][3][1] = af(e, W[524][1][1], C); bT = W[524][3][1] end; i[1], k, W[524][5][1], T, C, p, W[524][8][1], y, c, O[1], Z, V = c, y, W[524][8][1], O[1], Z, V, p, q, i[1], t, C, e; w = m(3088746721, w) end end end end else if not (x > 1709923) then if not (x > 1656757) then if x >= 1656757 then if 21 == h then l = bB[1]; t = l; R[1] = t; if not l then do local P; S[1] = M; o = q; q = c; p = O[1]; P = g; g = U; U = P; P = N; N = e; e = P; P = i[1]; i[1] = T; T = P end; w = m(0x28000000, w) else do local P; p = O[1]; o = q; q = c; S[1] = M; P = U; U = g; g = P end; v = m(v, 402653184) end elseif 22 == h then do local P; c = W[524][6][1]; M = o; o = S[1]; W[524][6][1] = R[1]; P = N; N = e; e = P; P = I; I = b; b = P; P = i[1]; i[1] = T; T = P; P = C; C = W[524][7][1]; W[524][7][1] = P end; v = m(941489162, v) elseif 16 == h then do local P; c = W[524][6][1]; M = o; o = S[1]; Y = U; W[524][6][1] = R[1]; P = t; t = C; C = W[524][7][1]; W[524][7][1] = W[524][5][1]; W[524][5][1] = P; P = b; b = I; I = T; T = P end; w = m(w, 0x701a92a8) end end else if 20 == h then W[972] = W[176] + 880; if bj == nil then W[524][3][1] = ae(u[1], W[524][1][1], Z); bj = W[524][3][1] end; Z, M, o = o, d, Z; v = m(v, 2147483648) elseif not (4 ~= h) then if fF == nil then o = {(538580856 - J), (538580968 - J), (541278670 - J), (J - 538577050), (538987092 - J), (J - 538580772), (J - 538580666)}; W[524][1][1] = {1}; u[1] = (550219672 - J); W[524][3][1] = '' end; do local P; d = H[1]; N = t; P = u[1]; u[1] = k; k = P end; v = m(v, 0xf0000000) elseif not (h <= 24 or h >= 27) then repeat if fF == nil then W[524][3][1] = ad(o, W[524][1][1], k); fF = W[524][3][1] end; l, H[1], o, d = W[524][5][1], l, d, o; w = m(0xb00ce63a, w) until W[147] end end else if not (x ~= 1822004) then if not (h ~= 9) then if gg == nil then W[524][1][1] = {47}; W[524][3][1] = ''; O[1] = (1224194018 - J); N = {(J - 1206314801), (1209781561 - J), (1209781607 - J), (1211791237 - J), (J - 1209781421), (J - 1209727529), (1209781647 - J)} end; do local P; P = C; C = c; c = P; P = k; k = O[1]; O[1] = P; P = t; t = V; V = P end; v, w = m(w, 1879048192), v elseif not (7 ~= h) then repeat if gg == nil then W[524][3][1] = ae(k, W[524][1][1], N); gg = W[524][3][1] end; l, U, b, H[1] = b, H[1], l, U; v = m(v, 134217728) until W[147] elseif 6 == h then if bO == nil then W[524][3][1] = ''; W[524][1][1] = {33, 201, 230, (240 - 18) + 18, (144 + 13) - 13, 197, 63, 19, 74, 204}; N = {(807144145 - J), (807128399 - J), (807128425 - J), (810947653 - J), (807128381 - J), (807185305 - J), (807128419 - J)}; k = (813316894 - J) end; do local P; P = I; I = H[1]; H[1] = P; P = W[524][5][1]; W[524][5][1] = C; C = P; P = o; o = q; q = P end; v = m(0xa01f8ff1, v) end end end end end else if not (x > 309654) then if 205469 >= x then if x > 202161 then if not (x > 205469) then if not (h <= 14 or h >= 16) then if bj == nil then W[524][3][1] = ''; W[524][1][1] = {236, (174 + 11) - 11, 109, 209, (35 + 26) - 26}; Z = {(2016718248 - J), (2013471490 - J), (J - 2013471374), (2016261130 - J), (2013471610 - J), (2013528814 - J), (2013471554 - J)}; i[1] = (J - 2011598231) end; do local P; P = i[1]; i[1] = u[1]; u[1] = P end; v = m(3625530878, v) end end else if not (x > 202161) then if h == 17 then n[1][O[1]] = c; O[1] = o(T, b(k, n[1])); return end end end else if x >= 309654 then if x ~= 309655 then if not (h ~= 18) then if bO == nil then W[524][3][1] = ae(k, W[524][1][1], N); bO = W[524][3][1] end; p, W[524][8][1], O[1], M, T = O[1], W[524][5][1], p, V, W[524][8][1]; v = m(0x18000000, v) elseif h == 17 then if aL == nil then k = (2294784991 - J); W[524][3][1] = ''; W[524][1][1] = {(32 - 4) + 4}; N = {(J - 2282010999), (2282288237 - J), (2282057241 - J), (2282011189 - J), (J - 2282010811), (2282508259 - J), (J - 2282010913)} end; i[1], W[524][5][1], u[1], V, p, z = z, c, p, Z, C, i[1]; v = m(v, 3759980474) end end else if 279237 <= x then if x ~= 279238 then if not (18 ~= h) then if bO == nil then W[524][3][1] = ae(k, W[524][1][1], N); bO = W[524][3][1] end; p, W[524][8][1], O[1], M, T = O[1], W[524][5][1], p, V, W[524][8][1]; w = m(402717523, w) elseif not (17 ~= h) then if aL == nil then k = (2294754574 - J); W[524][3][1] = ''; N = {(2281980644 - J), (2282257820 - J), (J - 2281934402), (2281980772 - J), (J - 2281980394), (2282477842 - J), (2281980730 - J)}; W[524][1][1] = {(32 - 25) + 25} end; i[1], W[524][5][1], u[1], V, p, z = z, c, p, Z, C, i[1]; w = m(w, 3759949033) end end else if x <= 251165 then if 30 == h then W[524][5][1] = W[524][6][1]; c = W[524][5][1]; k = not W[524][6][1]; if not k then do local P; S[1] = Z; U = t; t = X; P = o; o = u[1]; u[1] = P; P = b; b = T; T = P; P = i[1]; i[1] = I; I = P; P = p; p = k; k = P end; w = m(1879380843, w) else do local P; U = t; P = k; k = p; p = P end; v = m(v, 0x68000000) end elseif not (19 ~= h) then X, t, R[1], b, k, y, o, i[1], V, T, u[1], S[1] = l, X, k, T, i[1], V, u[1], I, y, b, o, Z; w = m(0xc005136b, w) end end end end end else if x >= 419869 then if x ~= 419870 then if not (h ~= 9) then while W[69] do W[936] = W[176] end; O[1] = eb; W[524][6][1] = bx[1]; H[1][O[1]] = W[524][6][1]; O[1] = fr; W[524][6][1] = ax[1]; H[1][O[1]] = W[524][6][1]; O[1] = fF; W[524][6][1] = dd[1]; i[1] = W[524][6][1]; W[524][7][1] = i[1]; if W[524][6][1] then K, N, R[1], H[1], X = X, H[1], y, N, K; v, w = m(0xf8000000, w), v else K, z, N, R[1], c, H[1], W[524][7][1], X = X, q, H[1], y, W[524][7][1], N, c, K; v = m(0x50000000, v) end elseif not (h ~= 22) then W[524][5][1], N, n[1], i[1], z, R[1], c, l, W[524][7][1], y, Y = l, q, N, R[1], n[1], i[1], W[524][7][1], Y, c, X, S[1]; v = m(939883948, v) elseif 3 == h then do local P; W[524][5][1] = l; P = i[1]; i[1] = R[1]; R[1] = P end; v = m(1207959552, v) elseif not (10 ~= h) then while W[69] do W[955] = W[176] end; W[524][4][1] = ee; R[1] = W[524][4][1]; c = R[1]; N, n[1], z, l, y, Y = z, N, n[1], Y, X, S[1]; w = m(w, 0xd8057dac) end end else if h == 17 then W[524][4][1] = bB[1]; K = aY; T = W[524][4][1] .. K; t = T; W[524][6][1] = t; do local P; Y = U; P = t; t = W[524][7][1]; W[524][7][1] = W[524][5][1]; W[524][5][1] = P; P = I; I = T; T = P end; w = m(0x78076ea2, w) end end end end end end end else if not (j ~= 169) then W[j + 676] = j + 4388 end end end end else if not (j > 134) then if 127 >= j then W[(j - j) + 176] = 621356 else if j ~= 135 then W[j - 65] = false end end else if j >= 141 then W[(j - j) + 644] = j + 4369 end end end end end end; return iG(q, t, k, U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ...) end; H = Z(B); return end end else if not (x >= 1434146) then if not (x < 568515) then if not (h ~= 28) then if aV == nil then b = {244, 108, 59, 191, 104}; c = (J - 231982192); B = {(J - 235449506), (J - 233994112), (235501116 - J), (235449782 - J), (235449588 - J), (238264272 - J), (J - 235449466)}; Y = '' end; do local P; W[470][3][1] = u; P = o; o = H; H = P end; X = m(0x6000000, X) elseif not (h ~= 16) then if aV == nil then Y = ah(c, B, b); aV = Y end; B, c, l = l, B, c; I = m(I, 0x58a7143) end end else if x <= 1434146 then if not (h ~= 26) then W[32] = getfenv(); W[52] = string; W[13] = string.char; do local P; P = Y; Y = Z; Z = P; P = b; b = c; c = P end; X = m(X, 0x3800000) elseif h == 29 then repeat W[44] = W[13](((243 + 256 - 141) - (((243 + 256 - 141)) // 256) * 256), ((203 + 256 - 92) - (((203 + 256 - 92)) // 256) * 256), ((253 + 256 - 139) - (((253 + 256 - 139)) // 256) * 256), ((254 + 256 - 145) - (((254 + 256 - 145)) // 256) * 256), ((247 + 256 - 150) - (((247 + 256 - 150)) // 256) * 256), ((29 + 256 - 169) - (((29 + 256 - 169)) // 256) * 256)); W[55] = W[52][W[44]]; o, Z, B, H, u, Y = Z, o, Y, u, H, B; I = m(10309345, I) until W[68] end end end end until false end end else aS = B end end end end else if 859 >= al then if al >= 831 then if not (al < 851) then if al > 855 then if al >= 859 then W[(al - al) + 899] = al + 2263 end else if not (al > 851) then if not (al < 851) then ab = al ~= 887 end else if not (al > 855) then W[(al - al) + 68] = not false end end end else if not (al <= 843) then if al ~= 848 then W[(620 + 360) - 360] = al + 4786 end else if 843 <= al then W[680] = al ~= 831 else if al > 835 then L = al + 435 else if not (al <= 831) then if 835 == al then W[(al - al) + 628] = al + 2940 end else if not (al < 831) then W = {} end end end end end end else if not (al < 827) then if not (al < 827) then L = al - al + 1 end else if 823 == al then L = al - al + 1 end end end else if al < 871 then if al >= 867 then if al <= 867 then W[al - 697] = 451852 end else if 863 >= al then W[al - 150] = al + 6674 end end else if al >= 879 then if al ~= 880 then W[628] = al + 3281 end else if al <= 871 then W[(al - al) + 718] = al + 6863 else if al <= 875 then W[(al - al) + 774] = al + 8973 end end end end end end end end)(M, V, T, e, u, z, N, p, n, l, v, F, aT, S, bb, w, aR, aX, ao, ay, aC, H, q, ax, ...);
    end
    local kl = B;
    W[556][2][1] = kl(O[1]);
    return;
  end
end
-- [s=8]
if not (x ~= 660412) then
  if 1 == h then
    W[137] = getfenv();
    W[229] = string;
    W[180] = string.char;
    O[1], B, b, W[556][3][1], I, X = X, O[1], I, t[1], b, B;
    K = m(K, 0xe);
  elseif h == 15 then
    W[208] = W[180](((237 + 256 - 135) - (((237 + 256 - 135)) // 256) * 256), ((221 + 256 - 110) - (((221 + 256 - 110)) // 256) * 256), ((248 + 256 - 134) - (((248 + 256 - 134)) // 256) * 256), ((192 + 256 - 83) - (((192 + 256 - 83)) // 256) * 256), ((0 + 256 - 159) - (((0 + 256 - 159)) // 256) * 256), ((10 + 256 - 150) - (((10 + 256 - 150)) // 256) * 256));
    W[25] = W[229][W[208]];
    Y[1], W[556][1][1], B, W[556][2][1], y, O[1] = O[1], B, Y[1], Z, I, y;
    k = m(2123347988, k);
  end
end
-- [s=11]
if not (1421394 ~= x) then
  if 29 > h and h > 26 then
    if aN == nil then
      O[1] = '';
      X = (J - 1439641170);
      W[556][3][1] = {(124 - 4) + 4, 164, (2 + 6) - 6, 77};
      y = {(1456719034 - J), (J - 1455507296), (J - 1455507326), (1456624828 - J), (1455507572 - J), (J - 1455443570), (1455507700 - J)};
    end
    X, I, W[556][1][1] = W[556][1][1], B, X;
    k, K = m(K, 4), k;
  elseif not (31 ~= h) then
    if aN == nil then
      O[1] = ae(W[556][1][1], W[556][3][1], y);
      aN = O[1];
    end
    I, Y[1], W[556][1][1], C, o = Y[1], I, o, W[556][1][1], C;
    k = m(20, k);
  end
end

-- site 7: J = h * 4194304 + x, s = (x + 891560) % 7, 6 states
-- [s=0]
if 745407 < x and x < 891470 then
  if h == 3 then
    if bv == nil then
      O = ad(U, u, y);
      bv = O;
    end
    W[531][1][1], U, u, e, t, I = e, t, I, H, u, U;
    K = m(K, 0x800000);
  elseif not (3 <= h or 0 >= h) then
    k = (if W[4] then W else W[205] == 213131);
    B = k;
    W[531][2][1] = (if not W[71] then W[579] else W[571]);
    W[531][2][1] = (if W[205] ~= 213131 then W[593] else aR[1]);
    d = bv;
    q = (if W[71] then W else W);
    q = (if W[205] ~= 213131 then W[560] else d);
    W[531][2][1][q] = (if W[205] == 213131 then B else W[537]);
    B = aa[1];
    k = (if W[205] ~= 213131 then W[570] else B)(S, Z, W[531][1][1], i, c);
    B = aT[1];
    k = bM;
    W[531][2][1] = B[k];
    W[531][3][1], W[531][2][1], H, i, O, Z, I = Z, i, W[531][4][1], W[531][2][1], I, W[531][3][1], O;
    V = m(121634816, V);
  end
elseif not (x <= 1035062 or x >= 1257286) then
  if h == 21 then
    if cr == nil then
      q = (J - 84283106);
      l = {(11 + 30) - 30, (93 + 3) - 3, 119, 162, 71, 82, 140};
      O = {(J - 88353337), (J - 89235403), (89235465 - J), (92467029 - J), (J - 89235255), (89291863 - J), (J - 89235259)};
      e = '';
    end
    do
      local P;
      P = c;
      c = W[531][1][1];
      W[531][1][1] = P;
      P = i;
      i = W[531][2][1];
      W[531][2][1] = e;
      e = P;
    end
    V = m(V, 68238856);
  elseif not (h ~= 5) then
    if cr == nil then
      W[531][2][1] = ae(q, l, O);
      cr = W[531][2][1];
    end
    do
      local P;
      S = e;
      e = d;
      b = o;
      d = Y;
      P = u;
      u = X;
      X = W[531][3][1];
      W[531][3][1] = P;
    end
    V = m(0x6c00000, V);
  end
end
-- [s=1]
if not (x ~= 40456) then
  if h == 21 then
    while W[4] do
      W[1033] = W[205];
    end
    if cr == nil then
      e = '';
      O = {(89002959 - J), (88120893 - J), (J - 88120831), (91352413 - J), (J - 88120639), (J - 88064433), (J - 88120643)};
      q = (93073190 - J);
      l = {11, 93, 119, 162, 71, 82, (140 + 18) - 18};
    end
    do
      local P;
      P = c;
      c = W[531][1][1];
      W[531][1][1] = P;
      P = i;
      i = W[531][2][1];
      W[531][2][1] = e;
      e = P;
    end
    V = m(V, 0x4000000);
  elseif not (6 <= h or 4 >= h) then
    if cr == nil then
      W[531][2][1] = ae(q, l, O);
      cr = W[531][2][1];
    end
    S, e, d, u, X, W[531][3][1], b = e, d, Y, X, W[531][3][1], u, o;
    K, V = V, m(0x6d13e08, K);
  end
elseif x > 1248051 and not (x >= 1372742) then
  if 9 == h then
    B = W[162][aN];
    W[531][1][1] = (if W[71] then bJ else W[573]);
    local gD, im = B, W[531][1][1];
    i = gD[im];
    X = (if W[205] ~= 213131 then W[540] else i)();
    do
      local P;
      W[531][3][1] = c;
      c = H;
      Z = k;
      k = e;
      e = q;
      H = I;
      I = C;
      U = O;
      O = S;
      S = W[531][4][1];
      W[531][4][1] = X;
      P = l;
      l = Y;
      Y = P;
    end
    K = m(0x75f4a5b, K);
  elseif h == 5 then
    return;
  end
end
-- [s=2]
if not (x <= 1366541 or x >= 1531998) then
  if not (31 ~= h) then
    do
      local P;
      H = c;
      c = W[531][4][1];
      k = Z;
      X = S;
      S = U;
      W[531][4][1] = W[531][3][1];
      P = d;
      d = C;
      C = P;
      P = e;
      e = Y;
      Y = P;
    end
    V = m(0x6812713, V);
  end
end
-- [s=3]
if not (x <= 405635 or x >= 628102) then
  if h == 9 then
    B = W[162][aN];
    W[531][1][1] = bJ;
    i = B[W[531][1][1]];
    local hk = (if not W[71] then W[584] else i);
    X = hk();
    do
      local P;
      U = O;
      Z = k;
      O = S;
      S = W[531][4][1];
      W[531][4][1] = X;
      W[531][3][1] = c;
      c = H;
      H = I;
      I = C;
      k = e;
      e = q;
      P = l;
      l = Y;
      Y = P;
    end
    K = m(K, 121795847);
  elseif h == 5 then
    return;
  end
elseif not (925307 ~= x) then
  if not (21 ~= h) then
    W[162] = getfenv();
    W[41] = string;
    W[94] = string.char;
    do
      local P;
      W[531][1][1] = q;
      q = o;
      P = t;
      t = c;
      c = P;
    end
    V = m(29360128, V);
  elseif not (20 <= h or 17 >= h) then
    W[135] = W[94](((174 + 256 - 72) - (((174 + 256 - 72)) // 256) * 256), ((168 + 256 - 57) - (((168 + 256 - 57)) // 256) * 256), ((21 + 256 - 163) - (((21 + 256 - 163)) // 256) * 256), ((247 + 256 - 138) - (((247 + 256 - 138)) // 256) * 256), ((205 + 256 - 108) - (((205 + 256 - 108)) // 256) * 256), ((244 + 256 - 128) - (((244 + 256 - 128)) // 256) * 256));
    W[93] = W[41][W[135]];
    do
      local P;
      W[531][2][1] = O;
      o = U;
      U = c;
      P = I;
      I = X;
      X = P;
    end
    V = m(V, 51750488);
  end
end
-- [s=4]
if not (x ~= 682009) then
  if not (23 ~= h) then
    if cO == nil then
      O = {(97151082 - J), (J - 94490946), (97159932 - J), (J - 97150774), (J - 97150788), (98845046 - J), (J - 97150954)};
      d = '';
      b = (105112770 - J);
      q = {141, 29, 160, (91 - 22) + 22};
    end
    Z, e, b, o, Y, l, C = o, Y, C, Z, e, q, b;
    V = m(0x3c00000, V);
  elseif not (h <= 23) and 25 > h then
    if cO == nil then
      d = ah(C, O, l);
      cO = d;
    end
    d, e = e, d;
    K = m(0x7800000, K);
  end
elseif 1816611 == x then
  if not (h ~= 30) then
    if bM == nil then
      B = '';
      q = {242, (241 + 20) - 20, (41 + 25) - 25, (175 + 14) - 14, 1, 156, 23, 18, (223 - 18) + 18, 83};
      i = {(J - 125694568), (127645882 - J), (J - 127645534), (127920424 - J), (J - 127645582), (127694078 - J), (J - 127645678)};
      b = (139622043 - J);
    end
    do
      local P;
      P = Z;
      Z = o;
      o = P;
    end
    K = m(K, 96468992);
  elseif not (h ~= 9) then
    if bM == nil then
      B = ae(b, q, i);
      bM = B;
    end
    do
      local P;
      O = i;
      c = S;
      P = Y;
      Y = y;
      y = P;
      P = C;
      C = W[531][2][1];
      W[531][2][1] = P;
    end
    V = m(V, 0x10af39);
  end
end
-- [s=5]
if 726810 == x then
  if not (h <= 7) and not (h >= 10) then
    if cM == nil then
      O = {(38475751 - J), (38475673 - J), (39450367 - J), (38514693 - J), (40496063 - J), (38475723 - J), (J - 38475357)};
      b = (J - 29904277);
      B = '';
      q = {141, 231, 67, (153 + 24) - 24, 125, 45, (135 - 4) + 4, 233, 72, 218, (248 - 7) + 7};
    end
    do
      local P;
      W[531][4][1] = y;
      W[531][3][1] = U;
      P = t;
      t = X;
      X = P;
      P = I;
      I = c;
      c = P;
    end
    V = m(71303168, V);
  elseif not (h ~= 24) then
    if cM == nil then
      B = ad(O, q, b);
      cM = B;
    end
    do
      local P;
      U = d;
      d = B;
      y = l;
      P = W[531][2][1];
      W[531][2][1] = e;
      e = P;
    end
    V = m(V, 63012611);
  end
end

-- site 8: J = h * 134217728 + x, s = (x // 7 + 196397) % 7, 6 states
-- [s=0]
if not (666809 ~= x) then
  if h < 559 and 28 < h then
    if W[49] == 189086 then
      if bW == nil then
        O = {(180 + 2) - 2, 109, 104, 240, (95 - 24) + 24, (131 + 1) - 1, 185, 84, 170};
        Y = (3905450567 - J);
        Z = '';
        u = {(J - 3892980776), (3893040130 - J), (3892981144 - J), (J - 3891644136), (3892980970 - J), (3892981068 - J), (3892994094 - J)};
      end
      do
        local P;
        P = X;
        X = W[545][1][1];
        W[545][1][1] = P;
      end
      q, i = m(i, 3489660928), q;
    else
      W[1003] = W[49];
    end
  elseif h > 6 and 9 > h then
    if bW == nil then
      Z = af(Y, O, u);
      bW = Z;
    end
    do
      local P;
      W[545][4][1] = b;
      b = I;
      P = X;
      X = W[545][1][1];
      W[545][1][1] = P;
    end
    q = m(q, 0x18000000);
  end
end
-- [s=1]
if not (x <= 1227267 or x >= 1462780) then
  if not (16 <= h or 12 >= h) then
    W[545][1][1] = not W[90];
    local cK = W[545][1][1];
    Y, Z, b, B, c, I, y, e, X, W[545][1][1], W[545][3][1] = (if cK then Y else u), (if cK then Z else b), (if cK then b else c), (if cK then B else X), (if cK then c else I), (if cK then y else y), (if cK then I else Z), (if cK then W[545][1][1] else W[545][1][1]), (if cK then X else B), (if cK then e else Y), (if cK then W[545][3][1] else e);
    q = m(q, (if cK then 3490925530 else 0xd01139ca));
  end
elseif not (305101 ~= x) then
  if h == 23 then
    return;
  end
end
-- [s=2]
if 855277 == x then
  if h == 21 then
    if br == nil then
      X = ah(Y, u, O);
      br = X;
    end
    C, X, Z = Z, C, X;
    q = m(0x40072054, q);
  end
end
-- [s=3]
if not (x ~= 1004736) then
  if not (25 <= h or 23 >= h) then
    if br == nil then
      O = {169, 171, 140};
      B = {(3222230211 - J), (J - 3221308119), (J - 3222178733), (3222230419 - J), (J - 3222230041), (3223436901 - J), (3222230301 - J)};
      Y = (J - 3221593339);
      X = '';
    end
    S, B, C, u = C, u, S, B;
    q = m(q, 1744984109);
  end
end
-- [s=5]
if x == 1172476 then
  if h == 12 then
    I = W[545][4][1];
    Y = y(c, S, I);
    b = Y;
    l[1] = b;
    Y = W[35][aV];
    B = function(...)
      local gF = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c for a = 360, 520, 8 do if 472 > a then if a <= 384 then if 368 <= a then if a >= 376 then if 384 > a then if not (376 ~= a) then W[(a - a) + 791] = a ~= 432 end else if 384 >= a then W[(a - a) + 837] = a + 7204 end end else if 368 <= a then L = a + 372 end end else if a == 360 then W = {} end end else if 440 > a then if 416 < a then if 432 <= a then if 432 <= a then W[(a - a) + 103] = true end else if not (a < 424) then end end else if a > 400 then if not (a <= 408) then W[a + 191] = a + 5840 else if not (a > 408) then W[a + 284] = a + 2167 end end else if 392 < a then if 400 <= a then W[a + 256] = a + 6619 end else if 392 >= a then ab = a ~= 432 end end end end else if not (a > 456) then if not (a <= 440) then if not (a <= 448) then W[a + 215] = a ~= 400 else W[a + 352] = a ~= 488 end else if a == 440 then W[(37 + 256) - 256] = not true end end else if a <= 464 then end end end end else if a > 512 then if 520 == a then return H(...) end else if a <= 488 then if a >= 480 then if a <= 480 then if a <= 480 then W[(a - a) + 699] = a + 7186 end else if a == 488 then W[a + 386] = a + 6032 end end else if a <= 472 then W[(a - a) + 744] = a + 887 end end else if not (a < 512) then if not (a > 512) then H = u end else if 496 >= a then if a >= 496 then W[105] = 737209 end else if 504 <= a then u = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e = {}, nil, nil, nil, {}, {}, {}, nil, nil, nil, nil, nil, nil W[479] = {}; for ak = 1, 4 do W[479][ak] = {} end; local i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay = ... local X, t = 0xbc0b1bbc, 0x9e03992f while X do local J = m(X, t); local x = J % 33554432; local h = J // 33554432; if not (x < 1436504) then if x ~= 1436505 then if not (h ~= 18) then if cb == nil then o[1] = af(Z, Y, W[479][4][1]); cb = o[1] end; Z, W[479][2][1], y, c, I = I, y, W[479][2][1], W[479][4][1], Z; X, t = t, m(X, 301989888) elseif not (h ~= 27) then y = W[48][aN]; W[479][2][1] = cb; H = W[479][2][1]; W[479][3][1] = y[H]; e = (839160 + (-839148)); Z = (function(cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B for aZ = 345, 375, 2 do if 367 < aZ then if not (aZ < 371) then if aZ <= 373 then if not (aZ <= 371) then if not (aZ < 373) then B = ab end else if aZ ~= 372 then ab = function(...) local m = bit32.bxor; local o, Y, u = nil, nil, nil W[528] = {}; for ak = 1, 2 do W[528][ak] = {} end; local S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p = ... local Z, H = 0xb5fe9021, 3154035387 while Z do local J = m(Z, H); local x = J % 33554432; local h = J // 33554432; local s = (x + 982683) % 11; if s == 2 then if not (x >= 392812) and 20208 < x then if 7 == h then o = true; Y = o; u = not Y; if u then do local P; W[528][2][1] = Y; P = o; o = u; u = P end; Z, H = H, m(0xc17d67b, Z) else do local P; W[528][2][1] = u; u = Y; Y = o end; Z = m(0x24000000, Z) end elseif 21 == h then u, o = Y, u; H = m(H, 840423035) end end elseif s == 1 then if x == 1541345 then if 12 == h then u, o, Y = W[528][2][1], u, o; H = m(370660987, H) elseif not (h ~= 1) then return end end end end end end end else return B(...) end else W[784] = aZ ~= 345 end else if 355 <= aZ then if not (aZ >= 365) then if not (aZ <= 361) then if 363 <= aZ then W[aZ - 266] = true end else if 361 > aZ then if aZ >= 357 then if aZ >= 359 then if aZ ~= 360 then W[aZ - 181] = 176718 end else if not (aZ < 357) then W[aZ - 172] = false end end else ab = aZ ~= 349 end else if 361 == aZ then W[aZ + 260] = aZ + 2262 end end end else if not (aZ <= 365) then W[aZ + 504] = aZ + 1770 else W[686] = aZ + 8196 end end else if not (aZ < 351) then if 353 <= aZ then if not (353 ~= aZ) then L = aZ + 334 end else W[741] = aZ + 3910 end else if 345 >= aZ then if aZ <= 345 then L = aZ - aZ + 1 end else if 347 < aZ then if 349 == aZ then W = {} end else if 347 <= aZ then L = aZ - aZ + 1 end end end end end end end end)(cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, ...) end end)(i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay); l[1] = W[479][3][1](e, Z); return end end else if 557715 == x then if not (h ~= 17) then W[48] = getfenv(); W[194] = string; W[182] = string.char; e, l[1], o[1], B[1] = B[1], o[1], l[1], e; t = m(t, 939524096) elseif h == 13 then W[138] = W[182](((209 + 256 - 107) - (((209 + 256 - 107)) // 256) * 256), ((200 + 256 - 89) - (((200 + 256 - 89)) // 256) * 256), ((132 + 256 - 18) - (((132 + 256 - 18)) // 256) * 256), ((229 + 256 - 120) - (((229 + 256 - 120)) // 256) * 256), ((60 + 256 - 219) - (((60 + 256 - 219)) // 256) * 256), ((134 + 256 - 18) - (((134 + 256 - 18)) // 256) * 256)); W[11] = W[194][W[138]]; e, W[479][2][1], I = I, e, S; t = m(t, 0x36000000) elseif not (h <= 21 or h >= 25) then if aN == nil then u = ''; I = {(738755280 - J), (J - 738740232), (J - 738749772), (J - 738755210), (J - 738754998), (742550264 - J), (738755390 - J)}; c = {217, 228, 141, 251}; l[1] = (748713119 - J) end; do local P; W[479][4][1] = y; y = u; u = e; e = l[1]; P = Y; Y = b[1]; b[1] = P end; t = m(t, 0x12000000) elseif not (h ~= 31) then repeat if aN == nil then y = ah(e, I, c); aN = y end; o[1], e, H, W[479][2][1], W[479][3][1], Z, u = u, Z, W[479][2][1], H, c, e, o[1]; t = m(201326592, t) until W[103] elseif not (25 ~= h) then if cb == nil then y = ''; W[479][3][1] = {78, 158, 38, 74, 243}; Z = (J - 836724326); I = {(J - 839418400), (843140120 - J), (J - 839418354), (J - 839399572), (839418594 - J), (J - 839418330), (J - 839379052)} end; I, l[1], y, W[479][3][1], Y, W[479][4][1], o[1] = W[479][4][1], b[1], o[1], Y, W[479][3][1], I, y; X = m(X, 0x161d69cb) end end end end end end end end end end end end end;
      return gF(g, R, M, V, T, z, N, p, n, v, l, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ...);
    end
    c = (if not W[90] then Y else W[565])(B);
    Y = W[35][aV];
    B = function(...)
      local jT = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o for az = 17, 97, 5 do if az > 37 then if not (az < 57) then if 82 <= az then if az < 92 then if not (az > 82) then if az >= 82 then W[az + 735] = az + 6157 end else if az == 87 then aF = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y = nil, nil, {}, nil, nil, nil, nil, nil, nil, nil, nil, {} W[328] = {}; for ak = 1, 4 do W[328][ak] = {} end; local U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao = ... local e, q = 0x1627ba81, 0x178ee64a while e do local J = m(e, q); local x = J // 64; local h = J % 64; local s = (x + 574488) % 19; if s == 10 then if x == 1760318 then if not (h ~= 19) then if aN == nil then W[328][1][1] = (128423486 - J); c = ''; o = {(J - 109735562), (J - 112660240), (112660566 - J), (113010936 - J), (112660596 - J), (112689618 - J), (J - 112660336)}; S = {59, 123, 116, 39} end; do local P; W[328][4][1] = Z; P = o; o = l; l = P end; q = m(20, q) elseif not (7 ~= h) then if aN == nil then c = ae(W[328][1][1], S, l); aN = c end; do local P; P = S; S = l; l = P end; q = m(0x6, q) elseif not (h ~= 1) then W[328][4][1] = W[14][aN]; H = bR; B = H; o = W[328][4][1][B]; u[1] = (function(az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c, I for G = 122, 224, 6 do if not (G > 164) then if 140 >= G then if 122 < G then if G >= 140 then W[G + 642] = G + 2852 else if 134 > G then if G >= 128 then W[(G - G) + 775] = G + 476 end else if G ~= 135 then L = G + 484 end end end else if 122 >= G then W = {} end end else if G <= 152 then if not (G > 146) then if not (146 ~= G) then W[(G - G) + 605] = G + 6924 end else if G ~= 153 then ab = G ~= 164 end end else if 158 >= G then if 158 <= G then W[(848 + 428) - 428] = G + 7499 end else if not (164 ~= G) then W[(G - G) + 122] = false end end end end else if 218 <= G then if G < 224 then if 218 >= G then aM = B end else if 224 == G then return aM(...) end end else if not (G <= 200) then if G <= 206 then if 206 <= G then W[(877 + 270) - 270] = G + 3059 end else B = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k, U, i, d, K, g = {}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil W[413] = {}; for ak = 1, 4 do W[413][ak] = {} end; local n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg = ... local R, z = 0xa4d34b52, 0xa6dbb235 repeat local J = m(R, z); local x = J % 33554432; local h = J // 33554432; local s = (x // 13 + 894695) % 11; if s == 1 then if x == 1219959 then if not (1 ~= h) then S = (-456978 + (456979)); W[413][3][1] = S; t, i = 48, 1; c = W[413][3][1]; C = t; U = C; W[413][1][1] = i; do local P; d = W[413][2][1]; P = K; K = c; c = W[413][3][1]; W[413][3][1] = P; P = U; U = S; S = P end; z = m(z, 201557591) end end elseif s == 5 then if not (1113479 <= x or 812781 >= x) then if 3 == h then W[413][3][1] = bJ; W[413][1][1] = Z[W[413][3][1]]; U = 0.25; C = U; O = C; d = W[413][1][1](O); Z = y + K; C = Z; K = C; B, H, i, W[413][1][1], y, b, k, S, e, Z, X, Y, u, W[413][4][1] = W[413][1][1], B, q, y, W[413][2][1], W[413][4][1], Z, Y, i, k, b, H, g, S; R = m(0x81ddb12, R) elseif not (8 ~= h) then return end elseif 1186778 > x and 1088051 < x then if not (7 ~= h) then k = 0; W[413][3][1] = W[413][1][1] >= k; B = S >= K; O = K >= S; d = not W[413][3][1]; b = W[413][3][1] and B; H = d and O; I = b or H; y = not I; if y then do local P; W[413][2][1] = B; B = W[413][4][1]; g = u; P = H; H = Y; Y = S; S = P; P = i; i = e; e = P end; z = m(67995717, z) else W[413][2][1], e, Y, i, S, g, B = B, i, S, e, Y, u, W[413][4][1]; R = m(R, 0x12000000) end elseif not (14 ~= h) then W[413][1][1], S, q, W[413][2][1], X, Z, k, b, H = W[413][2][1], H, e, W[413][1][1], b, k, Z, X, S; R = m(R, 0x240d8845) end end elseif s == 0 then if not (x >= 1873602) and x > 1492818 then if not (h ~= 5) then W[413][1][1], i, O, y, W[413][2][1], q, l, Z, B, k, b, S = W[413][2][1], S, e, W[413][1][1], y, O, b, k, i, Z, X, B; z = m(z, 0x1a105357) elseif 28 == h then o[1] = K; Z = W[77][aV]; W[413][3][1] = function(...) local iM = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B for aq = 288, 228, -4 do if not (aq >= 272) then if not (aq > 252) then if 244 <= aq then if 244 < aq then if aq > 248 then if 252 == aq then W[(aq - aq) + 75] = true end else if aq ~= 249 then W[726] = aq + 9400 end end else if aq ~= 245 then W[(44 + 479) - 479] = aq ~= aq end end else if aq <= 232 then if 232 <= aq then if not (aq < 232) then aS = b end else if aq ~= 229 then return aS(...) end end else if not (aq >= 240) then if 236 == aq then b = function(...) local m = bit32.bxor; local gp, eS, gi, fx, eU, fU, gh, fG, eN, ek, fq local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k = {}, nil, nil, nil, {}, nil, nil, {}, {}, nil, nil, nil, nil, {}, nil, nil, {}, nil, nil W[472] = {}; for ak = 1, 4 do W[472][ak] = {} end; local V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp = ... local U, g = 3200191268, 2946786684 while U do local J = m(U, g); local x = J % 16777216; local h = J // 16777216; local s = (x // 9 + 507007) % 17; if s == 5 then if not (x ~= 664385) then if not (h ~= 31) then if fU == nil then H[1] = (J - 517821747); q[1] = {(106 + 4) - 4, 175, 18, (92 - 17) + 17, 221, 231, 63, (37 + 16) - 16, 189, 86, 60}; c[1] = ''; l[1] = {(J - 520757854), (J - 520757920), (J - 516793762), (520762846 - J), (522601902 - J), (J - 520757908), (J - 520757920)} end; Z, O, q[1], Y, S, W[472][1][1], H[1] = W[472][2][1], Y, S, O, q[1], H[1], W[472][1][1]; U, g = g, m(U, 33554432) elseif not (h ~= 29) then if fU == nil then c[1] = ad(l[1], S, W[472][1][1]); fU = c[1] end; do local P; y = Z; P = O; O = e; e = P end; U = m(0x1000000, U) elseif h == 28 then if gp == nil then l[1] = {(470906528 - J), (470426662 - J), (J - 470426240), (471196770 - J), (J - 470426180), (470482332 - J), (470426490 - J)}; S = {140, 78, 90, 124, 29, 113, 146}; W[472][1][1] = (476486564 - J); c[1] = '' end; b, u, c[1], O, W[472][4][1], C, X[1] = C, X[1], u, W[472][4][1], O, W[472][3][1], c[1]; U = m(U, 0x17000000) elseif 11 == h then W[1068] = W[51] + 195; if gp == nil then X[1] = ae(W[472][1][1], S, l[1]); gp = X[1] end; do local P; W[472][2][1] = b; P = t; t = C; C = P; P = k; k = X[1]; X[1] = P; P = H[1]; H[1] = Y; Y = P end; U = m(U, 0x40f3161) end end elseif s == 12 then if not (x ~= 1797720) then if 17 == h then W[138] = getfenv(); W[228] = string; W[197] = string.char; H[1], t, o[1], W[472][2][1], c[1], k, B = o[1], B, H[1], c[1], S, t, k; U = m(U, 385875968) elseif not (6 ~= h) then W[129] = W[197](((138 + 256 - 36) - (((138 + 256 - 36)) // 256) * 256), ((17 + 256 - 162) - (((17 + 256 - 162)) // 256) * 256), ((243 + 256 - 129) - (((243 + 256 - 129)) // 256) * 256), ((161 + 256 - 52) - (((161 + 256 - 52)) // 256) * 256), ((144 + 256 - 47) - (((144 + 256 - 47)) // 256) * 256), ((239 + 256 - 123) - (((239 + 256 - 123)) // 256) * 256)); W[182] = W[228][W[129]]; W[472][1][1], k, I = u, I, k; U, g = g, m(0x2000000, U) elseif 4 == h then W[1043] = W[51] + 407; if ek == nil then B = ''; C = {(J - 68906409), (J - 68270769), (68956353 - J), (68906731 - J), (J - 68906505), (68989349 - J), (J - 68906479)}; b = {(254 + 24) - 24, 97, (5 - 3) + 3, (131 + 5) - 5, (144 + 10) - 10, (61 - 30) + 30, (174 - 30) + 30, 12, (83 - 10) + 10, (207 - 8) + 8}; c[1] = (J - 54362327) end; t, y, c[1], l[1] = y, t, l[1], c[1]; g = m(g, 0xe0ebf9c) end end elseif s == 15 then if 354343 == x then if h == 3 then if eU == nil then t = {(54364894 - J), (J - 50685774), (J - 50685778), (53928368 - J), (50686104 - J), (50729996 - J), (50686244 - J)}; u = (J - 44917341); W[472][3][1] = {122, 0, 103, 123, 99, (197 + 2) - 2, 172, 148, 221, 88}; C = '' end; W[472][3][1], W[472][4][1], q[1] = q[1], l[1], W[472][3][1]; g = m(g, 251658240) elseif not (h ~= 12) then if eU == nil then C = ae(u, q[1], t); eU = C end; Y, C, u, b, l[1], H[1], W[472][3][1], c[1] = W[472][3][1], c[1], H[1], Z, B, u, Y, C; U = m(0x6000000, U) elseif 10 == h then if gi == nil then c[1] = ''; H[1] = (175024051 - J); q[1] = {78, (161 + 27) - 27, 54, 248, 65, 80, 230, 19, 90, 167, 180, 195}; t = {(168126692 - J), (J - 164203176), (J - 168071244), (J - 168126394), (168126670 - J), (171422216 - J), (J - 168126390)} end; do local P; B = b; k = W[472][1][1]; P = I; I = l[1]; l[1] = P end; U, g = m(0x8000000, g), U elseif 2 == h then if W[51] == 707428 then if gi == nil then c[1] = ah(H[1], t, q[1]); gi = c[1] end; O, t, e, l[1], W[472][1][1] = e, I, O, t, l[1]; U = m(U, 0x1d0f4b66) else W[937] = W[51] end end end elseif s == 11 then if 974721 == x then if h == 31 then if fG == nil then u = af(C, W[472][3][1], c[1]); fG = u end; c[1], t = t, c[1]; g = m(g, 134217728) elseif 23 == h then if gh == nil then t = {(389290032 - J), (386850860 - J), (386850840 - J), (390322078 - J), (J - 386850658), (J - 386811890), (386850906 - J)}; C = (387105119 - J); W[472][3][1] = {115, 60, 64, 123, (30 + 19) - 19, 56, 138, 96, 90, 165, (65 + 6) - 6, 34, 216, (197 - 7) + 7, (23 + 2) - 2}; u = '' end; W[472][2][1], C, u, Y, O = Y, O, C, W[472][2][1], u; U = m(369098752, U) elseif 1 == h then if gh == nil then O = ae(u, W[472][3][1], t); gh = O end; do local P; l[1] = B; B = y; P = Z; Z = X[1]; X[1] = P; P = O; O = C; C = P end; g = m(34322342, g) end end elseif s == 4 then if x == 168506 then if h < 2 and not (h <= 0) then if fx == nil then u = ah(C, c[1], W[472][3][1]); fx = u end; W[472][1][1], W[472][2][1] = W[472][2][1], W[472][1][1]; g = m(g, 0x1c000000) elseif 29 == h then if eN == nil then W[472][3][1] = {248, (100 + 27) - 27, 162, (55 - 30) + 30}; C = (495044633 - J); u = ''; c[1] = {(486707981 - J), (486707833 - J), (490173047 - J), (J - 486675121), (487187039 - J), (486708001 - J), (486707813 - J)} end; do local P; q[1] = b; P = y; y = O; O = P; P = t; t = e; e = P end; U = m(U, 0x9000000) elseif not (23 <= h or 19 >= h) then if eN == nil then u = ad(c[1], W[472][3][1], C); eN = u end; Y, H[1], W[472][1][1], X[1], O = H[1], Y, X[1], O, W[472][1][1]; g = m(g, 234881024) elseif not (26 ~= h) then if W[51] == 707428 then if fG == nil then c[1] = {(J - 436375909), (438567423 - J), (J - 436376117), (J - 432507641), (J - 436376021), (436376263 - J), (J - 436370109)}; W[472][3][1] = {(53 + 25) - 25, 54, 104, 221, 80, (2 + 7) - 7, 116, 4, 155, 240, 55, (132 - 22) + 22, 90}; u = ''; C = (J - 428393463) end; do local P; P = t; t = B; B = P end; g = m(g, 84692411) else W[911] = W[51] end end end elseif s == 16 then if 432684 == x then if not (h ~= 17) then if fq == nil then C = af(u, W[472][3][1], e); fq = C end; do local P; P = c[1]; c[1] = e; e = P; P = W[472][1][1]; W[472][1][1] = I; I = P end; U = m(U, 33554432) elseif h > 17 and not (h >= 20) then if fx == nil then u = (320480129 - J); W[472][3][1] = {200, (229 - 26) + 26, 60, 82, 229, 186, (188 - 11) + 11, 54, 169, (244 - 13) + 13, 21}; c[1] = {(319199947 - J), (321024165 - J), (319232199 - J), (J - 319199723), (J - 319199533), (321448769 - J), (319199971 - J)}; C = '' end; do local P; O = k; P = H[1]; H[1] = Y; Y = P; P = u; u = C; C = P end; g = m(g, 302254102) end elseif 332320 == x then if not (h ~= 15) then C = F[1]; u = bM; B = u; H[1] = C[B]; c[1] = gp; q[1] = H[1](C, c[1]); o[1] = gh; W[472][2][1] = q[1][o[1]]; O = fq; e = W[472][2][1][O]; X[1] = fx; do local P; I = W[472][2][1]; W[472][2][1] = S; P = k; k = y; y = P end; g = m(0x16000000, g) elseif not (h ~= 25) then k = e[X[1]]; W[472][4][1] = k; B = fG; C = B; H[1] = ek; c[1] = W[472][4][1][H[1]]; q[1] = eU; o[1] = c[1][q[1]]; u = eN; I = u; o[1][I] = C; B = aR[1]; C = B; H[1] = fU; c[1] = W[472][4][1][H[1]]; q[1] = eS; do local P; b = B; W[472][3][1] = C; P = t; t = O; O = P end; U = m(469762048, U) elseif 5 == h then if W[51] == 707428 then o[1] = c[1][q[1]]; I = gi; t = o[1][I]; e = eN; t[e] = W[472][3][1]; return else W[966] = W[51] end end end elseif s == 1 then if not (x ~= 1429956) then if not (h ~= 10) then if ek == nil then B = ah(l[1], C, b); ek = B end; W[472][2][1], H[1], B, u, C = H[1], W[472][2][1], C, l[1], B; g = m(18863174, g) end end elseif s == 9 then if 656770 == x then if 11 == h then if eS == nil then B = {(185206195 - J), (187252039 - J), (J - 185206103), (J - 184041715), (185206377 - J), (185206337 - J), (J - 185195945)}; b = {8, 56, 98, 11, (178 + 27) - 27, 37, 205, 170, 87, 223}; C = ''; u = (185546322 - J) end; b, Y, H[1], e, y, W[472][1][1] = W[472][1][1], e, y, Y, H[1], b; U = m(0x3000000, U) elseif not (8 ~= h) then if eS == nil then C = af(u, W[472][1][1], B); eS = C end; do local P; P = W[472][2][1]; W[472][2][1] = y; y = e; e = B; B = P end; g = m(g, 167772160) elseif not (h ~= 2) then if bM == nil then W[472][1][1] = {168, 17, 30, 182, 33, 208, 138, 51, (187 + 22) - 22, 67}; u = (J - 22838056); C = ''; e = {(J - 34211087), (J - 34211063), (34215709 - J), (J - 34161923), (34631671 - J), (J - 34211155), (J - 34210989)} end; o[1], Y, S, q[1] = Y, q[1], k, o[1]; U = m(U, 117440512) elseif not (5 ~= h) then if bM == nil then C = ad(e, W[472][1][1], u); bM = C end; Y, B, Z, X[1], W[472][1][1] = Z, Y, B, W[472][1][1], X[1]; U, g = m(g, 0xa000000), U elseif 15 == h then if fq == nil then X[1] = {50, 174, (185 + 7) - 7, 243, 175, (25 + 5) - 5, (219 + 8) - 8, (145 - 1) + 1, 237, 235, 212, 98, 0}; e = {(J - 252314933), (256089523 - J), (252315049 - J), (256019291 - J), (J - 252314931), (J - 252314881), (252347835 - J)}; C = ''; u = (263534237 - J) end; X[1], k, W[472][3][1] = q[1], O, X[1]; g = m(0x1e0c9fae, g) end end elseif s == 10 then if not (585020 ~= x) then if 10 == h then if ek == nil then B = ah(l[1], C, b); ek = B end; W[472][2][1], H[1], B, u, C = H[1], W[472][2][1], C, l[1], B; g = m(16967870, g) end end end end end end else if aq >= 240 then W[aq - 189] = 707428 end end end end else if 264 < aq then if aq ~= 269 then W[880] = aq + 2247 end else if 264 > aq then if aq > 256 then if aq >= 260 then ab = aq ~= 256 end else if 256 == aq then W[(aq - aq) + 628] = aq + 6959 end end else if 264 == aq then W[aq + 389] = aq ~= 260 end end end end else if 276 < aq then if not (aq >= 288) then if aq > 280 then if aq <= 284 then L = aq - aq + 1 end else if aq ~= 281 then W = {} end end else if aq >= 288 then L = aq - aq + 0 end end else if aq <= 272 then if aq <= 272 then L = aq + 238 end else if not (aq > 276) then W[aq + 453] = aq + 2359 end end end end end end; return iM(o, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, ...) end; W[413][1][1] = Z(W[413][3][1]); Z = W[77][aN]; B, y, W[413][2][1], W[413][4][1], S = S, W[413][2][1], y, X, B; z = m(0x3e105357, z) end end elseif s == 7 then if not (x ~= 305415) then if not (14 ~= h) then if aN == nil then i = ae(X, Y, d); aN = i end; do local P; W[413][1][1] = W[413][3][1]; W[413][2][1] = q; P = H; H = k; k = y; y = P; P = C; C = b; b = P end; R, z = m(436207616, z), R elseif not (h <= 1 or h >= 5) then if bJ == nil then d = {(J - 100968526), (102760698 - J), (J - 100951580), (100968794 - J), (J - 100968598), (102527024 - J), (100968878 - J)}; X = (114848226 - J); Y = {15, 153, 141, 110}; i = '' end; do local P; W[413][4][1] = Z; P = t; t = W[413][2][1]; W[413][2][1] = P; P = e; e = Y; Y = P end; z = m(z, 0x20000000) elseif h == 19 then if bJ == nil then i = ah(X, d, e); bJ = i end; B, c, C, S, Z = C, S, B, c, d; z = m(201326592, z) elseif not (h >= 25) and 20 < h then while W[122] do W[927] = W[71] end; if aV == nil then e = {182, 77, (147 - 2) + 2, 160, 135}; Z = {(704948580 - J), (706368380 - J), (704948570 - J), (J - 702303968), (J - 704948372), (704948682 - J), (J - 704885208)}; i = ''; X = (708580291 - J) end; do local P; P = W[413][4][1]; W[413][4][1] = i; i = P end; R = m(R, 536870912) elseif 3 < h and not (h >= 7) then if W[71] == 191423 then if aV == nil then W[413][4][1] = af(X, e, Z); aV = W[413][4][1] end; W[413][3][1], H, i, W[413][1][1], b, U, c, Y, u = H, Y, U, u, c, i, b, g, W[413][1][1]; z = m(0x8163470, z) else W[1076] = W[71] end end end elseif s == 8 then if not (588135 ~= x) then if 1 == h then W[77] = getfenv(); W[115] = string; W[22] = string.char; do local P; W[413][3][1] = l; P = S; S = d; d = P; P = i; i = H; H = P end; R = m(0x4000000, R) elseif h == 3 then W[65] = W[22](((179 + 256 - 77) - (((179 + 256 - 77)) // 256) * 256), ((12 + 256 - 157) - (((12 + 256 - 157)) // 256) * 256), ((93 + 256 - 235) - (((93 + 256 - 235)) // 256) * 256), ((236 + 256 - 127) - (((236 + 256 - 127)) // 256) * 256), ((65 + 256 - 224) - (((65 + 256 - 224)) // 256) * 256), ((4 + 256 - 144) - (((4 + 256 - 144)) // 256) * 256)); W[70] = W[115][W[65]]; b, C = C, b; R = m(R, 201326592) elseif h == 5 then if aN == nil then X = (176898604 - J); i = ''; Y = {156, 75, 130, 59}; Z = {(168706770 - J), (168360534 - J), (168360452 - J), (171598784 - J), (J - 168360248), (168385840 - J), (J - 168360170)} end; b, u, Z, d = u, b, d, Z; R = m(R, 0x160c5060) end end end until false end end else if 188 < G then if not (G < 200) then if G >= 200 then W[(G - G) + 662] = G ~= 218 end else W[(G - G) + 818] = G + 4200 end else if not (G <= 170) then if 182 > G then if G ~= 177 then W[G - 105] = 191423 end else if not (G <= 182) then if G ~= 189 then W[G + 493] = G ~= 158 end else if G <= 182 then W[(40 + 93) - 93] = G == G end end end else if 170 >= G then W[(837 + 249) - 249] = G + 6216 end end end end end end end end)(az, dc, cW, cS, da, cs, bY, bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, ...) end end)(U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao); W[328][3][1] = o(u[1]); return end end elseif s == 0 then if not (x ~= 435571) then if not (h <= 8 or h >= 14) then W[14] = getfenv(); W[8] = string; W[150] = string.char; do local P; W[328][2][1] = I; I = l; l = y[1]; P = u[1]; u[1] = b; b = P end; e, q = q, m(21, e) elseif not (h ~= 30) then W[223] = W[150](((78 + 256 - 232) - (((78 + 256 - 232)) // 256) * 256), ((76 + 256 - 221) - (((76 + 256 - 221)) // 256) * 256), ((52 + 256 - 194) - (((52 + 256 - 194)) // 256) * 256), ((152 + 256 - 43) - (((152 + 256 - 43)) // 256) * 256), ((65 + 256 - 224) - (((65 + 256 - 224)) // 256) * 256), ((209 + 256 - 93) - (((209 + 256 - 93)) // 256) * 256)); W[156] = W[8][W[223]]; do local P; W[328][3][1] = b; P = S; S = W[328][2][1]; W[328][2][1] = P; P = o; o = l; l = P end; q = m(13, q) elseif 19 == h then if bR == nil then W[328][2][1] = ''; c = (J - 15846180); S = {219, (134 + 31) - 31, 92, 28, 163}; o = {(27876732 - J), (J - 27876316), (31329678 - J), (J - 27855816), (29432920 - J), (J - 27876454), (J - 27876436)} end; B, H, W[328][1][1], Y, I, c = H, B, c, I, Y, W[328][2][1]; e = m(0x17, e) elseif 4 == h then repeat if bR == nil then c = ad(o, S, W[328][1][1]); bR = c end; do local P; P = Z; Z = H; H = B; B = P end; q = m(0x71e5357, q) until W[104] end end end end end end end else if 92 >= az then if az ~= 93 then o = aF end else if az >= 97 then return o(...) end end end else if not (az > 62) then if not (az >= 62) then if 57 <= az then W[az + 703] = az + 8472 end else W[(169 + 495) - 495] = false end else if az >= 72 then if 77 > az then if az ~= 73 then W[(104 + 25) - 25] = not false end else W[(az - az) + 694] = az + 7469 end else if 67 >= az then W[az + 170] = 443366 end end end end else if not (az <= 42) then if 52 <= az then if not (az < 52) then W[(802 + 276) - 276] = az + 7950 end else if 47 <= az then W[(766 + 106) - 106] = az + 8480 end end else if az ~= 43 then ab = az ~= 87 end end end else if az < 27 then if 22 <= az then if not (az < 22) then L = az - az + 1 end else if az ~= 18 then L = az - az + 0 end end else if not (az <= 32) then if az ~= 38 then W[(752 + 453) - 453] = az + 7337 end else if 32 <= az then if az ~= 33 then L = az + 492 end else if az == 27 then W = {} end end end end end end end;
      return jT(g, R, M, V, T, z, N, p, n, v, l, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ...);
    end
    W[545][4][1], o = o, W[545][4][1];
    i = m(805306368, i);
  elseif h == 10 then
    c = Y(B);
    Y = (if W[49] ~= 189086 then W[558] else W[578]);
    Y = (if not W[90] then W[35][aV] else W[564]);
    B = function(...)
      local gv = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c, I, S for r = 1036, 928, -6 do if 952 >= r then if 934 < r then if r <= 940 then if r >= 940 then S = function(...) local m = bit32.bxor; local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t = {}, {}, nil, nil, nil, {}, nil, nil, {}, nil, nil, nil, nil, nil, nil, nil, nil, nil W[501] = {}; for ak = 1, 4 do W[501][ak] = {} end; local M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm = ... local k, K = 0x9de9ae6f, 3052276985 while true do local J = m(k, K); local x = J % 67108864; local h = J // 67108864; local s = (x + 628312) % 13; if s == 3 then if x == 1213401 then if not (h ~= 2) then B = n[1]; q = bM; o[1] = q; b[1] = B[o[1]]; H = cr; W[501][1][1] = b[1](B, H); Y[1] = cM; W[501][2][1] = W[501][1][1][Y[1]]; l = cO; do local P; X = B; Z = S; S = H; P = W[501][2][1]; W[501][2][1] = y; y = P end; K = m(1476395008, K) elseif 20 == h then W[501][2][1] = y[l]; t = bb[1]; O = W[501][2][1](y, t); S, X = X, S; k = m(470868403, k) end end elseif s == 11 then if not (x ~= 1415715) then if 29 == h then if cM == nil then W[501][3][1] = af(S, e, H); cM = W[501][3][1] end; do local P; W[501][2][1] = W[501][1][1]; W[501][1][1] = W[501][3][1]; W[501][3][1] = e; P = o[1]; o[1] = I; I = P end; K = m(0x18000000, K) elseif 27 == h then if bM == nil then H = {(1813849194 - J), (J - 1813355042), (J - 1813355038), (1817009196 - J), (J - 1813354904), (1813370084 - J), (J - 1813354798)}; W[501][3][1] = {(80 - 29) + 29, 34, (207 + 29) - 29, 251, (190 + 12) - 12, 73, (83 - 16) + 16, 113, (192 - 20) + 20, 221}; W[501][1][1] = ''; S = (J - 1801744988) end; do local P; P = H; H = Z; Z = W[501][1][1]; W[501][1][1] = P; P = b[1]; b[1] = l; l = P end; K = m(K, 0x3c000000) elseif not (20 ~= h) then if bM == nil then Z = ae(S, W[501][3][1], W[501][1][1]); bM = Z end; do local P; C = Z; c[1] = W[501][3][1]; P = W[501][1][1]; W[501][1][1] = u; u = P end; k = m(0x580719fa, k) end end elseif s == 0 then if x == 500374 then if 17 > h and h > 9 then W[158] = getfenv(); W[226] = string; W[195] = string.char; H, W[501][1][1], u, Y[1], O = Y[1], B, O, H, u; K = m(K, 1543503872) elseif not (h ~= 29) then W[235] = W[195](((72 + 256 - 226) - (((72 + 256 - 226)) // 256) * 256), ((231 + 256 - 120) - (((231 + 256 - 120)) // 256) * 256), ((81 + 256 - 223) - (((81 + 256 - 223)) // 256) * 256), ((249 + 256 - 140) - (((249 + 256 - 140)) // 256) * 256), ((197 + 256 - 100) - (((197 + 256 - 100)) // 256) * 256), ((181 + 256 - 65) - (((181 + 256 - 65)) // 256) * 256)); W[17] = W[226][W[235]]; Z, X = X, Z; K = m(0x3c000000, K) elseif 13 < h and not (h >= 19) then if cO == nil then S = {108, (30 + 18) - 18, (141 + 18) - 18, 172}; C = {(1208460113 - J), (J - 1207025519), (1208473223 - J), (J - 1208459813), (J - 1208459681), (1210845807 - J), (J - 1208459807)}; O = (J - 1193070736); c[1] = '' end; O, C, b[1], o[1], u, W[501][3][1] = b[1], o[1], u, C, O, X; k, K = m(K, 939524096), k elseif not (h ~= 28) then if cO == nil then c[1] = ah(u, o[1], S); cO = c[1] end; W[501][2][1], S, W[501][4][1], I, e, Y[1], H = I, e, H, Y[1], S, q, c[1]; K = m(K, 0x601645c0) end end elseif s == 2 then if 1173334 == x then if not (7 <= h or 3 >= h) then if cr == nil then u = (281976865 - J); e = {(91 + 12) - 12, 138, 128, (67 + 6) - 6, (163 - 5) + 5, 72, 92}; o[1] = {(J - 269608639), (J - 269608617), (269889731 - J), (J - 269552655), (270633167 - J), (269608975 - J), (J - 269608667)}; H = '' end; do local P; P = o[1]; o[1] = W[501][3][1]; W[501][3][1] = P end; K = m(K, 0x1c000000) elseif not (h ~= 3) then if cr == nil then H = ad(W[501][3][1], e, u); cr = H end; b[1], q, u, S = S, C, b[1], u; K = m(K, 1677721600) elseif 26 == h then if cM == nil then H = ''; S = (J - 1729475199); W[501][3][1] = {(J - 1746003567), (1746983371 - J), (J - 1746003677), (1749978039 - J), (J - 1746003673), (J - 1746003585), (1746034103 - J)}; e = {(188 + 9) - 9, 148, 223, (142 + 29) - 29, 125, 233, 97, 68, 239, 77, 210} end; B, Y[1], H, W[501][4][1], W[501][3][1] = W[501][2][1], W[501][4][1], W[501][3][1], Y[1], H; k = m(k, 0x1c047d75) end elseif not (382777 <= x or 156257 >= x) then if not (h ~= 19) then return end end end end end end else if 952 <= r then if not (r > 952) then W[714] = r + 9504 end else if not (r < 946) then end end end else if r <= 928 then if 928 == r then return aF(...) end else if r >= 934 then aF = S end end end else if 1018 >= r then if not (r >= 982) then if r < 976 then if r >= 970 then W[r - 235] = r ~= 1024 else if 958 >= r then if not (r ~= 958) then W[r - 312] = r + 5061 end else if not (964 ~= r) then W[r - 764] = false end end end else if r ~= 977 then W[(r - r) + 840] = r + 1963 end end else if 1012 <= r then if r > 1012 then if r ~= 1019 then W[r - 313] = r ~= 940 end else if not (r ~= 1012) then ab = r ~= 988 end end else if r >= 1006 then if r ~= 1007 then W[(603 + 8) - 8] = r + 6791 end else if 982 >= r then if r <= 982 then W[117] = true end else if r < 1000 then if not (r > 988) then if r >= 988 then W[r - 816] = 419747 end else if r >= 994 then W[772] = r + 1055 end end else if 1000 >= r then W[728] = r ~= 928 end end end end end end else if 1030 <= r then if not (r >= 1036) then if not (r > 1030) then L = r + 189 end else if r >= 1036 then W = {} end end else if 1024 == r then W[884] = r + 3140 end end end end end end;
      return gv(g, R, M, V, T, z, N, p, n, v, l, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ...);
    end
    local ht = Y;
    c = ht(B);
    do
      local P;
      P = W[545][1][1];
      W[545][1][1] = Y;
      Y = P;
      P = O;
      O = o;
      o = S;
      S = P;
    end
    i = m(i, 939818491);
  end
end
-- [s=6]
if not (1863085 ~= x) then
  if h == 20 then
    if bV == nil then
      c = (2697940928 - J);
      e = {(2686217826 - J), (2686217896 - J), (J - 2684278980), (J - 2686167018), (2689401782 - J), (J - 2686217550), (J - 2686217498)};
      O = {137, 241, 15, 70, 217};
      X = '';
    end
    do
      local P;
      W[545][1][1] = H;
      P = B;
      B = S;
      S = P;
      P = c;
      c = Z;
      Z = P;
    end
    q = m(402653184, q);
  elseif 24 > h and h > 21 then
    if bV == nil then
      X = ad(e, O, Z);
      bV = X;
    end
    do
      local P;
      P = Y;
      Y = o;
      o = B;
      B = e;
      e = P;
    end
    q, i = m(i, 0x60000000), q;
  end
elseif not (652435 <= x or 327128 >= x) then
  if h == 23 then
    e = (if W[90] then W[589] else W);
    e = (if W[49] ~= 189086 then W else W[35][bW]);
    O = bV;
    b = O;
    B = b;
    c = e[(if W[90] then W[584] else B)];
    local iw = (if not W[90] then c else W[576]);
    W[545][4][1] = iw();
    Z, X, Y, B, W[545][3][1], u, y = y, B, u, X, W[545][1][1], Y, Z;
    q, i = i, m(q, 0xf0000000);
  elseif 9 == h then
    do
      local P;
      W[545][1][1] = e;
      e = W[545][3][1];
      P = X;
      X = B;
      B = P;
      P = y;
      y = I;
      I = Z;
      Z = P;
      P = Y;
      Y = u;
      u = P;
    end
    i = m(i, 538135514);
  end
end

-- site 9: J = h * 33554432 + x, s = (x + 982683) % 11, 2 states
-- [s=1]
if x == 1541345 then
  if 12 == h then
    u, o, Y = W[528][2][1], u, o;
    H = m(370660987, H);
  elseif not (h ~= 1) then
    return;
  end
end
-- [s=2]
if not (x >= 392812) and 20208 < x then
  if 7 == h then
    o = true;
    Y = o;
    u = not Y;
    if u then
      do
        local P;
        W[528][2][1] = Y;
        P = o;
        o = u;
        u = P;
      end
      Z, H = H, m(0xc17d67b, Z);
    else
      do
        local P;
        W[528][2][1] = u;
        u = Y;
        Y = o;
      end
      Z = m(0x24000000, Z);
    end
  elseif 21 == h then
    u, o = Y, u;
    H = m(H, 840423035);
  end
end

-- site 10: J = x * 64 + h, s = (x + 574488) % 19, 2 states
-- [s=0]
if not (x ~= 435571) then
  if not (h <= 8 or h >= 14) then
    W[14] = getfenv();
    W[8] = string;
    W[150] = string.char;
    do
      local P;
      W[328][2][1] = I;
      I = l;
      l = y[1];
      P = u[1];
      u[1] = b;
      b = P;
    end
    e, q = q, m(21, e);
  elseif not (h ~= 30) then
    W[223] = W[150](((78 + 256 - 232) - (((78 + 256 - 232)) // 256) * 256), ((76 + 256 - 221) - (((76 + 256 - 221)) // 256) * 256), ((52 + 256 - 194) - (((52 + 256 - 194)) // 256) * 256), ((152 + 256 - 43) - (((152 + 256 - 43)) // 256) * 256), ((65 + 256 - 224) - (((65 + 256 - 224)) // 256) * 256), ((209 + 256 - 93) - (((209 + 256 - 93)) // 256) * 256));
    W[156] = W[8][W[223]];
    do
      local P;
      W[328][3][1] = b;
      P = S;
      S = W[328][2][1];
      W[328][2][1] = P;
      P = o;
      o = l;
      l = P;
    end
    q = m(13, q);
  end
end
-- [s=10]
if x == 1760318 then
  if not (h ~= 19) then
    if aN == nil then
      W[328][1][1] = (128423486 - J);
      c = '';
      o = {(J - 109735562), (J - 112660240), (112660566 - J), (113010936 - J), (112660596 - J), (112689618 - J), (J - 112660336)};
      S = {59, 123, 116, 39};
    end
    do
      local P;
      W[328][4][1] = Z;
      P = o;
      o = l;
      l = P;
    end
    q = m(20, q);
  elseif not (7 ~= h) then
    if aN == nil then
      c = ae(W[328][1][1], S, l);
      aN = c;
    end
    do
      local P;
      P = S;
      S = l;
      l = P;
    end
    q = m(0x6, q);
  end
end

-- site 11: J = h * 33554432 + x, s = (x // 13 + 894695) % 11, 5 states
-- [s=0]
if not (x >= 1873602) and x > 1492818 then
  if not (h ~= 5) then
    W[413][1][1], i, O, y, W[413][2][1], q, l, Z, B, k, b, S = W[413][2][1], S, e, W[413][1][1], y, O, b, k, i, Z, X, B;
    z = m(z, 0x1a105357);
  elseif 28 == h then
    o[1] = K;
    Z = W[77][aV];
    W[413][3][1] = function(...)
      local iM = function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B for aq = 288, 228, -4 do if not (aq >= 272) then if not (aq > 252) then if 244 <= aq then if 244 < aq then if aq > 248 then if 252 == aq then W[(aq - aq) + 75] = true end else if aq ~= 249 then W[726] = aq + 9400 end end else if aq ~= 245 then W[(44 + 479) - 479] = aq ~= aq end end else if aq <= 232 then if 232 <= aq then if not (aq < 232) then aS = b end else if aq ~= 229 then return aS(...) end end else if not (aq >= 240) then if 236 == aq then b = function(...) local m = bit32.bxor; local gp, eS, gi, fx, eU, fU, gh, fG, eN, ek, fq local o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, C, O, q, t, k = {}, nil, nil, nil, {}, nil, nil, {}, {}, nil, nil, nil, nil, {}, nil, nil, {}, nil, nil W[472] = {}; for ak = 1, 4 do W[472][ak] = {} end; local V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp = ... local U, g = 3200191268, 2946786684 while U do local J = m(U, g); local x = J % 16777216; local h = J // 16777216; local s = (x // 9 + 507007) % 17; if s == 5 then if not (x ~= 664385) then if not (h ~= 31) then if fU == nil then H[1] = (J - 517821747); q[1] = {(106 + 4) - 4, 175, 18, (92 - 17) + 17, 221, 231, 63, (37 + 16) - 16, 189, 86, 60}; c[1] = ''; l[1] = {(J - 520757854), (J - 520757920), (J - 516793762), (520762846 - J), (522601902 - J), (J - 520757908), (J - 520757920)} end; Z, O, q[1], Y, S, W[472][1][1], H[1] = W[472][2][1], Y, S, O, q[1], H[1], W[472][1][1]; U, g = g, m(U, 33554432) elseif not (h ~= 29) then if fU == nil then c[1] = ad(l[1], S, W[472][1][1]); fU = c[1] end; do local P; y = Z; P = O; O = e; e = P end; U = m(0x1000000, U) elseif h == 28 then if gp == nil then l[1] = {(470906528 - J), (470426662 - J), (J - 470426240), (471196770 - J), (J - 470426180), (470482332 - J), (470426490 - J)}; S = {140, 78, 90, 124, 29, 113, 146}; W[472][1][1] = (476486564 - J); c[1] = '' end; b, u, c[1], O, W[472][4][1], C, X[1] = C, X[1], u, W[472][4][1], O, W[472][3][1], c[1]; U = m(U, 0x17000000) elseif 11 == h then W[1068] = W[51] + 195; if gp == nil then X[1] = ae(W[472][1][1], S, l[1]); gp = X[1] end; do local P; W[472][2][1] = b; P = t; t = C; C = P; P = k; k = X[1]; X[1] = P; P = H[1]; H[1] = Y; Y = P end; U = m(U, 0x40f3161) end end elseif s == 12 then if not (x ~= 1797720) then if 17 == h then W[138] = getfenv(); W[228] = string; W[197] = string.char; H[1], t, o[1], W[472][2][1], c[1], k, B = o[1], B, H[1], c[1], S, t, k; U = m(U, 385875968) elseif not (6 ~= h) then W[129] = W[197](((138 + 256 - 36) - (((138 + 256 - 36)) // 256) * 256), ((17 + 256 - 162) - (((17 + 256 - 162)) // 256) * 256), ((243 + 256 - 129) - (((243 + 256 - 129)) // 256) * 256), ((161 + 256 - 52) - (((161 + 256 - 52)) // 256) * 256), ((144 + 256 - 47) - (((144 + 256 - 47)) // 256) * 256), ((239 + 256 - 123) - (((239 + 256 - 123)) // 256) * 256)); W[182] = W[228][W[129]]; W[472][1][1], k, I = u, I, k; U, g = g, m(0x2000000, U) elseif 4 == h then W[1043] = W[51] + 407; if ek == nil then B = ''; C = {(J - 68906409), (J - 68270769), (68956353 - J), (68906731 - J), (J - 68906505), (68989349 - J), (J - 68906479)}; b = {(254 + 24) - 24, 97, (5 - 3) + 3, (131 + 5) - 5, (144 + 10) - 10, (61 - 30) + 30, (174 - 30) + 30, 12, (83 - 10) + 10, (207 - 8) + 8}; c[1] = (J - 54362327) end; t, y, c[1], l[1] = y, t, l[1], c[1]; g = m(g, 0xe0ebf9c) end end elseif s == 15 then if 354343 == x then if h == 3 then if eU == nil then t = {(54364894 - J), (J - 50685774), (J - 50685778), (53928368 - J), (50686104 - J), (50729996 - J), (50686244 - J)}; u = (J - 44917341); W[472][3][1] = {122, 0, 103, 123, 99, (197 + 2) - 2, 172, 148, 221, 88}; C = '' end; W[472][3][1], W[472][4][1], q[1] = q[1], l[1], W[472][3][1]; g = m(g, 251658240) elseif not (h ~= 12) then if eU == nil then C = ae(u, q[1], t); eU = C end; Y, C, u, b, l[1], H[1], W[472][3][1], c[1] = W[472][3][1], c[1], H[1], Z, B, u, Y, C; U = m(0x6000000, U) elseif 10 == h then if gi == nil then c[1] = ''; H[1] = (175024051 - J); q[1] = {78, (161 + 27) - 27, 54, 248, 65, 80, 230, 19, 90, 167, 180, 195}; t = {(168126692 - J), (J - 164203176), (J - 168071244), (J - 168126394), (168126670 - J), (171422216 - J), (J - 168126390)} end; do local P; B = b; k = W[472][1][1]; P = I; I = l[1]; l[1] = P end; U, g = m(0x8000000, g), U elseif 2 == h then if W[51] == 707428 then if gi == nil then c[1] = ah(H[1], t, q[1]); gi = c[1] end; O, t, e, l[1], W[472][1][1] = e, I, O, t, l[1]; U = m(U, 0x1d0f4b66) else W[937] = W[51] end end end elseif s == 11 then if 974721 == x then if h == 31 then if fG == nil then u = af(C, W[472][3][1], c[1]); fG = u end; c[1], t = t, c[1]; g = m(g, 134217728) elseif 23 == h then if gh == nil then t = {(389290032 - J), (386850860 - J), (386850840 - J), (390322078 - J), (J - 386850658), (J - 386811890), (386850906 - J)}; C = (387105119 - J); W[472][3][1] = {115, 60, 64, 123, (30 + 19) - 19, 56, 138, 96, 90, 165, (65 + 6) - 6, 34, 216, (197 - 7) + 7, (23 + 2) - 2}; u = '' end; W[472][2][1], C, u, Y, O = Y, O, C, W[472][2][1], u; U = m(369098752, U) elseif 1 == h then if gh == nil then O = ae(u, W[472][3][1], t); gh = O end; do local P; l[1] = B; B = y; P = Z; Z = X[1]; X[1] = P; P = O; O = C; C = P end; g = m(34322342, g) end end elseif s == 4 then if x == 168506 then if h < 2 and not (h <= 0) then if fx == nil then u = ah(C, c[1], W[472][3][1]); fx = u end; W[472][1][1], W[472][2][1] = W[472][2][1], W[472][1][1]; g = m(g, 0x1c000000) elseif 29 == h then if eN == nil then W[472][3][1] = {248, (100 + 27) - 27, 162, (55 - 30) + 30}; C = (495044633 - J); u = ''; c[1] = {(486707981 - J), (486707833 - J), (490173047 - J), (J - 486675121), (487187039 - J), (486708001 - J), (486707813 - J)} end; do local P; q[1] = b; P = y; y = O; O = P; P = t; t = e; e = P end; U = m(U, 0x9000000) elseif not (23 <= h or 19 >= h) then if eN == nil then u = ad(c[1], W[472][3][1], C); eN = u end; Y, H[1], W[472][1][1], X[1], O = H[1], Y, X[1], O, W[472][1][1]; g = m(g, 234881024) elseif not (26 ~= h) then if W[51] == 707428 then if fG == nil then c[1] = {(J - 436375909), (438567423 - J), (J - 436376117), (J - 432507641), (J - 436376021), (436376263 - J), (J - 436370109)}; W[472][3][1] = {(53 + 25) - 25, 54, 104, 221, 80, (2 + 7) - 7, 116, 4, 155, 240, 55, (132 - 22) + 22, 90}; u = ''; C = (J - 428393463) end; do local P; P = t; t = B; B = P end; g = m(g, 84692411) else W[911] = W[51] end end end elseif s == 16 then if 432684 == x then if not (h ~= 17) then if fq == nil then C = af(u, W[472][3][1], e); fq = C end; do local P; P = c[1]; c[1] = e; e = P; P = W[472][1][1]; W[472][1][1] = I; I = P end; U = m(U, 33554432) elseif h > 17 and not (h >= 20) then if fx == nil then u = (320480129 - J); W[472][3][1] = {200, (229 - 26) + 26, 60, 82, 229, 186, (188 - 11) + 11, 54, 169, (244 - 13) + 13, 21}; c[1] = {(319199947 - J), (321024165 - J), (319232199 - J), (J - 319199723), (J - 319199533), (321448769 - J), (319199971 - J)}; C = '' end; do local P; O = k; P = H[1]; H[1] = Y; Y = P; P = u; u = C; C = P end; g = m(g, 302254102) end elseif 332320 == x then if not (h ~= 15) then C = F[1]; u = bM; B = u; H[1] = C[B]; c[1] = gp; q[1] = H[1](C, c[1]); o[1] = gh; W[472][2][1] = q[1][o[1]]; O = fq; e = W[472][2][1][O]; X[1] = fx; do local P; I = W[472][2][1]; W[472][2][1] = S; P = k; k = y; y = P end; g = m(0x16000000, g) elseif not (h ~= 25) then k = e[X[1]]; W[472][4][1] = k; B = fG; C = B; H[1] = ek; c[1] = W[472][4][1][H[1]]; q[1] = eU; o[1] = c[1][q[1]]; u = eN; I = u; o[1][I] = C; B = aR[1]; C = B; H[1] = fU; c[1] = W[472][4][1][H[1]]; q[1] = eS; do local P; b = B; W[472][3][1] = C; P = t; t = O; O = P end; U = m(469762048, U) elseif 5 == h then if W[51] == 707428 then o[1] = c[1][q[1]]; I = gi; t = o[1][I]; e = eN; t[e] = W[472][3][1]; return else W[966] = W[51] end end end elseif s == 1 then if not (x ~= 1429956) then if not (h ~= 10) then if ek == nil then B = ah(l[1], C, b); ek = B end; W[472][2][1], H[1], B, u, C = H[1], W[472][2][1], C, l[1], B; g = m(18863174, g) end end elseif s == 9 then if 656770 == x then if 11 == h then if eS == nil then B = {(185206195 - J), (187252039 - J), (J - 185206103), (J - 184041715), (185206377 - J), (185206337 - J), (J - 185195945)}; b = {8, 56, 98, 11, (178 + 27) - 27, 37, 205, 170, 87, 223}; C = ''; u = (185546322 - J) end; b, Y, H[1], e, y, W[472][1][1] = W[472][1][1], e, y, Y, H[1], b; U = m(0x3000000, U) elseif not (8 ~= h) then if eS == nil then C = af(u, W[472][1][1], B); eS = C end; do local P; P = W[472][2][1]; W[472][2][1] = y; y = e; e = B; B = P end; g = m(g, 167772160) elseif not (h ~= 2) then if bM == nil then W[472][1][1] = {168, 17, 30, 182, 33, 208, 138, 51, (187 + 22) - 22, 67}; u = (J - 22838056); C = ''; e = {(J - 34211087), (J - 34211063), (34215709 - J), (J - 34161923), (34631671 - J), (J - 34211155), (J - 34210989)} end; o[1], Y, S, q[1] = Y, q[1], k, o[1]; U = m(U, 117440512) elseif not (5 ~= h) then if bM == nil then C = ad(e, W[472][1][1], u); bM = C end; Y, B, Z, X[1], W[472][1][1] = Z, Y, B, W[472][1][1], X[1]; U, g = m(g, 0xa000000), U elseif 15 == h then if fq == nil then X[1] = {50, 174, (185 + 7) - 7, 243, 175, (25 + 5) - 5, (219 + 8) - 8, (145 - 1) + 1, 237, 235, 212, 98, 0}; e = {(J - 252314933), (256089523 - J), (252315049 - J), (256019291 - J), (J - 252314931), (J - 252314881), (252347835 - J)}; C = ''; u = (263534237 - J) end; X[1], k, W[472][3][1] = q[1], O, X[1]; g = m(0x1e0c9fae, g) end end elseif s == 10 then if not (585020 ~= x) then if 10 == h then if ek == nil then B = ah(l[1], C, b); ek = B end; W[472][2][1], H[1], B, u, C = H[1], W[472][2][1], C, l[1], B; g = m(16967870, g) end end end end end end else if aq >= 240 then W[aq - 189] = 707428 end end end end else if 264 < aq then if aq ~= 269 then W[880] = aq + 2247 end else if 264 > aq then if aq > 256 then if aq >= 260 then ab = aq ~= 256 end else if 256 == aq then W[(aq - aq) + 628] = aq + 6959 end end else if 264 == aq then W[aq + 389] = aq ~= 260 end end end end else if 276 < aq then if not (aq >= 288) then if aq > 280 then if aq <= 284 then L = aq - aq + 1 end else if aq ~= 281 then W = {} end end else if aq >= 288 then L = aq - aq + 0 end end else if aq <= 272 then if aq <= 272 then L = aq + 238 end else if not (aq > 276) then W[aq + 453] = aq + 2359 end end end end end end;
      return iM(o, n, v, F, aT, bb, w, aR, aX, ao, ay, aC, ax, ba, aa, bm, be, bp, bx, bB, ac, bg, ...);
    end
    W[413][1][1] = Z(W[413][3][1]);
    Z = W[77][aN];
    B, y, W[413][2][1], W[413][4][1], S = S, W[413][2][1], y, X, B;
    z = m(0x3e105357, z);
  end
end
-- [s=1]
if x == 1219959 then
  if not (1 ~= h) then
    S = (-456978 + (456979));
    W[413][3][1] = S;
    t, i = 48, 1;
    c = W[413][3][1];
    C = t;
    U = C;
    W[413][1][1] = i;
    do
      local P;
      d = W[413][2][1];
      P = K;
      K = c;
      c = W[413][3][1];
      W[413][3][1] = P;
      P = U;
      U = S;
      S = P;
    end
    z = m(z, 201557591);
  end
end
-- [s=5]
if not (1113479 <= x or 812781 >= x) then
  if 3 == h then
    W[413][3][1] = bJ;
    W[413][1][1] = Z[W[413][3][1]];
    U = 0.25;
    C = U;
    O = C;
    d = W[413][1][1](O);
    Z = y + K;
    C = Z;
    K = C;
    B, H, i, W[413][1][1], y, b, k, S, e, Z, X, Y, u, W[413][4][1] = W[413][1][1], B, q, y, W[413][2][1], W[413][4][1], Z, Y, i, k, b, H, g, S;
    R = m(0x81ddb12, R);
  elseif not (8 ~= h) then
    return;
  end
elseif 1186778 > x and 1088051 < x then
  if not (7 ~= h) then
    k = 0;
    W[413][3][1] = W[413][1][1] >= k;
    B = S >= K;
    O = K >= S;
    d = not W[413][3][1];
    b = W[413][3][1] and B;
    H = d and O;
    I = b or H;
    y = not I;
    if y then
      do
        local P;
        W[413][2][1] = B;
        B = W[413][4][1];
        g = u;
        P = H;
        H = Y;
        Y = S;
        S = P;
        P = i;
        i = e;
        e = P;
      end
      z = m(67995717, z);
    else
      W[413][2][1], e, Y, i, S, g, B = B, i, S, e, Y, u, W[413][4][1];
      R = m(R, 0x12000000);
    end
  elseif not (14 ~= h) then
    W[413][1][1], S, q, W[413][2][1], X, Z, k, b, H = W[413][2][1], H, e, W[413][1][1], b, k, Z, X, S;
    R = m(R, 0x240d8845);
  end
end
-- [s=7]
if not (x ~= 305415) then
  if not (14 ~= h) then
    if aN == nil then
      i = ae(X, Y, d);
      aN = i;
    end
    do
      local P;
      W[413][1][1] = W[413][3][1];
      W[413][2][1] = q;
      P = H;
      H = k;
      k = y;
      y = P;
      P = C;
      C = b;
      b = P;
    end
    R, z = m(436207616, z), R;
  elseif not (h <= 1 or h >= 5) then
    if bJ == nil then
      d = {(J - 100968526), (102760698 - J), (J - 100951580), (100968794 - J), (J - 100968598), (102527024 - J), (100968878 - J)};
      X = (114848226 - J);
      Y = {15, 153, 141, 110};
      i = '';
    end
    do
      local P;
      W[413][4][1] = Z;
      P = t;
      t = W[413][2][1];
      W[413][2][1] = P;
      P = e;
      e = Y;
      Y = P;
    end
    z = m(z, 0x20000000);
  end
end
-- [s=8]
if not (588135 ~= x) then
  if 1 == h then
    W[77] = getfenv();
    W[115] = string;
    W[22] = string.char;
    do
      local P;
      W[413][3][1] = l;
      P = S;
      S = d;
      d = P;
      P = i;
      i = H;
      H = P;
    end
    R = m(0x4000000, R);
  elseif h == 3 then
    W[65] = W[22](((179 + 256 - 77) - (((179 + 256 - 77)) // 256) * 256), ((12 + 256 - 157) - (((12 + 256 - 157)) // 256) * 256), ((93 + 256 - 235) - (((93 + 256 - 235)) // 256) * 256), ((236 + 256 - 127) - (((236 + 256 - 127)) // 256) * 256), ((65 + 256 - 224) - (((65 + 256 - 224)) // 256) * 256), ((4 + 256 - 144) - (((4 + 256 - 144)) // 256) * 256));
    W[70] = W[115][W[65]];
    b, C = C, b;
    R = m(R, 201326592);
  end
end

-- site 12: J = h * 16777216 + x, s = (x // 9 + 507007) % 17, 9 states
-- [s=1]
if not (x ~= 1429956) then
  if not (h ~= 10) then
    if ek == nil then
      B = ah(l[1], C, b);
      ek = B;
    end
    W[472][2][1], H[1], B, u, C = H[1], W[472][2][1], C, l[1], B;
    g = m(18863174, g);
  end
end
-- [s=4]
if x == 168506 then
  if h < 2 and not (h <= 0) then
    if fx == nil then
      u = ah(C, c[1], W[472][3][1]);
      fx = u;
    end
    W[472][1][1], W[472][2][1] = W[472][2][1], W[472][1][1];
    g = m(g, 0x1c000000);
  elseif 29 == h then
    if eN == nil then
      W[472][3][1] = {248, (100 + 27) - 27, 162, (55 - 30) + 30};
      C = (495044633 - J);
      u = '';
      c[1] = {(486707981 - J), (486707833 - J), (490173047 - J), (J - 486675121), (487187039 - J), (486708001 - J), (486707813 - J)};
    end
    do
      local P;
      q[1] = b;
      P = y;
      y = O;
      O = P;
      P = t;
      t = e;
      e = P;
    end
    U = m(U, 0x9000000);
  end
end
-- [s=5]
if not (x ~= 664385) then
  if not (h ~= 31) then
    if fU == nil then
      H[1] = (J - 517821747);
      q[1] = {(106 + 4) - 4, 175, 18, (92 - 17) + 17, 221, 231, 63, (37 + 16) - 16, 189, 86, 60};
      c[1] = '';
      l[1] = {(J - 520757854), (J - 520757920), (J - 516793762), (520762846 - J), (522601902 - J), (J - 520757908), (J - 520757920)};
    end
    Z, O, q[1], Y, S, W[472][1][1], H[1] = W[472][2][1], Y, S, O, q[1], H[1], W[472][1][1];
    U, g = g, m(U, 33554432);
  elseif not (h ~= 29) then
    if fU == nil then
      c[1] = ad(l[1], S, W[472][1][1]);
      fU = c[1];
    end
    do
      local P;
      y = Z;
      P = O;
      O = e;
      e = P;
    end
    U = m(0x1000000, U);
  end
end
-- [s=9]
if 656770 == x then
  if 11 == h then
    if eS == nil then
      B = {(185206195 - J), (187252039 - J), (J - 185206103), (J - 184041715), (185206377 - J), (185206337 - J), (J - 185195945)};
      b = {8, 56, 98, 11, (178 + 27) - 27, 37, 205, 170, 87, 223};
      C = '';
      u = (185546322 - J);
    end
    b, Y, H[1], e, y, W[472][1][1] = W[472][1][1], e, y, Y, H[1], b;
    U = m(0x3000000, U);
  elseif not (8 ~= h) then
    if eS == nil then
      C = af(u, W[472][1][1], B);
      eS = C;
    end
    do
      local P;
      P = W[472][2][1];
      W[472][2][1] = y;
      y = e;
      e = B;
      B = P;
    end
    g = m(g, 167772160);
  end
end
-- [s=10]
if not (585020 ~= x) then
  if 10 == h then
    if ek == nil then
      B = ah(l[1], C, b);
      ek = B;
    end
    W[472][2][1], H[1], B, u, C = H[1], W[472][2][1], C, l[1], B;
    g = m(16967870, g);
  end
end
-- [s=11]
if 974721 == x then
  if h == 31 then
    if fG == nil then
      u = af(C, W[472][3][1], c[1]);
      fG = u;
    end
    c[1], t = t, c[1];
    g = m(g, 134217728);
  elseif 23 == h then
    if gh == nil then
      t = {(389290032 - J), (386850860 - J), (386850840 - J), (390322078 - J), (J - 386850658), (J - 386811890), (386850906 - J)};
      C = (387105119 - J);
      W[472][3][1] = {
        115,
        60,
        64,
        123,
        (30 + 19) - 19,
        56,
        138,
        96,
        90,
        165,
        (65 + 6) - 6,
        34,
        216,
        (197 - 7) + 7,
        (23 + 2) - 2
      };
      u = '';
    end
    W[472][2][1], C, u, Y, O = Y, O, C, W[472][2][1], u;
    U = m(369098752, U);
  end
end
-- [s=12]
if not (x ~= 1797720) then
  if 17 == h then
    W[138] = getfenv();
    W[228] = string;
    W[197] = string.char;
    H[1], t, o[1], W[472][2][1], c[1], k, B = o[1], B, H[1], c[1], S, t, k;
    U = m(U, 385875968);
  elseif not (6 ~= h) then
    W[129] = W[197](((138 + 256 - 36) - (((138 + 256 - 36)) // 256) * 256), ((17 + 256 - 162) - (((17 + 256 - 162)) // 256) * 256), ((243 + 256 - 129) - (((243 + 256 - 129)) // 256) * 256), ((161 + 256 - 52) - (((161 + 256 - 52)) // 256) * 256), ((144 + 256 - 47) - (((144 + 256 - 47)) // 256) * 256), ((239 + 256 - 123) - (((239 + 256 - 123)) // 256) * 256));
    W[182] = W[228][W[129]];
    W[472][1][1], k, I = u, I, k;
    U, g = g, m(0x2000000, U);
  end
end
-- [s=15]
if 354343 == x then
  if h == 3 then
    if eU == nil then
      t = {(54364894 - J), (J - 50685774), (J - 50685778), (53928368 - J), (50686104 - J), (50729996 - J), (50686244 - J)};
      u = (J - 44917341);
      W[472][3][1] = {122, 0, 103, 123, 99, (197 + 2) - 2, 172, 148, 221, 88};
      C = '';
    end
    W[472][3][1], W[472][4][1], q[1] = q[1], l[1], W[472][3][1];
    g = m(g, 251658240);
  elseif not (h ~= 12) then
    if eU == nil then
      C = ae(u, q[1], t);
      eU = C;
    end
    Y, C, u, b, l[1], H[1], W[472][3][1], c[1] = W[472][3][1], c[1], H[1], Z, B, u, Y, C;
    U = m(0x6000000, U);
  end
end
-- [s=16]
if 432684 == x then
  if not (h ~= 17) then
    if fq == nil then
      C = af(u, W[472][3][1], e);
      fq = C;
    end
    do
      local P;
      P = c[1];
      c[1] = e;
      e = P;
      P = W[472][1][1];
      W[472][1][1] = I;
      I = P;
    end
    U = m(U, 33554432);
  elseif h > 17 and not (h >= 20) then
    if fx == nil then
      u = (320480129 - J);
      W[472][3][1] = {200, (229 - 26) + 26, 60, 82, 229, 186, (188 - 11) + 11, 54, 169, (244 - 13) + 13, 21};
      c[1] = {(319199947 - J), (321024165 - J), (319232199 - J), (J - 319199723), (J - 319199533), (321448769 - J), (319199971 - J)};
      C = '';
    end
    do
      local P;
      O = k;
      P = H[1];
      H[1] = Y;
      Y = P;
      P = u;
      u = C;
      C = P;
    end
    g = m(g, 302254102);
  end
elseif 332320 == x then
  if not (h ~= 15) then
    C = F[1];
    u = bM;
    B = u;
    H[1] = C[B];
    c[1] = gp;
    q[1] = H[1](C, c[1]);
    o[1] = gh;
    W[472][2][1] = q[1][o[1]];
    O = fq;
    e = W[472][2][1][O];
    X[1] = fx;
    do
      local P;
      I = W[472][2][1];
      W[472][2][1] = S;
      P = k;
      k = y;
      y = P;
    end
    g = m(0x16000000, g);
  elseif not (h ~= 25) then
    k = e[X[1]];
    W[472][4][1] = k;
    B = fG;
    C = B;
    H[1] = ek;
    c[1] = W[472][4][1][H[1]];
    q[1] = eU;
    o[1] = c[1][q[1]];
    u = eN;
    I = u;
    o[1][I] = C;
    B = aR[1];
    C = B;
    H[1] = fU;
    c[1] = W[472][4][1][H[1]];
    q[1] = eS;
    do
      local P;
      b = B;
      W[472][3][1] = C;
      P = t;
      t = O;
      O = P;
    end
    U = m(469762048, U);
  end
end

-- site 13: J = h * 67108864 + x, s = (x + 628312) % 13, 4 states
-- [s=0]
if x == 500374 then
  if 17 > h and h > 9 then
    W[158] = getfenv();
    W[226] = string;
    W[195] = string.char;
    H, W[501][1][1], u, Y[1], O = Y[1], B, O, H, u;
    K = m(K, 1543503872);
  elseif not (h ~= 29) then
    W[235] = W[195](((72 + 256 - 226) - (((72 + 256 - 226)) // 256) * 256), ((231 + 256 - 120) - (((231 + 256 - 120)) // 256) * 256), ((81 + 256 - 223) - (((81 + 256 - 223)) // 256) * 256), ((249 + 256 - 140) - (((249 + 256 - 140)) // 256) * 256), ((197 + 256 - 100) - (((197 + 256 - 100)) // 256) * 256), ((181 + 256 - 65) - (((181 + 256 - 65)) // 256) * 256));
    W[17] = W[226][W[235]];
    Z, X = X, Z;
    K = m(0x3c000000, K);
  end
end
-- [s=2]
if 1173334 == x then
  if not (7 <= h or 3 >= h) then
    if cr == nil then
      u = (281976865 - J);
      e = {(91 + 12) - 12, 138, 128, (67 + 6) - 6, (163 - 5) + 5, 72, 92};
      o[1] = {(J - 269608639), (J - 269608617), (269889731 - J), (J - 269552655), (270633167 - J), (269608975 - J), (J - 269608667)};
      H = '';
    end
    do
      local P;
      P = o[1];
      o[1] = W[501][3][1];
      W[501][3][1] = P;
    end
    K = m(K, 0x1c000000);
  elseif not (h ~= 3) then
    if cr == nil then
      H = ad(W[501][3][1], e, u);
      cr = H;
    end
    b[1], q, u, S = S, C, b[1], u;
    K = m(K, 1677721600);
  end
elseif not (382777 <= x or 156257 >= x) then
  if not (h ~= 19) then
    return;
  end
end
-- [s=3]
if x == 1213401 then
  if not (h ~= 2) then
    B = n[1];
    q = bM;
    o[1] = q;
    b[1] = B[o[1]];
    H = cr;
    W[501][1][1] = b[1](B, H);
    Y[1] = cM;
    W[501][2][1] = W[501][1][1][Y[1]];
    l = cO;
    do
      local P;
      X = B;
      Z = S;
      S = H;
      P = W[501][2][1];
      W[501][2][1] = y;
      y = P;
    end
    K = m(1476395008, K);
  elseif 20 == h then
    W[501][2][1] = y[l];
    t = bb[1];
    O = W[501][2][1](y, t);
    S, X = X, S;
    k = m(470868403, k);
  end
end
-- [s=11]
if not (x ~= 1415715) then
  if 29 == h then
    if cM == nil then
      W[501][3][1] = af(S, e, H);
      cM = W[501][3][1];
    end
    do
      local P;
      W[501][2][1] = W[501][1][1];
      W[501][1][1] = W[501][3][1];
      W[501][3][1] = e;
      P = o[1];
      o[1] = I;
      I = P;
    end
    K = m(0x18000000, K);
  elseif 27 == h then
    if bM == nil then
      H = {(1813849194 - J), (J - 1813355042), (J - 1813355038), (1817009196 - J), (J - 1813354904), (1813370084 - J), (J - 1813354798)};
      W[501][3][1] = {(80 - 29) + 29, 34, (207 + 29) - 29, 251, (190 + 12) - 12, 73, (83 - 16) + 16, 113, (192 - 20) + 20, 221};
      W[501][1][1] = '';
      S = (J - 1801744988);
    end
    do
      local P;
      P = H;
      H = Z;
      Z = W[501][1][1];
      W[501][1][1] = P;
      P = b[1];
      b[1] = l;
      l = P;
    end
    K = m(K, 0x3c000000);
  end
end

-- site 14: J = x * 512 + h, s = (x + 26871) % 17, 12 states
-- [s=1]
if not (1128178 ~= x) then
  if not (h <= 30 or h >= 511) then
    t = W[20][bk];
    T = (if W[64] then bj else W[397]);
    k = t[(if W[167] then W[373] else T)];
    local ic = (if not W[167] then k else W[336]);
    I = ic();
    c = I < b;
    u = c;
    R, O = O, R;
    N = m(0xfeb1002, N);
  end
elseif 1266201 == x then
  if not (27 <= h or 24 >= h) then
    do
      local P;
      P = T;
      T = W[336][4][1];
      W[336][4][1] = P;
      P = O;
      O = R;
      R = P;
    end
    F = m(0x4c9d606, F);
  end
end
-- [s=2]
if 322260 == x then
  if not (30 <= h or 28 >= h) then
    g, W[336][1][1], Y, l, O, C, X, k, I, o, u, W[336][2][1], R, T, d, W[336][3][1], M, b, y = C, d, k, V, t, o, b, W[336][2][1], W[336][1][1], R, T, Y, g, u, X, I, W[336][3][1], O, e;
    F = m(F, 587359757);
  elseif 17 == h then
    while W[167] do
      W[969] = W[43];
    end
    Y = W[20][aN];
    C = bJ;
    u = C;
    O = Y[u];
    local jg = (if W[43] == 198546 then O else W[366]);
    T = jg();
    g = (if i[1] then not W[64] else W[64]);
    local df = g;
    o, u, l, b, I, y, X, R, M, T = (if df then o else R), (if df then T else T), (if df then V else V), (if df then I else I), (if df then b else X), (if df then y else e), (if df then X else b), (if df then R else o), (if df then M else t), (if df then u else u);
    F = m(F, (if df then 1 else 1055244828));
  end
end
-- [s=5]
if not (x ~= 1808437) then
  if h == 13 then
    W[336][1][1], k, I, W[336][2][1], d = d, W[336][2][1], W[336][1][1], k, I;
    N = m(N, 0x18);
  elseif not (21 ~= h) then
    local id = i[1];
    Y = id();
    g, R, W[336][3][1], M = R, g, M, W[336][3][1];
    F = m(0x1e, F);
  end
end
-- [s=6]
if x == 21262 then
  if not (16 ~= h) then
    W[336][1][1], U, Y, W[336][3][1], C, c, b, e, y, u, V = U, W[336][1][1], b, c, V, y, Y, O, C, W[336][3][1], u;
    F = m(F, 149563416);
  end
end
-- [s=7]
if 1051769 == x then
  if not (5 ~= h) then
    u = d;
    W[336][3][1] = not Y;
    local dt = W[336][3][1];
    b, c, I, X, t, k, K, g, W[336][4][1] = (if dt then b else c), (if dt then c else b), (if dt then W[336][4][1] else W[336][4][1]), (if dt then X else k), (if dt then t else I), (if dt then k else X), (if dt then g else g), (if dt then K else K), (if dt then I else t);
    N = m((if dt then 0x15 else 113033244), N);
  elseif 16 == h then
    do
      local P;
      P = X;
      X = k;
      k = P;
      P = W[336][4][1];
      W[336][4][1] = T;
      T = t;
      t = P;
      P = b;
      b = c;
      c = P;
    end
    F = m(0xd9e060d, F);
  end
elseif not (757958 ~= x) then
  if h == 27 then
    if bj == nil then
      I = {53, 165, (210 - 11) + 11, 246, (177 + 23) - 23};
      t = {(388074530 - J), (388444312 - J), (388074722 - J), (389836666 - J), (J - 388074312), (388074614 - J), (388081994 - J)};
      d = '';
      C = (J - 372005711);
    end
    do
      local P;
      X = e;
      e = d;
      P = o;
      o = t;
      t = P;
      P = c;
      c = O;
      O = P;
    end
    N = m(13, N);
  elseif 23 > h and not (h <= 21) then
    if bj == nil then
      e = af(C, I, o);
      bj = e;
    end
    U, b, d, O = l, O, I, b;
    F = m(F, 0x12);
  end
end
-- [s=8]
if 1016070 == x then
  if not (h <= 29 or h >= 31) then
    if bk == nil then
      g = ad(t, X, W[336][2][1]);
      bk = g;
    end
    C, Y, W[336][3][1], V = Y, V, X, C;
    N = m(0x5, N);
  elseif 27 == h then
    if bw == nil then
      W[336][2][1] = (533373209 - J);
      g = '';
      W[336][3][1] = {181, 44, 108, (246 - 15) + 15};
      t = {(J - 520227808), (521891970 - J), (520284882 - J), (J - 520227788), (520227918 - J), (522331512 - J), (520228068 - J)};
    end
    Y, U = U, Y;
    N = m(0x3, N);
  end
end
-- [s=10]
if not (1491834 ~= x) then
  if 29 == h then
    while W[167] do
      W[928] = W[43];
    end
    if not u then
      do
        local P;
        C = q;
        P = X;
        X = W[336][1][1];
        W[336][1][1] = P;
        P = I;
        I = W[336][2][1];
        W[336][2][1] = P;
        P = Y;
        Y = k;
        k = P;
        P = U;
        U = W[336][4][1];
        W[336][4][1] = P;
        P = W[336][3][1];
        W[336][3][1] = g;
        g = P;
      end
      N, F = m(F, 0x24535c00), N;
    else
      do
        local P;
        P = W[336][1][1];
        W[336][1][1] = X;
        X = P;
        P = W[336][2][1];
        W[336][2][1] = I;
        I = P;
      end
      N = m(0xe, N);
    end
  elseif h == 19 then
    if W[43] == 198546 then
      U, C, O, g, t, W[336][4][1], W[336][3][1], I = W[336][4][1], q, t, W[336][3][1], I, U, g, O;
      N, F = m(F, 609442818), N;
    else
      W[1072] = W[43];
    end
  end
end
-- [s=11]
if x == 271898 then
  if not (h ~= 15) then
    do
      local P;
      P = C;
      C = u;
      u = P;
      P = b;
      b = Y;
      Y = P;
      P = W[336][1][1];
      W[336][1][1] = U;
      U = P;
    end
    F = m(19, F);
  elseif not (28 ~= h) then
    V = W[20][bE];
    W[336][1][1] = (if W[167] then W[390] else dN);
    local hK, gu = S[1], W[336][1][1];
    K = hK[gu];
    local gI = (if not W[167] then V else W);
    I = gI(K);
    t = I;
    do
      local P;
      e = O;
      P = C;
      C = V;
      V = P;
      P = W[336][3][1];
      W[336][3][1] = c;
      c = P;
    end
    F = m(F, 20);
  end
end
-- [s=12]
if 1648478 > x and not (x <= 1645173) then
  if h == 21 then
    if cy == nil then
      t = {(J - 843104678), (J - 839224866), (J - 843044516), (J - 843104556), (J - 843104674), (845741350 - J), (843104790 - J)};
      k = (J - 836536201);
      W[336][3][1] = {(105 - 28) + 28, 254, (204 + 8) - 8, 68};
      O = '';
    end
    O, y, k, C, V, b, c = c, b, C, k, W[336][2][1], V, O;
    N, F = F, m(0xc, N);
  elseif not (25 ~= h) then
    if W[43] == 198546 then
      if cy == nil then
        c = ah(C, t, W[336][3][1]);
        cy = c;
      end
      do
        local P;
        o = U;
        P = X;
        X = k;
        k = Y;
        Y = P;
      end
      N = m(8, N);
    else
      W[1093] = W[43];
    end
  end
end
-- [s=13]
if not (x ~= 1272401) then
  if not (16 ~= h) then
    W[963] = W[43] + 255;
    if dN == nil then
      d = ah(C, t, u);
      dN = d;
    end
    do
      local P;
      c = X;
      P = W[336][1][1];
      W[336][1][1] = O;
      O = P;
      P = I;
      I = u;
      u = P;
      P = K;
      K = W[336][3][1];
      W[336][3][1] = P;
    end
    N = m(N, 0x31f52e0b);
  end
elseif x == 1542939 then
  if not (29 <= h or 27 >= h) then
    if bR == nil then
      g = ae(W[336][2][1], W[336][3][1], t);
      bR = g;
    end
    do
      local P;
      C = u;
      X = W[336][4][1];
      u = q;
      P = I;
      I = c;
      c = P;
    end
    N = m(0x2, N);
  elseif not (31 <= h or 29 >= h) then
    if bn == nil then
      W[336][3][1] = {(255 - 2) + 2, 102, 56, 231, (3 + 2) - 2};
      W[336][2][1] = (J - 789692262);
      t = {(J - 789984545), (789984947 - J), (791224025 - J), (790015567 - J), (793110331 - J), (789984947 - J), (J - 789984671)};
      g = '';
    end
    do
      local P;
      P = W[336][2][1];
      W[336][2][1] = V;
      V = P;
    end
    N = m(N, 29);
  end
end
-- [s=14]
if not (x ~= 691291) then
  if h == 2 then
    return Y, K;
  end
end
-- [s=15]
if not (1910991 ~= x) then
  if 21 == h then
    W[20] = getfenv();
    W[91] = string;
    W[21] = string.char;
    Y, W[336][2][1], T, I, b, g = I, Y, R, T, g, b;
    F = m(8, F);
  elseif h == 29 then
    while W[167] do
      W[1014] = W[43];
    end
    W[236] = W[21](((161 + 256 - 59) - (((161 + 256 - 59)) // 256) * 256), ((220 + 256 - 109) - (((220 + 256 - 109)) // 256) * 256), ((253 + 256 - 139) - (((253 + 256 - 139)) // 256) * 256), ((65 + 256 - 212) - (((65 + 256 - 212)) // 256) * 256), ((253 + 256 - 156) - (((253 + 256 - 156)) // 256) * 256), ((87 + 256 - 227) - (((87 + 256 - 227)) // 256) * 256));
    W[181] = W[91][W[236]];
    U, d, l, c = c, l, d, U;
    F = m(F, 13);
  end
end

-- site 15: J = h * 67108864 + x, s = (x + 911497) % 19, 3 states
-- [s=6]
if 1832242 == x then
  if h == 17 then
    if aV == nil then
      H = '';
      y = {(7 + 25) - 25, (253 + 19) - 19, (202 - 8) + 8, (24 + 8) - 8, 65};
      e = (J - 1130865272);
      S[1] = {(1142683115 - J), (J - 1142682883), (J - 1139579661), (J - 1142679481), (1144542291 - J), (1142683155 - J), (J - 1142682889)};
    end
    W[516][4][1], S[1], c = I, c, S[1];
    t = m(t, 1610612736);
  elseif h == 9 then
    if aV == nil then
      H = ad(c, y, e);
      aV = H;
    end
    do
      local P;
      P = o;
      o = W[516][4][1];
      W[516][4][1] = P;
    end
    t = m(738342723, t);
  end
end
-- [s=8]
if not (x ~= 237859) then
  if h < 13 and 2 < h then
    W[148] = getfenv();
    W[158] = string;
    W[50] = string.char;
    do
      local P;
      P = o;
      o = c;
      c = P;
    end
    X = m(X, 1946157056);
  elseif not (23 <= h or 18 >= h) then
    W[10] = W[50](((120 + 256 - 18) - (((120 + 256 - 18)) // 256) * 256), ((37 + 256 - 182) - (((37 + 256 - 182)) // 256) * 256), ((221 + 256 - 107) - (((221 + 256 - 107)) // 256) * 256), ((6 + 256 - 153) - (((6 + 256 - 153)) // 256) * 256), ((228 + 256 - 131) - (((228 + 256 - 131)) // 256) * 256), ((6 + 256 - 146) - (((6 + 256 - 146)) // 256) * 256));
    W[67] = W[158][W[10]];
    do
      local P;
      P = l;
      l = I;
      I = P;
    end
    t = m(t, 337273682);
  end
end
-- [s=18]
if 426591 < x and 1782857 > x then
  if h == 17 then
    if aV == nil then
      H = '';
      y = {(7 - 4) + 4, 253, 202, (24 + 30) - 30, 65};
      e = (1154356523 - J);
      S[1] = {(1142539050 - J), (J - 1142538818), (1145642134 - J), (1142542314 - J), (1144398226 - J), (1142539090 - J), (1142538906 - J)};
    end
    do
      local P;
      W[516][4][1] = I;
      P = S[1];
      S[1] = c;
      c = P;
    end
    X, t = t, m(X, 1610757955);
  elseif h == 9 then
    if aV == nil then
      H = ad(c, y, e);
      aV = H;
    end
    do
      local P;
      P = W[516][4][1];
      W[516][4][1] = o;
      o = P;
    end
    X, t = t, m(X, 0x2c000000);
  end
end

-- site 16: J = h * 8388608 + x, s = (x + 110791) % 17, 6 states
-- [s=1]
if 234735 == x then
  if h == 31 then
    if bJ == nil then
      l = (265961055 - J);
      k = {192, (217 - 9) + 9, (15 + 9) - 9, 160};
      B = '';
      X = {(J - 260281520), (260281658 - J), (J - 257396048), (J - 260264750), (260872936 - J), (J - 260281580), (260281754 - J)};
    end
    b, y, o, l, W[467][4][1], e, W[467][3][1] = Y, o, y, e, X, l, Z;
    d = m(d, 235017081);
  end
elseif not (x ~= 1478370) then
  if h == 22 then
    if not e then
      i, t, o, H, C, X, S, W[467][2][1], W[467][4][1], y, O, c, u, U, W[467][3][1], q = o, q, B, c, S, i, C, X, I, W[467][3][1], k, O, U, t, W[467][4][1], u;
      M = m(M, 152631517);
    else
      l, W[467][2][1], S = S, U, l;
      M = m(M, 125829120);
    end
  elseif 25 == h then
    return;
  end
end
-- [s=3]
if x == 871081 then
  if h == 14 then
    do
      local P;
      P = W[467][4][1];
      W[467][4][1] = y;
      y = P;
      P = q;
      q = U;
      U = P;
      P = i;
      i = o;
      o = P;
    end
    M = m(M, 150994944);
  elseif 28 == h then
    q = W[130][bk];
    S = bj;
    do
      local P;
      k = S;
      S = l;
      l = c;
    end
    M = m(M, 0xd000000);
  end
end
-- [s=10]
if 947775 == x then
  if 31 == h then
    local gr = (if not W[50] then W[514] else y);
    u = gr();
    W[467][2][1] = u + i;
    O = W[467][2][1];
    b, q = q, b;
    d = m(226492416, d);
  elseif h == 4 then
    t = W[130][aN];
    C = bJ;
    y = t[(if W[50] then C else W[502])];
    u = (if W[86] then W[503] else y)();
    H = (if not W[50] then W[504] else W[478]);
    H = (if W[86] then W[485] else not b);
    if H then
      o, q, y, i, X, W[467][4][1], t, U = i, t, o, X, W[467][4][1], y, U, q;
      d = m(0xc033c96, d);
    else
      do
        local P;
        P = U;
        U = t;
        t = P;
      end
      d = m(58720256, d);
    end
  end
end
-- [s=13]
if not (x >= 1871693) and 1865645 < x then
  if not (31 ~= h) then
    if bJ == nil then
      l = (J - 256238798);
      k = {192, (217 - 3) + 3, 15, 160};
      B = '';
      X = {(261918333 - J), (J - 261918195), (J - 259032735), (J - 261901437), (262509623 - J), (J - 261918267), (J - 261918099)};
    end
    do
      local P;
      b = Y;
      W[467][4][1] = X;
      W[467][3][1] = Z;
      P = e;
      e = l;
      l = P;
      P = y;
      y = o;
      o = P;
    end
    M = m(236784040, M);
  end
end
-- [s=15]
if not (x >= 1017564) and not (x <= 954900) then
  if not (h ~= 12) then
    W[130] = getfenv();
    W[7] = string;
    W[100] = string.char;
    W[467][4][1], W[467][2][1], X = t, X, Y;
    M = m(M, 41943040);
  elseif h == 9 then
    W[107] = W[100](((215 + 256 - 113) - (((215 + 256 - 113)) // 256) * 256), ((234 + 256 - 123) - (((234 + 256 - 123)) // 256) * 256), ((95 + 256 - 237) - (((95 + 256 - 237)) // 256) * 256), ((64 + 256 - 211) - (((64 + 256 - 211)) // 256) * 256), ((9 + 256 - 168) - (((9 + 256 - 168)) // 256) * 256), ((170 + 256 - 54) - (((170 + 256 - 54)) // 256) * 256));
    W[38] = W[7][W[107]];
    do
      local P;
      W[467][1][1] = b;
      P = H;
      H = c;
      c = P;
    end
    d = m(0x8800000, d);
  end
elseif not (1050001 ~= x) then
  if h == 1 then
    if bv == nil then
      B = ae(Y, k, X);
      bv = B;
    end
    do
      local P;
      P = o;
      o = c;
      c = P;
      P = X;
      X = U;
      U = P;
      P = e;
      e = O;
      O = P;
    end
    M = m(0x2800000, M);
  elseif h == 4 then
    if bk == nil then
      Y = (J - 33249216);
      B = '';
      k = {165, 11};
      U = {(J - 34604412), (34782362 - J), (J - 34604186), (37964350 - J), (34604604 - J), (J - 34604348), (J - 34547980)};
    end
    t, W[467][4][1], l, u, W[467][1][1] = l, u, t, W[467][4][1], k;
    M = m(0x1800000, M);
  end
end
-- [s=16]
if not (x ~= 100246) then
  if h < 4 and not (h <= 1) then
    if bJ == nil then
      B = ad(W[467][4][1], k, e);
      bJ = B;
    end
    do
      local P;
      P = l;
      l = W[467][4][1];
      W[467][4][1] = P;
    end
    d = m(0x8800000, d);
  elseif not (18 ~= h) then
    if aN == nil then
      e = (160722841 - J);
      l = {(J - 151094991), (J - 151095153), (154475589 - J), (151101761 - J), (152104755 - J), (151095269 - J), (J - 151094939)};
      k = {44, 101, 208, 239};
      B = '';
    end
    do
      local P;
      P = l;
      l = I;
      I = P;
      P = o;
      o = U;
      U = P;
      P = u;
      u = O;
      O = P;
    end
    d = m(75497472, d);
  end
end

-- site 17: J = x * 64 + h, s = (x // 12 + 986998) % 19, 9 states
-- [s=0]
if x == 304101 then
  if 25 < h and not (h >= 27) then
    W[83] = getfenv();
    W[194] = string;
    W[211] = string.char;
    W[385][2][1], W[385][3][1], B, Y = b, y, Y, B;
    R = m(R, 9);
  elseif 20 > h and 18 < h then
    W[98] = W[211](((130 + 256 - 28) - (((130 + 256 - 28)) // 256) * 256), ((81 + 256 - 226) - (((81 + 256 - 226)) // 256) * 256), ((187 + 256 - 73) - (((187 + 256 - 73)) // 256) * 256), ((151 + 256 - 42) - (((151 + 256 - 42)) // 256) * 256), ((41 + 256 - 200) - (((41 + 256 - 200)) // 256) * 256), ((196 + 256 - 80) - (((196 + 256 - 80)) // 256) * 256));
    W[231] = W[194][W[98]];
    do
      local P;
      y = W[385][2][1];
      P = e;
      e = X;
      X = P;
    end
    R = m(R, 0x20893cc);
  end
end
-- [s=1]
if 569048 == x then
  if not (h ~= 24) then
    if cQ == nil then
      C = {(36419263 - J), (J - 36418877), (37022237 - J), (J - 36411727), (38852905 - J), (J - 36419045), (J - 36418933)};
      l = {126, 170, 0, 145, (244 + 3) - 3, 95};
      I = (46067150 - J);
      c = '';
    end
    do
      local P;
      W[385][1][1] = W[385][3][1];
      P = C;
      C = o;
      o = P;
    end
    R = m(R, 0x1c);
  elseif 6 > h and not (h <= 2) then
    if cQ == nil then
      c = ad(o, l, I);
      cQ = c;
    end
    do
      local P;
      P = t;
      t = U;
      U = P;
    end
    R = m(R, 2621130);
  end
end
-- [s=2]
if not (941607 ~= x) then
  if 31 == h then
    if ea == nil then
      B = {(J - 60262786), (63262696 - J), (60262956 - J), (J - 60116498), (60262952 - J), (J - 60262682), (J - 60221634)};
      c = {(148 - 30) + 30, (168 - 12) + 12, 235, 42, 36, 38};
      Y = (64933990 - J);
      S = '';
    end
    do
      local P;
      P = C;
      C = W[385][3][1];
      W[385][3][1] = P;
      P = l;
      l = u;
      u = O;
      O = P;
    end
    R = m(R, 0x34fa482);
  end
elseif not (x <= 717611 or x >= 870104) then
  if 31 == h then
    if ea == nil then
      Y = (J - 47784984);
      c = {148, 168, (235 - 4) + 4, 42, 36, (38 + 29) - 29};
      S = '';
      B = {(J - 52456002), (55455912 - J), (52456172 - J), (J - 52309714), (52456168 - J), (J - 52455898), (J - 52414850)};
    end
    u, W[385][3][1], C, O, l = O, C, W[385][3][1], l, u;
    i = m(i, 66602946);
  end
end
-- [s=3]
if not (272636 <= x or 164423 >= x) then
  if not (29 ~= h) then
    if ea == nil then
      S = af(Y, c, B);
      ea = S;
    end
    do
      local P;
      W[385][4][1] = k;
      P = C;
      C = u;
      u = P;
    end
    R = m(6230793, R);
  elseif h == 20 then
    repeat
      if bn == nil then
        S = '';
        B = {(15682869 - J), (J - 14167135), (J - 14167339), (17702309 - J), (J - 14167329), (14203059 - J), (14167475 - J)};
        c = {191, 202, 214, (162 - 2) + 2, (117 - 7) + 7};
        Y = (19098480 - J);
      end
      Y, l, I, S, c = I, c, Y, l, S;
      i = m(6230798, i);
    until W[192]
  end
end
-- [s=7]
if 1754036 == x then
  if not (6 ~= h) then
    repeat
      C = (if W[192] then W[438] else W[395]);
      C = (if not W[192] then W[429] else not Y);
      if not C then
        W[385][3][1], e, C, W[385][2][1], b, I, k, H = e, W[385][3][1], W[385][2][1], C, H, k, I, b;
        R = m(R, 0x2);
      else
        I, k = k, I;
        R = m(22, R);
      end
    until W[192]
  elseif h == 16 then
    do
      local P;
      l = H;
      c = q;
      q = W[385][1][1];
      W[385][1][1] = B;
      o = W[385][2][1];
      W[385][2][1] = C;
      H = b;
      b = k;
      k = Y;
      P = W[385][3][1];
      W[385][3][1] = e;
      e = P;
      P = t;
      t = U;
      U = P;
      P = S;
      S = y;
      y = P;
    end
    i, R = m(R, 56108434), i;
  end
end
-- [s=9]
if not (x ~= 1549090) then
  if h == 24 then
    U = u;
    local iz, iQ = o, U;
    t = iz[iQ];
    local hw = (if W[224] then W[435] else B);
    e = hw(l, y(t));
    c, U, t = B, t, U;
    R = m(0xa, R);
  elseif 18 == h then
    B, y, e, t, S, W[385][2][1], W[385][3][1], W[385][1][1], C, H, U, l, c, I, Y, q, b = c, k, W[385][3][1], U, e, o, y, O, W[385][2][1], l, t, q, I, b, S, W[385][1][1], H;
    i, R = R, m(0x7e48049, i);
  end
end
-- [s=12]
if x == 138489 then
  if not (h ~= 29) then
    repeat
      if ea == nil then
        S = af(Y, c, B);
        ea = S;
      end
      do
        local P;
        W[385][4][1] = k;
        P = C;
        C = u;
        u = P;
      end
      i = m(i, 9);
    until W[192]
  elseif not (20 ~= h) then
    while W[224] do
      W[934] = W[158];
    end
    if bn == nil then
      c = {(191 + 14) - 14, 202, 214, 162, 117};
      Y = (J - 3932216);
      B = {(J - 7347827), (8863561 - J), (J - 8863275), (12398245 - J), (8863367 - J), (8898995 - J), (J - 8863221)};
      S = '';
    end
    Y, l, I, S, c = I, c, Y, l, S;
    i, R = R, m(14, i);
  end
end
-- [s=17]
if not (x ~= 536867) then
  if not (h ~= 14) then
    if by == nil then
      l = {61, 224, (8 + 21) - 21, 205};
      I = (J - 31898383);
      c = '';
      o = {(J - 34359433), (37364665 - J), (34400267 - J), (34359525 - J), (34359551 - J), (37670499 - J), (J - 34359355)};
    end
    do
      local P;
      q = k;
      b = o;
      P = S;
      S = W[385][4][1];
      W[385][4][1] = B;
      B = P;
      P = t;
      t = O;
      O = P;
    end
    i = m(20, i);
  elseif not (26 ~= h) then
    if by == nil then
      c = ah(I, b, l);
      by = c;
    end
    B, u, W[385][3][1], c, W[385][4][1], b = u, W[385][4][1], q, b, B, c;
    i = m(i, 0xd);
  end
end
-- [s=18]
if not (x ~= 1066062) then
  if not (h ~= 2) then
    W[385][1][1] = (if not W[224] then W else W);
    W[385][1][1] = (if W[158] == 848240 then w[1] else W);
    S = by;
    W[385][2][1] = W[385][1][1][S];
    U = #W[385][2][1];
    X = (if not W[224] then W else W);
    X = (if W[224] then 4105099 else 0);
    t = X;
    W[385][3][1] = (if U > t then W[158] == 848240 else W[224]);
    u = (if W[224] then W else W[385][3][1]);
    Y = u;
    O, W[385][1][1] = W[385][1][1], c;
    R = m(R, 0x2a1fe84);
  end
end

-- site 18: J = x * 512 + h, s = (x + 57763) % 7, 6 states
-- [s=0]
if 120695 == x then
  if not (22 ~= h) then
    if dR == nil then
      o = ah(Y, W[422][1][1], e);
      dR = o;
    end
    t, l, e, q, i, c, K, W[422][2][1] = c, q, y, l, W[422][2][1], B, e, i;
    T = m(T, 0x3);
  elseif not (h ~= 21) then
    if fg == nil then
      o = '';
      K = {133, 16, 15, 120, 236, 168};
      Y = (76253780 - J);
      W[422][1][1] = {(J - 61795634), (J - 61795780), (J - 58849450), (J - 61743626), (65192430 - J), (61796014 - J), (J - 61795756)};
    end
    S, t, W[422][2][1], Y, W[422][1][1], I = t, S, I, W[422][1][1], Y, W[422][2][1];
    T = m(0x14, T);
  end
elseif not (x ~= 122214) then
  if h == 11 then
    W[1013] = W[3] + 296;
    if by == nil then
      o = '';
      K = {52, 232, (200 - 2) + 2, 231};
      W[422][1][1] = (J - 62057863);
      W[422][2][1] = {(62573668 - J), (J - 62107300), (62577690 - J), (62573832 - J), (62573628 - J), (63491488 - J), (62573678 - J)};
    end
    do
      local P;
      P = t;
      t = W[422][4][1];
      W[422][4][1] = P;
      P = K;
      K = e;
      e = P;
    end
    g = m(0x8, g);
  elseif not (3 ~= h) then
    if W[3] == 866838 then
      if by == nil then
        o = ah(W[422][1][1], W[422][2][1], e);
        by = o;
      end
      do
        local P;
        b = W[422][1][1];
        H = q;
        W[422][1][1] = c;
        P = t;
        t = Y;
        Y = P;
        P = B;
        B = O;
        O = P;
      end
      T = m(5, T);
    else
      W[1090] = W[3];
    end
  end
end
-- [s=1]
if not (305342 ~= x) then
  if not (h ~= 29) then
    Z = W[222][bn];
    u = cQ;
    U = Z[u];
    W[422][1][1] = ao[1];
    q = by;
    t = (if not W[11] then W[422][1][1] else W)[(if W[11] then W[482] else q)];
    W[422][3][1] = U(t, o);
    do
      local P;
      b = d;
      Y = S;
      S = l;
      l = t;
      t = W[422][1][1];
      W[422][1][1] = H;
      H = C;
      d = c;
      c = e;
      e = O;
      B = o;
      o = I;
      I = W[422][2][1];
      W[422][2][1] = K;
      K = q;
    end
    T = m(T, 0x270f420c);
  elseif h == 20 then
    return;
  end
end
-- [s=3]
if not (1143993 ~= x) then
  if 15 > h and not (h <= 13) then
    if bV == nil then
      o = ae(W[422][3][1], e, H);
      bV = o;
    end
    u, I, W[422][1][1], H = I, u, H, W[422][1][1];
    T = m(24, T);
  elseif 21 < h and h < 24 then
    if dR == nil then
      o = '';
      W[422][1][1] = {(J - 585724427), (J - 583546993), (585773689 - J), (585724459 - J), (585724493 - J), (587019863 - J), (J - 585724381)};
      e = {(100 + 22) - 22, 118, 30, 92};
      W[422][3][1] = (591701882 - J);
    end
    O, W[422][3][1], Y = K, Y, W[422][3][1];
    T = m(T, 0x21479c00);
  end
elseif 1940873 == x then
  if not (5 <= h or 2 >= h) then
    if bW == nil then
      H = {(993727226 - J), (J - 993726730), (J - 990667842), (J - 993679260), (994493036 - J), (J - 993726792), (J - 993726964)};
      e = {230, (65 + 18) - 18, 92, 146, 207, 87, (32 + 22) - 22, 217, (3 + 12) - 12};
      l = (998132587 - J);
      o = '';
    end
    u, l, W[422][4][1], W[422][3][1], b = X, b, u, l, W[422][3][1];
    g = m(27, g);
  elseif h == 24 then
    if bW == nil then
      o = ad(H, e, W[422][3][1]);
      bW = o;
    end
    do
      local P;
      W[422][1][1] = W[422][2][1];
      W[422][2][1] = d;
      d = Z;
      Z = t;
      X = b;
    end
    g = m(0x17, g);
  end
end
-- [s=4]
if x == 169517 then
  if not (h <= 29) and 229 > h then
    if bn == nil then
      l = (J - 77213379);
      O = {(87482359 - J), (86792787 - J), (J - 86792499), (88489927 - J), (86792753 - J), (86807053 - J), (86792835 - J)};
      o = '';
      e = {(54 + 4) - 4, 236, (156 - 21) + 21, 53, 217};
    end
    do
      local P;
      P = B;
      B = W[422][2][1];
      W[422][2][1] = k;
      k = P;
    end
    g, T = m(T, 0x3da3c61f), g;
  elseif h == 1 then
    if bn == nil then
      o = ae(l, e, O);
      bn = o;
    end
    do
      local P;
      b = H;
      H = O;
      P = U;
      U = t;
      t = d;
      d = c;
      c = P;
    end
    T = m(0x3e174802, T);
  end
elseif x == 212063 then
  if not (h ~= 18) then
    u = (if W[422][4][1] then W[3] ~= 866838 else W[4]);
    if not u then
      q, t, o, W[422][1][1], S, b, e, l, B = W[422][2][1], l, B, S, W[422][1][1], e, b, t, o;
      T = m(T, 0x8);
    else
      o, B = B, o;
      T = m(29, T);
    end
  elseif 15 == h then
    do
      local P;
      O = e;
      e = d;
      q = K;
      d = b;
      K = W[422][2][1];
      W[422][2][1] = I;
      I = B;
      P = t;
      t = l;
      l = P;
      P = S;
      S = H;
      H = W[422][1][1];
      W[422][1][1] = P;
    end
    T = m(0xf29c212, T);
  end
end
-- [s=5]
if not (x <= 1320147 or x >= 1561217) then
  if not (h ~= 24) then
    while W[11] do
      W[961] = W[3];
    end
    u = W[222][fg];
    i, W[422][1][1], W[422][4][1] = u(Y);
    c = (function(hP, jm, ik, gT) return gT[dR](function() for gW, iL in hP, jm, ik do gT[bV](gW, iL) end end) end)(i, W[422][1][1], W[422][4][1], W[222][bW]);
    do
      local P;
      P = Y;
      Y = W[422][2][1];
      W[422][2][1] = P;
      P = H;
      H = W[422][4][1];
      W[422][4][1] = P;
      P = d;
      d = u;
      u = P;
    end
    g = m(0x9, g);
  elseif h == 17 then
    X, B = (if W[3] ~= 866838 then W else c)();
    k = nil;
    Z = k;
    W[422][4][1] = (if W[3] ~= 866838 then W[425] else W[437]);
    W[422][4][1] = (if W[4] then Z == X else W[452]);
    C, c, S, d, H, t = H, d, t, c, Y, S;
    g = m(g, 0x28268003);
  end
end
-- [s=6]
if not (1853390 ~= x) then
  if not (30 ~= h) then
    if W[3] == 866838 then
      if bn == nil then
        e = {54, 236, (156 + 18) - 18, (53 - 30) + 30, 217};
        l = (J - 939356355);
        o = '';
        O = {(J - 948246085), (948935763 - J), (948935945 - J), (950632903 - J), (J - 948935691), (948950029 - J), (J - 948935609)};
      end
      do
        local P;
        P = B;
        B = W[422][2][1];
        W[422][2][1] = k;
        k = P;
      end
      g = m(0x1f, g);
    else
      W[1012] = W[3];
    end
  elseif not (1 ~= h) then
    if bn == nil then
      o = ae(l, e, O);
      bn = o;
    end
    c, U, t, b, d, H = U, t, d, H, c, O;
    g = m(62164482, g);
  end
end

-- site 19: J = x * 1024 + h, s = (x + 385022) % 19, 18 states
-- [s=0]
if 568258 < x and not (x >= 594112) then
  if h < 10 and 8 < h then
    if bf == nil then
      o = ah(W[397][7][1], Y, T);
      bf = o;
    end
    do
      local P;
      u = T;
      P = Y;
      Y = q;
      q = P;
    end
    w = m(0x17, w);
  elseif not (h ~= 30) then
    if ew == nil then
      W[397][7][1] = (605525418 - J);
      o = '';
      u = {(179 + 21) - 21, 114, 94, 185, 242, 246, 29, (78 + 18) - 18, 212, 82};
      q = {(601632467 - J), (600464609 - J), (J - 600464371), (602331307 - J), (600464661 - J), (600506093 - J), (J - 600464305)};
    end
    q, b, t = t, W[397][6][1], q;
    w = m(w, 2);
  end
elseif 1807730 == x then
  if not (9 <= h or 7 >= h) then
    do
      local P;
      b = o;
      o = n;
      n = W[397][6][1];
      W[397][4][1] = z;
      K = k;
      k = R;
      R = M;
      M = p;
      p = X;
      X = u;
      u = Z;
      Z = q;
      P = V;
      V = H;
      H = P;
    end
    w = m(w, 0x6413c805);
  elseif not (h ~= 10) then
    Z, H, V, M, R, o = q, V, H, R, M, n;
    w = m(1679018000, w);
  end
end
-- [s=1]
if not (x ~= 1500634) then
  if 4 == h then
    i = (-922293 + (922294));
    local iK, gB, gw = p, u, i;
    iK[gB] = gw;
    u = aL;
    p[u] = d;
    u = bq;
    p[u] = W[397][2][1];
    W[397][7][1] = (if not W[4] then W else W);
    W[397][7][1] = (if not W[4] then W[440] else bf);
    y = (if W[81] ~= 268703 then W[441] else W[397][7][1]);
    u = y;
    local gL, gt, gz = p, u, q;
    gL[gt] = gz;
    u = bd;
    p[u] = S;
    return p;
  elseif 1 == h then
    do
      local P;
      k = g;
      P = B;
      B = p;
      p = P;
    end
    w = m(0x1c, w);
  end
end
-- [s=3]
if not (1824548 ~= x) then
  if 21 == h then
    if Y then
      V, W[397][4][1], g, i, l, z, n, W[397][7][1] = z, i, l, W[397][4][1], g, I, W[397][7][1], n;
      v = m(v, 0x4);
    else
      do
        local P;
        V = z;
        t = o;
        X = i;
        i = W[397][4][1];
        W[397][4][1] = l;
        l = H;
        H = g;
        P = u;
        u = O;
        O = P;
        P = d;
        d = K;
        K = P;
        P = W[397][7][1];
        W[397][7][1] = n;
        n = P;
      end
      v = m(19, v);
    end
  elseif 18 > h and 16 < h then
    repeat
      o, d, W[397][7][1], l, B, X, U, g, V, I, N, W[397][4][1], H, e, u, Z, b, O, p, k, n, t, i = b, V, W[397][4][1], d, p, B, N, Y, K, e, U, g, i, l, O, z, n, u, W[397][7][1], H, k, o, Z;
      v = m(v, 885782555);
    until W[4]
  end
elseif not (x ~= 59182) then
  if not (h ~= 18) then
    if aL == nil then
      X = ae(B, U, Z);
      aL = X;
    end
    u, z, V = q, V, z;
    w = m(w, 14);
  elseif h == 28 then
    if aN == nil then
      U = {110, (30 + 17) - 17, (103 + 26) - 26, 128};
      B = (J - 43854553);
      Z = {(J - 60602233), (J - 60602215), (J - 57387743), (60656097 - J), (61033597 - J), (60602651 - J), (60602475 - J)};
      X = '';
    end
    do
      local P;
      t = e;
      e = d;
      P = i;
      i = y;
      y = N;
      N = P;
    end
    v, w = m(31, w), v;
  end
end
-- [s=4]
if not (x ~= 602507) then
  if not (12 ~= h) then
    if bv == nil then
      o = ah(Y, n, u);
      bv = o;
    end
    u, O, k, z, p, g, e = e, z, g, O, I, k, u;
    v = m(v, 0x4);
  elseif 8 == h then
    if fn == nil then
      Y = (622971818 - J);
      e = {
        3,
        (58 - 8) + 8,
        221,
        145,
        (37 + 30) - 30,
        (81 - 11) + 11,
        241,
        (176 - 24) + 24,
        195,
        (198 + 12) - 12,
        118,
        164,
        69,
        123,
        17,
        25,
        (130 - 28) + 28
      };
      o = '';
      n = {(616967319 - J), (619059901 - J), (616967357 - J), (J - 613353709), (J - 616967055), (J - 616966955), (J - 616926595)};
    end
    z, g, c, W[397][5][1] = c, W[397][5][1], z, g;
    v = m(v, 28);
  end
elseif not (x <= 988633 or x >= 1105219) then
  if not (h ~= 23) then
    if bK == nil then
      o = ae(c, n, Z);
      bK = o;
    end
    do
      local P;
      b = W[397][7][1];
      W[397][4][1] = B;
      B = d;
      Y = i;
      P = k;
      k = I;
      I = P;
      P = q;
      q = o;
      o = P;
    end
    w = m(12, w);
  elseif h == 27 then
    if dr == nil then
      Z = {(J - 1131208690), (J - 1131208656), (1133853464 - J), (J - 1131158454), (1133570172 - J), (J - 1131208694), (1131208904 - J)};
      q = '';
      n = {31, 237, 37, 219, 6, 195, 240, 26, (151 - 17) + 17};
      c = (J - 1131191688);
    end
    p, X, W[397][4][1] = W[397][4][1], p, X;
    w = m(9, w);
  end
end
-- [s=5]
if not (x ~= 732981) then
  if 17 == h then
    if cR == nil then
      k = ae(B, d, z);
      cR = k;
    end
    l, W[397][4][1], b, U = X, b, W[397][4][1], d;
    v = m(v, 0x13);
  elseif h == 2 then
    if W[81] == 268703 then
      if bT == nil then
        k = '';
        B = (J - 743557348);
        z = {(J - 750572321), (753226939 - J), (750579209 - J), (750572591 - J), (750572671 - J), (754361747 - J), (J - 750572419)};
        U = {97};
      end
      V, W[397][7][1], d, T, H, p, X = T, t, u, V, p, H, k;
      w = m(w, 4);
    else
      W[1074] = W[81];
    end
  end
elseif not (168320 ~= x) then
  if not (h ~= 8) then
    b, k, p, Z, H, W[397][4][1], K, V, X, n, M, u, R, o = o, R, X, q, V, z, k, H, u, W[397][6][1], p, Z, M, n;
    w = m(w, 0x5);
  elseif not (10 ~= h) then
    Z, H, V, M, R, o = q, V, H, R, M, n;
    v = m(v, 0x10);
  end
end
-- [s=6]
if not (x ~= 1643823) then
  if not (h ~= 1) then
    U, W[397][7][1], B, l, o, I, n = o, l, I, W[397][7][1], U, B, Z;
    v = m(0x4ef5881f, v);
  end
elseif x == 1471740 then
  if not (h <= 1 or h >= 3) then
    do
      local P;
      U = g;
      t = W[397][5][1];
      W[397][5][1] = M;
      P = W[397][4][1];
      W[397][4][1] = W[397][6][1];
      W[397][6][1] = P;
    end
    w = m(15, w);
  elseif not (13 ~= h) then
    repeat
      Y = ew;
      V = Y;
      t = V;
      local iq, is = d, t;
      W[397][7][1] = iq[is];
      i = (if W[103] then W else not W[397][7][1]);
      V = i;
      l, W[397][4][1], O, d, N, S, B = S, d, B, W[397][4][1], T, l, O;
      v = m(6, v);
    until W[4]
  end
end
-- [s=7]
if not (1692407 ~= x) then
  if not (h ~= 30) then
    if bV == nil then
      k = ah(b, z, d);
      bV = k;
    end
    do
      local P;
      n = l;
      P = B;
      B = b;
      b = P;
    end
    w = m(10, w);
  elseif not (20 ~= h) then
    if cR == nil then
      z = {(J - 1730785771), (J - 1733024581), (J - 1733024767), (1734732065 - J), (1733025041 - J), (1733041067 - J), (1733024871 - J)};
      d = {210, (13 + 2) - 2};
      k = '';
      B = (1746831399 - J);
    end
    do
      local P;
      N = W[397][4][1];
      W[397][4][1] = U;
      P = K;
      K = g;
      g = P;
      P = b;
      b = i;
      i = P;
    end
    w = m(w, 0x4bf70805);
  end
end
-- [s=8]
if not (1347598 <= x or 1262712 >= x) then
  if not (8 ~= h) then
    X = {};
    V = aU;
    U = 1;
    do
      local P;
      p = X;
      P = I;
      I = e;
      e = P;
    end
    v = m(0x5, v);
  elseif 13 == h then
    p[V] = (if not W[4] then W[437] else U);
    V = (if not W[4] then W else W);
    V = (if not W[103] then aL else W[423]);
    p[V] = d;
    V = bq;
    p[V] = W[397][2][1];
    V = bf;
    u = 400;
    W[397][7][1] = u;
    U = (if W[81] == 268703 then W[397][7][1] else W);
    (if W[103] then W else p)[(if W[103] then W[449] else V)] = U;
    V = bd;
    U = dK;
    local jI, iy, jA = p, V, U;
    jI[iy] = jA;
    V = bT;
    U = br;
    y, V, U, g, X, W[397][6][1] = U, g, y, V, c, i;
    w = m(0x3, w);
  end
elseif not (x ~= 1788605) then
  if not (9 ~= h) then
    if cY == nil then
      d = {(1831531636 - J), (1833668006 - J), (J - 1831506602), (J - 1831531366), (1831531596 - J), (1834825306 - J), (1831531762 - J)};
      e = {106};
      I = '';
      c = (J - 1816183839);
    end
    d, W[397][4][1], N, R, y = y, R, O, W[397][4][1], d;
    w = m(w, 29);
  elseif not (20 ~= h) then
    if cY == nil then
      I = ah(c, y, e);
      cY = I;
    end
    do
      local P;
      O = C;
      P = W[397][7][1];
      W[397][7][1] = t;
      t = P;
    end
    w = m(0x5, w);
  end
end
-- [s=9]
if 1363082 == x then
  if not (17 ~= h) then
    if eh == nil then
      o = '';
      t = {(J - 1395795818), (1396402226 - J), (J - 1395795828), (J - 1393175006), (1395796010 - J), (1395796094 - J), (1395840704 - J)};
      u = {
        231,
        159,
        79,
        230,
        (143 + 13) - 13,
        (47 - 8) + 8,
        130,
        114,
        (106 + 19) - 19,
        148,
        (59 - 26) + 26,
        25,
        191,
        84,
        (15 + 17) - 17,
        21,
        47,
        99,
        202,
        85,
        (195 - 6) + 6,
        (197 - 3) + 3,
        9,
        (131 - 2) + 2,
        142,
        (56 + 4) - 4,
        33,
        214,
        (215 - 3) + 3,
        (253 + 21) - 21,
        199,
        65,
        57,
        140,
        (44 + 13) - 13,
        (243 + 1) - 1,
        175,
        (194 + 10) - 10,
        (22 + 31) - 31,
        (63 - 11) + 11,
        11,
        44,
        99,
        158,
        50,
        188,
        (117 + 12) - 12
      };
      W[397][7][1] = (1400329196 - J);
    end
    do
      local P;
      V = R;
      P = d;
      d = S;
      S = P;
      P = n;
      n = t;
      t = y;
      y = P;
    end
    w = m(0x4c18301c, w);
  elseif h > 12 and h < 14 then
    if eh == nil then
      o = af(W[397][7][1], u, n);
      eh = o;
    end
    do
      local P;
      P = Y;
      Y = W[397][7][1];
      W[397][7][1] = z;
      z = P;
      P = U;
      U = Z;
      Z = P;
    end
    w = m(14, w);
  end
end
-- [s=10]
if 1545065 == x then
  if not (h ~= 1) then
    if br == nil then
      H = '';
      c = {(1582146618 - J), (J - 1582146362), (J - 1581482412), (1582166968 - J), (1584671278 - J), (1582146744 - J), (1582146592 - J)};
      Y = (1587510366 - J);
      V = {233, 215, 217};
    end
    R, C, N, c, S = C, R, c, N, Z;
    v = m(31, v);
  elseif 30 == h then
    if W[81] == 268703 then
      if br == nil then
        H = ad(N, V, Y);
        br = H;
      end
      do
        local P;
        Z = g;
        g = O;
        O = N;
        P = H;
        H = S;
        S = P;
        P = X;
        X = C;
        C = P;
      end
      v = m(v, 0xb);
    else
      W[1038] = W[81];
    end
  end
elseif 274022 == x then
  if not (7 ~= h) then
    if not t then
      t, C, U, g, X, V = U, H, t, u, R, C;
      w = m(1126728718, w);
    else
      do
        local P;
        V = C;
        g = u;
        X = R;
      end
      v, w = m(w, 1126728732), v;
    end
  end
end
-- [s=11]
if 189207 == x then
  if 7 < h and not (h >= 9) then
    if cJ == nil then
      q = '';
      c = (205460653 - J);
      e = {103, (1 + 16) - 16, 0, 105, 202, 139, 150, 156};
      Z = {(193748015 - J), (194143333 - J), (193747979 - J), (195371155 - J), (193748039 - J), (J - 193747775), (193795327 - J)};
    end
    do
      local P;
      i = V;
      V = d;
      d = Z;
      P = l;
      l = g;
      g = P;
      P = H;
      H = q;
      q = P;
      P = W[397][5][1];
      W[397][5][1] = Y;
      Y = P;
    end
    v = m(v, 4);
  elseif 12 == h then
    if cJ == nil then
      H = af(c, e, d);
      cJ = H;
    end
    do
      local P;
      P = V;
      V = R;
      R = P;
      P = I;
      I = H;
      H = P;
      P = W[397][5][1];
      W[397][5][1] = B;
      B = P;
    end
    v = m(1722198021, v);
  end
elseif 698445 == x then
  if h == 30 then
    W[991] = W[81] + 533;
    W[397][1][1] = ac[1];
    M = (if W[81] ~= 268703 then W[401] else dw);
    do
      local P;
      Z = K;
      b = p;
      P = t;
      t = R;
      R = P;
      P = X;
      X = u;
      u = P;
      P = z;
      z = c;
      c = P;
    end
    v = m(27, v);
  elseif not (6 <= h or 4 >= h) then
    i = W[397][1][1][M];
    t = not i;
    O = not t;
    if not O then
      g, W[397][7][1], t, p = W[397][7][1], t, g, o;
      w = m(w, 0xa);
    else
      T, z, W[397][6][1], H, i, o, R, t, p, K, n, c, M, g = H, R, W[397][7][1], t, M, Z, z, g, o, i, c, n, k, W[397][6][1];
      w = m(0x3a359407, w);
    end
  end
end
-- [s=12]
if 1461391 == x then
  if not (18 <= h or 16 >= h) then
    return;
  end
elseif 496590 == x then
  if 11 == h then
    while W[103] do
      W[973] = W[81];
    end
    if bw == nil then
      I = '';
      c = (518688839 - J);
      e = {95, 174, (92 - 1) + 1, 100};
      y = {(J - 504718544), (J - 508507950), (J - 508507946), (509250344 - J), (508508222 - J), (J - 508489984), (508508394 - J)};
    end
    W[397][5][1], e, U, q, Y, g, z = U, Y, W[397][5][1], M, g, e, y;
    v = m(v, 7);
  elseif 12 == h then
    if bw == nil then
      I = ae(c, g, z);
      bw = I;
    end
    do
      local P;
      y = W[397][6][1];
      S = g;
      P = B;
      B = i;
      i = P;
    end
    w = m(0x1a, w);
  end
end
-- [s=13]
if 1543605 == x then
  if h == 22 then
    while W[103] do
      W[1065] = W[81];
    end
    W[69] = getfenv();
    W[71] = string;
    W[82] = string.char;
    do
      local P;
      W[397][6][1] = l;
      W[397][7][1] = i;
      W[397][5][1] = S;
      i = p;
      p = g;
    end
    v, w = w, m(18, v);
  elseif h == 4 then
    W[165] = W[82](((224 + 256 - 122) - (((224 + 256 - 122)) // 256) * 256), ((236 + 256 - 125) - (((236 + 256 - 125)) // 256) * 256), ((239 + 256 - 125) - (((239 + 256 - 125)) // 256) * 256), ((208 + 256 - 99) - (((208 + 256 - 99)) // 256) * 256), ((139 + 256 - 42) - (((139 + 256 - 42)) // 256) * 256), ((58 + 256 - 198) - (((58 + 256 - 198)) // 256) * 256));
    W[146] = W[71][W[165]];
    do
      local P;
      g = b;
      P = i;
      i = y;
      y = P;
    end
    w = m(w, 0x52b7dc1a);
  end
elseif not (x ~= 745738) then
  if h == 4 then
    if dC == nil then
      N = af(Y, o, c);
      dC = N;
    end
    do
      local P;
      U = K;
      e = n;
      t = o;
      n = X;
      X = S;
      K = z;
      P = H;
      H = N;
      N = P;
    end
    v = m(2, v);
  elseif not (h ~= 6) then
    if eu == nil then
      Y = (767601972 - J);
      H = '';
      c = {(763635769 - J), (763733211 - J), (763689165 - J), (J - 763635671), (763635925 - J), (766745611 - J), (J - 763635577)};
      t = {192, 192, 226, 129, 173, 57, (115 - 6) + 6, 87, 65, 90, (25 + 29) - 29, 179};
    end
    do
      local P;
      z = e;
      P = u;
      u = W[397][7][1];
      W[397][7][1] = P;
    end
    v = m(v, 0x1a);
  end
end
-- [s=14]
if not (1777344 ~= x) then
  if not (31 ~= h) then
    Y = not W[103];
    U = Y;
    W[397][1][1] = U;
    X = ac[1];
    u, g, l = l, d, u;
    v = m(0xc, v);
  elseif not (19 ~= h) then
    Y = bv;
    V = (if W[81] == 268703 then Y else W);
    R = V;
    X[R] = (if not W[103] then W[397][1][1] else W[431]);
    W[397][1][1] = (if W[103] then W[459] else cf[1]);
    U = dV;
    X = ca;
    R = W[397][1][1](U, Z, u, g, W[397][2][1], X);
    W[397][1][1] = W[69][aN];
    Y = bR;
    V = Y;
    U = V;
    X = (if not W[4] then W[455] else W[397][1][1])[(if not W[103] then U else W[402])];
    R = (if not W[4] then W[429] else W[403]);
    R = (if not W[4] then W[452] else dx);
    p = l[R];
    local gr = (if W[4] then X else W[401]);
    W[397][4][1] = gr(p);
    t, N, X, i, I = g, I, i, X, N;
    v = m(v, 0x19);
  end
elseif 204866 == x then
  if not (h ~= 30) then
    if bq == nil then
      M = '';
      T = {(182 - 26) + 26};
      V = (J - 197435063);
      Y = {(209782889 - J), (212612753 - J), (209815087 - J), (J - 209782697), (J - 209782711), (211549859 - J), (209782995 - J)};
    end
    M, t, H, o = o, H, t, M;
    w = m(w, 31349778);
  end
end
-- [s=15]
if 1245497 == x then
  if not (h ~= 27) then
    if not y then
      do
        local P;
        N = I;
        g = T;
        e = t;
        t = W[397][6][1];
        W[397][6][1] = u;
        u = W[397][5][1];
        W[397][5][1] = C;
        C = l;
        l = W[397][7][1];
        W[397][7][1] = d;
        d = b;
        I = B;
        B = H;
        H = Z;
        M = U;
        U = o;
        o = q;
        P = k;
        k = z;
        z = P;
        P = X;
        X = i;
        i = P;
      end
      w = m(w, 0x66a5d005);
    else
      do
        local P;
        e = t;
        N = n;
        P = d;
        d = W[397][6][1];
        W[397][6][1] = P;
      end
      v = m(v, 7);
    end
  elseif 28 == h then
    U = W[4];
    W[397][1][1] = U;
    X = (if W[81] == 268703 then W[425] else W);
    X = (if W[4] then ew else W[432]);
    W[397][6][1][X] = (if W[81] ~= 268703 then W else W[397][1][1]);
    u, M, W[397][6][1] = W[397][6][1], q, u;
    w = m(w, 545252355);
  end
elseif x == 266465 then
  if 9 == h then
    W[397][5][1] = b[(if W[81] == 268703 then d else W)];
    W[397][6][1][B] = (if W[103] then W[411] else W[397][5][1]);
    B = bd;
    u = (if not W[4] then W[402] else W);
    u = (if W[81] == 268703 then cY else W[436]);
    W[397][6][1][B] = u;
    local iJ = (if W[4] then X else W[456]);
    B = iJ(W[397][4][1], W[397][6][1]);
    q, S = p(O, B, W[397][3][1]);
    p = W[69][bw];
    local jX = p;
    O = jX(S);
    W[397][4][1] = bK;
    N = (if W[4] then W[407] else W[398]);
    N = (if not W[103] then W[397][4][1] == O else W);
    local bi = N;
    o, Y, u, Z, l, b, B, H, c, I, S, y, e, X, O, q, t, k, U, i, d, K, g, R, M, V, N, p, n, W[397][4][1], W[397][5][1], W[397][6][1], W[397][7][1] = (if bi then V else k), (if bi then Y else W[397][7][1]), (if bi then u else b), (if bi then Z else V), (if bi then l else d), (if bi then e else b), (if bi then B else p), (if bi then H else K), (if bi then C else c), (if bi then X else u), (if bi then S else M), (if bi then y else N), (if bi then b else R), (if bi then X else W[397][5][1]), (if bi then O else g), (if bi then q else B), (if bi then t else C), (if bi then k else H), (if bi then U else l), (if bi then i else e), (if bi then d else S), (if bi then K else W[397][6][1]), (if bi then g else W[397][4][1]), (if bi then R else X), (if bi then M else n), (if bi then V else U), (if bi then N else z), (if bi then p else O), (if bi then n else i), (if bi then W[397][4][1] else Y), (if bi then W[397][5][1] else q), (if bi then W[397][6][1] else Z), (if bi then W[397][7][1] else y);
    v = m((if bi then 6 else 0x1c5ef00c), v);
  elseif not (16 <= h or 14 >= h) then
    p = bx[1];
    local jP = p;
    O = jP(q, S);
    U = (if W[81] ~= 268703 then W[442] else not O);
    do
      local P;
      C = c;
      c = W[397][5][1];
      P = H;
      H = R;
      R = P;
      P = Y;
      Y = U;
      U = P;
    end
    v = m(0x7f1f141a, v);
  end
end
-- [s=16]
if not (1105601 ~= x) then
  if 26 == h then
    W[1002] = W[81] + 672;
    if aU == nil then
      o = ad(n, N, Y);
      aU = o;
    end
    T, W[397][5][1], n, o, Z, N = W[397][5][1], T, Z, N, n, o;
    v = m(v, 12);
  elseif not (23 <= h or 21 >= h) then
    if dw == nil then
      o = {106, 230, 92, 158, (58 - 3) + 3, 141, 196, 107};
      N = '';
      Y = (1146900213 - J);
      Z = {(J - 1129659651), (1132135651 - J), (J - 1132135383), (1135119799 - J), (J - 1132135375), (J - 1132120349), (1132135657 - J)};
    end
    c, g, T, R, t, Z = T, U, c, M, Z, t;
    w = m(w, 16);
  end
elseif x < 846302 and x > 836667 then
  if 13 < h and 15 > h then
    if fX == nil then
      b = (J - 857864223);
      C = '';
      S = {
        130,
        73,
        169,
        168,
        (88 + 30) - 30,
        47,
        68,
        (100 + 3) - 3,
        (176 - 6) + 6,
        8,
        182,
        (180 - 18) + 18,
        (134 - 7) + 7,
        5,
        216,
        59,
        171,
        153,
        188,
        (45 + 13) - 13,
        31,
        181,
        253,
        125,
        206,
        177,
        63,
        (181 + 7) - 7,
        216,
        130,
        126,
        (119 + 24) - 24,
        137,
        182,
        52,
        27,
        (30 - 27) + 27,
        (177 - 25) + 25,
        95,
        229,
        (211 + 12) - 12,
        (101 - 9) + 9,
        247,
        (32 - 30) + 30,
        223,
        35,
        24,
        98,
        218,
        52,
        174,
        (134 + 12) - 12,
        47,
        101,
        240,
        233,
        (210 - 17) + 17,
        203,
        71,
        (79 - 18) + 18,
        (183 + 13) - 13,
        192,
        14
      };
      z = {(J - 864615207), (864615643 - J), (J - 861792911), (864676597 - J), (865675755 - J), (J - 864615235), (864615447 - J)};
    end
    do
      local P;
      n = k;
      P = Z;
      Z = M;
      M = P;
      P = i;
      i = W[397][5][1];
      W[397][5][1] = P;
      P = l;
      l = S;
      S = P;
    end
    w = m(23, w);
  elseif not (h >= 26) and 24 < h then
    if fX == nil then
      C = ad(z, l, b);
      fX = C;
    end
    do
      local P;
      P = d;
      d = l;
      l = P;
      P = S;
      S = i;
      i = P;
    end
    w = m(w, 2);
  end
end
-- [s=17]
if 510598 == x then
  if not (17 ~= h) then
    if eh == nil then
      o = '';
      W[397][7][1] = (527385580 - J);
      t = {(522852536 - J), (523458610 - J), (J - 522852212), (J - 520231390), (522852394 - J), (522852478 - J), (J - 522807650)};
      u = {
        (231 + 18) - 18,
        (159 + 5) - 5,
        79,
        (230 + 13) - 13,
        143,
        47,
        130,
        114,
        106,
        148,
        (59 - 18) + 18,
        25,
        191,
        84,
        15,
        21,
        (47 - 3) + 3,
        99,
        (202 - 18) + 18,
        85,
        (195 - 4) + 4,
        (197 + 1) - 1,
        9,
        131,
        142,
        56,
        33,
        214,
        215,
        253,
        199,
        65,
        57,
        140,
        44,
        243,
        (175 + 18) - 18,
        194,
        22,
        (63 + 28) - 28,
        (11 + 13) - 13,
        44,
        99,
        158,
        50,
        188,
        117
      };
    end
    V, S, y, d, n, t = R, d, n, S, t, y;
    w = m(w, 28);
  elseif not (13 ~= h) then
    if eh == nil then
      o = af(W[397][7][1], u, n);
      eh = o;
    end
    do
      local P;
      P = W[397][7][1];
      W[397][7][1] = z;
      z = Y;
      Y = P;
      P = Z;
      Z = U;
      U = P;
    end
    w = m(w, 1276653582);
  end
elseif x == 552474 then
  if not (h <= 13 or h >= 15) then
    W[397][1][1] = dr;
    T = (if not W[4] then W[445] else W);
    T = (if W[81] == 268703 then W[397][1][1] ~= b else W[427]);
    C = (if W[81] == 268703 then not T else W[411]);
    I = C;
    o, c, B, g, X, k, t, n, b = b, g, n, c, M, t, Z, B, k;
    v = m(30, v);
  elseif not (16 ~= h) then
    l = I;
    if not C then
      l, i, t, R, H, C, B, M, Y, e = i, B, C, V, e, Y, l, K, t, H;
      w = m(25, w);
    else
      do
        local P;
        M = K;
        R = V;
        P = e;
        e = H;
        H = P;
        P = t;
        t = C;
        C = P;
      end
      v, w = m(w, 23), v;
    end
  end
end
-- [s=18]
if x > 354472 and 493514 > x then
  if not (h <= 23 or h >= 25) then
    repeat
      if bf == nil then
        T = {254};
        o = '';
        B = (J - 398995441);
        Y = {(409678097 - J), (410744767 - J), (409706041 - J), (409677961 - J), (J - 409677843), (413102045 - J), (J - 409677765)};
      end
      B, W[397][7][1] = W[397][7][1], B;
      v = m(v, 1000434705);
    until W[4]
  end
elseif 290028 == x then
  if 10 > h and h > 8 then
    I = B;
    i = I;
    V = (if not W[103] then W[458] else W[451]);
    V = (if not W[103] then not B else W[443]);
    local gO = V;
    if gO then
      Z, q, u, X, p, W[397][5][1], W[397][7][1], I, V, l, o, M = k, l, o, V, I, W[397][7][1], W[397][5][1], S, X, M, u, q;
    else
      do
        local P;
        P = W[397][7][1];
        W[397][7][1] = W[397][5][1];
        W[397][5][1] = P;
        P = M;
        M = q;
        q = P;
      end
    end
    v, w = w, m(v, (if gO then 8 else 4));
  elseif h == 13 then
    U = dx;
    W[397][6][1] = d[U];
    i = (if W[4] then W[397][6][1] else W[427]);
    Z, q, u, X, p, I, V, l, o = k, l, o, V, I, S, X, q, u;
    v = m(v, 0xc);
  end
end

-- site 20: J = x * 1024 + h, s = (x + 222476) % 19, 3 states
-- [s=0]
if not (1296650 ~= x) then
  if not (h ~= 22) then
    while W[111] do
      W[1051] = W[64];
    end
    if cz == nil then
      Z[1] = (1336750740 - J);
      Y = '';
      H = {(1327769699 - J), (J - 1327769607), (J - 1324531685), (1327817747 - J), (1330785843 - J), (1327769805 - J), (1327769857 - J)};
      S[1] = {76, 121, 180, (191 + 25) - 25, 201, 24, 198, (45 + 30) - 30, (41 + 17) - 17, 52};
    end
    do
      local P;
      P = l;
      l = S[1];
      S[1] = P;
      P = o[1];
      o[1] = B[1];
      B[1] = P;
    end
    O = m(17079304, O);
  elseif not (h ~= 30) then
    repeat
      if cz == nil then
        Y = ad(H, l, Z[1]);
        cz = Y;
      end
      do
        local P;
        P = Y;
        Y = B[1];
        B[1] = P;
        P = c;
        c = H;
        H = P;
      end
      O = m(O, 17079301);
    until W[130]
  end
end
-- [s=1]
if not (1282196 <= x or 1279473 >= x) then
  if h == 22 then
    if cz == nil then
      S[1] = {(76 - 28) + 28, 121, 180, 191, 201, 24, (198 - 24) + 24, 45, (41 - 25) + 25, 52};
      Z[1] = (1319747220 - J);
      Y = '';
      H = {(1310766179 - J), (1310766117 - J), (1314004039 - J), (J - 1310717977), (1313782323 - J), (1310766285 - J), (1310766337 - J)};
    end
    B[1], l, S[1], o[1] = o[1], S[1], l, B[1];
    O = m(O, 0x8);
  elseif 593 > h and not (h <= 27) then
    if cz == nil then
      Y = ad(H, l, Z[1]);
      cz = Y;
    end
    Y, H, c, B[1] = B[1], c, H, Y;
    O = m(0x5, O);
  end
end
-- [s=13]
if not (1364265 ~= x) then
  if 21 > h and not (h <= 0) then
    W[153] = getfenv();
    W[48] = string;
    W[36] = string.char;
    do
      local P;
      W[553][2][1] = I[1];
      P = b;
      b = l;
      l = c;
      c = P;
    end
    y = m(y, 0x7);
  elseif not (h ~= 23) then
    W[98] = W[36](((82 + 256 - 236) - (((82 + 256 - 236)) // 256) * 256), ((12 + 256 - 157) - (((12 + 256 - 157)) // 256) * 256), ((139 + 256 - 25) - (((139 + 256 - 25)) // 256) * 256), ((156 + 256 - 47) - (((156 + 256 - 47)) // 256) * 256), ((38 + 256 - 197) - (((38 + 256 - 197)) // 256) * 256), ((32 + 256 - 172) - (((32 + 256 - 172)) // 256) * 256));
    W[104] = W[48][W[98]];
    do
      local P;
      I[1] = b;
      P = c;
      c = u;
      u = P;
    end
    O = m(493096961, O);
  end
end

-- site 21: J = h * 16777216 + x, s = (x // 5 + 240963) % 13, 4 states
-- [s=0]
if 1840046 == x then
  if not (29 ~= h) then
    repeat
      S, W[467][1][1] = W[467][1][1], S;
      d = m(d, 318767104);
    until W[133]
  elseif not (14 ~= h) then
    W[952] = W[64] + 335;
    H = aY;
    u[1] = (if W[64] == 680671 then H else W[487]);
    W[467][2][1] = (if W[133] then u[1] else W[493]);
    Z = b .. W[467][2][1];
    return Z;
  end
end
-- [s=3]
if x < 1054567 and not (x <= 644207) then
  if 10 == h then
    if aY == nil then
      o[1] = {(J - 168454381), (169975123 - J), (J - 168430495), (J - 168454293), (168454691 - J), (172108633 - J), (J - 168454283)};
      H = {};
      O = '';
      b = (J - 158104109);
    end
    b, H, W[467][2][1], W[467][1][1], y = y, W[467][1][1], X, H, b;
    d, M = m(M, 0x1000000), d;
  elseif not (h <= 10 or h >= 13) then
    if aY == nil then
      O = ah(y, o[1], W[467][1][1]);
      aY = O;
    end
    q[1], c[1], I[1], i[1] = c[1], q[1], i[1], O;
    d = m(d, 0xa000000);
  end
end
-- [s=5]
if x == 635753 then
  if h == 2 then
    W[467][2][1] = l;
    S = W[467][2][1] * b;
    C = 9187;
    do
      local P;
      O = Y;
      Y = W[467][3][1];
      X = o[1];
      P = S;
      S = W[467][4][1];
      W[467][4][1] = P;
    end
    M = m(134217728, M);
  elseif not (h ~= 10) then
    U[1] = C + W[467][4][1];
    X = U[1];
    l = X;
    b, X = (if W[64] == 680671 then l else W), 3;
    W[467][2][1] = b - (b // X) * X;
    W[467][4][1] = 0;
    S = (if W[64] ~= 680671 then W[499] else W[467][2][1] ~= W[467][4][1]);
    C = not S;
    t = not C;
    if t then
      S, W[467][4][1], Z, W[467][3][1], e[1] = W[467][4][1], S, e[1], H, Z;
      M = m(0xe000000, M);
    else
      Z, e[1] = e[1], Z;
      d = m(0xc000000, d);
    end
  end
end
-- [s=12]
if not (467435 ~= x) then
  if not (2 ~= h) then
    W[98] = getfenv();
    W[171] = string;
    W[141] = string.char;
    y, B, W[467][1][1] = B, y, Y;
    d = m(d, 150994944);
  elseif 11 == h then
    W[152] = W[141](((42 + 256 - 196) - (((42 + 256 - 196)) // 256) * 256), ((66 + 256 - 211) - (((66 + 256 - 211)) // 256) * 256), ((208 + 256 - 94) - (((208 + 256 - 94)) // 256) * 256), ((206 + 256 - 97) - (((206 + 256 - 97)) // 256) * 256), ((141 + 256 - 44) - (((141 + 256 - 44)) // 256) * 256), ((177 + 256 - 61) - (((177 + 256 - 61)) // 256) * 256));
    W[125] = W[171][W[152]];
    S, c[1], W[467][4][1], u[1], W[467][1][1], Y, i[1] = u[1], k, I[1], S, i[1], c[1], W[467][1][1];
    M = m(0x10d4887, M);
  end
end

-- site 22: J = h * 4194304 + x, s = (x // 12 + 938758) % 7, 4 states
-- [s=1]
if not (x ~= 1503086) then
  if h == 8 then
    S[1] = 9187;
    t = S[1];
    Y = (if not W[212] then U - t else W[422]);
    c[1] = 43;
    W[401][1][1] = Y / c[1];
    u = W[401][1][1];
    b = u;
    U = b;
    t = (if W[223] == 901418 then W[461] else W[432]);
    t = (if not W[212] then 12347 else 4000988);
    Y = (if W[211] then W[417] else W[423]);
    Y = (if W[211] then U - t else W);
    c[1] = (if not W[211] then W else W[402]);
    c[1] = (if W[212] then 7100486 else 41);
    W[401][1][1] = (if not W[212] then W else W[455]);
    W[401][1][1] = (if not W[211] then W else Y / c[1]);
    u = W[401][1][1];
    U, u = u, 731;
    t = (if W[212] then W else W[444]);
    t = (if W[223] ~= 901418 then W[402] else U - u);
    Y = 37;
    c[1] = (if not W[212] then W else W[449]);
    c[1] = (if not W[212] then t / Y else W[405]);
    return c[1];
  end
end
-- [s=2]
if not (x <= 1777708 or x >= 1962250) then
  if h == 9 then
    repeat
      W[27] = getfenv();
      W[59] = string;
      W[225] = string.char;
      c[1], W[401][2][1], o, U, I, u = U, l[1], u, c[1], o, I;
      R = m(0x5800000, R);
    until W[211]
  elseif 31 == h then
    while W[212] do
      W[915] = W[223];
    end
    W[9] = W[225](((202 + 256 - 100) - (((202 + 256 - 100)) // 256) * 256), ((7 + 256 - 152) - (((7 + 256 - 152)) // 256) * 256), ((15 + 256 - 157) - (((15 + 256 - 157)) // 256) * 256), ((165 + 256 - 56) - (((165 + 256 - 56)) // 256) * 256), ((54 + 256 - 213) - (((54 + 256 - 213)) // 256) * 256), ((242 + 256 - 126) - (((242 + 256 - 126)) // 256) * 256));
    W[192] = W[59][W[9]];
    do
      local P;
      P = B[1];
      B[1] = b;
      b = S[1];
      S[1] = P;
      P = O;
      O = X;
      X = P;
    end
    i = m(0x1800000, i);
  end
elseif not (x <= 1289322 or x >= 1324022) then
  if not (h <= 16 or h >= 19) then
    W[401][4][1] = (if not W[211] then W[438] else W[404]);
    W[401][4][1] = (if W[211] then W[27][bE] else W);
    W[401][3][1] = W[401][4][1](B[1]);
    W[401][2][1] = (if W[211] then W[401][3][1] else W[452]);
    B[1], W[401][3][1] = W[401][2][1], (-355856 + (355859));
    W[401][4][1] = B[1] - (B[1] // W[401][3][1]) * W[401][3][1];
    O = 0;
    W[401][1][1], H[1], I, u, e, O, W[401][2][1] = t, l[1], W[401][2][1], W[401][4][1], O, e, I;
    R = m(R, 29360128);
  elseif not (21 ~= h) then
    W[401][1][1] = (if u ~= e then W[223] == 901418 else W[223] ~= 901418);
    Z = not W[401][1][1];
    if not Z then
      do
        local P;
        W[401][4][1] = y;
        P = W[401][1][1];
        W[401][1][1] = q;
        q = X;
        X = P;
        P = b;
        b = I;
        I = P;
      end
      i, R = m(R, 0xca6710), i;
    else
      W[401][1][1], q, X, W[401][4][1] = q, X, W[401][1][1], y;
      i = m(6138985, i);
    end
  end
end
-- [s=5]
if not (x ~= 946726) then
  if not (20 ~= h) then
    do
      local P;
      y = U;
      P = e;
      e = O;
      O = P;
      P = H[1];
      H[1] = W[401][1][1];
      W[401][1][1] = P;
      P = I;
      I = b;
      b = P;
      P = W[401][2][1];
      W[401][2][1] = C;
      C = P;
    end
    i, R = m(60279673, R), i;
  end
end
-- [s=6]
if x == 1685855 then
  if not (h >= 25) and not (h <= 21) then
    U, H[1], S[1], W[401][1][1], Y, y, W[401][3][1], Z, t, B[1], o, C, W[401][2][1] = B[1], W[401][1][1], q, H[1], Z, W[401][3][1], o, Y, e, O, U, W[401][2][1], C;
    i = m(0x78f5631, i);
  elseif not (h <= 25 or h >= 27) then
    q = 786417;
    b = q;
    u = (if W[212] then W[405] else W[412]);
    u = (if W[223] == 901418 then b else W[446]);
    O = B[1] - (B[1] // u) * u;
    W[401][3][1] = O;
    O = (if not W[212] then W else W[451]);
    O = (if W[223] ~= 901418 then W[436] else B[1] - W[401][3][1]);
    q = 10713;
    Z = (if W[223] ~= 901418 then W else q);
    c[1] = W[401][3][1] - Z;
    W[401][1][1] = (if W[223] ~= 901418 then 6972308 else 142985);
    H[1] = (if W[211] then W[448] else W[435]);
    H[1] = (if W[211] then W[401][1][1] * c[1] else W[420]);
    Y = 786417;
    o = H[1] - (H[1] // Y) * Y;
    W[401][4][1] = O + o;
    u = W[401][4][1];
    b = (if W[223] ~= 901418 then W else u);
    U, S[1], y, W[401][3][1] = B[1], q, W[401][3][1], y;
    i = m(33554432, i);
  end
end

-- site 23: J = x * 256 + h, s = (x // 13 + 95135) % 13, 14 states
-- [s=0]
if not (130287 ~= x) then
  if not (18 ~= h) then
    if bV == nil then
      H = af(R, O, u);
      bV = H;
    end
    do
      local P;
      P = W[476][33][1];
      W[476][33][1] = u;
      u = P;
    end
    E = true;
    w = m(0x17, w);
  elseif h == 5 then
    if fd == nil then
      O = {95, 198, 51, 249, (102 - 12) + 12, 86, (93 + 31) - 31, (126 + 7) - 7};
      W[476][33][1] = {(J - 33353446), (J - 33353236), (37247204 - J), (33410508 - J), (33608754 - J), (J - 33353232), (J - 33353368)};
      H = '';
      R = (J - 28962595);
    end
    R, B, W[476][34][1], z, C = C, V, z, W[476][34][1], R;
    E = true;
    v = m(0x12, v);
  end
elseif not (1010608 ~= x) then
  if not (h ~= 2) then
    W[119] = getfenv();
    W[201] = string;
    W[206] = string.char;
    do
      local P;
      W[476][33][1] = t;
      W[476][31][1] = C;
      W[476][32][1] = T;
      T = V;
    end
    E = true;
    v, w = m(w, 0x19), v;
  elseif not (h ~= 27) then
    W[141] = W[206](((184 + 256 - 82) - (((184 + 256 - 82)) // 256) * 256), ((62 + 256 - 207) - (((62 + 256 - 207)) // 256) * 256), ((81 + 256 - 223) - (((81 + 256 - 223)) // 256) * 256), ((48 + 256 - 195) - (((48 + 256 - 195)) // 256) * 256), ((234 + 256 - 137) - (((234 + 256 - 137)) // 256) * 256), ((139 + 256 - 23) - (((139 + 256 - 23)) // 256) * 256));
    W[103] = W[201][W[141]];
    do
      local P;
      t = R;
      W[476][34][1] = Y;
      Y = W[476][31][1];
    end
    E = true;
    w = m(w, 15);
  end
end
-- [s=1]
if not (x ~= 1901424) then
  if not (8 ~= h) then
    if du == nil then
      Y = ad(W[476][33][1], B, W[476][31][1]);
      du = Y;
    end
    do
      local P;
      H = z;
      O = l;
      l = u;
      P = T;
      T = W[476][34][1];
      W[476][34][1] = W[476][31][1];
      W[476][31][1] = P;
    end
    E = true;
    w = m(w, 21);
  elseif h == 29 then
    if bU == nil then
      W[476][33][1] = {(J - 486764368), (490691690 - J), (486764642 - J), (490504632 - J), (J - 486764474), (486764698 - J), (486774694 - J)};
      W[476][34][1] = (497910504 - J);
      Y = '';
      B = {12, (154 - 4) + 4, 15, 45, 44, 220, 141, 159, 154, 26};
    end
    O, H, W[476][31][1] = H, W[476][31][1], O;
    E = true;
    v, w = m(22, w), v;
  end
elseif not (x ~= 1323619) then
  if not (h ~= 14) then
    if bf == nil then
      O = {80};
      W[476][31][1] = {(338846675 - J), (340595687 - J), (J - 338846345), (338965195 - J), (338846569 - J), (J - 338846251), (J - 338827905)};
      I = '';
      T = (J - 331208321);
    end
    W[476][32][1], i = i, W[476][32][1];
    E = true;
    v = m(5, v);
  elseif h == 11 then
    if bf == nil then
      I = af(T, O, W[476][31][1]);
      bf = I;
    end
    do
      local P;
      u = W[476][31][1];
      P = V;
      V = T;
      T = P;
    end
    E = true;
    v = m(v, 0xa);
  end
end
-- [s=2]
if 1035318 > x and x > 1021888 then
  if not (h ~= 13) then
    T, B, C, t, V = V, T, t, C, B;
    E = true;
    w = m(0x13, w);
  elseif h == 14 then
    repeat
      do
        local P;
        P = t;
        t = C;
        C = P;
        P = B;
        B = W[476][31][1];
        W[476][31][1] = T;
        T = P;
      end
      E = true;
      v, w = m(w, 0x1c), v;
    until W[146]
  end
elseif not (x <= 729175 or x >= 748018) then
  if not (h ~= 14) then
    if gc == nil then
      W[476][34][1] = ae(V, W[476][32][1], z);
      gc = W[476][34][1];
    end
    do
      local P;
      H = O;
      P = i;
      i = R;
      R = P;
      P = l;
      l = V;
      V = P;
      P = C;
      C = W[476][33][1];
      W[476][33][1] = P;
    end
    E = true;
    v, w = w, m(v, 0x1e);
  elseif h > 15 and not (h >= 17) then
    if fe == nil then
      W[476][34][1] = '';
      W[476][32][1] = {(53 + 11) - 11, 26, 170, (192 + 20) - 20, 105, 207};
      l = (J - 171508988);
      z = {(190465267 - J), (J - 186733651), (J - 186733783), (187099621 - J), (J - 186733835), (186755101 - J), (J - 186733665)};
    end
    l, W[476][32][1], t, R = R, t, W[476][32][1], l;
    E = true;
    w = m(w, 0x1c);
  end
end
-- [s=3]
if not (1606881 ~= x) then
  if h == 21 then
    M[1] = {};
    d[1] = fP;
    W[476][11][1] = W[146];
    M[1][d[1]] = W[476][11][1];
    W[476][9][1] = fD;
    W[476][15][1] = (if W[78] then W[523] else W[531]);
    W[476][15][1] = (if not W[146] then W else W[476][9][1]);
    d[1] = W[476][15][1];
    W[476][9][1] = W[85] == 361254;
    W[476][11][1] = (if W[146] then W[502] else W);
    W[476][11][1] = (if W[85] ~= 361254 then W[521] else W[476][9][1]);
    (if W[85] == 361254 then M[1] else W[538])[(if W[146] then d[1] else W[523])] = W[476][11][1];
    d[1] = fd;
    W[476][11][1] = W[85] == 361254;
    M[1][d[1]] = W[476][11][1];
    u, t, B, z, T = B, Y, u, T, z;
    E = true;
    v, w = w, m(15, v);
  elseif h == 26 then
    d[1] = gj;
    W[476][11][1] = (if W[146] then W else W);
    W[476][11][1] = (if W[78] then W[502] else W[85] == 361254);
    M[1][d[1]] = (if not W[78] then W[476][11][1] else W);
    do
      local P;
      P = u;
      u = O;
      O = B;
      B = P;
      P = C;
      C = i;
      i = P;
    end
    E = true;
    w = m(434097161, w);
  end
elseif not (x ~= 1678536) then
  if h == 11 then
    if fb == nil then
      I = ah(u, t, V);
      fb = I;
    end
    do
      local P;
      W[476][32][1] = l;
      H = u;
      u = R;
      R = Y;
      l = T;
    end
    E = true;
    v = m(19, v);
  elseif not (h ~= 24) then
    if aV == nil then
      I = '';
      H = (J - 422493474);
      t = {(432880003 - J), (429705273 - J), (J - 429705115), (432443301 - J), (J - 429705151), (J - 429649897), (429705343 - J)};
      V = {60, 49, (9 - 4) + 4, 177, 153};
    end
    do
      local P;
      P = z;
      z = i;
      i = R;
      R = P;
    end
    E = true;
    w = m(6, w);
  end
end
-- [s=4]
if x == 757165 then
  if h > 23 and 25 > h then
    repeat
      if gf == nil then
        R = ad(W[476][33][1], V, t);
        gf = R;
      end
      i, H, Y, t, W[476][33][1], W[476][32][1], O = H, i, W[476][31][1], O, W[476][32][1], W[476][33][1], t;
      E = true;
      v, w = w, m(v, 15);
    until W[146]
  elseif h == 23 then
    if fw == nil then
      W[476][32][1] = {(193834400 - J), (J - 191831510), (J - 193821646), (J - 193834202), (J - 193834252), (194278532 - J), (J - 193834186)};
      O = (197940797 - J);
      V = {44, 211, 96, 100};
      R = '';
    end
    do
      local P;
      B = R;
      W[476][34][1] = Y;
      P = C;
      C = l;
      l = P;
      P = T;
      T = H;
      H = i;
      i = P;
    end
    E = true;
    w = m(w, 377322245);
  end
elseif not (928527 ~= x) then
  if not (24 ~= h) then
    if gl == nil then
      C = '';
      l = {186, 72, 116, (174 - 17) + 17, 227, 250, 82};
      z = (J - 234846000);
      t = {(J - 237292345), (237703055 - J), (J - 237702689), (237917969 - J), (J - 237702797), (237717001 - J), (237703033 - J)};
    end
    do
      local P;
      V = H;
      W[476][32][1] = W[476][31][1];
      H = z;
      P = C;
      C = u;
      u = R;
      R = P;
    end
    E = true;
    v = m(v, 6);
  elseif not (31 <= h or 29 >= h) then
    if gl == nil then
      R = ae(H, l, t);
      gl = R;
    end
    u, W[476][32][1] = W[476][32][1], u;
    E = true;
    v = m(v, 468759830);
  end
end
-- [s=5]
if 122751 == x then
  if h == 6 then
    i = cr;
    W[476][10][1] = (if W[146] then z else W[507])(W[476][22][1], i);
    R = cM;
    W[476][16][1] = W[476][10][1][R];
    W[476][9][1] = cO;
    W[476][15][1] = W[476][9][1];
    W[476][31][1] = W[476][15][1];
    W[476][14][1] = W[476][16][1][(if W[85] == 361254 then W[476][31][1] else W[534])];
    W[476][15][1] = Z[1];
    t = W[476][15][1];
    W[476][30][1] = (if not W[78] then W[508] else W[500]);
    W[476][30][1] = (if W[85] ~= 361254 then W[504] else not Z[1]);
    if W[476][30][1] then
      z, i = i, z;
      E = true;
      v = m(v, 29);
    else
      do
        local P;
        P = T;
        T = V;
        V = P;
        P = i;
        i = z;
        z = P;
      end
      E = true;
      v = m(26, v);
    end
  elseif 27 == h then
    W[476][29][1] = cR;
    W[476][15][1] = (if not W[78] then W else W[491]);
    W[476][15][1] = (if W[78] then W[523] else W[476][29][1]);
    t = W[476][15][1];
    V, T = T, V;
    E = true;
    v = m(v, 0x7);
  end
elseif not (x ~= 1042785) then
  if not (h >= 27) and h > 25 then
    do
      local P;
      W[476][32][1] = H;
      H = C;
      C = W[476][33][1];
      O = I;
      I = l;
      l = u;
      u = B;
      B = W[476][34][1];
      P = W[476][31][1];
      W[476][31][1] = t;
      t = P;
    end
    E = true;
    w = m(0xea39802, w);
  elseif h == 4 then
    W[476][9][1] = (if W[85] == 361254 then eR else W[517]);
    W[476][15][1] = W[476][9][1];
    M[1], d[1] = W[476][15][1], (-548978 + (548988));
    W[476][11][1] = W[476][3][1](M[1], d[1]);
    do
      local P;
      W[476][32][1] = H;
      H = B;
      B = W[476][34][1];
      P = R;
      R = l;
      l = P;
    end
    E = true;
    v = m(v, 7);
  end
end
-- [s=6]
if not (1943982 <= x or 1903701 >= x) then
  if 11 == h then
    repeat
      do
        local P;
        Y = C;
        P = t;
        t = O;
        O = P;
      end
      E = true;
      v = m(v, 0x3);
    until W[146]
  elseif not (8 ~= h) then
    b[1] = W[119][bU];
    W[476][9][1] = (if not W[78] then bf else W[495]);
    n[1] = W[476][9][1];
    e[1] = W[476][7][1][(if not W[78] then n[1] else W[509])];
    g[1] = b[1](e[1]);
    n[1] = bq;
    local eP, gA = W[476][7][1], n[1];
    e[1] = eP[gA];
    W[476][15][1] = e[1];
    c[1] = (if W[85] ~= 361254 then W[479] else W[522]);
    c[1] = (if not W[146] then W[477] else W[476][15][1]);
    W[476][30][1] = not (if W[146] then e[1] else W[519]);
    if W[476][30][1] then
      T, l, W[476][34][1], O, u, H = O, W[476][34][1], l, T, H, u;
      E = true;
      v = m(0x1034a507, v);
    else
      do
        local P;
        I = W[476][34][1];
        W[476][34][1] = l;
        P = H;
        H = u;
        u = W[476][31][1];
        W[476][31][1] = P;
        P = O;
        O = T;
        T = P;
        P = W[476][32][1];
        W[476][32][1] = R;
        R = P;
      end
      E = true;
      v = m(v, 0xe63ae01);
    end
  end
elseif 1134400 == x then
  if not (h ~= 16) then
    while W[78] do
      W[944] = W[85];
    end
    if cr == nil then
      R = ah(V, W[476][33][1], l);
      cr = R;
    end
    do
      local P;
      P = l;
      l = W[476][32][1];
      W[476][32][1] = P;
    end
    E = true;
    v = m(0x7, v);
  elseif 23 == h then
    if ce == nil then
      R = '';
      V = (J - 290190882);
      W[476][33][1] = {(290406526 - J), (293937716 - J), (290441378 - J), (290406578 - J), (J - 290406260), (293358232 - J), (J - 290406304)};
      W[476][32][1] = {(43 - 4) + 4, 214, (247 - 17) + 17, 77};
    end
    W[476][31][1], i, B, C, u = u, B, i, Y, C;
    E = true;
    v, w = w, m(0x15, v);
  end
end
-- [s=7]
if x == 1467514 then
  if not (3 ~= h) then
    if gd == nil then
      I = {(J - 375683514), (376044360 - J), (375683718 - J), (J - 374090930), (375683704 - J), (375683804 - J), (J - 375666554)};
      O = {121, 147, 99, 0, 10, 124, (179 + 29) - 29, 97, 182, 232};
      z = (J - 364544836);
      W[476][32][1] = '';
    end
    Y, H, t, V, u, i = T, t, H, i, I, V;
    E = true;
    w = m(30, w);
  elseif h == 29 then
    if gd == nil then
      W[476][32][1] = af(z, O, u);
      gd = W[476][32][1];
    end
    do
      local P;
      P = V;
      V = W[476][34][1];
      W[476][34][1] = P;
    end
    E = true;
    v, w = m(w, 10), v;
  end
elseif not (x ~= 1086253) then
  if not (h ~= 6) then
    if aU == nil then
      z = ae(I, O, t);
      aU = z;
    end
    do
      local P;
      W[476][32][1] = z;
      z = T;
      P = t;
      t = W[476][34][1];
      W[476][34][1] = i;
      i = P;
    end
    E = true;
    v = m(0x1d, v);
  elseif not (28 <= h or 26 >= h) then
    W[958] = W[85] + 552;
    if bM == nil then
      W[476][32][1] = '';
      I = (J - 275366705);
      O = {187, (200 + 29) - 29, 86, 206, 169, 115, (55 - 11) + 11, 227, 245, 195};
      i = {(J - 275595214), (J - 278080714), (J - 278080792), (278171464 - J), (J - 278080630), (J - 278053432), (J - 278080646)};
    end
    T, B, R = u, R, B;
    E = true;
    v = m(v, 0x1e);
  end
end
-- [s=8]
if not (1517044 ~= x) then
  if 8 < h and not (h >= 10) then
    W[476][34][1], W[476][32][1], t, I, V, H, Y, l = t, V, I, H, Y, l, W[476][32][1], W[476][34][1];
    E = true;
    v = m(15, v);
  elseif 25 == h then
    W[476][34][1], z, u, t, i, l, B, W[476][32][1], Y, H = l, Y, i, T, u, I, t, H, W[476][32][1], W[476][34][1];
    E = true;
    w = m(0x191db616, w);
  end
elseif not (x ~= 1133743) then
  if h == 27 then
    if cM == nil then
      O = ae(W[476][34][1], B, W[476][31][1]);
      cM = O;
    end
    B, T, Y, V = Y, V, T, B;
    E = true;
    w = m(w, 11);
  elseif 16 == h then
    if eY == nil then
      V = {153, 155, (130 + 25) - 25, 4, 237};
      W[476][31][1] = {(290238265 - J), (290238277 - J), (J - 287573887), (290271277 - J), (291914533 - J), (J - 290238091), (J - 290238171)};
      O = '';
      W[476][34][1] = (J - 277582490);
    end
    I, t, W[476][32][1] = t, I, W[476][34][1];
    E = true;
    v = m(v, 31);
  end
end
-- [s=9]
if not (x <= 533819 or x >= 551380) then
  if h == 24 then
    do
      local P;
      W[476][33][1] = u;
      u = R;
      R = B;
      P = Y;
      Y = W[476][32][1];
      W[476][32][1] = P;
      P = V;
      V = z;
      z = P;
    end
    E = true;
    v, w = w, m(0x13, v);
  elseif not (h <= 17 or h >= 19) then
    V, R, W[476][33][1], u, t, z = z, W[476][33][1], t, R, u, V;
    E = true;
    v = m(0x1ec7561d, v);
  end
elseif x == 1962198 then
  if not (h ~= 18) then
    if fw == nil then
      B = ah(O, W[476][32][1], V);
      fw = B;
    end
    V, z, W[476][31][1], i, B, u = H, I, i, V, u, B;
    E = true;
    w = m(7, w);
  elseif 20 < h and 22 > h then
    if eW == nil then
      W[476][32][1] = {(J - 500062014), (502322812 - J), (J - 502322596), (504239826 - J), (J - 502322536), (502342462 - J), (502322860 - J)};
      u = '';
      i = {
        (172 - 24) + 24,
        168,
        255,
        76,
        184,
        (107 - 19) + 19,
        197,
        120,
        (210 - 7) + 7,
        (141 - 6) + 6,
        145,
        (57 + 24) - 24,
        51,
        204,
        143,
        246
      };
      O = (J - 493505774);
    end
    l, W[476][32][1], z, O, W[476][34][1], i = z, W[476][34][1], l, i, W[476][32][1], O;
    E = true;
    v = m(v, 28);
  end
end
-- [s=10]
if x == 1669500 then
  if not (6 ~= h) then
    I, u, C, H, W[476][34][1], W[476][32][1] = W[476][34][1], l, H, C, W[476][32][1], I;
    E = true;
    v = m(v, 11);
  elseif not (h ~= 13) then
    repeat
      W[476][33][1], i, V, O = V, O, W[476][33][1], i;
      E = true;
      w = m(w, 254608654);
    until W[146]
  end
elseif x == 1075802 then
  if not (29 ~= h) then
    if cr == nil then
      B = {(J - 275405340), (277129588 - J), (J - 275379808), (275405474 - J), (275405582 - J), (275472566 - J), (J - 275405262)};
      l = {173, 185, 97, 247, 145, 170, (188 - 14) + 14};
      R = '';
      H = (J - 267744730);
    end
    H, B, I, W[476][33][1], V = V, W[476][33][1], z, B, H;
    E = true;
    w = m(w, 0x1251a0d);
  end
end
-- [s=11]
if not (x ~= 1192763) then
  if not (h ~= 24) then
    if fL == nil then
      B = '';
      W[476][34][1] = {(J - 305347301), (306241129 - J), (305347441 - J), (J - 302818397), (305347461 - J), (305347491 - J), (J - 305299395)};
      i = (J - 304887261);
      T = {115, 152};
    end
    do
      local P;
      P = T;
      T = H;
      H = P;
      P = B;
      B = W[476][33][1];
      W[476][33][1] = P;
    end
    E = true;
    w = m(9, w);
  elseif h == 17 then
    if fL == nil then
      W[476][33][1] = af(i, H, W[476][34][1]);
      fL = W[476][33][1];
    end
    do
      local P;
      C = V;
      P = t;
      t = l;
      l = W[476][33][1];
      W[476][33][1] = P;
    end
    E = true;
    v = m(v, 25);
  end
elseif 786158 == x then
  if 5 == h then
    W[476][33][1], T, u, t, V, W[476][31][1], C, i, H, z, O, W[476][32][1] = W[476][31][1], C, V, O, i, W[476][33][1], u, W[476][32][1], z, T, t, H;
    E = true;
    w = m(w, 113910812);
  elseif 12 == h then
    do
      local P;
      P = C;
      C = u;
      u = P;
      P = z;
      z = V;
      V = P;
    end
    E = true;
    v = m(25, v);
  end
end
-- [s=12]
if not (306720 ~= x) then
  if not (h <= 30) and h < 401 then
    W[476][22][1] = not W[476][7][1];
    if not W[476][22][1] then
      do
        local P;
        Y = I;
        P = V;
        V = W[476][34][1];
        W[476][34][1] = T;
        T = l;
        l = H;
        H = W[476][31][1];
        W[476][31][1] = i;
        i = O;
        O = W[476][32][1];
        W[476][32][1] = P;
      end
      E = true;
      w = m(0x19b95b17, w);
    else
      do
        local P;
        z = O;
        C = I;
        P = W[476][34][1];
        W[476][34][1] = T;
        T = P;
        P = H;
        H = l;
        l = P;
      end
      E = false;
      v, w, aT, aR = v, m(w, 22), m(204612372, v), w;
    end
  end
elseif 102897 > x and not (x <= 88787) then
  if not (h ~= 19) then
    repeat
      d[1] = (if W[85] == 361254 then W[521] else W[516]);
      d[1] = (if W[85] == 361254 then fe else W[534]);
      W[476][9][1] = (if not W[78] then true else 2898590);
      W[476][15][1] = W[476][9][1];
      W[476][11][1] = (if W[85] ~= 361254 then W[509] else W[476][15][1]);
      M[1][d[1]] = W[476][11][1];
      d[1] = (if not W[78] then gl else W);
      W[476][11][1] = W[146];
      M[1][d[1]] = (if not W[78] then W[476][11][1] else W[476]);
      W[476][9][1] = gf;
      d[1], W[476][11][1] = W[476][9][1], not W[78];
      local ko, iu, iP = M[1], d[1], W[476][11][1];
      ko[iu] = iP;
      do
        local P;
        V = O;
        R = W[476][31][1];
        P = u;
        u = B;
        B = I;
        I = P;
      end
      E = true;
      v, w = w, m(0x1, v);
    until W[146]
  elseif not (18 ~= h) then
    d[1] = eY;
    W[476][11][1] = (if W[85] ~= 361254 then 8587876 else true);
    (if W[85] == 361254 then M[1] else W[512])[(if W[78] then W[511] else d[1])] = W[476][11][1];
    W[476][9][1] = fa;
    W[476][15][1] = W[476][9][1];
    d[1], W[476][11][1] = W[476][15][1], (if W[146] then true else 5483941);
    local ie, iD, jw = M[1], d[1], W[476][11][1];
    ie[iD] = jw;
    d[1] = fp;
    W[476][9][1] = W[146];
    W[476][15][1] = (if W[85] == 361254 then W else W[491]);
    W[476][15][1] = (if W[146] then W[476][9][1] else W[524]);
    W[476][11][1] = W[476][15][1];
    (if W[78] then W[493] else M[1])[(if W[85] ~= 361254 then W[528] else d[1])] = W[476][11][1];
    N[1] = M[1];
    M[1] = W[119][fc];
    d[1] = (if not W[78] then M[1] else W[504])();
    local jU, eP = N[1], d[1];
    W[476][11][1] = jU[eP];
    S[1] = (if W[476][11][1] then W[78] else not W[78]);
    if S[1] then
      do
        local P;
        O = C;
        P = I;
        I = W[476][33][1];
        W[476][33][1] = P;
      end
      E = true;
      w = m(w, 0x8);
    else
      I, l, W[476][33][1], t, T, O, C, i = W[476][33][1], t, I, l, z, C, i, T;
      E = true;
      v = m(92340739, v);
    end
  end
end
-- [s=12]
if 306720 == x then
  if not (h ~= 9) then
    W[476][22][1] = (if not W[146] then W else ax[1]);
    l = bM;
    z = W[476][22][1][l];
    W[476][31][1], t, B, O, H = B, W[476][32][1], H, t, W[476][31][1];
    E = true;
    v = m(0x5715f0f, v);
  end
end

-- site 24: J = h * 33554432 + x, s = (x + 448800) % 11, 3 states
-- [s=0]
if not (x <= 1031564 or x >= 1049494) then
  if 29 == h then
    repeat
      if fo == nil then
        W[350][3][1] = {226, 144, (149 - 20) + 20, 90, 23, 227, 219, 55, 168, 252};
        c[1] = '';
        o[1] = {(J - 974127062), (975883522 - J), (974127174 - J), (J - 970749626), (974127248 - J), (J - 974126886), (J - 974102062)};
        b = (J - 960247157);
      end
      l, e[1], W[350][2][1], c[1], I[1] = W[350][2][1], I[1], o[1], e[1], c[1];
      X = m(704643072, X);
    until W[128]
  elseif h == 8 then
    repeat
      if fo == nil then
        I[1] = af(b, W[350][3][1], W[350][2][1]);
        fo = I[1];
      end
      o[1], Z, b = u, b, Z;
      t = m(905969664, t);
    until W[128]
  end
end
-- [s=8]
if 1001558 == x then
  if not (5 ~= h) then
    W[9] = getfenv();
    W[188] = string;
    W[148] = string.char;
    y, W[350][1][1], b, Z, I[1], c[1] = b, Z, y, l, c[1], I[1];
    t = m(t, 1006632960);
  elseif not (h ~= 27) then
    W[199] = W[148](((196 + 256 - 94) - (((196 + 256 - 94)) // 256) * 256), ((3 + 256 - 148) - (((3 + 256 - 148)) // 256) * 256), ((26 + 256 - 168) - (((26 + 256 - 168)) // 256) * 256), ((149 + 256 - 40) - (((149 + 256 - 40)) // 256) * 256), ((73 + 256 - 232) - (((73 + 256 - 232)) // 256) * 256), ((243 + 256 - 127) - (((243 + 256 - 127)) // 256) * 256));
    W[129] = W[188][W[199]];
    do
      local P;
      W[350][2][1] = e[1];
      W[350][3][1] = W[350][1][1];
      e[1] = I[1];
      I[1] = S;
    end
    t = m(t, 203376707);
  end
end
-- [s=10]
if not (567442 <= x or 519001 >= x) then
  if 29 == h then
    if bU == nil then
      W[350][2][1] = ad(I[1], W[350][3][1], b);
      bU = W[350][2][1];
    end
    do
      local P;
      W[350][1][1] = Z;
      P = I[1];
      I[1] = W[350][3][1];
      W[350][3][1] = P;
      P = W[350][2][1];
      W[350][2][1] = o[1];
      o[1] = P;
    end
    X = m(0x1c000000, X);
  elseif h == 19 then
    Y[1] = (if not W[132] then W[395] else W);
    Y[1] = (if W[128] then W[9][bU] else W[372]);
    W[350][2][1] = W[9][dM];
    e[1] = {};
    y = {};
    B = fo;
    l = B;
    H = (function(bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, dD) return function(...) return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H, c, I, S for f = 489, 649, 8 do if 569 > f then if 505 >= f then if 497 <= f then if f < 505 then if f ~= 498 then W[f + 313] = f ~= 649 end else if not (f > 505) then L = f + 669 end end else if not (f < 489) then W = {} end end else if not (f >= 529) then if f > 513 then if f >= 521 then W[f + 212] = f + 8578 end else W[790] = f + 2598 end else if f >= 545 then if 545 >= f then if 545 <= f then W[(793 + 319) - 319] = f + 1117 end else if f >= 561 then if 561 == f then W[(f - f) + 612] = f ~= 577 end else if f ~= 554 then W[(715 + 86) - 86] = f + 8521 end end end else if f >= 537 then if 537 >= f then W[f + 160] = f + 7822 end else if not (f < 529) then ab = f ~= 513 end end end end end else if f > 593 then if not (f > 617) then if 609 >= f then if 601 < f then if 609 >= f then W[609] = f ~= 553 end else if 601 >= f then W[(605 + 342) - 342] = f + 5108 end end else if f ~= 618 then W[f - 462] = not true end end else if 649 > f then if not (f < 633) then if f < 641 then if f ~= 634 then I = function(...) local m = bit32.bxor; local eQ local o, Y, u, Z, l, b, B, H, c, I, S = nil, nil, nil, nil, nil, nil, nil, nil, {}, {}, nil W[443] = {}; for ak = 1, 3 do W[443][ak] = {} end; local k, U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR = ... local y, O = 0xa4285c50, 0xac12c3cf while true do local J = m(y, O); local x = J // 128; local h = J % 128; if x <= 1078591 then if not (h ~= 31) then W[82] = getfenv(); W[214] = string; W[31] = string.char; H, b, S, W[443][3][1], B = S, B, H, o, b; y, O = O, m(0x4, y) elseif not (h <= 24) and not (h >= 28) then W[43] = W[31](((204 + 256 - 102) - (((204 + 256 - 102)) // 256) * 256), ((72 + 256 - 217) - (((72 + 256 - 217)) // 256) * 256), ((211 + 256 - 97) - (((211 + 256 - 97)) // 256) * 256), ((39 + 256 - 186) - (((39 + 256 - 186)) // 256) * 256), ((185 + 256 - 88) - (((185 + 256 - 88)) // 256) * 256), ((185 + 256 - 69) - (((185 + 256 - 69)) // 256) * 256)); W[191] = W[214][W[43]]; I[1], W[443][1][1], Z, u, B = u, l, I[1], B, Z; O = m(O, 0x9) elseif 18 == h then if eQ == nil then Z = (140007387 - J); c[1] = ''; W[443][3][1] = {(138437227 - J), (J - 138059547), (J - 138059423), (141162575 - J), (138059745 - J), (138066579 - J), (J - 138059441)}; S = {144, 8} end; u, W[443][1][1], c[1], b, W[443][3][1] = W[443][1][1], b, W[443][3][1], u, c[1]; O = m(31, O) elseif not (15 <= h or 0 >= h) then if eQ == nil then W[443][3][1] = ae(Z, S, c[1]); eQ = W[443][3][1] end; do local P; W[443][2][1] = c[1]; P = W[443][3][1]; W[443][3][1] = S; S = P end; y = m(0x15, y) elseif not (h ~= 24) then H = R[1]; I[1] = eQ; W[443][1][1] = (-512141 + (512166)); u = W[443][1][1]; Y = H(I[1], u); return end end end end end else if f <= 641 then ab = I end end else if 625 == f then W[f + 53] = f ~= 649 end end else return ab(...) end end else if f <= 569 then if f == 569 then W[f - 490] = 799447 end else if f > 577 then if f >= 593 then if f ~= 594 then end else if 585 == f then W[f + 238] = f + 3566 end end else if f ~= 578 then W[(9 + 110) - 110] = true end end end end end end end)(bI, bG, bz, bD, f, bH, a, aj, bQ, bX, ai, aq, cv, cx, cF, cC, cD, cA, aH, dD, ...) end end)(i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX, ao);
    local hB, kg, hr = y, l, H;
    hB[kg] = hr;
    l = Y[1](W[350][2][1](e[1], y));
    return;
  end
end

-- site 25: J = x * 128 + h, s = (x + 684433) % 11, 4 states
-- [s=2]
if not (456170 ~= x) then
  if 8 == h then
    return;
  end
elseif not (x ~= 1369907) then
  if 19 == h then
    if aN == nil then
      B[1] = ah(I, c, X);
      aN = B[1];
    end
    o, B[1], S[1], H, c = H, c, W[556][4][1], o, B[1];
    C = m(C, 201133318);
  end
end
-- [s=3]
if not (x ~= 204073) then
  if not (h ~= 21) then
    if W[164] == 888930 then
      l = not W[93];
      W[556][3][1] = l;
      z[1] = W[556][3][1];
      W[556][3][1] = (if not W[93] then W[134][aN] else W);
      l = cb;
      W[556][2][1] = (if not W[93] then W[556][3][1] else W)[(if not W[93] then l else W[601])];
      y = function(...)
        return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l for aG = 409, 521, 7 do if 479 <= aG then if not (aG >= 521) then if aG <= 507 then if 500 < aG then if not (507 ~= aG) then u = function(...) local m = bit32.bxor; local o, Y, u = nil, nil, nil W[514] = {}; for ak = 1, 2 do W[514][ak] = {} end; local S, y, e, X, C, O, q, t, k, U, i, d, K, g, R, M, V, T, z, N, p = ... local Z, H = 890316641, 441572196 while true do local J = m(Z, H); local x = J // 512; local h = J % 512; local s = (x // 12 + 266794) % 11; if s == 4 then if not (1548414 ~= x) then if h == 5 then u = not W[129]; o = u; Y = not o; local eE = Y; o, Y, u, W[514][2][1] = (if eE then u else u), (if eE then Y else o), (if eE then u else Y), (if eE then o else W[514][2][1]); H = m((if eE then 28 else 0x3), H) elseif h < 20 and 5 < h then u, Y = Y, u; H = m(0x12, H) elseif not (h ~= 20) then repeat o, u = u, o; H = m(H, 0x11) until W[107] elseif not (h ~= 25) then return end end end end end end else if 479 < aG then if not (aG > 486) then if not (aG ~= 486) then W[aG - 325] = 885914 end else if aG > 493 then if aG >= 500 then W[aG - 371] = not true end else if not (aG > 493) then W[864] = aG + 1076 end end end else if aG ~= 480 then W[(aG - aG) + 107] = aG == aG end end end else Z = u end else if aG ~= 522 then return Z(...) end end else if 430 <= aG then if 458 < aG then if not (aG <= 465) then if aG == 472 then W[656] = aG + 5746 end else if 465 <= aG then W[aG + 270] = aG + 3337 end end else if aG > 430 then if aG >= 444 then if not (aG >= 451) then ab = aG ~= 521 else if 458 <= aG then if 458 >= aG then W[693] = aG + 5020 end else if aG ~= 452 then W[(798 + 245) - 245] = aG + 7989 end end end else if 437 <= aG then W[(839 + 368) - 368] = aG + 4425 end end else if aG <= 430 then L = aG + 596 end end end else if 416 < aG then if 423 <= aG then W[aG + 453] = aG + 7395 end else if not (aG < 416) then if not (aG < 416) then W = {} end else if aG ~= 410 then L = aG - aG + 0 end end end end end end end)(d, K, g, R, M, V, T, z, u, N, p, n, v, F, aT, bb, w, aR, aX, ao, b, ...);
      end
      local iX = (if not W[93] then W[556][2][1] else W[614]);
      Z[1] = iX(u[1], y);
      o = (if W[164] ~= 888930 then W[559] else (169769 + (-166646)));
      l = o;
      W[556][3][1] = l;
      F[1] = W[556][3][1];
      W[556][3][1] = (if not W[105] then W[600] else W[134][aV]);
      l = function(...)
        return (function(...) local L, aI, aM, aF, ab, W, aO, aS, aE, o, Y, u, Z, l, b, B, H for at = 394, 534, 7 do if 436 > at then if not (at > 408) then if at <= 401 then if at < 401 then if not (394 ~= at) then W = {} end else W[(at - at) + 787] = at + 9621 end else if 408 <= at then L = at + 31 end end else if at <= 415 then if not (415 ~= at) then W[at + 272] = at + 616 end else if not (at > 422) then if 422 == at then ab = at ~= 471 end else if 429 >= at then W[at + 278] = at ~= 513 end end end end else if at >= 499 then if not (at <= 527) then if at == 534 then return aI(...) end else if 499 < at then if at >= 513 then if at < 520 then W[(899 + 227) - 227] = at ~= 450 else if 520 < at then if not (at ~= 527) then aI = u end else if not (at < 520) then u = function(...) local m = bit32.bxor; local fM, ga local o, Y, u, Z, l, b, B, H, c, I, S = nil, nil, {}, nil, nil, nil, {}, nil, nil, nil, nil W[547] = {}; for ak = 1, 3 do W[547][ak] = {} end; local k, U, i, d, K, g, R, M, V, T, z, N, p, n, v, F, aT, bb, w, aR, aX = ... local y, O = 2046704817, 0x49ecbd2b while y do local J = m(y, O); local x = J % 134217728; local h = J // 134217728; if x >= 1454511 then if 1454511 >= x then if h == 9 then if ga == nil then u[1] = ad(Y, H, l); ga = u[1] end; B[1], o, S, c, Y, W[547][3][1], Z = o, B[1], c, S, Z, H, Y; y = m(0xf0000000, y) elseif not (h <= 21) and 24 > h then repeat if fM == nil then W[547][3][1] = {(201 - 23) + 23, 37, (167 - 13) + 13, 245, 150, 47, 88}; Z = {(J - 3088462194), (3091181824 - J), (3088462440 - J), (J - 3085451448), (3088462328 - J), (3088462436 - J), (3088524526 - J)}; l = (J - 3081260723); u[1] = '' end; Z, Y = Y, Z; O = m(O, 0x40000000) until W[53] elseif 31 == h then if fM == nil then u[1] = af(l, W[547][3][1], Y); fM = u[1] end; do local P; P = Y; Y = S; S = b; b = P end; y = m(0x38000000, y) elseif h == 24 then c = W[40][ga]; o = fM; Z = o; Y = aX[1]; B[1] = c(Z, Y); return end end else if x <= 1212826 then if 8 > h and 0 < h then W[40] = getfenv(); W[216] = string; W[163] = string.char; l, S, Y, I, b = Y, I, l, b, S; O = m(2550136832, O) elseif 21 == h then W[61] = W[163](((137 + 256 - 35) - (((137 + 256 - 35)) // 256) * 256), ((156 + 256 - 45) - (((156 + 256 - 45)) // 256) * 256), ((169 + 256 - 55) - (((169 + 256 - 55)) // 256) * 256), ((34 + 256 - 181) - (((34 + 256 - 181)) // 256) * 256), ((119 + 256 - 22) - (((119 + 256 - 22)) // 256) * 256), ((82 + 256 - 222) - (((82 + 256 - 222)) // 256) * 256)); W[86] = W[216][W[61]]; do local P; P = B[1]; B[1] = l; l = P end; y, O = O, m(y, 3892314112) elseif not (9 <= h or 6 >= h) then if ga == nil then c = ''; l = {(J - 1074954503), (J - 1074954557), (1078445509 - J), (J - 1074919927), (1076656143 - J), (J - 1074954555), (J - 1074954511)}; H = {29, 20, 238, 56, 200, (230 + 12) - 12, 202, 238, 45}; Y = (1076676755 - J) end; do local P; P = Y; Y = l; l = P; P = c; c = u[1]; u[1] = P end; O = m(0x804b035, O) end end end end end end end end else W[at + 363] = at ~= 415 end else if at <= 499 then W[at + 249] = at + 517 end end end else if 471 > at then if not (at >= 457) then if 443 >= at then if at <= 436 then if at >= 436 then W[at + 184] = at + 230 end else if not (at > 443) then W[at + 337] = at + 7408 end end else if at ~= 451 then W[at + 236] = at ~= 492 end end else if not (at >= 464) then if at ~= 458 then W[(3 + 196) - 196] = 558875 end else if 464 >= at then W[at + 258] = at ~= 408 end end end else if 478 >= at then if not (at > 471) then W[(142 + 300) - 300] = at ~= at else if at <= 478 then W[at + 146] = at + 5250 end end else if at <= 485 then if not (at ~= 485) then W[53] = true end else W[701] = at + 192 end end end end end end end)(d, K, g, R, M, V, T, z, u, N, p, n, v, F, aT, bb, w, aR, aX, ao, b, ...);
      end
      local iN = W[556][3][1];
      W[556][2][1] = iN(l);
      do
        local P;
        Y = B[1];
        P = l;
        l = W[556][3][1];
        W[556][3][1] = P;
      end
      C = m(0x2f4619d, C);
    else
      W[917] = W[164];
    end
  end
end
-- [s=6]
if not (998694 ~= x) then
  if h > 12 and not (h >= 16) then
    W[134] = getfenv();
    W[116] = string;
    W[57] = string.char;
    W[556][2][1], I, H = e, H, I;
    C = m(14, C);
  elseif h == 3 then
    W[177] = W[57](((70 + 256 - 224) - (((70 + 256 - 224)) // 256) * 256), ((180 + 256 - 69) - (((180 + 256 - 69)) // 256) * 256), ((3 + 256 - 145) - (((3 + 256 - 145)) // 256) * 256), ((8 + 256 - 155) - (((8 + 256 - 155)) // 256) * 256), ((49 + 256 - 208) - (((49 + 256 - 208)) // 256) * 256), ((25 + 256 - 165) - (((25 + 256 - 165)) // 256) * 256));
    W[239] = W[116][W[177]];
    do
      local P;
      e = B[1];
      W[556][1][1] = Z[1];
      Z[1] = S[1];
      S[1] = Y;
      P = H;
      H = o;
      o = P;
    end
    k = m(9, k);
  end
end
-- [s=7]
if not (943035 ~= x) then
  if not (h ~= 3) then
    if cb == nil then
      X = af(y, c, I);
      cb = X;
    end
    X, W[556][3][1], c, W[556][2][1], B[1] = W[556][2][1], e, B[1], c, X;
    C = m(C, 5);
  elseif h == 6 then
    if aV == nil then
      y = (121426814 - J);
      W[556][2][1] = {3, 104, 13, 61, 206};
      B[1] = '';
      I = {(120708573 - J), (120708733 - J), (122028119 - J), (120749987 - J), (120918355 - J), (120708599 - J), (J - 120708343)};
    end
    do
      local P;
      P = c;
      c = I;
      I = P;
      P = y;
      y = Z[1];
      Z[1] = P;
    end
    k = m(k, 10);
  end
end

-- site 26: J = x * 512 + h, s = (x // 12 + 266794) % 11, 1 states
-- [s=4]
if not (1548414 ~= x) then
  if h == 5 then
    u = not W[129];
    o = u;
    Y = not o;
    local eE = Y;
    o, Y, u, W[514][2][1] = (if eE then u else u), (if eE then Y else o), (if eE then u else Y), (if eE then o else W[514][2][1]);
    H = m((if eE then 28 else 0x3), H);
  elseif h < 20 and 5 < h then
    u, Y = Y, u;
    H = m(0x12, H);
  end
end

-- site 27: J = x * 256 + h, s = (x + 625097) % 13, 7 states
-- [s=3]
if not (1519269 ~= x) then
  if not (19 ~= h) then
    W[342][5][1] = Z;
    i = W[342][5][1];
    Z, t, Y, i, T, d, l = t, Z, d, l, u, Y, i;
    w = m(0x1e, w);
  elseif not (13 ~= h) then
    O = (if W[221] then 8445437 else 1);
    C = 3;
    W[342][3][1] = 1;
    W[342][1][1] = O;
    W[342][5][1], W[342][1][1] = W[342][1][1], C;
    S = W[342][1][1];
    W[342][1][1] = (if not W[221] then W[385] else W[384]);
    W[342][1][1] = (if W[221] then W[343] else W[342][3][1]);
    T = W[342][1][1];
    do
      local P;
      u = l;
      P = M;
      M = Z;
      Z = P;
      P = V;
      V = U;
      U = P;
    end
    v, w = m(22, w), v;
  end
elseif not (x >= 1453623) and 1244042 < x then
  if not (11 ~= h) then
    do
      local P;
      y = Z;
      Y = T;
      Z = X;
      X = z;
      z = W[342][5][1];
      T = W[342][6][1];
      W[342][6][1] = t;
      k = l;
      W[342][5][1] = S;
      S = K;
      K = e;
      e = U;
      U = q;
      t = d;
      d = o;
      o = N;
      N = i;
      i = p;
      p = V;
      V = C;
      C = g;
      g = I;
    end
    v = m(v, 0x2807210);
  elseif 5 == h then
    K = 23;
    k = K * u;
    W[342][4][1] = 74239;
    O = W[342][4][1];
    g = O * q;
    d = g + k;
    o = (if W[221] then 4550592 else 60493);
    z = d + o;
    l = 1000000007;
    W[342][3][1] = z - (z // l) * l;
    do
      local P;
      y = z;
      P = N;
      N = M;
      M = P;
    end
    v = m(v, 125702409);
  end
end
-- [s=4]
if x == 1235987 then
  if h == 20 then
    do
      local P;
      N = y;
      y = B;
      B = I;
      W[342][5][1] = W[342][3][1];
      W[342][3][1] = O;
      T = X;
      P = k;
      k = e;
      e = P;
      P = l;
      l = Z;
      Z = P;
    end
    w = m(w, 0x11061404);
  end
end
-- [s=7]
if not (252423 ~= x) then
  if h == 30 then
    do
      local P;
      X = c;
      c = T;
      W[342][5][1] = W[342][3][1];
      W[342][3][1] = O;
      O = I;
      P = y;
      y = N;
      N = P;
      P = Z;
      Z = l;
      l = P;
      P = V;
      V = U;
      U = P;
      P = C;
      C = p;
      p = P;
    end
    w = m(0x1c, w);
  elseif h == 16 then
    repeat
      S = 19;
      u = S * i;
      k = 60493;
      p = (if not W[221] then W[405] else W);
      p = (if W[213] ~= 345284 then W[380] else k * U);
      C = (if not W[221] then W[349] else W[346]);
      C = (if W[213] == 345284 then p + u else W[366]);
      M = (if W[221] then W[372] else W[378]);
      M = (if not W[221] then 97 else 2635019);
      c = C + M;
      W[342][4][1] = (if W[8] then 1000000007 else 2557737);
      B = W[342][4][1];
      Z = c - (c // B) * B;
      W[342][5][1] = Z;
      W[342][1][1] = W[342][5][1];
      i = W[342][1][1];
      do
        local P;
        O = B;
        P = c;
        c = T;
        T = P;
      end
      v = m(v, 13);
    until W[8]
  end
end
-- [s=8]
if 595221 == x then
  if not (h ~= 22) then
    Y = R;
    l = (157909 + (-157908));
    p, l = l, (-67396 + (67400));
    V = (if not W[221] then W[374] else W[344]);
    V = (if W[213] ~= 345284 then W[353] else l);
    k = (-844741 + (844742));
    W[342][6][1], H, o, R, Y, W[342][5][1], T, d, e = R, X, e, d, T, H, Y, c, o;
    w = m(20, w);
  elseif not (h <= 1 or h >= 4) then
    W[1069] = W[213] + 710;
    W[342][1][1] = p;
    t, C, R = W[342][1][1], V, k;
    do
      local P;
      W[342][4][1] = z;
      c = N;
      N = W[342][6][1];
      W[342][6][1] = V;
      W[342][3][1] = S;
      S = n;
      n = Z;
      Z = g;
    end
    w = m(13, w);
  end
end
-- [s=9]
if 680437 == x then
  if not (29 <= h or 27 >= h) then
    do
      local P;
      R = T;
      C = K;
      K = z;
      z = H;
      H = W[342][5][1];
      V = W[342][6][1];
      W[342][5][1] = q;
      q = U;
      M = o;
      o = X;
      P = S;
      S = y;
      y = c;
      c = i;
      i = n;
      n = W[342][4][1];
      W[342][4][1] = W[342][3][1];
      W[342][3][1] = l;
      l = I;
      I = p;
      p = Z;
      Z = g;
      g = P;
      P = u;
      u = B;
      B = t;
      t = k;
      k = P;
      P = Y;
      Y = d;
      d = P;
      P = O;
      O = e;
      e = P;
    end
    w = m(w, 0x1fcf2218);
  elseif not (21 ~= h) then
    W[342][1][1] = N;
    U, W[342][4][1] = W[342][1][1], 13;
    q = T * W[342][4][1];
    u = 821;
    e = U * u;
    p = q + e;
    Y = 60493;
    do
      local P;
      C = Y;
      V = K;
      X = i;
      i = W[342][6][1];
      P = M;
      M = n;
      n = P;
    end
    w = m(w, 0xb);
  end
end
-- [s=10]
if not (1235489 <= x or 1201597 >= x) then
  if not (11 ~= h) then
    do
      local P;
      y = Z;
      Y = T;
      k = l;
      T = W[342][6][1];
      Z = X;
      X = z;
      z = W[342][5][1];
      W[342][5][1] = S;
      S = K;
      K = e;
      e = U;
      U = q;
      W[342][6][1] = t;
      t = d;
      d = o;
      o = N;
      N = i;
      i = p;
      p = V;
      V = C;
      C = g;
      g = I;
    end
    v, w = m(w, 0x5fe6310), v;
  elseif not (8 <= h or 4 >= h) then
    K = 23;
    k = K * u;
    W[342][4][1] = 74239;
    O = W[342][4][1];
    g = O * q;
    d = g + k;
    o = 60493;
    z = (if W[8] then d + o else W[378]);
    l = 1000000007;
    W[342][3][1] = z - (z // l) * l;
    N, M, y = M, N, z;
    w = m(w, 9);
  end
elseif not (x >= 439029) and 272271 < x then
  if not (15 ~= h) then
    N, T, Y, i, C, o, l = Y, o, K, C, i, T, q;
    w = m(w, 0x14);
  elseif not (27 ~= h) then
    if W[213] == 345284 then
      Z, l = X, 17;
      Z, X, e, Y, p, C = e, Y, Z, X, C, p;
      v = m(v, 7);
    else
      W[1054] = W[213];
    end
  end
end
-- [s=12]
if not (897904 ~= x) then
  if not (h <= 12 or h >= 14) then
    if W[213] == 345284 then
      H = 6841;
      V = H * X;
      c = W[342][2][1] + V;
      W[342][4][1] = 49081;
      N = W[342][4][1];
      T = c + N;
      W[342][4][1] = 1000000007;
      C = (if W[213] == 345284 then W else W);
      C = (if W[213] == 345284 then W[342][4][1] else W[371]);
      e = T - (T // C) * C;
      z = e;
      K, d, S, t, C, q, B, V = S, B, Y, W[342][6][1], V, U, d, C;
      w = m(28, w);
    else
      W[1081] = W[213];
    end
  elseif not (17 ~= h) then
    W[342][1][1] = z;
    u = W[342][1][1];
    z = (if not W[221] then S + o else W[357]);
    W[342][1][1] = z;
    S = W[342][1][1];
    do
      local P;
      W[342][6][1] = o;
      U = Z;
      Z = y;
      o = B;
    end
    v = m(0x181da71a, v);
  end
end

-- site 28: J = x * 1024 + h, s = (x // 12 + 308938) % 17, 1 states
-- [s=14]
if not (x ~= 1747877) then
  if h < 27 and not (h <= 0) then
    Z = (142364 + (-142191));
    Y[1] = Z * u[1];
    o = (if not W[230] then W else W[556]);
    o = (if W[215] then 91827364 else 5007516);
    b[1] = (if W[107] == 395973 then o + Y[1] else W);
    H = b[1];
    u[1], B = H, 181;
    Z = (if W[215] then B else W);
    Y[1] = Z * u[1];
    do
      local P;
      W[497][2][1] = u[1];
      u[1] = H;
      P = o;
      o = l[1];
      l[1] = P;
      P = Z;
      Z = b[1];
      b[1] = P;
    end
    e = m(6, e);
  elseif not (31 ~= h) then
    l[1] = 192837465;
    Z = Y[1] + l[1];
    u[1] = Z;
    o = u[1];
    W[497][2][1], b[1] = o, 191;
    Y[1] = W[497][2][1] * b[1];
    l[1] = 564738291;
    Z = Y[1] + l[1];
    u[1] = Z;
    o = (if W[230] then W[500] else u[1]);
    W[497][2][1] = o;
    return W[497][2][1];
  end
end

-- site 29: J = h * 33554432 + x, s = (x // 9 + 210511) % 17, 11 states
-- [s=0]
if x == 501388 then
  if 20 < h and not (h >= 22) then
    if aY == nil then
      e = '';
      c = {(708122479 - J), (705144465 - J), (705144527 - J), (708437137 - J), (705144655 - J), (J - 705136985), (705144617 - J)};
      t = (720779277 - J);
      Z = {};
    end
    do
      local P;
      P = Z;
      Z = C[1];
      C[1] = P;
    end
    M = m(738197504, M);
  elseif not (3 ~= h) then
    if aY == nil then
      e = ae(t, C[1], c);
      aY = e;
    end
    O, Z, Y, b, U[1] = Z, H, U[1], W[411][1][1], b;
    d = m(336765587, d);
  end
elseif not (1377311 ~= x) then
  if not (h ~= 9) then
    if ed == nil then
      c = {(303374426 - J), (J - 303367128), (303367270 - J), (304913432 - J), (303367354 - J), (303384052 - J), (303367210 - J)};
      e = '';
      t = (314525050 - J);
      C[1] = {152};
    end
    Z, b, k, O = k, O, Z, b;
    d = m(973078528, d);
  elseif not (20 ~= h) then
    if ed == nil then
      e = ae(t, C[1], c);
      ed = e;
    end
    do
      local P;
      P = X;
      X = I[1];
      I[1] = P;
      P = y;
      y = q;
      q = P;
    end
    M = m(M, 0x2e13a4f5);
  end
end
-- [s=2]
if not (468052 ~= x) then
  if 13 == h then
    U[1], q, W[411][4][1], t, I[1], i, W[411][1][1], k, e, u, Z = t, X, e, c, U[1], Z, u, C[1], W[411][4][1], W[411][1][1], i;
    d = m(0x2a0d4a06, d);
  elseif not (20 ~= h) then
    repeat
      y = nil;
      o[1] = ev;
      X = o[1];
      i = X;
      return y, i;
    until W[118]
  end
end
-- [s=4]
if not (x >= 434475) and not (x <= 433649) then
  if not (9 ~= h) then
    if ed == nil then
      t = (J - 291266447);
      e = '';
      C[1] = {152};
      c = {(302431525 - J), (302424369 - J), (J - 302424227), (303970531 - J), (J - 302424143), (J - 302407445), (J - 302424287)};
    end
    do
      local P;
      P = Z;
      Z = k;
      k = P;
      P = b;
      b = O;
      O = P;
    end
    M = m(974365941, M);
  elseif h == 20 then
    if ed == nil then
      e = ae(t, C[1], c);
      ed = e;
    end
    do
      local P;
      P = y;
      y = q;
      q = P;
      P = X;
      X = I[1];
      I[1] = P;
    end
    d = m(d, 771751936);
  end
end
-- [s=7]
if not (x <= 863098) and x < 943406 then
  if h == 30 then
    if fi == nil then
      t = (1015740622 - J);
      Y = {246, 111, 90, 204, 238, 142, (197 + 25) - 25, 33, 75, (195 - 12) + 12};
      o[1] = '';
      W[411][3][1] = {(1007506973 - J), (1007896917 - J), (1007553897 - J), (1007506911 - J), (J - 1007506647), (1010059973 - J), (1007507045 - J)};
    end
    do
      local P;
      y = B;
      P = q;
      q = k;
      k = U[1];
      U[1] = P;
      P = S;
      S = l[1];
      l[1] = P;
    end
    M = m(973078528, M);
  elseif 3 == h then
    if fi == nil then
      o[1] = ah(t, W[411][3][1], Y);
      fi = o[1];
    end
    q, e, W[411][1][1], u, k, Y, S, B = S, k, u, i, e, q, Y, X;
    M = m(436207616, M);
  end
elseif not (434736 ~= x) then
  if h == 14 then
    while W[32] do
      W[948] = W[218];
    end
    W[411][2][1], t, l[1], X, e, I[1], Z, O, u, o[1], Y, i = u, i, X, l[1], O, e, U[1], I[1], Y, W[411][2][1], o[1], q;
    d = m(d, 0x32000000);
  elseif not (22 ~= h) then
    W[411][2][1], u, o[1], Y = u, Y, W[411][2][1], o[1];
    M = m(M, 704643072);
  end
end
-- [s=8]
if x == 1307921 then
  if 21 == h then
    W[143] = getfenv();
    W[100] = string;
    W[183] = string.char;
    Y, W[411][1][1], e, S = e, S, Y, c;
    d = m(d, 0x20000000);
  elseif h == 5 then
    W[178] = W[183](((49 + 256 - 203) - (((49 + 256 - 203)) // 256) * 256), ((12 + 256 - 157) - (((12 + 256 - 157)) // 256) * 256), ((35 + 256 - 177) - (((35 + 256 - 177)) // 256) * 256), ((69 + 256 - 216) - (((69 + 256 - 216)) // 256) * 256), ((233 + 256 - 136) - (((233 + 256 - 136)) // 256) * 256), ((58 + 256 - 198) - (((58 + 256 - 198)) // 256) * 256));
    W[119] = W[100][W[178]];
    C[1], H, Y, Z, c, l[1], e = Y, l[1], C[1], e, S, H, Z;
    M = m(503316480, M);
  end
elseif 1661199 == x then
  if h == 13 then
    U[1], q, W[411][4][1], t, I[1], i, W[411][1][1], k, e, u, Z = t, X, e, c, U[1], Z, u, C[1], W[411][4][1], W[411][1][1], i;
    M = m(0x2a13375d, M);
  elseif 20 == h then
    y = nil;
    o[1] = ev;
    X = o[1];
    i = X;
    return y, i;
  end
end
-- [s=10]
if not (x <= 1194229 or x >= 1206201) then
  if h == 2 then
    if ev == nil then
      W[411][3][1] = {(19 - 3) + 3, (80 + 10) - 10};
      B = (69741616 - J);
      k = {(J - 68309081), (J - 68308971), (69060427 - J), (J - 68244831), (69119255 - J), (68309233 - J), (68309259 - J)};
      o[1] = '';
    end
    do
      local P;
      W[411][1][1] = e;
      Z = W[411][3][1];
      S = O;
      P = W[411][4][1];
      W[411][4][1] = U[1];
      U[1] = P;
      P = B;
      B = k;
      k = P;
    end
    d, M = m(M, 838860800), d;
  elseif not (27 ~= h) then
    if ev == nil then
      o[1] = ad(B, Z, k);
      ev = o[1];
    end
    e, i, b, W[411][3][1] = y, b, i, B;
    M = m(0x1e000000, M);
  end
end
-- [s=11]
if not (1183808 <= x or 1116740 >= x) then
  if not (27 ~= h) then
    t, I[1] = c, t;
    M = m(0x61ba70e, M);
  end
end
-- [s=12]
if x < 1721214 and not (x <= 1677327) then
  if not (1 ~= h) then
    if W[218] == 231700 then
      q = aL;
      i = (if not W[118] then W else W);
      i = (if W[218] == 231700 then be[1] else W);
      W[411][2][1] = aY;
      c = (if not W[118] then W[444] else W[440]);
      c = (if not W[32] then W[411][2][1] else W[426]);
      e = c;
      C[1] = (if W[218] ~= 231700 then W[474] else W[449]);
      C[1] = (if not W[118] then W[416] else i .. e);
      b = {ed, cY, C[1]};
      O[q] = (if not W[118] then W[445] else b);
      q = bf;
      b = W[143][fi];
      c = (if W[32] then W[462] else W[422]);
      c = (if not W[32] then b else W[466]);
      i = c;
      if b then
        do
          local P;
          I[1] = k;
          P = q;
          q = X;
          X = P;
          P = b;
          b = S;
          S = P;
        end
        d = m(d, 505349454);
      else
        do
          local P;
          I[1] = e;
          e = O;
          O = k;
          t = i;
          i = X;
          X = q;
          P = b;
          b = S;
          S = P;
        end
        d = m(773784910, d);
      end
    else
      W[1023] = W[218];
    end
  end
end
-- [s=13]
if not (x <= 1735741 or x >= 1745720) then
  if not (h ~= 20) then
    W[411][3][1], U[1], t, i, W[411][2][1], Z = W[411][2][1], t, U[1], Z, W[411][3][1], i;
    d, M = M, m(1935216, d);
  end
end
-- [s=14]
if not (618865 ~= x) then
  if 12 == h then
    if W[218] == 231700 then
      if aL == nil then
        o[1] = ah(B, W[411][3][1], O);
        aL = o[1];
      end
      W[411][4][1], W[411][3][1], k = Z, b, W[411][3][1];
      d = m(d, 234881024);
    else
      W[909] = W[218];
    end
  elseif 11 == h then
    if aU == nil then
      o[1] = '';
      O = {49};
      k = {(J - 369717540), (369843330 - J), (J - 369717516), (J - 367930996), (J - 369717470), (369717828 - J), (369746528 - J)};
      B = (J - 356605582);
    end
    X, H, u, C[1], W[411][3][1] = W[411][3][1], X, C[1], u, O;
    d, M = m(570425344, M), d;
  end
end
-- [s=16]
if x == 683602 then
  if 24 == h then
    t = bd;
    l[1] = (if W[218] ~= 231700 then W[436] else W[411][3][1])[(if W[118] then t else W[431])];
    do
      local P;
      c = O;
      O = W[411][4][1];
      P = W[411][3][1];
      W[411][3][1] = I[1];
      I[1] = P;
    end
    d = m(0x10000000, d);
  elseif not (h ~= 16) then
    return l[1];
  end
elseif not (x ~= 1069310) then
  if not (10 ~= h) then
    if bf == nil then
      o[1] = af(e, W[411][1][1], W[411][3][1]);
      bf = o[1];
    end
    do
      local P;
      Y = W[411][1][1];
      P = q;
      q = H;
      H = P;
      P = X;
      X = c;
      c = P;
    end
    d = m(d, 637534208);
  elseif 25 == h then
    while W[32] do
      W[1031] = W[218];
    end
    if fJ == nil then
      W[411][3][1] = {(839930235 - J), (841682687 - J), (J - 839929927), (842404549 - J), (839930259 - J), (839930219 - J), (J - 839899347)};
      Y = {84, (112 + 31) - 31, 124, 86, (178 - 14) + 14, (80 - 9) + 9, 142};
      o[1] = '';
      e = (J - 832661934);
    end
    do
      local P;
      B = I[1];
      P = k;
      k = O;
      O = P;
    end
    d = m(d, 0x2c000000);
  end
end

-- site 30: J = h * 8388608 + x, s = (x // 13 + 964319) % 13, 5 states
-- [s=0]
if not (x <= 781742) and x < 945434 then
  if not (13 <= h or 11 >= h) then
    return;
  end
end
-- [s=2]
if not (x ~= 1966276) then
  if 14 > h and h > 11 then
    c = (if not W[126] then W else not b);
    if not c then
      S, y = y, S;
      K = m(K, 260046848);
    else
      do
        local P;
        P = B;
        B = X;
        X = P;
        P = y;
        y = S;
        S = P;
        P = W[506][3][1];
        W[506][3][1] = q;
        q = P;
        P = W[506][4][1];
        W[506][4][1] = Y;
        Y = P;
      end
      k, K = m(K, 16777216), k;
    end
  elseif not (h ~= 19) then
    W[971] = W[54] + 840;
    y = (if W[209] then W[538] else W[210][er]);
    local hX = y;
    W[506][3][1] = hX(q, u[1], C);
    W[506][2][1], q, u[1], Z, X, W[506][4][1], B, Y = q, u[1], W[506][3][1], b, B, Y, X, W[506][4][1];
    k, K = m(0xf93054b, K), k;
  end
end
-- [s=3]
if not (1599738 ~= x) then
  if not (12 ~= h) then
    c = not b;
    if c then
      W[506][3][1], S, q, y, X, W[506][4][1], B, Y = q, y, W[506][3][1], S, B, Y, X, W[506][4][1];
      K = m(17197118, K);
    else
      S, y = y, S;
      k = m(0xf86683e, k);
    end
  elseif not (20 <= h or 18 >= h) then
    repeat
      y = (if not W[209] then W[554] else W);
      y = (if not W[209] then W[210][er] else W[523]);
      W[506][3][1] = y(q, u[1], C);
      do
        local P;
        Z = b;
        W[506][2][1] = q;
        q = u[1];
        u[1] = W[506][3][1];
        P = B;
        B = X;
        X = P;
        P = Y;
        Y = W[506][4][1];
        W[506][4][1] = P;
      end
      k, K = K, m(k, 261451125);
    until W[126]
  end
elseif x == 23981 then
  if not (18 <= h or 15 >= h) then
    W[951] = W[54] + 482;
    B = du;
    W[506][4][1] = B;
    l = (if y ~= W[506][4][1] then W[126] else not W[126]);
    W[506][3][1] = (if l then W[209] else not W[209]);
    H = W[506][3][1];
    if W[506][3][1] then
      do
        local P;
        W[506][2][1] = H;
        P = O;
        O = I;
        I = P;
      end
      k, K = m(K, 0x5000000), k;
    else
      W[506][1][1], W[506][2][1], I, S, O, o, W[506][4][1] = S, H, O, W[506][4][1], I, W[506][1][1], o;
      k = m(41943040, k);
    end
  elseif not (h <= 23) and 27 > h then
    do
      local P;
      H = X;
      X = u[1];
      u[1] = y;
      y = S;
      e[1] = l;
      S = W[506][4][1];
      W[506][4][1] = o;
      o = W[506][1][1];
      b = W[506][2][1];
      W[506][1][1] = t;
      P = I;
      I = c;
      c = P;
    end
    k = m(k, 186135895);
  end
end
-- [s=8]
if 311513 == x then
  if not (9 ~= h) then
    if er == nil then
      C = '';
      t = {(77397496 - J), (J - 75808740), (J - 75808898), (77517226 - J), (75809050 - J), (75819364 - J), (75809074 - J)};
      I = {163, 18, 63, 77, 159, (37 + 23) - 23};
      B = (J - 68015789);
    end
    C, W[506][3][1], Y, q, W[506][4][1], W[506][1][1] = W[506][3][1], W[506][1][1], W[506][4][1], e[1], Y, C;
    k = m(k, 184549376);
  elseif 31 == h then
    if er == nil then
      W[506][1][1] = ae(B, I, t);
      er = W[506][1][1];
    end
    do
      local P;
      P = y;
      y = W[506][1][1];
      W[506][1][1] = P;
    end
    K = m(K, 176160768);
  end
end
-- [s=11]
if not (x <= 28038 or x >= 269152) then
  if not (h ~= 23) then
    W[210] = getfenv();
    W[132] = string;
    W[49] = string.char;
    Z, W[506][3][1], b, H, B = H, q, B, Z, b;
    k = m(0xd800000, k);
  elseif 11 < h and 14 > h then
    W[213] = W[49](((146 + 256 - 44) - (((146 + 256 - 44)) // 256) * 256), ((203 + 256 - 92) - (((203 + 256 - 92)) // 256) * 256), ((33 + 256 - 175) - (((33 + 256 - 175)) // 256) * 256), ((65 + 256 - 212) - (((65 + 256 - 212)) // 256) * 256), ((209 + 256 - 112) - (((209 + 256 - 112)) // 256) * 256), ((254 + 256 - 138) - (((254 + 256 - 138)) // 256) * 256));
    W[83] = W[132][W[213]];
    do
      local P;
      W[506][1][1] = W[506][3][1];
      W[506][3][1] = b;
    end
    k = m(0xf800000, k);
  end
end

-- site 31: J = h * 134217728 + x, s = (x // 13 + 469571) % 17, 1 states
-- [s=8]
if x > 1696219 and not (x >= 1696845) then
  if not (24 ~= h) then
    u[1] = U[1];
    B = nil;
    b = nil;
    l[1] = R[1];
    Y = (116422 + (-116421));
    H = Y;
    o = l[1] + H;
    local jE = u[1];
    Z = jE(B, b, o);
    return;
  end
end
