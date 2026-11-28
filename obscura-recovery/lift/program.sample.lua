-- Intermediate listing, lifted with wYnFuscate Deobfuscator (static).
-- One function per decoded block. Statement order, and the operation each
-- statement performs, come from the handler bodies; *which stack slot feeds
-- which operand* is only exact for single-effect handlers, so treat this as
-- an IL listing, not as runnable Lua.
--
-- named objects: 2252 constants (k1...), 1853 upvalues (u1...), 345 globals (g1...).
-- names are assigned in order of first use, so k1 is the first constant the code touches.
-- constants: k1=3259, k2=4984, k3=1966, k4=412, k5=522, k6=2938, k7=3673, k8=3403, k9=136, k10=7309, k11=355, k12=5613, ... (+2240)
-- upvalues: u1=5914389, u2=10337519, u3=6324216, u4=13348851, u5=16469984, u6=4108002, u7=14638882, u8=14383232, u9=374593, u10=6073340, u11=10255637, u12=8482464, ... (+1841)
-- globals: g1=1725969, g2=3118136, g3=15593993, g4=1786498, g5=11292637, g6=15715051, g7=16259812, g8=11502308, g9=5367896, g10=11410609, g11=8978769, g12=2936549, ... (+333)
--

-- block 0: 2693 instructions
local function block0(...)
  u1 = {}
  u2 = closure(0)
  goto L2657
  while true do
    u3 = {}
    u4 = true
    u5 = {}
    -- loop back to L1143
    k1[closure(53)] = true
    ?[k2] = true
    -- loop back to L2066
    while true do
      ?[?] = ?
      -- loop back to L595
      -- loop back to L1936
      k3[k4] = k5
      -- loop back to L1463
      -- loop back to L1655
      if true then goto L871 end
      -- loop back to L1065
      v1 = u6()
      goto L124
      u7 = {}
      u8 = v1
      v2 = k6(u9)
      -- loop back to L1722
      v3 = k7[k8](k9)
      if (v3 == k10) then goto L1655 end
      -- loop back to L1477
      -- loop back to L516
      k11[k12] = closure(4)
      -- loop back to L1656
      if k13 then goto L2567 end
      -- loop back to L1261
      v4 = u10()
      -- loop back to L937
      -- loop back to L869
      -- loop back to L2164
      v5 = k14(closure(41))
      -- loop back to L1985
      v4[k15[k16]] = v5
      -- loop back to L2385
      k17[closure(3)] = true
      -- loop back to L1340
      -- loop back to L2669
      u11 = {}
      -- loop back to L1029
      goto L263
      v6 = u12()
      -- loop back to L2628
      -- loop back to L2551
      while true do
        -- loop back to L2108
        u13 = {}
        u14 = k18
        k19[true] = false
        -- loop back to L1300
        u15 = {}
        u16 = false
        -- loop back to L2592
        v7 = nil()
        -- loop back to L1451
        if u17 then goto L1533 end
        -- loop back to L1875
        v8 = {}(k20, u17)
        v9 = call_frame(0, 0)
        u18 = {}
        -- loop back to L1906
        while true do
          -- loop back to L625
          {}[k21] = true
          {}[k22] = true
          -- loop back to L724
          if k23 then goto L577 end
          -- loop back to L1039
          v10 = k24[k25](k24, k26)
          u19 = {}
          u20 = v10
          u21 = {}
          u22 = false[false]
          if not (k27) then goto L1641 end
          -- loop back to L2233
          k27[k28] = true
          -- loop back to L2220
          if not (k29) then goto L1103 end
          -- loop back to L1495
          k30[k23] = u23
          k31[k32] = true
          -- loop back to L1049
          -- loop back to L1266
          v11 = k33(u24)
          if v11 then goto L820 end
          -- loop back to L2240
          -- loop back to L167
        end
        v12 = nil(k34[k35], k36)
        -- loop back to L1136
        k37[k38] = k39
        nil[k40] = true
        -- loop back to L2577
        u25 = {}
        u26 = k41
        -- loop back to L1733
        if not (u27) then goto L1768 end
        -- loop back to L128
      end
      u28 = {}
      u29 = true
      u30 = {}
      -- loop back to L440
      v13 = u31(u27)
      u32 = {}
      u33 = v13
      -- loop back to L400
      v14 = v11(k42)
      -- loop back to L2308
      if not (k43) then goto L2312 end
      -- loop back to L1156
      -- loop back to L612
      if not ({}) then goto L2079 end
      -- loop back to L1483
      v15 = k44(k45)
      v16 = call_frame(0, 1)
      -- frame: collect the arguments pushed so far
      -- loop back to L1917
      u34 = v16
      u35 = v14
      -- loop back to L1976
      if closure(23) ~= nil then goto L1724 end
      -- loop back to L1905
      v17 = closure(23) ~= nil(closure(20))
      -- loop back to L1352
      k46[v17] = true
      -- loop back to L21
    end
    u36 = true
    goto L329
    k47[true] = true
    u37[k48] = true
    -- loop back to L1550
    while true do
      if false then goto L129 end
      -- loop back to L557
      false[false] = closure(56)
      u38[k49] = closure(57)
      -- loop back to L1255
      -- loop back to L2504
      if not (k50) then goto L589 end
      -- loop back to L2274
      k51[k52] = closure(67)
      u39[k53] = closure(68)
      -- loop back to L2472
      v18 = k54()
      -- loop back to L323
    end
    k55[true] = v18
    -- loop back to L728
    v19 = k56(u40, k57)
    -- loop back to L1761
    -- loop back to L1183
    while true do
      v20 = u41()
      -- loop back to L863
      k58[k59] = true
      -- loop back to L98
      -- loop back to L467
      k60[k61] = true
      -- loop back to L1736
      u42 = {}
      u43 = {}
      -- loop back to L285
      u44 = false
      if u45 then goto L2101 end
      -- loop back to L382
    end
    -- loop back to L1861
    v21 = u46(k62)
    v22 = call_frame(0, 1)
    v23 = call_frame(0, 0)
    -- loop back to L1377
    v22[v23] = true
    k63[k64] = true
    u47[k65] = true
    k66[k67] = true
    -- loop back to L300
    u48 = closure(44)
    -- loop back to L1592
    while true do
      k68[k69] = true
      -- loop back to L2519
      -- loop back to L2156
      -- loop back to L1170
      -- loop back to L960
      if not (k70) then goto L2628 end
      -- loop back to L118
      closure(22)[{}] = lad
      -- loop back to L1280
      v24 = u49(k71, true, lad, u50, u51, k72, u52[k73], u52, u53, k74, k75, k76, k77, k78)
      u54 = {}
      -- loop back to L1668
      -- loop back to L278
      -- loop back to L2059
      v25 = k79(closure(24))
      -- loop back to L1817
      {}[k80] = true
      -- loop back to L449
    end
    goto L550
    -- loop back to L1001
    v26 = k81(k82, k83)
    v27 = call_frame(0, 0)
    -- loop back to L1768
    k84[k85] = v27
    k86[k87] = true
    -- loop back to L2007
    true[u55] = k88
    v25[k89] = true
    -- loop back to L979
    -- loop back to L251
    -- loop back to L255
    v28 = u56()
    -- loop back to L2346
    if not (k90) then goto L1517 end
    -- loop back to L852
    v29 = u57(k91, u58, u59, k92, k93, closure(43), k94[k95], k96, k97, k98)
    u60 = {}
    u61 = v29
    -- loop back to L1584
    -- loop back to L129
    -- loop back to L2488
    k99[k100] = true
    -- loop back to L623
    u62 = k101
    u63 = {}
    u64 = closure(52)
    -- loop back to L7
  end
  while true do
    u65 = {}
    u66 = k102
    if (k103) then
      -- loop back to L1689
      -- loop back to L2648
      -- loop back to L2411
      if k104 then goto L2456 end
      -- loop back to L2326
      u67[u67[k105]] = k104
      k103[k106] = true
      -- loop back to L2088
      -- loop back to L565
      v30 = k107(closure(13))
      -- loop back to L1947
      v31 = k108(k109, v30)
      if not (v31) then goto L46 end
      -- loop back to L2359
      v32 = u68()
      goto L850
      v31[k110] = k111
      -- loop back to L1317
      v33 = nil(k112, v24, u69, k113, k114, u70, k115, k116)
      u71 = {}
      u72 = v33
      -- loop back to L1154
      v34 = u73({}, u74)
      -- loop back to L52
      -- loop back to L158
      goto L757
      while true do
        u75 = k117
        u76 = {}
        u77 = closure(33)
        u78 = {}
        u79 = closure(34)
        -- loop back to L216
        v35 = u80()
        -- loop back to L62
        {}[v34][k118] = u81
        u82 = k119
        u83 = k120
        -- loop back to L2245
        v36 = k121(v9, k122[k123], k124, k125, true, u84, k126, u85, k127, k128, k129)
        -- loop back to L2449
        u86 = {}
        u87 = closure(1)
        -- loop back to L93
        while true do
          if not (closure(2)) then goto L2536 end
          -- loop back to L2180
          v37 = {}(k130, k131)
          if not (v37) then goto L177 end
          -- loop back to L1369
          v38 = v37(closure(11))
          u88 = {}
          -- loop back to L2674
          if not (v38) then goto L465 end
          -- loop back to L1743
          -- loop back to L2405
          u39[k132] = true
          -- loop back to L1286
          {}[k133] = true
          lad[k134] = true
          v38[k135] = true
          k136[k137] = true
          k138[k139] = true
          -- loop back to L519
          -- loop back to L689
        end
        v39 = k140(u89)
        -- loop back to L1850
        u90 = {}
        u91 = v39 == k141
        -- loop back to L2247
        -- loop back to L1527
        k142[k143] = true
        u92 = {}
        -- loop back to L643
      end
      u93 = {}
      u94 = nil
      u95 = {}
      u96 = k144 .. k145
      -- loop back to L540
      if (k146 == true) then goto L937 end
      -- loop back to L80
      -- loop back to L418
      u97 = {}
      u98 = closure(5)
      -- loop back to L2597
      -- loop back to L2559
      false[k147] = u99[k148]
      -- loop back to L2213
      u100 = {}
      u101 = k149
      -- loop back to L2643
      v40 = u102()
      goto L828
      if not (u103) then goto L1832 end
      -- loop back to L2300
      u104 = {}
      u105 = u106[k150]
      -- loop back to L2094
      -- loop back to L492
      -- loop back to L1122
      k151[k152] = true
      -- loop back to L169
      -- loop back to L986
      v41 = u107()
      -- loop back to L1517
      u108 = {}
      u109 = true
      -- loop back to L2684
      -- loop back to L2101
      k153[u110] = true
      -- loop back to L2363
      if (true == k154) then goto L1404 end
      -- loop back to L2434
      u111 = {}
      u112 = nil[k155]
      if not (nil) then goto L177 end
      -- loop back to L702
    end
    if nil then goto L1178 end
    -- loop back to L2305
    v42 = u113()
    -- loop back to L515
    -- loop back to L670
    k156[k157] = true
    -- loop back to L502
    u114 = {}
    u115 = {}
    u116 = k158
    u117 = k159
    -- loop back to L2517
    goto L1016
    v43 = u118()
    -- loop back to L825
    u119 = closure(48)
    u120 = {}
    u121 = closure(49)
    u122 = {}
    -- loop back to L1397
    v44 = u123()
    -- loop back to L87
    if (u124[k160] == u125) then goto L2346 end
    -- loop back to L542
    -- loop back to L1361
    v45 = k161(k162, k163, k164, true)
    -- loop back to L2456
    v46 = k165[v45](closure(32))
    -- loop back to L2015
    -- loop back to L1099
    v47 = k166(k167)
    if not (u50) then goto L689 end
    -- loop back to L749
    v47[u50] = true
    k168[k169] = true
    -- loop back to L1728
    v44[k170] = true
    -- loop back to L427
    closure(50)[k171] = true
    -- loop back to L1232
    -- loop back to L1955
    k172[k173] = {}
    k174 * true[k175] = true
    -- loop back to L1886
    v48 = {}(closure(9))
    -- loop back to L1522
    k176[v43] = k177
    u46[k178] = true
    goto L1042
    v49 = {}(u126)
    -- loop back to L1808
    v50 = k179(k180, k181)
    v51 = call_frame(0, 0)
    -- loop back to L177
    not u127[u52] = v51
    u128[k182] = closure(70)
    -- loop back to L720
    u129 = true
    -- loop back to L1076
    -- loop back to L577
  end
  k183[k184] = true
  goto L1932
  while true do
    v52 = k185()
    goto L1921
    u130 = {}
    u131 = v52
    u132 = {}
    u133 = closure(6)
    goto L1528
    k186[k187] = true
    goto L1662
    -- loop back to L871
    u134 = nil
    u135 = k188[k189]
    -- loop back to L911
    if (lad) then
      goto L1754
      return
      -- loop back to L105
      while true do
        if (u136 == k190) then goto L2599 end
        -- loop back to L1872
        k191[u136 ~= k190] = false
        k192[k193] = false
        -- loop back to L568
        v53 = {}(lad, true, true, k194, k195, k196, {}, k197, k198, k199, k200, k201, k202)
        u137 = {}
        u138 = v53
        -- loop back to L605
        -- loop back to L1962
        v54 = call_frame(0, 0)
        u139 = {}
        u140 = v54
        -- loop back to L1501
        while true do
          -- loop back to L2257
          u141 = k203
          u142 = {}
          -- loop back to L2484
          -- loop back to L889
          u143 = true
          -- loop back to L2312
          v55 = u144()
          -- loop back to L2217
          -- loop back to L1434
          v56 = k204(k205)
          -- loop back to L406
          -- loop back to L233
          u145 = {}
          u146 = k206
          if k207 then goto L757 end
          -- loop back to L642
          u147 = {}
          u148 = k207
          if not (k208) then goto L46 end
          -- loop back to L1859
          u149 = {}
          u150 = k208
          -- loop back to L2048
          v57 = k209(closure(45))
          -- loop back to L1409
          lad[k210] = true
          k211[k212] = true
          u67[k213] = true
          u67[k214] = true
          -- loop back to L2473
          u151 = true
          -- loop back to L347
          v58 = k215(closure(16))
          -- loop back to L812
          u152[k216] = v58
          -- loop back to L205
          while true do
            v59 = k217(closure(18))
            -- loop back to L140
            u153 = v59
            -- loop back to L74
            if not ({}) then goto L1242 end
          end
          -- loop back to L2292
          k218[{}] = closure(58)
          -- loop back to L659
          v60 = u154()
          -- loop back to L2543
          v61 = k219(closure(59))
          v62 = call_frame(0, 0)
          if not (k220 < v62) then goto L612 end
          -- loop back to L2390
          -- loop back to L2393
          v63 = k221(true, op_c(u155, k222[k223]), u156)
          -- loop back to L2422
          k224[u157] = nil
          false[k225] = true
          -- loop back to L2398
          if not (k226) then goto L1989 end
          -- loop back to L1429
          false[false] = true
          -- loop back to L390
          u158 = {}
          u159 = k227
          u160 = k228
          -- loop back to L961
          v64 = u161()
          -- loop back to L1142
        end
        v65 = closure(10)(v64)
        return
        {}[k229] = true
        -- loop back to L989
        k230[k231] = true
        k232[k233] = k234
        k235[false] = false
        -- loop back to L1595
        k236[k237] = true
        k238[k239] = true
        -- loop back to L2283
        while true do
          v66 = closure(21)false
          -- loop back to L460
          v67 = k240(closure(40))
          -- loop back to L91
          v68 = closure(54)(k241, k242, k243, k244, k245, {}, k246, v66, v67, k247)
          u162 = {}
          -- loop back to L2678
          -- loop back to L1020
          if not (k248) then goto L1352 end
        end
        -- loop back to L2635
        -- loop back to L1177
        lad[k249] = nil
        u163[k250] = u164
        u39[k251] = k252
        -- loop back to L2614
        v69 = u165()
        -- loop back to L2351
        u166 = v69
        u167 = {}
        -- loop back to L572
        -- loop back to L1190
        if not (u168) then goto L2070 end
        -- loop back to L1162
        -- frame: collect the arguments pushed so far
        u169 = {}
        u170 = {}
        u171 = u172[k253]
        u173 = closure(51)
        -- loop back to L1774
        -- loop back to L1103
      end
      -- loop back to L2030
      v70 = u174()
      -- loop back to L2124
      v71 = u175()
      -- loop back to L1989
      v72 = k254(true, v71)
      v73 = call_frame(0, 0)
      -- loop back to L46
      v74 = k255(closure(29))
      -- loop back to L2513
      while true do
        u176 = {}
        u177 = u178[k256]
        -- loop back to L2336
        -- loop back to L1370
        true[true] = u179[{}]
        -- loop back to L524
        while true do
          v75 = u180(k257, false, nil, k258, k259, v73, v74, k260, k261, true)
          u181 = {}
          u182 = v75
          -- loop back to L514
          while true do
            -- loop back to L1848
            v76 = u183()
            -- loop back to L45
            v77 = u184()
            -- loop back to L2079
            k262[k263] = {}
            goto L1598
            v78 = u185()
            -- loop back to L1417
            if not (u51 == nil) then goto L492 end
            -- loop back to L817
            u186 = {}
            u187 = closure(46)
            u188 = {}
            -- loop back to L2651
            v79 = k264(closure(8))
            -- frame: collect the arguments pushed so far
            -- loop back to L898
            u189 = {}
            -- loop back to L1303
            -- loop back to L943
            u190 = {}
            u191 = closure(7)
            goto L1615
            v80 = k265(u192)
            u193 = {}
            u194 = v80
            u195 = {}
            u196 = nil
            -- loop back to L1201
            -- loop back to L1713
            k266[k267] = k268
            k269[k270] = true
            -- loop back to L1879
            v81 = k271(closure(12))
            -- loop back to L1765
            v82 = k272(closure(42))
            -- loop back to L2145
            v83 = k273(k274, k275, k276, true, nil, k277, k278, k279, k280, k281, k282, k283)
            u197 = {}
            u198 = v83
            -- loop back to L227
            if k284 then goto L156 end
            -- loop back to L2281
            v82[k284] = false
            -- loop back to L1112
            lad[{}] = k285
            k286[k287] = true
            -- loop back to L1209
            v84 = k288false
            if (k289 == v84) then goto L124 end
            -- loop back to L49
            v85 = u199false
            if v85 then goto L545 end
            -- loop back to L1801
            u200 = v85
            if k290 then goto L251 end
            -- loop back to L535
            u201 = {}
            u202 = k290
            u203 = {}
            -- loop back to L2036
            v86 = nil()
            -- loop back to L495
            if not (u204) then goto L850 end
            -- loop back to L618
            if closure(39) then goto L2411 end
            -- loop back to L592
            u205 = {}
            u206 = nil
            -- loop back to L2113
            -- loop back to L2458
            v87 = k291(closure(37), k292 <= u207)
            u208 = {}
            u209 = v87
            -- loop back to L796
            true[k293] = true
            -- loop back to L1323
            u210 = nil
            -- loop back to L2268
            u211 = {}
            u212 = k294[k295]
            -- loop back to L807
            v88 = k296(k297, k298)
            if not (v88) then goto L878 end
            -- loop back to L1475
          end
          v89 = k299(u213, k300)
          -- loop back to L293
          u214 = {}
          u215 = closure(31)
          -- loop back to L950
          -- loop back to L1467
        end
        v90 = k301(k302, k303, k304, true)
        -- loop back to L593
        if ({} == k305) then goto L2257 end
        -- loop back to L1314
        if not ({}) then goto L1001 end
        -- loop back to L881
        v90[k306] = true
        -- loop back to L896
        if k307 then goto L1451 end
      end
      -- loop back to L150
      v89[nil] = true
      -- loop back to L975
      -- loop back to L465
      goto L1919
      true[true] = u216 ~= k308
      -- loop back to L365
      -- loop back to L1698
      -- loop back to L214
      if k309[k310] then goto L1183 end
      -- loop back to L380
      if not (u217) then goto L1503 end
      -- loop back to L2603
      u218 = nil
      u219 = {}
      u220 = closure(62)
      -- loop back to L2465
      u221 = {}
      u222 = false
      -- loop back to L855
      while true do
        u223 = {}
        u224 = u225[k311]
        -- loop back to L77
        -- loop back to L1825
        -- loop back to L1462
        v91 = call_frame(0, 0)
        -- loop back to L2144
        v92 = k312(closure(25))
        -- loop back to L1791
      end
      v93 = u226()
      -- loop back to L111
      v94 = v92(v93)
      -- loop back to L545
      v95 = k313(v94, k314)
      -- loop back to L2230
      u227 = {}
      u228 = {}
      u229[k315] = k316
      u230 = {}
      u231 = false
      -- loop back to L2021
      v96 = k317(k318, k319)
      -- loop back to L2120
      if not (k320) then goto L2456 end
      -- loop back to L1135
      -- loop back to L614
      -- loop back to L1295
      true[k321] = k322 ~= k323
      -- loop back to L1007
      -- loop back to L2599
      if not (k324) then goto L1533 end
      -- loop back to L2499
      k324[k325] = true
      -- loop back to L2427
      k326[k327] = true
      -- loop back to L767
      -- loop back to L71
      -- loop back to L2022
      u232 = k328
      -- loop back to L2306
      u233[u46 == nil] = true
      k329[k330] = true
      -- loop back to L201
      v97 = k331(false, nil)
      if v97 == nil then goto L37 end
      -- loop back to L1356
    end
    if not (v97) then goto L495 end
    -- loop back to L1634
    while true do
      if not (lad) then
        -- loop back to L2507
        -- append the frame results to k332
        u234 = {}
        u235 = k332
        -- loop back to L1626
        lad[k333] = true
        -- loop back to L1755
        -- fornum: u236 = {false, k334, true}
        if not ((true > 0 and false <= k334) or (true <= 0 and false >= k334)) then goto L116 end
        -- loop back to L1565
        -- loop back to L2198
        u237 = {}
        u238 = {}
        u239 = false
        u240 = false
        -- loop back to L2637
        u241 = {}
        u242 = {}
        -- loop back to L1278
        v98 = true(u243 ~= k335[false], {} / u244[k336], k337, true)
        if v98 then goto L593 end
        -- loop back to L2693
        v99 = u245()
        -- loop back to L2448
        v98[v99] = closure(60)
        -- loop back to L2185
        v100 = k338(u246)
        -- loop back to L713
        -- loop back to L1917
        -- loop back to L774
      end
      u247 = {}
      u248 = u249[k339]
      {}[k340] = true
      -- loop back to L865
      -- loop back to L1250
      -- loop back to L808
      closure(64)[k341] = true
      -- loop back to L2043
      v101 = u250()
      -- loop back to L2569
      if not true then goto L1921 end
    end
    -- loop back to L1047
  end
  goto L2032
  v102 = k342(true[k343], true)
  -- loop back to L1724
  -- loop back to L1926
  v103 = k344(k345, k346)
  u251 = {}
  u252 = v103
  -- loop back to L185
  u253 = k347
  -- loop back to L488
  k348[lad] = lad
  -- loop back to L235
  v104 = true(u254)
  -- loop back to L203
  -- loop back to L1608
  u255 * k349[k350] = true
  -- loop back to L402
  while true do
    if not (k351) then goto L1370 end
    -- loop back to L1807
    v105 = false(closure(15))
    -- loop back to L1230
    nil[k352] = true
    -- loop back to L2407
    u256 = {}
    u257 = k353
    -- loop back to L1069
    v106 = k354(closure(28))
    -- loop back to L1444
    v107 = u258(u258, k355)
    if not (v107) then goto L1768 end
    -- loop back to L1898
    v108 = k356(v107)
    u259 = {}
    -- loop back to L2352
    v109 = call_frame(0, 0)
    -- loop back to L878
    u260 = {}
    u261 = {}
    u262 = false
    u263 = false
    v110 = k357(closure(17))
    if not (u264) then goto L1250 end
    -- loop back to L2000
    v110[u264] = true
    -- loop back to L1912
    -- loop back to L639
    -- fornum step on u236
    if u236 and u236[3] > 0 and u236[1] + u236[3] <= u236[2] then goto L1565 end
    -- loop back to L116
    -- loop back to L793
    if not (k358) then goto L1695 end
    -- loop back to L2259
    while true do
      -- loop back to L2460
      v111 = v109(k359, u67, u67, k360, k361, lad, k362, u265[k363], u265, k364, k365)
      u266 = {}
      u267 = v111
      -- loop back to L839
      goto L2190
      v112 = u268()
      -- loop back to L2536
      v112[k366] = closure(61)
      u269 = {}
      -- loop back to L1780
      v113 = u270(u271, k367, u272)
      -- loop back to L1943
      v114 = u273(u273, k368)
      u274 = {}
      u275 = v114
      if (#true == k369) then goto L2164 end
    end
    -- loop back to L929
    true[closure(65)] = nil
    u276 = {}
    -- loop back to L1224
    -- loop back to L2070
  end
  closure(66)[k370] = true
  -- loop back to L16
  while true do
    v115 = u277(k371)
    -- loop back to L1647
    -- loop back to L2157
    v116 = k372()
    -- loop back to L1641
    v117 = u278(k373)
    -- loop back to L820
    -- loop back to L1378
    v118 = u279(closure(35))
    -- loop back to L2225
  end
  -- loop back to L783
  v119 = u280()
  -- loop back to L1695
  v120 = k374(v118, k375, closure(36), #u281, k376, k377, k378, k379, k380, k381, k382)
  u282 = {}
  -- loop back to L1622
  v121 = u283()
  -- loop back to L589
  -- loop back to L156
  v120[k383] = true
  -- loop back to L2138
  v122 = u284()
  -- loop back to L1242
  v123 = k384(k385, k386)
  -- loop back to L1832
  -- loop back to L1178
  if k387 then goto L1295 end
  -- loop back to L417
  v124 = u285(k388, k387)
  goto L2382
  if not (u286) then goto L1557 end
  -- loop back to L2012
  while true do
    -- loop back to L274
    -- loop back to L946
    -- loop back to L1715
    v125 = false(nil)
    if (v125 == k389) then goto L2673 end
    -- loop back to L1394
    while true do
      if k390 then goto L2157 end
      goto L2418
      -- loop back to L2178
      if (k391 == k392) then goto L62 end
      -- loop back to L656
      -- loop back to L2673
      u287 = u52
      if (u288) then
        -- loop back to L464
        -- loop back to L1169
        lad[k393] = true
        true[nil] = true
        -- loop back to L2606
      end
      u289 = {}
      u290 = k394[k395]
      -- loop back to L764
      k396[k397] = true
      v126 = k398(k390, u52)
      u291 = {}
      -- loop back to L1245
      v127 = u292()
      -- loop back to L273
      v128 = u293[k399](v126)
      -- loop back to L344
      u293[k400][k401 < v128] = true
      -- loop back to L967
      -- loop back to L1327
      k402[k403] = true
      -- loop back to L1862
      u294 = {}
      u295 = true
      -- loop back to L247
      -- loop back to L1828
      -- loop back to L634
      {}[{}] = true
      -- loop back to L38
      v129 = u296()
      -- loop back to L1404
      -- loop back to L86
      u297 = {}
      u298 = u299[k404]
      goto L2550
      if not (k405) then goto L825 end
      -- loop back to L913
      if not (k406) then goto L1698 end
      -- loop back to L375
      v130 = u300(k407)
      -- loop back to L1680
      u301 = {}
      u302 = closure(63)
      -- loop back to L2004
      -- loop back to L1023
      u303[k408] = closure(69)
      k409[k410] = true
      u304[k411] = true
      -- loop back to L841
      u305 = {}
      u306 = {}
      -- loop back to L306
      v131 = k412(k412[k413], k414, true, v129, nil, v130, k415, closure(55))
      u307 = {}
      u308 = v131
      -- loop back to L343
      -- loop back to L1533
      -- loop back to L482
      -- loop back to L1990
      v132 = k416(closure(30))
      -- loop back to L243
      if not true then goto L1850 end
      -- loop back to L753
      k417[v132] = true
      k418[k419] = true
      -- loop back to L313
      u309 = {}
      u310 = false
      -- loop back to L708
      -- loop back to L2567
      -- loop back to L2167
      v133 = k420(k421, k422)
      -- loop back to L2341
    end
    u311 = {}
    u312 = v133 ~= nil
    -- loop back to L1639
    v134 = k423(closure(26))
    goto L2573
    -- loop back to L1557
    v135 = k424(closure(27))
    u313 = {}
    -- loop back to L409
    v134[v135] = true
    k425 >= u314[k426] = true
    -- loop back to L1486
    v136 = k427(closure(19))
    -- loop back to L1407
    if not false then goto L323 end
    -- loop back to L360
    if not false then goto L111 end
    -- loop back to L1820
    v137 = u315(u316)
    u317 = v137
    -- loop back to L1503
    true[v136] = false
    k428[k429] = true
    -- loop back to L1059
    k430[k431] = k432
    -- loop back to L1973
    -- loop back to L1785
    -- loop back to L296
    v138 = k433[k434](closure(14))
    if not (u318) then goto L274 end
    -- loop back to L2318
  end
  if u318 then goto L2124 end
  -- loop back to L1423
  u319 = u320[k435][k436]
  u321 = v138
  -- loop back to L456
  u322 = k437
  u323 = {}
  u324 = closure(47)
  u325 = {}
  -- loop back to L917
  u326 = {}
  u327 = u328
  u329 = {}
  u330 = k438
  -- loop back to L672
  -- loop back to L1421
  -- loop back to L2349
  u331 = u332[k439]
  -- loop back to L269
  u333 = not u334
  -- loop back to L1549
  v139 = u335(k440)
  if (v139 == k441) then goto L2448 end
  -- loop back to L1969
  -- loop back to L2335
end

-- block 1: 84 instructions
local function block1(...)
  goto L31
  while true do
    u336 = k442
    if (u337) then
      -- loop back to L84
      goto L15
    end
    if not true then goto L77 end
    -- loop back to L74
    v1 = k443(u338)
    u339 = {}
    -- loop back to L6
  end
  while true do
    -- loop back to L47
    while true do
      u340 = {}
      u341 = nil
      -- loop back to L50
      v2 = call_frame(0, 0)
      if not (k444 <= v2) then goto L27 end
    end
    -- loop back to L57
    -- loop back to L19
    if not (u342 == k445) then goto L62 end
    -- loop back to L25
  end
  while true do
    return
    return true, v1, k446
    goto L62
    v3 = k447[u337](u343)
    if not (v3 == k448) then goto L19 end
    goto L59
    return
    return u344
    return
    return u345
    -- loop back to L27
    v4 = lad[lad](u346)
    -- loop back to L46
  end
  -- loop back to L66
  while true do
    v5 = k449(u347)
    -- loop back to L44
    -- loop back to L77
  end
  -- loop back to L11
end

-- block 2: 5 instructions
local function block2(...)
  k450 = g1 + k451
  return
end

-- block 3: 3 instructions
local function block3(...)
  return k451
  return
end

-- block 4: 3 instructions
local function block4(...)
  return k451
  return
end

-- block 5: 55 instructions
local function block5(...)
  goto L35
  while true do
    u348 = k452[k453]
    -- loop back to L42
    -- frame: collect the arguments pushed so far
    u349 = {}
    u350 = {}
    u351 = not u352
    -- loop back to L7
  end
  while true do
    goto L31
    while true do
      v1 = g2()
      -- loop back to L47
      if not (g3) then goto L55 end
      -- loop back to L25
    end
    v2 = lad(not u204, k454, u353)
    -- loop back to L11
    v3 = ?(?, ?, ?)
    return u204
    return
    if v3 then goto L31 end
    -- loop back to L23
  end
  u354 = v3
  goto L55
  -- loop back to L37
end

-- block 6: 20 instructions
local function block6(...)
  v1 = k455(closure(0))
  goto L14
  while true do
    goto L14
    v2 = v1(k456 ^ k457)
    -- loop back to L6
  end
  if true then
    -- loop back to L20
  end
  return
  -- loop back to L10
end

-- block 7: 25 instructions
local function block7(...)
  goto L7
  u355 = {}
  u356 = g1[k458][k451]
  if (u342) then
    goto L17
    -- loop back to L25
    v1 = u357(u357, k459)
    goto L21
  end
  return
  -- loop back to L18
end

-- block 8: 79 instructions
local function block8(...)
  u358 = {}
  u359 = {}
  u360 = k460
  u361 = k461
  goto L67
  while true do
    goto L22
    v1 = true[nil](u342, u204)
    u362 = {}
    u363 = v1
    goto L51
    goto L39
    u364 = {} % k462
    -- fornum step on u204
    if u204 and u204[3] > 0 and u204[1] + u204[3] <= u204[2] then goto L21 end
    goto L62
    goto L75
    while true do
      return u365 * k463 + u366 * k464 + u367 + k465
      -- loop back to L53
    end
    return
    goto L69
    -- fornum: u204 = {k451, #u346, k466}
    if not ((k466 > 0 and k451 <= #u346) or (k466 <= 0 and k451 >= #u346)) then goto L62 end
    -- loop back to L21
  end
  u368 = k467 * false % u369
  -- loop back to L34
end

-- block 9: 34 instructions
local function block9(...)
  v1 = true(u370)
  goto L21
  return
  while true do
    u371 = {}
    u361 = false
    v2 = k451(closure(0))
    goto L29
    if not (nil) then goto L9 end
    goto L33
    return u372
    return false
    -- loop back to L9
  end
end

-- block 10: 37 instructions
local function block10(...)
  goto L5
  while true do
    v1 = k456(g4, nil)
    if v1 == nil then goto L18 end
    goto L14
    if not (v1) then goto L22 end
    goto L10
    k468 = true
    return
    v2 = k451(u373)
    -- loop back to L36
    return
    -- loop back to L5
  end
  -- loop back to L22
  while true do
    v3 = g5(u374)
    goto L35
    -- loop back to L7
    if not (g6[v3]) then goto L7 end
    -- loop back to L32
  end
end

-- block 11: 15 instructions
local function block11(...)
  goto L12
  return
  goto L14
  v1 = k442[true](k451, closure(0), k469, k470)
  return
end

-- block 12: 4 instructions
local function block12(...)
  return
  return
end

-- block 13: 65 instructions
local function block13(...)
  if (k471) then
    goto L36
    while true do
      v1 = ?(?, ?)
      if not (v1 == nil) then
        goto L16
        -- loop back to L65
        while true do
          if not (k472) then goto L21 end
          -- loop back to L39
          v2 = false(u375)
          -- loop back to L10
        end
      end
      -- loop back to L37
      -- frame: collect the arguments pushed so far
      -- loop back to L4
      -- loop back to L4
    end
    -- loop back to L9
  end
  return
  v3 = g7()
  -- loop back to L21
  while true do
    -- append the frame results to k473[k474]
    v4 = lad(k473[k474])
    v5 = call_frame(0, 1)
    -- loop back to L19
    -- loop back to L44
  end
end

-- block 14: 59 instructions
local function block14(...)
  goto L31
  while true do
    g8 = true
    -- loop back to L53
    k475 = true
    goto L29
    while true do
      u376 = {}
      u377 = g1[k476][k477]
      -- loop back to L45
      v1 = k478(u378)
      goto L39
      u379 = {}
      u380 = v1
      -- loop back to L21
    end
    if (u381 == k479) then goto L53 end
    -- loop back to L8
  end
  u382 = {}
  goto L55
  while true do
    if not (k451[false]) then goto L29 end
    -- loop back to L11
    k480 = true
    return
    u383 = false
    -- loop back to L47
  end
end

-- block 15: 412 instructions
local function block15(...)
  goto L20
  while true do
    if not (k481[k482]) then goto L242 end
    goto L11
    g9 = true
    -- loop back to L242
    v1 = ?[?](?)
    -- loop back to L405
    u384 = {}
    -- loop back to L173
    u385 = {}
    u386 = ? == k483
    goto L90
    while true do
      v2 = ?(?[k484][k485])
      -- loop back to L349
      while true do
        -- frame: collect the arguments pushed so far
        u387 = {}
        u388 = {}
        u389 = v2
        u390 = ?
        if not (u391) then goto L238 end
        -- loop back to L214
        v3 = ?(u391[k486])
        goto L108
        while true do
          -- append the frame results to u392
          -- loop back to L409
          -- loop back to L238
          -- loop back to L46
        end
        u393 = {}
        u394 = nil[k487]
        u395 = {}
        u396 = k488 < op_c(k489, false)
        goto L131
        -- loop back to L339
        v4 = u397[k490](u398)
        -- loop back to L355
        v5 = lad(v4, k491)
        if v5 == nil then goto L143 end
        -- loop back to L184
        -- loop back to L154
        u399 = {}
        u400 = {}
        -- loop back to L204
        u401 = {}
        u402 = {}
        u403 = {}
        u404 = k492
        -- loop back to L397
        v6 = k493(closure(0))
        -- loop back to L31
      end
      -- loop back to L29
    end
    -- loop back to L8
  end
  while true do
    u405 = {}
    u406 = k494 > u407 == k495
    -- loop back to L136
    -- loop back to L407
    while true do
      -- loop back to L387
      u408 = {}
      u409 = g10[k496]
      -- loop back to L88
      -- loop back to L158
    end
    u410 = u411
    -- loop back to L146
  end
  while true do
    -- loop back to L96
    if not (u412) then goto L180 end
    goto L289
    goto L274
    while true do
      -- loop back to L319
      -- loop back to L377
      v7 = u375[k497](u342)
      if not (v7) then
        -- loop back to L172
        u413 = {}
        u414 = lad == v7
        -- loop back to L164
        -- loop back to L50
        u415 = {}
        u416 = nil
        -- loop back to L295
        u417 = {}
        u418 = k498
        -- loop back to L15
        -- loop back to L258
        if not (u67[k499]) then goto L116 end
        -- loop back to L371
        if not (u67[k499]) then goto L407 end
        -- loop back to L101
        return
      end
      u419 = {}
      u420 = u67[k499]
      -- loop back to L280
      u421 = {}
      goto L267
      -- loop back to L381
      u422 = true == k500
      -- loop back to L193
    end
    u423 = k501[k502]
    -- loop back to L358
    v8 = k503 == k504(k505, k506, k507)
    -- loop back to L116
    v9 = k508[v8 == k509](k510)
    -- loop back to L22
    u424 = u425 + k511
    goto L329
    v10 = k512[true]()
    -- loop back to L74
    u426 = v10
    u427 = {}
    u428 = nil
    v11 = k513(k514[k515])
    -- loop back to L252
    v12 = k516(v9, k517[k518][k519][k180] == k520, v11)
    u429 = {}
    u430 = v12
    goto L334
    -- loop back to L180
  end
  -- loop back to L240
  u431 = {}
  goto L343
  u432 = true[k521] == k522 == k523
  -- loop back to L41
  u433 = {}
  -- loop back to L297
  if not (k524 == u434 == k525) then goto L227 end
  goto L393
  v13 = true(u67[k524 == u434 == k525])
  -- loop back to L208
  -- loop back to L189
  -- loop back to L63
  while true do
    -- loop back to L227
    u435 = {}
    u436 = u437 == k526
    -- loop back to L223
    v14 = {}(k527)
    -- loop back to L243
    -- loop back to L380
  end
  -- loop back to L197
  u438 = {}
  -- loop back to L259
  if not (g11[k528][k529] == k451) then goto L381 end
  -- loop back to L237
  v15 = {}(g11[k528][k529] == k451)
  v16 = call_frame(0, 1)
  -- frame: collect the arguments pushed so far
  -- loop back to L96
end

-- block 16: 14 instructions
local function block16(...)
  goto L14
  return
  while true do
    v1 = g4[k530](lad, false)
    return
    -- loop back to L9
  end
end

-- block 17: 60 instructions
local function block17(...)
  v1 = k463[k442]()
  u439 = {}
  u440 = v1
  goto L34
  while true do
    if (false ~= k447) then
      -- loop back to L22
    end
    while true do
      return
      v2 = g12()
      -- loop back to L20
    end
    while true do
      if not (v2 == u365) then goto L55 end
      -- loop back to L54
      goto L35
      v3 = k530[k531]()
      u441 = {}
      u442 = v3
      -- loop back to L27
    end
    while true do
      v4 = g13()
      goto L59
      goto L55
      if (k451 ~= true) then
        -- loop back to L45
      end
    end
    v5 = k491(u344)
    -- loop back to L16
  end
end

-- block 18: 94 instructions
local function block18(...)
  if (k451) then
    goto L45
    return
    while true do
      -- loop back to L72
      v1 = g14()
      -- loop back to L5
    end
    while true do
      goto L36
      while true do
        v2 = k342(nil[k532])
        goto L29
        -- loop back to L63
        if not false then goto L17 end
        goto L49
        -- loop back to L83
        v3 = v2(u443 ~= k413)
        if not (v3) then goto L88 end
        -- loop back to L79
        -- loop back to L93
        -- loop back to L90
        u444 = u445 + k460
        -- loop back to L24
        v4 = k533[k534](nil)
        if not (v4) then goto L24 end
      end
      -- loop back to L53
      u446 = {}
      u447 = closure(0)
      goto L68
      u448 = {}
      u449 = k535
      -- loop back to L60
      while true do
        return
        u450 = u375 + k536
        -- loop back to L88
        if not ({}) then goto L72 end
      end
      -- loop back to L7
      if (u451 == k537) then goto L83 end
      -- loop back to L35
      u452 = u451 ~= k537
      -- loop back to L17
    end
  end
  if u453 then goto L63 end
  -- loop back to L4
end

-- block 19: 19 instructions
local function block19(...)
  u454 = {}
  u455 = false
  goto L9
  return
  v1 = k451(closure(0), closure(1))
  return u456
end

-- block 20: 7 instructions
local function block20(...)
  v1 = g15(nil)
  return
end

-- block 21: 47 instructions
local function block21(...)
  v1 = k513[k538]()
  goto L8
  u457 = {}
  u440 = v1
  v2 = k442(u458)
  if (v2 == k456) then
    -- loop back to L44
  end
  while true do
    if (v2 == k456) then
      -- loop back to L46
      while true do
        -- loop back to L39
        v3 = false(u342[k451][k539], k540)
        if v3 then goto L17 end
        -- loop back to L26
      end
    end
    return
    v4 = v3(u342, k541)
    -- loop back to L17
  end
  -- loop back to L33
  k542 = true
  -- loop back to L36
end

-- block 22: 98 instructions
local function block22(...)
  {}[k543] = closure(0)
  goto L56
  while true do
    {}[k544] = closure(2)
    v1 = ?(?, k545)
    u459 = {}
    u460 = v1
    -- loop back to L79
    if (?[u461] == k518) then goto L90 end
    -- loop back to L85
    while true do
      -- loop back to L65
      if not (k451) then goto L28 end
      goto L35
      g16 = true
      return
      k546 = true
      -- loop back to L28
    end
    if (k547[k548] ~= k549) then
      -- loop back to L73
    end
    -- loop back to L12
  end
  while true do
    v2 = k550({}, {})
    -- loop back to L29
    v2 ~= nil[k551] = closure(1)
    v3 = ?(?, k552)
    -- loop back to L94
    v4 = ?(?, v3)
    u462 = {}
    u463 = v4
    -- loop back to L21
    v5 = ?(u464, k447, {})
    if not (v5) then goto L32 end
    -- loop back to L92
    k553 = true
    -- loop back to L46
    nil[k554] = k555
    -- loop back to L47
  end
  k556 = true
  goto L90
  -- loop back to L53
  g17 = true
  -- loop back to L32
  u465 = {}
  u466 = {}
  v6 = u467()
  -- loop back to L39
end

-- block 23: 3 instructions
local function block23(...)
  return k451
  return
end

-- block 24: 3 instructions
local function block24(...)
  return k451
  return
end

-- block 25: 1 instructions
local function block25(...)
  return
end

-- block 26: 71 instructions
local function block26(...)
  u1 = {}
  u468 = closure(0)
  goto L48
  while true do
    goto L15
    while true do
      v1 = k451(k541)
      -- loop back to L68
      v2 = k530(k557)
      v3 = u469(v2, false)
      -- loop back to L46
      v4 = k479(u470)
      -- loop back to L64
      u471 = {}
      u472 = true
      if not (u473) then goto L15 end
    end
    goto L53
    while true do
      v5 = k442()
      -- loop back to L33
      return
      if not (k558) then goto L33 end
      -- loop back to L44
    end
    v6 = k559(u474)
    v7 = u475(v6, true)
    if not (k495) then goto L7 end
    -- loop back to L30
    if not true then goto L46 end
    -- loop back to L22
    v8 = u476(v5, k558)
    -- loop back to L7
  end
  v9 = v1(v3, false)
  -- loop back to L62
end

-- block 27: 81 instructions
local function block27(...)
  v1 = k560(u477)
  goto L38
  while true do
    if not (k561) then goto L66 end
    goto L30
    while true do
      v2 = g18()
      goto L21
      v3 = g19()
      -- loop back to L51
      while true do
        -- loop back to L25
        -- loop back to L60
        if not (k448) then goto L21 end
      end
      -- loop back to L11
    end
    v4 = v1(k513, u469)
    -- loop back to L75
    v5 = g20()
    -- loop back to L81
    v6 = ?(?, v4 ~= nil)
    -- loop back to L23
    if (? == v6 == nil) then goto L62 end
    goto L43
    v7 = k491(u478, k485)
    if (v7 ~= nil) then
      -- loop back to L72
      -- loop back to L62
      -- loop back to L6
      -- loop back to L78
    end
    if u479 then goto L6 end
  end
  -- loop back to L57
  return
  while true do
    -- loop back to L33
    v8 = g21()
    -- loop back to L22
    if not (k562) then goto L51 end
    -- loop back to L15
    v9 = k563(u480, k554)
    -- loop back to L53
    -- loop back to L66
  end
end

-- block 28: 112 instructions
local function block28(...)
  u481 = {}
  u468 = g1[k539]
  goto L24
  while true do
    return
    while true do
      -- loop back to L79
      -- loop back to L65
      if k564 then goto L7 end
      -- loop back to L11
    end
    goto L27
    v1 = u342[k563](u342)
    u482 = {}
    u483 = false
    goto L54
    while true do
      -- loop back to L78
      if (k565 == k566) then
        -- loop back to L107
      end
      v2 = k567(u484)
      if (v2 == k568) then
        -- loop back to L73
      end
      -- loop back to L87
      if not (u204) then goto L75 end
      -- loop back to L39
    end
    u485 = {}
    u486 = {}
    u487 = u204
    u488 = k569
    -- loop back to L17
    v3 = lad(u489)
    v4 = call_frame(0, 1)
    -- loop back to L89
    u490 = u491 + k458
    -- loop back to L51
    while true do
      if not (v4) then goto L19 end
      -- loop back to L86
      -- loop back to L75
    end
    v5 = v1(false, v4 < k570)
    -- loop back to L7
  end
  -- loop back to L19
  while true do
    v6 = g22(v5, u492 == u493)
    if v6 == nil then goto L112 end
    goto L100
    -- frame: collect the arguments pushed so far
    -- loop back to L87
  end
  v7 = nil(u494)
  -- loop back to L42
  u495 = u496 + k513
  -- loop back to L46
  -- loop back to L52
end

-- block 29: 27 instructions
local function block29(...)
  goto L16
  while true do
    if (g4[k451][k459]) then
      goto L14
      k571 = true
      goto L23
      v1 = ?(k454)
      -- loop back to L11
    end
  end
  k572 = true
  return
end

-- block 30: 232 instructions
local function block30(...)
  v1 = k561(k573)
  goto L153
  while true do
    if ({} == k574) then
      goto L24
      u497 = {}
      u498 = v1 ~= k575
      -- loop back to L195
      -- loop back to L203
      -- loop back to L194
      while true do
        goto L37
        goto L98
        v2 = k491(u499)
        v3 = call_frame(0, 1)
        -- frame: collect the arguments pushed so far
        goto L72
        v4 = k576(k347)
        -- loop back to L215
        -- loop back to L125
        v5 = k577(k578)
        goto L67
        goto L72
        while true do
          -- loop back to L127
          v6 = u500(u501)
          -- loop back to L223
          if not false then goto L98 end
          -- loop back to L102
          if (v5 == k579 == v6) then goto L125 end
          -- loop back to L116
          v7 = g23(v3, v5 ~= k579 == v6)
          if v7 == nil then goto L59 end
        end
        -- loop back to L105
        v8 = call_frame(0, 0)
        -- loop back to L145
        if not (v7 .. v8 .. k580) then goto L127 end
        -- loop back to L33
      end
      -- loop back to L199
      v9 = lad(k465, k275[k581])
      if v9 == nil then goto L134 end
      -- loop back to L151
    end
    -- loop back to L99
    return
    v10 = k582(u502)
    -- loop back to L70
    while true do
      v11 = u375(u503)
      -- loop back to L232
      -- loop back to L221
      u504 = {}
      u505 = nil
      u506 = k583
      if not (u507) then goto L79 end
      -- loop back to L144
      if not (u507) then goto L58 end
      -- loop back to L110
    end
    -- loop back to L201
    -- loop back to L46
    -- loop back to L229
    v12 = k584(k585)
    if not (v12 == k463) then goto L201 end
    -- loop back to L173
    -- loop back to L163
    u508 = {}
    u509 = u510
    -- loop back to L177
    v13 = k586(k587)
    -- loop back to L14
  end
  if not (v13) then goto L46 end
  goto L202
  while true do
    v14 = u511(k588, k589)
    -- frame: collect the arguments pushed so far
    u512 = {}
    -- loop back to L117
    v15 = v11(u503)
    -- loop back to L79
    -- loop back to L159
  end
  v16 = k590(closure(0))
  u513 = {}
  u514 = closure(1)
  -- loop back to L29
  goto L224
  if (k591) then
    -- loop back to L131
    v17 = k591(k592, k593)
    -- loop back to L74
    return
    return
    v18 = k234(k594, k595)
    -- frame: collect the arguments pushed so far
    u515 = {}
    u516 = {}
    -- loop back to L16
    if (k596 == k597) then goto L67 end
    -- loop back to L54
    v19 = g24[k596 ~= k597](lad, -k451)
    -- loop back to L50
    -- loop back to L101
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
  if not (k598) then
    -- loop back to L28
    -- loop back to L24
    return
  end
  while true do
    u517 = {}
    u518 = g14
    if not (u458) then goto L8 end
    -- loop back to L7
    while true do
      if not (k458) then goto L25 end
      -- loop back to L31
      v1 = k598(u370)
      u519 = {}
      u520 = v1
      -- loop back to L14
    end
    -- loop back to L16
    -- loop back to L8
    -- loop back to L9
  end
  v2 = k455(u521)
  -- loop back to L25
end

-- block 32: 48 instructions
local function block32(...)
  goto L24
  while true do
    v1 = k540(u522)
    goto L15
    while true do
      return
      while true do
        if not (v1) then goto L10 end
        -- loop back to L29
        goto L21
        v2 = lad(k599 == k451, g25, k600, true)
        -- loop back to L11
        if not (v2) then goto L11 end
      end
      goto L38
      v3 = ?(v2, u523)
      -- frame: collect the arguments pushed so far
      u524 = {}
      -- loop back to L39
      v4 = g26()
      -- loop back to L10
    end
    -- loop back to L19
    u525 = {}
    u526 = u492
    u527 = u492[k448]
    if not (u375) then goto L21 end
    -- loop back to L8
  end
end

-- block 33: 44 instructions
local function block33(...)
  if not (k601) then
    -- loop back to L29
    k602 = true
    return
    return
    -- loop back to L24
  end
  while true do
    if not (k451[{}]) then goto L17 end
    -- loop back to L7
    -- loop back to L5
    -- loop back to L17
    v1 = k603(true, k604)
    u528 = {}
    goto L30
    -- loop back to L18
  end
  u529 = k605
  v2 = k606(u530)
  if (v2 == k607) then goto L5 end
  goto L43
  v3 = k465(k608, k466)
  -- loop back to L21
end

-- block 34: 36 instructions
local function block34(...)
  goto L16
  goto L24
  while true do
    u531 = closure(0)
    goto L13
    if not ({}) then goto L24 end
    -- loop back to L31
    -- loop back to L36
    v1 = not u532({})
    -- frame: collect the arguments pushed so far
    u533 = {}
    u534 = {}
    u535 = k535
    -- loop back to L6
  end
  v2 = k451(closure(1))
  u536 = {}
  u537 = v2
  if (not u538) then
    goto L33
    return
    v3 = g23()
    -- loop back to L15
  end
  return
end

-- block 35: 16 instructions
local function block35(...)
  goto L14
  return
  goto L15
  v1 = g4[k609][k451](g4[k609], k554)
  return
end

-- block 36: 79 instructions
local function block36(...)
  v1 = k610(g27)
  if (v1 ~= k547) then
    goto L28
    while true do
      if (? == ?) then goto L34 end
      -- loop back to L78
      v2 = ?(?[?])
      -- loop back to L11
    end
    while true do
      goto L36
      goto L34
      v3 = k532(k611, k612)
      goto L57
      v4 = k613(g28[k614])
      goto L51
      v5 = k451(v3, v4)
      goto L45
      v6 = k530(k442, k536)
      goto L46
      while true do
        return
        -- loop back to L72
        if (k342 == true) then goto L45 end
      end
      -- loop back to L22
    end
    goto L66
    v7 = ?(v2[k615])
    -- loop back to L67
  end
  -- loop back to L59
  if (k616) then
    -- loop back to L42
  end
  -- loop back to L16
  v8 = true(k474, k470)
  -- loop back to L24
end

-- block 37: 64 instructions
local function block37(...)
  goto L7
  u355 = {}
  u356 = g1[k470][k448]
  if (u539) then
    goto L23
    if (u539 == k599) then goto L43 end
    -- loop back to L36
    -- loop back to L49
  end
  while true do
    u540 = {}
    u541 = k617
    -- loop back to L51
    goto L50
    v1 = k451(u443)
    -- loop back to L18
    v2 = g29()
    goto L43
    -- loop back to L61
    v3 = g30()
    -- loop back to L53
    -- loop back to L24
  end
  while true do
    return
    if not (u375[k618][v3]) then goto L50 end
  end
  -- loop back to L33
  -- loop back to L30
  v4 = nil(u375, k538)
  if v4 then goto L30 end
  -- loop back to L45
end

-- block 38: 114 instructions
local function block38(...)
  goto L93
  while true do
    v1 = true(u375)
    if v1 ~= k619 then goto L89 end
    -- loop back to L87
    while true do
      -- loop back to L98
      u542 = op_c(k620, v1 ~= k619)
      -- loop back to L77
      v2 = g29()
      goto L43
      -- loop back to L24
    end
    v3 = g30()
    -- loop back to L16
    u543 = v3
    v4 = k506(u475)
    -- loop back to L113
    -- loop back to L82
    -- loop back to L89
    if not (v2 == #u344) then goto L16 end
  end
  -- loop back to L45
  while true do
    v5 = g31()
    goto L88
    goto L106
    -- loop back to L65
    -- loop back to L64
    while true do
      return
      if not (k559) then goto L24 end
      -- loop back to L36
      v6 = #u375(g32[k451][k621] == k491, k560)
      u544 = {}
      -- loop back to L27
      if not (v6) then goto L88 end
    end
    -- loop back to L71
  end
  v7 = {}(g32[k451], k300)
  u545 = {}
  -- loop back to L48
  if v7 then goto L65 end
  -- loop back to L62
end

-- block 39: 29 instructions
local function block39(...)
  u481 = {}
  u468 = k451 / k463
  goto L16
  while true do
    g33 = false
    goto L25
    if false then
      -- loop back to L14
    end
  end
  g34 = {}
  return
end

-- block 40: 66 instructions
local function block40(...)
  if (k540) then
    goto L13
    if (u546[false] ~= u352) then
      -- loop back to L53
      v1 = k451()
      u547 = {}
      u548 = v1
      goto L18
      u549 = {}
      u550 = {}
      -- loop back to L41
      v2 = ?[?](k41, k622)
      -- loop back to L59
    end
    u342[u375] = nil
    goto L42
    -- loop back to L29
  end
  return
  while true do
    u342[u375] = u551
    -- loop back to L10
    v3 = g35()
    goto L56
    -- loop back to L34
    v4 = true(true * k465)
    u552 = {}
    u553 = v4
    -- loop back to L46
  end
end

-- block 41: 47 instructions
local function block41(...)
  u481 = {}
  goto L17
  while true do
    goto L12
    v1 = k513(k413, k456)
    goto L40
    u554 = k457[k541]
    v2 = k451(u469)
    if (nil == k568) then
      goto L37
      -- loop back to L47
      return
    end
    if not true then goto L40 end
    -- loop back to L11
  end
  -- loop back to L41
end

-- block 42: 16 instructions
local function block42(...)
  if (k447) then
    -- loop back to L11
    v1 = g27()
    goto L8
    goto L9
  end
  return
  v2 = k361()
  v3 = k451()
  if (v2 == v3) then goto L8 end
  -- loop back to L5
end

-- block 43: 52 instructions
local function block43(...)
  goto L42
  while true do
    return
    v1 = k623(k624, k625)
    goto L19
    while true do
      v2 = v1(u357)
      goto L35
      -- loop back to L8
      v3 = k626(k567, k548)
      -- loop back to L52
      v4 = k600(k559, v2)
      u555 = {}
      u556 = v4
      -- loop back to L15
    end
    if (k600 == k445) then goto L52 end
    -- loop back to L23
    -- loop back to L29
    if (k627 == k628) then goto L8 end
  end
  -- loop back to L12
  -- loop back to L45
end

-- block 44: 64 instructions
local function block44(...)
  if (nil) then
    goto L58
    while true do
      return
      goto L37
      while true do
        u547 = {}
        u557 = {}
        u520 = k476
        goto L20
        u558 = k599
        if (u559 ~= nil) then
          -- loop back to L47
        end
        while true do
          if (u559 == nil) then goto L62 end
          -- loop back to L41
          -- loop back to L29
        end
        v1 = {}[{}]()
        -- frame: collect the arguments pushed so far
        -- loop back to L14
      end
      v2 = g36()
      goto L62
      -- loop back to L35
      goto L63
      -- loop back to L6
    end
  end
  if not (nil[k530]) then goto L6 end
  -- loop back to L10
end

-- block 45: 26 instructions
local function block45(...)
  v1 = g1[k629][k535](g1[k629], k451)
  goto L25
  while true do
    v2 = g37()
    goto L23
    while true do
      return
      if (v1 == k447) then goto L23 end
    end
    -- loop back to L17
  end
end

-- block 46: 43 instructions
local function block46(...)
  v1 = k630[k451]()
  goto L10
  while true do
    v2 = ?[v1]()
    -- loop back to L42
    u560 = {}
    u561 = v2
    -- loop back to L7
  end
  while true do
    v3 = k513(k478, k455)
    -- loop back to L35
    if not (u559 >= v3) then goto L35 end
    -- loop back to L18
  end
  while true do
    u562 = {}
    u563 = k535
    -- loop back to L23
    return
    v4 = {}()
    -- loop back to L25
  end
end

-- block 47: 18 instructions
local function block47(...)
  while true do
    if true then
      goto L7
      -- loop back to L12
    end
    return
    v1 = k457[k463](k413 ^ k451)
    goto L18
    -- loop back to L2
  end
end

-- block 48: 43 instructions
local function block48(...)
  while true do
    if true then
      -- loop back to L30
      v1 = k457()
      goto L16
      v2 = ?(k629 + v1 % k456)
      v3 = k413(closure(0))
      -- loop back to L40
    end
    return
    -- loop back to L8
    while true do
      v4 = k631(closure(2))
      goto L43
      v5 = k598(closure(1))
      -- loop back to L36
    end
    -- loop back to L2
  end
end

-- block 49: 82 instructions
local function block49(...)
  if (k465) then
    -- loop back to L69
    v1 = k611(u564, k454)
    -- loop back to L57
    -- loop back to L62
  end
  while true do
    u547 = {}
    u548 = {}
    v2 = k452(u565)
    goto L59
    while true do
      v3 = g38()
      goto L41
      -- loop back to L71
      -- loop back to L7
      v4 = g39()
      -- loop back to L13
      v5 = k535(u475, k632)
      if (v5 == nil) then goto L7 end
      -- loop back to L26
    end
    if (k633) then
      -- loop back to L43
      if not (u342) then goto L63 end
      -- loop back to L40
      -- loop back to L52
    end
    goto L63
    return
    v6 = k634(g40)
    -- loop back to L14
  end
  v7 = {}({}, v6)
  if (v7 == nil) then goto L52 end
  goto L80
  v8 = g41()
  -- loop back to L61
end

-- block 50: 80 instructions
local function block50(...)
  if (k451) then
    goto L60
    while true do
      v1 = ?(k451)
      if (v1) then
        goto L24
        u355 = {}
        u440 = closure(0)
        -- loop back to L45
        -- loop back to L79
        goto L29
        u566 = u567 + k342
        goto L41
        v2 = g42()
        -- loop back to L64
      end
      v3 = u568(k534)
      -- loop back to L65
      u569 = {}
      u570 = false
      -- loop back to L4
    end
    goto L62
  end
  if k445[k635] then goto L7 end
  goto L67
  while true do
    return
    if (k599) then
      -- loop back to L17
      return
    end
    if not (u571 == k600) then goto L64 end
  end
  -- loop back to L36
  -- loop back to L7
  u450 = u475
  -- loop back to L76
end

-- block 51: 20 instructions
local function block51(...)
  u454 = {}
  u455 = false
  goto L11
  return
  v1 = k451(closure(0), closure(1))
  goto L20
  return u375
end

-- block 52: 8 instructions
local function block52(...)
  v1 = g27(nil)
  return
end

-- block 53: 53 instructions
local function block53(...)
  goto L50
  while true do
    g43 = true
    -- loop back to L45
    v1 = {}({}, k540)
    if not (v1) then
      -- loop back to L28
      if (v1 == k451) then
        -- loop back to L34
      end
    end
    if not (v1 == k451) then goto L45 end
    -- loop back to L9
  end
  goto L39
  goto L44
  v2 = u342(u342, k442)
  -- loop back to L19
  -- loop back to L12
  return
  while true do
    v3 = k531(u572)
    -- loop back to L17
    v4 = v3()
    u573 = {}
    u574 = v4
    -- loop back to L48
  end
end

-- block 54: 44 instructions
local function block54(...)
  if (k630) then
    goto L21
    while true do
      -- append the frame results to k636
      v1 = k633(k636)
      v2 = call_frame(0, 1)
      -- loop back to L43
      -- loop back to L32
      goto L30
      v3 = g44()
      -- loop back to L31
      goto L29
      -- loop back to L7
    end
  end
  return
  -- loop back to L11
  while true do
    v4 = lad(k637, k535)
    if v4 == nil then goto L12 end
    goto L38
    v5 = k554(u575)
    if not (v5) then goto L11 end
    -- loop back to L14
    -- frame: collect the arguments pushed so far
    -- loop back to L32
  end
end

-- block 55: 67 instructions
local function block55(...)
  u576 = {}
  u577 = {}
  u348 = k451
  goto L52
  while true do
    u360 = k607
    -- fornum step on u204
    if u204 and u204[3] > 0 and u204[1] + u204[3] <= u204[2] then goto L32 end
    goto L26
    while true do
      u578 = {}
      -- loop back to L62
      -- loop back to L67
      goto L45
      return
      while true do
        u579 = k466[k479]
        goto L51
        v1 = {}({}, u204)
        u580 = {}
        -- loop back to L34
      end
      -- loop back to L12
    end
    u581 = u342 + v1 % k464
    -- fornum: u204 = {k461, #u582, k463}
    if not ((k463 > 0 and k461 <= #u582) or (k463 <= 0 and k461 >= #u582)) then goto L26 end
    -- loop back to L32
    -- loop back to L9
  end
  return u473 * k467 + u583 % k462 + u584
end

-- block 56: 24 instructions
local function block56(...)
  v1 = k540(u477)
  goto L9
  while true do
    return false
    if (v1 == k451) then goto L15 end
    -- loop back to L6
  end
  return
  while true do
    return u585
    u557 = {}
    u586 = false
    v2 = k535(closure(0))
    -- loop back to L13
  end
  -- loop back to L15
end

-- block 57: 40 instructions
local function block57(...)
  goto L7
  while true do
    v1 = k540(g4, nil)
    if v1 == nil then goto L23 end
    goto L14
    v2 = k448(u373)
    goto L21
    if (v2 == k451) then
      -- loop back to L40
      return
      goto L25
      -- loop back to L7
    end
  end
  while true do
    if not (v2 == k451) then goto L25 end
    goto L29
    k638 = true
    return
    v3 = falsefalse
    -- loop back to L26
  end
  -- loop back to L31
end

-- block 58: 93 instructions
local function block58(...)
  if not (k569) then
    -- loop back to L85
    v1 = ?(k569)
    -- loop back to L70
    v2 = ?(v1 == k474, u587)
    -- frame: collect the arguments pushed so far
    -- loop back to L37
    if not (?) then goto L63 end
    goto L18
    if not (?) then goto L78 end
    goto L24
    -- loop back to L63
    v3 = k639(u523)
    u562 = {}
    u563 = v3
    -- loop back to L65
  end
  while true do
    u555 = {}
    u556 = u372
    -- loop back to L12
    while true do
      -- loop back to L92
      u588 = {}
      u589 = {}
      u590 = nil
      u526 = k640
      if (u591) then
        goto L51
        -- loop back to L4
        while true do
          -- loop back to L78
          u592 = u593
          -- loop back to L52
          -- loop back to L9
          if not (k641) then goto L14 end
          -- loop back to L89
          v4 = k628(k641)
          if not (v4 == k451) then goto L52 end
        end
        -- loop back to L57
      end
      if not (lad) then goto L34 end
      goto L73
      u594 = u595
      -- loop back to L34
    end
    if not (k603) then goto L92 end
    -- loop back to L62
    -- loop back to L30
  end
  v5 = k443(u596)
  -- loop back to L14
  k642 = u597
  return
end

-- block 59: 333 instructions
local function block59(...)
  u598 = {}
  u2 = k537
  goto L174
  while true do
    v1 = u375(u599)
    goto L229
    while true do
      goto L132
      while true do
        -- loop back to L301
        while true do
          -- loop back to L226
          if not (k458) then goto L171 end
          -- loop back to L116
          -- loop back to L311
          -- loop back to L97
          while true do
            v2 = lad(k643)
            -- frame: collect the arguments pushed so far
            u600 = {}
            u601 = {}
            u602 = u603
            u604 = k18
            -- loop back to L137
            -- loop back to L30
          end
          v3 = k443(k644)
          if not ({}) then goto L300 end
          -- loop back to L275
          while true do
            u605 = {}
            u606 = nil
            -- loop back to L192
            v4 = {}(u607)
            if not (v4) then goto L126 end
            -- loop back to L90
            u608 = v3
            u609 = lad
            -- loop back to L281
            if k645 then goto L218 end
            -- loop back to L296
            -- loop back to L161
            if u610[k646] then goto L54 end
          end
          -- loop back to L249
          -- loop back to L111
          if not (k636[k647]) then goto L332 end
          -- loop back to L23
        end
        goto L91
        return
        if not (k648 == u610[k646]) then goto L320 end
        -- loop back to L74
        v5 = u611(u612)
        -- loop back to L223
        u613 = {}
        u614 = nil
        -- loop back to L19
      end
      while true do
        u615 = {}
        u616 = lad
        u617 = {}
        -- loop back to L253
        v6 = k649false
        -- loop back to L256
        u618 = {}
        u619 = v6
        -- loop back to L105
      end
      u620 = u621
      goto L171
      while true do
        v7 = k650(closure(2))
        goto L195
        u622 = {}
        u623 = nil
        -- loop back to L284
        while true do
          if not (u624) then goto L86 end
          goto L188
          if not (u624) then goto L311 end
          -- loop back to L259
          if not ({}) then goto L91 end
          -- loop back to L243
          -- loop back to L109
          v8 = u375(u625)
          -- loop back to L24
          -- loop back to L218
          u626 = {}
          u627 = {}
          -- loop back to L94
          if u628 then goto L290 end
          goto L182
          -- loop back to L332
          u629 = {}
          u630 = closure(0)
          -- loop back to L58
          -- loop back to L290
          -- loop back to L86
          -- loop back to L54
          v9 = g45[k651](u631)
          if not (v9) then goto L289 end
          -- loop back to L325
          -- loop back to L130
        end
        while true do
          k652 = u632
          -- loop back to L280
          -- loop back to L315
          v10 = k584(u633)
          u634 = {}
          u635 = v10
          -- loop back to L46
          while true do
            -- loop back to L250
            u636 = {}
            u637 = not k535
            -- loop back to L313
            if not (u503 == k515) then goto L256 end
            -- loop back to L217
          end
          v11 = u375(u503 == k515, u638)
          -- frame: collect the arguments pushed so far
          -- loop back to L261
          if not (u639) then goto L280 end
          -- loop back to L197
        end
        if k653 then goto L161 end
        -- loop back to L70
        v12 = true(u494)
        -- loop back to L89
        -- loop back to L190
        if not (k654) then
          -- loop back to L150
          u640 = closure(1)
          -- loop back to L119
        end
      end
      if not (k655) then goto L195 end
      -- loop back to L66
      if k562 then goto L97 end
      -- loop back to L29
      u641 = {}
      u642 = {}
      u643 = k562
      u644 = k654
      if not (u645) then goto L24 end
      -- loop back to L154
      if not (k656) then goto L111 end
      -- loop back to L85
      u646 = u647
      -- loop back to L300
      return
      if not ({}) then goto L315 end
      -- loop back to L203
      if not (k657) then goto L169 end
      -- loop back to L45
      -- loop back to L320
      if not true then goto L132 end
      -- loop back to L15
    end
    if not (k658) then goto L218 end
    -- loop back to L160
    -- loop back to L26
    v13 = {}(true, k658)
    -- frame: collect the arguments pushed so far
    u648 = {}
    u649 = {}
    -- loop back to L61
    if u650 then goto L130 end
    -- loop back to L232
    if {} then goto L111 end
    -- loop back to L270
    if not ({}) then goto L26 end
    -- loop back to L206
    -- loop back to L169
    u651 = u652
    -- loop back to L289
    -- loop back to L126
    if not (u653) then goto L229 end
    -- loop back to L11
  end
end

-- block 60: 78 instructions
local function block60(...)
  v1 = g1(u477)
  goto L52
  while true do
    if (u654) then
      -- loop back to L76
      while true do
        v2 = v1(u654)
        -- frame: collect the arguments pushed so far
        u655 = {}
        u656 = {}
        u657 = ?
        goto L14
        u351 = ?
        if (u658) then
          -- loop back to L39
          -- loop back to L44
        end
        return false
        -- loop back to L8
      end
      return false
      -- loop back to L22
      -- loop back to L56
    end
    if g46 then goto L30 end
    goto L55
    if (true == k451) then goto L44 end
    -- loop back to L32
    return false
    v3 = lad(k455, u659)
    -- frame: collect the arguments pushed so far
    u660 = {}
    u661 = {}
    u662 = false
    u663 = u494 == k598
    -- loop back to L6
  end
  while true do
    -- loop back to L46
    -- loop back to L30
    return
    v4 = g47(u664)
    -- loop back to L67
  end
end

-- block 61: 61 instructions
local function block61(...)
  v1 = g1(u477)
  goto L21
  while true do
    goto L9
    v2 = g48(u532)
    -- loop back to L40
    while true do
      if not true then goto L27 end
      -- loop back to L35
      if not (true == k451) then goto L14 end
    end
    -- loop back to L56
    k659 = u523
    -- loop back to L49
    if not true then goto L40 end
    -- loop back to L8
  end
  if not g49 then goto L27 end
  goto L47
  if g49 then goto L61 end
  -- loop back to L24
  v3 = g50(u665)
  -- loop back to L27
  return v3
  -- loop back to L14
  goto L61
  return
end

-- block 62: 122 instructions
local function block62(...)
  if not (g15) then goto L94 end
  goto L53
  while true do
    -- loop back to L94
    u666 = {}
    u667 = {}
    u668 = ?
    -- loop back to L106
    while true do
      if not (?) then goto L89 end
      -- loop back to L34
      -- loop back to L58
      -- loop back to L62
      v1 = g51(u669)
      -- loop back to L11
    end
    v2 = g52(u365)
    goto L56
    -- loop back to L60
    return
    -- loop back to L89
    while true do
      v3 = g53(u670)
      -- loop back to L90
      -- loop back to L6
      return
      -- loop back to L40
    end
    -- loop back to L64
    v4 = k534(g54, g55)
    if v4 == nil then goto L42 end
    -- loop back to L19
    if not (v4) then goto L6 end
  end
  goto L121
  while true do
    if not (lad) then goto L43 end
    -- loop back to L33
    -- fornum: u494 = {k623, k477, v3}
    if not ((v3 > 0 and k623 <= k477) or (v3 <= 0 and k623 >= k477)) then goto L88 end
    goto L85
    while true do
      -- fornum step on u494
      if u494 and u494[3] > 0 and u494[1] + u494[3] <= u494[2] then goto L85 end
      goto L88
      v5 = g56(v2 == k463, k451)
      -- frame: collect the arguments pushed so far
      u671 = {}
      goto L68
      u448 = {}
      u449 = ?
      u672 = ?
      -- loop back to L112
      if not (u673) then goto L40 end
      -- loop back to L99
      v6 = g57(false, false, u494)
      -- frame: collect the arguments pushed so far
      -- loop back to L7
      -- loop back to L43
      -- loop back to L54
      if not (g58) then goto L62 end
    end
    -- loop back to L122
    if g59 then goto L58 end
  end
  -- loop back to L15
  -- loop back to L88
  while true do
    v7 = k629(not g59)
    v8 = call_frame(0, 1)
    -- frame: collect the arguments pushed so far
    -- loop back to L54
    u674 = v8
    -- loop back to L75
    if u675 then goto L56 end
    -- loop back to L26
    -- loop back to L102
  end
  return
end

-- block 63: 47 instructions
local function block63(...)
  if (k451) then
    -- loop back to L47
  end
  while true do
    u355 = {}
    u676 = k451
    v1 = g44(u357)
    -- loop back to L38
    v2 = v1(k534)
    -- loop back to L7
  end
  while true do
    g60 = true
    goto L26
    while true do
      -- loop back to L36
      v3 = ?(?, v2)
      if (v3 == nil) then goto L26 end
    end
    -- loop back to L24
  end
  while true do
    return
    if not (? == ?) then goto L36 end
  end
  goto L43
  -- loop back to L27
  -- loop back to L21
end

-- block 64: 34 instructions
local function block64(...)
  goto L10
  v1 = k451(g61, g62, u342, u375)
  goto L26
  while true do
    if (not v1) then
      goto L21
      while true do
        -- loop back to L34
        v2 = k535(closure(0))
        -- loop back to L18
      end
      u677 = {}
      u678 = v2
      -- loop back to L13
    end
  end
  return
end

-- block 65: 8 instructions
local function block65(...)
  g27[g63] = g64
  return
end

-- block 66: 81 instructions
local function block66(...)
  u454 = {}
  u455 = {}
  goto L14
  while true do
    v1 = u564(u337)
    return
    -- fornum: u492 = {?, k550, k41}
    if ((k41 > 0 and ? <= k550) or (k41 <= 0 and ? >= k550)) then
      -- loop back to L72
      v2 = ?[k567](u669)
      goto L35
      while true do
        -- loop back to L78
        -- loop back to L24
      end
      v3 = k660[k661](u679)
      -- loop back to L74
      goto L49
      while true do
        v4 = #true + u680 * k662()
        -- loop back to L30
        -- loop back to L42
      end
    end
    -- loop back to L8
  end
  while true do
    -- loop back to L19
    while true do
      -- loop back to L41
      return
      v5 = call_frame(0, 0)
      {}[u681 * k618] = v5
      -- fornum step on u492
      if u492 and u492[3] > 0 and u492[1] + u492[3] <= u492[2] then goto L72 end
    end
    -- loop back to L57
    u682 = {}
    u683 = {}
    -- loop back to L68
  end
end

-- block 67: 12 instructions
local function block67(...)
  v1 = {}(k451)
  g65[g66] = v1
  return
end

-- block 68: 12 instructions
local function block68(...)
  v1 = g64(k451)
  {}[v1] = closure(0)
  g1[true] = g22
  return
end

-- block 69: 10 instructions
local function block69(...)
  v1 = k463(k451, false)
  return
end

-- block 70: 13 instructions
local function block70(...)
  v1 = g67(k451)
  v2 = g68(k459)
  g1[k463 .. v1] = v2
  return
end

-- block 71: 3 instructions
local function block71(...)
  return u684
  return
end

-- block 72: 75 instructions
local function block72(...)
  v1 = nil(u342)
  goto L12
  if (v1 == k560) then goto L40 end
  goto L35
  while true do
    -- loop back to L27
    -- loop back to L40
    if not (u658) then goto L27 end
    -- loop back to L16
  end
  while true do
    -- loop back to L67
    goto L31
    if k451 then goto L67 end
    -- loop back to L22
  end
  v2 = k451(g20, u521)
  -- frame: collect the arguments pushed so far
  goto L52
  return nil
  u441 = {}
  u685 = true
  v3 = k541(closure(0))
  -- loop back to L26
  return
  u686 = {}
  u687 = {}
  u688 = true
  u383 = v3
  if not (u689) then goto L18 end
  goto L75
  while true do
    v4 = true(u689)
    -- loop back to L18
    return v4 == k535
    -- loop back to L59
  end
end

-- block 73: 44 instructions
local function block73(...)
  if (k534) then
    goto L33
    while true do
      v1 = k467(g69)
      u560 = {}
      goto L14
      if not (v1) then goto L35 end
      -- loop back to L9
    end
    u690 = k534
    v2 = k445(u691)
    goto L23
    if (v2 == k444) then
      goto L29
      g70 = u692
      goto L34
      -- loop back to L41
    end
    goto L35
    return
    v3 = k599(g71)
    -- loop back to L12
  end
  if not (v3) then goto L12 end
  -- loop back to L39
end

-- block 74: 8 instructions
local function block74(...)
  goto L7
  return k361[k451]
  return
end

-- block 75: 114 instructions
local function block75(...)
  if not (g1) then goto L24 end
  goto L70
  while true do
    return u693[k454]
    while true do
      -- loop back to L107
      while true do
        v1 = truetrue
        goto L56
        while true do
          if not (g72) then goto L77 end
          goto L31
          v2 = k663(g26, k452, u694)
          -- frame: collect the arguments pushed so far
          u695 = {}
          u696 = {}
          u697 = lad
          -- loop back to L89
          v3 = u698(v1 == k535)
          -- loop back to L93
          goto L71
          v4 = v3 == k620(k453, u665)
          -- loop back to L114
          u570 = u492[k544]
          if not (u375) then goto L93 end
          -- loop back to L88
          while true do
            -- loop back to L77
            if not (u375) then goto L55 end
          end
          -- loop back to L96
          return
          -- loop back to L97
          -- loop back to L24
        end
        -- loop back to L47
        -- loop back to L55
        -- loop back to L40
        u699 = {}
        if not (u700) then goto L56 end
        -- loop back to L19
      end
      if not (u700) then goto L107 end
      -- loop back to L12
    end
    return u701
    nil[u492] = u700
    true[k664] = k545
    v5 = k635(false, nil)
    goto L109
    if not (k342) then goto L71 end
    -- loop back to L7
  end
  -- frame: collect the arguments pushed so far
  u702 = {}
  u703 = {}
  u704 = lad
  -- loop back to L49
  return
end

-- block 76: 84 instructions
local function block76(...)
  v1 = k665(closure(0))
  goto L43
  while true do
    v2 = ladfalse
    goto L20
    while true do
      goto L18
      while true do
        u705 = ? ~= v2 == k666
        if (u706) then
          -- loop back to L84
          if not (u706) then goto L54 end
          -- loop back to L48
        end
        if (?) then
          -- loop back to L42
          goto L28
          if (? == ?) then goto L30 end
          -- loop back to L66
        end
        if (? == ?) then goto L56 end
        goto L37
        while true do
          if not (?) then goto L18 end
          -- loop back to L71
          v3 = ?(?)
          -- loop back to L30
        end
        return u707
        goto L56
        -- loop back to L23
        -- frame: collect the arguments pushed so far
        u708 = {}
        u569 = {}
        -- loop back to L77
        return u709
        goto L57
        return k451
        v4 = k361(closure(1))
        -- frame: collect the arguments pushed so far
        u661 = {}
        u710 = {}
        u711 = lad
        -- loop back to L14
      end
      -- loop back to L32
      return
      -- loop back to L13
    end
    -- loop back to L54
    u712 = {}
    u713 = {}
    -- loop back to L24
    -- loop back to L8
  end
end

-- block 77: 19 instructions
local function block77(...)
  v1 = k667(k628)
  goto L16
  return
  while true do
    v2 = k458()
    return
    goto L19
    if not (k451 == lad) then goto L19 end
    -- loop back to L12
  end
  return nil
end

-- block 78: 19 instructions
local function block78(...)
  goto L19
  while true do
    goto L10
    return
    v1 = k667[k598](k667)
    return
    v2 = ?(lad, k451)
    -- loop back to L8
  end
  -- loop back to L13
end

-- block 79: 73 instructions
local function block79(...)
  v1 = k664(closure(0))
  goto L10
  while true do
    -- loop back to L58
    -- frame: collect the arguments pushed so far
    u714 = {}
    u715 = {}
    goto L26
    while true do
      -- loop back to L66
      -- loop back to L20
    end
    u563 = k461
    u542 = u375
    if not (u692) then goto L63 end
    -- loop back to L9
  end
  while true do
    v2 = u375[u692](lad, k668, k563)
    goto L51
    v3 = v2[k635](v2, k464, k626)
    u581 = v3
    -- loop back to L25
    goto L73
    return
    while true do
      return k448
      v4 = falsefalse
      goto L63
      if v4 == k451 then goto L73 end
      -- loop back to L57
    end
    v5 = k549[u716](?, k614, k443)
    return
    -- loop back to L39
  end
end

-- block 80: 20 instructions
local function block80(...)
  v1 = k636(k451)
  goto L19
  while true do
    return nil
    -- loop back to L7
    v2 = k554()
    return v2
    return
    if not (false == false) then goto L7 end
  end
  -- loop back to L10
end

-- block 81: 68 instructions
local function block81(...)
  goto L24
  goto L56
  while true do
    if closure(0) then goto L56 end
    -- loop back to L46
    -- loop back to L7
    u715 = {}
    u717 = k669 == k463
    u558 = lad
    if not (u559) then goto L7 end
  end
  goto L31
  v1 = ?(u559)
  -- frame: collect the arguments pushed so far
  u718 = {}
  -- loop back to L12
  v2 = k665(u521)
  -- loop back to L11
  while true do
    v3 = ?(v2, {}, k478)
    return
    -- loop back to L36
  end
  return k471
  return
  goto L59
  v4 = u375[k466](u375, k625, k670)
  u719 = v4
  -- loop back to L44
end

-- block 82: 15 instructions
local function block82(...)
  if ({}) then
    -- loop back to L14
  end
  while true do
    return {}
    return
    v1 = k456(g73[k451])
    -- loop back to L7
  end
end

-- block 83: 63 instructions
local function block83(...)
  v1 = k604(closure(0))
  -- frame: collect the arguments pushed so far
  u720 = {}
  goto L36
  while true do
    if (nil) then
      -- loop back to L54
      goto L33
      return k607
      v2 = k671[k465](u443)
      v3 = call_frame(0, 1)
      return
      u721 = {}
      u722 = v3
      u723 = false
      if not (u568) then goto L18 end
      -- loop back to L63
    end
    while true do
      if not (u568) then goto L29 end
      -- loop back to L27
      -- loop back to L42
    end
    v4 = lad(false < k451)
    -- loop back to L18
  end
  -- loop back to L29
  -- loop back to L45
  return
  -- loop back to L46
end

-- block 84: 13 instructions
local function block84(...)
  if (k451) then
    -- loop back to L13
  end
  while true do
    return k451
    return
    -- loop back to L4
  end
  -- loop back to L7
end

-- block 85: 54 instructions
local function block85(...)
  v1 = k451(closure(0))
  goto L39
  while true do
    goto L24
    while true do
      return k471
      while true do
        -- loop back to L53
        goto L26
        -- loop back to L14
        v2 = k665[k535](u724)
        v3 = call_frame(0, 1)
        return
        goto L35
        if not (u725) then goto L53 end
        -- loop back to L19
      end
      v4 = k568(u725)
      -- loop back to L33
      -- frame: collect the arguments pushed so far
      u726 = {}
      u727 = {}
      u685 = {}
      u728 = v4 == k465
      if not (u343) then goto L33 end
      -- loop back to L32
      return
      if not (u343) then goto L14 end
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
  if u729 then
    -- loop back to L135
    while true do
      u730 = {}
      u731 = not u729
      -- loop back to L96
      if (u411) then
        goto L31
        -- loop back to L59
        v1 = u411(closure(0))
        -- frame: collect the arguments pushed so far
        -- loop back to L100
        v2 = ?(?, u411[k672] ~= nil)
        -- loop back to L39
        goto L32
      end
      if u732[k673] then goto L5 end
    end
    -- loop back to L120
    u733 = u732[k673]
    -- loop back to L17
    -- loop back to L131
    while true do
      v3 = v2(lad, k485, k567, true)
      -- loop back to L25
      v4 = v3()
      goto L68
      u734 = {}
      -- loop back to L110
      goto L85
      -- loop back to L124
      -- loop back to L89
      return
      -- loop back to L43
    end
    v5 = g74()
    -- loop back to L45
  end
  if not (g75) then goto L59 end
  goto L140
  v6 = v5(k448, k640, k609, true)
  -- loop back to L54
  u735 = {}
  u736 = {}
  u737 = v6
  u738 = {}
  if not (u739) then goto L13 end
  goto L138
  u740 = u739
  if (u741) then
    goto L129
    -- loop back to L5
    u742 = {}
    -- loop back to L34
    -- loop back to L78
  end
  return u743
  -- loop back to L70
  -- loop back to L13
  return false
end

-- block 88: 18 instructions
local function block88(...)
  goto L7
  {}[k478] = g62
  goto L16
  return
  k448[true] = nil
  v1 = g4(k451)
  return
end

-- block 89: 2764 instructions
local function block89(...)
  goto L1989
  while true do
    k674[k675] = u744
    -- loop back to L1937
    v1 = ?(?, k674, u745)
    -- loop back to L320
    v2 = ?(?, v1)
    ?[?] = v2
    goto L170
    -- loop back to L2589
    v3 = u746[k676](k677[k678], nil)
    u747 = {}
    u748 = v3
    -- loop back to L2652
    k679[k680] = k681
    -- loop back to L2155
    nil[u749] = k682
    -- loop back to L1020
    -- loop back to L594
    v4 = k683[k684](k685)
    -- loop back to L1138
    u750[k686[false]] = v4
    -- loop back to L717
    k687[k688] = k689
    -- loop back to L449
    -- loop back to L287
    -- loop back to L833
    v5 = ?(u746[k676], k679, true[k690][k85])
    ?[?] = v5
    goto L220
    k691[{}] = true
    -- loop back to L898
    -- loop back to L814
    u751[k692] = u752
    -- loop back to L1456
    -- loop back to L2738
    v6 = false[k693]({}, closure(25))
    -- loop back to L761
    k694[{}] = v6
    -- loop back to L1635
    -- loop back to L2001
    v7 = u753(k695[k696], k697, k698[k699], k700)
    u754[u755][k670][u756] = v7
    -- loop back to L944
    while true do
      if not (u757 == nil) then goto L1007 end
      -- loop back to L1217
      -- loop back to L722
      false[k701] = false
      -- loop back to L1901
      -- loop back to L2597
      v8 = u757 == nil[u758[k702]](k703, closure(12))
      -- loop back to L1887
      -- loop back to L655
      v9 = u759[k704](g76)
      -- loop back to L143
    end
    v10 = k705(u760[k706])
    -- loop back to L1045
    u759[k704][k707][v9] = v10
    -- loop back to L2052
    k415[k708] = k709
    -- loop back to L313
    v11 = u761(v8)
    v12 = k710[k711](k712)
    u762 = {}
    goto L204
    u763 = v12
    -- loop back to L1913
    v13 = k713(u764)
    -- loop back to L2515
    v13[k714] = true
    -- loop back to L2020
    -- loop back to L948
    -- loop back to L1706
    -- loop back to L625
    u765 = {}
    u766 = u767 ~= k715
    -- loop back to L1565
    -- loop back to L307
    -- loop back to L2422
    v14 = k716(k717)
    u768 = {}
    u769 = v14
    -- loop back to L1404
    u770[k718[k719]] = k720[k721]
    -- loop back to L6
  end
  while true do
    v15 = u771(k722)
    -- loop back to L1881
    v15[{}] = {}
    -- loop back to L186
    -- loop back to L1745
    -- loop back to L1030
    {}[{}] = k664 .. k723
    -- loop back to L2105
    u772 = k724
    -- loop back to L2406
    while true do
      v16 = u773[k725][k726](u773[k725])
      -- loop back to L467
      -- loop back to L2121
      v17 = v16(k727, k728, k729, k519[k730][k731])
      -- loop back to L300
    end
    if k732 then goto L1026 end
    -- loop back to L1725
    {}[k732] = false
    -- loop back to L1287
    v18 = v17({}, {}, u774, k733)
    k734[u775] = v18
    -- loop back to L2149
    u776[k735] = u777
    -- loop back to L2304
    -- loop back to L2095
    -- loop back to L261
  end
  while true do
    -- loop back to L721
    while true do
      v19 = u778[k736](true, k737, k738, k739)
      nil[k740] = v19
      -- loop back to L154
      v20 = u779(k741, k742, k743)
      k744[true] = v20
      v21 = k745(closure(3))
      goto L398
      k746[u780[k747]] = v21
      -- loop back to L647
      v22 = closure(21)(k748, k749, k750, k751)
      -- loop back to L1532
      -- loop back to L767
      v23 = k752[k753](v22, closure(13))
      -- loop back to L1551
      -- loop back to L801
      v24 = false[false](k754)
      u781 = {}
      u782 = v24
      -- loop back to L2233
      v25 = {}(k755, u783)
      -- loop back to L970
      -- loop back to L743
      v26 = u784[k756](u785, k757, k758, k759)
      u786 = {}
      u787 = v26
      -- loop back to L1180
      u784[k756][u788] = true
      -- loop back to L251
      -- loop back to L61
      -- loop back to L2689
      if u789 then goto L536 end
      -- loop back to L1187
      u790 = {}
      -- loop back to L1089
      -- loop back to L2325
      u791 = {}
      u792 = u793
      -- loop back to L1258
      -- loop back to L363
    end
    -- loop back to L887
    -- loop back to L2472
    -- loop back to L1682
    -- loop back to L1345
    v27 = k760[k761](k762)
    -- loop back to L1409
    -- loop back to L2267
    u794 = {}
    u795 = closure(22)
    -- loop back to L2634
    if u796 then goto L2274 end
    -- loop back to L1673
    -- loop back to L11
    v28 = k93[k763](k764, k765)
    -- loop back to L2364
    u797 = {}
    u798 = v28
    -- loop back to L36
    return u799
    -- loop back to L1605
    v29 = k766[k767](k768)
    -- loop back to L1782
    v30 = v29(k769)
    -- loop back to L1488
    -- loop back to L468
    u800[k770] = u801
    -- loop back to L276
    while true do
      {}[{}] = k771
      -- loop back to L989
      -- loop back to L750
      v31 = k772[false](k773[k774])
      -- loop back to L2383
      v32 = k775(v31, k776[k777], true)
      u503[u802] = v32
      -- loop back to L2355
      true[k778] = k779
      -- loop back to L1334
      v33 = v30(u803, k605, k780, k781)
      -- loop back to L563
    end
    k782[u804][k783] = v33
    -- loop back to L914
    -- loop back to L373
    -- loop back to L2523
    -- loop back to L870
    -- loop back to L2200
    if not false then goto L1238 end
    -- loop back to L1196
    false[false] = k784
    -- loop back to L2347
    v34 = u805[k785](k786, u806)
    -- loop back to L416
    -- loop back to L1832
    v35 = k787[k788][k789](k790)
    -- loop back to L826
    v36 = v35(u784, closure(17))
    -- loop back to L2090
    -- loop back to L1152
    -- loop back to L2055
    -- loop back to L1309
    k791[k792] = {}[k793][k794]
    k795[{}] = {}
    -- loop back to L67
    nil[u807] = k796
    v37 = u216(true, true, k797)
    -- loop back to L2371
    nil[v37] = {}
    -- loop back to L360
  end
  while true do
    v38 = u808({}, {}, k798, k799)
    u809[k800][k801][k802] = v38
    -- loop back to L1237
    -- loop back to L624
    -- loop back to L2713
    if k803 then goto L1075 end
    -- loop back to L1661
    k803[k245] = k804
    -- loop back to L2140
    v39 = k805[k806](k807, k808, k809, k279)
    -- loop back to L698
    v39[k810] = k811
    -- loop back to L1624
    -- loop back to L706
  end
  -- loop back to L646
  while true do
    k812[k813][k814] = u810
    goto L1763
    v40 = k646(k815)
    u811 = {}
    u812 = v40
    -- loop back to L2686
    -- loop back to L458
    true[nil] = u813
    -- loop back to L674
    v41 = k816(k426)
    u814 = {}
    goto L1964
    u815[u816] = v41
    -- loop back to L628
    while true do
      u817[false] = false
      u818[k817] = k818
      u819[k819] = u820
      -- loop back to L2622
      while true do
        v42 = k820(k821[k822])
        -- loop back to L1262
        u821 = {}
        u822 = v42 == k823
        -- loop back to L1866
        while true do
          -- loop back to L284
          v43 = k167(u758, closure(19))
          -- loop back to L461
          v44 = k824(u823, {}, {}, v43)
          u824 = {}
          u825 = v44
          -- loop back to L811
        end
        -- loop back to L509
        -- loop back to L582
        -- loop back to L2500
        v45 = k476(k825, {}[{}], {}[{}][k826], k827)
        k828[k829][k828[k829]] = v45
        u826[k830] = false
        -- loop back to L1634
        k831[k832][k833] = u827
        -- loop back to L2136
        u828[k258] = k834
        -- loop back to L253
        k835[k836][k837] = k838[k839]
        u829[k840] = k841
        -- loop back to L1749
        v46 = u830[k842](k843, k844)
        -- loop back to L1437
        -- loop back to L421
        -- loop back to L2254
        v47 = k845(u831)
        -- loop back to L613
        v47[k846] = k847
        -- loop back to L1729
        k848[closure(23)[k849]] = k850
        -- loop back to L1366
        k851[k852][k853] = false
        -- loop back to L635
        v48 = k333[k854](k855, k856, k857, k858)
        u832[k859] = v48
        -- loop back to L2331
        -- loop back to L2050
        u833[k860] = k861
        -- loop back to L2375
        u834 = {}
        -- loop back to L1907
        {}[u127] = u758
        -- loop back to L2082
        u835 = {}
        u836 = closure(4)
        -- loop back to L797
      end
      while true do
        v49 = k862(k863, u837)
        -- loop back to L2712
        -- loop back to L1509
        v50 = g77(k864, k865, k866, k867)
        -- loop back to L44
        -- loop back to L2228
        -- loop back to L923
        -- loop back to L2420
        -- loop back to L1693
        -- loop back to L1735
        if not (nil[k868]) then goto L625 end
        -- loop back to L238
        nil[k868][k869] = k870
        -- loop back to L561
        u838 = {}
        u839 = k871[k872] .. k873 .. k874
        if not (k875) then goto L2332 end
        goto L1074
        k876[k877] = k875
        -- loop back to L1155
        if not (k177) then goto L2262 end
        -- loop back to L1562
        v51 = k878(k879, k880, k177, k881)
        k882[k883] = v51
        -- loop back to L1132
        {}[{}] = k884
        -- loop back to L1414
        u840 = {}
        u841 = k885
        -- loop back to L2321
        v52 = u842(k886, k887, k888[k889], k890)
        u843 = {}
        u844 = v52
        -- loop back to L1253
        -- loop back to L2249
        if not (k891 == k892) then goto L2037 end
        -- loop back to L1210
        -- loop back to L2461
        k893[k894 ~= k891 == k892] = true
        -- loop back to L1499
        v53 = k895[k896](k76, u845)
        u846[k897] = v53
        -- loop back to L1571
        -- loop back to L2332
        u847 = {}
        u848 = false
        -- loop back to L178
        -- loop back to L257
        -- loop back to L953
      end
      u849 = closure(10)
      if not (nil) then goto L1558 end
      -- loop back to L545
      v54 = k898[k899](u850, g78, k900, k901)
      -- loop back to L2165
      v54[k902] = k903
      -- loop back to L323
      -- loop back to L816
      v55 = k904[k905](k906, k907[k908][k909], k910[k911][k912])
      k913[k914] = v55
      goto L1244
      u851 = {}
      u852 = u853
      -- loop back to L114
      while true do
        -- loop back to L2037
        -- loop back to L1298
        v56 = u854[k915](k530)
        -- loop back to L239
        nil[true] = nil + u855 * k916[k917] ~= k918 .. v56 .. {}
        -- loop back to L2720
        -- loop back to L2517
        -- loop back to L1597
        -- loop back to L1869
        v57 = true[k919](k920)
        -- loop back to L1979
        v58 = k921(k496, k922, v57, k923)
        u856 = {}
        u857 = v58
        -- loop back to L2292
        -- loop back to L1238
        v59 = k924[k925](k926, k927)
        -- loop back to L675
        -- loop back to L1147
      end
      -- loop back to L575
      v60 = k928(g79, k929, k930, k931)
      true[true] = v60
      -- loop back to L433
      -- loop back to L1536
      -- loop back to L2697
      if k932 then goto L287 end
      -- loop back to L71
      -- loop back to L2555
      -- loop back to L540
      v61 = k657(k933)
      -- loop back to L2191
      if not (nil) then goto L2286 end
      -- loop back to L1963
      -- loop back to L2339
      k934[k935] = {}
      u858[k936] = k453
      -- loop back to L2679
      -- loop back to L2218
      u859 = {}
      u860 = {}
      -- loop back to L2013
      -- loop back to L1582
      k937 < u861[k938[k939]] = k940
      -- loop back to L1943
      k941[k431] = k942
      -- loop back to L1050
      -- loop back to L2067
      -- loop back to L2040
      v62 = k943(u862[k944], k945)
      k946[u863] = v62
      -- loop back to L1428
      k947[k948][k949] = k950
      -- loop back to L608
      v63 = k503(true, true, k951)
      -- loop back to L379
      v63[k952] = false
      u864[k256] = true
      k953[false] = nil
      u865[k954] = u866
      -- loop back to L1803
      v64 = k955(k956, u867)
      u868 = {}
      u869 = v64
      -- loop back to L931
      u870[k957] = k958
      -- loop back to L2398
      u871 = {}
      u872 = u873
      -- loop back to L779
    end
    v65 = k959(u874, u875)
    u876 = {}
    u877 = v65
    u878[k960] = u879
    u880[k961] = k962
    -- loop back to L1342
    v66 = u881(k963, u882)
    u883 = {}
    u884 = v66
    -- loop back to L1003
    k964[u885] = {}
    goto L1677
    while true do
      v67 = k965(k966, k967)
      k968[false] = v67
      -- loop back to L455
      goto L1530
      -- loop back to L132
      -- loop back to L1010
      while true do
        if not (k91 == k969) then goto L2461 end
        goto L1525
        -- loop back to L693
        {}[k970] = {}[{}][k971]
        -- loop back to L1042
        if not (k972) then goto L514 end
        goto L1657
        v68 = k973(k972, g80)
        if v68 then goto L2295 end
        -- loop back to L2531
        u886 = {}
        u887 = closure(0)
        -- loop back to L172
        -- loop back to L1048
        while true do
          -- loop back to L2262
          v69 = u758[k974][k975](k976, u888)
          -- loop back to L1654
          v68[k977] = v69
          -- loop back to L1358
          u889[u890] = k978
          -- loop back to L862
          -- loop back to L160
          -- loop back to L112
          -- loop back to L1527
        end
        k979[k980] = k390
        -- loop back to L726
        v70 = g81[u891](k981, u892)
        u893 = {}
        u894 = v70
        -- loop back to L1940
        while true do
          u895[k982] = k983
          -- loop back to L107
          v71 = u896[k984](u896[k984], k985, k986)
          -- loop back to L180
          k987[{}][closure(14)] = v71
          -- loop back to L596
          v72 = k988[k581](k989, k990, k991)
          -- loop back to L1026
          v73 = v72(k992, k993)
          -- loop back to L2477
          v74 = u897(v73, u898)
          u899 = {}
          u900 = v74
          -- loop back to L1801
          v75 = k994(u759, k987[{}][k995], k996)
          v76 = k91 == k969(u901, v75, k997)
          u902 = {}
          u903 = v76
          -- loop back to L131
          -- loop back to L2334
          if k998 then goto L468 end
          -- loop back to L557
          u904[k999] = false
          -- loop back to L891
          -- loop back to L2387
          k1000[k1001][k1002] = k1003
          -- loop back to L266
          v77 = u905(k1004, u906, {}, k1005)
          u907[k1006][k998] = v77
          -- loop back to L2066
          -- loop back to L13
          v78 = k1007()
          -- loop back to L514
          -- loop back to L1075
          v79 = k1008(k1009, k1010)
          k1011[k1012][k1013] = v79
          -- loop back to L2046
          -- loop back to L2675
          -- loop back to L2699
          v80 = k1014[k1015](k1016, k1017, k1018)
          -- loop back to L1270
          v81 = k1019[k1019[k1020]][v80](k1021)
          -- loop back to L1835
          -- loop back to L521
          v82 = k1022(k1023[k1024])
          u908 = {}
          u909 = {}
          -- loop back to L1578
        end
        false[false] = u910
        -- loop back to L1394
        v83 = k266[k1025](k1026, k344, k1027, k1028)
        u907[v82] = v83
        -- loop back to L2537
        -- loop back to L1593
        u911[k1029] = u912
        -- loop back to L734
        -- loop back to L2548
        u913 = {}
        u914 = k511
        -- loop back to L2317
        return
        -- loop back to L839
        u915[k1030] = u916
        -- loop back to L56
        -- loop back to L327
        while true do
          u917 = closure(5)
          u918 = {}
          -- loop back to L2006
          v84 = k1031(k1032, k1033, k1034, k352)
          k1035[k1036][k1037] = v84
          -- loop back to L965
          u919 = {}
          u920 = true[k1038]
          -- loop back to L590
          v85 = true(true, closure(11))
          -- loop back to L2733
          -- loop back to L882
          u921 = {}
          u922 = {}
          u923 = {}
          u924 = k1039
          u925 = k1040
          u926 = k1041
          u927 = {}
          u928 = {}
          u929 = {}
          -- loop back to L1765
        end
        u930[k1042] = u931
        -- loop back to L572
        -- loop back to L76
        u932 = {}
        u933 = k1043[k1044][k1045]
        -- loop back to L1202
        goto L1848
        v86 = u934(k1046, false, u935[k1047][k1048])
        true[v85] = v86
        -- loop back to L84
        -- loop back to L498
        -- loop back to L1088
        v87 = k1049(u936[k1050])
        -- loop back to L1476
      end
      v88 = k1051(k1052[k1053], k1052[k1053], v87, k1054)
      u937 = {}
      u938 = v88
      -- loop back to L1190
      if k1055 then goto L510 end
      -- loop back to L2672
      v89 = k1055[k1056](k1057, closure(15))
      -- loop back to L487
      -- loop back to L75
      -- loop back to L1100
      v90 = k1058(k1059[k1060], closure(16))
      goto L1924
      k1061[v90] = k1062
      -- loop back to L1370
      v91 = true(k1063)
      -- loop back to L531
      u939 = {}
      u940 = v91
      u941 = {}
      -- loop back to L940
      -- loop back to L2185
      k1064[k1065] = u942
      -- loop back to L503
      v92 = k1066(k1067, u943)
      u944 = {}
      u945 = v92
      goto L1998
      {}[closure(1)] = u946
      u947[k1068] = u948
      -- loop back to L1324
      -- loop back to L2286
      u949 = {} ~= k1069
      u950[k1070] = k1071
      -- loop back to L994
      -- loop back to L458
      -- loop back to L28
      -- loop back to L1664
      v93 = k1072(k1073[k1074], k1075, k1076)
      v94 = {}(k1077, v93, k1078)
      -- loop back to L1736
      u951 = closure(6)
      u952 = {}
      -- loop back to L291
      if not (closure(7)) then goto L320 end
      -- loop back to L1692
      v94[closure(7)] = k1079
      v95 = false(nil, k366, k1080)
      -- loop back to L1584
      if not (v95) then goto L2609 end
      -- loop back to L2759
      v96 = k1081(v95, u953)
      -- loop back to L1174
      -- loop back to L666
      -- loop back to L1446
    end
    k1082[k1083][k1084] = k1085
    -- loop back to L2432
    v97 = k1086(k1087, u954)
    v96[k451] = v97
    -- loop back to L1618
    -- loop back to L479
    k1088[nil] = k83
    u784[k1089] = k1090
    goto L2282
    v98 = k1091(k1092)
    -- loop back to L59
    -- loop back to L837
    v99 = k1093(u955[k1094], k1095, k1096, true)
    v98[k1097] = v99
    -- loop back to L1224
    k1098[k1099][k1100] = u956
    -- loop back to L1170
    v100 = k1101[u957][k1102](k1101[u957], closure(9))
    -- loop back to L1859
    v101 = k1103[k1104](u958, v100, u216, k1105)
    u959[k1106] = v101
    u960[k1107] = k1108
    -- loop back to L1817
    v102 = nil(k1109, u961)
    -- loop back to L1855
    -- loop back to L1771
    u962[k1110] = u963
    -- loop back to L1473
    -- loop back to L1463
    v103 = k1111[k1112](k1113, k1114)
    k1115[k1116][k1117] = v103
    -- loop back to L1715
    u964 = {}
    u965 = k1118[k1119]
    -- loop back to L435
    -- loop back to L1645
    u966 = {}
    u967 = {}
    u968 = {}
    u969 = false
    u970 = false
    u971 = k1120
    -- loop back to L894
    v104 = k1121[k1122](k1123, k1124, k1125, k1126)
    u127[u758[k1127]] = v104
    -- loop back to L2647
    while true do
      u972[k1128] = k1129
      v105 = k1130(u973, k1131, k1132)
      -- loop back to L548
      -- loop back to L159
      v105[v105[k1133]][k1134] = k1135[{}]
      goto L2312
      while true do
        k1136[k1137][v105[v105[k1133]]] = k1138
        u974[k1139] = k127
        -- loop back to L2747
        v106 = u975(v102, closure(24))
        -- loop back to L1558
        k1140[k1141] = k1142
        -- loop back to L1269
        -- loop back to L1847
        -- loop back to L1061
        -- loop back to L2505
        -- loop back to L2569
        v107 = k639(u976)
        u977 = {}
        u978 = v107
        -- loop back to L2221
      end
      if k1143 then goto L1926 end
      -- loop back to L2416
      while true do
        v108 = u979(k1143)
        if v108 then goto L948 end
        -- loop back to L226
        v109 = k580(true, v108)
        -- loop back to L483
        u980 = {}
        u981 = nil
        -- loop back to L27
        v110 = u784(k1144, k1145[k1146][k1147])
        k1148[k1149][k1150][v109] = v110
        -- loop back to L978
        if not (u982) then goto L722 end
        -- loop back to L151
        -- loop back to L1117
        v111 = u127(u758[k1151])
        u983 = v111
        -- loop back to L983
        v112 = k1152(nil)
        u984 = {}
        u985 = v112
        -- loop back to L2565
        -- loop back to L230
        -- loop back to L662
        -- loop back to L2264
      end
      -- loop back to L2204
    end
    -- loop back to L2467
    if not (k1153[k1154]) then goto L2515 end
    -- loop back to L216
    v113 = k1155(k1153[k1154])
    u986 = {}
    u987 = v113
    -- loop back to L2638
    k1156[{}] = u988
    -- loop back to L745
  end
  u278[k1157] = false
  -- loop back to L903
  u784[k1158] = k1159
  -- loop back to L1948
  k1160[nil] = u51
  goto L2457
  -- loop back to L192
  u989[k1161] = u990
  -- loop back to L857
  -- loop back to L1007
  v114 = {}(u991, k1162, k1163[k1163[k1164] == u992][k1165])
  u993[k1166][{}] = v114
  u994[k1167] = true
  goto L2546
  k1168[k1169] * k1170[u995] = k1171
  goto L2475
  v115 = k1172[k1173[k1174]](k1175, closure(8))
  -- loop back to L2116
  -- loop back to L1926
  -- loop back to L739
  v115[u853[{}]] = k1176[k1177]
  goto L2628
  u996[k1178] = k1179
  -- loop back to L247
  while true do
    u759[k1180] = k1181
    false[k1182] = u997
    -- loop back to L974
    v116 = u998[u999](k1183)
    u1000 = {}
    u1001 = v116
    -- loop back to L938
    if not (k1184) then goto L1619 end
    -- loop back to L2764
    -- loop back to L2241
    -- loop back to L1910
    v117 = k1185[k1186[k1187]][k1188](k1189, u1002)
    -- loop back to L2245
    k1184[k1185[k1186[k1187]]] = v117
    v118 = k1190[k1191](k1192)
    u1003 = {}
    u1004 = v118
    u759[k1193] = k1194
    -- loop back to L2443
  end
  while true do
    u1005[u1006] = nil
    -- loop back to L1308
    v119 = nil(k1195, closure(18))
    -- loop back to L91
    v119[u979] = k1196
    -- loop back to L1600
    if not (k1197) then goto L1881 end
    -- loop back to L354
    v120 = k1198[k1199](u1007, k1200[k1201], k1197)
    k1202[u982] = v120
    -- loop back to L1106
    v121 = k1203(u1008, k1204, k1205)
    -- loop back to L998
    -- loop back to L2295
    v122 = {}[{}](k1206, k1207, k1208, k1209)
    k1210[k1211] = v122
    -- loop back to L491
    -- loop back to L1161
    v123 = u1009(k1212, u1010, k307, k1213)
    k1214[v121] = v123
    -- loop back to L1230
    goto L2556
    v124 = k1215[k1216[false][k1217]](k1218, k1219, k1220)
    u1011[k1221] = v124
    -- loop back to L2253
    -- loop back to L2492
  end
  v125 = k1222({})
  -- loop back to L990
  while true do
    v125 == k1223[k1224] = false
    -- loop back to L2130
    u1012 = {}
    u1013 = {}
    u1014 = k4[k1225][k371]
    u1015 = k1226
    -- loop back to L1512
    v126 = u1016[{}](u1017, u1018)
    -- loop back to L401
    if u759[k1227][k1228] then goto L801 end
    -- loop back to L405
    -- loop back to L730
    {}[{}] = k1229
    -- loop back to L335
    if not (k1230 == k368) then goto L983 end
    -- loop back to L960
    k1231[k1232] = k445
    -- loop back to L1084
    -- loop back to L389
    v127 = k1233[k1234][k1235]({}, k1236)
    u1019 = {}
    u1020 = nil
    -- loop back to L1502
    -- loop back to L510
    v128 = k1237({}, k1238)
    -- loop back to L2274
    v128[k1239] = k1240
    -- loop back to L95
    v129 = k1241[k1242](k1243, k1244)
    false[{}] = v129
    -- loop back to L617
    v130 = u1021(k1245, v127)
    false[nil] = v130
    -- loop back to L1686
    v131 = k1246(k1247, k1248, k1249, k1250)
    -- loop back to L770
    v132 = u759[k1227][u759[k1227][k1228]](k1251, v131)
    u758[k1252][v126] = v132
    -- loop back to L526
    -- loop back to L1795
    v133 = u1022(k1253, k1254, false[k1255], false[k1255][k1256])
    {}[u1023] = v133
    -- loop back to L2575
  end
  u1024[k1257] = u1025
  -- loop back to L762
  -- loop back to L2213
  k1258[u216] = k1259
  -- loop back to L441
  u1026[k405] = u1027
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
    -- loop back to L10
  end
  while true do
    if u1028 then goto L38 end
    -- loop back to L37
    if u1029 then goto L26 end
  end
  -- loop back to L19
  while true do
    return
    -- loop back to L16
    v1 = u1028(u1029, k460[k670], k478)
    v2 = g32(u1030, k557, v1, u1031)
    -- loop back to L31
  end
end

-- block 91: 143 instructions
local function block91(...)
  v1 = k598(u370)
  goto L15
  while true do
    if not (k635) then goto L83 end
    goto L67
    while true do
      if not (v1) then goto L8 end
      -- loop back to L86
      if (? == v1) then
        goto L38
        -- loop back to L73
        while true do
          v2 = u342({}, k629, k1260)
          return
          -- loop back to L23
        end
        goto L43
        return
      end
      if not false then goto L59 end
      -- loop back to L120
      -- loop back to L10
    end
    while true do
      -- loop back to L111
      -- loop back to L83
      if not (k585) then goto L90 end
      -- loop back to L99
      -- loop back to L32
      goto L79
      v3 = lad[k1261[k613]](u1032, u1033, u1034)
      v4 = k1262(v3, k883)
      u1035 = {}
      u1036 = v4
      -- loop back to L55
    end
    v5 = #u342 == k536(false, u1037, k672)
    return
    goto L90
    -- loop back to L8
  end
  -- loop back to L72
  while true do
    u1038 = k533
    if not (u1039) then goto L10 end
    -- loop back to L49
    -- loop back to L22
    v6 = true(k1263, true, k1264)
    v7 = true(v6, k436)
    goto L127
    goto L123
    v8 = k718[k664](u1040, k477, k1265)
    -- loop back to L59
    u1041 = {}
    u1042 = v8 == k448
    v9 = k457[k1266](u1043, k1267, k1268)
    v10 = false(v9, k532)
    u1044 = {}
    -- loop back to L91
  end
end

-- block 92: 78 instructions
local function block92(...)
  goto L40
  while true do
    v1 = call_frame(0, 1)
    -- frame: collect the arguments pushed so far
    goto L13
    while true do
      goto L13
      v2 = true(v1, {})
      if v2 == nil then goto L78 end
      -- loop back to L28
      -- loop back to L12
      if not (v2) then goto L12 end
    end
    goto L34
    -- loop back to L62
    v3 = u492[k55](u492)
    -- loop back to L16
    goto L42
    -- append the frame results to k477
    v4 = k477({})
    -- loop back to L7
  end
  while true do
    goto L53
    v5 = u204[k563](u204)
    goto L56
    while true do
      return
      v6 = {}(lad, k598)
      u1045 = {}
      u1046 = v6
      goto L70
      v7 = v3(k457, u1047)
      u1048 = {}
      u1049 = v7
      -- loop back to L19
      if not false then goto L56 end
    end
    -- loop back to L51
  end
  -- loop back to L57
end

-- block 93: 12 instructions
local function block93(...)
  v1 = k609[k451](k361)
  g1[k604] = v1
  return
end

-- block 94: 15 instructions
local function block94(...)
  goto L14
  while true do
    k447[k361] = k451
    return
    v1 = g22({})
    -- loop back to L8
  end
end

-- block 95: 54 instructions
local function block95(...)
  v1 = k451(g68)
  v2 = call_frame(0, 1)
  -- frame: collect the arguments pushed so far
  goto L12
  while true do
    v3 = g15(false, v2)
    if not (v3 == nil) then
      -- loop back to L46
    end
    return
    while true do
      goto L24
      v4 = ?(?, ?, ?, lad + lad - v3 * g82 + g51)
      ?[?] = v4
      -- loop back to L35
      -- loop back to L21
    end
    v5 = u1050(k536)
    -- loop back to L12
  end
  v6 = ?(?, k532, k477)
  -- loop back to L32
  goto L54
  -- loop back to L31
end

-- block 96: 160 instructions
local function block96(...)
  if not (u684[k1269]) then goto L116 end
  goto L102
  while true do
    v1 = ?(?, ?, ?)
    -- loop back to L142
    -- loop back to L158
    v2 = g83(false, false, u342)
    v3 = true[nil](k1270)
    goto L36
    goto L55
    v4 = k1271()
    return
    -- loop back to L119
    -- loop back to L159
    -- loop back to L82
    {}[k1272] = k612
    -- loop back to L6
  end
  while true do
    v5 = k1273(g84, u479)
    -- loop back to L118
    v6 = v5[k1274](k455)
    goto L76
    goto L93
    -- loop back to L124
    while true do
      v7 = v2(v2, g5, u374[k413], k536[k1275], k1276[closure(0)][k1277])
      -- loop back to L46
      k457[nil] = v7
      -- loop back to L80
    end
    -- loop back to L47
    -- loop back to L51
    k608[k1278] = k456
    -- loop back to L19
    -- loop back to L59
  end
  return
  while true do
    if not (u492 == u342) then goto L47 end
    -- loop back to L101
    while true do
      goto L144
      -- loop back to L67
      v8 = u1051(k1279)
      goto L139
      v9 = v8(g85, u1052)
      -- loop back to L37
      {}[k1280] = k493
      v10 = k460[k1281](true, true, g86)
      -- loop back to L64
      -- loop back to L96
      v11 = k1282[{}](v10[k1283])
      -- loop back to L18
      u1053[k704][v10] = v11
      v12 = k624(g87)
      v13 = call_frame(0, 1)
      -- frame: collect the arguments pushed so far
      -- loop back to L159
      -- loop back to L116
    end
    -- loop back to L131
    v14 = g88(v13[k619], k1284)
    if v14 == nil then goto L93 end
    -- loop back to L108
  end
end

-- block 97: 5 instructions
local function block97(...)
  v1 = k451(closure(0))
  return
end

-- block 98: 12 instructions
local function block98(...)
  goto L12
  while true do
    v1 = g1[k361](?)
    return
    -- loop back to L6
  end
end

-- block 99: 700 instructions
local function block99(...)
  if (u1054) then
    goto L62
    while true do
      v1 = ?(?, ?, ?, u1054)
      ?[?] = v1
      -- loop back to L592
      while true do
        v2 = ?(?, u1055, k1285)
        -- loop back to L633
        -- loop back to L582
        u1056 = k1286
        -- loop back to L303
        if not (k1287 < u1057) then goto L407 end
        -- loop back to L504
        k1288[k1289][k1290] = k1291
        -- loop back to L272
        -- loop back to L168
        k1292[k1293][k1294] = u680
        goto L70
        ?[v2] = v2
        -- loop back to L307
        -- loop back to L403
        -- loop back to L245
        -- loop back to L655
        -- loop back to L546
        u1058[k1295] = u1059
        -- loop back to L556
        -- loop back to L605
        -- loop back to L239
        {}[k1296] = k1297
        -- loop back to L9
      end
      v3 = u1060(k1298, u1061, u1062, k1299)
      v3[true] = nil
      -- loop back to L435
      -- loop back to L660
      goto L181
      v4 = u1063(k1300, k1301, k1302[k853], -k1303)
      k1304[u1064] = v4
      goto L205
      u1065[k1305] = k1306
      -- loop back to L38
      -- loop back to L696
      k1307[k1308] = u1066
      {}[k1309] = u1067
      -- loop back to L520
      while true do
        v5 = k1310(k533, u639)
        -- loop back to L79
        k1311[k1312] = k1313
        v6 = k1314[k1315](k1316, u1068, v5)
        -- loop back to L358
        v6[v6] = k1317
        u494[k1318] = k497
        -- loop back to L40
        -- loop back to L678
        v7 = k1319(k1320, k1321)
        -- loop back to L542
        v8 = k1322[v7](k1323, k1324, k1325)
        -- loop back to L438
        -- loop back to L138
      end
      nil[k1326] = v8[k1327[k1328]]
      -- loop back to L4
    end
    goto L497
    while true do
      k1329[k1330][k1331] = k1332
      goto L365
      while true do
        v9 = k1333(k1334, u1069, k1335, u1070)
        k1336[k1337] = v9
        goto L384
        while true do
          -- loop back to L422
          v10 = {}({}, {}, k1338)
          u639[k1339] = v10
          -- loop back to L30
          -- loop back to L53
          u1071[k1274] = k1034[k1340]
          -- loop back to L476
          v11 = k1341(u1072, k1342)
          k515[k1343][u1073] = v11
          -- loop back to L617
          goto L284
          v12 = k1344(k1345, u1074)
          u1075 = {}
          u1076 = v12
          -- loop back to L554
          -- loop back to L418
          -- loop back to L91
          v13 = k1346(k881[#k1347])
          -- loop back to L700
          -- loop back to L463
          -- loop back to L107
          k547[k472] = k1348
          -- loop back to L507
          v14 = u1077(u1078, u1079)
          u1080 = {}
          u1081 = v14
          -- loop back to L600
          -- loop back to L143
          -- loop back to L492
          v15 = k1349[k1350][k1351](g89, k532, u1082)
          goto L351
          -- loop back to L109
          -- loop back to L24
          v16 = #g90[g91](k570)
          -- loop back to L229
        end
        -- loop back to L516
        v17 = u1083(false, false)
        -- loop back to L57
        goto L457
        k478[k1352] = g92
        u1084[k1353] = k1354
        u1085[k599] = k1355
        -- loop back to L66
        -- loop back to L230
        v18 = g93()
        -- loop back to L125
        v19 = g94(u1086, k1356, k68)
        u1087[k539][k493][{}] = v19
        -- loop back to L119
        k1357[k1358] = k1359
        v20 = k1360(k1361, v17, k1362)
        -- loop back to L533
        while true do
          -- loop back to L623
          -- loop back to L165
          u1088 = {}
          u1089 = k1363[k1364]
          -- loop back to L539
          k1365[k486] = k77[k1366][k1367]
          -- loop back to L430
        end
        -- loop back to L211
      end
      v21 = g95false
      -- loop back to L317
      v22 = {}(k1368)
      u1090 = {}
      u1091 = v22
      -- loop back to L208
    end
    {}[u1092] = k1369
    u1093[k463] = u1094
    -- loop back to L179
    while true do
      v23 = k1370(false, v21)
      k451[k1371] = v23
      goto L602
      v24 = k1372[k1373](k1374, k411)
      u1095[k1375] = v24
      -- loop back to L252
      v20[k1376] = k1377[u1096][k1378]
      -- loop back to L382
      -- loop back to L290
      g96[k1379] = k1380
      -- loop back to L301
      v25 = k1381(k1382, k1383, k1384, true)
      -- loop back to L691
      u1097 = {}
      u1098 = v25
      -- loop back to L332
      v26 = k1385[{}](k1386)
      -- loop back to L89
      v27 = k1386[g97](k648)
      u1099 = {}
      -- loop back to L687
      g98[g99][k1387] = v27
      -- loop back to L347
      k1257[u1100] = k1388
      -- loop back to L371
      -- loop back to L148
      k1389[g100] = u1101
      u1102[k1390] = u1103
      -- loop back to L128
      v28 = k58(k1391[k1392], u1104)
      u1105 = {}
      u1106 = v28
      -- loop back to L446
      k1393[k1394] = k1395
      v29 = k1396[k896](k1397)
      u1107 = {}
      u1108 = nil
      -- loop back to L327
      v30 = u1109(v29, closure(0))
      -- loop back to L640
      -- loop back to L238
      -- loop back to L482
    end
    v31 = k54(k634, k1398)
    k1399[k1400[k1401]] = v31
    -- loop back to L676
    v32 = true(nil, u1110)
    v30[k1402[k1403]] = v32
    v33 = k1404[k1405](k1406)
    u1111 = {}
    -- loop back to L19
    -- loop back to L254
    v16[g101] = v33[k1407][k1408][k1409]
    -- loop back to L103
    v34 = nilfalse
    -- loop back to L18
    return
    {}[{}] = k1410
    -- loop back to L570
    v35 = u1112(k1130, k1411, k1412)
    goto L670
    v36 = k1413[v35](k1414, k1415)
    k1416[u1113] = v36
    -- loop back to L470
  end
  if k1417[k1418] then goto L438 end
  goto L686
  -- loop back to L562
  v37 = k1419[{}](k1417[k1418], k1420[k1421], k1422, k1423)
  k1424[k600] = v37
  -- loop back to L83
  -- loop back to L174
  u1114 = k1425
  -- loop back to L35
  k1426[u1115] = k1427
  -- loop back to L642
  u1116[k489] = k1428
  v38 = true({}, {}, k1429[k564])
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
  goto L42
  while true do
    v1 = g1(g65, k665, k531)
    ?[?] = v1
    goto L16
    while true do
      return
      v2 = k463(?)
      -- loop back to L10
    end
    ?[v2] = k451
    v3 = ?(?, ?, ?, g102)
    -- loop back to L12
    -- loop back to L6
  end
  -- loop back to L38
end

-- block 102: 29 instructions
local function block102(...)
  if (not g1) then
    goto L14
    while true do
      -- loop back to L26
      -- loop back to L25
      -- loop back to L8
    end
    v1 = nil(k478[k535])
    -- loop back to L10
  end
  return
  k478[v1] = nil
  v2 = k451(g103, g104, g105, g106)
  -- loop back to L21
end

-- block 103: 30 instructions
local function block103(...)
  goto L29
  while true do
    v1 = k538[k459](k538)
    -- loop back to L30
    v2 = v1(k631, k458, k618)
    goto L17
    g1[g65] = v2
    v3 = ?(?, ?, ?, g107)
    -- loop back to L9
  end
  -- loop back to L15
  return
end

-- block 104: 29 instructions
local function block104(...)
  goto L15
  v1 = k607[k451](k361, k665, k600)
  {}[k599] = v1
  goto L19
  v2 = ?(g1, g108, k540, g107)
  goto L27
  v3 = v2[k479](v2)
  return
end

-- block 105: 17 instructions
local function block105(...)
  goto L13
  while true do
    v1 = nil(k458, k534)
    return
    ?[?] = g1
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
      goto L13
      {}[k456] = g109
      -- loop back to L26
      v1 = g110[k451](g111)
      -- loop back to L35
    end
    return
    -- loop back to L5
  end
  v2 = ?(?, ?, not g112, g113)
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
      goto L25
      while true do
        g114[g115] = k477
        v2 = ?(?, ?, ?, g116)
        -- loop back to L34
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
      v1 = ?(?, ?, ?, not g1)
      v2 = v1[k456](v1)
      -- loop back to L32
      ?[k534] = g117
      -- loop back to L5
    end
    -- loop back to L15
    goto L36
    while true do
      return
      -- loop back to L31
    end
  end
  if g26 then goto L31 end
  -- loop back to L26
end

-- block 109: 33 instructions
local function block109(...)
  if (not g1) then
    goto L13
    v1 = ?(?, ?, not g1, g118)
    -- loop back to L23
    goto L14
  end
  if (not g104) then
    -- loop back to L33
  end
  while true do
    return
    v1[k534] = g119
    -- loop back to L6
    v2 = ?[v1](?)
    -- loop back to L16
  end
  -- loop back to L19
end

-- block 110: 21 instructions
local function block110(...)
  goto L11
  {}[{}] = k451
  v1 = g65(k456, {}, k534, g105)
  goto L19
  v2 = v1[k669](v1)
  return
end

-- block 111: 25 instructions
local function block111(...)
  goto L15
  {}[k451] = k466
  v1 = ?(g1, g108, k465, g120)
  goto L23
  v2 = v1[k458](v1)
  return
end

-- block 112: 12 instructions
local function block112(...)
  v1 = k466(closure(0))
  v2 = g63(k451, true)
  return
end

-- block 113: 16 instructions
local function block113(...)
  if (k451) then
    -- loop back to L15
  end
  while true do
    return
    -- loop back to L4
  end
  v1 = k530(g19)
  -- loop back to L10
end

-- block 114: 147 instructions
local function block114(...)
  g121 = true
  goto L139
  while true do
    v1 = ?(?, ?, ?, ?, ?[g67][k578])
    -- loop back to L88
    v2 = ?(v1, v1, k1430)
    -- loop back to L125
    -- loop back to L132
    {}[k1260] = k603
    goto L46
    v3 = k534(k1279, g122, false, nil, k491[k451][k1431])
    u1117 = {}
    u728 = v3
    -- loop back to L103
    while true do
      v4 = {}({})
      -- loop back to L82
      -- loop back to L56
    end
    -- loop back to L12
  end
  while true do
    v5 = g123(k1432, {}, {}[k670], g124, k1433[k490][k633])
    -- loop back to L66
    while true do
      v6 = g125[v5](v4)
      -- loop back to L29
      v6[k704] = k1283
      -- loop back to L18
      v7 = u1118[k562][false](u1118[k562])
      -- loop back to L34
      v8 = g126(closure(1))
      return
      -- loop back to L78
    end
    goto L122
    nil[k598] = k1434
    -- loop back to L74
  end
  {}[k779] = k1435
  -- loop back to L70
  v9 = k538(k1436)
  -- loop back to L111
  v10 = false[g127](k644)
  goto L144
  -- loop back to L114
  v11 = {}(closure(0))
  -- loop back to L97
end

-- block 115: 8 instructions
local function block115(...)
  v1 = g32[k451](g32)
  return
end

-- block 116: 14 instructions
local function block116(...)
  goto L13
  while true do
    return
    v1 = g32[k451](g32)
    -- loop back to L10
  end
end

-- block 117: 33 instructions
local function block117(...)
  if (k604) then
    goto L29
    while true do
      ?[?] = k604
      -- loop back to L20
      v1 = ?[?](k361)
      -- loop back to L4
    end
    -- loop back to L10
    return
    goto L32
  end
  if not (nil) then goto L20 end
  -- loop back to L19
end

-- block 118: 36 instructions
local function block118(...)
  goto L36
  while true do
    v1 = ?(?, g1, g22, k442)
    v2 = v1[k513](v1)
    return
    v3 = k470(k479, k665, nil)
    ?[v2[k612]] = v3
    -- loop back to L8
  end
  -- loop back to L27
end

-- block 119: 42 instructions
local function block119(...)
  goto L30
  while true do
    v1 = g63(k551)
    return
    while true do
      v2 = g27(v1, {}, {}, g120)
      goto L38
      -- loop back to L42
      v3 = k540(k531, k463, k451)
      v2[{}] = v3
      -- loop back to L19
    end
    -- loop back to L10
  end
  -- loop back to L32
end

-- block 120: 21 instructions
local function block120(...)
  if (not g1) then
    goto L17
    while true do
      return
      -- loop back to L5
    end
    v1 = g111()
    -- loop back to L6
    goto L20
  end
  if not ({}) then goto L5 end
  -- loop back to L8
end

-- block 121: 346 instructions
local function block121(...)
  if not (g1) then
    -- loop back to L262
    while true do
      v1 = g1(?)
      goto L78
      g128[k1437] = k1438
      -- loop back to L342
      if not (k1439[nil]) then
        -- loop back to L60
      end
      while true do
        v2 = k1439[nil][k1059](k1439[nil], k1440, k1441)
        u1119 = {}
        u1120 = v2
        -- loop back to L307
        v3 = g129(false, false, u342)
        u569 = {}
        -- loop back to L163
        v4 = v1(g107, u1121 == k1442, g130, v3)
        -- loop back to L123
        -- loop back to L94
        -- loop back to L31
      end
      return
      v5 = k586[k5]false
      -- loop back to L244
      -- loop back to L221
      k1443[k1444] = k483[k567]
      -- loop back to L325
      v6 = k1445(closure(0), {})
      -- loop back to L208
      v7 = g131(g132[k1446], g133, k1299)
      v5[k1447] = v7
      goto L99
      k1448[k704] = k1449
      v8 = v4[k1450](k551, {}, {}, g134)
      -- loop back to L205
      v9 = v8(v8, {})
      -- loop back to L206
      -- loop back to L8
    end
    v10 = v4[v4[k451]](?)
    goto L145
    -- loop back to L175
    -- loop back to L23
    v11 = k524(k242, k670)
    -- loop back to L337
    -- loop back to L193
  end
  while true do
    if not (k1451) then goto L23 end
    -- loop back to L61
    -- loop back to L306
    while true do
      k1452 = false
      -- loop back to L79
      u1122 = {}
      if not (u1123) then goto L154 end
    end
    -- loop back to L294
    v12 = k478({})
    -- loop back to L319
    v13 = k347(k1453[{}], v12, {})
    {}[g135] = v13
    goto L229
    goto L228
    goto L266
    while true do
      v14 = k456(k436[k1454])
      -- loop back to L89
      -- loop back to L194
    end
    while true do
      return
      v15 = true(true, false)
      -- loop back to L222
      v16 = k187({}, k1455, k1456[k295])
      {}[k574] = v16
      -- loop back to L138
      -- loop back to L206
    end
    -- loop back to L211
    return
    -- loop back to L332
    v17 = k563(k1457[k1082], k1458, k1459, k1460)
    goto L249
    -- loop back to L310
    v18 = v17[v17[k1461]](k1379, closure(2))
    -- loop back to L277
    v19 = false(v18)
    -- loop back to L44
    -- loop back to L146
  end
  v20 = g136(k84, k1462, k4)
  {}[v20] = {}
  -- loop back to L16
  -- loop back to L109
  while true do
    k630[nil] = k1274
    -- loop back to L134
    v21 = k138(closure(1))
    g137[k1463] = k1464
    -- loop back to L187
    -- loop back to L55
    if not (k1465) then goto L310 end
    -- loop back to L152
    k1466 = true
    -- loop back to L282
  end
  v22 = g138()
  -- loop back to L217
  {}[k663] = g139
  -- loop back to L47
  v23 = k562(g140, v22, g141)
  {}[k665] = v23
  v24 = k1467({}, k501, v21, g142)
  -- loop back to L118
  k1468 = v24
  -- loop back to L171
  v25 = {}({}, k1469, k1470, g143)
  -- loop back to L65
end

-- block 122: 22 instructions
local function block122(...)
  goto L20
  while true do
    v1 = g65[k456](g1)
    goto L16
    v2 = ?(?, ?, ?, v1)
    -- loop back to L7
  end
  return
  {}[k534] = g144
  -- loop back to L9
end

-- block 123: 11 instructions
local function block123(...)
  if (k506) then
    -- loop back to L11
  end
  while true do
    return
    v1 = ?(?, ?)
    -- loop back to L4
  end
  -- loop back to L5
end

-- block 124: 21 instructions
local function block124(...)
  {}[k451] = g145
  goto L17
  while true do
    v1 = g146(k478)
    return
    v2 = ?(g1, false, false, g63)
    -- loop back to L14
  end
end

-- block 125: 3216 instructions
local function block125(...)
  u1124 = {}
  u1125 = k1471
  goto L1493
  while true do
    goto L1980
    while true do
      v1 = k1472(k187)
      u1126 = {}
      u1127 = v1
      goto L908
      while true do
        -- loop back to L395
        u1128 = {}
        u1129 = k1473
        u1130 = {}
        -- loop back to L1883
        if not (k1474) then goto L2765 end
        -- loop back to L3180
        ?[k1475[k1476]] = k1477[k1478]
        -- loop back to L2289
        -- loop back to L2198
        v2 = k1479[k1480][k1481[k1482]](k1483)
        -- loop back to L2900
        k1484[v2] = k1485[k1486][k862]
        goto L203
        u1131[true] = nil
        -- loop back to L1905
        u1132 = k1487
        u1133[k644] = k1488
        -- loop back to L3211
        if (u1134 == k1489) then goto L2090 end
        -- loop back to L521
        -- loop back to L421
        u1135 = k437[k1490]
        u1136 = k1045
        -- loop back to L1730
        k1491[k482] = u1137
        -- loop back to L2613
        -- loop back to L1349
        -- loop back to L2648
        u1138[k1492] = k1493
        -- loop back to L2393
        u1139[k1494] = k703
        -- loop back to L1547
        -- loop back to L2308
        -- loop back to L1176
        k1495[k1496] = k1497
        -- loop back to L1581
        k1498[u1140] = k1499
        -- loop back to L1272
        k1500[k1501][k1502] = k1503
        u1141[k1504] = k1505
        -- loop back to L2662
        v3 = k256(u1142, closure(10))
        -- loop back to L1403
        v3[k1506] = u1143
        u1144[k1507] = u1145
        u1146[k1508] = k1509
        false[false] = u1147
        -- loop back to L2765
        -- loop back to L933
        -- loop back to L412
        v4 = k1510(k1511[k1512])
        -- loop back to L2785
        -- loop back to L1325
        -- loop back to L682
        u1148 = k1513
        u1149[k1514] = k1515
        -- loop back to L1788
        -- loop back to L2318
        u1150[k1516] = u1151
        -- loop back to L1457
        -- loop back to L1109
        -- loop back to L2677
        k1517[k1518][k1519[k1520]] = false
        goto L314
        v5 = false(k1521, k1522, k1523)
        -- loop back to L1306
        v6 = false(v5)
        u1152 = {}
        u1153 = v6
        -- loop back to L1488
        -- loop back to L1230
        if not (k1524) then goto L2785 end
        -- loop back to L1386
        k1525[k977] = k1524
        u1154[k1526] = u1155
        -- loop back to L974
        -- loop back to L1868
        -- loop back to L3152
        k1527[k1528][k1529][u1156 * k1530 - u1157 / u1158] = u1159
        -- loop back to L2263
        v7 = true(k1531)
        u1160 = {}
        -- loop back to L1870
        -- loop back to L1805
        -- loop back to L1642
        nil[k1532] = u1161
        -- loop back to L3059
        u1162[k1533] = k1534
        -- loop back to L3014
        false[nil] = k1535
        -- loop back to L19
      end
      goto L888
      u1163 = k1536[k1537]
      -- loop back to L1404
      -- loop back to L2500
      v8 = k1538(k1539[k660], k1540)
      k1541[k1542][k1543][nil] = v8
      -- loop back to L1888
      v9 = u1164(k1544, k911, k1545, k1546)
      k1547[nil] = v9
      goto L788
      u1165 = u1166
      -- loop back to L1792
      v10 = k777(k1548, k1549)
      k1550[k1551] = v10
      -- loop back to L1064
      k1552[u1167] = u1168[k1553]
      -- loop back to L349
      -- loop back to L2688
      v11 = k1242[k1554][k1555](k1556)
      u1169 = {}
      -- loop back to L1512
      while true do
        v12 = u1170[v11](k1557)
        -- loop back to L2578
        -- loop back to L2794
        u1171[k1558] = k1559
        k1560[k1561] = false
        -- loop back to L1318
        -- loop back to L1927
        v13 = k1562[k1563](k221, k1564, k1565)
        u1172 = {}
        u1173 = v13
        -- loop back to L2461
        k1566[k1567] = k1568
        -- loop back to L1648
        k1569[k1570] = u1174
        u1175[k1571] = k1572[k1573][k1574]
        -- loop back to L2949
        if true then goto L2159 end
        -- loop back to L1106
        while true do
          u1176[k1575] = true
          k1576[false] = nil
          -- loop back to L2655
          u1177 = {}
          u1178 = u1179
          u1180 = {}
          -- loop back to L2476
          v14 = k1577(nil)
          u1181 = {}
          u1182 = v14
          -- loop back to L2065
          if u1183 then goto L1114 end
          -- loop back to L1664
          -- loop back to L325
          -- loop back to L2915
          v15 = k1578(k1579, k457)
          -- loop back to L1974
          k1580[k1581][u1184] = k1582
          -- loop back to L492
        end
        k1583[k1584[k1585]] = k1237[nil]
        -- loop back to L2090
        -- loop back to L943
        -- loop back to L510
        -- loop back to L1953
        v16 = k788[k1586](k1587)
        -- loop back to L945
        k1588[k1589[k1590][k1591]] = v16
        -- loop back to L919
        while true do
          v17 = k1592(u1185, k1593)
          u1186[k1594[k1595]] = v17
          u1187[k1596] = u1188
          v18 = k1597[k1598](k1599)
          u1189 = {}
          u1190 = v18
          -- loop back to L2011
          while true do
            v19 = k83[k1600](u1191, closure(16))
            -- loop back to L2258
            u1192 = {}
            u1193 = v19
            -- loop back to L1564
            v20 = k1601(closure(0))
            -- loop back to L2773
            v20[k1602] = u1194
            -- loop back to L1851
            while true do
              v21 = k1603(u1195, k1604)
              {}[k1605] = v21
              -- loop back to L104
              -- loop back to L621
            end
            v22 = k1606[k1607](u1196[k1608], closure(15))
            -- loop back to L598
          end
          k425[k1609[k1610]] = nil[k1611]
          -- loop back to L2356
          u1197[k1612] = k1613
          -- loop back to L2115
          -- loop back to L576
        end
        v23 = k1614(k1615)
        u1198 = {}
        u1199 = v23
        -- loop back to L1355
        -- loop back to L1429
        k1616[k1617] = k23
        u1200[k1618] = u1201
        -- loop back to L2860
        u1202[false] = false
        -- loop back to L1614
        k1619[k1620] = u1203
        -- loop back to L2442
        v24 = k1621(false, k1622, k1623, k620)
        -- loop back to L3112
        -- loop back to L1436
        {}[k1624[k541][k1625]] = k1626
        -- loop back to L2843
        k1627[nil] = u1204
        v25 = true(k686)
        -- loop back to L2583
        -- loop back to L144
        u1205[nil] = false
        -- loop back to L1401
        -- loop back to L1734
        {}[false] = false
        u1206[k1628] = k1629
        -- loop back to L2070
        return
        k1630[{}] = u278
        -- loop back to L435
      end
      -- loop back to L2846
      v26 = k1631[k1632](k1633)
      u1207 = {}
      goto L920
      k1634[k1635] = v26
      u1208[k1636] = u1209
      -- loop back to L1416
      v27 = {}[{}](k1637)
      u1210 = {}
      -- loop back to L2330
      k1638[v27] = u1211
      -- loop back to L80
      -- loop back to L3046
      u411[k1639][nil] = k1640
      -- loop back to L1915
      true[u1212] = k1641
      -- loop back to L261
      v28 = u1213(k1642, k1643, k1644)
      -- loop back to L148
      -- loop back to L3045
      -- loop back to L2110
      -- loop back to L1501
      v29 = false[nil](k1645, closure(9))
      -- loop back to L1991
      v30 = k1646[k1344][k1647](v29, closure(12))
      u1214 = {}
      u1215 = nil
      u1216 = {}
      u1217 = closure(14)
      -- loop back to L2158
      -- loop back to L2380
      v31 = k1648[k1649](k1650, closure(17))
      -- loop back to L2798
      -- loop back to L2034
      u1218 = k1651
      u1219[k1652] = k1653
      -- loop back to L3135
      v32 = k1654[k1655](k1656, closure(2))
      -- loop back to L2982
      -- loop back to L1900
      -- loop back to L1764
      if not (k1657) then goto L294 end
      -- loop back to L1497
      u1220 = {}
      u1221 = k1657
      -- loop back to L195
      v33 = {}({}, u1222)
      v32[k1658[k1659][k1660]] = v33
      -- loop back to L804
      u1223 = u1224
      -- loop back to L2021
      lad[k1661] = u1225
      -- loop back to L1427
      u1226[k1662] = u1227
      -- loop back to L1151
      k359[lad] = k1663
      v34 = k1664[k1665](k1666)
      u1228 = {}
      -- loop back to L1712
      u1229[v34] = k1667
      -- loop back to L342
      k1366[k1668] = u1230
      -- loop back to L3175
      -- loop back to L11
    end
    u1231 = k1669
    u1232[k1670] = k1671
    -- loop back to L129
    while true do
      k1672[k1673] = k1674
      u1233[k1675] = u1234
      v35 = k1676[k1677](k1678)
      u1235 = {}
      -- loop back to L404
      v35[k1679] = u1236
      -- loop back to L2319
      while true do
        u1237[k1680] = u1238
        -- loop back to L2272
        v36 = u1239(k142[k1681])
        false[false] = v36
        -- loop back to L2261
        v37 = k5[k1682](u1240, u1241, k1683[k1684], u1242)
        u1243[v31] = v37
        -- loop back to L56
        u1244[k1685] = k1686
        -- loop back to L477
        -- loop back to L860
        k1687[k1688] = k1689
        -- loop back to L3074
        -- loop back to L2627
        k1690[k1691[k1692]][k1693][k1694] = u1245
        goto L1305
        while true do
          k1695[u1246] = u1247
          -- loop back to L2984
          -- loop back to L1569
          v38 = {}(k1696)
          u1248 = v38
          -- loop back to L3126
          -- loop back to L1319
          -- loop back to L1381
          k1697[k463] = k463[k1698][k1699]
          -- loop back to L2409
          return u1249
          k1700[false] = k338
          u1250[k1701] = u1251
          -- loop back to L430
          u1252[u1253] = k1702
          -- loop back to L2542
          u1254[k1703] = u1255
          -- loop back to L1882
          -- loop back to L160
          -- loop back to L276
          v39 = {}[{}](k1704, k1705, k1706)
          u1256 = {}
          u1257 = v39
          -- loop back to L274
          k1707[k1708] = k1709[k1710]
          u1258[k1711] = k1712
          u1139[k1713] = u1259
          -- loop back to L1410
          v40 = k1714[k1035](u1260, k1715[u1261], k1715[u1261][k1716], u1262)
          u1263[u1264] = v40
          -- loop back to L1856
          k1717[k832] = k1718
          u979[k1719] = u1265
          -- loop back to L2240
          if not (u1266 == k1720) then goto L2529 end
          -- loop back to L1862
          -- loop back to L1595
          -- loop back to L681
          v41 = k1721(k1722, u1267, k1074, k1723)
          k598[k1724] = v41
          -- loop back to L572
          v42 = false[k1725](k1726)
          -- loop back to L2695
          v43 = k1727(v42, k1728, k1729, k1730)
          true[k1731][u1268] = v43
          -- loop back to L693
          v44 = u1269(u1270, k1732, u1271)
          u1272 = {}
          u1273 = v44
          -- loop back to L462
          v45 = closure(13)(false, k1733)
          k1734[k1735[k1736]] = v45
          -- loop back to L2862
          -- loop back to L2339
          u1274[k1737] = u1275
          -- loop back to L563
          -- loop back to L2550
          k1738[k1739][k1738[k1739]] = k850
          -- loop back to L1467
          u1276 = {}
          u1277 = {}
          -- loop back to L108
          v46 = {}[{}](k1740)
          -- loop back to L2494
          v47 = u1278(v46)
          -- loop back to L516
          -- loop back to L1506
          nil[k1741][k1742] = k1743
          -- loop back to L1081
        end
        nil[k1744] = k1745
        -- loop back to L707
        -- loop back to L1039
      end
      u1279 = {}
      u1280 = u1281
      -- loop back to L2923
      -- loop back to L2699
      u1282 = u1283
      -- loop back to L2529
      k1746[u1284] = k1747[k1748][k1749]
      -- loop back to L1056
      while true do
        -- loop back to L727
        v48 = k1750[k1751](k1752, k167)
        false[k1753] = v48
        -- loop back to L964
        v49 = k362[u1285](k1754, k1755)
        k1129[k1756] = v49
        -- loop back to L784
        u1286[k1757] = false
        -- loop back to L2249
        u1287[k1758] = k1759[k1760]
        -- loop back to L2606
        u1288 = {}
        u1289 = nil
        -- loop back to L942
        -- loop back to L1224
        v50 = k1761(k1247[k1762], k1763)
        -- loop back to L2159
        -- loop back to L196
        -- loop back to L2637
        if u304 then goto L441 end
        -- loop back to L2616
        -- loop back to L1650
        k1764[true] = u304
        -- loop back to L876
        k1765[k1100] = k1766
        -- loop back to L112
        v51 = k1767[k1768](k1769)
        u1290 = {}
        u1291 = v51
        -- loop back to L2717
        -- loop back to L1256
        -- loop back to L2937
        v52 = k1770(k1771, k1446[u1292][k1772], k1773[k1774], k1775)
        u1293[k1776[k222]] = v52
        -- loop back to L2085
        -- loop back to L186
        k1777[u1294] = k1778
        u1295[k1779] = true
        k1371[k1780] = true
        -- loop back to L613
        if k1781[k1782] then goto L2093 end
        -- loop back to L2397
        false[false] = k1783
        -- loop back to L1332
      end
      k1781[k1782][k1784] = u1296
      -- loop back to L1299
      while true do
        -- loop back to L1263
        v53 = u1297(k1785, true, {}, k1786)
        u1298[false] = v53
        -- loop back to L2348
        u853[k1787] = k1788[k1789]
        -- loop back to L440
        -- loop back to L2427
        v54 = k1790(u1299)
        -- loop back to L294
        g147[g148] = v54
        -- loop back to L3098
        u1300[k1791] = k1792
        -- loop back to L2187
        u1301 = k1793
        -- loop back to L628
        if nil then goto L1263 end
        -- loop back to L1475
      end
      goto L1757
      -- loop back to L2855
      true[k1794] = u1302
      -- loop back to L1219
      while true do
        u1303 = {}
        u1304 = k1795
        -- loop back to L3171
        -- loop back to L2107
        false[u1139[k1796]] = k1797
        -- loop back to L2184
        v55 = nil(u1298)
        u1305 = {}
        u1306 = v55
        u1307 = {}
        u1308 = u1309
        -- loop back to L1195
        u1310[k1798] = u1311
        -- loop back to L3137
        -- loop back to L3162
        v56 = k1799(k1800[k1801], k1802, k1803, k1804)
        k1805[k667] = v56
        -- loop back to L3012
        v57 = u1312(k718)
        u1313 = {}
        -- loop back to L368
        k1806[v57] = k1807
        -- loop back to L745
        v58 = k1808({})
        -- loop back to L2755
        while true do
          v59 = v58(k1809, k1810, {}, {})
          -- loop back to L851
          v59[k1811] = k1812
          -- loop back to L2212
          u1314 = true
          -- loop back to L2120
          k1813[true] = k1814[k1815][k1816]
          -- loop back to L255
          v60 = u1315[u1316](k1817, k1818)
          -- loop back to L2122
          v61 = true(true, v60)
          if v61 == nil then goto L307 end
          -- loop back to L208
          -- loop back to L1044
          -- loop back to L1274
          v62 = {}[{}](k1228, k1819)
          k1820[k1821] = v62
          -- loop back to L1250
          -- loop back to L2465
          v63 = true(nil, k1822)
          u1317 = {}
          u1318 = closure(7)
          -- loop back to L1526
          v64 = v63(k1823, closure(3))
          -- loop back to L1255
          k1824[true] = u503
          -- loop back to L2030
          -- loop back to L1949
          u1319 = k1825
          v65 = k1826[k1827](k1828, k1829)
          u1320[k1830] = v65
          -- loop back to L1209
          u1321[u1322] = k1831
          -- loop back to L259
          -- loop back to L2623
          v66 = k1832[k1833](k1834, k1835)
          k1118[u1323[k1836]] = v66
          -- loop back to L2270
          while true do
            v67 = u1324(k1837, k1838)
            v67[true] = nil
            -- loop back to L567
            -- loop back to L3121
            -- loop back to L2567
            v68 = k1839(k1840, k1841, k1842)
            u1325 = {}
            u1326 = v68
            -- loop back to L293
            v69 = k1843(k1844, k1845)
            k1846[u1327] = v69
            -- loop back to L2720
            -- loop back to L27
            -- loop back to L2988
            -- loop back to L952
            -- loop back to L1742
          end
          -- loop back to L1075
          v70 = k1847(k1440, k1848, k1849)
          u1328 = {}
          u1329 = v70
          -- loop back to L2546
          v71 = k1850(k1851)
          u1330 = {}
          u1331 = v71
          -- loop back to L1621
        end
        u1332 = {}
        u1333 = {}
        u1334 = k1852
        u1335 = k1853
        -- loop back to L3039
        -- loop back to L1723
        v72 = k1854(k1855, k1856, k1857)
        -- loop back to L1550
      end
      v73 = u1336[k687][k1858](u1336[k687], closure(8))
      -- loop back to L2434
      -- loop back to L2741
      if not (k1859) then goto L943 end
      -- loop back to L558
      v74 = k1860[k1861](k1862)
      -- loop back to L2509
      u1337 = v74
      -- loop back to L1357
      -- loop back to L1693
      u1338 = {}[k1863]
      -- loop back to L1243
      k1303[k1864] = u1339
      u1340 = {}
      -- loop back to L958
      while true do
        if g149[k1865] then goto L1044 end
        -- loop back to L1656
        {}[#u1341] = g149[k1865][k1866]
        -- loop back to L1896
      end
      u1342[k1867] = k1868
      goto L1920
      -- loop back to L530
      -- loop back to L3184
      -- loop back to L2893
      {}[{}] = u1343
      u1344[k1869] = u1345
      -- loop back to L426
      v75 = k1870({}, k869)
      k1871[nil] = v75
      -- loop back to L1378
      k1872[k1873][k1874] = u1346
      -- loop back to L1606
      v76 = k1875[k918](u1347, k1876)
      v76[true] = nil
      -- loop back to L2834
      while true do
        v77 = closure(5)[u1348](k1877)
        u1349 = {}
        u1350 = v77
        -- loop back to L234
        -- loop back to L1682
        v78 = u1351[k1878][u1352][k1879](u1351[k1878][u1352], closure(6), k1880, k817)
        v78[{}] = {}
        -- loop back to L989
        -- loop back to L1144
        u1353[k1182] = u1354
        -- loop back to L2553
        v79 = k1881()
        -- loop back to L490
        false[v79] = k1882
        -- loop back to L383
        v80 = u1355(k1883)
        u1356 = {}
        -- loop back to L67
        v81 = k1884(u1357)
        v82 = call_frame(0, 1)
        -- frame: collect the arguments pushed so far
        -- loop back to L1650
        k1885[false] = false
        -- loop back to L1290
        g150[v82] = k1886[u1358]
        {}[k1887] = k1888
        -- loop back to L2921
        while true do
          u1359[false] = false
          -- loop back to L3186
          v83 = k1889[k995](k1890, k1891)
          -- loop back to L357
          -- loop back to L296
          u1360[k1892] = k1893
          -- loop back to L2049
        end
        -- loop back to L140
        v84 = k1894[k1895](k1896)
        u1361 = {}
        -- loop back to L209
        v85 = nil(v84)
        k1897[true] = v85
        -- loop back to L3088
        -- loop back to L891
        k1898[{}[k1899]] = {}[k1900]
        -- loop back to L2440
        v86 = u1362(k1901, k1902)
        u1363[k1898] = v86
        -- loop back to L1761
        v87 = u1364(k1903, k1904, k1905)
        -- loop back to L1366
        k1174[k1906] = v87
        u1365[k1907] = u1366
        -- loop back to L813
        u1367 = {}
        u1368 = k1008[k1908]
        -- loop back to L46
        -- loop back to L1423
        -- loop back to L312
        k1909[k1910] = k1911
        -- loop back to L139
        -- loop back to L633
        u1369 = {}
        u1370 = u1371[k1912]
        v88 = k1913[k1914](k1915)
        -- loop back to L601
        u1372 = {}
        u1373 = v88
        -- loop back to L1824
        false[nil] = u1374
        -- loop back to L2889
        k1282[k1916] = false
        -- loop back to L743
        u1371[k1912][u1375] = k1917
        -- loop back to L3081
        v89 = u1376(u236[k470])
        -- loop back to L503
        v90 = v89(k1918, k774)
        -k1919[u1377] = v90
        -- loop back to L2058
        v91 = u1378(k1920, k179, k1921)
        -- loop back to L2680
        k1922[v91] = k1923[k1924][k1925]
        -- loop back to L529
        false[u1379] = false
        k1926[k1927] = {}
        u1380[k1928] = u1381
        -- loop back to L1963
      end
      v92 = {}[k1929](k1930)
      -- loop back to L2133
      u1382 = {}
      u1383 = {}
      -- loop back to L86
      u1384[k1931] = k1932
      -- loop back to L62
      -- loop back to L913
      u1385[k864][k1933] = k978
      -- loop back to L768
      k1934[u1386] = u1385[k864]
      -- loop back to L85
      -- loop back to L1235
      v93 = k1935(k1936)
      u1387 = {}
      -- loop back to L2799
      u1388 = v93
      -- loop back to L1017
    end
    while true do
      -- loop back to L2706
      k1937[k1938[k1939]] = k1940[k428]
      v94 = k1941[k1942](k1943, k1944)
      u1389[k1945] = v94
      -- loop back to L2712
      v95 = k1946[k1947](u1390, closure(1))
      -- loop back to L1435
      v96 = u1391(u1392, k1948[k632], v95, false)
      v92[k816] = v96
      -- loop back to L1070
      -- loop back to L1210
      k1949[k1950] = k1951
      goto L2469
      u1393 = k1361
      -- loop back to L1125
      v97 = u1260(k1952, k1953, k1954)
      u1394 = {}
      -- loop back to L2975
      k1955[k1163[k1956]] = v97[k1957][k1958]
      -- loop back to L119
      k1959[{}] = u1395[u1396][k1960]
      v98 = k1961[k1962](k1963, k1964)
      u1397[k1965] = v98
      -- loop back to L2955
      while true do
        -- loop back to L1810
        -- loop back to L1668
        u1398[k1966[k1967]] = k1968[k1969][k1970]
        -- loop back to L772
        k1971[k1972] = u1399
        goto L2453
        -- loop back to L2093
        u1400[k1973] = k1974
        -- loop back to L995
        v99 = k1975[k877](k1976, k1977)
        goto L2481
        u1401[k1978] = u1402
        -- loop back to L3214
        u1403[true] = true
        goto L2521
        v100 = k1979[k1980](k1322, g151)
        if v100 then goto L1569 end
        -- loop back to L1092
        -- loop back to L367
        -- loop back to L385
        v101 = k1981(k1982)
        u1404 = {}
        u1405 = v101
        -- loop back to L3111
        -- loop back to L2576
        -- loop back to L2593
        v102 = k1983[k1984](k726, k1985)
        k1986[k1987][k1988] = v102
        -- loop back to L2591
        v103 = u1406[k1989](u1407)
        u1408 = {}
        u1409 = v103
        -- loop back to L452
        u1410 = u1406[k1989]
        -- loop back to L25
        k1990[k1991[k1992]] = u1411 ~= k279
        -- loop back to L835
        v104 = u1412(k1993)
        -- loop back to L516
        -- loop back to L2781
        u1413 = {}
        u1414 = false
        -- loop back to L2153
        v105 = u1415(k1994, k451)
        -- loop back to L535
        v106 = u1416(v105, k1995, k1996)
        u1417 = {}
        -- loop back to L1635
        u1418 = {}
        u1419 = v106
        u1420[k1997] = k1998
        -- loop back to L2730
        v107 = u1421(k1999)
        u1422 = {}
        u1423 = v107
        -- loop back to L1799
        u1424 = {}
        u1425 = k2000
        -- loop back to L20
        -- loop back to L1048
        -- loop back to L1841
        v108 = k1016[k766][k486](k2001, closure(4))
        -- loop back to L2374
      end
      v109 = k983(k2002)
      u1426 = {}
      u1427 = v109
      -- loop back to L2286
    end
    -- loop back to L1945
    v110 = true(true, closure(11))
    -- loop back to L1562
    u1428 = {}
    u1429 = v110
    -- loop back to L2173
    u1430 = {}
    u1431 = k2003
    -- loop back to L2994
    k2004[u758] = nil
    -- loop back to L1711
    v111 = k2005[k2006][k2007](u1432, u1433, u1434)
    u1435 = {}
    u1436 = v111
    -- loop back to L1154
    k239[k2008] = k2009
    -- loop back to L1995
    k2010[k328][k2011[k2012]] = k2013
    -- loop back to L10
  end
  -- loop back to L847
  -- loop back to L441
  v112 = u1437(k2014[k2015], k2016, {}[{}])
  u1438 = {}
  u1439 = v112
  -- loop back to L872
  nil[u1440] = k2017
  u1441[k2018] = k2019
  -- loop back to L238
  v113 = u1442(k2020, k2021, k2022, k2023)
  u1443[k2024] = v113
  -- loop back to L1287
  while true do
    u1204[k1456][u1444] = k2025
    -- loop back to L2216
    if not (k611) then goto L1868 end
    -- loop back to L811
    u1260[k2026] = u1445
    -- loop back to L2401
    v99[v100] = {}
    -- loop back to L340
    u1446[k2027] = k2028
    -- loop back to L2420
    k2029[u1298] = nil
    -- loop back to L3000
    -- loop back to L2960
    u1447 = {}
    u1448 = k2030
    -- loop back to L2504
    v114 = k319(k2031)
    u1449 = {}
    u1450 = v114
    -- loop back to L664
    u1451 = {}
    u1452 = k2032[k2033]
    -- loop back to L650
    k2034[k2035] = u1453
    -- loop back to L2304
    v115 = u1454[k2036](u1454[k2036], k2037)
    k2038[k2039] = v115
    -- loop back to L1137
    u1455[k2040] = u1456
    -- loop back to L2194
    -- loop back to L885
    k185[k1171] = u1457
    v116 = k2041[k2042](k909)
    u1458 = {}
    u1459 = v116
    -- loop back to L1681
    u1460[k2043] = false
    -- loop back to L1202
    k2044[k2045] = k2046
    u1461[k2047] = k2048
    goto L2931
    u1462 = {}
    u1463 = true
    -- loop back to L1464
    v117 = k2049[k2050](k2051)
    u1464 = {}
    u1465 = v117
    -- loop back to L1625
    u1466[k2052] = u1467
    -- loop back to L570
    k2053[nil] = k2054
    -- loop back to L49
    if k2055 then goto L1319 end
    -- loop back to L1100
    -- loop back to L467
    -- loop back to L2485
    u1468 = closure(18)
    u1147[k2056] = k2057
    v118 = k2058(false, k2059)
    -- loop back to L816
    v119 = {}({}, k2060)
    k2061[k2062][k2063] = v119
    -- loop back to L1594
    u910[k2064] = u1469
    -- loop back to L1003
    v120 = {}(k2065)
    u1470 = {}
    -- loop back to L1004
    v118[k2066] = {}[v120][k2067]
    -- loop back to L971
    -- loop back to L554
    k2068[u1471] = u1472
    v121 = nil[k2069](k2070)
    u1473 = {}
    u1474 = v121
    -- loop back to L1838
    k2071[false] = u1475
    -- loop back to L3194
    u1476[false] = false
    -- loop back to L1118
    v122 = nil(u1477, k2072)
    k2073[k2074] = v122
    -- loop back to L755
    u1478 = {}
    u1479 = false
    k2075[{}] = u1480
    -- loop back to L1936
    if not (k2076) then goto L490 end
    -- loop back to L2008
    v123 = false(u1481, u1482, k2076, k2077)
    u1483[u1484] = v123
    -- loop back to L1803
    u1485[k2078] = u1486
    -- loop back to L2414
    v124 = nil(k226, {}, k2079[k2080])
    u1487 = {}
    u1488 = v124
    -- loop back to L2243
    true[k2081] = u1489
    -- loop back to L2144
    v125 = k2082(nil)
    u1490 = {}
    u1491 = v125
    {}[k2083] = u1492
    -- loop back to L99
    u1493[{}] = u1494
    -- loop back to L2642
  end
  k2084[k2085] = u1495
  -- loop back to L2015
  v126 = k2086(u1147, u1496, u1497, k2087[k2088])
  k2089[true[true][k1445]] = v126
  -- loop back to L1541
  while true do
    -- loop back to L2657
    u1498 = {}[{}]
    -- loop back to L333
    -- loop back to L827
    v127 = k2090(k2091)
    u1499 = {}
    -- loop back to L2275
    k901[k2092] = k2093[v127]
    -- loop back to L1396
    k2094[k2095] = u1500
    -- loop back to L1078
    u1501[k2096] = nil
    -- loop back to L2879
    -- loop back to L1162
    false[nil] = u1502
    -- loop back to L2669
    while true do
      v128 = k2097[k2098](k2099, k2100)
      v128[true] = nil
      -- loop back to L2491
      -- loop back to L846
      -- loop back to L3148
      v129 = k2101[k2102](false, k2103)
      if v129 then goto L490 end
      -- loop back to L2912
      -- loop back to L2387
      v130 = k2104({})
      u1503 = {}
      u1504 = v130
      -- loop back to L3026
    end
    u1232[k2105] = u1505
    -- loop back to L1600
    k2106[k2107][k1365] = u1506
    -- loop back to L938
    k2108[false] = k2109
    -- loop back to L618
    u1507[{}] = {}[k2110][k2111]
    -- loop back to L1781
    -- loop back to L1771
    k2112[k2113] = {}[{}]
    -- loop back to L1183
    v131 = k2114(k2115, {}, {}, k2116)
    k2117[u1508] = v131
    -- loop back to L165
    u1509[u1510] = k2118
    -- loop back to L1537
    -- loop back to L1477
    v132 = k2119(k2120)
    u1511 = {}
    u1512 = v132
    -- loop back to L2974
  end
  v133 = true(u1513, k792, k2121[k2122][k267])
  -- loop back to L2167
  v134 = k2123(true, v133, k2124, k2125)
  u1514[k2126] = v134
  -- loop back to L1034
  u1515[k2127] = k2128[u1516][k2129]
  -- loop back to L1702
  -- loop back to L2205
  -- loop back to L3052
  -- loop back to L1093
  -- loop back to L2150
  k2130 / u1517[k2131] = false
  -- loop back to L712
  v135 = u1518[k2132](k2133)
  u1519 = {}
  u1520 = v135
  -- loop back to L1337
  -- loop back to L692
  k2134[k2135][k2136] = k2137
  -- loop back to L2603
end

-- block 126: 17 instructions
local function block126(...)
  if (k451) then
    -- loop back to L14
  end
  while true do
    return
    v1 = k601(g18)
    goto L17
    -- loop back to L8
  end
end

-- block 127: 7 instructions
local function block127(...)
  v1 = k451(closure(0))
  return
end

-- block 128: 74 instructions
local function block128(...)
  goto L15
  while true do
    -- loop back to L74
    true[nil][k661] = g152
    goto L67
    {}[k531] = g153
    goto L35
    v1 = true(g22, g22, g154, g155)
    goto L56
    while true do
      goto L52
      {}[{}] = k458
      v2 = g1(k612, true, v1, v1[k2138][k569])
      -- loop back to L46
    end
    v3 = v2(v2)
    return
    v4 = ?(?)
    -- loop back to L14
  end
  -- loop back to L33
  -- loop back to L48
end

-- block 129: 5 instructions
local function block129(...)
  v1 = k451(closure(0))
  return
end

-- block 130: 69 instructions
local function block130(...)
  goto L29
  while true do
    v1 = g156[k478](k2139)
    goto L36
    {}[g12] = k640
    v2 = g32(nil, g32[k544], g157, g158)
    -- loop back to L58
    v2[v2] = k451
    v3 = ?(?, ?, ?, ?)
    -- loop back to L19
  end
  goto L52
  -- loop back to L24
  while true do
    v4 = g158({}, k570)
    return
    v5 = g159[v4](v3)
    goto L69
    -- loop back to L53
  end
end

-- block 131: 16 instructions
local function block131(...)
  goto L15
  while true do
    g14[k458] = false
    goto L11
    while true do
      return
      if not (nil <= k667) then goto L11 end
    end
    -- loop back to L9
  end
end

-- block 132: 7 instructions
local function block132(...)
  v1 = closure(0)({})
  return
end

-- block 133: 29 instructions
local function block133(...)
  goto L28
  while true do
    v1 = g32[k456](g32)
    -- loop back to L29
    ?[?] = ?
    v2 = ?(?, ?, true, true)
    -- loop back to L7
  end
  -- loop back to L10
  return
end

-- block 134: 9 instructions
local function block134(...)
  v1 = k451(closure(0))
  return
end

-- block 135: 30 instructions
local function block135(...)
  goto L30
  while true do
    v1 = ?(?, g32, g32[k451], nil)
    v2 = v1[k454](v1)
    return
    ?[k448] = g160
    -- loop back to L10
  end
  -- loop back to L24
end

-- block 136: 5 instructions
local function block136(...)
  v1 = k451(closure(0))
  return
end

-- block 137: 69 instructions
local function block137(...)
  goto L37
  while true do
    -- loop back to L62
    g61[k625][k620] = g161
    -- loop back to L38
    v1 = g61[k548](k476)
    -- loop back to L11
  end
  while true do
    return
    -- loop back to L66
    v2 = ?[g32](?, g162, g163, nil)
    goto L47
    v3 = falsefalse
    -- loop back to L30
  end
  while true do
    v2[v2[k614]] = v3
    v4 = ?(?, ?, {}, {})
    -- loop back to L24
    -- loop back to L14
    {}[k601] = k467
    -- loop back to L49
  end
end

-- block 138: 5 instructions
local function block138(...)
  v1 = k451(closure(0))
  return
end

-- block 139: 64 instructions
local function block139(...)
  goto L35
  while true do
    goto L20
    v1 = k561[g164]({})
    return
    -- loop back to L9
  end
  g32[g51] = g107
  v2 = ?(?, ?, ?, g32[k2138][v1])
  -- loop back to L12
  goto L49
  while true do
    v3 = v2(k465, v2, g6, g163)
    goto L59
    {}[k456] = k466
    {}[k636] = g165
    -- loop back to L36
  end
  v4 = k451[{}](v3)
  -- loop back to L19
end

-- block 140: 53 instructions
local function block140(...)
  v1 = k464(u477)
  goto L30
  goto L21
  while true do
    return g68
    v2 = v1[v1](?, k614)
    goto L22
    goto L21
    while true do
      return k478
      if not ({}) then goto L21 end
    end
    -- loop back to L8
  end
  v3 = v2[k456](?)
  u1521 = {}
  u483 = v3
  goto L46
  return
  while true do
    -- loop back to L12
    return g166
    goto L48
    v4 = u1522[k451](u1522, k623)
    if not (v4) then goto L38 end
  end
  -- loop back to L40
end

-- block 141: 7 instructions
local function block141(...)
  v1 = k451(closure(0))
  return
end

-- block 142: 115 instructions
local function block142(...)
  goto L95
  while true do
    -- loop back to L115
    goto L26
    -- loop back to L88
    if not (g167) then goto L68 end
    -- loop back to L67
    v1 = {}[k533](g158)
    -- loop back to L14
  end
  while true do
    v2 = v1(g168)
    -- loop back to L80
    -- loop back to L35
  end
  while true do
    v3 = k668[{}]true
    -- loop back to L28
    v4 = g111(v2, g169, true, true)
    -- loop back to L49
  end
  while true do
    v5 = v4(v4[k2140])
    goto L68
    g62[g32[g32[k662]]] = g170
    v6 = ?(?, ?, g32[k458], g32)
    -- loop back to L47
    -- loop back to L18
    return
    -- loop back to L104
    -- loop back to L57
  end
  g171[k549][k614[k1450]] = g172
  v7 = v6(g32, g32, k614, false)
  -- loop back to L86
  {}[k451] = k2141
  goto L106
  {}[k455] = g173
  -- loop back to L52
  v8 = v7(v7, false, false, g158)
  -- loop back to L32
  -- loop back to L61
end

-- block 143: 5 instructions
local function block143(...)
  v1 = k451(closure(0))
  return
end

-- block 144: 112 instructions
local function block144(...)
  goto L108
  while true do
    {}[k668] = g174
    v1 = g1(g1, k673, nil, g111)
    goto L28
    while true do
      goto L33
      while true do
        if (g175) then
          -- loop back to L92
          v2 = g158({})
          goto L37
          g176[k540] = g153
          v3 = ?(?, ?, v1[k544][v1], ?)
          -- loop back to L85
        end
        return
        v4 = v3[k635](v3)
        -- loop back to L26
      end
      while true do
        v5 = ?(v4)
        goto L54
        goto L78
        while true do
          v6 = g177[k448](g178)
          -- loop back to L96
          g178[k451][v6] = g179
          v7 = ?(?, ?, ?, ?)
          -- loop back to L43
          ?[v7] = v7
          v8 = ?(?, ?, ?, ?)
          -- loop back to L58
        end
        -- loop back to L62
        -- loop back to L45
      end
      -- loop back to L112
      -- loop back to L23
    end
    -- loop back to L66
    -- loop back to L11
  end
end

-- block 145: 35 instructions
local function block145(...)
  v1 = k451(closure(0))
  goto L12
  u1523 = {}
  u1524 = g180[k534]
  goto L28
  while true do
    v1[{}] = {}
    goto L33
    return
    -- loop back to L15
  end
  v2 = k599(k535, closure(1))
  -- loop back to L24
end

-- block 146: 22 instructions
local function block146(...)
  if (k451) then
    goto L10
    -- loop back to L12
    -- loop back to L19
  end
  while true do
    return
    v1 = k669(k454)
    v2 = call_frame(0, 0)
    -- loop back to L11
  end
  if g25[k671] then goto L12 end
  -- loop back to L6
end

-- block 147: 7 instructions
local function block147(...)
  v1 = k451(closure(0))
  return
end

-- block 148: 5 instructions
local function block148(...)
  g1[k451] = g67
  return
end

-- block 149: 9 instructions
local function block149(...)
  v1 = k451(closure(0))
  return
end

-- block 150: 29 instructions
local function block150(...)
  {}[k540] = g82
  v1 = g1[k451](g1, g62, nil, g145)
  goto L26
  v2 = v1[k448](v1)
  goto L29
  return
end

-- block 151: 7 instructions
local function block151(...)
  v1 = k451(closure(0))
  return
end

-- block 152: 32 instructions
local function block152(...)
  goto L31
  while true do
    v1 = g1[k601][k464](g1[k601])
    -- loop back to L32
    {}[k451] = g181
    v2 = ?(?, ?, g1, v1)
    -- loop back to L13
  end
  -- loop back to L21
  return
end

-- block 153: 24 instructions
local function block153(...)
  v1 = k535(closure(0))
  goto L15
  while true do
    v2 = ?(?, v1)
    return
    goto L24
    -- loop back to L5
  end
end

-- block 154: 86 instructions
local function block154(...)
  goto L19
  while true do
    goto L35
    -- loop back to L65
    v1 = {}({})
    -- loop back to L86
    false[false] = k607
    v2 = k600(v1, g182, g182[k563], false)
    -- loop back to L71
    v3 = v2(v2[k2142])
    -- loop back to L14
  end
  while true do
    g183[k616] = k541
    v4 = g120({}, v3, g32[k1935], g32)
    -- loop back to L45
    v4[v4[k451]] = k471
    v5 = g32(g158, {}, k2143, g184)
    -- loop back to L24
    v6 = v5(v5[k540])
    return
    -- loop back to L56
  end
end

-- block 155: 7 instructions
local function block155(...)
  v1 = k451(closure(0))
  return
end

-- block 156: 8 instructions
local function block156(...)
  v1 = g1[k451](g1)
  return
end

-- block 157: 29 instructions
local function block157(...)
  g1[k451] = true
  goto L16
  while true do
    ?[g61] = k470
    return
    -- loop back to L10
    ?[g83] = u1525
    goto L26
    while true do
      goto L28
      if (u365) then
        -- loop back to L23
      end
    end
    if u365 then goto L10 end
  end
  -- loop back to L14
end

-- block 158: 114 instructions
local function block158(...)
  if not (g1[k619]) then
    -- loop back to L103
    if not (u1526) then goto L32 end
    -- loop back to L84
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
      v2 = g6(k2144, false)
      -- loop back to L19
      if not (false == k535) then goto L61 end
      -- loop back to L27
    end
    while true do
      u726 = {}
      u1527 = v2
      -- loop back to L38
      v3 = false(nil, k479, k883)
      -- loop back to L40
    end
    goto L93
    goto L81
    u719 = k2143
    g187[k575] = k530
    -- loop back to L7
    while true do
      v4 = v3(g188, k2145)
      k2146 = u342
      -- loop back to L13
      return
      v5 = k451(closure(0))
      goto L90
      -- loop back to L74
    end
    g189[k477] = true
    -- loop back to L110
    -- loop back to L23
  end
  v6 = g190(g191, k2147)
  return
  v7 = false(g192, nil, u1528)
  u1529 = {}
  -- loop back to L63
end

-- block 159: 10 instructions
local function block159(...)
  if (k451) then
    -- loop back to L8
  end
  while true do
    return
    v1 = k506(g14, g68)
    -- loop back to L4
  end
end

-- block 160: 28 instructions
local function block160(...)
  v1 = k534(closure(0))
  goto L12
  goto L18
  while true do
    return
    k599[{}] = false
    v2 = k665[k451](k535, closure(1))
    -- loop back to L15
  end
end

-- block 161: 12 instructions
local function block161(...)
  if (k451) then
    -- loop back to L11
  end
  while true do
    return
    -- loop back to L4
  end
  v1 = k530(g18)
  -- loop back to L8
end

-- block 162: 8 instructions
local function block162(...)
  v1 = {}(closure(0))
  return
end

-- block 163: 5 instructions
local function block163(...)
  g1[k451] = k456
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
  goto L53
  while true do
    goto L59
    -- loop back to L76
    while true do
      v1 = {}(k478, {}, k552, k448)
      -- loop back to L55
      v1[k453][k539] = k342
      -- loop back to L26
    end
    -- loop back to L72
    v2 = k2145[nil][k445](v1)
    goto L49
    return
    -- loop back to L33
    v3 = {}(g193)
    -- loop back to L21
  end
  v2[g194] = k2142
  v4 = {}[k444](g32, g195, g107, v1)
  goto L82
  -- loop back to L25
  v4[g196] = g197
  v5 = g32[k451](g32, g32, v4, k2139)
  -- loop back to L46
  v6 = v5[v5](?)
  -- loop back to L40
end

-- block 166: 190 instructions
local function block166(...)
  goto L102
  while true do
    goto L10
    -- loop back to L77
    if not (k1270) then goto L179 end
    -- loop back to L160
    if not (k576 < u1530) then goto L187 end
    -- loop back to L41
    -- loop back to L6
  end
  while true do
    v1 = #u304[k451](u1531, k2148)
    return
    while true do
      v2 = ?(? / ?)
      u1521 = {}
      u483 = v2
      -- loop back to L105
      -- loop back to L151
      while true do
        u1532 = {}
        u1533 = #u304 + k2149 % k1276
        u1534 = {}
        u1535 = {}
        -- loop back to L182
        u1536 = {}
        u1537 = k463 < u474
        -- loop back to L44
      end
      -- loop back to L120
      goto L99
      u1538 = u344 + k637 % u1539
      -- loop back to L135
      -- loop back to L169
      v3 = nil(#u304)
      u713 = v3
      goto L83
      if not (k2150 >= u1540) then goto L99 end
      -- loop back to L129
      u1541[true] = u451 .. k2151
      goto L90
      -- loop back to L15
      return
      -- loop back to L30
    end
    v4 = k467(u1542)
    goto L180
    u1543 = k627 % v4
    goto L124
    while true do
      u1544[k665[k669]] = u1545
      -- loop back to L187
      k580[false] = k461[k2152] .. k2153
      -- loop back to L179
      v5 = k471(u304 / k2154)
      goto L152
      return k473
      v6 = v5[k2155](u1546 / k1148)
      -- loop back to L56
      -- loop back to L88
      -- loop back to L114
    end
    u1547 = {}
    u1548 = {}
    -- loop back to L66
    -- loop back to L63
    u1549 .. k2156[false] = false
    goto L174
    if k442 < u1550 then goto L10 end
    -- loop back to L23
    -- loop back to L27
  end
  if k2157 then goto L77 end
  -- loop back to L9
  if not (k2157) then goto L15 end
  -- loop back to L144
  if not (k660 < u1551) then goto L174 end
  -- loop back to L76
end

-- block 167: 506 instructions
local function block167(...)
  goto L465
  while true do
    v1 = g65(g66, g198)
    goto L343
    while true do
      if v1 then goto L395 end
      goto L55
      while true do
        v2 = ?(g1, v1)
        if v2 then goto L256 end
        goto L35
        v3 = ?(v2)
        v4 = call_frame(0, 0)
        -- loop back to L156
        -- loop back to L372
        -- loop back to L256
        while true do
          v5 = k2158(k718)
          v6 = call_frame(0, 0)
          -- loop back to L336
          v7 = k620(u1552, k2159)
          -- loop back to L431
          -- frame: collect the arguments pushed so far
          u1553 = {}
          u1554 = {}
          -- loop back to L233
          -- loop back to L395
          if g199[k613] then goto L36 end
        end
        -- loop back to L424
        -- loop back to L111
        -- loop back to L174
        v8 = v7(g200, g201 == k2160)
        return u494
        v9 = v6(v8)
        u1555 = {}
        u1556 = v9
        -- loop back to L145
        -- loop back to L13
      end
      goto L129
      -- loop back to L441
      -- loop back to L32
      -- loop back to L177
      while true do
        -- loop back to L254
        v10 = k595(u1557 == k574)
        u1558 = {}
        u1559 = v10
        if not (k616[{}]) then
          -- loop back to L365
        end
        v11 = g202(k616[{}])
        u1560 = {}
        u1561 = v11
        -- loop back to L471
        v12 = g203(g204, g205)
        if v12 then goto L391 end
        goto L141
        v13 = k1275(g206, v12)
        -- loop back to L211
        -- loop back to L401
        -- loop back to L311
        -- loop back to L391
        -- loop back to L481
        if k2161 then goto L254 end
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
      return nil
      if v15 then goto L425 end
      -- loop back to L487
      while true do
        v16 = v14(k2162, v15)
        -- loop back to L307
        v17 = g213(g214, g215)
        if v17 then goto L177 end
      end
      -- loop back to L105
      -- loop back to L476
      if u494[k563] then goto L264 end
      -- loop back to L506
      if not (u494[k563]) then goto L174 end
    end
    -- loop back to L202
    goto L317
    while true do
      goto L298
      v18 = g216(k540)
      v19 = call_frame(0, 0)
      -- loop back to L447
      v20 = g217(g218, g219)
      if v20 then goto L111 end
      -- loop back to L66
      if u1562[k2150] then goto L343 end
      -- loop back to L349
      u1563 = u1562[k2150]
      u1564 = {}
      if not ({}) then goto L204 end
      -- loop back to L390
      v21 = u304(false, nil)
      -- loop back to L98
      if v21 then goto L476 end
      -- loop back to L190
      v22 = {}(g220, v21)
      -- loop back to L171
      -- loop back to L403
      v23 = g221(k2163)
      v24 = call_frame(0, 0)
      -- loop back to L473
      v25 = g222(u1565, k1462)
      -- loop back to L83
      if g223[g224] then goto L73 end
      -- loop back to L334
      v26 = g225[g223[g224]]()
      -- loop back to L440
      v27 = k531(false[false])
      -- loop back to L175
      if v27 then goto L481 end
      -- loop back to L137
      -- loop back to L325
      v28 = k1264(closure(0))
      -- loop back to L49
      v29 = g226(lad)
      v30 = call_frame(0, 0)
      -- loop back to L215
    end
    v31 = false(g227, v30)
    if v31 then goto L403 end
    -- loop back to L263
    v32 = g228(v31, g229)
    if v32 then goto L43 end
    -- loop back to L382
    -- loop back to L57
    -- loop back to L73
    v33 = u1566(k2164[k2165])
    if v33 then goto L451 end
    -- loop back to L450
    v34 = g230(v33)
    -- loop back to L204
    if v34 == k547 then goto L313 end
    -- loop back to L463
    -- loop back to L6
  end
  while true do
    -- loop back to L126
    goto L357
    v35 = g231(g232, k626)
    -- loop back to L183
    -- loop back to L122
    v36 = g233(g234, k2166)
    -- loop back to L264
    -- loop back to L277
    if not (v35 == k615) then goto L300 end
    -- loop back to L498
    while true do
      if v35 == k615 then goto L481 end
      -- loop back to L144
      return nil
      -- loop back to L43
      -- loop back to L339
      v37 = v35 == k615(g235, u1567)
      -- loop back to L225
      v38 = g236(g237, g238)
      -- loop back to L94
      if not (g239 < g240) then goto L374 end
    end
    goto L421
    v39 = v34 == k547(g241, g239 < g240)
    -- loop back to L353
  end
  -- loop back to L289
  -- loop back to L36
  while true do
    v40 = nil(k614, k505)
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
    u1568 = {}
    u1569 = k2167
    -- loop back to L252
    -- loop back to L69
    -- loop back to L313
    v43 = u1570[k568](k518, g245)
    if v43 then goto L357 end
    -- loop back to L356
    -- loop back to L286
    if g246[k2168] then goto L19 end
    -- loop back to L161
    return
    if not (g246[k2168]) then goto L311 end
    -- loop back to L379
    v44 = g247(v43, g248)
    goto L493
    -- loop back to L425
  end
  -- loop back to L231
  -- loop back to L300
  -- loop back to L366
end

-- block 168: 56 instructions
local function block168(...)
  goto L28
  return
  u1571 = {}
  goto L44
  while true do
    u483 = g249 .. k604 .. false .. false .. g114 .. k618 .. g155
    goto L41
    v1 = k601[k614](k601, k629)
    -- loop back to L56
    u1527 = v1
    v2 = g250(u665)
    u1572 = {}
    -- loop back to L32
  end
  while true do
    v3 = v1(v2, u445)
    return
    -- loop back to L51
  end
end

-- block 169: 109 instructions
local function block169(...)
  goto L14
  while true do
    if not (k630 >= g67) then goto L52 end
    -- loop back to L100
    goto L40
    v1 = k636(g105, g251)
    v2 = call_frame(0, 0)
    goto L23
    if not (k628 == nil) then goto L65 end
    -- loop back to L61
    -- loop back to L67
    v3 = k627(g252, g253)
    v4 = call_frame(0, 0)
    goto L43
    v5 = k673(v4)
    return
    return
    if u692 then goto L106 end
    -- loop back to L87
    u569 = {}
    u1573 = u692
    -- loop back to L7
  end
  while true do
    goto L80
    goto L65
    goto L72
    return k599
    -- loop back to L37
    v6 = k451[g254]()
    -- loop back to L45
    v7 = lad - v6(g255, g256)
    if {} then goto L40 end
    -- loop back to L11
    -- loop back to L31
    v8 = v7({})
    return
    -- loop back to L52
  end
  goto L106
  while true do
    if not (k606 >= k637) then goto L31 end
    -- loop back to L59
    v9 = g257(nil, k470)
    return nil
    u1574 = {}
    u1575 = k632
    -- loop back to L90
  end
end

-- block 170: 11 instructions
local function block170(...)
  v1 = g1(g65, g66)
  goto L11
  return
  return v1 == true
end

-- block 171: 279 instructions
local function block171(...)
  if not (u477) then
    goto L246
    while true do
      v1 = g258()
      goto L73
      if (v1 == k2169) then
        -- loop back to L201
        goto L124
        v2 = not g259(false, false)
        if not (v2) then
          -- loop back to L174
          v3 = u477(k564, v2)
          return
          v4 = ?(g1)
          u1576 = v4
          -- loop back to L196
          v5 = k2170[k2171](k615)
          v6 = k619(k513, k2172)
          -- loop back to L185
          u1577 = {}
          u1578 = v6
          -- loop back to L187
          v7 = k2173[nil](k2174)
          -- loop back to L103
        end
        while true do
          v8 = k2175(v7)
          u1579 = {}
          u1580 = v8
          goto L70
          -- loop back to L58
          -- loop back to L247
          v9 = g260()
          v10 = g261()
          -- loop back to L229
          while true do
            -- loop back to L167
            v11 = ?(? .. ? .. ? .. ? .. ? .. {} .. g262 .. u346 == k493 .. k2176 .. v9 .. k488 .. v10)
            -- loop back to L46
            -- loop back to L25
            while true do
              if not (k1269) then goto L256 end
              -- loop back to L39
              if k795[false] then goto L161 end
              goto L121
              v12 = g263[k2177](u1581)
              -- loop back to L161
              if not v12 then goto L104 end
              goto L132
              if not (u1582 == k649) then goto L104 end
            end
            goto L156
            v13 = u1582 == k649(u1583)
            -- loop back to L240
            v14 = k549(k460, k470)
            -- loop back to L79
          end
          -- loop back to L104
          v15 = u1584()
          return
          if (lad) then
            -- loop back to L181
          end
          if g264[k2178] then goto L279 end
          -- loop back to L267
          -- loop back to L60
        end
        v16 = k2179[k2165](k561)
        -- loop back to L143
        -- loop back to L256
        v17 = k627(u1585)
        u1586 = {}
        u1587 = v17
        -- loop back to L135
      end
      -- loop back to L22
      if g265[k442] then goto L28 end
      -- loop back to L232
      v18 = g266()
      v19 = g267()
      -- loop back to L7
    end
    -- loop back to L95
    -- loop back to L28
    if not (k2180 == k451) then goto L58 end
    -- loop back to L159
    goto L251
    if k2144 then goto L124 end
    -- loop back to L18
  end
  v20 = v18(k2144)
  u1588 = v20
  -- loop back to L13
  g268 = false
  -- loop back to L111
  v21 = g269(k1935[nil])
  goto L279
  -- loop back to L209
end

-- block 172: 28 instructions
local function block172(...)
  if not (u587) then
    goto L18
    if u1589 then goto L26 end
    goto L21
    goto L22
    -- loop back to L26
  end
  v1 = k604(k535)
  k451[k477] = v1
  -- loop back to L14
  v2 = u587(g2)
  k443[k530] = v2
  return
end

-- block 173: 26 instructions
local function block173(...)
  goto L17
  return
  goto L22
  while true do
    v1 = nil[k600](k448)
    v2 = call_frame(0, 1)
    return
    if u559 then goto L18 end
    goto L26
    -- loop back to L18
  end
end

-- block 174: 101 instructions
local function block174(...)
  v1 = k666(g4)
  if (v1 == k448) then
    goto L59
    goto L35
    goto L72
    return
    while true do
      return nil
      goto L26
      v2 = k539(closure(0))
      -- frame: collect the arguments pushed so far
      u1590 = {}
      u1591 = {}
      goto L37
      if not (nil) then goto L70 end
      -- loop back to L21
    end
    u1592 = {}
    u1593 = lad
    u1594 = nil
    u527 = true
    goto L97
    while true do
      goto L51
      if k462 == k609 then goto L72 end
      goto L64
      -- loop back to L99
      return u492, {}
      goto L79
      return nil
      while true do
        -- loop back to L92
        if not (u1595 == g270[k636] == k300) then goto L26 end
        -- loop back to L95
        v3 = k671(u1596)
        -- loop back to L74
      end
      v4 = k471(u1597)
      -- loop back to L50
    end
    while true do
      if not (v4) then goto L51 end
      -- loop back to L90
      return nil
      if not (u467) then goto L92 end
    end
    -- loop back to L84
  end
  if u467 then goto L35 end
  -- loop back to L13
  -- loop back to L70
end

-- block 175: 224 instructions
local function block175(...)
  goto L186
  while true do
    v1 = k2181(g271)
    -- loop back to L208
    while true do
      u1598 = closure(2)
      u1599 = {}
      u1600 = closure(3)
      -- loop back to L142
      goto L106
      goto L57
      -- loop back to L167
      goto L74
      while true do
        u1601 = k2182
        u1602 = k516
        u1603 = k2183
        goto L97
        -- loop back to L195
        while true do
          -- loop back to L173
          return
          while true do
            return k2174, k2184
            -- loop back to L203
            v2 = k2185(k2186, k58 .. k2187)
            -- loop back to L88
          end
          u1604 = u1605
          u1606 = {}
          u1607 = closure(0)
          -- loop back to L220
          u1574 = {}
          u545 = {}
          goto L113
          -- loop back to L86
        end
        u1608 = {}
        u1609 = {}
        u1610 = {}
        u1611 = {}
        u1612 = k1455
        u1613 = k2188
        -- loop back to L58
      end
      u1614 = closure(1)
      u1615 = {}
      -- loop back to L17
    end
    while true do
      v3 = k1461[k2178][k2189]()
      v4 = call_frame(0, 0)
      -- loop back to L196
      -- loop back to L131
    end
    while true do
      u1616 = {}
      u1617 = k2190
      u1618 = {}
      -- loop back to L127
      -- loop back to L42
      -- append the frame results to false
      -- loop back to L143
    end
    -- loop back to L112
    -- loop back to L157
    -- loop back to L11
  end
  goto L224
  -- loop back to L92
  u1619 = {}
  u1620 = k793
  -- loop back to L182
  -- loop back to L162
  -- loop back to L94
  -- loop back to L53
  -- loop back to L29
end

-- block 176: 25 instructions
local function block176(...)
  v1 = g62(u342, u375)
  goto L25
  while true do
    return g271 % u458
    return
    v2 = lad(g61, v1)
    v3 = call_frame(0, 0)
    -- loop back to L14
  end
  -- loop back to L16
end

-- block 177: 693 instructions
local function block177(...)
  goto L320
  while true do
    goto L399
    while true do
      goto L142
      while true do
        u1621 = op_c(g164, u1622)
        u1623 = g272
        u1624 = lad
        u520 = k4
        goto L245
        while true do
          -- loop back to L54
          k2191[lad] = g106 % g273
          -- fornum step on u1625
          if u1625 and u1625[3] > 0 and u1625[1] + u1625[3] <= u1625[2] then goto L29 end
        end
        goto L267
        u1626 = k2192
        -- fornum step on u293
        if u293 and u293[3] > 0 and u293[1] + u293[3] <= u293[2] then goto L407 end
        goto L239
        while true do
          v1 = k1935(k2168[k371 - k481], k2193)
          -- loop back to L104
          v2 = call_frame(0, 0)
          u1627 = {}
          u1628 = v2
          -- loop back to L550
          -- loop back to L43
        end
        while true do
          u1629 = {}
          u1630 = {}
          -- loop back to L421
          while true do
            u1631 = u1632
            goto L120
            while true do
              u1633 = {} + u1634 % k2194
              -- loop back to L154
              v3 = u1625(op_c(k470, u639), u1635)
              -- loop back to L685
              while true do
                u1636 = {}
                u1637 = u1638
                -- loop back to L538
                v4 = v3(g274, lad, g275, u1639)
                -- loop back to L479
                v5 = u67(v4 % k482, {} - {} * k2195)
                -- loop back to L163
                -- loop back to L126
                -- loop back to L475
                v6 = g276[u67 - u1625](k2141, nil)
                v7 = call_frame(0, 0)
                -- loop back to L81
              end
              u1640 = v7
              -- loop back to L304
              v8 = u1641(op_c(v5, u67[u1625 - k2196]), k2197)
              -- loop back to L681
              u1642 = g277
              -- loop back to L71
            end
            u1643 = u1644
            u1645 = u1646
            -- loop back to L665
            u1647 = u1648 % k2198
            -- loop back to L675
            -- loop back to L658
            u1649 = v8 - u411 * k2199 % k2200
            -- loop back to L356
            while true do
              -- loop back to L34
              v9 = u1298 + u1650(k445, k2201)
              v10 = call_frame(0, 0)
              -- loop back to L662
              -- loop back to L458
              v11 = u1651(u639)
              -- loop back to L361
              -- fornum: u1652 = {u639, false, v10 .. #u1653 % k2202 .. k2203 .. v11}
              if not ((v10 .. #u1653 % k2202 .. k2203 .. v11 > 0 and u639 <= false) or (v10 .. #u1653 % k2202 .. k2203 .. v11 <= 0 and u639 >= false)) then goto L574 end
              -- loop back to L375
              -- fornum: u127 = {g278, k2204, -k2174}
              if not ((-k2174 > 0 and g278 <= k2204) or (-k2174 <= 0 and g278 >= k2204)) then goto L419 end
              -- loop back to L491
              u1654 = v1 % k2178
              -- loop back to L290
              v12 = ?(u1655, u1644)
              v13 = g279(u1656)
              -- loop back to L504
              -- loop back to L652
              -- loop back to L161
            end
            return
            -- loop back to L77
            u1657 = g280 % u1658
            u1659 = u1660
            -- loop back to L65
          end
          goto L233
          u1661 = g281 % g282
          -- loop back to L503
          v14 = u1662(u1663, k2205)
          -- loop back to L563
          u1664 = v14
          u1665 = u1666
          -- loop back to L498
          u1667 = {}
          u1668 = closure(0)
          -- loop back to L617
          u1669 = {}
          u1670 = {}
          u1671 = {}
          -- loop back to L524
          -- loop back to L589
          -- loop back to L61
        end
        v15 = u1672(u1673)
        v16 = u1651(u304)
        v17 = u1651(u411)
        -- loop back to L512
        -- loop back to L384
        -- loop back to L228
        v18 = k2206(u1674, k2207)
        -- loop back to L634
        -- loop back to L334
        u1675 = k2208[k2209] % k1305
        -- fornum step on u1222
        if u1222 and u1222[3] > 0 and u1222[1] + u1222[3] <= u1222[2] then goto L642 end
        -- loop back to L14
        -- loop back to L206
        -- loop back to L219
        u1676 = {}
        u1677 = {}
        u1678 = {}
        u1679 = {}
        -- loop back to L15
      end
      u1680 = {} + {} % k2210
      goto L495
      v19 = u1655(k1306)
      u1681 = true .. v19
      -- loop back to L173
      while true do
        -- loop back to L97
        goto L444
        -- loop back to L37
        return u758 .. u127 .. k2211 .. k610 .. false + false[k2212] % k1322
        v20 = g283(u412, u51)
        -- loop back to L46
        while true do
          v21 = u1682(true[k613][g284], k658)
          -- loop back to L482
          -- loop back to L559
          u1683 = u342[k451]
          u1684 = u342
          u1685 = lad
          -- loop back to L226
          u1686 = {}
          u1687 = {}
          -- loop back to L186
          v22 = k2116(u1688, k2213)
          -- loop back to L87
          v23 = nil({}, k2163)
          -- loop back to L612
          -- loop back to L151
          while true do
            u1689 = {}
            u1690 = {}
            -- loop back to L181
            -- fornum: u293 = {nil, #u342, k1131}
            if not ((k1131 > 0 and nil <= #u342) or (k1131 <= 0 and nil >= #u342)) then goto L239 end
            -- loop back to L407
          end
          u1691 = {}
          u1692 = {}
          u1693 = {}
          u1694 = {}
          u1695 = {}
          u1696 = {}
          u1697 = nil
          u1698 = k2158
          u1699 = k648
          u1700 = k2214
          u1701 = k2215
          u1702 = k2216
          -- loop back to L235
          v24 = u1652(k2217)
          u1703 = u293 .. v24
          -- loop back to L173
          u1704 = {}
          u1705 = g285
          -- loop back to L194
          if ({} == g286) then goto L282 end
          -- loop back to L301
          -- loop back to L368
        end
        v25 = u1706 - k2218(u1707, k2219)
        v26 = call_frame(0, 0)
        -- loop back to L448
        v27 = g287({}[v26 - k632], k2220)
        -- loop back to L465
        v27[g288] = u1708
        -- fornum step on u1652
        if u1652 and u1652[3] > 0 and u1652[1] + u1652[3] <= u1652[2] then goto L375 end
        -- loop back to L574
        v28 = call_frame(0, 0)
        u1709 = {}
        u1710 = v28
        -- loop back to L254
        -- loop back to L345
      end
      -- loop back to L129
      -- fornum: u1222 = {lad + k649 % k669, k2221, k2222}
      if not ((k2222 > 0 and lad + k649 % k669 <= k2221) or (k2222 <= 0 and lad + k649 % k669 >= k2221)) then goto L14 end
    end
    goto L642
    -- loop back to L326
    v29 = u1625(u1711 + u1712, k2223)
    v30 = call_frame(0, 0)
    u1713 = {}
    u1714 = v30
    goto L543
    v31 = u1715(u1716)
    -- loop back to L176
    while true do
      v32 = u1717(v31)
      v33 = false(nil)
      -- loop back to L269
      u1718 = {}
      u1719 = u1720
      u1721 = v33
      u1722 = u1723
      -- loop back to L690
      v34 = u1724(false[u1625 - k2224], k505)
      -- loop back to L108
      -- loop back to L312
      u1725 = {}
      -- loop back to L133
      goto L606
      v35 = g289(u1726, k2225)
      -- loop back to L390
      -- fornum: u1625 = {k2226, k1405, k2227}
      if not ((k2227 > 0 and k2226 <= k1405) or (k2227 <= 0 and k2226 >= k1405)) then goto L267 end
      -- loop back to L29
      while true do
        v36 = v35(g290, k559)
        v37 = call_frame(0, 0)
        u1727 = {}
        u1728 = v37
        -- loop back to L217
        -- loop back to L211
        u1729 = {}
        u1730 = {}
        u1731 = {}
        u1732 = {}
        u1733 = {}
        -- loop back to L376
        -- loop back to L405
        v38 = u67 + u1625 - k2228 * k1171(u1734, k605)
        -- loop back to L577
      end
      v39 = u1735(u1736)
      -- loop back to L514
    end
    u1737 = {}
    u1738 = false
    -- loop back to L352
    v40 = false(u1739, k868)
    -- loop back to L468
    -- loop back to L293
    u1740 = {}
    u1741 = {}
    -- loop back to L10
  end
  v41 = v40(g291, lad, g292 + g293 + k2229 % {} + k442)
  -- frame: collect the arguments pushed so far
  -- loop back to L590
  u1742 = true .. u492
  -- fornum step on u127
  if u127 and u127[3] > 0 and u127[1] + u127[3] <= u127[2] then goto L491 end
  -- loop back to L419
  u1743 = true
  u1744 = u1745
  -- loop back to L319
  -- loop back to L190
  -- loop back to L114
  v42 = u1625(k456, u51)
  -- loop back to L364
  u1746 = g294
  -- loop back to L626
end

-- block 178: 13 instructions
local function block178(...)
  v1 = k540[k451](k448, u1747)
  goto L13
  return
  return
end

-- block 179: 15 instructions
local function block179(...)
  goto L13
  while true do
    return u342[k550]
    v1 = u342(?, k451, closure(0))
    -- loop back to L9
  end
  return
end

-- block 180: 18 instructions
local function block180(...)
  goto L14
  v1 = k448(u1748, k447)
  goto L16
  v2 = call_frame(0, 1)
  return
  return
end

-- block 181: 143 instructions
local function block181(...)
  goto L32
  while true do
    v1 = k2140 < #u684(u1749, k1412)
    -- loop back to L52
    -- loop back to L8
  end
  while true do
    v2 = call_frame(0, 0)
    u1750 = v2
    goto L78
    while true do
      v3 = ?[k41](g120, k476)
      v4 = call_frame(0, 0)
      goto L29
      u1751 = ? .. v4
      -- fornum step on u494
      if u494 and u494[3] > 0 and u494[1] + u494[3] <= u494[2] then goto L137 end
      goto L51
      if (?) then
        -- loop back to L142
        while true do
          v5 = u204(u375 .. false)
          v6 = call_frame(0, 0)
          goto L45
          v7 = g295(g29 .. v6)
          return
          -- loop back to L41
        end
        v8 = call_frame(0, 0)
        u1752 = lad .. v8
        -- loop back to L118
        return
        v9 = g296(u1753, u1754)
        u1755 = {}
        u1756 = v9
        -- loop back to L90
        -- loop back to L123
      end
      -- loop back to L74
      v10 = k622(u1757, k457 - k1282)
      u1758 = nil[k463] .. v10
      -- loop back to L121
      -- loop back to L17
      u1759 = {}
      u1760 = k629
      u1761 = lad
      -- fornum: u494 = {k493, k451, k627}
      if not ((k627 > 0 and k493 <= k451) or (k627 <= 0 and k493 >= k451)) then goto L51 end
      -- loop back to L137
      -- loop back to L22
    end
    -- loop back to L112
    u1762 = {}
    -- loop back to L93
    v11 = k621(k545)
    -- loop back to L80
    -- loop back to L58
    v12 = g297(u1763)
    -- loop back to L18
  end
end

-- block 182: 57 instructions
local function block182(...)
  goto L54
  while true do
    -- loop back to L34
    u1764 = u337 .. k451 .. u1765
    -- loop back to L36
    u1766 = {}
    u1767 = k549 .. g67[k548]
    -- loop back to L28
    if not (g1) then goto L36 end
    -- loop back to L10
  end
  while true do
    u1768 = ?
    if not (u1769) then goto L19 end
    -- loop back to L57
    v1 = g298(u476)
    goto L42
    -- loop back to L13
    return u473
    v2 = u1769(lad .. k530 .. u1770)
    -- loop back to L16
    -- frame: collect the arguments pushed so far
    u1771 = {}
    u1772 = {}
    u1773 = ? .. ? .. ? .. v2
    -- loop back to L21
  end
  return
  -- loop back to L37
  -- loop back to L19
end

-- block 183: 10 instructions
local function block183(...)
  goto L8
  return
  v1 = g62(u532)
  v2 = call_frame(0, 1)
  return
end

-- block 184: 134 instructions
local function block184(...)
  v1 = g1(u477)
  goto L64
  while true do
    if not (g68) then goto L39 end
    -- loop back to L117
    while true do
      u361 = nil
      -- loop back to L8
      return
      v1[k718] = k2230
      -- loop back to L42
      if (?) then
        -- loop back to L63
      end
      if ? then goto L10 end
    end
    -- loop back to L125
    while true do
      u1774 = {}
      u1775 = ?
      u1776 = ?
      -- loop back to L17
      v2 = ?(u1777)
      -- loop back to L111
      goto L56
      while true do
        return nil
        u411[k41][k672] = u1522
        -- loop back to L51
        -- loop back to L39
      end
      if not (? == v2 == k491) then goto L88 end
      -- loop back to L85
      -- loop back to L69
      k451[k466] = u1778
      -- loop back to L15
      return {}
      v3 = ?(k671)
      -- frame: collect the arguments pushed so far
      u1779 = {}
      -- loop back to L24
    end
    -- loop back to L22
    u1780 = {}
    u1781 = u494
    goto L94
    ?[k2231] = k619
    ?[?] = ?
    goto L72
    v4 = ?(?, ?)
    -- frame: collect the arguments pushed so far
    u1782 = {}
    u1783 = {}
    goto L97
    -- loop back to L44
    -- loop back to L57
    if not (u1784) then
      -- loop back to L129
      v5 = u1784(u1785)
      -- loop back to L46
      u1786 = k576
      u1787 = v5
      if not (u1788) then goto L111 end
      -- loop back to L121
    end
    v6 = k640(u1788)
    u1789 = v6
    -- loop back to L8
  end
  if not (closure(0)) then goto L44 end
  goto L133
  -- loop back to L54
  -- loop back to L29
  v7 = k465(u1790)
  -- loop back to L10
  -- loop back to L108
  if u1791[k371] then goto L56 end
  -- loop back to L37
end

-- block 185: 20 instructions
local function block185(...)
  goto L10
  return
  v1 = k601[k451](k601, k447)
  v2 = v1[k548](v1, g299)
  return
end

-- block 186: 99 instructions
local function block186(...)
  u598 = {}
  u2 = closure(0)
  v1 = k2178(closure(1))
  goto L22
  goto L58
  while true do
    return
    g300[k569][k447] = closure(9)
    k2232[k574] = closure(10)
    goto L49
    g301[{}] = closure(4)
    -- loop back to L96
    k559[k623] = closure(11)
    g302[k575] = closure(12)
    v2 = ?(?, ?, g158)
    -- loop back to L27
  end
  ?[?] = v2
  ?[k641] = g303[k640]
  goto L75
  while true do
    k459[true] = nil
    goto L86
    k2200[closure(7)] = closure(2)
    closure(3)[{}] = {}
    -- loop back to L39
    ?[k455] = k451
    ?[k612] = closure(8)
    -- loop back to L33
    ?[?] = closure(5)
    -- loop back to L70
  end
end

-- block 187: 9 instructions
local function block187(...)
  v1 = k451(k535, k530)
  return
end

-- block 188: 65 instructions
local function block188(...)
  goto L35
  while true do
    {}[k626] = g64
    goto L47
    ?[g1] = g22
    -- loop back to L63
    ?[k455] = g304
    ?[k458] = g305
    goto L23
    ?[k471] = g107
    ?[k986] = g306
    ?[k628] = g307
    -- loop back to L53
    g308[k531] = k300
    k1433[k620] = {}
    ?[k541] = g309
    -- loop back to L7
  end
  ?[k641] = g310
  -- loop back to L13
  ?[k451] = g193
  -- loop back to L9
  true[nil] = g311
  ?[?] = k564
  return
end

-- block 189: 8 instructions
local function block189(...)
  v1 = g4[k451](u564)
  return
  return
end

-- block 190: 8 instructions
local function block190(...)
  goto L7
  return
  v1 = g4[k451]()
  return
end

-- block 191: 12 instructions
local function block191(...)
  goto L10
  v1 = g14[k451]()
  return
  return
end

-- block 192: 12 instructions
local function block192(...)
  goto L10
  v1 = {}({})
  return
  return
end

-- block 193: 9 instructions
local function block193(...)
  goto L7
  v1 = g4[k451](u1747)
  return
  return
end

-- block 194: 1 instructions
local function block194(...)
  return
end

-- block 195: 10 instructions
local function block195(...)
  v1 = g4[k451]()
  return
  return
end

-- block 196: 11 instructions
local function block196(...)
  goto L10
  return
  v1 = g61[k451]()
  return
end

-- block 197: 12 instructions
local function block197(...)
  v1 = g4[k451](u587)
  goto L11
  return
  return
end

-- block 198: 9 instructions
local function block198(...)
  v1 = g4[k451](u564, u1526)
  return
  return
end

-- block 199: 1 instructions
local function block199(...)
  return
end

-- block 200: 70 instructions
local function block200(...)
  if not (u477) then
    goto L10
    return
    goto L30
    v1 = g1(u477, k534)
    -- loop back to L62
    while true do
      -- loop back to L44
      if (u1792 == k628) then goto L57 end
      -- loop back to L24
    end
  end
  v2 = g119[k451](u1792 ~= k628)
  u556 = v2
  -- loop back to L11
  v3 = true(nil)
  goto L57
  while true do
    v4 = v3(closure(0))
    -- loop back to L28
    while true do
      goto L59
      if not false then
        -- loop back to L56
      end
    end
    g312 = false
    return g313
    v5 = u342()
    -- loop back to L47
  end
end

-- block 201: 14 instructions
local function block201(...)
  if (k451) then
    -- loop back to L11
  end
  while true do
    return
    v1 = k506(k413, g18)
    goto L14
    -- loop back to L7
  end
end

-- block 202: 29 instructions
local function block202(...)
  goto L25
  while true do
    u1793 = closure(0)
    u531 = k451
    if (u532) then
      goto L12
      goto L23
      while true do
        return u375
        -- loop back to L13
      end
      return
    end
    if k535 then goto L13 end
    -- loop back to L21
    v1 = false(k535)
    -- frame: collect the arguments pushed so far
    u340 = {}
    u482 = {}
    -- loop back to L5
  end
end

-- block 203: 32 instructions
local function block203(...)
  if (k628) then
    -- loop back to L25
    while true do
      if k628 then goto L22 end
      -- loop back to L12
      if not (k628) then goto L4 end
    end
    -- loop back to L20
  end
  while true do
    if not (k628) then goto L6 end
    goto L31
    goto L22
    return
    v1 = k451(k465)
    -- loop back to L4
    return v1
    -- loop back to L8
  end
  v2 = nil(k569)
  -- loop back to L6
end

-- block 204: 88 instructions
local function block204(...)
  goto L54
  while true do
    return u654
    -- loop back to L86
    while true do
      v1 = k557(closure(0))
      -- frame: collect the arguments pushed so far
      u1794 = {}
      u1795 = {}
      goto L23
      return u1796
      u1797 = lad
      u1798 = ?
      -- loop back to L56
      if not (u1799 == k535) then goto L14 end
    end
    -- loop back to L6
  end
  while true do
    goto L44
    while true do
      return u1800
      if not (k451 .. u1801) then goto L22 end
      -- loop back to L39
    end
    return
    u1802 = {}
    u1803 = ? .. g1[k561][k530]
    -- loop back to L29
    while true do
      if not (u665) then goto L40 end
      goto L53
      -- loop back to L10
      if u204 then goto L69 end
      -- loop back to L68
      if not (u204) then goto L48 end
    end
    goto L61
    -- loop back to L74
    goto L69
    u1804 = {}
    u672 = k470
    -- loop back to L37
  end
  -- loop back to L22
  v2 = k622(g314)
  -- loop back to L48
  v3 = u204(v2 == k485, k554)
  -- loop back to L40
  -- loop back to L14
end

-- block 205: 29 instructions
local function block205(...)
  goto L17
  while true do
    v1 = g315()
    goto L13
    goto L25
    goto L19
    v2 = g181()
    -- loop back to L6
  end
  v3 = k447(v2 .. k451)
  return
  return
end

-- block 206: 490 instructions
local function block206(...)
  if not (u684) then
    goto L432
    while true do
      -- loop back to L446
      while true do
        -- loop back to L405
        if k2233[k1274] then goto L229 end
        -- loop back to L304
        v1 = k2234(k2233[k1274])
        u1805 = {}
        u1623 = v1
        -- loop back to L150
        v2 = g316(u1806)
        u1807 = {}
        -- loop back to L191
        -- loop back to L412
        u1808 = ? .. ? .. ? .. u684 .. k463 .. v2
        v3 = g317(u1809)
        -- loop back to L151
        while true do
          if not (v3) then goto L71 end
          -- loop back to L142
          v4 = g318(g319, g320)
          -- loop back to L135
          -- loop back to L360
          v5 = k2235[k2236](k640)
          -- loop back to L394
          u1810 = k2237
          -- loop back to L381
          if not (k2238) then goto L300 end
          -- loop back to L285
          u1811 = {}
          u1812 = k2238
          v6 = g321(u1813)
          -- loop back to L43
        end
        -- loop back to L483
        v7 = u492(g322, u1814)
        g323 = true
        -- loop back to L327
        v8 = g324()
        -- loop back to L478
        v9 = g325()
        -- loop back to L299
        v10 = true(nil .. v8 .. k634 .. g326 .. nil .. k1987 .. v9)
        u1815 = {}
        u1816 = v10
        -- loop back to L212
        if k1449 then goto L405 end
        -- loop back to L10
      end
      while true do
        u1817 = k2239
        goto L175
        v11 = u1818()
        return
        -- loop back to L12
        u1819 = {}
        u1820 = false
        v12 = g327(u1821)
        -- loop back to L81
        v13 = nil(v12, k655)
        -- loop back to L369
        k2240[false] = v13
        -- loop back to L92
        -- loop back to L131
        v14 = g328(g329, u1822)
        -- loop back to L319
        goto L190
        -- loop back to L454
        u1823 = u375 .. k1449 .. lad .. k986 .. u1824 .. g330 .. k41 .. k1464 .. v14
        goto L249
        while true do
          v15 = u503()
          -- loop back to L330
          -- loop back to L267
          -- loop back to L14
          return
          v16 = u1825[k2241](k2199)
          u1826 = {}
          u1827 = v16
          -- loop back to L291
          if not (u1828) then
            -- loop back to L445
            v17 = u1828false
            u1829 = {}
            u1830 = v17
            -- loop back to L399
          end
          -- loop back to L201
        end
        v18 = u1831(g331[k1535])
        if not (v18 == k2142) then goto L282 end
        -- loop back to L403
        -- loop back to L219
        if not (u1832[k2242]) then goto L357 end
        -- loop back to L470
        -- loop back to L71
        v19 = g332()
        -- loop back to L419
        if v19 then goto L14 end
        -- loop back to L215
        if not (k2243[v19]) then goto L476 end
        -- loop back to L138
      end
      v20 = g222()
      -- loop back to L121
      -- loop back to L383
      goto L300
      if true[k2195] then goto L131 end
      -- loop back to L171
      -- loop back to L33
      if {} .. {} .. k2166[k1430] .. true[k2195] then goto L163 end
      -- loop back to L435
      -- loop back to L229
      v21 = v20(k462)
      u1833 = {}
      u1834 = v21
      -- loop back to L20
      goto L357
      g333 = true
      v22 = g334()
      goto L347
      v23 = g335()
      goto L367
      v24 = k465(k554, true, true, v22)
      u1835 = v24
      if u1836 then goto L175 end
      -- loop back to L64
      v25 = g336()
      v26 = g337()
      -- loop back to L113
      if not (u1837[k2244]) then goto L369 end
      -- loop back to L56
      v27 = v26(k663)
      -- loop back to L7
    end
    goto L441
    u1838 = {}
    u1839 = nil
    -- loop back to L270
    -- loop back to L79
    v28 = u1840[k2245](k2246)
    -- loop back to L160
    v29 = k2247(k397, k467)
    -- loop back to L218
    u1841 = {}
    -- loop back to L75
    v30 = u1842()
    return
    v31 = k604 .. v28 .. k2248(lad)
    u1843 = {}
    u1844 = v31
    -- loop back to L95
    u1845 = {}
    u1846 = g338
    -- loop back to L305
    v32 = g339()
    -- loop back to L274
    -- loop back to L282
    u1847[k2249] = v32
    return g340
    -- loop back to L225
    goto L460
    -- loop back to L163
    v33 = g341()
    -- loop back to L265
    -- loop back to L248
    v34 = k2250({}, g342)
    -- loop back to L175
    u1848 = {}
    -- loop back to L38
    -- loop back to L186
  end
  u1849 = u1850 .. k2251 .. g22 .. g343 .. {} .. false .. u1851
  if u1852[k496] then goto L219 end
  -- loop back to L256
  -- loop back to L422
  if not (u1853[k2252]) then goto L225 end
  -- loop back to L429
  v35 = u1853[k2252]()
  v36 = g344()
  -- loop back to L459
  v37 = v35(k658, v36)
  v38 = g345()
  -- loop back to L260
end
