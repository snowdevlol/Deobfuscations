-- Intermediate listing, lifted with wYnFuscate Deobfuscator (static).
-- One function per decoded block. Statement order, and the operation each
-- statement performs, come from the handler bodies; *which stack slot feeds
-- which operand* is only exact for single-effect handlers, so treat this as
-- an IL listing, not as runnable Lua.
--
-- named objects: 2208 constants (k1...), 1839 upvalues (u1...), 345 globals (g1...).
-- names are assigned in order of first use, so k1 is the first constant the code touches.
-- constants: k1=3259, k2=4984, k3=1966, k4=412, k5=522, k6=2938, k7=3673, k8=3403, k9=136, k10=7309, k11=355, k12=5613, ... (+2196)
-- upvalues: u1=5914389, u2=10337519, u3=6324216, u4=13348851, u5=16469984, u6=4108002, u7=14638882, u8=14383232, u9=374593, u10=6073340, u11=10255637, u12=8482464, ... (+1827)
-- globals: g1=1725969, g2=3118136, g3=15593993, g4=1786498, g5=11292637, g6=15715051, g7=16259812, g8=11502308, g9=5367896, g10=11410609, g11=8978769, g12=2936549, ... (+333)
--

-- block 0: 2693 instructions
local function block0(...)
  u1 = {}
  t2 = closure(0)
  u2 = t2
  goto L2657
  while true do
    u3 = {}
    u4 = true
    u5 = {}
    t10 = {}
    t11 = {}
    t13 = closure(53)
    -- loop back to L1143
    k1[t13] = true
    k1[k2] = true
    -- loop back to L2066
    while true do
      arg2[arg1] = k1
      -- loop back to L595
      ::L32::
      t32 = {}
      t33 = {}
      -- loop back to L1936
      k3[k4] = k5
      t39 = {}
      t40 = {}
      -- loop back to L1463
      -- loop back to L1655
      ::L46::
      if true then goto L871 end
      -- loop back to L1065
      v1 = u6()
      goto L124
      u7 = {}
      u8 = v1
      v2 = k6(u9)
      -- loop back to L1722
      ::L62::
      v3 = k7[k8](k9)
      if (v3 == k10) then goto L1655 end
      -- loop back to L1477
      -- loop back to L516
      t73 = closure(4)
      k11[k12] = t73
      -- loop back to L1656
      if k11 then goto L2566 end
      -- loop back to L1261
      v4 = u10()
      -- loop back to L937
      -- loop back to L869
      -- loop back to L2164
      t90 = closure(41)
      v5 = k13(t90)
      -- loop back to L1985
      v4[k14[k15]] = v5
      t95 = closure(3)
      -- loop back to L2385
      k16[t95] = true
      -- loop back to L1340
      -- loop back to L2669
      ::L111::
      u11 = {}
      -- loop back to L1029
      ::L116::
      goto L260
      v6 = u12()
      -- loop back to L2623
      ::L124::
      -- loop back to L2551
      while true do
        -- loop back to L2108
        ::L129::
        u13 = {}
        u14 = k17
        t131 = {}
        k18[true] = false
        -- loop back to L1300
        u15 = {}
        u16 = false
        -- loop back to L2591
        v7 = nil()
        -- loop back to L1451
        t153 = {}
        t154 = {}
        ::L156::
        if u17 then goto L1533 end
        -- loop back to L1875
        v8 = k18(k19, u17)
        v9 = call_frame(0, 0)
        u18 = {}
        -- loop back to L1906
        while true do
          t164 = {}
          -- loop back to L625
          t164[k20] = true
          t170 = {}
          t170[k21] = true
          -- loop back to L722
          ::L177::
          if k22 then goto L577 end
          -- loop back to L1039
          v10 = k23[k24](k23, k25)
          u19 = {}
          u20 = v10
          u21 = {}
          u22 = false[false]
          if not (k26) then goto L1641 end
          -- loop back to L2233
          k26[k27] = true
          -- loop back to L2220
          if not (k26) then goto L1103 end
          -- loop back to L1495
          k22[u23] = k28
          k22[k29] = true
          -- loop back to L1049
          -- loop back to L1266
          v11 = k30(u24)
          if v11 then goto L820 end
          -- loop back to L2236
          -- loop back to L164
        end
        v12 = nil(k31[k32], k33)
        -- loop back to L1136
        k34[k35] = k36
        nil[k37] = true
        -- loop back to L2577
        u25 = {}
        u26 = k38
        -- loop back to L1733
        if not (u27) then goto L1768 end
        -- loop back to L128
      end
      ::L251::
      u28 = {}
      u29 = true
      u30 = {}
      -- loop back to L439
      v13 = nil(u27)
      u31 = {}
      u32 = v13
      -- loop back to L400
      ::L260::
      t260 = {}
      t261 = {}
      v14 = k34(k39)
      -- loop back to L2308
      if not (k40) then goto L2312 end
      -- loop back to L1156
      t271 = {}
      -- loop back to L611
      ::L274::
      if not (t271) then goto L2078 end
      -- loop back to L1483
      v15 = k41(k42)
      v16 = call_frame(0, 1)
      -- frame: collect the arguments pushed so far
      -- loop back to L1917
      u33 = v16
      u34 = v14
      t288 = closure(23)
      -- loop back to L1976
      if t288 ~= nil then goto L1724 end
      -- loop back to L1905
      t295 = closure(20)
      v17 = t288 ~= nil(t295)
      -- loop back to L1349
      k43[v17] = true
      -- loop back to L21
    end
    u35 = true
    goto L328
    k44[true] = true
    k44[k45] = true
    -- loop back to L1550
    while true do
      ::L323::
      if false then goto L129 end
      -- loop back to L557
      t325 = {}
      t326 = {}
      ::L328::
      t328 = closure(56)
      false[false] = t328
      t332 = closure(57)
      u36[k46] = t332
      -- loop back to L1252
      -- loop back to L2504
      if not (k47) then goto L586 end
      -- loop back to L2274
      t346 = closure(67)
      k48[k49] = t346
      t353 = closure(68)
      u37[k50] = t353
      -- loop back to L2471
      t358 = {}
      v18 = k51()
      -- loop back to L323
    end
    k52[true] = v18
    t366 = {}
    t367 = {}
    -- loop back to L728
    v19 = k53(u38, k54)
    -- loop back to L1761
    -- loop back to L1183
    while true do
      v20 = u39()
      -- loop back to L863
      k55[k56] = true
      -- loop back to L98
      -- loop back to L467
      k57[k58] = true
      -- loop back to L1736
      u40 = {}
      u41 = {}
      -- loop back to L285
      u42 = false
      if u43 then goto L2100 end
      -- loop back to L382
    end
    -- loop back to L1861
    v21 = u44(k59)
    v22 = call_frame(0, 1)
    v23 = call_frame(0, 0)
    -- loop back to L1377
    v22[v23] = true
    v22[k60] = true
    v22[k61] = true
    v22[k62] = true
    -- loop back to L300
    t439 = closure(44)
    u45 = t439
    -- loop back to L1592
    while true do
      k63[k64] = true
      -- loop back to L2519
      -- loop back to L2156
      t459 = closure(22)
      -- loop back to L1170
      t461 = {}
      -- loop back to L955
      ::L465::
      if not (k65) then goto L2623 end
      -- loop back to L118
      t459[t461] = lad
      -- loop back to L1280
      v24 = k63(k66, true, lad, u46, u47, k67, u48[k68], u48, u49, k69, k70, k71, k72, k73)
      u50 = {}
      -- loop back to L1668
      -- loop back to L278
      ::L492::
      -- loop back to L2059
      ::L494::
      t494 = closure(24)
      v25 = k74(t494)
      t497 = {}
      -- loop back to L1816
      t497[k75] = true
      -- loop back to L449
    end
    goto L550
    -- loop back to L995
    v26 = k76(k77, k78)
    v27 = call_frame(0, 0)
    -- loop back to L1768
    k79[k80] = v27
    k79[k81] = true
    -- loop back to L2007
    k82[k83] = k79
    k82[k84] = true
    -- loop back to L979
    t534 = closure(43)
    -- loop back to L251
    -- loop back to L255
    v28 = u51()
    -- loop back to L2346
    ::L545::
    if not (k85) then goto L1516 end
    -- loop back to L852
    ::L550::
    v29 = k86(v25, t497, true, u52, k82, t534, k87[k88], k89, k90, k91)
    u53 = {}
    u54 = v29
    -- loop back to L1584
    -- loop back to L129
    -- loop back to L2488
    k92[k93] = true
    -- loop back to L623
    u55 = k92
    u56 = {}
    t574 = closure(52)
    u57 = t574
    -- loop back to L7
  end
  while true do
    ::L577::
    u58 = {}
    u59 = k94
    if (k95) then
      -- loop back to L1689
      ::L586::
      t586 = {}
      t587 = {}
      -- loop back to L2648
      -- loop back to L2411
      ::L593::
      if k96 then goto L2456 end
      -- loop back to L2326
      u60[u60[k97]] = k96
      u60[k98] = true
      -- loop back to L2088
      -- loop back to L565
      ::L611::
      t611 = closure(13)
      v30 = k99(t611)
      -- loop back to L1947
      v31 = k100(k101, v30)
      if not (v31) then goto L46 end
      -- loop back to L2359
      v32 = u61()
      goto L850
      v31[k102] = k103
      -- loop back to L1317
      v33 = k104(k105, k106, k95, u60, u62, k107, k108, v31)
      u63 = {}
      u64 = v33
      t629 = {}
      -- loop back to L1154
      v34 = u65(u66, u67)
      -- loop back to L52
      -- loop back to L158
      goto L757
      while true do
        u68 = k109
        u69 = {}
        t645 = closure(33)
        u70 = t645
        u71 = {}
        t648 = closure(34)
        u72 = t648
        -- loop back to L216
        v35 = u73()
        -- loop back to L62
        k110[v34][u74] = u75
        u76 = k111
        u77 = k112
        -- loop back to L2245
        v36 = k57(k113, v22, k114, u78, v24, u79, k115, u80, k116, k117, k118)
        -- loop back to L2449
        u81 = {}
        t673 = closure(1)
        u82 = t673
        t679 = {}
        t680 = {}
        t681 = {}
        t683 = {}
        t687 = closure(2)
        -- loop back to L93
        while true do
          ::L689::
          if not (t687) then goto L2536 end
          -- loop back to L2180
          t698 = {}
          v37 = t698(k119, k120)
          if not (v37) then goto L177 end
          -- loop back to L1369
          t705 = {}
          t707 = closure(11)
          v38 = v37(t707)
          u83 = {}
          -- loop back to L2674
          if not (v38) then goto L465 end
          -- loop back to L1743
          t716 = {}
          -- loop back to L2402
          t722 = {}
          u37[k121] = true
          -- loop back to L1286
          u37[k122] = true
          u37[k123] = true
          u37[k124] = true
          u37[k125] = true
          u37[k126] = true
          -- loop back to L519
          -- loop back to L689
        end
        v39 = k127(u84)
        -- loop back to L1850
        ::L757::
        u85 = {}
        u86 = v39 == k128
        -- loop back to L2246
        -- loop back to L1527
        k129[k130] = true
        u87 = {}
        -- loop back to L643
      end
      u88 = {}
      u89 = nil
      u90 = {}
      u91 = k131 .. k132
      -- loop back to L540
      if (k129 == true) then goto L937 end
      -- loop back to L80
      t790 = {}
      t791 = {}
      -- loop back to L418
      u92 = {}
      t800 = closure(5)
      u93 = t800
      -- loop back to L2597
      -- loop back to L2559
      false[k133] = u94[k134]
      -- loop back to L2210
      u95 = {}
      u96 = k135
      -- loop back to L2643
      v40 = u97()
      goto L828
      ::L820::
      if not (u98) then goto L1831 end
      -- loop back to L2300
      ::L825::
      u99 = {}
      u100 = u101[k136]
      -- loop back to L2094
      ::L828::
      -- loop back to L492
      -- loop back to L1122
      k137[k138] = true
      -- loop back to L169
      ::L850::
      -- loop back to L986
      v41 = u102()
      -- loop back to L1516
      u103 = {}
      u104 = true
      -- loop back to L2684
      -- loop back to L2100
      k139[u105] = true
      -- loop back to L2363
      if (k139 == k140) then goto L1404 end
      -- loop back to L2434
      ::L871::
      u106 = {}
      u107 = true
      if not (nil) then goto L177 end
      -- loop back to L698
    end
    ::L878::
    if nil then goto L1178 end
    -- loop back to L2305
    v42 = u108()
    -- loop back to L515
    -- loop back to L670
    k141[k142] = true
    -- loop back to L502
    u109 = {}
    u110 = {}
    u111 = k141
    u112 = k143
    -- loop back to L2517
    goto L1013
    v43 = u113()
    -- loop back to L825
    t916 = closure(48)
    u114 = t916
    u115 = {}
    t919 = {}
    t921 = closure(49)
    u116 = t921
    u117 = {}
    t926 = closure(50)
    -- loop back to L1397
    v44 = u118()
    -- loop back to L87
    ::L937::
    if (u119[k144] == u120) then goto L2346 end
    -- loop back to L542
    -- loop back to L1361
    v45 = k145(k146, k147, k148, true)
    -- loop back to L2456
    t949 = closure(32)
    v46 = k149[v45](t949)
    -- loop back to L2015
    t955 = {}
    t956 = {}
    -- loop back to L1085
    v47 = k150(k151)
    if not (u46) then goto L689 end
    -- loop back to L749
    v47[u46] = true
    t970 = {}
    v47[k152] = true
    -- loop back to L1728
    k153[v47] = true
    -- loop back to L427
    k153[k154] = true
    -- loop back to L1232
    -- loop back to L1955
    t987 = {}
    k155[k156] = t987
    k155[k157] = true
    -- loop back to L1886
    ::L995::
    t995 = {}
    t997 = closure(9)
    v48 = t995(t997)
    -- loop back to L1522
    k158 * true[k155] = k159
    k158 * true[k160] = true
    goto L1042
    ::L1013::
    t1013 = {}
    v49 = t1013(u121)
    -- loop back to L1808
    v50 = k161(k162, k163)
    v51 = call_frame(0, 0)
    -- loop back to L177
    k153[k158 * true] = v51
    t1026 = closure(70)
    u122[k164] = t1026
    -- loop back to L716
    u123 = k165
    t1033 = {}
    t1034 = {}
    -- loop back to L1076
    -- loop back to L577
  end
  ::L1042::
  k166[k167] = true
  goto L1932
  while true do
    v52 = k168()
    goto L1921
    u124 = {}
    u125 = v52
    u126 = {}
    t1054 = closure(6)
    u127 = t1054
    goto L1528
    k169[k170] = true
    goto L1662
    -- loop back to L871
    u128 = nil
    u129 = k171[k172]
    -- loop back to L911
    if (lad) then
      goto L1754
      return
      t1085 = {}
      -- loop back to L105
      while true do
        ::L1103::
        if (u130 == k173) then goto L2599 end
        -- loop back to L1867
        t1109 = {}
        k174[u130 ~= k173] = false
        k174[k175] = false
        -- loop back to L568
        v53 = true(true, k176, k177, k178, t1085, k179, k180, k181, k182, k174, k183, k184, k185)
        u131 = {}
        u132 = v53
        -- loop back to L605
        -- loop back to L1962
        v54 = call_frame(0, 0)
        u133 = {}
        u134 = v54
        -- loop back to L1501
        while true do
          -- loop back to L2254
          u135 = k186
          u136 = {}
          t1145 = closure(54)
          -- loop back to L2484
          -- loop back to L889
          u137 = true
          -- loop back to L2312
          v55 = u138()
          -- loop back to L2217
          -- loop back to L1434
          v56 = k187(k188)
          -- loop back to L406
          -- loop back to L233
          ::L1178::
          u139 = {}
          u140 = k189
          if k190 then goto L757 end
          -- loop back to L642
          ::L1183::
          u141 = {}
          u142 = k190
          if not (k191) then goto L46 end
          -- loop back to L1859
          u143 = {}
          u144 = k191
          -- loop back to L2048
          t1200 = closure(45)
          v57 = k192(t1200)
          -- loop back to L1409
          lad[k193] = true
          lad[k194] = true
          lad[k195] = true
          lad[k196] = true
          -- loop back to L2473
          u145 = true
          -- loop back to L346
          t1229 = closure(16)
          v58 = k197(t1229)
          -- loop back to L812
          u146[k198] = v58
          -- loop back to L205
          while true do
            ::L1241::
            t1241 = closure(18)
            v59 = k199(t1241)
            -- loop back to L140
            u147 = v59
            t1247 = {}
            t1248 = {}
            -- loop back to L73
            ::L1250::
            if not (t1248) then goto L1241 end
          end
          -- loop back to L2290
          t1252 = closure(58)
          t1253 = {}
          k200[t1247] = t1252
          t1258 = closure(59)
          -- loop back to L659
          v60 = u148()
          t1262 = {}
          -- loop back to L2543
          v61 = k201(t1258)
          v62 = call_frame(0, 0)
          if not (k202 < v62) then goto L611 end
          -- loop back to L2390
          -- loop back to L2393
          v63 = k203(true, op_c(u149, k204[k205]), u150)
          -- loop back to L2422
          u146[u151] = nil
          false[k206] = true
          -- loop back to L2398
          ::L1295::
          if not (k207) then goto L1989 end
          -- loop back to L1429
          false[false] = true
          -- loop back to L390
          u152 = {}
          u153 = k208
          u154 = false
          t1309 = {}
          t1311 = closure(10)
          -- loop back to L961
          v64 = u155()
          -- loop back to L1142
        end
        v65 = t1311(v64)
        return
        t1309[k209] = true
        -- loop back to L989
        t1309[k210] = true
        t1309[k211] = k212
        k213[false] = false
        -- loop back to L1595
        k213[k214] = true
        k213[k215] = true
        -- loop back to L2283
        t1346 = {}
        while true do
          ::L1349::
          t1349 = closure(21)
          v66 = t1349false
          -- loop back to L459
          t1355 = closure(40)
          v67 = k216(t1355)
          t1357 = {}
          -- loop back to L90
          v68 = u146(k217, t1309, k218, k213, k219, t1346, k220, v66, v67, k221)
          u156 = {}
          -- loop back to L2678
          -- loop back to L1020
          ::L1370::
          if not (k222) then goto L1349 end
        end
        -- loop back to L2635
        -- loop back to L1177
        lad[k223] = nil
        u157[k224] = u158
        u37[k225] = k226
        -- loop back to L2614
        v69 = u159()
        -- loop back to L2351
        u160 = v69
        u161 = {}
        t1399 = closure(51)
        -- loop back to L572
        ::L1404::
        -- loop back to L1190
        if not (u162) then goto L2070 end
        -- loop back to L1162
        -- frame: collect the arguments pushed so far
        u163 = {}
        u164 = {}
        u165 = u166[k227]
        u167 = t1399
        -- loop back to L1774
        -- loop back to L1103
      end
      -- loop back to L2030
      v70 = u168()
      -- loop back to L2124
      v71 = u169()
      -- loop back to L1989
      v72 = k228(true, v71)
      v73 = call_frame(0, 0)
      -- loop back to L46
      t1441 = closure(29)
      t1442 = {}
      v74 = k229(t1441)
      -- loop back to L2512
      while true do
        ::L1451::
        u170 = {}
        u171 = u172[k230]
        -- loop back to L2336
        t1459 = {}
        -- loop back to L1370
        true[true] = u173[t1459]
        -- loop back to L524
        while true do
          v75 = k231(false, nil, k232, k233, v73, v74, k234, true, k235, true)
          u174 = {}
          u175 = v75
          -- loop back to L514
          while true do
            -- loop back to L1848
            v76 = u176()
            -- loop back to L45
            t1480 = {}
            v77 = u177()
            -- loop back to L2078
            k236[k237] = t1480
            t1487 = {}
            goto L1598
            t1492 = {}
            v78 = u178()
            -- loop back to L1417
            if not (u47 == nil) then goto L492 end
            -- loop back to L817
            ::L1503::
            u179 = {}
            t1504 = {}
            t1506 = closure(46)
            t1507 = {}
            t1508 = {}
            u180 = t1506
            u181 = {}
            -- loop back to L2651
            ::L1516::
            t1516 = closure(8)
            v79 = k238(t1516)
            -- frame: collect the arguments pushed so far
            -- loop back to L898
            u182 = {}
            -- loop back to L1303
            -- loop back to L943
            ::L1528::
            u183 = {}
            t1529 = closure(7)
            u184 = t1529
            goto L1615
            ::L1533::
            v80 = k239(u185)
            u186 = {}
            u187 = v80
            u188 = {}
            u189 = nil
            -- loop back to L1200
            t1546 = {}
            t1547 = {}
            -- loop back to L1713
            k240[k241] = k242
            k240[k243] = true
            -- loop back to L1879
            ::L1556::
            t1556 = closure(12)
            v81 = k244(t1556)
            -- loop back to L1765
            t1561 = {}
            ::L1564::
            t1564 = closure(42)
            v82 = k245(t1564)
            -- loop back to L2145
            v83 = k246(k247, k248, k249, true, nil, k250, k251, k252, k253, k254, k255, k256)
            u190 = {}
            u191 = v83
            -- loop back to L227
            if k257 then goto L156 end
            -- loop back to L2281
            v82[k257] = false
            -- loop back to L1112
            ::L1598::
            t1561[v82] = k258
            t1561[k259] = true
            -- loop back to L1209
            v84 = t1561false
            if (lad == v84) then goto L124 end
            -- loop back to L49
            ::L1615::
            v85 = u192false
            if v85 then goto L545 end
            -- loop back to L1801
            u193 = v85
            if k260 then goto L251 end
            -- loop back to L534
            u194 = {}
            u195 = k260
            u196 = {}
            t1629 = closure(39)
            -- loop back to L2036
            v86 = nil()
            -- loop back to L494
            if not (u197) then goto L850 end
            -- loop back to L618
            ::L1641::
            if t1629 then goto L2411 end
            -- loop back to L592
            u198 = {}
            u199 = nil
            t1650 = closure(37)
            -- loop back to L2113
            ::L1655::
            -- loop back to L2458
            v87 = k261(t1650, k262 <= u200)
            u201 = {}
            u202 = v87
            -- loop back to L796
            ::L1662::
            true[k263] = true
            -- loop back to L1323
            u203 = nil
            -- loop back to L2268
            u204 = {}
            t1681 = {}
            u205 = k264[k265]
            -- loop back to L807
            v88 = k266(k267, k268)
            if not (v88) then goto L878 end
            -- loop back to L1475
          end
          ::L1695::
          v89 = k269(u206, k270)
          -- loop back to L293
          ::L1698::
          u207 = {}
          t1699 = closure(31)
          t1700 = {}
          u208 = t1699
          -- loop back to L949
          -- loop back to L1467
        end
        v90 = k271(k272, k273, k274, true)
        -- loop back to L593
        t1717 = {}
        t1718 = {}
        if (t1718 == k275) then goto L2254 end
        -- loop back to L1314
        ::L1724::
        if not (t1717) then goto L995 end
        -- loop back to L881
        v90[k276] = true
        t1729 = {}
        -- loop back to L896
        if v90 then goto L1451 end
      end
      -- loop back to L150
      nil[k277] = true
      -- loop back to L975
      -- loop back to L465
      ::L1754::
      goto L1919
      true[true] = u209 ~= k278
      -- loop back to L365
      -- loop back to L1698
      -- loop back to L214
      t1766 = {}
      ::L1768::
      if k279[k280] then goto L1183 end
      t1769 = {}
      t1770 = {}
      -- loop back to L380
      if not (u210) then goto L1503 end
      -- loop back to L2603
      u211 = nil
      u212 = {}
      t1782 = closure(62)
      u213 = t1782
      -- loop back to L2465
      u214 = {}
      u215 = false
      -- loop back to L855
      while true do
        u216 = {}
        u217 = u218[k281]
        -- loop back to L77
        -- loop back to L1825
        -- loop back to L1462
        v91 = call_frame(0, 0)
        -- loop back to L2144
        t1816 = closure(25)
        v92 = k282(t1816)
        -- loop back to L1791
      end
      v93 = u219()
      -- loop back to L111
      v94 = v92(v93)
      -- loop back to L545
      v95 = k283(v94, k284)
      -- loop back to L2230
      ::L1831::
      t1831 = {}
      u220 = {}
      u221 = t1831
      u222[k285] = k286
      u223 = {}
      t1840 = {}
      u224 = false
      -- loop back to L2021
      v96 = k287(k288, k289)
      -- loop back to L2120
      ::L1850::
      if not (k290) then goto L2456 end
      -- loop back to L1135
      -- loop back to L614
      -- loop back to L1295
      true[k291] = k292 ~= k293
      -- loop back to L1007
      t1867 = {}
      -- loop back to L2599
      if not (k294) then goto L1533 end
      -- loop back to L2499
      k294[k295] = true
      -- loop back to L2427
      k296[k297] = true
      -- loop back to L767
      -- loop back to L71
      t1899 = {}
      -- loop back to L2022
      u225 = k298
      -- loop back to L2306
      u226[u44 == nil] = true
      u226[k299] = true
      -- loop back to L201
      v97 = nil(k300, u226)
      if v97 == nil then goto L32 end
      -- loop back to L1355
    end
    ::L1919::
    if not (v97) then goto L494 end
    -- loop back to L1634
    while true do
      ::L1921::
      if not false then
        t1922 = {}
        -- loop back to L2507
        -- append the frame results to k301
        u227 = {}
        u228 = k301
        -- loop back to L1626
        ::L1932::
        false[k302] = true
        -- loop back to L1755
        -- fornum: u229 = {false, k303, true}
        if not ((true > 0 and false <= k303) or (true <= 0 and false >= k303)) then goto L116 end
        -- loop back to L1564
        t1940 = {}
        -- loop back to L2198
        u230 = {}
        u231 = {}
        u232 = false
        u233 = false
        -- loop back to L2636
        u234 = {}
        t1956 = {}
        u235 = t1956
        -- loop back to L1278
        v98 = false(lad[k304], false / u236[k305], k306, true)
        if v98 then goto L593 end
        -- loop back to L2693
        v99 = u237()
        -- loop back to L2448
        t1972 = closure(60)
        v98[v99] = t1972
        -- loop back to L2184
        v100 = k296(u238)
        -- loop back to L713
        -- loop back to L1917
        ::L1989::
        -- loop back to L774
      end
      u239 = {}
      u240 = u241[k307]
      t1992 = {}
      t1992[k308] = true
      -- loop back to L865
      -- loop back to L1250
      t2003 = closure(64)
      -- loop back to L808
      t2003[k309] = true
      -- loop back to L2043
      v101 = u242()
      -- loop back to L2569
      if not true then goto L1921 end
    end
    -- loop back to L1047
  end
  goto L2032
  v102 = k310(true[k311], true)
  -- loop back to L1724
  -- loop back to L1926
  ::L2032::
  v103 = k312(k313, k314)
  u243 = {}
  u244 = v103
  -- loop back to L185
  u245 = k315
  -- loop back to L488
  k316[lad] = lad
  -- loop back to L235
  v104 = true(u246)
  t2049 = {}
  t2050 = {}
  -- loop back to L203
  -- loop back to L1608
  t2060 = {}
  u247 * k317[k318] = true
  -- loop back to L402
  while true do
    ::L2070::
    if not (k319) then goto L1370 end
    -- loop back to L1807
    ::L2078::
    t2078 = closure(15)
    v105 = false(t2078)
    -- loop back to L1229
    nil[k320] = true
    t2090 = {}
    -- loop back to L2407
    u248 = {}
    u249 = k321
    -- loop back to L1069
    ::L2100::
    t2100 = closure(28)
    v106 = k322(t2100)
    -- loop back to L1441
    v107 = u250(u250, k323)
    if not (v107) then goto L1768 end
    -- loop back to L1898
    v108 = k324(v107)
    t2115 = {}
    u251 = {}
    t2118 = closure(38)
    -- loop back to L2352
    v109 = call_frame(0, 0)
    -- loop back to L878
    ::L2124::
    u252 = {}
    u253 = {}
    u254 = false
    u255 = false
    t2131 = closure(17)
    v110 = k325(t2131)
    if not (u256) then goto L1250 end
    -- loop back to L2000
    v110[u256] = true
    -- loop back to L1912
    -- loop back to L639
    -- fornum step on u229
    if u229 and u229[3] > 0 and u229[1] + u229[3] <= u229[2] then goto L1564 end
    -- loop back to L116
    -- loop back to L790
    ::L2157::
    if not (k326) then goto L1695 end
    -- loop back to L2259
    while true do
      ::L2164::
      -- loop back to L2460
      v111 = v110(k327, u60, u60, k328, k329, lad, k330, u257[k331], u257, k332, k333)
      u258 = {}
      u259 = v111
      -- loop back to L839
      t2172 = {}
      t2173 = {}
      goto L2190
      v112 = u260()
      -- loop back to L2536
      t2184 = closure(61)
      v112[k334] = t2184
      u261 = {}
      -- loop back to L1780
      ::L2190::
      v113 = u262(u263, k335, u264)
      -- loop back to L1940
      v114 = u265(u265, k336)
      u266 = {}
      u267 = v114
      if (#true == k337) then goto L2164 end
    end
    -- loop back to L929
    t2210 = closure(65)
    true[t2210] = nil
    u268 = {}
    t2215 = closure(66)
    -- loop back to L1224
    -- loop back to L2070
  end
  t2215[k338] = true
  -- loop back to L16
  while true do
    v115 = t2215(k339)
    -- loop back to L1647
    -- loop back to L2157
    v116 = k340()
    -- loop back to L1641
    t2236 = {}
    v117 = u269(k341)
    -- loop back to L820
    -- loop back to L1378
    t2246 = closure(35)
    v118 = u270(t2246)
    t2250 = closure(36)
    -- loop back to L2225
  end
  ::L2254::
  t2254 = {}
  -- loop back to L783
  v119 = u271()
  -- loop back to L1695
  v120 = k342(v118, k343, t2250, #u272, k344, k345, k346, k347, k348, k349, k350)
  u273 = {}
  -- loop back to L1622
  v121 = u274()
  -- loop back to L586
  t2277 = {}
  -- loop back to L156
  v120[k351] = true
  -- loop back to L2138
  t2290 = {}
  v122 = u275()
  -- loop back to L1241
  v123 = k352(k353, k354)
  -- loop back to L1831
  -- loop back to L1178
  if k355 then goto L1295 end
  -- loop back to L417
  v124 = v120(k356, k355)
  goto L2382
  ::L2312::
  if not (u276) then goto L1556 end
  -- loop back to L2012
  while true do
    -- loop back to L274
    -- loop back to L946
    -- loop back to L1715
    v125 = false(nil)
    if (v125 == k357) then goto L2673 end
    -- loop back to L1394
    while true do
      if k358 then goto L2157 end
      goto L2418
      ::L2346::
      -- loop back to L2178
      if (k359 == k360) then goto L62 end
      -- loop back to L656
      -- loop back to L2673
      u277 = u48
      if (u278) then
        -- loop back to L461
        -- loop back to L1169
        lad[k361] = true
        true[nil] = true
        t2372 = {}
        t2373 = {}
        -- loop back to L2606
      end
      ::L2382::
      u279 = {}
      u280 = k362[k363]
      -- loop back to L764
      true[k364] = true
      v126 = lad(k365, true)
      u281 = {}
      -- loop back to L1245
      v127 = u282()
      -- loop back to L273
      v128 = u48(v126)
      -- loop back to L344
      k358[k366 < v128] = true
      -- loop back to L967
      t2402 = {}
      -- loop back to L1327
      k367[k368] = true
      -- loop back to L1862
      ::L2411::
      u283 = {}
      u284 = true
      -- loop back to L247
      ::L2418::
      -- loop back to L1828
      -- loop back to L634
      t2423 = {}
      t2424 = {}
      t2423[t2424] = true
      -- loop back to L38
      v129 = u285()
      -- loop back to L1404
      ::L2448::
      -- loop back to L86
      u286 = {}
      u287 = u288[k369]
      goto L2550
      ::L2456::
      if not (k370) then goto L825 end
      -- loop back to L913
      if not (k371) then goto L1698 end
      -- loop back to L375
      v130 = u289(k372)
      -- loop back to L1680
      u290 = {}
      t2466 = closure(63)
      u291 = t2466
      -- loop back to L2003
      t2471 = closure(69)
      -- loop back to L1023
      u292[k373] = t2471
      u292[k374] = true
      u292[k375] = true
      t2481 = {}
      -- loop back to L841
      u293 = t2481
      u294 = {}
      t2486 = closure(55)
      -- loop back to L306
      v131 = true(v129, nil, v130, u295, k376, u292, k377, t2486)
      u296 = {}
      u297 = v131
      -- loop back to L343
      -- loop back to L1533
      -- loop back to L482
      -- loop back to L1990
      t2512 = closure(30)
      v132 = k378(t2512)
      -- loop back to L243
      if not true then goto L1850 end
      -- loop back to L753
      k379[v132] = true
      t2524 = {}
      t2525 = {}
      k379[k380] = true
      -- loop back to L313
      t2532 = {}
      t2533 = {}
      ::L2536::
      u298 = {}
      u299 = false
      t2538 = {}
      t2539 = {}
      -- loop back to L707
      -- loop back to L2566
      ::L2550::
      -- loop back to L2167
      v133 = k381(k382, k383)
      -- loop back to L2341
    end
    u300 = {}
    u301 = v133 ~= nil
    -- loop back to L1639
    ::L2566::
    t2566 = closure(26)
    v134 = k384(t2566)
    goto L2572
    -- loop back to L1556
    ::L2572::
    t2572 = closure(27)
    v135 = k385(t2572)
    u302 = {}
    -- loop back to L409
    v134[v135] = true
    t2580 = {}
    t2581 = {}
    v134[k386] = true
    -- loop back to L1486
    t2591 = closure(19)
    v136 = k387(t2591)
    -- loop back to L1407
    if not false then goto L323 end
    -- loop back to L358
    ::L2599::
    if not false then goto L111 end
    -- loop back to L1820
    v137 = u303(u304)
    u305 = v137
    -- loop back to L1503
    true[v136] = false
    true[k388] = true
    -- loop back to L1059
    t2611 = {}
    t2612 = {}
    v134[k389] = true
    -- loop back to L1972
    ::L2623::
    t2623 = {}
    t2624 = {}
    -- loop back to L1785
    -- loop back to L295
    t2636 = closure(14)
    v138 = k390[k391](t2636)
    if not (u306) then goto L274 end
    -- loop back to L2318
  end
  if u306 then goto L2124 end
  -- loop back to L1423
  u307 = u308[k392][k393]
  u309 = v138
  -- loop back to L456
  u310 = k394
  u311 = {}
  t2653 = closure(47)
  u312 = t2653
  u313 = {}
  -- loop back to L916
  ::L2657::
  u314 = {}
  u315 = u316
  u317 = {}
  u318 = k395
  -- loop back to L672
  -- loop back to L1421
  ::L2673::
  -- loop back to L2349
  u319 = u320[k396]
  -- loop back to L269
  u321 = not u322
  t2681 = {}
  -- loop back to L1546
  v139 = u323(k397)
  if (v139 == k398) then goto L2448 end
  -- loop back to L1969
  -- loop back to L2335
end

-- block 1: 84 instructions
local function block1(...)
  goto L31
  while true do
    u324 = k399
    if (u325) then
      -- loop back to L84
      goto L15
    end
    ::L15::
    if not true then goto L77 end
    -- loop back to L74
    ::L19::
    v1 = k400(u326)
    u327 = {}
    -- loop back to L6
  end
  while true do
    -- loop back to L47
    while true do
      ::L27::
      u328 = {}
      u329 = nil
      -- loop back to L50
      ::L31::
      v2 = call_frame(0, 0)
      if not (k401 <= v2) then goto L27 end
    end
    -- loop back to L57
    -- loop back to L19
    if not (u330 == k402) then goto L62 end
    -- loop back to L25
  end
  while true do
    return
    return true, v1, k403
    goto L62
    v3 = k404[u325](u331)
    if not (v3 == k405) then goto L19 end
    goto L59
    return
    ::L59::
    return u332
    return
    ::L62::
    return u333
    -- loop back to L27
    v4 = lad[lad](u334)
    -- loop back to L46
  end
  -- loop back to L66
  while true do
    ::L77::
    v5 = k406(u335)
    -- loop back to L44
    -- loop back to L77
  end
  -- loop back to L11
end

-- block 2: 5 instructions
local function block2(...)
  k407 = g1 + k408
  return
end

-- block 3: 3 instructions
local function block3(...)
  return k408
  return
end

-- block 4: 3 instructions
local function block4(...)
  return k408
  return
end

-- block 5: 55 instructions
local function block5(...)
  goto L35
  while true do
    u336 = k409[k410]
    -- loop back to L42
    -- frame: collect the arguments pushed so far
    u337 = {}
    u338 = {}
    u339 = not u340
    -- loop back to L7
  end
  while true do
    goto L31
    while true do
      v1 = g2()
      -- loop back to L47
      t29 = {}
      ::L31::
      if not (g3) then goto L55 end
      -- loop back to L25
    end
    ::L35::
    v2 = lad(not u197, k411, u341)
    -- loop back to L11
    v3 = arg4(arg3, arg2, arg1)
    return u197
    return
    if v3 then goto L31 end
    t43 = {}
    t44 = {}
    -- loop back to L23
  end
  u342 = v3
  goto L55
  ::L55::
  -- loop back to L37
end

-- block 6: 20 instructions
local function block6(...)
  t2 = closure(0)
  v1 = k412(t2)
  goto L14
  while true do
    goto L14
    v2 = v1(k413 ^ k414)
    -- loop back to L6
  end
  ::L14::
  if true then
    -- loop back to L20
  end
  return
  -- loop back to L10
end

-- block 7: 25 instructions
local function block7(...)
  goto L7
  ::L7::
  u343 = {}
  u344 = g1[k415][k408]
  if (u330) then
    goto L17
    ::L17::
    -- loop back to L25
    v1 = u345(u345, k416)
    goto L21
  end
  ::L21::
  return
  -- loop back to L18
end

-- block 8: 79 instructions
local function block8(...)
  u346 = {}
  u347 = {}
  u348 = k417
  u349 = k418
  goto L67
  while true do
    ::L21::
    goto L22
    ::L22::
    v1 = true[nil](u330, u197)
    u350 = {}
    u351 = v1
    goto L51
    t27 = {}
    t28 = {}
    goto L39
    t35 = {}
    ::L39::
    u352 = t35 % k419
    -- fornum step on u197
    if u197 and u197[3] > 0 and u197[1] + u197[3] <= u197[2] then goto L21 end
    goto L54
    ::L51::
    goto L75
    while true do
      return u353 * k420 + u354 * k421 + u355 + k422
      ::L54::
      t54 = {}
      -- loop back to L53
    end
    return
    ::L67::
    goto L69
    ::L69::
    -- fornum: u197 = {k408, #u334, k423}
    if not ((k423 > 0 and k408 <= #u334) or (k423 <= 0 and k408 >= #u334)) then goto L54 end
    -- loop back to L21
  end
  ::L75::
  u356 = k424 * false % u357
  -- loop back to L34
end

-- block 9: 34 instructions
local function block9(...)
  v1 = true(u358)
  goto L21
  return
  while true do
    ::L9::
    u359 = {}
    u349 = false
    t12 = closure(0)
    v2 = k408(t12)
    goto L29
    ::L21::
    if not (nil) then goto L9 end
    goto L33
    ::L29::
    return u360
    ::L33::
    return false
    -- loop back to L9
  end
end

-- block 10: 37 instructions
local function block10(...)
  goto L5
  while true do
    ::L5::
    v1 = k413(g4, nil)
    if v1 == nil then goto L18 end
    goto L14
    ::L7::
    if not (v1) then goto L22 end
    goto L10
    ::L10::
    k425 = true
    return
    ::L14::
    v2 = k408(u361)
    -- loop back to L36
    ::L18::
    return
    ::L22::
    -- loop back to L5
  end
  -- loop back to L22
  while true do
    v3 = g5(u362)
    goto L35
    ::L35::
    -- loop back to L7
    if not (g6[v3]) then goto L7 end
    -- loop back to L32
  end
end

-- block 11: 15 instructions
local function block11(...)
  goto L10
  return
  ::L10::
  t10 = closure(0)
  goto L14
  ::L14::
  v1 = k399[true](k408, t10, k426, k427)
  return
end

-- block 12: 4 instructions
local function block12(...)
  return
  return
end

-- block 13: 65 instructions
local function block13(...)
  if (k428) then
    goto L30
    while true do
      v1 = arg3(arg2, arg1)
      if not (v1 == nil) then
        goto L16
        -- loop back to L65
        while true do
          if not (k429) then goto L21 end
          -- loop back to L39
          ::L16::
          v2 = false(u363)
          -- loop back to L10
        end
      end
      -- loop back to L37
      -- frame: collect the arguments pushed so far
      -- loop back to L4
      ::L21::
      -- loop back to L4
    end
    ::L30::
    t30 = {}
    t31 = {}
    t32 = {}
    -- loop back to L9
  end
  return
  v3 = g7()
  -- loop back to L21
  while true do
    -- append the frame results to k430[k431]
    v4 = lad(k430[k431])
    v5 = call_frame(0, 1)
    -- loop back to L19
    -- loop back to L44
  end
end

-- block 14: 59 instructions
local function block14(...)
  goto L31
  t5 = {}
  while true do
    g8 = true
    -- loop back to L53
    k432 = true
    goto L29
    while true do
      u364 = {}
      u365 = g1[k433][k434]
      -- loop back to L45
      ::L29::
      v1 = k435(u366)
      goto L36
      ::L31::
      u367 = {}
      u368 = v1
      -- loop back to L21
    end
    ::L36::
    t36 = {}
    if (u369 == k436) then goto L53 end
    -- loop back to L8
  end
  u370 = {}
  goto L55
  while true do
    if not (k408[false]) then goto L29 end
    -- loop back to L11
    ::L53::
    k437 = true
    return
    ::L55::
    u371 = false
    -- loop back to L47
  end
end

-- block 15: 412 instructions
local function block15(...)
  goto L20
  while true do
    if not (k438[k439]) then goto L242 end
    goto L11
    ::L11::
    g9 = true
    -- loop back to L242
    v1 = arg2[arg1](arg3)
    -- loop back to L405
    ::L20::
    u372 = {}
    -- loop back to L173
    u373 = {}
    u374 = arg4 == k440
    goto L90
    while true do
      v2 = arg6(arg5[k441][k442])
      -- loop back to L349
      while true do
        -- frame: collect the arguments pushed so far
        u375 = {}
        u376 = {}
        u377 = v2
        u378 = arg7
        if not (u379) then goto L238 end
        -- loop back to L214
        v3 = arg8(u379[k443])
        goto L106
        while true do
          -- append the frame results to u380
          -- loop back to L409
          -- loop back to L238
          t58 = {}
          t59 = {}
          -- loop back to L46
        end
        u381 = {}
        u382 = nil[k444]
        u383 = {}
        u384 = k445 < op_c(k446, false)
        goto L130
        -- loop back to L339
        ::L90::
        v4 = u385[k447](u386)
        t91 = {}
        t92 = {}
        -- loop back to L355
        v5 = lad(v4, k448)
        if v5 == nil then goto L143 end
        -- loop back to L184
        -- loop back to L154
        ::L106::
        t106 = {}
        u387 = {}
        u388 = t106
        -- loop back to L204
        t113 = {}
        t114 = {}
        ::L116::
        u389 = {}
        u390 = t114
        u391 = {}
        u392 = k449
        -- loop back to L396
        ::L130::
        t130 = closure(0)
        v6 = k450(t130)
        -- loop back to L31
      end
      -- loop back to L29
    end
    ::L143::
    -- loop back to L8
  end
  while true do
    u393 = {}
    u394 = k451 > u395 == k452
    -- loop back to L136
    -- loop back to L407
    while true do
      -- loop back to L387
      u396 = {}
      u397 = g10[k453]
      -- loop back to L88
      -- loop back to L158
    end
    u398 = u399
    -- loop back to L146
  end
  while true do
    ::L180::
    -- loop back to L96
    if not (u400) then goto L180 end
    goto L285
    goto L274
    while true do
      -- loop back to L319
      -- loop back to L377
      v7 = u363[k454](u330)
      if not (v7) then
        -- loop back to L172
        u401 = {}
        u402 = lad == v7
        -- loop back to L164
        -- loop back to L50
        u403 = {}
        u404 = nil
        -- loop back to L295
        ::L227::
        u405 = {}
        u406 = k455
        -- loop back to L15
        -- loop back to L258
        ::L238::
        if not (u60[k456]) then goto L116 end
        -- loop back to L368
        if not (u60[k456]) then goto L407 end
        -- loop back to L101
        ::L242::
        return
      end
      u407 = {}
      u408 = u60[k456]
      -- loop back to L280
      u409 = {}
      t253 = {}
      goto L267
      -- loop back to L381
      u410 = true == k457
      -- loop back to L193
    end
    ::L267::
    u411 = k458[k459]
    -- loop back to L358
    ::L274::
    v8 = k460 == k461(k462, k463, k464)
    -- loop back to L116
    v9 = k465[v8 == k466](k467)
    -- loop back to L22
    ::L285::
    t285 = {}
    u412 = u413 + k468
    goto L329
    v10 = k469[true]()
    -- loop back to L74
    u414 = v10
    t307 = {}
    u415 = {}
    u416 = nil
    v11 = k470(k471[k472])
    -- loop back to L252
    v12 = k473(v9, k474[k475][k476][k162] == k477, v11)
    u417 = {}
    u418 = v12
    goto L334
    ::L329::
    -- loop back to L180
  end
  ::L334::
  -- loop back to L240
  u419 = {}
  goto L343
  ::L343::
  u420 = true[k478] == k479 == k480
  -- loop back to L41
  u421 = {}
  t350 = {}
  t351 = {}
  -- loop back to L297
  if not (k481 == u422 == k482) then goto L227 end
  goto L393
  v13 = true(u60[k481 == u422 == k482])
  -- loop back to L208
  t368 = {}
  -- loop back to L189
  -- loop back to L58
  while true do
    -- loop back to L227
    ::L381::
    u423 = {}
    u424 = u425 == k483
    t383 = {}
    -- loop back to L223
    v14 = t383(k484)
    -- loop back to L243
    ::L393::
    -- loop back to L380
  end
  t396 = {}
  -- loop back to L197
  u426 = {}
  -- loop back to L259
  ::L407::
  if not (g11[k485][k486] == k408) then goto L381 end
  -- loop back to L237
  v15 = t396(g11[k485][k486] == k408)
  v16 = call_frame(0, 1)
  -- frame: collect the arguments pushed so far
  -- loop back to L96
end

-- block 16: 14 instructions
local function block16(...)
  goto L14
  return
  while true do
    v1 = g4[k487](lad, false)
    return
    ::L14::
    -- loop back to L9
  end
end

-- block 17: 60 instructions
local function block17(...)
  v1 = k420[k399]()
  u427 = {}
  u428 = v1
  goto L34
  while true do
    if (false ~= k404) then
      -- loop back to L22
    end
    while true do
      return
      v2 = g12()
      -- loop back to L20
    end
    while true do
      if not (v2 == u353) then goto L55 end
      -- loop back to L54
      ::L34::
      goto L35
      ::L35::
      v3 = k487[k488]()
      u429 = {}
      u430 = v3
      -- loop back to L27
    end
    while true do
      v4 = g13()
      goto L59
      goto L55
      ::L55::
      if (k408 ~= true) then
        -- loop back to L45
      end
    end
    ::L59::
    v5 = k448(u332)
    -- loop back to L16
  end
end

-- block 18: 94 instructions
local function block18(...)
  if (k408) then
    goto L45
    return
    while true do
      -- loop back to L72
      v1 = g14()
      -- loop back to L5
    end
    while true do
      ::L17::
      goto L36
      while true do
        ::L24::
        v2 = k310(nil[k489])
        goto L29
        -- loop back to L63
        ::L29::
        if not false then goto L17 end
        goto L49
        -- loop back to L83
        ::L36::
        v3 = v2(u431 ~= k490)
        if not (v3) then goto L88 end
        -- loop back to L73
        ::L45::
        -- loop back to L93
        ::L49::
        -- loop back to L90
        u432 = u433 + k417
        -- loop back to L24
        v4 = k491[k492](nil)
        if not (v4) then goto L24 end
      end
      -- loop back to L53
      ::L63::
      u434 = {}
      t64 = closure(0)
      u435 = t64
      goto L68
      ::L68::
      u436 = {}
      u437 = k493
      -- loop back to L60
      while true do
        ::L72::
        return
        t73 = {}
        t75 = {}
        u438 = u363 + k494
        -- loop back to L88
        t81 = {}
        ::L83::
        if not (t81) then goto L72 end
      end
      -- loop back to L7
      ::L88::
      if (u439 == k495) then goto L83 end
      -- loop back to L35
      u440 = u439 ~= k495
      -- loop back to L17
    end
  end
  if u441 then goto L63 end
  -- loop back to L4
end

-- block 19: 19 instructions
local function block19(...)
  u442 = {}
  u443 = false
  goto L7
  return
  ::L7::
  t7 = closure(0)
  t8 = closure(1)
  v1 = k408(t7, t8)
  return u444
end

-- block 20: 7 instructions
local function block20(...)
  t1 = {}
  v1 = g15(nil)
  return
end

-- block 21: 47 instructions
local function block21(...)
  v1 = k470[k496]()
  goto L8
  ::L8::
  u445 = {}
  u428 = v1
  v2 = k399(u446)
  if (v2 == k413) then
    -- loop back to L44
  end
  while true do
    ::L17::
    if (v2 == k413) then
      -- loop back to L46
      while true do
        t20 = {}
        -- loop back to L39
        v3 = false(u330[k408][k497], k498)
        if v3 then goto L17 end
        -- loop back to L20
      end
    end
    return
    v4 = v3(u330, k499)
    -- loop back to L17
  end
  -- loop back to L33
  k500 = true
  -- loop back to L36
end

-- block 22: 98 instructions
local function block22(...)
  t4 = {}
  t5 = {}
  t7 = closure(0)
  t5[k501] = t7
  goto L56
  while true do
    t11 = closure(2)
    t5[k502] = t11
    v1 = k503(t4, t5)
    u447 = {}
    u448 = v1
    -- loop back to L79
    if (arg1[u449] == k475) then goto L88 end
    -- loop back to L85
    while true do
      ::L28::
      -- loop back to L64
      if not (k408) then goto L28 end
      goto L35
      ::L32::
      g16 = true
      return
      ::L35::
      k504 = true
      -- loop back to L28
    end
    if (k505[k506] ~= k507) then
      t40 = {}
      -- loop back to L73
    end
    t44 = {}
    t45 = {}
    -- loop back to L11
  end
  while true do
    v2 = k508(t44, t45)
    -- loop back to L29
    t52 = closure(1)
    v2 ~= nil[k509] = t52
    v3 = arg2(k510, v2 ~= nil)
    -- loop back to L94
    ::L56::
    v4 = arg4(arg3, v3)
    u450 = {}
    u451 = v4
    -- loop back to L21
    t64 = {}
    v5 = arg5(u452, k404, t64)
    if not (v5) then goto L32 end
    -- loop back to L92
    k511 = true
    -- loop back to L44
    nil[k512] = k513
    -- loop back to L47
  end
  k514 = true
  goto L88
  ::L88::
  t88 = {}
  t89 = {}
  -- loop back to L52
  g17 = true
  -- loop back to L32
  u453 = {}
  u454 = t89
  v6 = u455()
  -- loop back to L39
end

-- block 23: 3 instructions
local function block23(...)
  return k408
  return
end

-- block 24: 3 instructions
local function block24(...)
  return k408
  return
end

-- block 25: 1 instructions
local function block25(...)
  return
end

-- block 26: 71 instructions
local function block26(...)
  u1 = {}
  t4 = closure(0)
  u456 = t4
  goto L48
  while true do
    ::L7::
    goto L15
    while true do
      ::L15::
      v1 = k408(k499)
      t16 = {}
      -- loop back to L68
      v2 = k487(k515)
      v3 = u457(v2, false)
      -- loop back to L46
      v4 = k436(u458)
      -- loop back to L64
      ::L33::
      u459 = {}
      u460 = true
      t36 = {}
      if not (u461) then goto L15 end
    end
    goto L53
    while true do
      v5 = k399()
      -- loop back to L33
      ::L46::
      return
      ::L48::
      if not (k516) then goto L33 end
      -- loop back to L44
    end
    ::L53::
    v6 = k517(u462)
    v7 = u463(v6, true)
    if not (k452) then goto L7 end
    -- loop back to L30
    if not true then goto L46 end
    -- loop back to L22
    v8 = u464(v5, k516)
    -- loop back to L7
  end
  v9 = v1(v3, false)
  -- loop back to L62
end

-- block 27: 81 instructions
local function block27(...)
  v1 = k518(u465)
  goto L38
  while true do
    ::L6::
    if not (k519) then goto L66 end
    goto L30
    while true do
      v2 = g18()
      goto L21
      v3 = g19()
      -- loop back to L51
      while true do
        ::L21::
        -- loop back to L25
        -- loop back to L60
        if not (k405) then goto L21 end
      end
      -- loop back to L11
    end
    v4 = v1(k470, u457)
    -- loop back to L75
    ::L30::
    v5 = g20()
    -- loop back to L81
    v6 = arg2(arg1, v4 ~= nil)
    -- loop back to L23
    ::L38::
    if (arg3 == v6 == nil) then goto L62 end
    goto L43
    ::L43::
    v7 = k448(u466, k442)
    if (v7 ~= nil) then
      -- loop back to L72
      ::L51::
      -- loop back to L62
      -- loop back to L6
      -- loop back to L78
    end
    if u467 then goto L6 end
  end
  -- loop back to L57
  ::L62::
  return
  while true do
    ::L66::
    -- loop back to L33
    v8 = g21()
    -- loop back to L22
    if not (k520) then goto L51 end
    -- loop back to L15
    v9 = k521(u468, k512)
    -- loop back to L53
    -- loop back to L66
  end
end

-- block 28: 112 instructions
local function block28(...)
  u469 = {}
  u456 = g1[k497]
  goto L24
  while true do
    ::L7::
    return
    while true do
      -- loop back to L79
      t13 = {}
      -- loop back to L65
      ::L19::
      if k522 then goto L7 end
      -- loop back to L11
    end
    ::L24::
    goto L27
    ::L27::
    v1 = u330[k521](u330)
    u470 = {}
    u471 = false
    goto L54
    while true do
      -- loop back to L78
      if (k523 == k524) then
        -- loop back to L107
      end
      v2 = k525(u472)
      if (v2 == k526) then
        -- loop back to L73
      end
      -- loop back to L87
      if not (u197) then goto L75 end
      -- loop back to L39
    end
    ::L54::
    u473 = {}
    u474 = {}
    u475 = u197
    u476 = k527
    -- loop back to L13
    v3 = lad(u477)
    v4 = call_frame(0, 1)
    -- loop back to L89
    u478 = u479 + k415
    -- loop back to L51
    while true do
      ::L75::
      if not (v4) then goto L19 end
      -- loop back to L86
      -- loop back to L75
    end
    v5 = v1(false, v4 < k528)
    -- loop back to L7
  end
  -- loop back to L19
  while true do
    v6 = g22(v5, u480 == u481)
    if v6 == nil then goto L112 end
    goto L97
    -- frame: collect the arguments pushed so far
    -- loop back to L87
  end
  ::L97::
  t97 = {}
  t98 = {}
  v7 = nil(u482)
  -- loop back to L42
  u483 = u484 + k470
  -- loop back to L46
  ::L112::
  -- loop back to L52
end

-- block 29: 27 instructions
local function block29(...)
  goto L16
  while true do
    if (g4[k408][k416]) then
      goto L14
      ::L14::
      k529 = true
      goto L23
      ::L16::
      v1 = arg1(k411)
      -- loop back to L11
    end
  end
  ::L23::
  k530 = true
  return
end

-- block 30: 232 instructions
local function block30(...)
  v1 = k519(k531)
  t6 = {}
  t7 = {}
  goto L153
  while true do
    if (t7 == k532) then
      goto L24
      u485 = t6
      u486 = v1 ~= k533
      -- loop back to L195
      ::L24::
      -- loop back to L203
      t26 = {}
      -- loop back to L188
      while true do
        goto L37
        goto L98
        ::L37::
        v2 = k448(u487)
        v3 = call_frame(0, 1)
        -- frame: collect the arguments pushed so far
        goto L72
        ::L42::
        t42 = {}
        t43 = {}
        v4 = k534(k315)
        -- loop back to L211
        -- loop back to L125
        v5 = k535(k536)
        goto L67
        ::L58::
        goto L72
        while true do
          ::L59::
          -- loop back to L127
          v6 = u488(u489)
          -- loop back to L223
          ::L67::
          if not false then goto L98 end
          -- loop back to L102
          if (v5 == k537 == v6) then goto L125 end
          -- loop back to L116
          ::L72::
          v7 = g23(v3, v5 ~= k537 == v6)
          if v7 == nil then goto L59 end
        end
        -- loop back to L105
        v8 = call_frame(0, 0)
        -- loop back to L145
        ::L79::
        if not (v7 .. v8 .. k538) then goto L127 end
        -- loop back to L33
      end
      ::L98::
      -- loop back to L199
      v9 = lad(k422, k248[k539])
      if v9 == nil then goto L134 end
      -- loop back to L151
    end
    -- loop back to L99
    return
    v10 = k540(u490)
    -- loop back to L70
    while true do
      v11 = u363(u491)
      -- loop back to L232
      -- loop back to L221
      u492 = {}
      u493 = nil
      u494 = k541
      if not (u495) then goto L79 end
      -- loop back to L144
      ::L125::
      if not (u495) then goto L58 end
      -- loop back to L110
    end
    ::L127::
    -- loop back to L201
    -- loop back to L42
    -- loop back to L229
    ::L134::
    v12 = k542(k543)
    t135 = {}
    if not (v12 == k420) then goto L201 end
    -- loop back to L173
    -- loop back to L163
    u496 = {}
    u497 = u498
    -- loop back to L174
    v13 = k544(k545)
    -- loop back to L14
  end
  ::L153::
  if not (v13) then goto L42 end
  goto L202
  while true do
    v14 = u499(k546, k547)
    -- frame: collect the arguments pushed so far
    u500 = {}
    -- loop back to L117
    v15 = v11(u491)
    -- loop back to L79
    -- loop back to L159
  end
  t174 = closure(0)
  v16 = k548(t174)
  u501 = {}
  t180 = closure(1)
  u502 = t180
  -- loop back to L26
  t188 = {}
  t189 = {}
  goto L224
  if (k549) then
    -- loop back to L131
    v17 = k549(k550, k551)
    -- loop back to L74
    ::L201::
    return
    ::L202::
    return
    v18 = k212(k552, k553)
    -- frame: collect the arguments pushed so far
    u503 = {}
    u504 = {}
    -- loop back to L16
    t211 = {}
    t212 = {}
    if (k554 == k555) then goto L67 end
    -- loop back to L54
    v19 = g24[k554 ~= k555](lad, -k408)
    -- loop back to L50
    ::L223::
    -- loop back to L101
    ::L224::
    -- append the frame results to v19
    v20 = lad(v19)
    v21 = call_frame(0, 1)
    -- frame: collect the arguments pushed so far
    -- loop back to L99
  end
  if not (v21) then goto L223 end
  -- loop back to L62
  -- loop back to L58
end

-- block 31: 33 instructions
local function block31(...)
  if not (k556) then
    -- loop back to L28
    -- loop back to L24
    ::L8::
    return
  end
  while true do
    u505 = {}
    u506 = g14
    if not (u446) then goto L8 end
    -- loop back to L7
    while true do
      if not (k415) then goto L25 end
      -- loop back to L31
      v1 = k556(u358)
      u507 = {}
      u508 = v1
      -- loop back to L14
    end
    -- loop back to L16
    ::L25::
    -- loop back to L8
    -- loop back to L9
  end
  v2 = k412(u509)
  -- loop back to L25
end

-- block 32: 48 instructions
local function block32(...)
  goto L24
  while true do
    v1 = k498(u510)
    goto L15
    while true do
      ::L10::
      return
      while true do
        ::L11::
        if not (v1) then goto L10 end
        -- loop back to L29
        ::L15::
        goto L21
        v2 = lad(k557 == k408, g25, k558, true)
        -- loop back to L11
        ::L21::
        if not (v2) then goto L11 end
      end
      goto L38
      ::L24::
      v3 = arg1(v2, u511)
      -- frame: collect the arguments pushed so far
      u512 = {}
      -- loop back to L39
      v4 = g26()
      -- loop back to L10
    end
    ::L38::
    -- loop back to L19
    u513 = {}
    u514 = u480
    u515 = u480[k405]
    if not (u363) then goto L21 end
    -- loop back to L8
  end
end

-- block 33: 44 instructions
local function block33(...)
  if not (k559) then
    -- loop back to L29
    ::L5::
    k560 = true
    return
    return
    ::L11::
    t11 = {}
    -- loop back to L24
  end
  while true do
    if not (k408[t11]) then goto L11 end
    -- loop back to L7
    -- loop back to L5
    -- loop back to L11
    v1 = k561(true, k562)
    u516 = {}
    goto L30
    -- loop back to L18
  end
  ::L30::
  u517 = k563
  v2 = k564(u518)
  if (v2 == k565) then goto L5 end
  goto L43
  ::L43::
  v3 = k422(k566, k423)
  -- loop back to L21
end

-- block 34: 36 instructions
local function block34(...)
  t3 = closure(0)
  goto L16
  goto L23
  while true do
    u519 = t3
    goto L13
    t10 = {}
    t11 = {}
    ::L13::
    if not (t11) then goto L23 end
    -- loop back to L31
    -- loop back to L36
    ::L16::
    v1 = not u520(t10)
    -- frame: collect the arguments pushed so far
    u521 = {}
    u522 = {}
    u523 = k493
    -- loop back to L6
  end
  ::L23::
  t23 = closure(1)
  v2 = k408(t23)
  u524 = {}
  u525 = v2
  if (not u526) then
    goto L33
    return
    ::L33::
    v3 = g23()
    -- loop back to L15
  end
  return
end

-- block 35: 16 instructions
local function block35(...)
  goto L14
  return
  ::L14::
  goto L15
  ::L15::
  v1 = g4[k567][k408](g4[k567], k512)
  return
end

-- block 36: 79 instructions
local function block36(...)
  v1 = k568(g27)
  if (v1 ~= k505) then
    goto L28
    while true do
      if (arg2 == arg1) then goto L34 end
      t12 = {}
      -- loop back to L78
      v2 = arg5(arg4[arg3])
      -- loop back to L11
    end
    while true do
      goto L36
      goto L34
      ::L28::
      v3 = k489(k569, k570)
      goto L54
      ::L34::
      v4 = k571(g28[k572])
      goto L51
      ::L36::
      v5 = k408(v3, v4)
      goto L45
      v6 = k487(k399, k494)
      goto L46
      while true do
        ::L45::
        return
        ::L46::
        -- loop back to L72
        ::L51::
        if (k310 == true) then goto L45 end
      end
      -- loop back to L22
    end
    ::L54::
    t54 = {}
    t55 = {}
    goto L66
    v7 = arg6(v2[k573])
    -- loop back to L67
  end
  ::L66::
  -- loop back to L59
  if (k574) then
    -- loop back to L42
  end
  -- loop back to L16
  v8 = true(k431, k427)
  -- loop back to L24
end

-- block 37: 64 instructions
local function block37(...)
  goto L7
  ::L7::
  u343 = {}
  u344 = g1[k427][k405]
  if (u527) then
    goto L23
    if (u527 == k557) then goto L43 end
    -- loop back to L36
    ::L23::
    -- loop back to L49
  end
  while true do
    u528 = {}
    u529 = k575
    -- loop back to L51
    ::L30::
    goto L50
    v1 = k408(u431)
    -- loop back to L18
    v2 = g29()
    goto L43
    ::L43::
    -- loop back to L58
    v3 = g30()
    -- loop back to L53
    -- loop back to L24
  end
  while true do
    ::L50::
    return
    if not (u363[k576][v3]) then goto L50 end
  end
  -- loop back to L33
  -- loop back to L30
  t58 = {}
  t59 = {}
  v4 = nil(u363, k496)
  if v4 then goto L30 end
  -- loop back to L45
end

-- block 38: 114 instructions
local function block38(...)
  goto L93
  while true do
    ::L16::
    v1 = true(u363)
    if v1 ~= k577 then goto L89 end
    -- loop back to L87
    while true do
      ::L24::
      -- loop back to L98
      t25 = {}
      u530 = op_c(k578, v1 ~= k577)
      t28 = {}
      t30 = {}
      -- loop back to L77
      v2 = g29()
      goto L43
      ::L43::
      -- loop back to L24
    end
    v3 = g30()
    -- loop back to L16
    u531 = v3
    v4 = k463(u463)
    -- loop back to L113
    t59 = {}
    -- loop back to L79
    -- loop back to L89
    ::L65::
    if not (v2 == #u332) then goto L16 end
  end
  -- loop back to L45
  while true do
    v5 = g31()
    goto L88
    -- loop back to L106
    t79 = {}
    -- loop back to L65
    -- loop back to L64
    while true do
      ::L88::
      return
      ::L89::
      if not (k517) then goto L24 end
      -- loop back to L36
      ::L93::
      v6 = #u363(g32[k408][k579] == k448, k518)
      u532 = {}
      -- loop back to L27
      if not (v6) then goto L88 end
    end
    -- loop back to L71
  end
  t100 = {}
  v7 = t100(g32[k408], k270)
  u533 = {}
  -- loop back to L48
  if v7 then goto L65 end
  -- loop back to L59
end

-- block 39: 29 instructions
local function block39(...)
  u469 = {}
  u456 = k408 / k420
  goto L16
  while true do
    g33 = false
    goto L22
    ::L16::
    if false then
      -- loop back to L14
    end
  end
  ::L22::
  t22 = {}
  t23 = {}
  g34 = t23
  return
end

-- block 40: 66 instructions
local function block40(...)
  if (k498) then
    goto L13
    if (u534[false] ~= u340) then
      -- loop back to L53
      ::L13::
      v1 = k408()
      u535 = {}
      u536 = v1
      goto L17
      ::L17::
      t17 = {}
      u537 = {}
      u538 = t17
      -- loop back to L41
      v2 = arg2[arg1](k38, k580)
      -- loop back to L59
    end
    u330[u363] = nil
    goto L42
    -- loop back to L29
  end
  ::L42::
  return
  while true do
    u330[u363] = u539
    -- loop back to L10
    v3 = g35()
    goto L56
    ::L56::
    -- loop back to L34
    v4 = true(true * k422)
    u540 = {}
    u541 = v4
    -- loop back to L46
  end
end

-- block 41: 47 instructions
local function block41(...)
  u469 = {}
  goto L17
  while true do
    goto L12
    ::L12::
    v1 = k470(k490, k413)
    t13 = {}
    goto L40
    ::L17::
    u542 = k414[k499]
    v2 = k408(u457)
    t24 = {}
    if (nil == k526) then
      goto L37
      ::L37::
      -- loop back to L47
      ::L40::
      return
    end
    if not true then goto L40 end
    -- loop back to L11
  end
  -- loop back to L41
end

-- block 42: 16 instructions
local function block42(...)
  if (k404) then
    -- loop back to L11
    v1 = g27()
    goto L8
    ::L8::
    goto L9
  end
  ::L9::
  return
  v2 = k329()
  v3 = k408()
  if (v2 == v3) then goto L8 end
  -- loop back to L5
end

-- block 43: 52 instructions
local function block43(...)
  t3 = {}
  t4 = {}
  goto L40
  while true do
    ::L8::
    return
    v1 = k581(k582, k583)
    goto L19
    while true do
      v2 = v1(u345)
      goto L35
      ::L19::
      -- loop back to L8
      v3 = k584(k525, k506)
      t25 = {}
      t26 = {}
      -- loop back to L52
      v4 = k558(k517, v2)
      u543 = {}
      u544 = v4
      -- loop back to L15
    end
    ::L35::
    if (k558 == k402) then goto L52 end
    -- loop back to L23
    ::L40::
    t40 = {}
    -- loop back to L29
    if (k585 == k586) then goto L8 end
  end
  -- loop back to L12
  ::L52::
  -- loop back to L45
end

-- block 44: 64 instructions
local function block44(...)
  if (nil) then
    goto L58
    while true do
      ::L6::
      return
      goto L37
      while true do
        u535 = {}
        u545 = {}
        t16 = {}
        u508 = k433
        goto L20
        ::L20::
        u546 = k557
        if (u547 ~= nil) then
          -- loop back to L47
          t26 = {}
          t27 = {}
        end
        while true do
          if (u547 == nil) then goto L62 end
          -- loop back to L41
          t32 = {}
          t33 = {}
          -- loop back to L29
        end
        ::L37::
        v1 = t32[t33]()
        -- frame: collect the arguments pushed so far
        -- loop back to L14
      end
      v2 = g36()
      goto L62
      -- loop back to L32
      ::L58::
      goto L63
      t59 = {}
      t60 = {}
      ::L62::
      -- loop back to L6
    end
  end
  ::L63::
  if not (nil[k487]) then goto L6 end
  -- loop back to L10
end

-- block 45: 26 instructions
local function block45(...)
  v1 = g1[k587][k493](g1[k587], k408)
  goto L25
  while true do
    v2 = g37()
    t19 = {}
    t20 = {}
    goto L23
    while true do
      ::L23::
      return
      ::L25::
      if (v1 == k404) then goto L23 end
    end
    -- loop back to L17
  end
end

-- block 46: 43 instructions
local function block46(...)
  v1 = k588[k408]()
  goto L10
  while true do
    v2 = arg1[v1]()
    -- loop back to L39
    ::L10::
    u548 = {}
    u549 = v2
    -- loop back to L7
  end
  while true do
    v3 = k470(k435, k412)
    -- loop back to L35
    if not (u547 >= v3) then goto L35 end
    -- loop back to L18
  end
  while true do
    u550 = {}
    u551 = k493
    t27 = {}
    t28 = {}
    -- loop back to L23
    ::L35::
    return
    t39 = {}
    t40 = {}
    v4 = t40()
    -- loop back to L25
  end
end

-- block 47: 18 instructions
local function block47(...)
  while true do
    if true then
      goto L7
      ::L7::
      -- loop back to L12
    end
    return
    v1 = k414[k420](k490 ^ k408)
    t13 = {}
    t14 = {}
    goto L18
    ::L18::
    -- loop back to L2
  end
end

-- block 48: 43 instructions
local function block48(...)
  while true do
    if true then
      t3 = {}
      -- loop back to L30
      v1 = k414()
      goto L16
      ::L16::
      v2 = arg1(k587 + v1 % k413)
      t19 = closure(0)
      v3 = k490(t19)
      t22 = {}
      t23 = {}
      -- loop back to L39
    end
    return
    -- loop back to L8
    while true do
      t35 = closure(2)
      v4 = k589(t35)
      goto L43
      t39 = closure(1)
      v5 = k556(t39)
      -- loop back to L35
    end
    ::L43::
    -- loop back to L2
  end
end

-- block 49: 82 instructions
local function block49(...)
  if (k422) then
    -- loop back to L69
    ::L7::
    v1 = k569(u552, k411)
    -- loop back to L57
    t11 = {}
    -- loop back to L62
  end
  while true do
    u535 = {}
    u536 = t11
    v2 = k409(u553)
    goto L59
    while true do
      v3 = g38()
      goto L41
      t32 = {}
      t33 = {}
      -- loop back to L71
      ::L41::
      -- loop back to L7
      v4 = g39()
      -- loop back to L13
      ::L52::
      v5 = k493(u463, k590)
      if (v5 == nil) then goto L7 end
      -- loop back to L26
    end
    if (k591) then
      -- loop back to L43
      ::L59::
      if not (u330) then goto L63 end
      -- loop back to L32
      -- loop back to L52
    end
    goto L63
    ::L63::
    return
    v6 = k592(g40)
    -- loop back to L14
  end
  v7 = t32(t33, v6)
  t72 = {}
  t73 = {}
  if (v7 == nil) then goto L52 end
  goto L80
  ::L80::
  v8 = g41()
  -- loop back to L61
end

-- block 50: 80 instructions
local function block50(...)
  if (k408) then
    goto L60
    while true do
      v1 = arg1(k408)
      if (v1) then
        goto L21
        ::L7::
        u343 = {}
        t8 = closure(0)
        u428 = t8
        -- loop back to L45
        t12 = {}
        -- loop back to L79
        ::L21::
        t21 = {}
        t22 = {}
        goto L29
        ::L29::
        u554 = u555 + k310
        goto L41
        v2 = g42()
        -- loop back to L64
      end
      ::L41::
      v3 = u556(k492)
      -- loop back to L65
      u557 = {}
      u558 = false
      -- loop back to L4
    end
    ::L60::
    goto L62
  end
  ::L62::
  if k402[k593] then goto L7 end
  goto L67
  while true do
    ::L64::
    return
    if (k557) then
      -- loop back to L17
      ::L67::
      return
    end
    if not (u559 == k558) then goto L64 end
  end
  -- loop back to L36
  -- loop back to L7
  u438 = u463
  -- loop back to L76
end

-- block 51: 20 instructions
local function block51(...)
  u442 = {}
  u443 = false
  t5 = closure(0)
  t8 = closure(1)
  goto L11
  return
  ::L11::
  v1 = k408(t5, t8)
  t16 = {}
  goto L20
  ::L20::
  return u363
end

-- block 52: 8 instructions
local function block52(...)
  v1 = g27(nil)
  return
end

-- block 53: 53 instructions
local function block53(...)
  t4 = {}
  t5 = {}
  goto L50
  while true do
    g43 = true
    -- loop back to L45
    v1 = t4(t5, k498)
    if not (v1) then
      -- loop back to L28
      if (v1 == k408) then
        -- loop back to L34
      end
    end
    if not (v1 == k408) then goto L45 end
    -- loop back to L9
  end
  goto L37
  goto L44
  ::L37::
  t37 = {}
  v2 = u330(u330, k399)
  -- loop back to L19
  ::L44::
  -- loop back to L12
  ::L45::
  return
  while true do
    v3 = k488(u560)
    -- loop back to L17
    ::L50::
    v4 = v3()
    u561 = {}
    u562 = v4
    -- loop back to L48
  end
end

-- block 54: 44 instructions
local function block54(...)
  if (k588) then
    goto L21
    while true do
      -- append the frame results to k594
      v1 = k591(k594)
      v2 = call_frame(0, 1)
      -- loop back to L43
      ::L11::
      -- loop back to L32
      ::L12::
      goto L30
      v3 = g44()
      -- loop back to L31
      ::L21::
      goto L22
      ::L22::
      t22 = {}
      t26 = {}
      t27 = {}
      -- loop back to L7
    end
  end
  ::L30::
  return
  -- loop back to L11
  while true do
    v4 = lad(k595, k493)
    if v4 == nil then goto L12 end
    goto L38
    ::L38::
    v5 = k512(u563)
    if not (v5) then goto L11 end
    t40 = {}
    -- loop back to L14
    -- frame: collect the arguments pushed so far
    -- loop back to L32
  end
end

-- block 55: 67 instructions
local function block55(...)
  t1 = {}
  u564 = {}
  u565 = {}
  u336 = k408
  goto L52
  while true do
    u348 = k565
    -- fornum step on u197
    if u197 and u197[3] > 0 and u197[1] + u197[3] <= u197[2] then goto L32 end
    goto L26
    while true do
      u566 = t1
      -- loop back to L62
      ::L26::
      -- loop back to L67
      ::L32::
      goto L40
      return
      while true do
        u567 = k423[k436]
        goto L51
        ::L40::
        t40 = {}
        t42 = {}
        v1 = t40(t42, u197)
        u568 = {}
        -- loop back to L34
      end
      ::L51::
      -- loop back to L12
    end
    ::L52::
    u569 = u330 + v1 % k421
    -- fornum: u197 = {k418, #u570, k420}
    if not ((k420 > 0 and k418 <= #u570) or (k420 <= 0 and k418 >= #u570)) then goto L26 end
    -- loop back to L32
    -- loop back to L9
  end
  t63 = {}
  return u461 * k424 + u571 % k419 + u572
end

-- block 56: 24 instructions
local function block56(...)
  v1 = k498(u465)
  goto L9
  while true do
    return false
    ::L9::
    if (v1 == k408) then goto L15 end
    -- loop back to L6
  end
  return
  while true do
    return u573
    ::L15::
    u545 = {}
    u574 = false
    t18 = closure(0)
    v2 = k493(t18)
    -- loop back to L13
  end
  -- loop back to L15
end

-- block 57: 40 instructions
local function block57(...)
  goto L7
  t5 = {}
  while true do
    ::L7::
    v1 = k498(g4, nil)
    if v1 == nil then goto L23 end
    goto L14
    ::L14::
    v2 = k405(u361)
    goto L17
    ::L17::
    t17 = {}
    t18 = {}
    if (v2 == k408) then
      -- loop back to L40
      ::L23::
      return
      goto L25
      ::L25::
      -- loop back to L7
    end
  end
  while true do
    if not (v2 == k408) then goto L25 end
    goto L29
    ::L29::
    k596 = true
    return
    v3 = falsefalse
    -- loop back to L26
  end
  -- loop back to L31
end

-- block 58: 93 instructions
local function block58(...)
  if not (k527) then
    -- loop back to L85
    v1 = arg1(k527)
    -- loop back to L70
    v2 = arg2(v1 == k431, u575)
    -- frame: collect the arguments pushed so far
    -- loop back to L37
    if not (arg3) then goto L63 end
    goto L18
    ::L14::
    if not (arg4) then goto L78 end
    goto L24
    ::L18::
    -- loop back to L63
    ::L24::
    v3 = k597(u511)
    u550 = {}
    u551 = v3
    -- loop back to L65
  end
  while true do
    u543 = {}
    u544 = u360
    -- loop back to L12
    while true do
      ::L34::
      -- loop back to L92
      u576 = {}
      u577 = {}
      u578 = nil
      u514 = k598
      if (u579) then
        goto L51
        t44 = {}
        ::L51::
        -- loop back to L4
        while true do
          ::L52::
          -- loop back to L78
          u580 = u581
          -- loop back to L52
          -- loop back to L9
          ::L63::
          if not (k599) then goto L14 end
          -- loop back to L89
          v4 = k586(k599)
          if not (v4 == k408) then goto L52 end
        end
        -- loop back to L57
      end
      if not (lad) then goto L34 end
      goto L73
      ::L73::
      u582 = u583
      -- loop back to L34
    end
    ::L78::
    if not (k561) then goto L92 end
    -- loop back to L62
    -- loop back to L30
  end
  v5 = k400(u584)
  -- loop back to L14
  ::L92::
  k600 = u585
  return
end

-- block 59: 333 instructions
local function block59(...)
  u586 = {}
  u2 = k495
  goto L174
  while true do
    v1 = u363(u587)
    goto L229
    while true do
      goto L132
      while true do
        -- loop back to L301
        while true do
          -- loop back to L226
          ::L24::
          if not (k415) then goto L171 end
          -- loop back to L116
          ::L26::
          -- loop back to L311
          -- loop back to L97
          while true do
            v2 = lad(k601)
            -- frame: collect the arguments pushed so far
            u588 = {}
            u589 = {}
            u590 = u591
            u592 = k17
            -- loop back to L134
            -- loop back to L30
          end
          v3 = k400(k602)
          t47 = {}
          t48 = {}
          if not (t48) then goto L300 end
          -- loop back to L275
          while true do
            ::L54::
            u593 = {}
            u594 = nil
            -- loop back to L192
            v4 = t47(u595)
            if not (v4) then goto L123 end
            -- loop back to L90
            u596 = v3
            u597 = lad
            -- loop back to L281
            if k603 then goto L218 end
            -- loop back to L296
            -- loop back to L161
            if u598[k604] then goto L54 end
          end
          -- loop back to L249
          t81 = {}
          t82 = {}
          -- loop back to L111
          ::L86::
          if not (k594[k605]) then goto L332 end
          -- loop back to L23
        end
        goto L91
        return
        ::L91::
        if not (k606 == u598[k604]) then goto L320 end
        -- loop back to L74
        v5 = u599(u600)
        -- loop back to L223
        ::L97::
        u601 = {}
        u602 = nil
        -- loop back to L19
      end
      while true do
        u603 = {}
        u604 = lad
        u605 = {}
        -- loop back to L252
        v6 = k607false
        -- loop back to L256
        ::L111::
        u606 = {}
        u607 = v6
        -- loop back to L105
      end
      u608 = u609
      goto L171
      while true do
        t118 = closure(2)
        v7 = k608(t118)
        goto L195
        ::L123::
        t123 = {}
        t124 = {}
        u610 = {}
        u611 = nil
        -- loop back to L284
        while true do
          ::L130::
          if not (u612) then goto L86 end
          goto L188
          ::L132::
          if not (u612) then goto L311 end
          -- loop back to L259
          t134 = {}
          if not (t134) then goto L91 end
          -- loop back to L243
          -- loop back to L109
          v8 = u363(u613)
          -- loop back to L24
          -- loop back to L218
          ::L161::
          u614 = {}
          t162 = {}
          u615 = t162
          -- loop back to L94
          ::L169::
          if u616 then goto L290 end
          goto L182
          ::L171::
          -- loop back to L332
          ::L174::
          u617 = {}
          t175 = closure(0)
          u618 = t175
          -- loop back to L58
          ::L182::
          -- loop back to L290
          ::L188::
          -- loop back to L86
          -- loop back to L54
          v9 = g45[k609](u619)
          if not (v9) then goto L289 end
          -- loop back to L325
          ::L195::
          -- loop back to L130
        end
        while true do
          k610 = u620
          -- loop back to L280
          -- loop back to L315
          v10 = k542(u621)
          u622 = {}
          u623 = v10
          -- loop back to L46
          while true do
            -- loop back to L250
            ::L218::
            u624 = {}
            u625 = not k493
            -- loop back to L313
            if not (u491 == k472) then goto L256 end
            -- loop back to L217
          end
          v11 = u363(u491 == k472, u626)
          -- frame: collect the arguments pushed so far
          -- loop back to L261
          ::L229::
          if not (u627) then goto L280 end
          -- loop back to L197
        end
        if k611 then goto L161 end
        t233 = {}
        t234 = {}
        -- loop back to L70
        v12 = true(u482)
        -- loop back to L89
        -- loop back to L190
        if not (k612) then
          -- loop back to L150
          t252 = closure(1)
          u628 = t252
          -- loop back to L118
        end
      end
      ::L256::
      if not (k613) then goto L195 end
      -- loop back to L66
      if k520 then goto L97 end
      -- loop back to L29
      u629 = {}
      u630 = {}
      u631 = k520
      u632 = k612
      if not (u633) then goto L24 end
      -- loop back to L154
      if not (k614) then goto L111 end
      -- loop back to L81
      u634 = u635
      t276 = {}
      t277 = {}
      -- loop back to L300
      ::L280::
      return
      if not (t277) then goto L315 end
      -- loop back to L203
      if not (k615) then goto L169 end
      -- loop back to L45
      ::L289::
      -- loop back to L320
      ::L290::
      if not true then goto L132 end
      -- loop back to L15
    end
    if not (k616) then goto L218 end
    -- loop back to L160
    ::L300::
    -- loop back to L26
    v13 = t277(true, k616)
    -- frame: collect the arguments pushed so far
    u636 = {}
    u637 = {}
    -- loop back to L61
    ::L311::
    if u638 then goto L130 end
    -- loop back to L232
    if t276 then goto L111 end
    -- loop back to L270
    ::L315::
    if not (t276) then goto L26 end
    t316 = {}
    t317 = {}
    -- loop back to L206
    ::L320::
    -- loop back to L169
    u639 = u640
    -- loop back to L289
    -- loop back to L123
    ::L332::
    if not (u641) then goto L229 end
    -- loop back to L11
  end
end

-- block 60: 78 instructions
local function block60(...)
  v1 = g1(u465)
  goto L52
  while true do
    if (u642) then
      -- loop back to L76
      while true do
        v2 = v1(u642)
        -- frame: collect the arguments pushed so far
        u643 = {}
        u644 = {}
        u645 = arg1
        goto L14
        ::L14::
        u339 = arg2
        if (u646) then
          -- loop back to L39
          -- loop back to L44
        end
        return false
        ::L30::
        -- loop back to L8
      end
      return false
      -- loop back to L22
      ::L44::
      -- loop back to L56
    end
    if g46 then goto L30 end
    goto L55
    ::L52::
    if (true == k408) then goto L44 end
    -- loop back to L32
    ::L55::
    return false
    v3 = lad(k412, u647)
    -- frame: collect the arguments pushed so far
    u648 = {}
    u649 = {}
    t60 = {}
    t61 = {}
    u650 = false
    u651 = u482 == k556
    -- loop back to L6
  end
  while true do
    -- loop back to L46
    -- loop back to L30
    t69 = {}
    t70 = {}
    return
    v4 = g47(u652)
    -- loop back to L67
  end
end

-- block 61: 61 instructions
local function block61(...)
  v1 = g1(u465)
  goto L17
  while true do
    goto L9
    ::L9::
    v2 = g48(u520)
    -- loop back to L40
    while true do
      ::L14::
      if not true then goto L27 end
      -- loop back to L35
      ::L17::
      t17 = {}
      t18 = {}
      if not (true == k408) then goto L14 end
    end
    -- loop back to L56
    k617 = u511
    -- loop back to L49
    ::L27::
    if not true then goto L40 end
    t28 = {}
    t29 = {}
    -- loop back to L8
  end
  if not g49 then goto L27 end
  goto L43
  ::L40::
  if g49 then goto L61 end
  -- loop back to L24
  ::L43::
  t43 = {}
  v3 = g50(u653)
  -- loop back to L27
  return v3
  t50 = {}
  -- loop back to L14
  goto L61
  ::L61::
  return
end

-- block 62: 122 instructions
local function block62(...)
  if not (g15) then goto L94 end
  goto L53
  while true do
    ::L6::
    -- loop back to L94
    u654 = {}
    u655 = {}
    u656 = arg1
    -- loop back to L106
    while true do
      if not (arg2) then goto L89 end
      -- loop back to L34
      -- loop back to L58
      -- loop back to L62
      v1 = g51(u657)
      -- loop back to L11
    end
    v2 = g52(u353)
    goto L56
    -- loop back to L60
    return
    -- loop back to L89
    t36 = {}
    while true do
      ::L40::
      v3 = g53(u658)
      -- loop back to L90
      ::L42::
      -- loop back to L6
      ::L43::
      return
      -- loop back to L40
    end
    ::L53::
    -- loop back to L64
    v4 = k492(g54, g55)
    if v4 == nil then goto L42 end
    -- loop back to L19
    ::L56::
    if not (v4) then goto L6 end
  end
  goto L117
  while true do
    ::L58::
    if not (lad) then goto L43 end
    -- loop back to L33
    -- fornum: u482 = {k581, k434, v3}
    if not ((v3 > 0 and k581 <= k434) or (v3 <= 0 and k581 >= k434)) then goto L88 end
    goto L85
    while true do
      ::L62::
      -- fornum step on u482
      if u482 and u482[3] > 0 and u482[1] + u482[3] <= u482[2] then goto L85 end
      goto L88
      v5 = g56(v2 == k420, k408)
      -- frame: collect the arguments pushed so far
      u659 = {}
      goto L68
      ::L68::
      u436 = {}
      u437 = arg4
      u660 = arg5
      -- loop back to L112
      if not (u661) then goto L40 end
      -- loop back to L99
      ::L85::
      v6 = g57(false, false, u482)
      -- frame: collect the arguments pushed so far
      -- loop back to L7
      ::L88::
      -- loop back to L43
      ::L89::
      -- loop back to L54
      if not (g58) then goto L62 end
    end
    -- loop back to L122
    ::L94::
    if g59 then goto L58 end
  end
  -- loop back to L15
  -- loop back to L88
  while true do
    v7 = k587(not g59)
    v8 = call_frame(0, 1)
    -- frame: collect the arguments pushed so far
    -- loop back to L54
    u662 = v8
    -- loop back to L75
    if u663 then goto L56 end
    -- loop back to L26
    ::L117::
    t117 = {}
    -- loop back to L102
  end
  return
end

-- block 63: 47 instructions
local function block63(...)
  if (k408) then
    t3 = {}
    t4 = {}
    -- loop back to L47
  end
  while true do
    u343 = {}
    u664 = k408
    v1 = g44(u345)
    -- loop back to L38
    v2 = v1(k492)
    -- loop back to L7
  end
  while true do
    g60 = true
    goto L26
    while true do
      ::L26::
      -- loop back to L36
      v3 = arg2(arg1, v2)
      t29 = {}
      if (v3 == nil) then goto L26 end
    end
    -- loop back to L24
  end
  while true do
    ::L36::
    return
    if not (arg4 == arg3) then goto L36 end
  end
  goto L43
  ::L43::
  -- loop back to L27
  -- loop back to L21
end

-- block 64: 34 instructions
local function block64(...)
  t1 = {}
  t2 = {}
  goto L10
  ::L10::
  v1 = k408(g61, g62, u330, u363)
  goto L26
  while true do
    if (not v1) then
      goto L20
      while true do
        -- loop back to L34
        ::L20::
        t20 = closure(0)
        v2 = k493(t20)
        -- loop back to L18
      end
      ::L26::
      u665 = {}
      u666 = v2
      -- loop back to L13
    end
  end
  return
end

-- block 65: 8 instructions
local function block65(...)
  t1 = {}
  t2 = {}
  g27[g63] = g64
  return
end

-- block 66: 81 instructions
local function block66(...)
  t1 = {}
  u442 = {}
  u443 = t1
  goto L11
  while true do
    v1 = u552(u325)
    return
    ::L11::
    t11 = {}
    t12 = {}
    -- fornum: u480 = {arg1, k508, k38}
    if ((k38 > 0 and arg1 <= k508) or (k38 <= 0 and arg1 >= k508)) then
      -- loop back to L72
      v2 = arg2[k525](u657)
      goto L35
      while true do
        -- loop back to L78
        -- loop back to L24
      end
      ::L35::
      v3 = k618[k619](u667)
      -- loop back to L74
      goto L49
      while true do
        v4 = #true + u668 * k620()
        -- loop back to L30
        ::L49::
        -- loop back to L42
      end
    end
    t53 = {}
    t54 = {}
    -- loop back to L8
  end
  while true do
    t65 = {}
    t66 = {}
    -- loop back to L19
    while true do
      ::L72::
      -- loop back to L41
      return
      v5 = call_frame(0, 0)
      t66[u669 * k576] = v5
      -- fornum step on u480
      if u480 and u480[3] > 0 and u480[1] + u480[3] <= u480[2] then goto L72 end
    end
    -- loop back to L53
    u670 = {}
    u671 = t65
    -- loop back to L65
  end
end

-- block 67: 12 instructions
local function block67(...)
  t4 = {}
  v1 = t4(k408)
  g65[g66] = v1
  return
end

-- block 68: 12 instructions
local function block68(...)
  t4 = {}
  v1 = g64(k408)
  t9 = closure(0)
  t4[v1] = t9
  true[g22] = t4
  return
end

-- block 69: 10 instructions
local function block69(...)
  t3 = {}
  v1 = k420(k408, false)
  return
end

-- block 70: 13 instructions
local function block70(...)
  v1 = g67(k408)
  v2 = g68(k416)
  g1[k420 .. v1] = v2
  t11 = {}
  return
end

-- block 71: 3 instructions
local function block71(...)
  return u672
  return
end

-- block 72: 75 instructions
local function block72(...)
  t5 = {}
  t6 = {}
  v1 = nil(u330)
  goto L12
  ::L12::
  if (v1 == k518) then goto L40 end
  goto L35
  while true do
    -- loop back to L27
    -- loop back to L40
    ::L18::
    if not (u646) then goto L27 end
    -- loop back to L16
  end
  while true do
    -- loop back to L67
    goto L31
    ::L27::
    if k408 then goto L67 end
    -- loop back to L22
  end
  ::L31::
  v2 = k408(g20, u509)
  -- frame: collect the arguments pushed so far
  goto L52
  ::L35::
  return nil
  ::L40::
  u429 = {}
  u673 = true
  t46 = closure(0)
  v3 = k499(t46)
  -- loop back to L26
  return
  ::L52::
  u674 = {}
  u675 = {}
  u676 = true
  u371 = v3
  if not (u677) then goto L18 end
  goto L75
  while true do
    v4 = true(u677)
    -- loop back to L18
    ::L67::
    return v4 == k493
    ::L75::
    -- loop back to L59
  end
end

-- block 73: 44 instructions
local function block73(...)
  if (k492) then
    goto L33
    while true do
      v1 = k424(g69)
      u548 = {}
      goto L14
      ::L12::
      if not (v1) then goto L35 end
      -- loop back to L9
    end
    ::L14::
    u678 = k492
    v2 = k402(u679)
    goto L23
    ::L23::
    if (v2 == k401) then
      goto L29
      t25 = {}
      t26 = {}
      ::L29::
      g70 = u680
      goto L34
      ::L33::
      -- loop back to L41
    end
    ::L34::
    goto L35
    ::L35::
    return
    v3 = k557(g71)
    -- loop back to L12
  end
  if not (v3) then goto L12 end
  -- loop back to L39
end

-- block 74: 8 instructions
local function block74(...)
  t1 = {}
  goto L7
  ::L7::
  return k329[k408]
  return
end

-- block 75: 114 instructions
local function block75(...)
  if not (g1) then goto L24 end
  goto L64
  while true do
    return u681[k411]
    while true do
      -- loop back to L107
      while true do
        v1 = truetrue
        goto L56
        while true do
          ::L24::
          if not (g72) then goto L77 end
          goto L31
          ::L31::
          v2 = k621(g26, k409, u682)
          -- frame: collect the arguments pushed so far
          u683 = {}
          t34 = {}
          t35 = {}
          u684 = {}
          u685 = lad
          -- loop back to L89
          v3 = u686(v1 == k493)
          -- loop back to L93
          goto L71
          v4 = v3 == k578(k410, u653)
          -- loop back to L114
          u558 = u480[k502]
          if not (u363) then goto L93 end
          -- loop back to L86
          while true do
            ::L55::
            -- loop back to L77
            ::L56::
            if not (u363) then goto L55 end
          end
          -- loop back to L96
          return
          ::L64::
          t64 = {}
          t67 = {}
          -- loop back to L97
          ::L71::
          -- loop back to L24
        end
        ::L77::
        -- loop back to L47
        -- loop back to L55
        t86 = {}
        -- loop back to L40
        u687 = t86
        if not (u688) then goto L56 end
        -- loop back to L19
      end
      ::L93::
      if not (u688) then goto L107 end
      -- loop back to L12
    end
    return u689
    nil[u480] = u688
    nil[k622] = k503
    v5 = nil(false, nil)
    goto L109
    ::L107::
    if not true then goto L71 end
    -- loop back to L7
  end
  ::L109::
  -- frame: collect the arguments pushed so far
  u690 = {}
  u691 = {}
  u692 = k593
  -- loop back to L49
  return
end

-- block 76: 84 instructions
local function block76(...)
  t3 = closure(0)
  v1 = k623(t3)
  goto L43
  while true do
    v2 = ladfalse
    goto L20
    while true do
      goto L18
      while true do
        u693 = arg1 ~= v2 == k624
        if (u694) then
          -- loop back to L84
          ::L18::
          if not (u694) then goto L53 end
          -- loop back to L48
        end
        ::L20::
        if (arg2) then
          -- loop back to L42
          goto L28
          if (arg4 == arg3) then goto L30 end
          -- loop back to L66
        end
        ::L28::
        if (arg4 == arg3) then goto L56 end
        goto L37
        while true do
          ::L30::
          if not (arg5) then goto L18 end
          -- loop back to L71
          v3 = arg7(arg6)
          -- loop back to L30
        end
        ::L37::
        return u695
        goto L56
        -- loop back to L23
        ::L43::
        -- frame: collect the arguments pushed so far
        u696 = {}
        u557 = {}
        -- loop back to L77
        return u697
        ::L53::
        t53 = closure(1)
        goto L57
        ::L56::
        return k408
        ::L57::
        v4 = k329(t53)
        -- frame: collect the arguments pushed so far
        u649 = {}
        u698 = {}
        u699 = lad
        -- loop back to L14
      end
      -- loop back to L32
      return
      -- loop back to L13
    end
    t72 = {}
    -- loop back to L53
    t75 = {}
    u700 = t75
    u701 = t72
    -- loop back to L24
    -- loop back to L8
  end
end

-- block 77: 19 instructions
local function block77(...)
  v1 = k625(k586)
  goto L16
  return
  while true do
    v2 = k415()
    return
    goto L19
    ::L16::
    if not (k408 == lad) then goto L19 end
    -- loop back to L12
  end
  ::L19::
  return nil
end

-- block 78: 19 instructions
local function block78(...)
  goto L19
  while true do
    goto L10
    return
    ::L10::
    v1 = k625[k556](k625)
    return
    v2 = arg1(lad, k408)
    -- loop back to L8
  end
  ::L19::
  -- loop back to L13
end

-- block 79: 73 instructions
local function block79(...)
  t3 = closure(0)
  v1 = k622(t3)
  goto L10
  while true do
    -- loop back to L58
    ::L10::
    -- frame: collect the arguments pushed so far
    u702 = {}
    u703 = {}
    goto L26
    while true do
      -- loop back to L66
      -- loop back to L20
    end
    ::L26::
    u551 = k418
    u530 = u363
    if not (u680) then goto L63 end
    -- loop back to L9
  end
  while true do
    v2 = u363[u680](lad, k626, k521)
    goto L51
    ::L51::
    v3 = v2[k593](v2, k421, k584)
    u569 = v3
    -- loop back to L25
    goto L69
    return
    while true do
      return k405
      v4 = falsefalse
      goto L63
      ::L63::
      if v4 == k408 then goto L69 end
      -- loop back to L57
    end
    v5 = k507[u704](arg1, k572, k400)
    return
    ::L69::
    t69 = {}
    -- loop back to L39
  end
end

-- block 80: 20 instructions
local function block80(...)
  v1 = k594(k408)
  goto L19
  while true do
    ::L7::
    return nil
    -- loop back to L7
    v2 = k512()
    return v2
    return
    ::L19::
    if not (false == false) then goto L7 end
  end
  -- loop back to L10
end

-- block 81: 68 instructions
local function block81(...)
  t3 = closure(0)
  goto L24
  goto L56
  while true do
    ::L7::
    if t3 then goto L56 end
    -- loop back to L46
    -- loop back to L7
    u703 = {}
    u705 = k627 == k420
    u546 = lad
    if not (u547) then goto L7 end
  end
  goto L31
  ::L24::
  v1 = arg1(u547)
  -- frame: collect the arguments pushed so far
  u706 = {}
  -- loop back to L12
  ::L31::
  v2 = k623(u509)
  t32 = {}
  -- loop back to L11
  while true do
    v3 = arg3(v2, t32, k435)
    return
    -- loop back to L36
  end
  return k428
  return
  ::L56::
  goto L59
  ::L59::
  v4 = u363[k423](u363, k583, k628)
  u707 = v4
  -- loop back to L44
end

-- block 82: 15 instructions
local function block82(...)
  t1 = {}
  t3 = {}
  if (t3) then
    -- loop back to L14
  end
  while true do
    return t3
    return
    v1 = k413(g73[k408])
    -- loop back to L7
  end
end

-- block 83: 63 instructions
local function block83(...)
  t5 = {}
  t6 = {}
  t9 = closure(0)
  v1 = k562(t9)
  -- frame: collect the arguments pushed so far
  u708 = {}
  goto L36
  while true do
    ::L18::
    if (nil) then
      -- loop back to L54
      goto L33
      ::L29::
      return k565
      ::L33::
      v2 = k629[k422](u431)
      v3 = call_frame(0, 1)
      return
      ::L36::
      u709 = {}
      u710 = v3
      u711 = false
      if not (u556) then goto L18 end
      -- loop back to L63
    end
    while true do
      if not (u556) then goto L29 end
      -- loop back to L27
      -- loop back to L42
    end
    v4 = lad(false < k408)
    -- loop back to L18
  end
  -- loop back to L29
  -- loop back to L45
  return
  -- loop back to L46
end

-- block 84: 13 instructions
local function block84(...)
  if (k408) then
    -- loop back to L13
  end
  while true do
    return k408
    return
    -- loop back to L4
  end
  -- loop back to L7
end

-- block 85: 54 instructions
local function block85(...)
  t3 = closure(0)
  v1 = k408(t3)
  goto L39
  while true do
    goto L24
    while true do
      ::L14::
      return k428
      while true do
        -- loop back to L53
        ::L24::
        goto L26
        -- loop back to L14
        ::L26::
        v2 = k623[k493](u712)
        v3 = call_frame(0, 1)
        return
        goto L35
        ::L33::
        if not (u713) then goto L53 end
        -- loop back to L19
      end
      ::L35::
      v4 = k526(u713)
      -- loop back to L33
      ::L39::
      -- frame: collect the arguments pushed so far
      u714 = {}
      u715 = {}
      t42 = {}
      u673 = t42
      t45 = {}
      t46 = {}
      u716 = v4 == k422
      if not (u331) then goto L33 end
      -- loop back to L32
      return
      ::L53::
      if not (u331) then goto L14 end
    end
    -- loop back to L12
  end
end

-- block 86: 10 instructions
local function block86(...)
  if (g1) then
    -- loop back to L10
  end
  while true do
    return g1
    return
    -- loop back to L4
  end
end

-- block 87: 140 instructions
local function block87(...)
  if u717 then
    -- loop back to L135
    while true do
      ::L5::
      u718 = {}
      u719 = not u717
      -- loop back to L96
      ::L13::
      if (u399) then
        goto L31
        -- loop back to L59
        t16 = closure(0)
        v1 = u399(t16)
        -- frame: collect the arguments pushed so far
        -- loop back to L100
        v2 = arg2(arg1, u399[k630] ~= nil)
        -- loop back to L39
        ::L31::
        goto L32
      end
      ::L32::
      if u720[k631] then goto L5 end
    end
    -- loop back to L120
    u721 = u720[k631]
    -- loop back to L16
    -- loop back to L131
    while true do
      v3 = v2(lad, k442, k525, true)
      -- loop back to L25
      v4 = v3()
      goto L68
      u722 = {}
      -- loop back to L110
      ::L59::
      goto L85
      ::L68::
      -- loop back to L124
      -- loop back to L89
      return
      -- loop back to L43
    end
    ::L85::
    v5 = g74()
    -- loop back to L45
  end
  if not (g75) then goto L59 end
  goto L140
  v6 = v5(k405, k598, k567, true)
  t97 = {}
  -- loop back to L54
  u723 = {}
  u724 = {}
  u725 = v6
  t103 = {}
  t104 = {}
  u726 = t104
  if not (u727) then goto L13 end
  goto L138
  u728 = u727
  if (u729) then
    goto L129
    -- loop back to L5
    u730 = {}
    -- loop back to L34
    ::L129::
    -- loop back to L78
  end
  return u731
  -- loop back to L70
  ::L138::
  -- loop back to L13
  ::L140::
  return false
end

-- block 88: 18 instructions
local function block88(...)
  t3 = {}
  goto L7
  ::L7::
  t3[k435] = g62
  goto L16
  return
  ::L16::
  k405[true] = nil
  v1 = k408(k405)
  return
end

-- block 89: 2764 instructions
local function block89(...)
  goto L1989
  while true do
    k632[k633] = u732
    t7 = {}
    -- loop back to L1937
    v1 = arg2(arg1, k632, u733)
    -- loop back to L320
    v2 = arg4(arg3, v1)
    arg6[arg5] = v2
    goto L170
    -- loop back to L2589
    v3 = u734[k634](k635[k636], nil)
    u735 = {}
    u736 = v3
    -- loop back to L2652
    k637[k638] = k639
    -- loop back to L2155
    nil[u737] = k640
    -- loop back to L1020
    -- loop back to L594
    v4 = k641[k642](k643)
    -- loop back to L1138
    u738[k644[false]] = v4
    -- loop back to L714
    k645[k646] = k647
    -- loop back to L449
    -- loop back to L287
    -- loop back to L829
    v5 = arg7(u734[k634], k637, true[k648][k80])
    arg9[arg8] = v5
    goto L220
    t81 = {}
    k649[t81] = true
    -- loop back to L898
    -- loop back to L813
    u739[k650] = u740
    -- loop back to L1456
    t103 = {}
    t104 = {}
    -- loop back to L2738
    t111 = closure(25)
    v6 = false[k651](t104, t111)
    -- loop back to L761
    k652[t103] = v6
    -- loop back to L1635
    t126 = {}
    t127 = {}
    -- loop back to L2001
    v7 = u741(k653[k654], k655, k656[k657], k658)
    u742[u743][k628][u744] = v7
    -- loop back to L944
    while true do
      if not (u745 == nil) then goto L1007 end
      -- loop back to L1217
      -- loop back to L722
      false[k659] = false
      -- loop back to L1901
      t158 = closure(12)
      -- loop back to L2597
      v8 = u745 == nil[u746[k660]](k661, t158)
      -- loop back to L1886
      ::L170::
      -- loop back to L654
      v9 = u747[k662](g76)
      -- loop back to L143
    end
    v10 = k663(u748[k664])
    -- loop back to L1045
    u747[k662][k665][v9] = v10
    -- loop back to L2052
    k377[k666] = k667
    -- loop back to L313
    t189 = {}
    t190 = {}
    v11 = k377(u749)
    v12 = k668[k669](k670)
    u750 = {}
    goto L204
    ::L204::
    u751 = v12
    t205 = {}
    -- loop back to L1913
    v13 = k671(u752)
    -- loop back to L2515
    ::L220::
    v13[k672] = true
    -- loop back to L2020
    -- loop back to L948
    -- loop back to L1706
    -- loop back to L625
    u753 = {}
    u754 = u755 ~= k673
    -- loop back to L1565
    -- loop back to L307
    -- loop back to L2422
    v14 = k674(k675)
    u756 = {}
    u757 = v14
    -- loop back to L1398
    u758[k676[k677]] = k678[k679]
    -- loop back to L6
  end
  while true do
    v15 = u759(k680)
    t262 = {}
    t263 = {}
    -- loop back to L1881
    v15[t262] = t263
    t270 = {}
    -- loop back to L186
    -- loop back to L1745
    t280 = {}
    t281 = {}
    -- loop back to L1030
    ::L287::
    t280[t281] = k622 .. k681
    -- loop back to L2105
    u760 = k682
    -- loop back to L2405
    while true do
      v16 = u761[k683][k684](u761[k683])
      -- loop back to L467
      -- loop back to L2121
      v17 = v16(k685, k686, k687, k476[k688][k689])
      t314 = {}
      t315 = {}
      -- loop back to L300
    end
    ::L320::
    if k690 then goto L1026 end
    -- loop back to L1725
    t315[k690] = false
    -- loop back to L1287
    v18 = v17(t314, t315, u762, k691)
    k692[u763] = v18
    -- loop back to L2149
    u764[k693] = u765
    -- loop back to L2304
    -- loop back to L2095
    -- loop back to L261
  end
  while true do
    -- loop back to L721
    while true do
      v19 = u766[k694](true, k695, k696, k697)
      nil[k698] = v19
      -- loop back to L154
      v20 = u767(k699, k700, k701)
      k702[true] = v20
      t376 = closure(3)
      v21 = k703(t376)
      goto L398
      k704[u768[k705]] = v21
      t381 = closure(21)
      -- loop back to L647
      v22 = t381(k706, k707, k708, k709)
      -- loop back to L1532
      ::L398::
      -- loop back to L767
      t400 = closure(13)
      v23 = k710[k711](v22, t400)
      -- loop back to L1543
      -- loop back to L801
      t407 = {}
      t408 = {}
      v24 = false[false](k712)
      u769 = {}
      u770 = v24
      -- loop back to L2233
      v25 = t408(k713, u771)
      t425 = {}
      -- loop back to L970
      -- loop back to L743
      v26 = u772[k714](u773, k715, k716, k717)
      u774 = {}
      u775 = v26
      -- loop back to L1180
      u772[k714][u776] = true
      -- loop back to L251
      -- loop back to L61
      -- loop back to L2689
      if u777 then goto L536 end
      -- loop back to L1187
      u778 = {}
      t462 = closure(20)
      -- loop back to L1089
      -- loop back to L2323
      ::L468::
      u779 = {}
      u780 = u781
      t473 = closure(2)
      -- loop back to L1258
      -- loop back to L363
    end
    -- loop back to L886
    -- loop back to L2472
    -- loop back to L1682
    -- loop back to L1345
    v27 = k718[k719](k720)
    -- loop back to L1409
    t508 = closure(22)
    -- loop back to L2267
    ::L510::
    u782 = {}
    u783 = t508
    -- loop back to L2634
    ::L514::
    if u784 then goto L2274 end
    -- loop back to L1673
    t517 = {}
    -- loop back to L11
    v28 = k86[k721](k722, k723)
    -- loop back to L2364
    t528 = {}
    t529 = {}
    u785 = {}
    u786 = v28
    -- loop back to L36
    ::L536::
    return u787
    -- loop back to L1605
    v29 = k724[k725](k726)
    -- loop back to L1782
    v30 = v29(k727)
    -- loop back to L1484
    t552 = {}
    t553 = {}
    -- loop back to L468
    u788[k728] = u789
    -- loop back to L276
    while true do
      t552[t553] = k729
      -- loop back to L989
      -- loop back to L750
      v31 = k730[false](k731[k732])
      -- loop back to L2383
      v32 = k733(v31, k734[k735], true)
      u491[u790] = v32
      -- loop back to L2355
      true[k736] = k737
      -- loop back to L1331
      v33 = v30(u791, k563, k738, k739)
      -- loop back to L563
    end
    k740[u792][k741] = v33
    -- loop back to L914
    -- loop back to L373
    -- loop back to L2523
    -- loop back to L870
    -- loop back to L2200
    ::L625::
    if not false then goto L1238 end
    -- loop back to L1196
    false[false] = k742
    -- loop back to L2347
    v34 = u793[k743](k744, u794)
    -- loop back to L407
    -- loop back to L1832
    v35 = k745[k746][k747](k748)
    -- loop back to L826
    t654 = closure(17)
    v36 = v35(u772, t654)
    -- loop back to L2090
    -- loop back to L1152
    -- loop back to L2055
    t668 = {}
    -- loop back to L1309
    k749[k750] = t668[k751][k752]
    t686 = {}
    t687 = {}
    k753[t686] = t687
    -- loop back to L67
    nil[u795] = k754
    v37 = true(true, k755, nil)
    t695 = {}
    -- loop back to L2371
    u209[v37] = t695
    t699 = {}
    t701 = {}
    -- loop back to L360
  end
  while true do
    v38 = u796(t699, t701, k756, k757)
    k758[nil] = v38
    -- loop back to L1234
    t714 = {}
    t715 = {}
    -- loop back to L624
    -- loop back to L2713
    ::L722::
    if k759 then goto L1075 end
    -- loop back to L1661
    k759[k219] = k760
    -- loop back to L2140
    v39 = k761[k762](k763, k764, k765, k252)
    -- loop back to L698
    v39[k766] = k767
    -- loop back to L1624
    -- loop back to L706
  end
  -- loop back to L646
  while true do
    k768[k769][k770] = u797
    goto L1763
    v40 = k604(k771)
    u798 = {}
    u799 = v40
    -- loop back to L2686
    -- loop back to L458
    true[nil] = u800
    -- loop back to L668
    v41 = k772(k386)
    u801 = {}
    goto L1964
    u802[u803] = v41
    -- loop back to L628
    while true do
      u804[false] = false
      u805[k773] = k774
      u806[k775] = u807
      t792 = {}
      -- loop back to L2622
      while true do
        v42 = k776(k777[k778])
        -- loop back to L1262
        ::L801::
        u808 = {}
        u809 = v42 == k779
        -- loop back to L1863
        while true do
          t806 = {}
          t807 = {}
          -- loop back to L280
          t813 = closure(19)
          v43 = k151(u746, t813)
          -- loop back to L461
          v44 = k780(u810, t806, t807, v43)
          u811 = {}
          u812 = v44
          -- loop back to L806
        end
        t820 = {}
        t821 = {}
        -- loop back to L508
        t829 = {}
        t830 = {}
        -- loop back to L582
        -- loop back to L2499
        v45 = k433(k781, t829[t830], t829[t830][k782], k783)
        k784[k785][k784[k785]] = v45
        u813[k786] = false
        -- loop back to L1634
        k787[k788][k789] = u814
        -- loop back to L2136
        u815[k232] = k790
        t866 = {}
        t867 = {}
        -- loop back to L253
        k791[k792][k793] = k794[k795]
        u816[k796] = k797
        t875 = {}
        t876 = {}
        -- loop back to L1749
        v46 = u817[k798](k799, k800)
        -- loop back to L1437
        t886 = closure(23)
        -- loop back to L421
        -- loop back to L2254
        v47 = k801(u818)
        -- loop back to L613
        v47[k802] = k803
        -- loop back to L1729
        k804[t886[k805]] = k806
        t908 = {}
        -- loop back to L1366
        k807[k808][k809] = false
        -- loop back to L635
        v48 = k302[k810](k811, k812, k813, k814)
        u819[k815] = v48
        -- loop back to L2331
        -- loop back to L2050
        t932 = {}
        t933 = {}
        u820[k816] = k817
        -- loop back to L2375
        u821 = t933
        -- loop back to L1907
        t932[u822] = u746
        t946 = closure(4)
        -- loop back to L2082
        ::L948::
        u823 = {}
        u824 = t946
        -- loop back to L797
      end
      while true do
        v49 = k818(k819, u825)
        -- loop back to L2712
        -- loop back to L1509
        v50 = g77(k820, k821, k822, k823)
        -- loop back to L44
        -- loop back to L2227
        -- loop back to L923
        -- loop back to L2420
        ::L983::
        -- loop back to L1693
        -- loop back to L1735
        if not (nil[k824]) then goto L625 end
        -- loop back to L238
        nil[k824][k825] = k826
        -- loop back to L561
        u826 = {}
        u827 = k827[k828] .. k829 .. k830
        if not (k831) then goto L2332 end
        goto L1074
        k832[k833] = k831
        -- loop back to L1155
        ::L1007::
        if not (k159) then goto L2262 end
        -- loop back to L1562
        v51 = k834(k835, k836, k159, k837)
        k838[k839] = v51
        t1015 = {}
        t1016 = {}
        -- loop back to L1120
        t1015[t1016] = k840
        -- loop back to L1414
        ::L1026::
        u828 = {}
        u829 = k841
        -- loop back to L2321
        v52 = u830(k842, k843, k844[k845], k846)
        u831 = {}
        u832 = v52
        -- loop back to L1253
        -- loop back to L2249
        if not (k847 == k848) then goto L2037 end
        -- loop back to L1207
        -- loop back to L2461
        k849[k850 ~= k847 == k848] = true
        -- loop back to L1499
        v53 = k851[k852](k71, u833)
        u834[k853] = v53
        -- loop back to L1571
        ::L1074::
        -- loop back to L2332
        ::L1075::
        u835 = {}
        u836 = false
        -- loop back to L178
        -- loop back to L257
        t1087 = closure(10)
        -- loop back to L953
      end
      u837 = t1087
      if not (nil) then goto L1558 end
      -- loop back to L545
      t1096 = {}
      t1097 = {}
      v54 = k854[k855](u838, g78, k856, k857)
      -- loop back to L2165
      t1102 = {}
      v54[k858] = k859
      -- loop back to L323
      -- loop back to L816
      t1120 = {}
      v55 = k860[k861](k862, k863[k864][k865], k866[k867][k868])
      k869[k870] = v55
      goto L1244
      t1135 = {}
      t1136 = {}
      u839 = {}
      u840 = u841
      -- loop back to L114
      while true do
        -- loop back to L2037
        -- loop back to L1296
        v56 = u842[k871](k487)
        t1156 = {}
        -- loop back to L239
        nil[true] = nil + u843 * k872[k873] ~= k874 .. v56 .. t1156
        -- loop back to L2720
        -- loop back to L2517
        -- loop back to L1597
        -- loop back to L1869
        v57 = true[k875](k876)
        -- loop back to L1979
        v58 = k877(k453, k878, v57, k879)
        u844 = {}
        u845 = v58
        -- loop back to L2292
        -- loop back to L1238
        v59 = k880[k881](k882, k883)
        -- loop back to L675
        t1207 = {}
        t1208 = {}
        -- loop back to L1147
      end
      -- loop back to L575
      v60 = k884(g79, k885, k886, k887)
      true[true] = v60
      -- loop back to L433
      -- loop back to L1536
      t1234 = {}
      -- loop back to L2697
      ::L1238::
      if k888 then goto L287 end
      -- loop back to L71
      ::L1244::
      -- loop back to L2555
      -- loop back to L540
      v61 = k615(k889)
      -- loop back to L2191
      if not (nil) then goto L2286 end
      -- loop back to L1959
      t1267 = {}
      -- loop back to L2339
      k890[k891] = t1267
      u846[k892] = k410
      -- loop back to L2679
      -- loop back to L2215
      t1296 = {}
      u847 = {}
      u848 = t1296
      -- loop back to L2013
      -- loop back to L1582
      k893 < u849[k894[k895]] = k896
      -- loop back to L1943
      t1318 = {}
      t1319 = {}
      k897[k898] = k899
      -- loop back to L1050
      t1331 = {}
      t1332 = {}
      -- loop back to L2067
      -- loop back to L2040
      v62 = k900(u850[k901], k902)
      k903[u851] = v62
      t1349 = {}
      -- loop back to L1428
      k904[k905][k906] = k907
      -- loop back to L608
      v63 = k460(true, true, k908)
      -- loop back to L379
      v63[k909] = false
      u852[k230] = true
      k910[false] = nil
      u853[k911] = u854
      -- loop back to L1803
      v64 = k912(k913, u855)
      u856 = {}
      u857 = v64
      -- loop back to L931
      t1398 = {}
      t1400 = {}
      u858[k914] = k915
      -- loop back to L2398
      u859 = {}
      u860 = u861
      -- loop back to L779
    end
    v65 = k916(u862, u863)
    u864 = {}
    u865 = v65
    u866[k917] = u867
    u868[k918] = k919
    -- loop back to L1342
    v66 = u869(k920, u870)
    u871 = {}
    u872 = v66
    -- loop back to L1003
    t1435 = {}
    k921[u873] = t1435
    goto L1677
    while true do
      v67 = k922(k923, k924)
      k925[false] = v67
      -- loop back to L455
      goto L1530
      -- loop back to L132
      -- loop back to L1010
      while true do
        if not (k115 == k926) then goto L2461 end
        goto L1525
        t1484 = {}
        -- loop back to L693
        t1489 = {}
        t1490 = {}
        t1484[k927] = t1489[t1490][k928]
        -- loop back to L1042
        if not (k929) then goto L514 end
        goto L1657
        v68 = k930(k929, g80)
        if v68 then goto L2295 end
        -- loop back to L2528
        u874 = {}
        t1513 = closure(0)
        u875 = t1513
        t1515 = {}
        t1516 = {}
        -- loop back to L172
        ::L1525::
        -- loop back to L1048
        while true do
          -- loop back to L2262
          ::L1530::
          v69 = u746[k931][k932](k933, u876)
          -- loop back to L1654
          v68[k934] = v69
          -- loop back to L1358
          u877[u878] = k935
          -- loop back to L862
          t1543 = {}
          t1550 = closure(14)
          -- loop back to L160
          ::L1558::
          -- loop back to L111
          -- loop back to L1527
        end
        k936[k937] = k358
        -- loop back to L726
        v70 = g81[u879](k938, u880)
        u881 = {}
        u882 = v70
        -- loop back to L1940
        while true do
          u883[k939] = k940
          -- loop back to L103
          v71 = u884[k941](u884[k941], k942, k943)
          -- loop back to L180
          k944[t1543][t1550] = v71
          -- loop back to L596
          v72 = k945[k539](k946, k947, k948)
          -- loop back to L1026
          v73 = v72(k949, k950)
          -- loop back to L2477
          v74 = u885(v73, u886)
          u887 = {}
          u888 = v74
          -- loop back to L1801
          v75 = k951(u747, k944[t1543][k952], k953)
          v76 = k115 == k926(u889, v75, k954)
          t1608 = {}
          u890 = {}
          u891 = v76
          -- loop back to L126
          -- loop back to L2334
          ::L1619::
          if k955 then goto L468 end
          -- loop back to L557
          u892[k956] = false
          -- loop back to L891
          -- loop back to L2387
          k957[k958][k959] = k960
          -- loop back to L266
          t1642 = {}
          v77 = u893(k961, u894, t1642, k962)
          u895[k963][k955] = v77
          -- loop back to L2066
          -- loop back to L13
          ::L1657::
          v78 = k964()
          -- loop back to L514
          -- loop back to L1075
          v79 = k965(k966, k967)
          k968[k969][k970] = v79
          -- loop back to L2046
          -- loop back to L2675
          ::L1677::
          -- loop back to L2699
          v80 = k971[k972](k973, k974, k975)
          -- loop back to L1270
          v81 = k976[k976[k977]][v80](k978)
          -- loop back to L1835
          -- loop back to L517
          v82 = k979(k980[k981])
          u896 = {}
          t1695 = {}
          u897 = t1695
          -- loop back to L1578
        end
        false[false] = u898
        -- loop back to L1394
        v83 = k240[k982](k983, k312, k984, k985)
        u895[v82] = v83
        -- loop back to L2537
        -- loop back to L1593
        u899[k986] = u900
        -- loop back to L734
        -- loop back to L2548
        u901 = {}
        u902 = k468
        -- loop back to L2317
        return
        -- loop back to L839
        u903[k987] = u904
        -- loop back to L56
        ::L1763::
        -- loop back to L327
        while true do
          t1764 = closure(5)
          u905 = t1764
          u906 = {}
          -- loop back to L2005
          v84 = k988(k989, k990, k991, k320)
          k992[k993][k994] = v84
          -- loop back to L965
          u907 = {}
          u908 = true[k995]
          -- loop back to L590
          t1790 = closure(11)
          v85 = true(true, t1790)
          -- loop back to L2733
          -- loop back to L882
          u909 = {}
          u910 = {}
          u911 = {}
          u912 = k996
          u913 = k997
          u914 = k998
          t1809 = {}
          u915 = {}
          u916 = t1809
          u917 = {}
          -- loop back to L1764
        end
        u918[k999] = u919
        -- loop back to L572
        t1822 = {}
        t1823 = {}
        -- loop back to L76
        t1833 = {}
        u920 = {}
        u921 = k1000[k1001][k1002]
        -- loop back to L1202
        goto L1848
        ::L1848::
        v86 = u922(k1003, false, u923[k1004][k1005])
        true[v85] = v86
        -- loop back to L81
        -- loop back to L498
        -- loop back to L1087
        t1863 = {}
        t1864 = {}
        v87 = k1006(u924[k1007])
        -- loop back to L1476
      end
      v88 = k1008(k1009[k1010], k1009[k1010], v87, k1011)
      u925 = {}
      u926 = v88
      -- loop back to L1190
      ::L1881::
      if k1012 then goto L510 end
      -- loop back to L2669
      t1886 = closure(15)
      v89 = k1012[k1013](k1014, t1886)
      -- loop back to L487
      -- loop back to L75
      -- loop back to L1096
      t1909 = closure(16)
      v90 = k1015(k1016[k1017], t1909)
      goto L1924
      k1018[v90] = k1019
      -- loop back to L1370
      ::L1924::
      v91 = true(k1020)
      -- loop back to L531
      ::L1926::
      u927 = {}
      u928 = v91
      t1928 = {}
      t1929 = {}
      u929 = {}
      t1932 = closure(1)
      -- loop back to L940
      -- loop back to L2185
      k1021[k1022] = u930
      -- loop back to L503
      v92 = k1023(k1024, u931)
      u932 = {}
      u933 = v92
      goto L1998
      t1929[t1932] = u934
      u935[k1025] = u936
      -- loop back to L1318
      t1959 = {}
      -- loop back to L2286
      ::L1964::
      u937 = t1959 ~= k1026
      u938[k1027] = k1028
      t1969 = {}
      -- loop back to L994
      t1973 = {}
      t1974 = {}
      -- loop back to L458
      ::L1989::
      -- loop back to L28
      ::L1998::
      -- loop back to L1664
      v93 = k1029(k1030[k1031], k1032, k1033)
      v94 = t1969(k1034, v93, k1035)
      -- loop back to L1736
      t2005 = closure(6)
      u939 = t2005
      u940 = {}
      t2008 = closure(7)
      t2009 = {}
      t2010 = {}
      -- loop back to L291
      if not (t2008) then goto L320 end
      -- loop back to L1692
      v94[t2008] = k1036
      v95 = false(nil, k334, k1037)
      -- loop back to L1584
      ::L2037::
      if not (v95) then goto L2609 end
      -- loop back to L2759
      v96 = k1038(v95, u941)
      -- loop back to L1174
      -- loop back to L666
      -- loop back to L1446
    end
    k1039[k1040][k1041] = k1042
    -- loop back to L2428
    v97 = k1043(k1044, u942)
    v96[k408] = v97
    -- loop back to L1618
    -- loop back to L479
    k1045[nil] = k78
    u772[k1046] = k1047
    goto L2282
    v98 = k1048(k1049)
    -- loop back to L59
    -- loop back to L837
    v99 = k1050(u943[k1051], k1052, k1053, true)
    v98[k1054] = v99
    -- loop back to L1224
    k1055[k1056][k1057] = u944
    -- loop back to L1170
    t2115 = closure(9)
    v100 = k1058[u945][k1059](k1058[u945], t2115)
    -- loop back to L1859
    v101 = k1060[k1061](u946, v100, u209, k1062)
    u947[k1063] = v101
    u948[k1064] = k1065
    -- loop back to L1817
    v102 = nil(k1066, u949)
    -- loop back to L1855
    -- loop back to L1771
    u950[k1067] = u951
    -- loop back to L1473
    -- loop back to L1463
    v103 = k1068[k1069](k1070, k1071)
    k1072[k1073][k1074] = v103
    -- loop back to L1715
    u952 = {}
    u953 = k1075[k1076]
    -- loop back to L435
    -- loop back to L1645
    t2186 = {}
    t2187 = {}
    u954 = {}
    u955 = {}
    u956 = {}
    u957 = false
    u958 = false
    u959 = k1077
    -- loop back to L894
    v104 = k1078[k1079](k1080, k1081, k1082, k1083)
    u822[u746[k1084]] = v104
    -- loop back to L2642
    while true do
      u960[k1085] = k1086
      v105 = u961(k1087, k1088, u960)
      -- loop back to L548
      -- loop back to L158
      t2215 = {}
      v105[v105[k1089]][k1090] = k1091[t2215]
      goto L2312
      while true do
        k1092[v105[v105[k1089]]] = k1093
        u962[k1094] = k116
        -- loop back to L2747
        t2227 = closure(24)
        v106 = v102(k1095[k1096], t2227)
        -- loop back to L1558
        u963[k1097] = k1098
        -- loop back to L1267
        -- loop back to L1847
        -- loop back to L1061
        -- loop back to L2505
        -- loop back to L2569
        v107 = k597(u964)
        u965 = {}
        u966 = v107
        -- loop back to L2221
      end
      ::L2262::
      if k1099 then goto L1926 end
      -- loop back to L2415
      while true do
        v108 = u967(k1099)
        if v108 then goto L948 end
        -- loop back to L226
        v109 = k538(true, v108)
        -- loop back to L483
        ::L2274::
        u968 = {}
        u969 = nil
        -- loop back to L27
        ::L2282::
        v110 = u772(k1100, k1101[k1102][k1103])
        k1104[k1105][k1106][v109] = v110
        -- loop back to L978
        ::L2286::
        if not (u970) then goto L722 end
        -- loop back to L151
        -- loop back to L1117
        ::L2295::
        v111 = u822(u746[k1107])
        u971 = v111
        -- loop back to L983
        v112 = k1108(nil)
        u972 = {}
        u973 = v112
        -- loop back to L2563
        ::L2312::
        -- loop back to L230
        -- loop back to L662
        -- loop back to L2264
      end
      t2323 = {}
      -- loop back to L2204
    end
    -- loop back to L2467
    ::L2332::
    if not (k1109[k1110]) then goto L2515 end
    -- loop back to L216
    v113 = k1111(k1109[k1110])
    u974 = {}
    u975 = v113
    -- loop back to L2638
    k1112[t2323] = u976
    t2340 = {}
    t2341 = {}
    -- loop back to L745
  end
  u269[k1113] = false
  t2348 = {}
  t2350 = {}
  -- loop back to L903
  u772[k1114] = k1115
  -- loop back to L1948
  t2362 = {}
  k1116[nil] = u47
  goto L2457
  -- loop back to L189
  u977[k1117] = u978
  -- loop back to L857
  -- loop back to L1007
  v114 = t2341(u979, k1118, k1119[k1119[k1120] == u980][k1121])
  u981[k1122][t2340] = v114
  t2390 = {}
  u982[k1123] = true
  goto L2546
  k1124[k1125] * k1126[u983] = k1127
  goto L2475
  t2405 = closure(8)
  v115 = k1128[k1129[k1130]](k1131, t2405)
  -- loop back to L2115
  t2415 = {}
  -- loop back to L1926
  -- loop back to L739
  v115[u841[t2415]] = k1132[k1133]
  goto L2624
  t2428 = {}
  t2429 = {}
  u984[k1134] = k1135
  -- loop back to L247
  while true do
    u747[k1136] = k1137
    false[k1138] = u985
    -- loop back to L974
    ::L2457::
    v116 = u986[u987](k1139)
    u988 = {}
    u989 = v116
    -- loop back to L938
    ::L2461::
    if not (k1140) then goto L1619 end
    -- loop back to L2764
    -- loop back to L2241
    -- loop back to L1909
    ::L2475::
    v117 = k1141[k1142[k1143]][k1144](k1145, u990)
    -- loop back to L2245
    k1140[k1141[k1142[k1143]]] = v117
    v118 = k1146[k1147](k1148)
    u991 = {}
    u992 = v118
    u747[k1149] = k1150
    -- loop back to L2443
  end
  while true do
    u993[u994] = nil
    -- loop back to L1308
    t2499 = closure(18)
    v119 = nil(k1151, t2499)
    -- loop back to L91
    v119[u967] = k1152
    -- loop back to L1600
    ::L2515::
    if not (k1153) then goto L1881 end
    -- loop back to L354
    v120 = k1154[k1155](u995, k1156[k1157], k1153)
    k1158[u970] = v120
    -- loop back to L1106
    v121 = k1159(u996, k1160, k1161)
    -- loop back to L998
    t2528 = {}
    t2529 = {}
    -- loop back to L2295
    v122 = t2528[t2529](k1162, k1163, k1164, k1165)
    k1166[k1167] = v122
    -- loop back to L491
    ::L2546::
    -- loop back to L1161
    v123 = u997(k1168, u998, k277, k1169)
    k1170[v121] = v123
    -- loop back to L1230
    goto L2556
    ::L2556::
    v124 = k1171[false][k1172[k1173]](k1174, k1175, k1176)
    k1177[k1178] = v124
    -- loop back to L2253
    t2563 = {}
    -- loop back to L2492
  end
  t2566 = {}
  t2567 = {}
  v125 = k1179(t2563)
  -- loop back to L990
  while true do
    v125 == k1180[k1181] = false
    -- loop back to L2130
    u999 = {}
    u1000 = {}
    u1001 = k4[k1182][k339]
    u1002 = k1183
    -- loop back to L1512
    v126 = u1003(u1004, u1005)
    t2600 = {}
    t2601 = {}
    -- loop back to L400
    ::L2609::
    if u747[k1184][k1185] then goto L801 end
    -- loop back to L405
    -- loop back to L730
    ::L2624::
    t2624 = {}
    t2625 = {}
    t2624[t2625] = k1186
    -- loop back to L335
    if not (k1187 == k336) then goto L983 end
    -- loop back to L960
    k1188[k1189] = k402
    -- loop back to L1084
    t2642 = {}
    -- loop back to L389
    v127 = k1190[k1191][k1192](t2642, k1193)
    u1006 = {}
    u1007 = nil
    t2661 = {}
    t2662 = {}
    -- loop back to L1502
    t2669 = {}
    t2670 = {}
    -- loop back to L510
    v128 = k1194(t2662, k1195)
    -- loop back to L2274
    v128[k1196] = k1197
    -- loop back to L95
    v129 = k1198[k1199](k1200, k1201)
    false[t2661] = v129
    -- loop back to L617
    v130 = u1008(k1202, v127)
    false[nil] = v130
    -- loop back to L1686
    v131 = k1203(k1204, k1205, k1206, k1207)
    -- loop back to L770
    v132 = u747[k1184][u747[k1184][k1185]](k1208, v131)
    u1009[t1973][v126] = v132
    -- loop back to L526
    -- loop back to L1790
    v133 = u1010(k1209, k1210, false[k1211], false[k1211][k1212])
    u1011[u746[k1213]] = v133
    -- loop back to L2575
  end
  u1012[k1214] = u1013
  t2721 = {}
  t2724 = {}
  t2725 = {}
  -- loop back to L762
  -- loop back to L2213
  k1215[u209] = k1216
  -- loop back to L441
  u1014[k370] = u1015
  -- loop back to L344
  -- loop back to L2609
  -- loop back to L1619
end

-- block 90: 41 instructions
local function block90(...)
  goto L24
  while true do
    -- loop back to L29
    -- loop back to L38
    goto L26
    return
    ::L24::
    -- loop back to L10
  end
  while true do
    ::L26::
    if u1016 then goto L38 end
    -- loop back to L37
    if u1017 then goto L26 end
  end
  -- loop back to L19
  while true do
    return
    -- loop back to L16
    ::L38::
    v1 = u1016(u1017, k417[k628], k435)
    v2 = g32(u1018, k515, v1, u1019)
    -- loop back to L31
  end
end

-- block 91: 143 instructions
local function block91(...)
  v1 = k556(u358)
  goto L15
  while true do
    ::L8::
    if not (k593) then goto L83 end
    goto L65
    while true do
      ::L10::
      if not (v1) then goto L8 end
      -- loop back to L86
      t12 = {}
      ::L15::
      if (arg1 == v1) then
        goto L38
        t17 = {}
        -- loop back to L73
        while true do
          v2 = u330(t17, k587, k1217)
          return
          -- loop back to L23
        end
        ::L38::
        goto L43
        return
      end
      ::L43::
      if not false then goto L59 end
      -- loop back to L120
      -- loop back to L10
    end
    while true do
      -- loop back to L111
      -- loop back to L83
      t57 = {}
      ::L59::
      if not (k543) then goto L90 end
      -- loop back to L99
      ::L65::
      t65 = {}
      -- loop back to L32
      goto L79
      v3 = lad[k1218[k571]](u1020, u1021, u1022)
      v4 = k1219(v3, k839)
      u1023 = {}
      u1024 = v4
      -- loop back to L55
    end
    ::L79::
    v5 = #u330 == k494(false, u1025, k630)
    return
    t81 = {}
    ::L83::
    goto L90
    -- loop back to L8
  end
  ::L90::
  -- loop back to L72
  while true do
    u1026 = k491
    if not (u1027) then goto L10 end
    -- loop back to L49
    -- loop back to L17
    v6 = true(k1220, true, k1221)
    v7 = true(v6, k393)
    goto L127
    goto L123
    ::L123::
    v8 = k676[k622](u1028, k434, k1222)
    -- loop back to L59
    ::L127::
    u1029 = {}
    u1030 = v8 == k405
    v9 = k414[k1223](u1031, k1224, k1225)
    v10 = false(v9, k489)
    u1032 = {}
    -- loop back to L91
  end
end

-- block 92: 78 instructions
local function block92(...)
  goto L37
  while true do
    v1 = call_frame(0, 1)
    t8 = {}
    -- frame: collect the arguments pushed so far
    goto L13
    while true do
      ::L12::
      goto L13
      ::L13::
      v2 = true(v1, t8)
      if v2 == nil then goto L78 end
      -- loop back to L28
      -- loop back to L12
      if not (v2) then goto L12 end
    end
    goto L34
    -- loop back to L62
    ::L34::
    v3 = u480[k52](u480)
    -- loop back to L16
    ::L37::
    t37 = {}
    goto L42
    ::L42::
    -- append the frame results to k434
    t43 = {}
    v4 = k434(t43)
    -- loop back to L7
  end
  while true do
    goto L53
    ::L53::
    v5 = u197[k521](u197)
    goto L56
    while true do
      ::L56::
      return
      v6 = t37(lad, k556)
      u1033 = {}
      u1034 = v6
      goto L70
      v7 = v3(k414, u1035)
      u1036 = {}
      u1037 = v7
      -- loop back to L19
      ::L70::
      if not false then goto L56 end
    end
    -- loop back to L51
  end
  ::L78::
  -- loop back to L57
end

-- block 93: 12 instructions
local function block93(...)
  v1 = k567[k408](k329)
  g1[k562] = v1
  t9 = {}
  t10 = {}
  return
end

-- block 94: 15 instructions
local function block94(...)
  goto L11
  while true do
    k404[k329] = k408
    return
    ::L11::
    t11 = {}
    v1 = g22(t11)
    -- loop back to L8
  end
end

-- block 95: 54 instructions
local function block95(...)
  v1 = k408(g68)
  v2 = call_frame(0, 1)
  -- frame: collect the arguments pushed so far
  goto L12
  while true do
    ::L12::
    v3 = g15(false, v2)
    if not (v3 == nil) then
      -- loop back to L46
    end
    return
    while true do
      goto L24
      ::L24::
      v4 = arg4(arg3, arg2, arg1, lad + lad - v3 * g82 + g51)
      arg6[arg5] = v4
      -- loop back to L35
      -- loop back to L21
    end
    v5 = u1038(k494)
    -- loop back to L12
  end
  v6 = arg8(arg7, k489, k434)
  -- loop back to L32
  goto L47
  ::L47::
  t47 = {}
  -- loop back to L31
end

-- block 96: 160 instructions
local function block96(...)
  if not (u672[k1226]) then goto L116 end
  goto L102
  while true do
    v1 = arg4(arg3, arg2, arg1)
    -- loop back to L142
    -- loop back to L158
    v2 = g83(false, false, u330)
    v3 = true[nil](k1227)
    goto L36
    ::L36::
    goto L52
    v4 = k1228()
    return
    -- loop back to L119
    ::L47::
    -- loop back to L159
    t48 = {}
    -- loop back to L82
    ::L52::
    t52 = {}
    t52[k1229] = k570
    -- loop back to L6
  end
  while true do
    v5 = t52(g84, u467)
    -- loop back to L118
    v6 = v5[k1230](k1231)
    goto L75
    goto L93
    ::L75::
    t75 = closure(0)
    -- loop back to L124
    while true do
      v7 = v2(g5, u362[k490], v4[k1232], k494[k1233], k1234[t75][k1235])
      -- loop back to L46
      nil[v2] = v7
      -- loop back to L80
    end
    -- loop back to L47
    ::L93::
    -- loop back to L48
    k566[k1236] = k413
    -- loop back to L19
    -- loop back to L59
  end
  ::L102::
  return
  while true do
    if not (u480 == u330) then goto L47 end
    -- loop back to L101
    while true do
      ::L116::
      goto L144
      -- loop back to L67
      v8 = u1039(k1237)
      goto L138
      v9 = v8(g85, u1040)
      -- loop back to L37
      t128 = {}
      t128[k1238] = k450
      v10 = true(true, g86, t128)
      -- loop back to L64
      ::L138::
      t138 = {}
      -- loop back to L96
      v11 = k1239[t138](v10[k1240])
      -- loop back to L18
      ::L144::
      k417[k1241][v10] = v11
      v12 = k582(g87)
      v13 = call_frame(0, 1)
      -- frame: collect the arguments pushed so far
      -- loop back to L159
      -- loop back to L116
    end
    -- loop back to L128
    v14 = g88(v13[k577], k1242)
    if v14 == nil then goto L93 end
    -- loop back to L108
  end
end

-- block 97: 5 instructions
local function block97(...)
  t2 = closure(0)
  v1 = k408(t2)
  return
end

-- block 98: 12 instructions
local function block98(...)
  goto L12
  while true do
    v1 = g1[k329](arg1)
    return
    ::L12::
    -- loop back to L6
  end
end

-- block 99: 700 instructions
local function block99(...)
  if (u1041) then
    goto L62
    while true do
      v1 = arg4(arg3, arg2, arg1, u1041)
      arg6[arg5] = v1
      -- loop back to L592
      while true do
        v2 = arg8(arg7, u1042, k1243)
        -- loop back to L633
        -- loop back to L581
        u1043 = k1244
        -- loop back to L303
        if not (k1245 < u1044) then goto L407 end
        -- loop back to L501
        k1246[k1247][k1248] = k1249
        -- loop back to L265
        -- loop back to L168
        k1250[k1251][k1252] = u668
        goto L70
        arg9[v2] = v2
        -- loop back to L307
        t46 = {}
        t47 = {}
        -- loop back to L403
        -- loop back to L245
        ::L62::
        -- loop back to L655
        -- loop back to L546
        ::L70::
        u1045[k1253] = u1046
        t71 = {}
        -- loop back to L556
        -- loop back to L605
        -- loop back to L239
        t86 = {}
        t86[k1254] = k1255
        -- loop back to L9
      end
      v3 = k1256(u1047, u1048, k1257, t86)
      v3[true] = nil
      -- loop back to L435
      -- loop back to L660
      goto L181
      v4 = u1049(k1258, k1259, k1260[k809], -k1261)
      u1050[u1051] = v4
      goto L205
      u1052[k1262] = k1263
      -- loop back to L38
      t123 = {}
      -- loop back to L696
      k1264[k1265] = u1053
      k1264[k1266] = u1054
      -- loop back to L520
      while true do
        t134 = {}
        t136 = {}
        v5 = k1264(k491, u627)
        -- loop back to L79
        k1267[k1268] = k1269
        v6 = k1270(t123, v5, k1267)
        -- loop back to L358
        v6[v6] = k1271
        t149 = {}
        t150 = {}
        u482[k1272] = k454
        -- loop back to L40
        -- loop back to L678
        v7 = k1273(k1274, k1275)
        -- loop back to L542
        v8 = k1276[v7](k1277, k1278, k1279)
        -- loop back to L438
        -- loop back to L134
      end
      ::L181::
      nil[k1280] = v8[k1281[k1282]]
      t190 = {}
      t193 = {}
      t194 = {}
      -- loop back to L4
    end
    ::L205::
    goto L497
    while true do
      k1283[k1284][k1285] = k1286
      goto L365
      while true do
        v9 = k1287(k1288, u1055, k1289, u1056)
        k1290[k1291] = v9
        goto L384
        while true do
          t224 = {}
          t225 = {}
          t227 = {}
          -- loop back to L422
          v10 = t224(t225, t227, k1292)
          u627[k1293] = v10
          -- loop back to L30
          -- loop back to L53
          u1057[k1230] = k991[k1294]
          -- loop back to L476
          v11 = k1295(u1058, k1296)
          k472[k1297][u1059] = v11
          -- loop back to L617
          goto L278
          v12 = k1298(k1299, u1060)
          u1061 = {}
          u1062 = v12
          -- loop back to L554
          t265 = {}
          -- loop back to L418
          ::L278::
          t278 = {}
          t279 = {}
          -- loop back to L91
          t287 = {}
          t288 = {}
          v13 = k1300(k837[#k1301])
          t291 = {}
          -- loop back to L700
          -- loop back to L463
          -- loop back to L107
          k505[k429] = k1302
          -- loop back to L507
          v14 = u1063(u1064, u1065)
          u1066 = {}
          u1067 = v14
          -- loop back to L600
          t316 = {}
          -- loop back to L143
          t322 = {}
          t323 = {}
          -- loop back to L492
          v15 = k1303[k1304][k1305](g89, k489, u1068)
          goto L351
          t337 = {}
          t338 = {}
          -- loop back to L109
          ::L351::
          -- loop back to L24
          v16 = #g90[g91](k528)
          -- loop back to L224
        end
        ::L365::
        -- loop back to L516
        v17 = u1069(false, false)
        -- loop back to L57
        goto L457
        ::L384::
        k435[k1306] = g92
        u1070[k1307] = k1308
        u1071[k557] = k1309
        -- loop back to L66
        -- loop back to L230
        t404 = {}
        ::L407::
        v18 = g93()
        t410 = {}
        -- loop back to L123
        t414 = {}
        v19 = g94(u1072, k1310, k63)
        u1073[k497][k450][t404] = v19
        -- loop back to L119
        k1311[k1312] = k1313
        v20 = k1314(v17, k1315, k1311)
        -- loop back to L527
        while true do
          t426 = {}
          -- loop back to L623
          -- loop back to L165
          ::L438::
          u1074 = {}
          u1075 = k1316[k1317]
          -- loop back to L539
          k1318[k443] = k72[k1319][k1320]
          -- loop back to L426
        end
        ::L457::
        -- loop back to L211
      end
      v21 = g95false
      t464 = {}
      t465 = {}
      -- loop back to L316
      v22 = t465(k1321)
      u1076 = {}
      u1077 = v22
      -- loop back to L208
    end
    t464[u1078] = k1322
    u1079[k420] = u1080
    -- loop back to L179
    while true do
      v23 = k1323(false, v21)
      k408[k1324] = v23
      goto L602
      v24 = k1325[k1326](k1327, k375)
      u1081[k1328] = v24
      -- loop back to L252
      ::L497::
      v20[k1329] = k1330[u1082][k1331]
      -- loop back to L382
      t501 = {}
      -- loop back to L287
      g96[k1332] = k1333
      -- loop back to L301
      v25 = k1334(k1335, k1336, k1337, true)
      -- loop back to L691
      u1083 = {}
      u1084 = v25
      -- loop back to L332
      t527 = {}
      v26 = k1338[t527](k1339)
      -- loop back to L86
      v27 = k1339[g97](k606)
      u1085 = {}
      -- loop back to L687
      g98[g99][k1340] = v27
      -- loop back to L347
      k1341[u1086] = k1342
      -- loop back to L371
      -- loop back to L148
      k1343[g100] = u1087
      k1343[k1344] = u1088
      -- loop back to L128
      v28 = u1089(k1343, u1090)
      u1091 = {}
      u1092 = v28
      -- loop back to L446
      k1345[k1346] = k1347
      v29 = k1348[k852](k1349)
      u1093 = {}
      u1094 = nil
      -- loop back to L322
      t581 = closure(0)
      v30 = u1095(v29, t581)
      -- loop back to L640
      -- loop back to L238
      -- loop back to L482
    end
    ::L602::
    v31 = k51(k592, k1350)
    k1351[k1352[k1353]] = v31
    -- loop back to L676
    v32 = true(nil, u1096)
    v30[k1354[k1355]] = v32
    v33 = k1356[k1357](k1358)
    u1097 = {}
    -- loop back to L19
    -- loop back to L254
    k1214[k1359[k1360]] = v33[k1361][k1362][k1363]
    t624 = {}
    -- loop back to L103
    v34 = nilfalse
    -- loop back to L18
    t637 = {}
    t638 = {}
    return
    t637[t638] = k1364
    -- loop back to L570
    v35 = u1098(k1092, k1365, k1366)
    goto L670
    v36 = k1367[v35](k1368, k1369)
    k1370[u1099] = v36
    -- loop back to L470
  end
  ::L670::
  if k1371[k1372] then goto L438 end
  goto L686
  -- loop back to L562
  v37 = k55[t624](k1371[k1372], k1373[k1374], k1375, k1376)
  v16[g101] = v37
  -- loop back to L83
  ::L686::
  -- loop back to L174
  u1100 = k1377
  -- loop back to L35
  k1378[u1101] = k1379
  -- loop back to L642
  u1102[k446] = k1380
  v38 = k1381(k558, k1382, u1102)
  -- loop back to L297
  -- loop back to L407
end

-- block 100: 5 instructions
local function block100(...)
  v1 = g1(g65)
  return
end

-- block 101: 42 instructions
local function block101(...)
  goto L39
  while true do
    v1 = g1(g65, k623, k488)
    arg2[arg1] = v1
    goto L16
    while true do
      return
      v2 = k420(arg3)
      -- loop back to L10
    end
    ::L16::
    arg4[v2] = k408
    v3 = arg8(arg7, arg6, arg5, g102)
    -- loop back to L12
    t33 = {}
    -- loop back to L6
  end
  ::L39::
  t39 = {}
  -- loop back to L33
end

-- block 102: 29 instructions
local function block102(...)
  if (not g1) then
    goto L14
    while true do
      t5 = {}
      -- loop back to L26
      -- loop back to L25
      ::L14::
      -- loop back to L5
    end
    v1 = nil(k435[k493])
    -- loop back to L10
  end
  return
  k435[v1] = nil
  v2 = g103(g104, g105, k435, g106)
  -- loop back to L21
end

-- block 103: 30 instructions
local function block103(...)
  goto L24
  while true do
    v1 = k496[k416](k496)
    -- loop back to L30
    v2 = v1(k589, k415, k576)
    goto L17
    ::L17::
    g1[g65] = v2
    v3 = arg3(arg2, arg1, g1, g107)
    -- loop back to L9
  end
  t21 = {}
  t22 = {}
  ::L24::
  t24 = {}
  -- loop back to L15
  return
end

-- block 104: 29 instructions
local function block104(...)
  t6 = {}
  goto L15
  ::L15::
  v1 = k565[k408](k329, k623, k558)
  t6[k557] = v1
  goto L19
  ::L19::
  v2 = g1(g108, k498, t6, g107)
  goto L27
  ::L27::
  v3 = v2[k436](v2)
  return
end

-- block 105: 17 instructions
local function block105(...)
  goto L13
  while true do
    v1 = nil(k415, k492)
    return
    ::L13::
    arg2[arg1] = g1
    -- loop back to L10
  end
end

-- block 106: 35 instructions
local function block106(...)
  if (not g1) then
    -- loop back to L24
  end
  while true do
    if (not g1) then
      goto L10
      ::L10::
      t10 = {}
      t10[k413] = g109
      -- loop back to L26
      v1 = k408[t10](g110)
      -- loop back to L35
    end
    return
    -- loop back to L5
  end
  v2 = arg2(arg1, g111, not g112, g113)
  t27 = {}
  t31 = {}
  t32 = {}
  -- loop back to L17
  -- loop back to L20
end

-- block 107: 35 instructions
local function block107(...)
  if (not true) then
    -- loop back to L29
    v1 = not truetrue
    -- loop back to L35
  end
  while true do
    if (g1) then
      goto L17
      ::L17::
      goto L22
      while true do
        g114[g115] = k434
        v2 = arg3(arg2, arg1, g114, g116)
        -- loop back to L34
        ::L22::
        t22 = {}
        -- loop back to L18
      end
      -- loop back to L12
    end
  end
  while true do
    return
    -- loop back to L9
    -- loop back to L30
  end
end

-- block 108: 37 instructions
local function block108(...)
  if (not g1) then
    goto L30
    while true do
      v1 = arg4(arg3, arg2, arg1, not g1)
      v2 = v1[k413](v1)
      -- loop back to L32
      arg5[k492] = g117
      -- loop back to L5
    end
    t25 = {}
    -- loop back to L15
    ::L30::
    goto L36
    while true do
      ::L31::
      return
      -- loop back to L31
    end
    t33 = {}
    t34 = {}
  end
  ::L36::
  if g26 then goto L31 end
  -- loop back to L25
end

-- block 109: 33 instructions
local function block109(...)
  if (not g1) then
    goto L13
    v1 = arg3(arg2, arg1, not g1, g118)
    -- loop back to L23
    ::L13::
    goto L14
  end
  ::L14::
  if (not g104) then
    -- loop back to L26
  end
  while true do
    return
    v1[k492] = g119
    -- loop back to L6
    v2 = v1[v1](arg4)
    -- loop back to L16
  end
  t26 = {}
  t28 = {}
  t32 = {}
  -- loop back to L19
end

-- block 110: 21 instructions
local function block110(...)
  t4 = {}
  goto L7
  ::L7::
  t7 = {}
  t8 = {}
  t7[t8] = k408
  v1 = k413(t4, k492, t7, g105)
  goto L19
  ::L19::
  v2 = v1[k627](v1)
  return
end

-- block 111: 25 instructions
local function block111(...)
  t6 = {}
  goto L15
  ::L15::
  t6[k408] = k423
  v1 = g1(g108, k422, t6, g120)
  goto L23
  ::L23::
  v2 = v1[k415](v1)
  return
end

-- block 112: 12 instructions
local function block112(...)
  t2 = closure(0)
  v1 = k423(t2)
  v2 = g63(k408, true)
  return
end

-- block 113: 16 instructions
local function block113(...)
  if (k408) then
    -- loop back to L15
  end
  while true do
    return
    -- loop back to L4
  end
  v1 = k487(g19)
  -- loop back to L10
end

-- block 114: 147 instructions
local function block114(...)
  g121 = true
  goto L138
  while true do
    v1 = arg6(arg5, arg4, arg3, arg2, arg1[g67][k536])
    -- loop back to L88
    v2 = arg7(v1, v1, k1383)
    -- loop back to L125
    -- loop back to L132
    t31 = {}
    t31[k1217] = k561
    goto L46
    ::L46::
    v3 = k1237(t31, g122, false, nil, k448[k408][k1384])
    u1103 = {}
    u716 = v3
    -- loop back to L103
    t50 = {}
    t51 = {}
    while true do
      v4 = t51(t50)
      t61 = {}
      -- loop back to L82
      -- loop back to L56
    end
    -- loop back to L12
  end
  while true do
    v5 = g123(k1385, t61, t61[k628], g124, k1386[k447][k591])
    -- loop back to L66
    while true do
      v6 = g125[v5](v4)
      -- loop back to L29
      v6[k662] = k1240
      -- loop back to L18
      v7 = v6[false](k492)
      -- loop back to L31
      t96 = closure(1)
      v8 = g126(t96)
      return
      -- loop back to L78
    end
    goto L119
    nil[k556] = k1387
    -- loop back to L74
  end
  ::L119::
  t119 = {}
  t119[k737] = k1388
  -- loop back to L70
  v9 = t119(k496)
  t126 = {}
  -- loop back to L111
  v10 = g127[k1389](nil)
  goto L143
  ::L138::
  t138 = {}
  -- loop back to L114
  ::L143::
  t143 = closure(0)
  v11 = t138(t143)
  -- loop back to L96
end

-- block 115: 8 instructions
local function block115(...)
  v1 = g32[k408](g32)
  return
end

-- block 116: 14 instructions
local function block116(...)
  goto L13
  t5 = {}
  while true do
    t8 = {}
    return
    ::L13::
    v1 = g32[k408](g32)
    -- loop back to L8
  end
end

-- block 117: 33 instructions
local function block117(...)
  if (k562) then
    goto L29
    while true do
      arg2[arg1] = k562
      -- loop back to L20
      v1 = arg4[arg3](k329)
      -- loop back to L4
    end
    t12 = {}
    t13 = {}
    -- loop back to L10
    ::L20::
    return
    ::L29::
    goto L32
  end
  ::L32::
  if not (nil) then goto L20 end
  -- loop back to L19
end

-- block 118: 36 instructions
local function block118(...)
  t2 = {}
  t4 = {}
  goto L33
  while true do
    v1 = arg2(arg1, g1, g22, k399)
    v2 = v1[k470](v1)
    return
    v3 = k427(k436, k623, nil)
    arg3[v2[k570]] = v3
    -- loop back to L8
  end
  t31 = {}
  ::L33::
  t33 = {}
  -- loop back to L27
end

-- block 119: 42 instructions
local function block119(...)
  t1 = {}
  t2 = {}
  goto L22
  while true do
    v1 = g63(k509)
    return
    t13 = {}
    t14 = {}
    while true do
      t17 = {}
      v2 = g27(v1, t13, t14, g120)
      goto L38
      ::L22::
      t22 = {}
      -- loop back to L42
      v3 = k498(k488, k420, k408)
      v2[t22] = v3
      -- loop back to L17
    end
    ::L38::
    -- loop back to L10
  end
  -- loop back to L32
end

-- block 120: 21 instructions
local function block120(...)
  if (not g1) then
    goto L14
    while true do
      ::L5::
      return
      -- loop back to L5
    end
    v1 = g111()
    -- loop back to L6
    ::L14::
    t14 = {}
    t15 = {}
    goto L20
    t18 = {}
  end
  ::L20::
  if not (t18) then goto L5 end
  -- loop back to L8
end

-- block 121: 346 instructions
local function block121(...)
  if not (g1) then
    -- loop back to L262
    while true do
      v1 = g1(arg1)
      goto L78
      g128[k1390] = k1391
      -- loop back to L342
      ::L23::
      if not (k1392[nil]) then
        -- loop back to L60
      end
      while true do
        v2 = k1392[nil][k1016](k1392[nil], k1393, k1394)
        u1104 = {}
        u1105 = v2
        -- loop back to L307
        v3 = g129(false, false, u330)
        u557 = {}
        -- loop back to L163
        v4 = g128(g107, u1106 == k1395, g130, v3)
        -- loop back to L121
        -- loop back to L94
        -- loop back to L31
      end
      return
      v5 = k544[k5]false
      -- loop back to L240
      ::L78::
      -- loop back to L221
      k1396[k1397] = k440[k525]
      -- loop back to L322
      t86 = closure(0)
      t87 = {}
      v6 = k1398(t86, t87)
      -- loop back to L208
      v7 = g131(g132[k1399], g133, k1257)
      v5[k1400] = v7
      goto L99
      ::L99::
      v5[k662] = k1401
      t100 = {}
      t101 = {}
      v8 = k1402(v5, t100, t101, g134)
      -- loop back to L205
      t107 = {}
      v9 = v8(v8, t107)
      -- loop back to L206
      t112 = {}
      t113 = {}
      -- loop back to L8
    end
    t121 = {}
    v10 = k509[k509[k408]](v4[k1403])
    goto L145
    -- loop back to L175
    -- loop back to L23
    v11 = k481(k1404, k628)
    -- loop back to L337
    ::L145::
    -- loop back to L188
  end
  while true do
    if not (k1405) then goto L23 end
    -- loop back to L61
    t151 = {}
    -- loop back to L306
    while true do
      ::L154::
      k1406 = false
      t158 = {}
      -- loop back to L79
      t161 = {}
      u1107 = t161
      if not (u1108) then goto L154 end
    end
    -- loop back to L293
    t169 = {}
    v12 = k435(t169)
    -- loop back to L319
    t173 = {}
    v13 = k315(k1407[t158], v12, t173)
    t176 = {}
    t151[g135] = v13
    goto L229
    t184 = {}
    goto L228
    t188 = {}
    goto L266
    while true do
      v14 = k413(k393[k1408])
      -- loop back to L86
      -- loop back to L194
    end
    while true do
      return
      v15 = true(true, false)
      -- loop back to L222
      v16 = k170(t188, k1409, k1410[k265])
      t184[k532] = v16
      -- loop back to L138
      -- loop back to L206
    end
    -- loop back to L211
    return
    ::L228::
    -- loop back to L332
    ::L229::
    v17 = k521(k1411[k1039], k1412, k1413, k1414)
    goto L249
    -- loop back to L310
    t240 = {}
    t243 = closure(2)
    v18 = v17[v17[k1415]](k1332, t243)
    -- loop back to L277
    ::L249::
    v19 = false(v18)
    t251 = {}
    t253 = {}
    -- loop back to L44
    -- loop back to L146
  end
  ::L266::
  v20 = g136(k79, k1416, k4)
  t267 = {}
  t251[v20] = t267
  -- loop back to L16
  -- loop back to L109
  while true do
    k588[nil] = k1230
    t284 = {}
    t286 = {}
    t289 = {}
    -- loop back to L134
    t293 = closure(1)
    v21 = k1417(t293)
    t295 = {}
    g137[k1418] = k1419
    -- loop back to L184
    -- loop back to L55
    if not (k1420) then goto L310 end
    -- loop back to L151
    ::L310::
    k1421 = true
    -- loop back to L282
  end
  v22 = g138()
  -- loop back to L217
  t322 = {}
  t322[k621] = g139
  -- loop back to L47
  v23 = g140(v22, t322, g141)
  k623[k520] = v23
  v24 = k458(v21, t295, k623, g142)
  -- loop back to L118
  k1422 = v24
  -- loop back to L169
  v25 = k1423(t289, k1424, k1425, g143)
  -- loop back to L65
end

-- block 122: 22 instructions
local function block122(...)
  goto L17
  while true do
    v1 = g65[k413](g1)
    goto L16
    v2 = arg4(arg3, arg2, arg1, v1)
    -- loop back to L7
  end
  ::L16::
  return
  ::L17::
  t17 = {}
  t17[k492] = g144
  -- loop back to L9
end

-- block 123: 11 instructions
local function block123(...)
  if (k463) then
    -- loop back to L11
  end
  while true do
    return
    v1 = arg3(arg2, arg1)
    -- loop back to L4
  end
  -- loop back to L5
end

-- block 124: 21 instructions
local function block124(...)
  t7 = {}
  t7[k408] = g145
  goto L17
  while true do
    v1 = g146(t7)
    return
    ::L17::
    v2 = g1(false, false, g63, k435)
    -- loop back to L14
  end
end

-- block 125: 3216 instructions
local function block125(...)
  u1109 = {}
  u1110 = k1426
  goto L1493
  while true do
    goto L1980
    while true do
      v1 = k1427(k170)
      u1111 = {}
      u1112 = v1
      goto L908
      while true do
        -- loop back to L395
        u1113 = {}
        u1114 = k1428
        u1115 = {}
        -- loop back to L1883
        if not (k1429) then goto L2765 end
        -- loop back to L3180
        arg1[k1430[k1431]] = k1432[k1433]
        -- loop back to L2289
        t42 = {}
        t43 = {}
        -- loop back to L2198
        v2 = k1434[k1435][k1436[k1437]](k1438)
        -- loop back to L2900
        k1439[v2] = k1440[k1441][k818]
        goto L203
        u1116[true] = nil
        -- loop back to L1905
        u1117 = k1442
        u1118[k602] = k1443
        -- loop back to L3211
        if (u1119 == k1444) then goto L2090 end
        -- loop back to L521
        -- loop back to L421
        u1120 = k394[k1445]
        u1121 = k1002
        -- loop back to L1730
        k1446[k439] = u1122
        -- loop back to L2613
        -- loop back to L1349
        -- loop back to L2648
        u1123[k1447] = k1448
        t113 = {}
        -- loop back to L2393
        u1124[k1449] = k661
        -- loop back to L1547
        -- loop back to L2308
        -- loop back to L1176
        k1450[k1451] = k1452
        -- loop back to L1581
        k1453[u1125] = k1454
        -- loop back to L1272
        k1455[k1456][k1457] = k1458
        u1126[k1459] = k1460
        -- loop back to L2662
        t159 = closure(10)
        v3 = k230(u1127, t159)
        -- loop back to L1403
        v3[k1461] = u1128
        u1129[k1462] = u1130
        u1131[k1463] = k1464
        false[false] = u1132
        -- loop back to L2765
        -- loop back to L932
        -- loop back to L412
        v4 = k1465(k1466[k1467])
        -- loop back to L2785
        ::L203::
        -- loop back to L1325
        -- loop back to L682
        u1133 = k1468
        u1134[k1469] = k1470
        t219 = {}
        t220 = {}
        -- loop back to L1788
        -- loop back to L2318
        u1135[k1471] = u1136
        -- loop back to L1457
        -- loop back to L1109
        -- loop back to L2677
        k1472[k1473][k1474[k1475]] = false
        goto L314
        v5 = false(k1476, k1477, k1478)
        -- loop back to L1306
        v6 = false(v5)
        u1137 = {}
        u1138 = v6
        -- loop back to L1488
        -- loop back to L1230
        ::L294::
        if not (k1479) then goto L2785 end
        -- loop back to L1386
        k1480[k934] = k1479
        u1139[k1481] = u1140
        -- loop back to L974
        ::L307::
        -- loop back to L1868
        -- loop back to L3152
        ::L314::
        k1482[k1483][k1484][u1141 * k1485 - u1142 / u1143] = u1144
        -- loop back to L2263
        t323 = {}
        v7 = true(k1486)
        u1145 = {}
        -- loop back to L1870
        -- loop back to L1805
        -- loop back to L1642
        nil[k1487] = u1146
        -- loop back to L3057
        u1147[k1488] = k1489
        -- loop back to L3014
        false[nil] = k1490
        -- loop back to L19
      end
      goto L887
      u1148 = k1491[k1492]
      -- loop back to L1404
      -- loop back to L2500
      v8 = k1493(k1494[k618], k1495)
      k1496[k1497][k1498][nil] = v8
      -- loop back to L1888
      v9 = u1149(k1499, k867, k1500, k1501)
      k1502[nil] = v9
      goto L788
      u1150 = u1151
      -- loop back to L1792
      v10 = k735(k1503, k1504)
      k1505[k1506] = v10
      -- loop back to L1064
      k1507[u1152] = u1153[k1508]
      -- loop back to L349
      -- loop back to L2688
      v11 = k1199[k1509][k1510](k1511)
      u1154 = {}
      -- loop back to L1512
      while true do
        v12 = u1155[v11](k1512)
        -- loop back to L2578
        -- loop back to L2794
        ::L441::
        u1156[k1513] = k1514
        k1515[k1516] = false
        -- loop back to L1318
        -- loop back to L1927
        v13 = k1517[k1518](k203, k1519, k1520)
        u1157 = {}
        u1158 = v13
        -- loop back to L2459
        k1521[k1522] = k1523
        t468 = {}
        -- loop back to L1648
        k1524[k1525] = u1159
        u1160[k1526] = k1527[k1528][k1529]
        -- loop back to L2949
        ::L490::
        if true then goto L2159 end
        -- loop back to L1106
        while true do
          u1161[k1530] = true
          k1531[false] = nil
          -- loop back to L2655
          u1162 = {}
          u1163 = u1164
          u1165 = {}
          -- loop back to L2476
          v14 = k1532(nil)
          u1166 = {}
          u1167 = v14
          -- loop back to L2065
          if u1168 then goto L1114 end
          -- loop back to L1659
          -- loop back to L323
          -- loop back to L2915
          v15 = k1533(k1534, k414)
          -- loop back to L1973
          k1535[k1536][u1169] = k1537
          -- loop back to L492
        end
        k1538[k1539[k1540]] = k1194[nil]
        -- loop back to L2090
        -- loop back to L943
        -- loop back to L510
        -- loop back to L1953
        v16 = k746[k1541](k1542)
        -- loop back to L945
        k1543[k1544[k1545][k1546]] = v16
        -- loop back to L919
        while true do
          v17 = k1547(u1170, k1548)
          t577 = {}
          u1171[k1549[k1550]] = v17
          u1172[k1551] = u1173
          v18 = k1552[k1553](k1554)
          u1174 = {}
          u1175 = v18
          -- loop back to L2011
          while true do
            t597 = closure(16)
            v19 = k78[k1555](u1176, t597)
            -- loop back to L2258
            u1177 = {}
            u1178 = v19
            -- loop back to L1564
            t612 = closure(0)
            v20 = k1556(t612)
            -- loop back to L2773
            v20[k1557] = u1179
            -- loop back to L1850
            while true do
              v21 = k1558(u1180, k1559)
              t468[k1560] = v21
              -- loop back to L104
              -- loop back to L621
            end
            t632 = closure(15)
            v22 = k1561[k1562](u1181[k1563], t632)
            -- loop back to L597
          end
          k1564[k1565[k1566]] = nil[k1567]
          -- loop back to L2353
          u1182[k1568] = k1569
          t669 = {}
          t670 = {}
          -- loop back to L2115
          t677 = {}
          t678 = {}
          -- loop back to L576
        end
        v23 = k1570(k1571)
        t683 = {}
        u1183 = {}
        u1184 = v23
        -- loop back to L1355
        -- loop back to L1429
        k1572[k1573] = k22
        u1185[k1574] = u1186
        -- loop back to L2860
        u1187[false] = false
        -- loop back to L1612
        k1575[k1576] = u1188
        -- loop back to L2442
        v24 = k1577(false, k1578, k1579, k578)
        -- loop back to L3112
        t733 = {}
        t734 = {}
        t740 = {}
        -- loop back to L1436
        t734[k1580[k499][k1581]] = k1582
        -- loop back to L2843
        k1583[nil] = u1189
        v25 = true(k644)
        -- loop back to L2583
        -- loop back to L144
        u1190[nil] = false
        t773 = {}
        t775 = {}
        -- loop back to L1401
        t781 = {}
        t782 = {}
        -- loop back to L1734
        ::L788::
        t782[false] = false
        u1191[k1584] = k1585
        -- loop back to L2070
        return
        k1586[t781] = u269
        -- loop back to L435
      end
      -- loop back to L2846
      v26 = k1587[k1588](k1589)
      u1192 = {}
      goto L920
      k1590[k1591] = v26
      u1193[k1592] = u1194
      -- loop back to L1416
      t822 = {}
      t823 = {}
      v27 = t822[t823](k1593)
      u1195 = {}
      -- loop back to L2330
      k1594[v27] = u1196
      -- loop back to L80
      -- loop back to L3046
      u399[k1595][nil] = k1596
      -- loop back to L1914
      true[u1197] = k1597
      -- loop back to L261
      v28 = u1198(k1598, k1599, k1600)
      -- loop back to L148
      -- loop back to L3045
      -- loop back to L2110
      -- loop back to L1501
      ::L887::
      t887 = closure(9)
      v29 = false[nil](k1601, t887)
      -- loop back to L1991
      t890 = closure(12)
      v30 = k1602[k1298][k1603](v29, t890)
      u1199 = {}
      t894 = closure(13)
      u1200 = nil
      u1201 = {}
      t901 = closure(14)
      u1202 = t901
      -- loop back to L2158
      ::L908::
      -- loop back to L2380
      t912 = closure(17)
      v31 = k1604[k1605](k1606, t912)
      -- loop back to L2797
      -- loop back to L2034
      ::L920::
      u1203 = k1607
      u1204[k1608] = k1609
      -- loop back to L3135
      t932 = closure(2)
      v32 = k1610[k1611](k1612, t932)
      -- loop back to L2982
      -- loop back to L1900
      -- loop back to L1764
      ::L943::
      if not (k1613) then goto L294 end
      -- loop back to L1497
      u1205 = {}
      u1206 = k1613
      t947 = {}
      t948 = {}
      -- loop back to L195
      v33 = t947(t948, u1207)
      v32[k1614[k1615][k1616]] = v33
      -- loop back to L804
      u1208 = u1209
      -- loop back to L2021
      lad[k1617] = u1210
      -- loop back to L1427
      t969 = {}
      u1211[k1618] = u1212
      -- loop back to L1146
      k327[lad] = k1619
      v34 = k1620[k1621](k1622)
      u1213 = {}
      -- loop back to L1712
      u1214[v34] = k1623
      -- loop back to L342
      k1319[k1624] = u1215
      -- loop back to L3175
      -- loop back to L11
    end
    u1216 = k1625
    u1217[k1626] = k1627
    -- loop back to L129
    while true do
      k1628[k1629] = k1630
      u1218[k1631] = u1219
      t1026 = {}
      t1027 = {}
      v35 = k1632[k1633](k1634)
      u1220 = {}
      -- loop back to L404
      v35[k1635] = u1221
      -- loop back to L2319
      while true do
        u1222[k1636] = u1223
        -- loop back to L2272
        ::L1044::
        v36 = u1224(k129[k1637])
        false[false] = v36
        -- loop back to L2261
        v37 = k5[k1638](u1225, u1226, k1639[k1640], u1227)
        u1228[v31] = v37
        -- loop back to L56
        u1229[k1641] = k1642
        -- loop back to L477
        -- loop back to L860
        t1066 = {}
        t1067 = {}
        k1643[k1644] = k1645
        -- loop back to L3068
        -- loop back to L2627
        k1646[k1647[k1648]][k1649][k1650] = u1230
        goto L1305
        while true do
          k1651[u1231] = u1232
          t1082 = {}
          -- loop back to L2984
          t1089 = {}
          -- loop back to L1569
          v38 = t1089(k1652)
          u1233 = v38
          -- loop back to L3126
          -- loop back to L1319
          -- loop back to L1381
          k1653[k420] = k420[k1654][k1655]
          -- loop back to L2409
          ::L1114::
          return u1234
          k1656[false] = k1657
          u1235[k1658] = u1236
          -- loop back to L430
          u1237[u1238] = k1659
          t1126 = {}
          t1128 = {}
          -- loop back to L2542
          u1239[k1660] = u1240
          -- loop back to L1877
          -- loop back to L159
          t1146 = {}
          t1147 = {}
          -- loop back to L276
          v39 = t1146[t1147](k1661, k1662, k1663)
          u1241 = {}
          u1242 = v39
          -- loop back to L274
          k1664[k1665] = k1666[k1667]
          u1243[k1668] = k1669
          t1167 = {}
          t1169 = {}
          u1124[k1670] = u1244
          -- loop back to L1410
          v40 = k1671[k992](u1245, k1672[u1246], k1672[u1246][k1673], u1247)
          u1248[u1249] = v40
          -- loop back to L1856
          k1674[k788] = k1675
          u967[k1676] = u1250
          -- loop back to L2237
          if not (u1251 == k1677) then goto L2529 end
          -- loop back to L1862
          -- loop back to L1595
          -- loop back to L677
          v41 = k1678(k1679, u1252, k1031, k1680)
          k556[k1681] = v41
          -- loop back to L572
          v42 = false[k1682](k1683)
          -- loop back to L2695
          v43 = k1684(v42, k1685, k1686, k1687)
          true[k1688][u1253] = v43
          -- loop back to L693
          v44 = u1254(u1255, k1689, u1256)
          u1257 = {}
          u1258 = v44
          -- loop back to L462
          v45 = t894(false, k1690)
          k1691[k1692[k1693]] = v45
          -- loop back to L2862
          -- loop back to L2339
          u1259[k1694] = u1260
          -- loop back to L563
          -- loop back to L2549
          k1695[k1696][k1695[k1696]] = k806
          -- loop back to L1467
          t1261 = {}
          ::L1263::
          u1261 = {}
          u1262 = t1261
          -- loop back to L108
          t1267 = {}
          t1268 = {}
          v46 = t1267[t1268](k1697)
          -- loop back to L2494
          v47 = u1263(v46)
          -- loop back to L516
          -- loop back to L1506
          nil[k1698][k1699] = k1700
          -- loop back to L1081
        end
        nil[k1701] = k1702
        -- loop back to L707
        ::L1305::
        -- loop back to L1039
      end
      u1264 = {}
      u1265 = u1266
      -- loop back to L2923
      -- loop back to L2699
      ::L1319::
      u1267 = u1268
      -- loop back to L2529
      k1703[u1269] = k1704[k1705][k1706]
      -- loop back to L1056
      while true do
        -- loop back to L727
        v48 = k1707[k1708](k1709, k151)
        false[k1710] = v48
        -- loop back to L964
        v49 = k330[u1270](k1711, k1712)
        k1086[k1713] = v49
        -- loop back to L781
        u1271[k1714] = false
        -- loop back to L2249
        u1272[k1715] = k1716[k1717]
        -- loop back to L2606
        t1363 = {}
        t1364 = {}
        u1273 = {}
        u1274 = nil
        -- loop back to L942
        -- loop back to L1224
        v50 = k1718(k1204[k1719], k1720)
        -- loop back to L2159
        -- loop back to L196
        -- loop back to L2637
        if u295 then goto L441 end
        -- loop back to L2616
        -- loop back to L1650
        k1721[true] = u295
        -- loop back to L876
        k1722[k1057] = k1723
        -- loop back to L112
        v51 = k1724[k1725](k1726)
        u1275 = {}
        u1276 = v51
        -- loop back to L2717
        -- loop back to L1256
        -- loop back to L2937
        v52 = k1727(k1728, k1399[u1277][k1729], k1730[k1731], k1732)
        u1278[k1733[k204]] = v52
        -- loop back to L2085
        -- loop back to L186
        k1734[u1279] = k1735
        u1280[k1736] = true
        k1324[k1737] = true
        -- loop back to L612
        if k1738[k1739] then goto L2093 end
        -- loop back to L2397
        false[false] = k1740
        -- loop back to L1332
      end
      k1738[k1739][k1741] = u1281
      -- loop back to L1299
      while true do
        t1474 = {}
        -- loop back to L1263
        v53 = u1282(k1742, true, t1474, k1743)
        u1283[false] = v53
        -- loop back to L2344
        u841[k1744] = k1745[k1746]
        -- loop back to L440
        ::L1493::
        -- loop back to L2427
        v54 = k1747(u1284)
        -- loop back to L294
        g147[g148] = v54
        -- loop back to L3098
        u1285[k1748] = k1749
        -- loop back to L2187
        u1286 = k1750
        -- loop back to L628
        if nil then goto L1263 end
        -- loop back to L1474
      end
      t1535 = {}
      goto L1757
      -- loop back to L2855
      true[k1751] = u1287
      -- loop back to L1219
      while true do
        u1288 = {}
        u1289 = k1752
        t1552 = {}
        -- loop back to L3171
        -- loop back to L2101
        false[u1124[k1753]] = k1754
        -- loop back to L2181
        ::L1569::
        v55 = nil(u1283)
        u1290 = {}
        u1291 = v55
        u1292 = {}
        u1293 = u1294
        -- loop back to L1195
        u1295[k1755] = u1296
        -- loop back to L3137
        t1590 = {}
        t1591 = {}
        -- loop back to L3162
        v56 = k1756(k1757[k1758], k1759, k1760, k1761)
        k1762[k625] = v56
        -- loop back to L3012
        v57 = u1297(k676)
        u1298 = {}
        -- loop back to L368
        k1763[v57] = k1764
        -- loop back to L745
        t1612 = {}
        v58 = k1765(t1612)
        -- loop back to L2755
        while true do
          t1618 = {}
          t1619 = {}
          v59 = v58(k1766, k1767, t1618, t1619)
          -- loop back to L851
          v59[k1768] = k1769
          -- loop back to L2212
          u1299 = true
          -- loop back to L2120
          k1770[true] = k1771[k1772][k1773]
          -- loop back to L255
          v60 = u1300[u1301](k1774, k1775)
          -- loop back to L2122
          v61 = true(true, v60)
          if v61 == nil then goto L307 end
          -- loop back to L208
          -- loop back to L1044
          t1659 = {}
          t1660 = {}
          -- loop back to L1274
          t1665 = {}
          v62 = t1659[t1660](k1185, k1776)
          k1777[k1778] = v62
          -- loop back to L1250
          t1671 = {}
          -- loop back to L2465
          v63 = true(nil, k1779)
          u1302 = {}
          t1685 = closure(7)
          u1303 = t1685
          -- loop back to L1526
          t1692 = closure(3)
          v64 = v63(k1780, t1692)
          -- loop back to L1255
          k1781[true] = u491
          -- loop back to L2030
          t1705 = {}
          t1707 = {}
          -- loop back to L1949
          u1304 = k1782
          v65 = k1783[k1784](k1785, k1786)
          u1305[k1787] = v65
          -- loop back to L1209
          u1306[u1307] = k1788
          -- loop back to L259
          -- loop back to L2619
          v66 = k1789[k1790](k1791, k1792)
          k1075[u1308[k1793]] = v66
          -- loop back to L2270
          while true do
            v67 = u1309(k1794, k1795)
            v67[true] = nil
            -- loop back to L567
            ::L1757::
            -- loop back to L3121
            -- loop back to L2564
            v68 = k1796(k1797, k1798, k1799)
            u1310 = {}
            u1311 = v68
            -- loop back to L293
            v69 = k1800(k1801, k1802)
            k1803[u1312] = v69
            -- loop back to L2720
            -- loop back to L27
            -- loop back to L2988
            -- loop back to L952
            t1796 = {}
            -- loop back to L1742
          end
          -- loop back to L1075
          v70 = k1804(k1393, k1805, k1806)
          u1313 = {}
          u1314 = v70
          -- loop back to L2546
          v71 = k1807(k1808)
          u1315 = {}
          u1316 = v71
          -- loop back to L1618
        end
        t1821 = {}
        t1822 = {}
        u1317 = {}
        u1318 = {}
        t1830 = {}
        u1319 = k1809
        u1320 = k1810
        -- loop back to L3035
        -- loop back to L1723
        v72 = k1811(k1812, k1813, k1814)
        -- loop back to L1550
      end
      t1850 = closure(8)
      v73 = u1321[k645][k1815](u1321[k645], t1850)
      -- loop back to L2434
      -- loop back to L2741
      if not (k1816) then goto L943 end
      -- loop back to L558
      ::L1868::
      v74 = k1817[k1818](k1819)
      -- loop back to L2509
      u1322 = v74
      -- loop back to L1357
      t1877 = {}
      -- loop back to L1692
      u1323 = t1877[k1820]
      -- loop back to L1243
      k1261[k1821] = u1324
      u1325 = {}
      -- loop back to L958
      while true do
        if g149[k1822] then goto L1044 end
        -- loop back to L1656
        t1877[#u1326] = g149[k1822][k1823]
        -- loop back to L1896
      end
      u1327[k1824] = k1825
      goto L1920
      t1914 = closure(5)
      -- loop back to L530
      ::L1920::
      -- loop back to L3184
      -- loop back to L2893
      t1929 = {}
      t1930 = {}
      t1933 = {}
      t1934 = {}
      t1929[t1930] = u1328
      t1937 = {}
      u1329[k1826] = u1330
      -- loop back to L426
      v75 = k1827(t1937, k825)
      k1828[nil] = v75
      -- loop back to L1378
      k1829[k1830][k1831] = u1331
      -- loop back to L1606
      v76 = k1832[k874](u1332, k1833)
      v76[true] = nil
      -- loop back to L2830
      while true do
        v77 = t1914[u1333](k1834)
        u1334 = {}
        u1335 = v77
        -- loop back to L234
        t1973 = closure(6)
        -- loop back to L1682
        t1975 = {}
        t1976 = {}
        ::L1980::
        v78 = u1336[k1835][u1337][k1836](u1336[k1835][u1337], t1973, k1837, k773)
        t1981 = {}
        t1982 = {}
        v78[t1981] = t1982
        -- loop back to L989
        -- loop back to L1144
        u1338[k1138] = u1339
        -- loop back to L2553
        v79 = k1838()
        -- loop back to L490
        false[v79] = k1839
        -- loop back to L383
        v80 = u1340(k1840)
        u1341 = {}
        -- loop back to L67
        v81 = k1841(u1342)
        v82 = call_frame(0, 1)
        -- frame: collect the arguments pushed so far
        -- loop back to L1650
        k1842[false] = false
        -- loop back to L1290
        g150[v82] = k1843[u1343]
        t2036 = {}
        t2037 = {}
        t2037[k1844] = k1845
        -- loop back to L2921
        while true do
          u1344[false] = false
          -- loop back to L3186
          v83 = k1846[k952](k1847, k1848)
          -- loop back to L357
          -- loop back to L296
          u1345[k1849] = k1850
          -- loop back to L2049
        end
        -- loop back to L140
        ::L2090::
        v84 = k1851[k1852](k1853)
        u1346 = {}
        -- loop back to L209
        ::L2093::
        v85 = nil(v84)
        k1854[true] = v85
        -- loop back to L3088
        t2101 = {}
        t2102 = {}
        -- loop back to L890
        k1855[t2102[k1856]] = t2101[k1857]
        -- loop back to L2440
        v86 = u1347(k1858, k1859)
        u1348[k1855] = v86
        -- loop back to L1761
        v87 = u1349(k1860, k1861, k1862)
        -- loop back to L1366
        k1130[k1863] = v87
        u1350[k1864] = u1351
        -- loop back to L813
        u1352 = {}
        u1353 = k965[k1865]
        -- loop back to L42
        -- loop back to L1423
        -- loop back to L312
        k1866[k1867] = k1868
        -- loop back to L139
        -- loop back to L632
        ::L2159::
        u1354 = {}
        u1355 = u1356[k1869]
        v88 = k1870[k1871](k1872)
        -- loop back to L601
        u1357 = {}
        u1358 = v88
        -- loop back to L1824
        false[nil] = u1359
        -- loop back to L2889
        t2181 = {}
        t2182 = {}
        k1239[k1873] = false
        -- loop back to L733
        u1356[k1869][u1360] = k1874
        -- loop back to L3081
        v89 = u1361(u229[k427])
        -- loop back to L503
        v90 = v89(k1875, k732)
        -k1876[u1362] = v90
        -- loop back to L2058
        v91 = u1363(k1877, k161, k1878)
        -- loop back to L2680
        k1879[v91] = k1880[k1881][k1882]
        -- loop back to L529
        false[u1364] = false
        t2220 = {}
        k1883[k1884] = t2220
        u1365[k1885] = u1366
        t2231 = {}
        t2232 = {}
        -- loop back to L1963
      end
      t2237 = {}
      v92 = t2232[k1886](k1887)
      -- loop back to L2133
      u1367 = {}
      u1368 = {}
      -- loop back to L86
      u1369[k1888] = k1889
      -- loop back to L62
      -- loop back to L912
      u1370[k820][k1890] = k935
      -- loop back to L768
      k1891[u1371] = u1370[k820]
      -- loop back to L85
      -- loop back to L1235
      v93 = k1892(k1893)
      u1372 = {}
      -- loop back to L2799
      u1373 = v93
      -- loop back to L1017
    end
    while true do
      -- loop back to L2706
      k1894[k1895[k1896]] = k1897[k389]
      v94 = k1898[k1899](k1900, k1901)
      u1374[k1902] = v94
      -- loop back to L2712
      t2303 = closure(1)
      v95 = k1903[k1904](u1375, t2303)
      -- loop back to L1435
      v96 = u1376(u1377, k1905[k590], v95, false)
      v92[k772] = v96
      -- loop back to L1066
      -- loop back to L1210
      k1906[k1907] = k1908
      t2320 = {}
      t2321 = {}
      goto L2469
      u1378 = k1314
      t2331 = {}
      t2333 = {}
      -- loop back to L1125
      v97 = u1245(k1909, k1910, k1911)
      u1379 = {}
      -- loop back to L2975
      t2344 = {}
      k1912[k1119[k1913]] = v97[k1914][k1915]
      -- loop back to L119
      t2353 = {}
      k1916[t2231] = u1380[u1381][k1917]
      v98 = k1918[k1919](k1920, k1921)
      u1382[k1922] = v98
      -- loop back to L2955
      while true do
        -- loop back to L1810
        -- loop back to L1668
        u1383[k1923[k1924]] = k1925[k1926][k1927]
        -- loop back to L772
        k1928[k1929] = u1384
        goto L2453
        -- loop back to L2093
        u1385[k1930] = k1931
        -- loop back to L995
        v99 = k1932[k833](k1933, k1934)
        goto L2481
        u1386[k1935] = u1387
        -- loop back to L3214
        u1388[true] = true
        goto L2521
        v100 = k1936[k1937](k1276, g151)
        if v100 then goto L1569 end
        -- loop back to L1089
        -- loop back to L367
        -- loop back to L385
        v101 = k1938(k1939)
        u1389 = {}
        u1390 = v101
        -- loop back to L3107
        ::L2453::
        -- loop back to L2575
        t2459 = {}
        -- loop back to L2593
        v102 = k1940[k1941](k684, k1942)
        k1943[k1944][k1945] = v102
        -- loop back to L2591
        ::L2469::
        v103 = u1391[k1946](u1392)
        u1393 = {}
        u1394 = v103
        t2472 = {}
        t2473 = {}
        -- loop back to L452
        u1395 = u1391[k1946]
        -- loop back to L25
        ::L2481::
        k1947[k1948[k1949]] = u1396 ~= k252
        -- loop back to L835
        v104 = u1397(k1950)
        -- loop back to L516
        -- loop back to L2781
        u1398 = {}
        u1399 = false
        -- loop back to L2153
        v105 = u1400(k1951, k408)
        -- loop back to L535
        v106 = u1401(v105, k1952, k1953)
        t2505 = {}
        u1402 = {}
        -- loop back to L1635
        u1403 = {}
        u1404 = v106
        u1405[k1954] = k1955
        -- loop back to L2730
        ::L2521::
        v107 = u1406(k1956)
        u1407 = {}
        u1408 = v107
        -- loop back to L1796
        ::L2529::
        u1409 = {}
        u1410 = k1957
        -- loop back to L20
        -- loop back to L1048
        -- loop back to L1841
        t2549 = closure(4)
        v108 = k973[k724][k443](k1958, t2549)
        -- loop back to L2374
      end
      v109 = k940(k1959)
      t2554 = {}
      u1411 = {}
      u1412 = v109
      -- loop back to L2286
    end
    t2564 = {}
    t2565 = {}
    -- loop back to L1945
    t2575 = closure(11)
    v110 = true(true, t2575)
    -- loop back to L1562
    u1413 = {}
    u1414 = v110
    -- loop back to L2173
    u1415 = {}
    u1416 = k1960
    -- loop back to L2994
    k1961[u746] = nil
    -- loop back to L1705
    v111 = k1962[k1963][k1964](u1417, u1418, u1419)
    u1420 = {}
    u1421 = v111
    -- loop back to L1154
    k215[k1965] = k1966
    -- loop back to L1995
    k1967[k298][k1968[k1969]] = k1970
    -- loop back to L10
  end
  -- loop back to L847
  -- loop back to L441
  t2619 = {}
  t2620 = {}
  v112 = u1422(k1971[k1972], k1973, t2619[t2620])
  u1423 = {}
  u1424 = v112
  -- loop back to L872
  nil[u1425] = k1974
  u1426[k1975] = k1976
  -- loop back to L238
  t2633 = {}
  t2634 = {}
  v113 = u1427(k1977, k1978, k1979, k1980)
  u1428[k1981] = v113
  -- loop back to L1287
  while true do
    u1189[k1410][u1429] = k1982
    t2643 = {}
    -- loop back to L2216
    if not (k569) then goto L1868 end
    -- loop back to L811
    u1245[k1983] = u1430
    -- loop back to L2401
    v99[v100] = t2643
    -- loop back to L340
    u1431[k1984] = k1985
    -- loop back to L2420
    k1986[u1283] = nil
    -- loop back to L3000
    -- loop back to L2960
    t2678 = {}
    u1432 = {}
    u1433 = k1987
    -- loop back to L2504
    v114 = k289(k1988)
    u1434 = {}
    u1435 = v114
    -- loop back to L664
    t2692 = {}
    t2693 = {}
    u1436 = {}
    u1437 = k1989[k1990]
    -- loop back to L650
    k1991[k1992] = u1438
    -- loop back to L2303
    v115 = u1439[k1993](u1439[k1993], k1994)
    k1995[k1996] = v115
    -- loop back to L1137
    u1440[k1997] = u1441
    -- loop back to L2194
    -- loop back to L885
    k168[k1127] = u1442
    v116 = k1998[k1999](k865)
    u1443 = {}
    u1444 = v116
    -- loop back to L1681
    u1445[k2000] = false
    t2731 = {}
    t2733 = {}
    -- loop back to L1202
    k2001[k2002] = k2003
    u1446[k2004] = k2005
    goto L2931
    u1447 = {}
    u1448 = true
    -- loop back to L1464
    ::L2765::
    v117 = k2006[k2007](k2008)
    u1449 = {}
    u1450 = v117
    -- loop back to L1625
    u1451[k2009] = u1452
    -- loop back to L570
    k2010[nil] = k2011
    -- loop back to L49
    ::L2785::
    if k2012 then goto L1319 end
    -- loop back to L1100
    -- loop back to L467
    t2797 = closure(18)
    -- loop back to L2485
    u1453 = t2797
    u1132[k2013] = k2014
    t2814 = {}
    v118 = k2015(false, k2016)
    -- loop back to L816
    t2830 = {}
    t2831 = {}
    v119 = t2830(t2831, k2017)
    k2018[k2019][k2020] = v119
    t2836 = {}
    t2837 = {}
    -- loop back to L1590
    u898[k2021] = u1454
    -- loop back to L1003
    v120 = t2837(k2022)
    u1455 = {}
    -- loop back to L1004
    v118[k2023] = t2836[v120][k2024]
    -- loop back to L969
    -- loop back to L554
    k2025[u1456] = u1457
    v121 = nil[k2026](k2027)
    t2872 = {}
    t2873 = {}
    u1458 = {}
    u1459 = v121
    -- loop back to L1838
    k2028[false] = u1460
    -- loop back to L3194
    u1461[false] = false
    -- loop back to L1118
    v122 = nil(u1462, k2029)
    k2030[k2031] = v122
    -- loop back to L755
    u1463 = {}
    u1464 = false
    t2904 = {}
    k2032[t2904] = u1465
    -- loop back to L1929
    if not (k2033) then goto L490 end
    -- loop back to L2008
    v123 = false(u1466, u1467, k2033, k2034)
    u1468[u1469] = v123
    -- loop back to L1803
    u1470[k2035] = u1471
    -- loop back to L2414
    v124 = nil(k207, t2814, k2036[k2037])
    u1472 = {}
    u1473 = v124
    -- loop back to L2243
    ::L2931::
    true[k2038] = u1474
    -- loop back to L2144
    v125 = k2039(nil)
    u1475 = {}
    u1476 = v125
    t2941 = {}
    t2942 = {}
    t2942[k2040] = u1477
    -- loop back to L99
    u1478[t2941] = u1479
    -- loop back to L2642
  end
  k2041[k2042] = u1480
  -- loop back to L2015
  v126 = k2043(u1132, u1481, u1482, k2044[k2045])
  k2046[true[true][k1398]] = v126
  -- loop back to L1541
  while true do
    t2970 = {}
    t2971 = {}
    -- loop back to L2657
    u1483 = t2970[t2971]
    -- loop back to L333
    -- loop back to L827
    v127 = k2047(k2048)
    u1484 = {}
    -- loop back to L2275
    k857[k2049] = k2050[v127]
    -- loop back to L1396
    k2051[k2052] = u1485
    -- loop back to L1078
    u1486[k2053] = nil
    -- loop back to L2879
    -- loop back to L1162
    false[nil] = u1487
    -- loop back to L2669
    while true do
      v128 = k2054[k2055](k2056, k2057)
      v128[true] = nil
      -- loop back to L2491
      t3035 = {}
      t3036 = {}
      -- loop back to L846
      -- loop back to L3148
      v129 = k2058[k2059](false, k2060)
      if v129 then goto L490 end
      -- loop back to L2912
      -- loop back to L2387
      t3057 = {}
      v130 = k2061(t3057)
      u1488 = {}
      u1489 = v130
      t3064 = {}
      t3065 = {}
      -- loop back to L3026
    end
    t3068 = {}
    t3070 = {}
    u1217[k2062] = u1490
    -- loop back to L1600
    k2063[k2064][k1318] = u1491
    -- loop back to L938
    k2065[false] = k2066
    -- loop back to L618
    t3091 = {}
    t3092 = {}
    u1492[t3091] = t3092[k2067][k2068]
    -- loop back to L1781
    t3107 = {}
    t3108 = {}
    -- loop back to L1771
    k2069[k2070] = t3107[t3108]
    -- loop back to L1183
    t3117 = {}
    t3118 = {}
    v131 = k2071(k2072, t3117, t3118, k2073)
    k2074[u1493] = v131
    -- loop back to L165
    u1494[u1495] = k2075
    -- loop back to L1535
    -- loop back to L1477
    v132 = k2076(k2077)
    u1496 = {}
    u1497 = v132
    -- loop back to L2970
  end
  v133 = true(u1498, k750, k2078[k2079][k241])
  -- loop back to L2167
  v134 = k2080(true, v133, k2081, k2082)
  u1499[k2083] = v134
  t3154 = {}
  t3155 = {}
  -- loop back to L1034
  u1500[k2084] = k2085[u1501][k2086]
  -- loop back to L1702
  -- loop back to L2205
  -- loop back to L3052
  -- loop back to L1093
  -- loop back to L2150
  k2087 / u1502[k2088] = false
  -- loop back to L712
  v135 = u1503[k2089](k2090)
  u1504 = {}
  u1505 = v135
  -- loop back to L1337
  -- loop back to L692
  k2091[k2092][k2093] = k2094
  -- loop back to L2603
end

-- block 126: 17 instructions
local function block126(...)
  if (k408) then
    -- loop back to L14
  end
  while true do
    return
    v1 = k559(g18)
    goto L17
    ::L17::
    -- loop back to L8
  end
end

-- block 127: 7 instructions
local function block127(...)
  t4 = closure(0)
  v1 = k408(t4)
  return
end

-- block 128: 74 instructions
local function block128(...)
  goto L15
  while true do
    -- loop back to L72
    ::L15::
    true[nil][k619] = g152
    goto L67
    t27 = {}
    t27[k488] = g153
    goto L35
    ::L35::
    v1 = g22(g22, g154, g155, t27)
    goto L56
    while true do
      t42 = {}
      t43 = {}
      goto L52
      t43[t42] = k415
      v2 = true(true, v1, v1[k2095][k527], t43)
      -- loop back to L42
    end
    ::L52::
    v3 = v2(v2)
    return
    ::L56::
    v4 = k570(g1)
    -- loop back to L14
  end
  ::L67::
  -- loop back to L27
  t68 = {}
  t69 = {}
  t72 = {}
  -- loop back to L48
end

-- block 129: 5 instructions
local function block129(...)
  t2 = closure(0)
  v1 = k408(t2)
  return
end

-- block 130: 69 instructions
local function block130(...)
  t11 = {}
  goto L29
  while true do
    v1 = g156[k435](k2096)
    goto L36
    t11[g12] = k598
    v2 = nil(g32[k502], g157, g158, t11)
    -- loop back to L58
    ::L29::
    v2[v2] = k408
    v3 = arg3(arg2, arg1, g32, v2)
    -- loop back to L19
  end
  ::L36::
  goto L41
  t37 = {}
  ::L41::
  t41 = {}
  -- loop back to L24
  while true do
    v4 = g158(t41, k528)
    return
    v5 = g159[v4](v3)
    goto L68
    ::L68::
    t68 = closure(0)
    -- loop back to L53
  end
end

-- block 131: 16 instructions
local function block131(...)
  goto L15
  while true do
    g14[k415] = false
    goto L11
    while true do
      ::L11::
      return
      ::L15::
      if not (nil <= k625) then goto L11 end
    end
    -- loop back to L9
  end
end

-- block 132: 7 instructions
local function block132(...)
  t2 = closure(0)
  t3 = {}
  v1 = t2(t3)
  return
end

-- block 133: 29 instructions
local function block133(...)
  goto L21
  while true do
    v1 = g32[k413](g32)
    -- loop back to L29
    arg3[arg2] = arg1
    v2 = arg6(arg5, arg4, true, true)
    -- loop back to L7
  end
  ::L21::
  t21 = {}
  t23 = {}
  t24 = {}
  -- loop back to L10
  return
end

-- block 134: 9 instructions
local function block134(...)
  t6 = closure(0)
  v1 = k408(t6)
  return
end

-- block 135: 30 instructions
local function block135(...)
  t3 = {}
  goto L29
  while true do
    v1 = arg2(arg1, g32, g32[k408], nil)
    v2 = v1[k411](v1)
    return
    arg3[k405] = g160
    -- loop back to L10
  end
  ::L29::
  t29 = {}
  -- loop back to L24
end

-- block 136: 5 instructions
local function block136(...)
  t2 = closure(0)
  v1 = k408(t2)
  return
end

-- block 137: 69 instructions
local function block137(...)
  goto L37
  while true do
    -- loop back to L61
    g61[k583][k578] = g161
    -- loop back to L38
    t21 = {}
    t22 = {}
    v1 = g61[k583][k506](g61)
    t26 = {}
    -- loop back to L11
  end
  while true do
    return
    ::L37::
    -- loop back to L63
    v2 = g32[g32](arg1, g162, g163, nil)
    goto L47
    ::L47::
    v3 = falsefalse
    -- loop back to L30
  end
  while true do
    v2[v2[k572]] = v3
    t50 = {}
    t51 = {}
    v4 = arg3(arg2, v2, t50, t51)
    -- loop back to L21
    t61 = {}
    -- loop back to L14
    t63 = {}
    t63[k559] = k424
    -- loop back to L49
  end
end

-- block 138: 5 instructions
local function block138(...)
  t2 = closure(0)
  v1 = k408(t2)
  return
end

-- block 139: 64 instructions
local function block139(...)
  goto L26
  while true do
    t6 = {}
    goto L20
    v1 = k519[g164](t6)
    return
    -- loop back to L6
  end
  ::L20::
  g32[g51] = g107
  v2 = arg3(arg2, arg1, g32[k2095][v1], g32)
  -- loop back to L12
  ::L26::
  t26 = {}
  t27 = {}
  goto L43
  while true do
    v3 = v2(k422, v2, g6, g163)
    t38 = {}
    t39 = {}
    goto L59
    ::L43::
    t43 = {}
    t43[k413] = k423
    t50 = {}
    t51 = {}
    t51[k594] = g165
    -- loop back to L36
  end
  ::L59::
  v4 = t50[t51](t43)
  -- loop back to L19
end

-- block 140: 53 instructions
local function block140(...)
  v1 = k421(u465)
  goto L25
  goto L21
  while true do
    return g68
    v2 = v1[v1](arg1, k572)
    goto L22
    goto L21
    t18 = {}
    while true do
      ::L21::
      return k435
      ::L22::
      if not (t18) then goto L21 end
    end
    -- loop back to L8
  end
  ::L25::
  t25 = {}
  t26 = {}
  v3 = v2[k413](arg2)
  u1506 = {}
  u471 = v3
  goto L46
  return
  while true do
    ::L38::
    -- loop back to L12
    return g166
    ::L46::
    goto L48
    ::L48::
    v4 = u1507[k408](u1507, k581)
    t49 = {}
    t50 = {}
    if not (v4) then goto L38 end
  end
  -- loop back to L40
end

-- block 141: 7 instructions
local function block141(...)
  t1 = {}
  t4 = closure(0)
  v1 = k408(t4)
  return
end

-- block 142: 115 instructions
local function block142(...)
  goto L92
  while true do
    -- loop back to L112
    goto L21
    ::L21::
    t21 = {}
    t24 = {}
    -- loop back to L88
    if not (g167) then goto L68 end
    -- loop back to L67
    v1 = t21[k491](g158)
    -- loop back to L14
  end
  while true do
    v2 = v1(g168)
    -- loop back to L80
    t44 = {}
    -- loop back to L35
  end
  while true do
    v3 = k626[t44]true
    -- loop back to L28
    v4 = g111(v2, g169, true, true)
    -- loop back to L49
  end
  while true do
    v5 = v4(v4[k2097])
    goto L68
    g62[g32[g32[k620]]] = g170
    v6 = arg2(arg1, g32[k415], g32, g62)
    -- loop back to L44
    -- loop back to L18
    ::L68::
    return
    -- loop back to L100
    -- loop back to L57
  end
  g171[k507][k572[k1403]] = g172
  v7 = g32(g32, k572, false, g171[k507])
  -- loop back to L86
  ::L92::
  t92 = {}
  t92[k408] = k2098
  goto L106
  t100 = {}
  t100[k412] = g173
  -- loop back to L52
  ::L106::
  v8 = t92(false, false, g158, t100)
  -- loop back to L32
  t112 = {}
  -- loop back to L61
end

-- block 143: 5 instructions
local function block143(...)
  t2 = closure(0)
  v1 = k408(t2)
  return
end

-- block 144: 112 instructions
local function block144(...)
  goto L102
  while true do
    t8 = {}
    t8[k626] = g174
    v1 = g1(k631, nil, g111, t8)
    goto L28
    while true do
      t21 = {}
      goto L33
      while true do
        if (g175) then
          -- loop back to L86
          ::L28::
          v2 = g158(t21)
          goto L37
          ::L33::
          g176[k498] = g153
          v3 = arg2(arg1, v1[k502][v1], g1, g176)
          -- loop back to L85
        end
        ::L37::
        return
        t38 = {}
        v4 = v3[k593](v3)
        -- loop back to L26
      end
      while true do
        v5 = arg3(v4)
        goto L54
        ::L54::
        goto L74
        while true do
          v6 = g177[k405](g178)
          -- loop back to L96
          g178[k408][v6] = g179
          v7 = arg7(arg6, arg5, arg4, g178[k408])
          -- loop back to L43
          arg8[v7] = v7
          v8 = arg13(arg12, arg11, arg10, arg9)
          -- loop back to L58
        end
        ::L74::
        t74 = {}
        t76 = {}
        -- loop back to L62
        -- loop back to L45
      end
      t86 = {}
      t88 = {}
      -- loop back to L112
      -- loop back to L21
    end
    ::L102::
    t102 = {}
    -- loop back to L66
    -- loop back to L8
  end
end

-- block 145: 35 instructions
local function block145(...)
  t2 = closure(0)
  v1 = k408(t2)
  t4 = {}
  t5 = {}
  goto L12
  ::L12::
  u1508 = {}
  u1509 = g180[k492]
  goto L28
  while true do
    v1[t4] = t5
    goto L30
    return
    ::L28::
    -- loop back to L15
  end
  ::L30::
  t30 = closure(1)
  v2 = k557(k493, t30)
  -- loop back to L24
end

-- block 146: 22 instructions
local function block146(...)
  if (k408) then
    goto L10
    -- loop back to L12
    ::L10::
    -- loop back to L19
  end
  while true do
    return
    ::L12::
    v1 = k627(k411)
    v2 = call_frame(0, 0)
    -- loop back to L11
  end
  if g25[k629] then goto L12 end
  -- loop back to L6
end

-- block 147: 7 instructions
local function block147(...)
  t4 = closure(0)
  v1 = k408(t4)
  return
end

-- block 148: 5 instructions
local function block148(...)
  g1[k408] = g67
  return
end

-- block 149: 9 instructions
local function block149(...)
  t6 = closure(0)
  v1 = k408(t6)
  return
end

-- block 150: 29 instructions
local function block150(...)
  t14 = {}
  t14[k498] = g82
  v1 = g1(g62, nil, g145, t14)
  goto L26
  ::L26::
  v2 = v1[k405](v1)
  goto L29
  ::L29::
  return
end

-- block 151: 7 instructions
local function block151(...)
  t2 = closure(0)
  v1 = k408(t2)
  t4 = {}
  return
end

-- block 152: 32 instructions
local function block152(...)
  goto L31
  while true do
    v1 = g1[k559][k421](g1[k559])
    -- loop back to L32
    t16 = {}
    t16[k408] = g181
    v2 = arg2(arg1, g1, v1, t16)
    -- loop back to L13
  end
  ::L31::
  -- loop back to L16
  return
end

-- block 153: 24 instructions
local function block153(...)
  t2 = closure(0)
  v1 = k493(t2)
  goto L15
  while true do
    v2 = arg2(arg1, v1)
    return
    ::L15::
    goto L20
    ::L20::
    t20 = closure(1)
    t21 = {}
    t22 = {}
    -- loop back to L5
  end
end

-- block 154: 86 instructions
local function block154(...)
  goto L17
  while true do
    t9 = {}
    goto L35
    ::L17::
    t17 = {}
    -- loop back to L65
    t20 = {}
    t21 = {}
    v1 = t21(t20)
    -- loop back to L80
    ::L35::
    false[false] = k565
    v2 = v1(g182, g182[k521], false, false)
    -- loop back to L71
    v3 = v2(v2[k2099])
    -- loop back to L9
  end
  while true do
    g183[k574] = k499
    v4 = k558(v3, g32[k1892], g32, g183)
    t58 = {}
    -- loop back to L45
    v4[v4[k408]] = k428
    v5 = k2100(g184, g120, t17, v4)
    -- loop back to L24
    v6 = v5(v5[k498])
    return
    t80 = {}
    -- loop back to L56
  end
end

-- block 155: 7 instructions
local function block155(...)
  t4 = closure(0)
  v1 = k408(t4)
  return
end

-- block 156: 8 instructions
local function block156(...)
  v1 = g1[k408](g1)
  return
end

-- block 157: 29 instructions
local function block157(...)
  g1[k408] = true
  goto L16
  while true do
    ::L10::
    arg1[g61] = k427
    return
    -- loop back to L10
    ::L16::
    arg3[g83] = u1510
    goto L26
    while true do
      t20 = {}
      goto L28
      ::L26::
      if (u353) then
        -- loop back to L20
      end
    end
    ::L28::
    if u353 then goto L10 end
  end
  -- loop back to L14
end

-- block 158: 114 instructions
local function block158(...)
  if not (g1[k577]) then
    -- loop back to L103
    if not (u1511) then goto L32 end
    -- loop back to L83
    g185 = true
    v1 = g186()
    -- loop back to L62
    -- loop back to L81
  end
  while true do
    goto L56
    while true do
      -- loop back to L104
      -- loop back to L61
      ::L32::
      v2 = g6(k2101, false)
      -- loop back to L19
      if not (false == k493) then goto L61 end
      -- loop back to L27
    end
    while true do
      u714 = {}
      t41 = {}
      t42 = {}
      u1512 = v2
      -- loop back to L38
      ::L56::
      v3 = false(nil, k436, k839)
      -- loop back to L40
    end
    ::L61::
    goto L93
    goto L81
    u707 = k2100
    t67 = {}
    g187[k533] = k487
    -- loop back to L7
    t71 = {}
    t72 = {}
    while true do
      v4 = v3(g188, k2102)
      k2103 = u330
      -- loop back to L13
      ::L81::
      return
      t83 = closure(0)
      v5 = k408(t83)
      goto L90
      ::L90::
      -- loop back to L74
    end
    t91 = {}
    ::L93::
    g189[k434] = true
    t96 = {}
    t98 = {}
    -- loop back to L110
    -- loop back to L23
  end
  v6 = g190(g191, k2104)
  return
  v7 = false(g192, nil, u1513)
  u1514 = {}
  -- loop back to L63
end

-- block 159: 10 instructions
local function block159(...)
  if (k408) then
    -- loop back to L8
  end
  while true do
    return
    v1 = k463(g14, g68)
    -- loop back to L4
  end
end

-- block 160: 28 instructions
local function block160(...)
  t2 = closure(0)
  v1 = k492(t2)
  goto L12
  ::L12::
  goto L18
  t13 = {}
  while true do
    return
    ::L18::
    k557[t13] = false
    t23 = closure(1)
    t24 = {}
    v2 = k623[k408](k493, t23)
    -- loop back to L15
  end
end

-- block 161: 12 instructions
local function block161(...)
  if (k408) then
    -- loop back to L11
  end
  while true do
    return
    -- loop back to L4
  end
  v1 = k487(g18)
  -- loop back to L8
end

-- block 162: 8 instructions
local function block162(...)
  t2 = {}
  t3 = {}
  t5 = closure(0)
  v1 = t3(t5)
  return
end

-- block 163: 5 instructions
local function block163(...)
  g1[k408] = k413
  return
end

-- block 164: 6 instructions
local function block164(...)
  g121 = true
  v1 = g67()
  return
end

-- block 165: 87 instructions
local function block165(...)
  goto L52
  while true do
    t12 = {}
    t19 = {}
    goto L59
    t22 = {}
    -- loop back to L76
    while true do
      v1 = t19(k435, t22, k510, k405)
      -- loop back to L55
      v1[k410][k497] = k310
      -- loop back to L26
    end
    -- loop back to L69
    v2 = k2102[nil][k402](v1[k410])
    goto L49
    ::L49::
    return
    ::L52::
    t52 = {}
    -- loop back to L33
    v3 = t52(g193)
    -- loop back to L12
  end
  ::L59::
  v2[g194] = k2099
  v4 = g195(g107, v1, v1[k410], v2)
  goto L82
  t69 = {}
  t70 = {}
  -- loop back to L22
  v4[g196] = g197
  v5 = t12[k401](g32, v4, k2096, v4)
  -- loop back to L46
  ::L82::
  v6 = v5[v5](g32)
  t83 = {}
  -- loop back to L40
end

-- block 166: 190 instructions
local function block166(...)
  goto L102
  while true do
    goto L10
    -- loop back to L77
    ::L10::
    if not (k1227) then goto L179 end
    -- loop back to L160
    ::L15::
    if not (k534 < u1515) then goto L187 end
    -- loop back to L41
    -- loop back to L6
  end
  while true do
    v1 = #u295[k408](u1516, k2105)
    return
    while true do
      v2 = arg4(arg3 / arg2)
      u1506 = {}
      u471 = v2
      -- loop back to L105
      -- loop back to L148
      while true do
        u1517 = {}
        u1518 = #u295 + k2106 % k1234
        t49 = {}
        u1519 = {}
        u1520 = t49
        -- loop back to L182
        u1521 = {}
        u1522 = k420 < u462
        -- loop back to L44
      end
      -- loop back to L120
      goto L99
      u1523 = u332 + k595 % u1524
      -- loop back to L135
      -- loop back to L169
      ::L77::
      v3 = nil(#u295)
      u701 = v3
      goto L83
      ::L83::
      if not (k2107 >= u1525) then goto L99 end
      -- loop back to L129
      u1526[true] = u439 .. k2108
      goto L90
      ::L90::
      -- loop back to L15
      return
      ::L99::
      -- loop back to L30
    end
    ::L102::
    v4 = k424(u1527)
    goto L180
    u1528 = k585 % v4
    goto L124
    while true do
      u1529[k623[k627]] = u1530
      -- loop back to L187
      k538[false] = k418[k2109] .. k2110
      -- loop back to L179
      ::L124::
      v5 = k428(u295 / k2111)
      goto L152
      t126 = {}
      return k430
      v6 = v5[k2112](u1531 / k1104)
      -- loop back to L56
      -- loop back to L88
      t148 = {}
      t149 = {}
      -- loop back to L114
    end
    ::L152::
    u1532 = {}
    u1533 = t149
    -- loop back to L66
    -- loop back to L63
    u1534 .. k2113[false] = false
    goto L174
    ::L174::
    if k399 < u1535 then goto L10 end
    -- loop back to L23
    ::L179::
    -- loop back to L27
  end
  ::L180::
  if k2114 then goto L77 end
  -- loop back to L9
  if not (k2114) then goto L15 end
  -- loop back to L144
  ::L187::
  if not (k618 < u1536) then goto L174 end
  -- loop back to L76
end

-- block 167: 506 instructions
local function block167(...)
  goto L465
  while true do
    v1 = g65(g66, g198)
    goto L343
    t8 = {}
    t9 = {}
    while true do
      if v1 then goto L395 end
      goto L55
      while true do
        v2 = arg1(g1, v1)
        if v2 then goto L256 end
        goto L35
        ::L19::
        v3 = arg2(v2)
        v4 = call_frame(0, 0)
        -- loop back to L156
        t27 = {}
        t28 = {}
        -- loop back to L372
        ::L35::
        -- loop back to L256
        while true do
          ::L36::
          v5 = k2115(k676)
          v6 = call_frame(0, 0)
          -- loop back to L336
          ::L43::
          v7 = k578(u1537, k2116)
          -- loop back to L431
          -- frame: collect the arguments pushed so far
          u1538 = {}
          u1539 = {}
          -- loop back to L233
          ::L55::
          -- loop back to L395
          if g199[k571] then goto L36 end
        end
        -- loop back to L424
        -- loop back to L111
        -- loop back to L174
        v8 = v7(g200, g201 == k2117)
        return u482
        ::L73::
        v9 = v6(v8)
        u1540 = {}
        u1541 = v9
        -- loop back to L145
        -- loop back to L13
      end
      goto L129
      -- loop back to L441
      -- loop back to L27
      -- loop back to L177
      while true do
        -- loop back to L254
        ::L111::
        v10 = k553(u1542 == k532)
        u1543 = {}
        u1544 = v10
        t117 = {}
        if not (k574[t117]) then
          -- loop back to L365
        end
        v11 = g202(k574[t117])
        u1545 = {}
        u1546 = v11
        -- loop back to L471
        v12 = g203(g204, g205)
        if v12 then goto L391 end
        goto L141
        ::L129::
        v13 = k1233(g206, v12)
        -- loop back to L211
        -- loop back to L401
        -- loop back to L310
        ::L141::
        -- loop back to L391
        -- loop back to L481
        if k2118 then goto L254 end
        -- loop back to L110
      end
      -- loop back to L437
      v14 = g207(g208, g209)
      -- loop back to L19
      -- loop back to L216
      v15 = g210(g211, g212)
      -- loop back to L11
    end
    while true do
      ::L174::
      return nil
      if v15 then goto L425 end
      -- loop back to L487
      while true do
        ::L177::
        v16 = v14(k2119, v15)
        -- loop back to L307
        v17 = g213(g214, g215)
        if v17 then goto L177 end
      end
      -- loop back to L105
      -- loop back to L476
      if u482[k521] then goto L264 end
      -- loop back to L506
      ::L204::
      if not (u482[k521]) then goto L174 end
    end
    -- loop back to L202
    goto L317
    while true do
      goto L298
      ::L216::
      v18 = g216(k498)
      v19 = call_frame(0, 0)
      -- loop back to L447
      v20 = g217(g218, g219)
      if v20 then goto L111 end
      -- loop back to L66
      if u1547[k2107] then goto L343 end
      -- loop back to L349
      u1548 = u1547[k2107]
      t234 = {}
      t235 = {}
      u1549 = t235
      t238 = {}
      if not (t238) then goto L204 end
      -- loop back to L390
      t243 = {}
      t244 = {}
      v21 = u295(false, nil)
      -- loop back to L98
      ::L254::
      if v21 then goto L476 end
      -- loop back to L190
      ::L256::
      v22 = t238(g220, v21)
      -- loop back to L171
      -- loop back to L403
      ::L264::
      v23 = g221(k1232)
      t265 = {}
      t266 = {}
      v24 = call_frame(0, 0)
      -- loop back to L473
      ::L277::
      v25 = g222(u1550, k1416)
      -- loop back to L83
      t283 = {}
      t284 = {}
      if g223[g224] then goto L73 end
      -- loop back to L334
      v26 = g225[g223[g224]]()
      -- loop back to L440
      ::L298::
      v27 = k488(false[false])
      -- loop back to L175
      ::L300::
      if v27 then goto L481 end
      -- loop back to L137
      -- loop back to L325
      ::L310::
      t310 = closure(0)
      v28 = k1221(t310)
      -- loop back to L49
      ::L313::
      v29 = g226(lad)
      v30 = call_frame(0, 0)
      -- loop back to L215
    end
    ::L317::
    v31 = false(g227, v30)
    if v31 then goto L403 end
    -- loop back to L263
    v32 = g228(v31, g229)
    if v32 then goto L43 end
    -- loop back to L382
    -- loop back to L57
    -- loop back to L73
    v33 = u1551(k2120[k2121])
    if v33 then goto L451 end
    -- loop back to L450
    v34 = g230(v33)
    -- loop back to L204
    ::L343::
    if v34 == k505 then goto L313 end
    -- loop back to L463
    -- loop back to L6
  end
  while true do
    -- loop back to L126
    goto L357
    ::L357::
    v35 = g231(g232, k584)
    -- loop back to L183
    -- loop back to L122
    v36 = g233(g234, k2122)
    -- loop back to L264
    -- loop back to L277
    if not (v35 == k573) then goto L300 end
    -- loop back to L498
    while true do
      ::L374::
      if v35 == k573 then goto L481 end
      -- loop back to L144
      return nil
      -- loop back to L43
      -- loop back to L339
      ::L391::
      v37 = v35 == k573(g235, u1552)
      -- loop back to L225
      ::L395::
      v38 = g236(g237, g238)
      -- loop back to L94
      if not (g239 < g240) then goto L374 end
    end
    goto L419
    ::L403::
    v39 = v34 == k505(g241, g239 < g240)
    t406 = {}
    -- loop back to L353
  end
  ::L419::
  t419 = {}
  -- loop back to L289
  -- loop back to L36
  while true do
    ::L425::
    v40 = nil(k572, k462)
    goto L460
    v41 = g242(g243, g244)
    if true then goto L277 end
    -- loop back to L370
    if true then goto L216 end
    -- loop back to L167
    -- loop back to L374
    v42 = true(v41, true + true)
    if v42 then goto L129 end
    -- loop back to L90
    -- loop back to L331
    goto L451
    ::L451::
    u1553 = {}
    u1554 = k2123
    -- loop back to L252
    ::L460::
    -- loop back to L69
    -- loop back to L313
    ::L465::
    v43 = u1555[k526](k475, g245)
    if v43 then goto L357 end
    -- loop back to L356
    -- loop back to L283
    if g246[k2124] then goto L19 end
    -- loop back to L161
    return
    ::L476::
    if not (g246[k2124]) then goto L310 end
    t477 = {}
    t478 = {}
    -- loop back to L379
    ::L481::
    v44 = g247(v43, g248)
    goto L491
    -- loop back to L425
  end
  ::L491::
  t491 = {}
  -- loop back to L231
  -- loop back to L300
  t499 = {}
  t500 = {}
  -- loop back to L366
end

-- block 168: 56 instructions
local function block168(...)
  t16 = {}
  t18 = {}
  goto L28
  return
  ::L28::
  u1556 = {}
  goto L44
  t30 = {}
  while true do
    u471 = g249 .. k562 .. false .. false .. g114 .. k576 .. g155
    goto L41
    ::L41::
    v1 = k559[k572](k559, k587)
    -- loop back to L56
    ::L44::
    u1512 = v1
    v2 = g250(u653)
    u1557 = {}
    -- loop back to L32
  end
  while true do
    v3 = v1(v2, u433)
    return
    -- loop back to L51
  end
end

-- block 169: 109 instructions
local function block169(...)
  goto L14
  while true do
    if not (k588 >= g67) then goto L52 end
    -- loop back to L100
    goto L40
    ::L14::
    v1 = k594(g105, g251)
    v2 = call_frame(0, 0)
    t20 = {}
    goto L23
    ::L23::
    if not (k586 == nil) then goto L65 end
    -- loop back to L61
    t25 = {}
    t26 = {}
    ::L31::
    -- loop back to L67
    t32 = {}
    t33 = {}
    v3 = k585(g252, g253)
    v4 = call_frame(0, 0)
    goto L43
    ::L40::
    v5 = k631(v4)
    return
    return
    ::L43::
    if u680 then goto L106 end
    -- loop back to L84
    u557 = {}
    u1558 = u680
    -- loop back to L7
  end
  while true do
    ::L52::
    goto L80
    goto L65
    goto L72
    return k557
    ::L65::
    -- loop back to L37
    v6 = k408[g254]()
    -- loop back to L45
    ::L72::
    v7 = lad - v6(g255, g256)
    t73 = {}
    if t73 then goto L40 end
    -- loop back to L11
    -- loop back to L31
    ::L80::
    v8 = v7(t73)
    return
    -- loop back to L52
  end
  t84 = {}
  goto L106
  while true do
    if not (k564 >= k595) then goto L31 end
    -- loop back to L59
    v9 = g257(nil, k427)
    return nil
    ::L106::
    u1559 = {}
    u1560 = k590
    -- loop back to L90
  end
end

-- block 170: 11 instructions
local function block170(...)
  v1 = g1(g65, g66)
  t5 = {}
  goto L11
  return
  ::L11::
  return v1 == true
end

-- block 171: 279 instructions
local function block171(...)
  if not (u465) then
    goto L246
    while true do
      v1 = g258()
      goto L73
      if (v1 == k2125) then
        -- loop back to L201
        goto L124
        v2 = not g259(false, false)
        if not (v2) then
          -- loop back to L174
          v3 = u465(k522, v2)
          return
          ::L28::
          v4 = arg1(g1)
          u1561 = v4
          -- loop back to L196
          v5 = k2126[k2127](k573)
          v6 = k577(k470, k2128)
          -- loop back to L185
          u1562 = {}
          u1563 = v6
          t48 = {}
          -- loop back to L187
          ::L58::
          v7 = k2129[nil](k2130)
          -- loop back to L103
        end
        while true do
          v8 = k2131(v7)
          u1564 = {}
          u1565 = v8
          goto L70
          -- loop back to L58
          ::L70::
          -- loop back to L247
          ::L73::
          v9 = g260()
          v10 = g261()
          -- loop back to L222
          while true do
            -- loop back to L167
            v11 = arg7(arg6 .. arg5 .. arg4 .. arg3 .. arg2 .. t48 .. g262 .. u334 == k450 .. k2132 .. v9 .. k445 .. v10)
            -- loop back to L46
            t97 = {}
            -- loop back to L25
            while true do
              ::L104::
              if not (k1226) then goto L256 end
              -- loop back to L39
              if k753[false] then goto L161 end
              goto L116
              ::L116::
              t116 = {}
              t117 = {}
              v12 = g263[k2133](u1566)
              -- loop back to L161
              ::L124::
              if not v12 then goto L104 end
              t125 = {}
              goto L132
              ::L132::
              if not (u1567 == k607) then goto L104 end
            end
            goto L153
            v13 = u1567 == k607(u1568)
            -- loop back to L238
            t141 = {}
            v14 = k507(k417, k427)
            -- loop back to L79
          end
          ::L153::
          t153 = {}
          t154 = {}
          -- loop back to L104
          v15 = u1569()
          return
          ::L161::
          if (lad) then
            -- loop back to L181
          end
          if g264[k2134] then goto L279 end
          -- loop back to L265
          -- loop back to L60
        end
        v16 = k2135[k2121](k519)
        -- loop back to L141
        -- loop back to L256
        v17 = k585(u1570)
        u1571 = {}
        u1572 = v17
        -- loop back to L135
      end
      -- loop back to L22
      if g265[k399] then goto L28 end
      -- loop back to L232
      v18 = g266()
      v19 = g267()
      -- loop back to L7
    end
    t222 = {}
    t223 = {}
    -- loop back to L95
    -- loop back to L28
    t238 = {}
    if not (k2136 == k408) then goto L58 end
    t241 = {}
    -- loop back to L159
    ::L246::
    goto L251
    if k2101 then goto L124 end
    -- loop back to L18
  end
  ::L251::
  v20 = v18(k2101)
  u1573 = v20
  -- loop back to L13
  ::L256::
  g268 = false
  -- loop back to L111
  t265 = {}
  v21 = g269(k1892[nil])
  goto L279
  ::L279::
  -- loop back to L209
end

-- block 172: 28 instructions
local function block172(...)
  if not (u575) then
    goto L18
    if u1574 then goto L26 end
    goto L21
    ::L18::
    goto L22
    ::L21::
    -- loop back to L26
  end
  ::L22::
  v1 = k562(k493)
  k408[k434] = v1
  -- loop back to L14
  ::L26::
  v2 = u575(g2)
  k400[k487] = v2
  return
end

-- block 173: 26 instructions
local function block173(...)
  goto L17
  return
  ::L17::
  goto L22
  while true do
    ::L18::
    v1 = nil[k558](k405)
    v2 = call_frame(0, 1)
    return
    ::L22::
    if u547 then goto L18 end
    goto L26
    ::L26::
    -- loop back to L18
  end
end

-- block 174: 101 instructions
local function block174(...)
  v1 = k624(g4)
  if (v1 == k405) then
    goto L59
    goto L35
    goto L72
    return
    while true do
      return nil
      goto L25
      ::L25::
      t25 = closure(0)
      v2 = k497(t25)
      -- frame: collect the arguments pushed so far
      u1575 = {}
      u1576 = {}
      goto L37
      ::L35::
      if not (nil) then goto L70 end
      -- loop back to L21
    end
    ::L37::
    u1577 = {}
    t38 = {}
    t39 = {}
    u1578 = lad
    u1579 = nil
    u515 = true
    goto L97
    t45 = {}
    t46 = {}
    while true do
      goto L51
      ::L51::
      if k419 == k567 then goto L72 end
      goto L61
      ::L59::
      -- loop back to L99
      ::L61::
      t61 = {}
      return u480, t61
      ::L70::
      goto L79
      ::L72::
      return nil
      while true do
        -- loop back to L92
        ::L79::
        if not (u1580 == g270[k594] == k270) then goto L25 end
        -- loop back to L95
        v3 = k629(u1581)
        -- loop back to L74
      end
      v4 = k428(u1582)
      -- loop back to L50
    end
    while true do
      ::L92::
      if not (v4) then goto L51 end
      -- loop back to L90
      return nil
      ::L97::
      if not (u455) then goto L92 end
    end
    -- loop back to L84
  end
  if u455 then goto L35 end
  -- loop back to L13
  -- loop back to L70
end

-- block 175: 224 instructions
local function block175(...)
  t3 = {}
  t4 = {}
  goto L186
  while true do
    v1 = k2137(g271)
    -- loop back to L208
    while true do
      t16 = closure(2)
      u1583 = t16
      u1584 = {}
      t19 = closure(3)
      u1585 = t19
      -- loop back to L135
      goto L106
      goto L57
      -- loop back to L167
      ::L57::
      goto L74
      while true do
        u1586 = k2138
        u1587 = k473
        u1588 = k2139
        goto L97
        ::L74::
        -- loop back to L192
        while true do
          -- loop back to L173
          return
          while true do
            return k2130, k2140
            -- loop back to L203
            v2 = k2141(k2142, k55 .. k2143)
            -- loop back to L88
          end
          ::L97::
          u1589 = u1590
          u1591 = {}
          t99 = closure(0)
          u1592 = t99
          -- loop back to L211
          ::L106::
          u1559 = {}
          u533 = {}
          goto L113
          -- loop back to L86
        end
        ::L113::
        u1593 = {}
        u1594 = {}
        u1595 = {}
        u1596 = {}
        u1597 = k1409
        u1598 = k2144
        t119 = {}
        t120 = {}
        -- loop back to L58
      end
      t123 = closure(1)
      t124 = {}
      t125 = {}
      u1599 = t123
      u1600 = {}
      -- loop back to L16
    end
    while true do
      v3 = k1415[k2134][k2145]()
      v4 = call_frame(0, 0)
      -- loop back to L196
      t135 = {}
      -- loop back to L131
    end
    while true do
      u1601 = {}
      u1602 = k2146
      u1603 = {}
      -- loop back to L123
      t148 = {}
      -- loop back to L42
      -- append the frame results to false
      -- loop back to L143
    end
    -- loop back to L112
    -- loop back to L148
    t174 = {}
    t180 = {}
    -- loop back to L11
  end
  ::L186::
  goto L224
  t192 = {}
  t193 = {}
  -- loop back to L92
  u1604 = {}
  u1605 = k751
  -- loop back to L174
  -- loop back to L162
  -- loop back to L94
  t211 = {}
  -- loop back to L53
  ::L224::
  -- loop back to L29
end

-- block 176: 25 instructions
local function block176(...)
  v1 = g62(u330, u363)
  goto L21
  while true do
    return g271 % u446
    return
    v2 = lad(g61, v1)
    v3 = call_frame(0, 0)
    -- loop back to L14
  end
  ::L21::
  t21 = {}
  -- loop back to L16
end

-- block 177: 693 instructions
local function block177(...)
  goto L320
  while true do
    goto L399
    while true do
      ::L14::
      goto L142
      while true do
        u1606 = op_c(g164, u1607)
        u1608 = g272
        u1609 = lad
        u508 = k4
        t22 = {}
        t23 = {}
        goto L245
        while true do
          ::L29::
          -- loop back to L54
          t31 = {}
          t32 = {}
          k2147[lad] = g106 % g273
          -- fornum step on u1610
          if u1610 and u1610[3] > 0 and u1610[1] + u1610[3] <= u1610[2] then goto L29 end
        end
        goto L267
        u1611 = k2148
        -- fornum step on u1612
        if u1612 and u1612[3] > 0 and u1612[1] + u1612[3] <= u1612[2] then goto L406 end
        goto L239
        while true do
          v1 = k1892(k2124[k339 - k438], k2149)
          -- loop back to L104
          v2 = call_frame(0, 0)
          u1613 = {}
          u1614 = v2
          -- loop back to L544
          -- loop back to L43
        end
        t55 = {}
        t56 = {}
        while true do
          t58 = {}
          u1615 = {}
          u1616 = {}
          -- loop back to L421
          while true do
            u1617 = u1618
            goto L120
            while true do
              u1619 = t58 + u1620 % k2150
              -- loop back to L154
              v3 = u1610(op_c(k427, u627), u1621)
              -- loop back to L682
              while true do
                u1622 = {}
                u1623 = u1624
                -- loop back to L538
                v4 = v3(g274, lad, g275, u1625)
                -- loop back to L479
                t91 = {}
                t92 = {}
                v5 = u60(v4 % k439, t91 - t92 * k2151)
                -- loop back to L163
                -- loop back to L126
                -- loop back to L475
                v6 = g276[u60 - u1610](k2098, nil)
                v7 = call_frame(0, 0)
                -- loop back to L81
              end
              ::L120::
              u1626 = v7
              -- loop back to L304
              v8 = u1627(op_c(v5, u60[u1610 - k2152]), k2153)
              -- loop back to L681
              u1628 = g277
              -- loop back to L71
            end
            u1629 = u1630
            u1631 = u1632
            -- loop back to L665
            ::L142::
            u1633 = u1634 % k2154
            -- loop back to L673
            -- loop back to L658
            u1635 = v8 - u399 * k2155 % k2156
            -- loop back to L356
            while true do
              -- loop back to L31
              v9 = u1283 + u1636(k402, k2157)
              v10 = call_frame(0, 0)
              -- loop back to L662
              -- loop back to L458
              v11 = u1637(u627)
              -- loop back to L361
              -- fornum: u1638 = {u627, false, v10 .. #u1639 % k2158 .. k2159 .. v11}
              if not ((v10 .. #u1639 % k2158 .. k2159 .. v11 > 0 and u627 <= false) or (v10 .. #u1639 % k2158 .. k2159 .. v11 <= 0 and u627 >= false)) then goto L574 end
              -- loop back to L375
              -- fornum: u822 = {g278, k2160, -k2130}
              if not ((-k2130 > 0 and g278 <= k2160) or (-k2130 <= 0 and g278 >= k2160)) then goto L419 end
              -- loop back to L491
              u1640 = v1 % k2134
              -- loop back to L290
              v12 = arg1(u1641, u1630)
              v13 = g279(u1642)
              -- loop back to L504
              -- loop back to L644
              -- loop back to L161
            end
            return
            -- loop back to L77
            u1643 = g280 % u1644
            u1645 = u1646
            -- loop back to L65
          end
          goto L233
          u1647 = g281 % g282
          -- loop back to L503
          ::L233::
          v14 = u1648(u1649, k2161)
          -- loop back to L563
          u1650 = v14
          u1651 = u1652
          -- loop back to L498
          ::L239::
          u1653 = {}
          t240 = closure(0)
          u1654 = t240
          -- loop back to L617
          ::L245::
          u1655 = {}
          u1656 = {}
          u1657 = {}
          -- loop back to L524
          -- loop back to L589
          ::L267::
          -- loop back to L58
        end
        v15 = u1658(u1659)
        v16 = u1637(u295)
        v17 = u1637(u399)
        -- loop back to L512
        ::L282::
        -- loop back to L384
        -- loop back to L228
        v18 = k2162(u1660, k2163)
        -- loop back to L634
        -- loop back to L334
        u1661 = k2164[k2165] % k1262
        -- fornum step on u1207
        if u1207 and u1207[3] > 0 and u1207[1] + u1207[3] <= u1207[2] then goto L642 end
        -- loop back to L14
        -- loop back to L206
        t313 = {}
        t315 = {}
        -- loop back to L219
        ::L320::
        u1662 = {}
        u1663 = {}
        u1664 = {}
        u1665 = {}
        -- loop back to L15
      end
      u1666 = t313 + t315 % k2166
      goto L495
      v19 = u1641(k1263)
      u1667 = true .. v19
      -- loop back to L173
      while true do
        -- loop back to L97
        goto L444
        -- loop back to L37
        return u746 .. u822 .. k2167 .. k568 .. false + false[k2168] % k1276
        v20 = g283(u400, u47)
        -- loop back to L46
        while true do
          v21 = u1668(true[k571][g284], k616)
          -- loop back to L482
          ::L375::
          -- loop back to L559
          u1669 = u330[k408]
          u1670 = u330
          u1671 = lad
          -- loop back to L226
          t381 = {}
          t382 = {}
          u1672 = {}
          u1673 = t382
          -- loop back to L186
          v22 = k2073(u1674, k2169)
          -- loop back to L87
          t396 = {}
          ::L399::
          v23 = nil(t396, k1232)
          -- loop back to L612
          -- loop back to L151
          while true do
            ::L406::
            t406 = {}
            u1675 = {}
            u1676 = t406
            -- loop back to L181
            ::L419::
            -- fornum: u1612 = {nil, #u330, k1087}
            if not ((k1087 > 0 and nil <= #u330) or (k1087 <= 0 and nil >= #u330)) then goto L239 end
            -- loop back to L406
          end
          u1677 = {}
          u1678 = {}
          u1679 = {}
          u1680 = {}
          u1681 = {}
          u1682 = {}
          u1683 = nil
          u1684 = k2115
          u1685 = k606
          u1686 = k2170
          u1687 = k2171
          u1688 = k2172
          -- loop back to L235
          t440 = {}
          t441 = {}
          ::L444::
          v24 = u1638(k2173)
          u1689 = u1612 .. v24
          -- loop back to L173
          u1690 = {}
          u1691 = g285
          t451 = {}
          t453 = {}
          -- loop back to L194
          if (t453 == g286) then goto L282 end
          -- loop back to L301
          t460 = {}
          -- loop back to L368
        end
        v25 = u1692 - k2174(u1693, k2175)
        v26 = call_frame(0, 0)
        -- loop back to L448
        v27 = g287(t451[v26 - k590], k2176)
        -- loop back to L465
        v27[g288] = u1694
        -- fornum step on u1638
        if u1638 and u1638[3] > 0 and u1638[1] + u1638[3] <= u1638[2] then goto L375 end
        -- loop back to L574
        v28 = call_frame(0, 0)
        u1695 = {}
        u1696 = v28
        -- loop back to L254
        ::L491::
        -- loop back to L345
      end
      ::L495::
      -- loop back to L129
      -- fornum: u1207 = {lad + k607 % k627, k2177, k2178}
      if not ((k2178 > 0 and lad + k607 % k627 <= k2177) or (k2178 <= 0 and lad + k607 % k627 >= k2177)) then goto L14 end
    end
    goto L642
    -- loop back to L326
    v29 = u1610(u1697 + u1698, k2179)
    v30 = call_frame(0, 0)
    u1699 = {}
    u1700 = v30
    goto L543
    v31 = u1701(u1702)
    -- loop back to L176
    while true do
      v32 = u1703(v31)
      v33 = false(nil)
      -- loop back to L269
      u1704 = {}
      u1705 = u1706
      u1707 = v33
      u1708 = u1709
      -- loop back to L690
      v34 = u1710(false[u1610 - k2180], k462)
      -- loop back to L108
      ::L543::
      -- loop back to L312
      t544 = {}
      u1711 = {}
      -- loop back to L133
      goto L606
      v35 = g289(u1712, k2181)
      -- loop back to L390
      ::L574::
      -- fornum: u1610 = {k2182, k1357, k2183}
      if not ((k2183 > 0 and k2182 <= k1357) or (k2183 <= 0 and k2182 >= k1357)) then goto L267 end
      -- loop back to L29
      while true do
        v36 = v35(g290, k517)
        v37 = call_frame(0, 0)
        u1713 = {}
        u1714 = v37
        -- loop back to L217
        -- loop back to L211
        u1715 = {}
        u1716 = {}
        t592 = {}
        u1717 = {}
        u1718 = {}
        u1719 = t592
        -- loop back to L376
        ::L606::
        -- loop back to L405
        v38 = u60 + u1610 - k2184 * k1127(u1720, k563)
        -- loop back to L577
      end
      v39 = u1721(u1722)
      -- loop back to L514
    end
    t624 = {}
    u1723 = {}
    u1724 = false
    -- loop back to L352
    v40 = false(u1725, k824)
    -- loop back to L468
    ::L642::
    -- loop back to L293
    t644 = {}
    t647 = {}
    t650 = {}
    u1726 = {}
    u1727 = t650
    -- loop back to L10
  end
  v41 = v40(g291, lad, g292 + g293 + k2185 % t647 + k399)
  -- frame: collect the arguments pushed so far
  -- loop back to L590
  u1728 = true .. u480
  -- fornum step on u822
  if u822 and u822[3] > 0 and u822[1] + u822[3] <= u822[2] then goto L491 end
  -- loop back to L419
  u1729 = true
  u1730 = u1731
  -- loop back to L313
  t673 = {}
  -- loop back to L190
  -- loop back to L114
  t682 = {}
  v42 = u1610(k413, u47)
  t686 = {}
  -- loop back to L364
  u1732 = g294
  -- loop back to L626
end

-- block 178: 13 instructions
local function block178(...)
  v1 = k498[k408](k405, u1733)
  goto L13
  return
  ::L13::
  return
end

-- block 179: 15 instructions
local function block179(...)
  t5 = {}
  t6 = {}
  goto L12
  while true do
    return u330[k508]
    ::L12::
    t12 = closure(0)
    v1 = u330(arg1, k408, t12)
    -- loop back to L9
  end
  return
end

-- block 180: 18 instructions
local function block180(...)
  t1 = {}
  goto L14
  ::L14::
  v1 = k405(u1734, k404)
  goto L16
  ::L16::
  v2 = call_frame(0, 1)
  return
  return
end

-- block 181: 143 instructions
local function block181(...)
  goto L32
  while true do
    v1 = k2097 < #u672(u1735, k1366)
    -- loop back to L52
    -- loop back to L8
  end
  while true do
    v2 = call_frame(0, 0)
    u1736 = v2
    goto L78
    while true do
      v3 = arg1[k38](g120, k433)
      v4 = call_frame(0, 0)
      t24 = {}
      t25 = {}
      goto L29
      ::L29::
      u1737 = arg2 .. v4
      -- fornum step on u482
      if u482 and u482[3] > 0 and u482[1] + u482[3] <= u482[2] then goto L137 end
      goto L51
      ::L32::
      if (arg3) then
        -- loop back to L142
        while true do
          v5 = u197(u363 .. false)
          v6 = call_frame(0, 0)
          goto L45
          ::L45::
          v7 = g295(g29 .. v6)
          return
          ::L51::
          -- loop back to L41
        end
        v8 = call_frame(0, 0)
        u1738 = lad .. v8
        -- loop back to L118
        return
        v9 = g296(u1739, u1740)
        u1741 = {}
        u1742 = v9
        -- loop back to L90
        -- loop back to L123
      end
      ::L78::
      -- loop back to L74
      v10 = k580(u1743, k414 - k1239)
      u1744 = nil[k420] .. v10
      -- loop back to L121
      -- loop back to L17
      u1745 = {}
      u1746 = k587
      u1747 = lad
      -- fornum: u482 = {k450, k408, k585}
      if not ((k585 > 0 and k450 <= k408) or (k585 <= 0 and k450 >= k408)) then goto L51 end
      -- loop back to L137
      -- loop back to L22
    end
    -- loop back to L112
    u1748 = {}
    -- loop back to L93
    v11 = k579(k503)
    -- loop back to L80
    ::L137::
    -- loop back to L58
    v12 = g297(u1749)
    -- loop back to L18
  end
end

-- block 182: 57 instructions
local function block182(...)
  goto L54
  while true do
    -- loop back to L34
    u1750 = u325 .. k408 .. u1751
    -- loop back to L36
    u1752 = {}
    u1753 = k507 .. g67[k506]
    -- loop back to L28
    ::L19::
    if not (g1) then goto L36 end
    -- loop back to L10
  end
  while true do
    u1754 = arg1
    if not (u1755) then goto L19 end
    -- loop back to L57
    v1 = g298(u464)
    goto L42
    -- loop back to L13
    ::L36::
    return u461
    v2 = u1755(lad .. k487 .. u1756)
    -- loop back to L16
    ::L42::
    -- frame: collect the arguments pushed so far
    u1757 = {}
    u1758 = {}
    u1759 = arg4 .. arg3 .. arg2 .. v2
    -- loop back to L21
  end
  t47 = {}
  t48 = {}
  return
  ::L54::
  -- loop back to L37
  -- loop back to L19
end

-- block 183: 10 instructions
local function block183(...)
  goto L8
  return
  ::L8::
  v1 = g62(u520)
  v2 = call_frame(0, 1)
  return
end

-- block 184: 134 instructions
local function block184(...)
  v1 = g1(u465)
  goto L64
  while true do
    if not (g68) then goto L39 end
    -- loop back to L115
    while true do
      ::L10::
      u349 = nil
      -- loop back to L8
      return
      v1[k676] = k2186
      -- loop back to L42
      if (v1) then
        -- loop back to L63
        t19 = {}
        t20 = {}
      end
      if v1 then goto L10 end
    end
    -- loop back to L125
    while true do
      u1760 = {}
      u1761 = v1
      u1762 = arg1
      -- loop back to L17
      v2 = arg2(u1763)
      -- loop back to L111
      goto L56
      while true do
        ::L39::
        return nil
        u399[k38][k630] = u1507
        -- loop back to L49
        ::L44::
        -- loop back to L39
      end
      if not (v2 == k448 == u399[k38]) then goto L88 end
      -- loop back to L84
      t49 = {}
      -- loop back to L69
      k408[k423] = u1764
      -- loop back to L15
      ::L56::
      return k408
      v3 = k629(t49)
      -- frame: collect the arguments pushed so far
      u1765 = {}
      -- loop back to L24
    end
    -- loop back to L22
    ::L64::
    u1766 = {}
    u1767 = u482
    goto L94
    arg3[k2187] = k577
    arg6[arg5] = arg4
    goto L72
    ::L72::
    v4 = arg9(arg8, arg7)
    -- frame: collect the arguments pushed so far
    u1768 = {}
    u1769 = {}
    goto L97
    -- loop back to L44
    t84 = closure(0)
    -- loop back to L57
    ::L88::
    if not (u1770) then
      -- loop back to L129
      ::L94::
      v5 = u1770(u1771)
      -- loop back to L46
      ::L97::
      u1772 = k534
      u1773 = v5
      if not (u1774) then goto L111 end
      -- loop back to L121
      t105 = {}
      t106 = {}
    end
    v6 = k598(u1774)
    u1775 = v6
    -- loop back to L8
  end
  ::L111::
  if not (t84) then goto L44 end
  goto L133
  t115 = {}
  -- loop back to L54
  -- loop back to L29
  v7 = k422(u1776)
  -- loop back to L10
  -- loop back to L108
  ::L133::
  if u1777[k339] then goto L56 end
  -- loop back to L37
end

-- block 185: 20 instructions
local function block185(...)
  goto L10
  return
  ::L10::
  v1 = k559[k408](k559, k404)
  v2 = v1[k506](v1, g299)
  return
end

-- block 186: 99 instructions
local function block186(...)
  t1 = closure(0)
  u586 = {}
  u2 = t1
  t5 = closure(1)
  t6 = {}
  t7 = {}
  v1 = k2134(t5)
  t11 = {}
  goto L17
  ::L17::
  t17 = {}
  goto L58
  while true do
    t24 = {}
    t25 = {}
    return
    t32 = closure(9)
    g300[k527][k404] = t32
    t35 = closure(10)
    g300[k527][k532] = t35
    goto L48
    t38 = closure(4)
    k2188[g300[k527]] = t38
    -- loop back to L95
    t44 = {}
    t45 = {}
    ::L48::
    t48 = closure(11)
    k517[k581] = t48
    t51 = closure(12)
    k517[k533] = t51
    v2 = g301(t17, k2188, k517)
    -- loop back to L24
  end
  ::L58::
  g158[g302] = v2
  g158[k599] = g303[k598]
  goto L74
  while true do
    k416[true] = nil
    t72 = closure(7)
    goto L86
    ::L74::
    t74 = closure(2)
    k2156[t72] = t74
    t77 = {}
    t79 = closure(3)
    t80 = {}
    t81 = {}
    t79[t80] = t81
    -- loop back to L38
    ::L86::
    k412[t79] = k408
    t88 = closure(8)
    k412[k570] = t88
    -- loop back to L32
    t95 = closure(5)
    k2156[k412] = t95
    t98 = closure(6)
    -- loop back to L70
  end
end

-- block 187: 9 instructions
local function block187(...)
  v1 = k408(k493, k487)
  t6 = {}
  t7 = {}
  return
end

-- block 188: 65 instructions
local function block188(...)
  t2 = {}
  goto L35
  while true do
    t2[k584] = g64
    goto L47
    g1[g22] = t2
    -- loop back to L63
    g1[k412] = g304
    g1[k415] = g305
    goto L23
    ::L23::
    g1[k428] = g107
    g1[k943] = g306
    g1[k586] = g307
    -- loop back to L53
    ::L35::
    g308[k488] = k270
    t37 = {}
    g308[k578] = t37
    g308[k499] = g309
    -- loop back to L7
  end
  ::L47::
  g308[k599] = g310
  -- loop back to L13
  g308[k408] = g193
  -- loop back to L9
  t61 = {}
  true[nil] = g311
  g308[k522] = true
  return
end

-- block 189: 8 instructions
local function block189(...)
  v1 = g4[k408](u552)
  return
  return
end

-- block 190: 8 instructions
local function block190(...)
  goto L7
  return
  ::L7::
  v1 = g4[k408]()
  return
end

-- block 191: 12 instructions
local function block191(...)
  goto L10
  ::L10::
  v1 = g14[k408]()
  return
  return
end

-- block 192: 12 instructions
local function block192(...)
  goto L10
  t7 = {}
  t8 = {}
  ::L10::
  v1 = t7(t8)
  return
  return
end

-- block 193: 9 instructions
local function block193(...)
  goto L7
  ::L7::
  v1 = g4[k408](u1733)
  return
  return
end

-- block 194: 1 instructions
local function block194(...)
  return
end

-- block 195: 10 instructions
local function block195(...)
  v1 = g4[k408]()
  return
  return
end

-- block 196: 11 instructions
local function block196(...)
  goto L10
  return
  ::L10::
  v1 = g61[k408]()
  return
end

-- block 197: 12 instructions
local function block197(...)
  v1 = g4[k408](u575)
  goto L11
  ::L11::
  return
  return
end

-- block 198: 9 instructions
local function block198(...)
  v1 = g4[k408](u552, u1511)
  return
  return
end

-- block 199: 1 instructions
local function block199(...)
  return
end

-- block 200: 70 instructions
local function block200(...)
  if not (u465) then
    goto L10
    return
    ::L10::
    goto L30
    v1 = g1(u465, k492)
    -- loop back to L62
    while true do
      -- loop back to L44
      if (u1778 == k586) then goto L57 end
      -- loop back to L24
    end
  end
  ::L30::
  v2 = g119[k408](u1778 ~= k586)
  u544 = v2
  -- loop back to L11
  v3 = true(nil)
  goto L57
  while true do
    t46 = closure(0)
    v4 = v3(t46)
    -- loop back to L28
    while true do
      goto L59
      ::L57::
      if not false then
        -- loop back to L56
      end
    end
    ::L59::
    g312 = false
    return g313
    v5 = u330()
    -- loop back to L46
  end
end

-- block 201: 14 instructions
local function block201(...)
  t1 = {}
  t2 = {}
  if (k408) then
    -- loop back to L11
  end
  while true do
    return
    v1 = k463(k490, g18)
    goto L14
    ::L14::
    -- loop back to L7
  end
end

-- block 202: 29 instructions
local function block202(...)
  t3 = closure(0)
  goto L25
  while true do
    u1779 = t3
    u519 = k408
    if (u520) then
      goto L12
      ::L12::
      goto L23
      while true do
        ::L13::
        return u363
        t18 = {}
        t19 = {}
        -- loop back to L13
      end
      return
    end
    ::L23::
    if k493 then goto L13 end
    -- loop back to L18
    ::L25::
    v1 = false(k493)
    -- frame: collect the arguments pushed so far
    u328 = {}
    u470 = {}
    -- loop back to L5
  end
end

-- block 203: 32 instructions
local function block203(...)
  if (k586) then
    -- loop back to L25
    while true do
      ::L4::
      if k586 then goto L22 end
      -- loop back to L12
      ::L6::
      if not (k586) then goto L4 end
    end
    -- loop back to L20
  end
  while true do
    if not (k586) then goto L6 end
    goto L31
    goto L22
    return
    v1 = k408(k422)
    -- loop back to L4
    ::L22::
    return v1
    -- loop back to L8
  end
  ::L31::
  v2 = nil(k527)
  -- loop back to L6
end

-- block 204: 88 instructions
local function block204(...)
  goto L54
  while true do
    return u642
    -- loop back to L86
    while true do
      ::L13::
      t13 = closure(0)
      v1 = k515(t13)
      -- frame: collect the arguments pushed so far
      u1780 = {}
      u1781 = {}
      goto L23
      t19 = {}
      ::L22::
      return u1782
      ::L23::
      u1783 = lad
      u1784 = arg1
      -- loop back to L56
      if not (u1785 == k493) then goto L13 end
    end
    t30 = {}
    t31 = {}
    -- loop back to L6
  end
  while true do
    goto L44
    while true do
      return u1786
      ::L40::
      if not (k408 .. u1787) then goto L22 end
      -- loop back to L39
    end
    return
    ::L44::
    u1788 = {}
    u1789 = arg2 .. g1[k519][k487]
    -- loop back to L29
    while true do
      ::L48::
      if not (u653) then goto L40 end
      goto L53
      ::L53::
      -- loop back to L10
      ::L54::
      if u197 then goto L69 end
      -- loop back to L68
      if not (u197) then goto L48 end
    end
    goto L61
    ::L61::
    -- loop back to L74
    goto L69
    ::L69::
    u1790 = {}
    u660 = k427
    -- loop back to L37
  end
  -- loop back to L22
  v2 = k580(g314)
  -- loop back to L48
  v3 = u197(v2 == k442, k512)
  -- loop back to L40
  -- loop back to L13
end

-- block 205: 29 instructions
local function block205(...)
  goto L17
  while true do
    v1 = g315()
    goto L13
    ::L13::
    goto L25
    ::L17::
    goto L19
    ::L19::
    v2 = g181()
    -- loop back to L6
  end
  ::L25::
  v3 = k404(v2 .. k408)
  return
  t27 = {}
  return
end

-- block 206: 490 instructions
local function block206(...)
  if not (u672) then
    goto L431
    while true do
      -- loop back to L446
      while true do
        -- loop back to L405
        if k2189[k1230] then goto L229 end
        -- loop back to L304
        ::L14::
        v1 = k2190(k2189[k1230])
        u1791 = {}
        u1608 = v1
        -- loop back to L150
        v2 = g316(u1792)
        u1793 = {}
        -- loop back to L191
        t28 = {}
        t29 = {}
        -- loop back to L412
        u1794 = arg3 .. arg2 .. arg1 .. u672 .. k420 .. v2
        v3 = g317(u1795)
        -- loop back to L151
        while true do
          if not (v3) then goto L69 end
          -- loop back to L142
          v4 = g318(g319, g320)
          -- loop back to L135
          -- loop back to L360
          ::L69::
          t69 = {}
          v5 = k2191[k2192](k598)
          -- loop back to L391
          u1796 = k2193
          -- loop back to L381
          if not (k2194) then goto L300 end
          -- loop back to L285
          u1797 = {}
          u1798 = k2194
          v6 = g321(u1799)
          -- loop back to L43
        end
        -- loop back to L483
        v7 = u480(g322, u1800)
        g323 = true
        -- loop back to L327
        t104 = {}
        t105 = {}
        v8 = g324()
        -- loop back to L478
        v9 = g325()
        -- loop back to L294
        ::L131::
        v10 = true(nil .. v8 .. k592 .. g326 .. nil .. k1944 .. v9)
        u1801 = {}
        u1802 = v10
        -- loop back to L212
        if k1401 then goto L405 end
        -- loop back to L10
      end
      while true do
        u1803 = k2195
        goto L175
        v11 = u1804()
        return
        -- loop back to L12
        u1805 = {}
        u1806 = false
        v12 = g327(u1807)
        -- loop back to L81
        v13 = nil(v12, k613)
        -- loop back to L369
        ::L163::
        k2196[false] = v13
        -- loop back to L92
        -- loop back to L131
        ::L175::
        v14 = g328(g329, u1808)
        -- loop back to L319
        t178 = {}
        t179 = {}
        goto L190
        ::L190::
        -- loop back to L454
        u1809 = u363 .. k1401 .. lad .. k943 .. u1810 .. g330 .. k38 .. k1419 .. v14
        t192 = {}
        t194 = {}
        goto L249
        t198 = {}
        t199 = {}
        while true do
          v15 = u491()
          t203 = {}
          -- loop back to L330
          -- loop back to L267
          -- loop back to L14
          return
          ::L219::
          v16 = u1811[k2197](k2155)
          u1812 = {}
          u1813 = v16
          -- loop back to L291
          ::L225::
          if not (u1814) then
            -- loop back to L445
            ::L229::
            v17 = u1814false
            u1815 = {}
            u1816 = v17
            -- loop back to L399
          end
          -- loop back to L201
        end
        ::L249::
        v18 = u1817(g331[k1490])
        if not (v18 == k2099) then goto L282 end
        -- loop back to L403
        -- loop back to L219
        if not (u1818[k2198]) then goto L357 end
        -- loop back to L470
        -- loop back to L69
        v19 = g332()
        -- loop back to L419
        if v19 then goto L14 end
        -- loop back to L215
        if not (k2199[v19]) then goto L476 end
        -- loop back to L138
      end
      v20 = g222()
      t275 = {}
      t276 = {}
      -- loop back to L121
      ::L282::
      -- loop back to L383
      goto L300
      if true[k2151] then goto L131 end
      -- loop back to L171
      t294 = {}
      t295 = {}
      -- loop back to L28
      ::L300::
      if t275 .. t276 .. k2122[k1383] .. true[k2151] then goto L163 end
      -- loop back to L435
      -- loop back to L229
      v21 = v20(k419)
      u1819 = {}
      u1820 = v21
      -- loop back to L20
      goto L357
      g333 = true
      v22 = g334()
      goto L337
      v23 = g335()
      goto L367
      v24 = k422(k512, true, true, v22)
      u1821 = v24
      if u1822 then goto L175 end
      -- loop back to L64
      ::L337::
      t337 = {}
      t338 = {}
      v25 = g336()
      v26 = g337()
      -- loop back to L113
      t352 = {}
      ::L357::
      if not (u1823[k2200]) then goto L369 end
      -- loop back to L56
      v27 = v26(k621)
      -- loop back to L7
    end
    ::L367::
    goto L438
    ::L369::
    u1824 = {}
    u1825 = nil
    t373 = {}
    -- loop back to L270
    -- loop back to L79
    v28 = u1826[k2201](k2202)
    -- loop back to L160
    t388 = {}
    t391 = {}
    v29 = k2203(k364, k424)
    -- loop back to L218
    u1827 = {}
    -- loop back to L75
    v30 = u1828()
    return
    ::L405::
    v31 = k562 .. v28 .. k2204(lad)
    u1829 = {}
    u1830 = v31
    -- loop back to L95
    u1831 = {}
    u1832 = g338
    -- loop back to L305
    v32 = g339()
    -- loop back to L274
    -- loop back to L282
    u1833[k2205] = v32
    return g340
    -- loop back to L225
    ::L431::
    t431 = {}
    goto L460
    -- loop back to L163
    ::L438::
    t438 = {}
    v33 = g341()
    -- loop back to L265
    -- loop back to L248
    v34 = k2206(t438, g342)
    -- loop back to L175
    u1834 = {}
    -- loop back to L38
    -- loop back to L186
  end
  ::L460::
  u1835 = u1836 .. k2207 .. g22 .. g343 .. t431 .. false .. u1837
  if u1838[k453] then goto L219 end
  -- loop back to L256
  -- loop back to L422
  ::L476::
  if not (u1839[k2208]) then goto L225 end
  -- loop back to L429
  v35 = u1839[k2208]()
  v36 = g344()
  -- loop back to L459
  v37 = v35(k616, v36)
  v38 = g345()
  -- loop back to L260
end
