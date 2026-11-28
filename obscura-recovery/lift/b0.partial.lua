-- Intermediate listing, lifted with wYnFuscate Deobfuscator (static).
-- One function per decoded block. Statement order, and the operation each
-- statement performs, come from the handler bodies; *which stack slot feeds
-- which operand* is only exact for single-effect handlers, so treat this as
-- an IL listing, not as runnable Lua.
--
-- named objects: 471 constants (k1...), 374 upvalues (u1...), 6 globals (g1...).
-- names are assigned in order of first use, so k1 is the first constant the code touches.
-- constants: k1=3259, k2=4984, k3=1966, k4=412, k5=522, k6=2938, k7=3673, k8=3403, k9=136, k10=7309, k11=355, k12=5613, ... (+459)
-- upvalues: u1=5914389, u2=10337519, u3=6324216, u4=13348851, u5=16469984, u6=4108002, u7=14638882, u8=14383232, u9=374593, u10=6073340, u11=10255637, u12=8482464, ... (+362)
-- globals: g1=1725969, g2=3118136, g3=15593993, g4=1786498, g5=11292637, g6=15715051
--

-- block 0: 2693 instructions
local function block0(...)
  while true do
    u1 = {}
    ::L3::
    u2 = closure(0)
    goto L2657
    ::L6::
    u3 = {}
    u4 = true
    u5 = {}
    goto L1143
    ::L15::
    k1[closure(53)] = true
    ?[k2] = true
    goto L2062
    ::L21::
    ?[?] = ?
    goto L595
    goto L1936
    ::L38::
    k3[k4] = k5
    goto L1463
    ::L45::
    goto L1652
    ::L46::
    if true then goto L871 end
    goto L1063
    ::L48::
    v1 = u6()
    goto L121
    ::L52::
    u7 = {}
    u8 = v1
    v2 = k6(u9)
    goto L1720
    ::L58::
    v3 = k7[k8](k9)
    if (v3 == k10) then goto L1652 end
    goto L1476
    ::L67::
    goto L516
    ::L72::
    k11[k12] = closure(4)
    goto L1656
    ::L76::
    if k13 then goto L2565 end
    goto L1260
    ::L79::
    v4 = u10()
    goto L932
    ::L83::
    goto L868
    ::L87::
    goto L2159
    ::L88::
    v5 = k14(closure(41))
    goto L1984
    ::L93::
    v4[k15[k16]] = v5
    goto L2385
    ::L97::
    k17[closure(3)] = true
    goto L1339
    ::L101::
    goto L2663
    ::L106::
    u11 = {}
    goto L1029
    ::L113::
    goto L259
    ::L117::
    v6 = u12()
    goto L2620
    ::L121::
    goto L2551
    ::L125::
    goto L2107
    ::L129::
    u13 = {}
    u14 = k18
    k19[true] = false
    goto L1299
    ::L139::
    u15 = {}
    u16 = false
    goto L2590
    -- swap nil <-> false
    ::L147::
    v7 = nil()
    goto L1446
    ::L156::
    if (u17) then goto L1533 end
    goto L1873
    ::L158::
    v8 = {}(k20, u17)
    v9 = call_frame(0, 0)
    u18 = {}
    goto L1906
    ::L162::
    goto L625
    ::L168::
    {}[k21] = true
    {}[k22] = true
    goto L721
    ::L177::
    if (k23) then goto L577 end
    goto L1037
    ::L179::
    -- swap k24 <-> k24[k25]
    v10 = k24[k25](k24, k26)
    u19 = {}
    u20 = v10
    u21 = {}
    u22 = false[false]
    if not (k27) then goto L1641 end
    goto L2231
    ::L199::
    k27[k28] = true
    goto L2218
    ::L203::
    if not (k29) then goto L1100 end
    goto L1494
    ::L205::
    k30[k23] = u23
    k31[k32] = true
    goto L1049
    ::L210::
    goto L1266
    ::L215::
    v11 = k33(u24)
    if (v11) then goto L820 end
    goto L2235
    ::L221::
    goto L162
    ::L228::
    -- swap k34[k35] <-> nil
    v12 = nil(k34[k35], k36)
    goto L1136
    ::L235::
    k37[k38] = k39
    nil[k40] = true
    goto L2576
    ::L243::
    u25 = {}
    u26 = k41
    goto L1732
    ::L247::
    if not (u27) then goto L1768 end
    goto L125
    ::L251::
    u28 = {}
    u29 = true
    u30 = {}
    goto L439
    ::L255::
    v13 = u31(u27)
    u32 = {}
    u33 = v13
    goto L397
    ::L259::
    v14 = v11(k42)
    goto L2308
    ::L269::
    if not (k43) then goto L2311 end
    goto L1155
    ::L273::
    goto L606
    ::L274::
    if not ({}) then goto L2074 end
    goto L1482
    ::L278::
    v15 = k44(k45)
    v16 = call_frame(0, 1)
    -- frame: collect the arguments pushed so far
    goto L1917
    ::L285::
    u34 = v16
    u35 = v14
    goto L1976
    ::L292::
    if (closure(23) ~= nil) then goto L1724 end
    goto L1901
    ::L295::
    v17 = closure(23) ~= nil(closure(20))
    goto L1348
    ::L299::
    k46[v17] = true
    goto L21
    ::L306::
    u36 = true
    goto L328
    ::L313::
    k47[true] = true
    u37[k48] = true
    goto L1550
    ::L323::
    if false then goto L129 end
    goto L555
    ::L328::
    false[false] = closure(56)
    u38[k49] = closure(57)
    goto L1252
    ::L337::
    goto L2500
    ::L344::
    if not (k50) then goto L582 end
    goto L2273
    ::L346::
    k51[k52] = closure(67)
    u39[k53] = closure(68)
    goto L2469
    ::L356::
    v18 = k54()
    goto L323
    ::L365::
    k55[true] = v18
    goto L728
    ::L372::
    v19 = k56(u40, k57)
    goto L1761
    ::L378::
    goto L1183
    ::L381::
    v20 = u41()
    -- swap nil <-> false
    goto L863
    ::L389::
    k58[k59] = true
    goto L97
    ::L397::
    goto L467
    ::L401::
    k60[k61] = true
    goto L1735
    ::L405::
    u42 = {}
    u43 = {}
    goto L285
    ::L409::
    u44 = false
    if u45 then goto L2099 end
    goto L381
    ::L414::
    goto L1860
    ::L418::
    v21 = u46(k62)
    -- swap nil <-> false
    v22 = call_frame(0, 1)
    v23 = call_frame(0, 0)
    goto L1372
    ::L426::
    v22[v23] = true
    k63[k64] = true
    u47[k65] = true
    k66[k67] = true
    goto L299
    ::L439::
    u48 = closure(44)
    goto L1592
    ::L444::
    k68[k69] = true
    goto L2519
    ::L453::
    goto L2150
    ::L457::
    goto L1170
    ::L461::
    goto L954
    ::L465::
    if not (k70) then goto L2620 end
    goto L117
    ::L467::
    closure(22)[{}] = lad
    -- swap u49 <-> u49[k71]
    goto L1279
    ::L475::
    v24 = u50(k72, true, lad, u51, u52, k73, u49[k71], u49, u53, k74, k75, k76, k77, k78)
    u54 = {}
    goto L1668
    ::L485::
    goto L278
    ::L489::
    goto L2055
    ::L493::
    v25 = k79(closure(24))
    goto L1815
    ::L500::
    {}[k80] = true
    goto L444
    ::L506::
    goto L547
    ::L515::
    goto L994
    ::L516::
    v26 = k81(k82, k83)
    v27 = call_frame(0, 0)
    goto L1768
    ::L519::
    k84[k85] = v27
    k86[k87] = true
    goto L2005
    ::L524::
    true[u55] = k88
    v25[k89] = true
    goto L978
    ::L533::
    goto L251
    ::L536::
    goto L255
    ::L541::
    v28 = u56()
    goto L2343
    ::L545::
    if not (k90) then goto L1514 end
    goto L851
    ::L547::
    v29 = u57(k91, u58, u59, k92, k93, closure(43), k94[k95], k96, k97, k98)
    u60 = {}
    u61 = v29
    goto L1568
    ::L555::
    goto L129
    ::L561::
    goto L2488
    ::L566::
    k99[k100] = true
    goto L621
    ::L572::
    u62 = k101
    u63 = {}
    u64 = closure(52)
    goto L6
    ::L577::
    u65 = {}
    u66 = k102
    if not (k103) then goto L878 end
    goto L1685
    ::L582::
    goto L2647
    ::L590::
    goto L2411
    ::L593::
    if (k104) then goto L2456 end
    goto L2319
    ::L595::
    u67[u67[k105]] = k104
    k103[k106] = true
    goto L2086
    ::L600::
    goto L561
    ::L606::
    -- swap nil <-> false
    v30 = k107(closure(13))
    goto L1944
    ::L614::
    v31 = k108(k109, v30)
    if not (v31) then goto L46 end
    goto L2356
    ::L617::
    v32 = u68()
    goto L844
    ::L621::
    v31[k110] = k111
    goto L1317
    ::L625::
    v33 = nil(k112, v24, u69, k113, k114, u70, k115, k116)
    u71 = {}
    u72 = v33
    goto L1147
    ::L632::
    -- swap {} <-> u73
    v34 = u73({}, u74)
    goto L52
    ::L636::
    -- swap k117 <-> {}[v34]
    goto L158
    ::L640::
    goto L757
    ::L643::
    u75 = k118
    u76 = {}
    u77 = closure(33)
    u78 = {}
    u79 = closure(34)
    goto L215
    ::L652::
    v35 = u80()
    goto L58
    ::L659::
    {}[v34][k117] = u81
    u82 = k119
    u83 = k120
    goto L2242
    ::L665::
    v36 = k121(v9, k122[k123], k124, k125, true, u84, k126, u85, k127, k128, k129)
    goto L2449
    ::L672::
    u86 = {}
    u87 = closure(1)
    goto L93
    ::L689::
    if not (closure(2)) then goto L2535 end
    goto L2179
    ::L693::
    v37 = {}(k130, k131)
    if not (v37) then goto L177 end
    goto L1364
    ::L707::
    v38 = v37(closure(11))
    u88 = {}
    goto L2674
    ::L713::
    if not (v38) then goto L465 end
    goto L1741
    ::L715::
    goto L2401
    ::L721::
    u39[k132] = true
    goto L1286
    ::L728::
    {}[k133] = true
    lad[k134] = true
    v38[k135] = true
    k136[k137] = true
    k138[k139] = true
    goto L519
    ::L747::
    goto L689
    ::L750::
    v39 = k140(u89)
    goto L1850
    ::L757::
    u90 = {}
    u91 = v39 == k141
    goto L2246
    ::L761::
    goto L1524
    ::L765::
    k142[k143] = true
    -- swap nil <-> true
    u92 = {}
    goto L643
    ::L774::
    u93 = {}
    u94 = nil
    u95 = {}
    u96 = k144 .. k145
    goto L536
    ::L782::
    if (k146 == true) then goto L932 end
    goto L79
    ::L785::
    goto L418
    ::L796::
    u97 = {}
    u98 = closure(5)
    goto L2597
    ::L804::
    goto L2559
    ::L808::
    false[k147] = u99[k148]
    goto L2210
    ::L812::
    u100 = {}
    u101 = k149
    goto L2642
    ::L816::
    v40 = u102()
    goto L828
    ::L820::
    if not (u103) then goto L1831 end
    goto L2295
    ::L822::
    u104 = {}
    u105 = u106[k150]
    goto L2093
    ::L828::
    goto L489
    ::L829::
    goto L1117
    ::L840::
    k151[k152] = true
    goto L168
    ::L844::
    goto L983
    ::L851::
    v41 = u107()
    goto L1514
    ::L855::
    u108 = {}
    u109 = true
    goto L2684
    ::L863::
    goto L2099
    ::L864::
    k153[u110] = true
    goto L2360
    ::L868::
    if (true == k154) then goto L1401 end
    goto L2433
    ::L871::
    u111 = {}
    u112 = nil[k155]
    if not (nil) then goto L177 end
    goto L693
    ::L878::
    if (nil) then goto L1178 end
    goto L2303
    ::L880::
    v42 = u113()
    goto L515
    ::L884::
    goto L665
    -- swap nil <-> true
    ::L894::
    k156[k157] = true
    goto L500
    ::L898::
    u114 = {}
    u115 = {}
    u116 = k158
    u117 = k159
    goto L2517
    ::L908::
    goto L1012
    ::L912::
    v43 = u118()
    goto L822
    ::L916::
    u119 = closure(48)
    u120 = {}
    u121 = closure(49)
    u122 = {}
    goto L1397
    ::L928::
    v44 = u123()
    goto L87
    ::L932::
    if (u124[k160] == u125) then goto L2343 end
    goto L541
    ::L939::
    goto L1360
    ::L944::
    v45 = k161(k162, k163, k164, true)
    goto L2456
    ::L948::
    v46 = k165[v45](closure(32))
    goto L2015
    ::L954::
    goto L1082
    ::L961::
    v47 = k166(k167)
    if not (u51) then goto L689 end
    goto L747
    ::L966::
    v47[u51] = true
    k168[k169] = true
    goto L1726
    ::L974::
    v44[k170] = true
    goto L426
    ::L978::
    closure(50)[k171] = true
    goto L1232
    ::L983::
    goto L1953
    ::L989::
    k172[k173] = {}
    k174 * true[k175] = true
    goto L1882
    ::L994::
    v48 = {}(closure(9))
    goto L1520
    ::L1007::
    k176[v43] = k177
    u46[k178] = true
    goto L1040
    ::L1012::
    v49 = {}(u126)
    goto L1808
    ::L1018::
    v50 = k179(k180, k181)
    v51 = call_frame(0, 0)
    goto L177
    ::L1023::
    not u127[u49] = v51
    u128[k182] = closure(70)
    goto L715
    ::L1029::
    u129 = true
    goto L1076
    ::L1037::
    goto L577
    ::L1040::
    k183[k184] = true
    goto L1931
    ::L1045::
    v52 = k185()
    goto L1921
    ::L1049::
    u130 = {}
    u131 = v52
    u132 = {}
    u133 = closure(6)
    goto L1528
    ::L1057::
    k186[k187] = true
    goto L1660
    ::L1063::
    goto L871
    ::L1066::
    -- swap nil <-> k188[k189]
    u134 = nil
    u135 = k188[k189]
    goto L908
    ::L1076::
    if not (lad) then goto L1919 end
    goto L1744
    return
    ::L1082::
    -- swap nil <-> false
    goto L101
    ::L1100::
    if (u136 == k190) then goto L2599 end
    -- swap nil <-> true
    goto L1866
    ::L1111::
    k191[u136 ~= k190] = false
    k192[k193] = false
    goto L566
    ::L1117::
    v53 = {}(lad, true, true, k194, k195, k196, {}, k197, k198, k199, k200, k201, k202)
    u137 = {}
    u138 = v53
    goto L600
    ::L1128::
    -- swap u139 <-> u139[k203]
    goto L1960
    ::L1136::
    v54 = call_frame(0, 0)
    u140 = {}
    u141 = v54
    goto L1498
    ::L1142::
    goto L2252
    ::L1143::
    u142 = k204
    u143 = {}
    goto L2484
    ::L1147::
    goto L884
    ::L1155::
    u144 = true
    goto L2311
    ::L1158::
    v55 = u145()
    goto L2217
    ::L1165::
    goto L1434
    ::L1170::
    v56 = k205(k206)
    goto L405
    ::L1174::
    goto L228
    ::L1178::
    u146 = {}
    u147 = k207
    if (k208) then goto L757 end
    goto L640
    ::L1183::
    u148 = {}
    u149 = k208
    if not (k209) then goto L46 end
    goto L1855
    ::L1190::
    u150 = {}
    u151 = k209
    -- swap nil <-> true
    goto L2047
    ::L1198::
    v57 = k210(closure(45))
    goto L1409
    ::L1205::
    lad[k211] = true
    k212[k213] = true
    u67[k214] = true
    u67[k215] = true
    goto L2473
    ::L1224::
    u152 = true
    goto L346
    ::L1228::
    v58 = k216(closure(16))
    goto L812
    ::L1232::
    u153[k217] = v58
    -- swap nil <-> true
    goto L205
    ::L1240::
    v59 = k218(closure(18))
    goto L139
    ::L1245::
    u154 = v59
    goto L72
    ::L1250::
    if not ({}) then goto L1240 end
    goto L2289
    ::L1252::
    k219[{}] = closure(58)
    goto L659
    ::L1260::
    v60 = u155()
    goto L2543
    ::L1266::
    v61 = k220(closure(59))
    v62 = call_frame(0, 0)
    if not (k221 < v62) then goto L606 end
    goto L2389
    ::L1272::
    -- operands reached through upvalues 23 / 22
    goto L2393
    ::L1279::
    v63 = k222(true, op_c(u156, k223[k224]), u157)
    goto L2419
    ::L1286::
    k225[u158] = nil
    false[k226] = true
    goto L2397
    ::L1295::
    if not (k227) then goto L1986 end
    goto L1428
    ::L1299::
    false[false] = true
    goto L389
    ::L1303::
    u159 = {}
    u160 = k228
    u161 = k229
    goto L961
    ::L1313::
    v64 = u162()
    goto L1142
    ::L1317::
    v65 = closure(10)(v64)
    return
    ::L1321::
    {}[k230] = true
    goto L989
    ::L1327::
    k231[k232] = true
    k233[k234] = k235
    k236[false] = false
    goto L1594
    ::L1339::
    k237[k238] = true
    k239[k240] = true
    goto L2282
    ::L1348::
    v66 = closure(21)false
    goto L457
    ::L1354::
    v67 = k241(closure(40))
    goto L88
    ::L1360::
    v68 = closure(54)(k242, k243, k244, k245, k246, {}, k247, v66, v67, k248)
    u163 = {}
    goto L2678
    ::L1364::
    goto L1018
    ::L1370::
    if not (k249) then goto L1348 end
    goto L2629
    ::L1372::
    goto L1174
    ::L1378::
    lad[k250] = nil
    u164[k251] = u165
    u39[k252] = k253
    goto L2614
    ::L1393::
    v69 = u166()
    goto L2351
    ::L1397::
    u167 = v69
    u168 = {}
    goto L572
    ::L1401::
    goto L1190
    ::L1405::
    if not (u169) then goto L2069 end
    goto L1158
    ::L1409::
    -- frame: collect the arguments pushed so far
    u170 = {}
    u171 = {}
    u172 = u173[k254]
    u174 = closure(51)
    goto L1773
    ::L1417::
    goto L1100
    ::L1418::
    goto L2026
    ::L1422::
    v70 = u175()
    goto L2122
    ::L1428::
    v71 = u176()
    goto L1986
    ::L1434::
    v72 = k255(true, v71)
    v73 = call_frame(0, 0)
    goto L46
    ::L1440::
    v74 = k256(closure(29))
    goto L2510
    ::L1446::
    u177 = {}
    u178 = u179[k257]
    goto L2336
    ::L1461::
    goto L1370
    ::L1463::
    true[true] = u180[{}]
    goto L524
    ::L1467::
    v75 = u181(k258, false, nil, k259, k260, v73, v74, k261, k262, true)
    u182 = {}
    u183 = v75
    goto L506
    ::L1471::
    goto L1845
    ::L1476::
    v76 = u184()
    goto L45
    ::L1482::
    v77 = u185()
    goto L2074
    ::L1486::
    k263[k264] = {}
    goto L1598
    ::L1494::
    v78 = u186()
    goto L1417
    ::L1498::
    if not (u52 == nil) then goto L489 end
    goto L816
    ::L1503::
    u187 = {}
    u188 = closure(46)
    u189 = {}
    goto L2651
    ::L1514::
    v79 = k265(closure(8))
    -- frame: collect the arguments pushed so far
    goto L898
    ::L1520::
    u190 = {}
    goto L1303
    ::L1524::
    goto L939
    ::L1528::
    u191 = {}
    u192 = closure(7)
    goto L1612
    ::L1533::
    v80 = k266(u193)
    u194 = {}
    u195 = v80
    u196 = {}
    u197 = nil
    goto L1198
    ::L1540::
    goto L1710
    ::L1550::
    k267[k268] = k269
    k270[k271] = true
    goto L1877
    ::L1555::
    v81 = k272(closure(12))
    goto L1762
    ::L1563::
    v82 = k273(closure(42))
    goto L2145
    ::L1568::
    -- swap nil <-> true
    v83 = k274(k275, k276, k277, true, nil, k278, k279, k280, k281, k282, k283, k284)
    u198 = {}
    u199 = v83
    goto L221
    -- swap nil <-> false
    ::L1592::
    if (k285) then goto L156 end
    goto L2279
    ::L1594::
    v82[k285] = false
    goto L1111
    ::L1598::
    lad[{}] = k286
    k287[k288] = true
    goto L1205
    ::L1608::
    v84 = k289false
    if (k290 == v84) then goto L121 end
    goto L48
    ::L1612::
    v85 = u200false
    if (v85) then goto L545 end
    -- swap nil <-> true
    goto L1795
    ::L1622::
    u201 = v85
    if (k291) then goto L251 end
    goto L533
    ::L1626::
    u202 = {}
    u203 = k291
    u204 = {}
    goto L2036
    ::L1631::
    v86 = nil()
    goto L493
    ::L1639::
    if not (u205) then goto L844 end
    goto L617
    ::L1641::
    if (closure(39)) then goto L2411 end
    goto L590
    -- swap nil <-> true
    ::L1647::
    u206 = {}
    u207 = nil
    goto L2113
    ::L1652::
    goto L2458
    ::L1656::
    v87 = k292(closure(37), k293 <= u208)
    u209 = {}
    u210 = v87
    goto L796
    ::L1660::
    true[k294] = true
    -- swap nil <-> true
    goto L1321
    ::L1668::
    u211 = nil
    goto L2262
    ::L1679::
    u212 = {}
    u213 = k295[k296]
    goto L804
    ::L1685::
    v88 = k297(k298, k299)
    if not (v88) then goto L878 end
    goto L1471
    ::L1692::
    v89 = k300(u214, k301)
    goto L292
    ::L1698::
    u215 = {}
    u216 = closure(31)
    goto L948
    -- swap nil <-> false
    ::L1710::
    goto L1467
    ::L1714::
    v90 = k302(k303, k304, k305, true)
    goto L593
    ::L1720::
    if ({} == k306) then goto L2252 end
    goto L1313
    ::L1724::
    if not ({}) then goto L994 end
    goto L880
    ::L1726::
    v90[k307] = true
    goto L894
    ::L1732::
    if k308 then goto L1446 end
    goto L147
    ::L1735::
    v89[nil] = true
    goto L974
    ::L1741::
    goto L465
    ::L1744::
    goto L1919
    ::L1755::
    true[true] = u217 ~= k309
    goto L365
    ::L1761::
    goto L1698
    ::L1762::
    goto L210
    ::L1768::
    if (k310[k311]) then goto L1183 end
    goto L378
    ::L1773::
    if not (u218) then goto L1503 end
    goto L2601
    -- swap nil <-> false
    ::L1780::
    u219 = nil
    u220 = {}
    u221 = closure(62)
    goto L2465
    ::L1785::
    u222 = {}
    u223 = false
    goto L855
    ::L1791::
    u224 = {}
    u225 = u226[k312]
    goto L76
    ::L1795::
    goto L1825
    ::L1802::
    goto L1461
    ::L1808::
    v91 = call_frame(0, 0)
    goto L2141
    ::L1815::
    v92 = k313(closure(25))
    goto L1791
    ::L1819::
    v93 = u227()
    goto L106
    ::L1825::
    v94 = v92(v93)
    goto L545
    ::L1827::
    v95 = k314(v94, k315)
    goto L2229
    ::L1831::
    u228 = {}
    u229 = {}
    u230[k316] = k317
    u231 = {}
    u232 = false
    goto L2017
    ::L1845::
    v96 = k318(k319, k320)
    goto L2120
    ::L1850::
    if not (k321) then goto L2456 end
    goto L1128
    ::L1855::
    goto L614
    ::L1860::
    goto L1295
    ::L1862::
    true[k322] = k323 ~= k324
    goto L1007
    ::L1866::
    goto L2599
    ::L1873::
    if not (k325) then goto L1533 end
    goto L2492
    ::L1877::
    k325[k326] = true
    goto L2426
    ::L1882::
    k327[k328] = true
    goto L765
    ::L1888::
    -- swap nil <-> false
    goto L67
    ::L1901::
    goto L2022
    ::L1906::
    u233 = k329
    goto L2306
    ::L1911::
    u234[u46 == nil] = true
    k330[k331] = true
    goto L199
    ::L1917::
    v97 = k332(false, nil)
    if v97 == nil then goto L31 end
    goto L1354
    ::L1919::
    if not (v97) then goto L493 end
    goto L1631
    ::L1921::
    if (lad) then goto L1990 end
    goto L2505
    ::L1925::
    -- append the frame results to the table on top (k333)
    u235 = {}
    u236 = k333
    goto L1626
    ::L1931::
    lad[k334] = true
    goto L1755
    ::L1936::
    -- fornum: u237 = {false, k335, true}
    if not ((true > 0 and false <= k335) or (true <= 0 and false >= k335)) then goto L113 end
    goto L1563
    ::L1938::
    -- swap {} <-> u238 ~= k336[false]
    goto L2198
    ::L1944::
    u239 = {}
    u240 = {}
    u241 = false
    u242 = false
    goto L2636
    ::L1953::
    u243 = {}
    u244 = {}
    goto L1272
    ::L1960::
    v98 = true(u238 ~= k336[false], {} / u245[k337], k338, true)
    if (v98) then goto L593 end
    goto L2689
    ::L1965::
    v99 = u246()
    goto L2439
    ::L1972::
    v98[v99] = closure(60)
    goto L2183
    ::L1976::
    v100 = k339(u247)
    -- swap nil <-> true
    goto L713
    ::L1984::
    goto L1917
    ::L1986::
    goto L774
    ::L1990::
    u248 = {}
    u249 = u250[k340]
    {}[k341] = true
    goto L864
    ::L1998::
    goto L1250
    ::L2001::
    goto L808
    ::L2005::
    closure(64)[k342] = true
    goto L2043
    ::L2011::
    v101 = u251()
    goto L2569
    ::L2015::
    if not true then goto L1921 end
    goto L1045
    ::L2017::
    -- swap true <-> true[k343]
    goto L2031
    ::L2022::
    v102 = k344(true[k343], true)
    goto L1724
    ::L2026::
    goto L1925
    ::L2031::
    v103 = k345(k346, k347)
    u252 = {}
    u253 = v103
    goto L179
    ::L2036::
    u254 = k348
    goto L485
    ::L2043::
    k349[lad] = lad
    goto L235
    ::L2047::
    v104 = true(u255)
    goto L203
    ::L2055::
    goto L1608
    ::L2062::
    u256 * k350[k351] = true
    goto L401
    ::L2069::
    if not (k352) then goto L1370 end
    goto L1802
    ::L2074::
    v105 = false(closure(15))
    goto L1228
    -- swap nil <-> true
    ::L2086::
    nil[k353] = true
    goto L2406
    ::L2093::
    u257 = {}
    u258 = k354
    goto L1066
    ::L2099::
    v106 = k355(closure(28))
    goto L1440
    ::L2107::
    v107 = u259(u259, k356)
    if not (v107) then goto L1768 end
    goto L1888
    ::L2113::
    v108 = k357(v107)
    u260 = {}
    goto L2352
    ::L2120::
    v109 = call_frame(0, 0)
    goto L878
    ::L2122::
    u261 = {}
    u262 = {}
    u263 = false
    u264 = false
    v110 = k358(closure(17))
    if not (u265) then goto L1250 end
    goto L1998
    ::L2137::
    v110[u265] = true
    goto L1911
    ::L2141::
    goto L636
    ::L2145::
    if (u237 and (u237[3] > 0 and u237[1] + u237[3] <= u237[2]) or (u237 and u237[3] <= 0 and u237[1] + u237[3] >= u237[2])) then goto L1563 end
    goto L113
    ::L2150::
    goto L785
    ::L2157::
    if not (k359) then goto L1692 end
    goto L2258
    ::L2159::
    -- swap u266 <-> u266[k360]
    goto L2460
    ::L2165::
    v111 = v109(k361, u67, u67, k362, k363, lad, k364, u266[k360], u266, k365, k366)
    u267 = {}
    u268 = v111
    goto L829
    ::L2175::
    -- swap u269 <-> {}[{}]
    goto L2189
    ::L2179::
    v112 = u270()
    goto L2535
    ::L2183::
    v112[k367] = closure(61)
    u271 = {}
    goto L1780
    ::L2189::
    v113 = u269(u272, k368, u273)
    goto L1938
    ::L2198::
    v114 = u274(u274, k369)
    u275 = {}
    u276 = v114
    if (#true == k370) then goto L2159 end
    goto L928
    ::L2210::
    true[closure(65)] = nil
    u277 = {}
    goto L1224
    ::L2217::
    goto L2069
    ::L2218::
    closure(66)[k371] = true
    goto L15
    ::L2225::
    v115 = u278(k372)
    goto L1647
    ::L2229::
    goto L2157
    ::L2231::
    v116 = k373()
    goto L1641
    ::L2235::
    v117 = u279(k374)
    goto L820
    ::L2242::
    goto L1378
    ::L2246::
    v118 = u280(closure(35))
    goto L2225
    ::L2252::
    goto L782
    ::L2258::
    v119 = u281()
    goto L1692
    ::L2262::
    v120 = k375(v118, k376, closure(36), #u282, k377, k378, k379, k380, k381, k382, k383)
    u283 = {}
    goto L1622
    ::L2273::
    v121 = u284()
    goto L582
    ::L2279::
    goto L156
    ::L2282::
    v120[k384] = true
    goto L2137
    ::L2289::
    v122 = u285()
    goto L1240
    ::L2295::
    v123 = k385(k386, k387)
    goto L1831
    ::L2303::
    goto L1178
    ::L2306::
    if (k388) then goto L1295 end
    goto L414
    ::L2308::
    v124 = u286(k389, k388)
    goto L2379
    ::L2311::
    if not (u287) then goto L1555 end
    goto L2011
    ::L2316::
    goto L274
    ::L2319::
    -- swap u139 <-> u139[k390]
    goto L944
    ::L2327::
    -- swap u139[k390] <-> u139[k391]
    -- swap nil <-> false
    goto L1714
    ::L2336::
    v125 = false(nil)
    if (v125 == k392) then goto L2670 end
    goto L1393
    ::L2341::
    if (k393) then goto L2157 end
    goto L2415
    ::L2343::
    goto L2175
    ::L2347::
    if (k394 == k395) then goto L58 end
    goto L652
    ::L2351::
    goto L2670
    ::L2352::
    u288 = u49
    if not (u289) then goto L2379 end
    goto L461
    ::L2356::
    goto L1165
    ::L2360::
    lad[k396] = true
    -- swap nil <-> true
    true[nil] = true
    goto L2606
    ::L2379::
    u290 = {}
    u291 = k397[k398]
    goto L761
    ::L2385::
    k399[k400] = true
    v126 = k401(k393, u49)
    u292 = {}
    goto L1245
    ::L2389::
    v127 = u293()
    goto L273
    ::L2393::
    v128 = u139[k390](v126)
    goto L344
    ::L2397::
    u139[k391][k402 < v128] = true
    goto L966
    ::L2401::
    goto L1327
    ::L2406::
    k403[k404] = true
    goto L1862
    ::L2411::
    u294 = {}
    u295 = true
    goto L247
    ::L2415::
    goto L1827
    ::L2419::
    goto L632
    ::L2426::
    {}[{}] = true
    goto L38
    ::L2433::
    v129 = u296()
    goto L1401
    ::L2439::
    goto L83
    ::L2449::
    u297 = {}
    u298 = u299[k405]
    goto L2544
    ::L2456::
    if not (k406) then goto L822 end
    goto L912
    ::L2458::
    if not (k407) then goto L1698 end
    goto L372
    ::L2460::
    v130 = u300(k408)
    goto L1679
    ::L2465::
    u301 = {}
    u302 = closure(63)
    goto L2001
    ::L2469::
    goto L1023
    ::L2473::
    u303[k409] = closure(69)
    k410[k411] = true
    u304[k412] = true
    goto L840
    ::L2484::
    u305 = {}
    u306 = {}
    goto L306
    ::L2488::
    v131 = k413(k413[k414], k415, true, v129, nil, v130, k416, closure(55))
    u307 = {}
    u308 = v131
    goto L337
    ::L2492::
    goto L1533
    ::L2500::
    goto L475
    ::L2505::
    goto L1990
    ::L2510::
    v132 = k417(closure(30))
    goto L243
    ::L2517::
    if not true then goto L1850 end
    goto L750
    ::L2519::
    k418[v132] = true
    k419[k420] = true
    goto L313
    ::L2535::
    u309 = {}
    u310 = false
    goto L707
    ::L2543::
    goto L2565
    ::L2544::
    goto L2165
    ::L2551::
    v133 = k421(k422, k423)
    goto L2341
    ::L2559::
    u311 = {}
    u312 = v133 ~= nil
    goto L1639
    ::L2565::
    v134 = k424(closure(26))
    goto L2570
    ::L2569::
    goto L1555
    ::L2570::
    v135 = k425(closure(27))
    u313 = {}
    goto L409
    ::L2576::
    v134[v135] = true
    k426 >= u314[k427] = true
    goto L1486
    ::L2590::
    v136 = k428(closure(19))
    goto L1405
    ::L2597::
    if not false then goto L323 end
    goto L356
    ::L2599::
    if not false then goto L106 end
    goto L1819
    ::L2601::
    v137 = u315(u316)
    u317 = v137
    goto L1503
    ::L2606::
    true[v136] = false
    k429[k430] = true
    goto L1057
    ::L2614::
    k431[k432] = k433
    goto L1972
    ::L2620::
    goto L1785
    ::L2629::
    goto L295
    ::L2636::
    v138 = k434[k435](closure(14))
    if not (u318) then goto L274 end
    goto L2316
    ::L2642::
    if u318 then goto L2122 end
    goto L1422
    ::L2647::
    -- swap u319[k436][k437] <-> v138
    u320 = u319[k436][k437]
    u321 = v138
    goto L453
    ::L2651::
    u322 = k438
    u323 = {}
    u324 = closure(47)
    u325 = {}
    goto L916
    ::L2657::
    u326 = {}
    u327 = u328
    u329 = {}
    u330 = k439
    goto L672
    ::L2663::
    goto L1418
    ::L2670::
    goto L2347
    ::L2674::
    u331 = u332[k440]
    goto L269
    ::L2678::
    u333 = not u334
    goto L1540
    ::L2684::
    v139 = u335(k441)
    if (v139 == k442) then goto L2439 end
    goto L1965
    ::L2689::
    goto L2327
    break
  end
end

-- block 1: 84 instructions
local function block1(...)
  while true do
    goto L31
    ::L6::
    u336 = k443
    if not (u337) then goto L15 end
    goto L81
    ::L10::
    goto L15
    ::L15::
    if not true then goto L75 end
    goto L68
    ::L17::
    v1 = k444(u338)
    u339 = {}
    goto L6
    ::L22::
    goto L47
    ::L26::
    u340 = {}
    u341 = nil
    goto L49
    ::L31::
    v2 = call_frame(0, 0)
    if not (k445 <= v2) then goto L26 end
    goto L55
    goto L17
    ::L39::
    -- swap nil <-> true
    if not (u342 == k446) then goto L61 end
    goto L22
    ::L46::
    return
    ::L47::
    return true, v1, k447
    goto L61
    ::L49::
    v3 = k448[u337](u343)
    if not (v3 == k449) then goto L17 end
    goto L58
    ::L55::
    return
    ::L58::
    return u344
    return
    ::L61::
    return u345
    goto L26
    ::L64::
    v4 = lad[lad](u346)
    goto L46
    ::L68::
    goto L64
    ::L75::
    v5 = k450(u347)
    goto L39
    goto L75
    ::L81::
    goto L10
    break
  end
end

-- block 2: 5 instructions
local function block2(...)
  k451 = g1 + k452
  return
end

-- block 3: 3 instructions
local function block3(...)
  return k452
  return
end

-- block 4: 3 instructions
local function block4(...)
  return k452
  return
end

-- block 5: 55 instructions
local function block5(...)
  while true do
    goto L33
    ::L7::
    u348 = k453[k454]
    goto L42
    ::L11::
    -- frame: collect the arguments pushed so far
    u349 = {}
    u350 = {}
    u351 = not u352
    goto L7
    ::L16::
    -- swap nil <-> true
    goto L31
    ::L24::
    v1 = g2()
    goto L47
    ::L31::
    if not (g3) then goto L49 end
    goto L24
    ::L33::
    v2 = lad(not u205, k455, u353)
    goto L11
    ::L37::
    v3 = ?(?, ?, ?)
    return u205
    return
    ::L42::
    if (v3) then goto L31 end
    goto L16
    ::L47::
    u354 = v3
    goto L49
    ::L49::
    goto L37
    break
  end
end

-- block 6: 20 instructions
local function block6(...)
  while true do
    v1 = k456(closure(0))
    goto L13
    ::L6::
    goto L13
    ::L7::
    v2 = v1(k457 ^ k458)
    goto L6
    ::L13::
    if not true then goto L16 end
    goto L17
    ::L16::
    return
    ::L17::
    goto L7
    break
  end
end

-- block 7: 25 instructions
local function block7(...)
  while true do
    goto L6
    ::L6::
    u355 = {}
    u356 = g1[k459][k452]
    if not (u342) then goto L21 end
    goto L14
    ::L14::
    goto L22
    ::L18::
    v1 = u357(u357, k460)
    goto L21
    ::L21::
    return
    ::L22::
    -- swap ? <-> false[v1]
    goto L18
    break
  end
end

-- block 8: 79 instructions
local function block8(...)
  while true do
    -- swap nil <-> true
    u358 = {}
    u359 = {}
    u360 = k461
    u361 = k462
    goto L64
    ::L12::
    -- swap nil <-> true
    goto L22
    ::L22::
    v1 = true[nil](u342, u205)
    u362 = {}
    u363 = v1
    goto L42
    ::L30::
    goto L37
    ::L37::
    u364 = {} % k463
    if (u205 and (u205[3] > 0 and u205[1] + u205[3] <= u205[2]) or (u205 and u205[3] <= 0 and u205[1] + u205[3] >= u205[2])) then goto L12 end
    goto L54
    ::L42::
    -- swap nil <-> true
    goto L74
    ::L52::
    return u365 * k464 + u366 * k465 + u367 + k466
    ::L54::
    goto L52
    return
    ::L64::
    goto L68
    ::L68::
    -- fornum: u205 = {k452, #u346, k467}
    if not ((k467 > 0 and k452 <= #u346) or (k467 <= 0 and k452 >= #u346)) then goto L54 end
    goto L12
    ::L74::
    u368 = k468 * false % u369
    goto L30
    break
  end
end

-- block 9: 34 instructions
local function block9(...)
  while true do
    v1 = true(u370)
    goto L15
    return
    ::L8::
    u371 = {}
    u361 = false
    v2 = k452(closure(0))
    goto L27
    ::L15::
    -- swap nil <-> false
    if not (nil) then goto L8 end
    -- swap nil <-> false
    goto L32
    ::L27::
    return u372
    ::L32::
    return false
    goto L8
    break
  end
end

-- block 10: 37 instructions
local function block10(...)
  while true do
    ::L2::
    goto L5
    ::L5::
    v1 = k457(g4, nil)
    if v1 == nil then goto L18 end
    goto L12
    ::L7::
    if not (v1) then goto L22 end
    goto L9
    ::L9::
    k469 = true
    return
    ::L12::
    v2 = k452(u373)
    goto L36
    return
    ::L22::
    goto L5
    goto L22
    ::L24::
    -- swap nil <-> true
    v3 = g5(u374)
    goto L34
    ::L34::
    goto L7
    ::L36::
    if not (g6[v3]) then goto L7 end
    goto L24
    break
  end
end

-- block 11: 15 instructions
local function block11(...)
  while true do
    goto L8
    return
    ::L8::
    goto L13
    ::L13::
    v1 = k443[true](k452, closure(0), k470, k471)
    return
    break
  end
end
