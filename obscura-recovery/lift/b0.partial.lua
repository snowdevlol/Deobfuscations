-- Partial lift of block 0 (obscura, static). Every statement comes from an opcode
-- whose semantics are anchored in its handler body; `-- ip N: opX` marks the ones
-- that are still open (compound handlers), `?rN` marks a slot they produced.
-- Upvalue, pool and global ids are remapped by the handler formula at run time,
-- so they are shown as the raw operand. Reading aid, not runnable code.

-- B0: 2693 instructions, partial lift
U[5914389] = {}
U[10337519] = closure(0)
goto L2657
::L6::
U[6324216] = {}
U[13348851] = (1 == 1)
U[16469984] = {}
goto L1143
::L15::
K[3259][closure(53)] = (1 == 1)
?[K[4984]] = (1 == 1)
goto L2062
::L21::
?[?] = ?
goto L595
-- dispatch next (handler trampoline)
goto L1936
::L38::
K[1966][K[412]] = K[522]
goto L1463
::L45::
goto L1652
::L46::
if (1 == 1) then goto L871 end
goto L1063
::L48::
r49 = U[4108002]()
-- dispatch next (handler trampoline)
goto L121
::L52::
U[14638882] = {}
U[14383232] = r49
r56 = K[2938](U[374593])
goto L1720
::L58::
r62 = K[3673][K[3403]](K[136])
if not builtin[11](r62, K[7309]) then goto L1652 end
goto L1476
::L67::
goto L516
::L72::
K[355][K[5613]] = closure(4)
goto L1656
::L76::
if not builtin[1](K[6233]) then goto L2565 end
goto L1260
::L79::
r80 = U[6073340]()
-- dispatch next (handler trampoline)
goto L932
::L83::
goto L868
::L87::
goto L2159
::L88::
-- dispatch next (handler trampoline)
r91 = K[6945](closure(41))
goto L1984
::L93::
r80[K[1646][K[3473]]] = r91
goto L2385
::L97::
K[896][closure(3)] = (1 == 1)
goto L1339
::L101::
goto L2663
::L106::
-- dispatch next (handler trampoline)
U[10255637] = {}
goto L1029
::L113::
goto L259
::L117::
r118 = U[8482464]()
goto L2620
::L121::
goto L2551
::L125::
-- dispatch next (handler trampoline)
goto L2107
::L129::
U[14247745] = {}
U[9374019] = K[611]
-- dispatch next (handler trampoline)
K[7353][(1 == 1)] = (0 == 1)
goto L1299
::L139::
U[1302976] = {}
U[4145] = (0 == 1)
goto L2590
-- swap nil <-> (0 == 1)
::L147::
-- dispatch next (handler trampoline)
r150 = nil()
goto L1446
::L156::
if U[10384404] then goto L1533 end
goto L1873
::L158::
r158 = {}(K[2860], U[10384404])
-- ip 159: op58 (semantics unresolved)
U[12109644] = {}
goto L1906
::L162::
-- dispatch next (handler trampoline)
goto L625
::L168::
{}[K[6985]] = (1 == 1)
-- dispatch next (handler trampoline)
{}[K[2245]] = (1 == 1)
goto L721
::L177::
if K[1777] then goto L577 end
goto L1037
::L179::
-- swap K[3462] <-> K[3462][K[3494]]
r185 = K[3462][K[3494]](K[3462], K[3809])
U[9833529] = {}
U[4042674] = r185
-- dispatch next (handler trampoline)
U[3434812] = {}
U[8680304] = (0 == 1)[(0 == 1)]
if not K[4343] then goto L1641 end
goto L2231
::L199::
K[4343][K[1976]] = (1 == 1)
goto L2218
::L203::
if not K[169] then goto L1100 end
goto L1494
::L205::
K[5132][K[1777]] = U[7531093]
K[813][K[4149]] = (1 == 1)
goto L1049
::L210::
goto L1266
::L215::
r216 = K[661](U[323529])
if r216 then goto L820 end
goto L2235
::L221::
goto L162
::L228::
-- swap K[3053][K[296]] <-> nil
-- dispatch next (handler trampoline)
r233 = nil(K[3053][K[296]], K[3007])
goto L1136
::L235::
K[909][K[2793]] = K[5461]
-- dispatch next (handler trampoline)
nil[K[306]] = (1 == 1)
goto L2576
::L243::
U[12025803] = {}
U[8244065] = K[78]
goto L1732
::L247::
if not U[14543027] then goto L1768 end
-- dispatch next (handler trampoline)
goto L125
::L251::
U[9051504] = {}
U[16170259] = (1 == 1)
U[2420059] = {}
goto L439
::L255::
r255 = U[12524988](U[14543027])
U[12483442] = {}
U[10126354] = r255
goto L397
::L259::
r263 = r216(K[1936])
-- dispatch next (handler trampoline)
goto L2308
::L269::
if not K[2264] then goto L2311 end
goto L1155
-- dispatch next (handler trampoline)
::L273::
goto L606
::L274::
if not {} then goto L2074 end
goto L1482
::L278::
r278 = K[7341](K[1142])
-- ip 282: op58 (semantics unresolved)
-- ip 283: op1 (semantics unresolved)
goto L1917
::L285::
U[9509293] = ?r28
U[4887827] = ?r27
goto L1976
-- dispatch next (handler trampoline)
::L292::
if builtin[11](closure(23), nil) then goto L1724 end
goto L1901
::L295::
r296 = builtin[11](closure(23), nil)(closure(20))
-- dispatch next (handler trampoline)
goto L1348
::L299::
K[6676][r296] = (1 == 1)
goto L21
::L306::
U[10976632] = (1 == 1)
goto L328
-- dispatch next (handler trampoline)
::L313::
K[2716][(1 == 1)] = (1 == 1)
U[917543][K[4376]] = (1 == 1)
goto L1550
-- dispatch next (handler trampoline)
::L323::
if (0 == 1) then goto L129 end
goto L555
::L328::
(0 == 1)[(0 == 1)] = closure(56)
U[2375697][K[3156]] = closure(57)
goto L1252
::L337::
goto L2500
::L344::
if not K[6847] then goto L582 end
goto L2273
::L346::
K[1122][K[3511]] = closure(67)
-- dispatch next (handler trampoline)
U[50][K[2146]] = closure(68)
goto L2469
::L356::
r360 = K[508]()
goto L323
::L365::
K[107][(1 == 1)] = r360
-- dispatch next (handler trampoline)
goto L728
::L372::
r375 = K[1005](U[10554440], K[1253])
goto L1761
::L378::
goto L1183
::L381::
r382 = U[8442323]()
-- swap nil <-> (0 == 1)
goto L863
::L389::
K[1158][K[7090]] = (1 == 1)
-- dispatch next (handler trampoline)
goto L97
::L397::
goto L467
::L401::
K[2232][K[5263]] = (1 == 1)
goto L1735
::L405::
U[4911563] = {}
U[15018543] = {}
goto L285
::L409::
U[3917143] = (0 == 1)
if not builtin[1](U[1147528]) then goto L2099 end
goto L381
::L414::
-- dispatch next (handler trampoline)
goto L1860
::L418::
r418 = U[15](K[930])
-- swap nil <-> (0 == 1)
-- ip 423: op58 (semantics unresolved)
-- ip 424: op58 (semantics unresolved)
goto L1372
::L426::
?r42[?r43] = (1 == 1)
?r41[K[6744]] = (1 == 1)
?r40[K[4672]] = (1 == 1)
K[266][K[1072]] = (1 == 1)
goto L299
::L439::
U[4353956] = closure(44)
goto L1592
::L444::
K[2172][K[5245]] = (1 == 1)
goto L2519
::L453::
-- ip 454: op31 (semantics unresolved)
-- dispatch next (handler trampoline)
goto L2150
::L457::
-- dispatch next (handler trampoline)
goto L1170
::L461::
goto L954
::L465::
if not K[7221] then goto L2620 end
goto L117
::L467::
closure(22)[{}] = lad
-- ip 468: op88 (semantics unresolved)
-- dispatch next (handler trampoline)
-- swap ?r47 <-> ?r48[K[4925]]
goto L1279
::L475::
r482 = U[1058485](K[1796], (1 == 1), lad, ?r44, ?r45, K[1110], ?r48[K[4925]], ?r47, U[3018788], K[803], K[6616], K[1557], K[1132], K[5430])
U[14691149] = {}
goto L1668
::L485::
goto L278
::L489::
goto L2055
::L493::
r495 = K[4744](closure(24))
-- dispatch next (handler trampoline)
-- dispatch next (handler trampoline)
goto L1815
::L500::
{}[K[1224]] = (1 == 1)
-- dispatch next (handler trampoline)
goto L444
::L506::
goto L547
::L515::
goto L994
::L516::
r516 = K[6171](K[6474], K[2949])
-- ip 517: op58 (semantics unresolved)
goto L1768
::L519::
K[4295][?r54] = ?r55
K[731][K[3887]] = (1 == 1)
goto L2005
::L524::
U[13816205][K[7049]] = K[2440]
(1 == 1)[K[4808]] = (1 == 1)
goto L978
::L533::
goto L251
::L536::
goto L255
::L541::
r542 = U[1808790]()
goto L2343
::L545::
if not K[5471] then goto L1514 end
goto L851
::L547::
r550 = K[1736](U[3692333], U[12952466], K[2037], K[572], r495, closure(43), K[2048][K[6393]], K[6722], K[1062], K[1243])
U[13960241] = {}
U[8654127] = r550
goto L1568
::L555::
-- dispatch next (handler trampoline)
goto L129
::L561::
goto L2488
::L566::
K[5719][K[2427]] = (1 == 1)
goto L621
::L572::
U[5115271] = K[1883]
U[1432819] = {}
U[9743921] = closure(52)
goto L6
::L577::
U[8231745] = {}
U[11084007] = K[4168]
if not K[5933] then goto L878 end
goto L1685
::L582::
-- ip 582: op88 (semantics unresolved)
-- dispatch next (handler trampoline)
goto L2647
::L590::
-- dispatch next (handler trampoline)
goto L2411
::L593::
if K[1826] then goto L2456 end
goto L2319
::L595::
?r46[?r47[K[6118]]] = K[1826]
K[5933][K[1538]] = (1 == 1)
goto L2086
::L600::
goto L561
::L606::
-- swap nil <-> (0 == 1)
r612 = K[678](closure(13))
goto L1944
::L614::
r614 = K[463](K[3730], r612)
if not r614 then goto L46 end
goto L2356
::L617::
r618 = U[6627038]()
goto L844
::L621::
r614[K[958]] = K[7438]
goto L1317
::L625::
r625 = K[6326](r482, U[10576060], U[18698], K[4248], K[2373], U[2998404], K[4481], K[6161])
U[3451299] = {}
U[1258138] = r625
goto L1147
::L632::
-- swap U[14977753] <-> U[4773548]
r634 = U[4773548](U[14977753], U[6083512])
goto L52
::L636::
-- swap nil <-> K[3203][r634]
goto L158
::L640::
goto L757
::L643::
U[10676504] = K[6763]
U[10811899] = {}
U[15305154] = closure(33)
U[4219242] = {}
U[3156591] = closure(34)
goto L215
::L652::
r656 = U[8845968]()
goto L58
::L659::
K[3203][r634][nil] = U[15584101]
U[4085319] = K[671]
U[16241066] = K[6003]
goto L2242
::L665::
r670 = K[5311](K[1043], (1 == 1), U[2629289], K[4648], U[3101943], K[5845], {}, {}, K[7260], K[5101], K[473])
goto L2449
::L672::
U[11814074] = {}
U[8640596] = closure(1)
goto L93
::L689::
if not closure(2) then goto L2535 end
goto L2179
-- dispatch next (handler trampoline)
::L693::
-- dispatch next (handler trampoline)
r702 = {}(K[5983], K[6645])
if not r702 then goto L177 end
goto L1364
::L707::
r708 = r702(closure(11))
U[13295835] = {}
goto L2674
::L713::
if not r708 then goto L465 end
goto L1741
::L715::
-- dispatch next (handler trampoline)
goto L2401
::L721::
U[50][K[1835]] = (1 == 1)
goto L1286
::L728::
{}[K[4618]] = (1 == 1)
lad[K[4529]] = (1 == 1)
r708[K[3858]] = (1 == 1)
K[6794][K[7124]] = (1 == 1)
K[378][K[4098]] = (1 == 1)
goto L519
::L747::
-- dispatch next (handler trampoline)
goto L689
::L750::
r753 = K[4404](U[11787520])
goto L1850
::L757::
U[1795543] = {}
U[3876598] = builtin[7](r753, K[3232])
goto L2246
::L761::
goto L1524
::L765::
K[5709][K[5411]] = (1 == 1)
-- swap nil <-> (1 == 1)
-- dispatch next (handler trampoline)
U[5708571] = {}
goto L643
::L774::
U[12439242] = {}
U[1810158] = nil
U[5924161] = {}
U[6442400] = builtin[14](K[3754], K[3143])
goto L536
::L782::
if not builtin[11](K[2730], (1 == 1)) then goto L932 end
goto L79
::L785::
goto L418
-- dispatch next (handler trampoline)
::L796::
U[13273936] = {}
U[5955873] = closure(5)
goto L2597
::L804::
goto L2559
::L808::
(0 == 1)[K[789]] = U[11685968][K[7103]]
goto L2210
::L812::
U[13941149] = {}
U[4118484] = K[6345]
goto L2642
::L816::
r817 = U[2466027]()
goto L828
::L820::
if not U[16000656] then goto L1831 end
goto L2295
::L822::
U[990067] = {}
U[4809181] = U[227114][K[5811]]
goto L2093
::L828::
goto L489
::L829::
goto L1117
::L840::
K[5729][K[6434]] = (1 == 1)
goto L168
::L844::
-- dispatch next (handler trampoline)
goto L983
::L851::
r852 = U[4684957]()
goto L1514
::L855::
U[2200312] = {}
-- dispatch next (handler trampoline)
U[3009508] = (1 == 1)
goto L2684
::L863::
goto L2099
::L864::
K[3111][U[1424202]] = (1 == 1)
goto L2360
::L868::
if not builtin[11]((1 == 1), K[4881]) then goto L1401 end
goto L2433
::L871::
U[9567225] = {}
U[6988769] = nil[K[1759]]
-- dispatch next (handler trampoline)
if not nil then goto L177 end
goto L693
::L878::
if nil then goto L1178 end
goto L2303
::L880::
r881 = U[6523499]()
goto L515
::L884::
goto L665
-- swap nil <-> (1 == 1)
::L894::
K[3540][K[5855]] = (1 == 1)
goto L500
::L898::
U[462420] = {}
U[10569400] = {}
U[318823] = K[3368]
U[12474570] = K[2383]
-- dispatch next (handler trampoline)
goto L2517
::L908::
-- ip 908: op31 (semantics unresolved)
-- dispatch next (handler trampoline)
goto L1012
::L912::
r913 = U[8552235]()
-- dispatch next (handler trampoline)
goto L822
::L916::
U[8642318] = closure(48)
U[1387316] = {}
U[13278152] = closure(49)
U[11727024] = {}
goto L1397
::L928::
r929 = U[9566603]()
-- dispatch next (handler trampoline)
goto L87
::L932::
if not builtin[11](U[5643000][K[1749]], U[15531451]) then goto L2343 end
goto L541
::L939::
goto L1360
::L944::
r946 = K[3828](K[5122], K[4662], K[584], (1 == 1))
goto L2456
::L948::
r950 = K[7039][r946](closure(32))
goto L2015
::L954::
goto L1082
::L961::
r961 = K[1177](K[2919])
-- dispatch next (handler trampoline)
if not U[25] then goto L689 end
goto L747
::L966::
r961[U[25]] = (1 == 1)
K[2751][K[1343]] = (1 == 1)
goto L1726
::L974::
r929[K[6181]] = (1 == 1)
goto L426
::L978::
closure(50)[K[5342]] = (1 == 1)
goto L1232
::L983::
goto L1953
-- dispatch next (handler trampoline)
::L989::
K[5800][K[1149]] = {}
builtin[3](K[3413], (1 == 1))[K[3550]] = (1 == 1)
goto L1882
::L994::
-- dispatch next (handler trampoline)
r1001 = {}(closure(9))
goto L1520
::L1007::
K[2274][r913] = K[5014]
?r54[K[7407]] = (1 == 1)
goto L1040
::L1012::
-- dispatch next (handler trampoline)
r1016 = {}(U[9064680])
goto L1808
::L1018::
r1020 = K[2768](K[392], K[2336])
-- ip 1021: op58 (semantics unresolved)
goto L177
::L1023::
?r53[?r54] = ?r55
U[12819483][K[4756]] = closure(70)
goto L715
::L1029::
U[12561352] = builtin[1](U[11])
-- dispatch next (handler trampoline)
goto L1076
::L1037::
goto L577
::L1040::
K[3569][K[5521]] = (1 == 1)
goto L1931
::L1045::
-- dispatch next (handler trampoline)
r1047 = K[3740]()
goto L1921
::L1049::
U[9669258] = {}
U[15649601] = r1047
U[3037813] = {}
U[3504630] = closure(6)
goto L1528
::L1057::
K[4589][K[847]] = (1 == 1)
goto L1660
-- dispatch next (handler trampoline)
::L1063::
-- dispatch next (handler trampoline)
goto L871
::L1066::
-- swap nil <-> K[4136][K[833]]
U[14492133] = nil
U[2339978] = K[4136][K[833]]
goto L908
::L1076::
if not lad then goto L1919 end
-- dispatch next (handler trampoline)
goto L1744
return 
::L1082::
-- dispatch next (handler trampoline)
-- swap nil <-> (0 == 1)
goto L101
::L1100::
if not builtin[11](U[6878067], K[6444]) then goto L2599 end
-- swap nil <-> (1 == 1)
goto L1866
::L1111::
K[4435][builtin[11](U[6878067], K[6444])] = (0 == 1)
K[3025][K[1953]] = (0 == 1)
goto L566
::L1117::
r1122 = {}(lad, (1 == 1), (1 == 1), K[5554], K[5208], K[2698], {}, K[1577], K[4900], K[4077], K[4226], K[6701], K[5069])
U[2679448] = {}
U[16024128] = r1122
goto L600
::L1128::
-- dispatch next (handler trampoline)
-- swap U[12] <-> U[12][K[1625]]
goto L1960
::L1136::
-- ip 1136: op58 (semantics unresolved)
U[6401544] = {}
U[5893776] = ?r57
goto L1498
::L1142::
goto L2252
::L1143::
U[3233360] = ?r56
U[3453704] = {}
goto L2484
::L1147::
goto L884
::L1155::
U[3018677] = (1 == 1)
goto L2311
::L1158::
r1162 = U[7370930]()
goto L2217
::L1165::
goto L1434
::L1170::
r1170 = K[4415](K[2313])
goto L405
::L1174::
-- ip 1174: op88 (semantics unresolved)
-- dispatch next (handler trampoline)
goto L228
::L1178::
U[8057099] = {}
U[9452] = K[1524]
if K[6029] then goto L757 end
goto L640
::L1183::
U[11600889] = {}
U[2925859] = K[6029]
if not K[5677] then goto L46 end
goto L1855
::L1190::
U[8485271] = {}
U[8229042] = K[5677]
-- swap nil <-> (1 == 1)
goto L2047
::L1198::
r1201 = K[2496](closure(45))
goto L1409
::L1205::
lad[K[6361]] = (1 == 1)
K[6150][K[7183]] = (1 == 1)
?r66[K[4965]] = (1 == 1)
?r65[K[4779]] = (1 == 1)
goto L2473
::L1224::
U[14341195] = (1 == 1)
goto L346
::L1228::
r1230 = K[6422](closure(16))
goto L812
::L1232::
U[8785268][K[5361]] = r1230
-- swap nil <-> (1 == 1)
goto L205
::L1240::
r1242 = K[2025](closure(18))
-- dispatch next (handler trampoline)
goto L139
::L1245::
U[14283986] = r1242
goto L72
::L1250::
if not {} then goto L1240 end
goto L2289
::L1252::
K[4257][{}] = closure(58)
goto L659
::L1260::
r1261 = U[13837526]()
goto L2543
::L1266::
r1266 = K[4851](closure(59))
-- ip 1267: op58 (semantics unresolved)
if not builtin[5](?r70, K[4719]) then goto L606 end
goto L2389
::L1272::
-- ip 1275: op107 (semantics unresolved)
-- dispatch next (handler trampoline)
-- dispatch next (handler trampoline)
goto L2393
::L1279::
r1280 = ?r69(?r70, ?r71, U[13484194])
goto L2419
-- dispatch next (handler trampoline)
::L1286::
U[10750606][U[6595432]] = nil
-- dispatch next (handler trampoline)
(0 == 1)[K[3521]] = (1 == 1)
goto L2397
::L1295::
if not K[4547] then goto L1986 end
goto L1428
::L1299::
(1 == 1)[(0 == 1)] = (1 == 1)
goto L389
::L1303::
U[16199523] = {}
U[15438436] = K[2508]
U[10816970] = K[4117]
-- dispatch next (handler trampoline)
goto L961
::L1313::
r1314 = U[420407]()
-- dispatch next (handler trampoline)
goto L1142
::L1317::
r1317 = closure(10)(r1314)
return 
::L1321::
{}[K[5964]] = (1 == 1)
goto L989
::L1327::
K[7005][K[4207]] = (1 == 1)
K[1696][K[5739]] = K[551]
-- dispatch next (handler trampoline)
K[6857][(0 == 1)] = (0 == 1)
goto L1594
::L1339::
K[2740][K[2981]] = (1 == 1)
(0 == 1)[K[6195]] = (1 == 1)
goto L2282
-- dispatch next (handler trampoline)
::L1348::
-- dispatch next (handler trampoline)
r1352 = closure(21)((0 == 1))
goto L457
::L1354::
r1356 = K[6806](closure(40))
goto L88
::L1360::
r1361 = K[1726](K[4471], K[5451], K[5154], K[5374], K[5502], {}, K[4827], r1352, r1356, K[4366])
U[8503712] = {}
goto L2678
::L1364::
goto L1018
::L1370::
if not K[1031] then goto L1348 end
goto L2629
::L1372::
-- dispatch next (handler trampoline)
goto L1174
::L1378::
lad[K[4456]] = nil
U[1771347][K[5002]] = U[3524470]
-- dispatch next (handler trampoline)
U[50][K[5058]] = K[4051]
goto L2614
::L1393::
r1394 = U[5492247]()
-- dispatch next (handler trampoline)
goto L2351
::L1397::
U[1973709] = r1394
U[6587514] = {}
goto L572
::L1401::
goto L1190
::L1405::
-- dispatch next (handler trampoline)
if not U[7660288] then goto L2069 end
goto L1158
::L1409::
-- ip 1409: op1 (semantics unresolved)
U[10393499] = {}
U[3723266] = {}
U[7815503] = ?r67
U[3194037] = U[2104696][K[4636]]
-- dispatch next (handler trampoline)
goto L1773
::L1417::
goto L1100
::L1418::
goto L2026
::L1422::
r1423 = U[7330789]()
goto L2122
-- dispatch next (handler trampoline)
::L1428::
r1429 = U[7711177]()
-- dispatch next (handler trampoline)
goto L1986
::L1434::
r1434 = K[3953]((1 == 1), r1429)
-- ip 1435: op58 (semantics unresolved)
goto L46
::L1440::
r1444 = K[6314](closure(29))
goto L2510
::L1446::
U[1841047] = {}
U[15036895] = U[6233040][K[7382]]
-- dispatch next (handler trampoline)
goto L2336
-- dispatch next (handler trampoline)
::L1461::
goto L1370
::L1463::
(1 == 1)[(1 == 1)] = U[14574294][{}]
goto L524
::L1467::
r1467 = (0 == 1)(closure(51), nil, K[760], K[6057], ?r69, ?r70, r1444, K[3926], K[1206], (1 == 1))
U[5906219] = {}
U[5677797] = r1467
goto L506
::L1471::
-- dispatch next (handler trampoline)
goto L1845
::L1476::
r1477 = U[10754281]()
goto L45
-- dispatch next (handler trampoline)
::L1482::
r1483 = U[11134669]()
goto L2074
::L1486::
K[6525][K[6454]] = {}
goto L1598
-- dispatch next (handler trampoline)
::L1494::
r1495 = U[11895445]()
-- dispatch next (handler trampoline)
goto L1417
::L1498::
-- ip 1498: op46 (semantics unresolved)
-- dispatch next (handler trampoline)
if not builtin[7](?r69, ?r70) then goto L489 end
goto L816
::L1503::
U[582741] = {}
-- dispatch next (handler trampoline)
U[12614773] = closure(46)
U[11000025] = {}
goto L2651
::L1514::
r1517 = K[2907](closure(8))
-- ip 1518: op1 (semantics unresolved)
goto L898
::L1520::
U[14625903] = {}
goto L1303
::L1524::
goto L939
::L1528::
U[14830668] = {}
U[8980992] = closure(7)
goto L1612
::L1533::
r1533 = K[6935](U[13462224])
U[11844040] = {}
U[10943838] = r1533
U[5251383] = {}
U[15572488] = nil
goto L1198
::L1540::
goto L1710
::L1550::
K[6774][K[2351]] = K[368]
K[2658][K[5886]] = (1 == 1)
goto L1877
::L1555::
r1557 = K[2361](closure(12))
goto L1762
-- dispatch next (handler trampoline)
::L1563::
r1565 = K[5330](closure(42))
-- dispatch next (handler trampoline)
goto L2145
::L1568::
-- swap nil <-> (1 == 1)
-- dispatch next (handler trampoline)
r1584 = K[3442](K[5279], K[483], K[995], (1 == 1), nil, K[7069], K[221], K[1995], K[6784], K[4394], K[2086], K[779])
U[13803586] = {}
U[15134453] = r1584
goto L221
-- swap nil <-> (0 == 1)
::L1592::
if K[823] then goto L156 end
goto L2279
::L1594::
r1565[K[823]] = (0 == 1)
goto L1111
::L1598::
lad[{}] = K[5540]
K[3629][K[6578]] = (1 == 1)
goto L1205
-- dispatch next (handler trampoline)
::L1608::
r1608 = K[6995]((0 == 1))
if not builtin[11](K[1483], r1608) then goto L121 end
goto L48
::L1612::
-- dispatch next (handler trampoline)
r1615 = U[14137807]((0 == 1))
if r1615 then goto L545 end
-- swap nil <-> (1 == 1)
goto L1795
::L1622::
U[14007517] = r1615
if K[7289] then goto L251 end
goto L533
::L1626::
U[8666231] = {}
U[7153157] = K[7289]
U[2034786] = {}
goto L2036
::L1631::
-- ip 1631: op46 (semantics unresolved)
-- dispatch next (handler trampoline)
-- dispatch next (handler trampoline)
r1634 = ?r78()
goto L493
::L1639::
if not ?r77 then goto L844 end
goto L617
::L1641::
if closure(39) then goto L2411 end
goto L590
-- swap nil <-> (1 == 1)
-- dispatch next (handler trampoline)
::L1647::
U[12830629] = {}
U[10098300] = nil
goto L2113
::L1652::
goto L2458
::L1656::
r1656 = K[5582](closure(37), builtin[10](U[14833373], K[6597]))
U[3047786] = {}
U[2871783] = r1656
goto L796
::L1660::
(1 == 1)[K[5594]] = (1 == 1)
-- swap nil <-> (1 == 1)
-- dispatch next (handler trampoline)
goto L1321
::L1668::
U[9466871] = nil
goto L2262
::L1679::
U[14036065] = {}
U[9780023] = K[2326][K[97]]
goto L804
::L1685::
-- dispatch next (handler trampoline)
r1689 = K[5089](K[641], K[7238])
if not r1689 then goto L878 end
goto L1471
::L1692::
r1695 = K[1846](U[2495832], K[117])
goto L292
::L1698::
U[4712662] = {}
U[3331944] = closure(31)
goto L948
-- swap nil <-> (0 == 1)
::L1710::
goto L1467
::L1714::
r1715 = K[451](K[2897], K[3838], K[5923], (1 == 1))
goto L593
-- dispatch next (handler trampoline)
::L1720::
if not builtin[11]({}, K[5289]) then goto L2252 end
goto L1313
::L1724::
if not {} then goto L994 end
goto L880
::L1726::
r1715[K[336]] = (1 == 1)
goto L894
::L1732::
if not builtin[1](K[6548]) then goto L1446 end
goto L147
::L1735::
r1695[nil] = (1 == 1)
goto L974
-- dispatch next (handler trampoline)
::L1741::
-- dispatch next (handler trampoline)
goto L465
::L1744::
-- dispatch next (handler trampoline)
-- dispatch next (handler trampoline)
goto L1919
::L1755::
(1 == 1)[(1 == 1)] = builtin[11](U[40], K[3939])
-- dispatch next (handler trampoline)
goto L365
::L1761::
goto L1698
::L1762::
goto L210
::L1768::
if K[1815][K[6515]] then goto L1183 end
goto L378
::L1773::
if not U[6078211] then goto L1503 end
goto L2601
-- swap nil <-> (0 == 1)
-- dispatch next (handler trampoline)
::L1780::
U[1469985] = nil
U[8034597] = {}
U[6098635] = closure(62)
goto L2465
::L1785::
U[11427747] = {}
U[51138] = (0 == 1)
goto L855
::L1791::
U[1601604] = {}
U[1777749] = U[2720155][K[5187]]
goto L76
::L1795::
-- dispatch next (handler trampoline)
goto L1825
::L1802::
-- dispatch next (handler trampoline)
goto L1461
::L1808::
-- ip 1808: op58 (semantics unresolved)
-- dispatch next (handler trampoline)
goto L2141
::L1815::
r1817 = K[4236](closure(25))
goto L1791
::L1819::
r1820 = U[15722582]()
-- dispatch next (handler trampoline)
goto L106
::L1825::
r1825 = r1817(r1820)
goto L545
::L1827::
r1828 = K[4950](r1825, K[493])
goto L2229
::L1831::
U[9919575] = {}
U[9906317] = {}
U[13840224][K[919]] = K[7017]
U[3482070] = {}
U[14545743] = (0 == 1)
goto L2017
::L1845::
r1848 = K[5665](K[3906], K[325])
goto L2120
::L1850::
if not K[1332] then goto L2456 end
-- dispatch next (handler trampoline)
goto L1128
::L1855::
-- dispatch next (handler trampoline)
goto L614
::L1860::
goto L1295
::L1862::
(1 == 1)[K[4839]] = builtin[11](K[975], K[2414])
goto L1007
::L1866::
-- dispatch next (handler trampoline)
-- dispatch next (handler trampoline)
goto L2599
::L1873::
-- dispatch next (handler trampoline)
if not K[7249] then goto L1533 end
goto L2492
::L1877::
K[7249][K[3771]] = (1 == 1)
goto L2426
::L1882::
K[3971][K[4058]] = (1 == 1)
goto L765
::L1888::
-- dispatch next (handler trampoline)
-- dispatch next (handler trampoline)
-- swap nil <-> (0 == 1)
-- dispatch next (handler trampoline)
goto L67
::L1901::
-- dispatch next (handler trampoline)
goto L2022
::L1906::
U[15995385] = K[2191]
-- ip 1907: op46 (semantics unresolved)
-- dispatch next (handler trampoline)
goto L2306
::L1911::
U[15809412][builtin[7](?r115, ?r116)] = (1 == 1)
K[1923][K[1493]] = (1 == 1)
goto L199
::L1917::
-- ip 1917: op44 (semantics unresolved)
goto L1354
::L1919::
if not lad then goto L493 end
goto L1631
::L1921::
if (0 == 1) then goto L1990 end
goto L2505
::L1925::
-- ip 1926: op83 (semantics unresolved)
U[10273227] = {}
U[3070491] = K[6264]
goto L1626
::L1931::
(0 == 1)[K[1263]] = (1 == 1)
goto L1755
::L1936::
-- ip 1936: op85 (semantics unresolved)
goto L1563
::L1938::
-- swap (1 == 1) <-> {}[builtin[11](U[39], K[3877])]
-- ip 1940: op86 (semantics unresolved)
-- dispatch next (handler trampoline)
goto L2198
::L1944::
-- dispatch next (handler trampoline)
U[4274719] = {}
U[14381699] = {}
U[1535478] = (0 == 1)
U[13691225] = (0 == 1)
goto L2636
::L1953::
U[11284723] = {}
-- dispatch next (handler trampoline)
U[2743234] = {}
goto L1272
::L1960::
r1962 = K[6818]({}[builtin[11](U[39], K[3877])], builtin[1]((1 == 1), ?r106[K[187]]), K[4871], (1 == 1))
if r1962 then goto L593 end
goto L2689
::L1965::
r1969 = U[8201477]()
-- dispatch next (handler trampoline)
goto L2439
::L1972::
r1962[r1969] = closure(60)
goto L2183
::L1976::
r1976 = (1 == 1)(U[5938731])
-- dispatch next (handler trampoline)
-- swap nil <-> (1 == 1)
-- dispatch next (handler trampoline)
goto L713
::L1984::
goto L1917
::L1986::
goto L774
::L1990::
U[9329737] = {}
U[8474250] = U[6913534][K[4319]]
{}[K[7202]] = (1 == 1)
goto L864
::L1998::
-- dispatch next (handler trampoline)
goto L1250
::L2001::
goto L808
::L2005::
closure(64)[K[6626]] = (1 == 1)
goto L2043
::L2011::
r2012 = U[11117785]()
goto L2569
::L2015::
if not (1 == 1) then goto L1921 end
goto L1045
::L2017::
-- swap (1 == 1) <-> (1 == 1)[K[249]]
goto L2031
::L2022::
r2022 = K[59]((1 == 1)[K[249]], (1 == 1))
goto L1724
::L2026::
goto L1925
::L2031::
r2032 = K[6132](K[2678], K[2132])
U[4297921] = {}
U[2736624] = r2032
goto L179
::L2036::
U[12510983] = K[422]
goto L485
::L2043::
K[6967][lad] = lad
goto L235
::L2047::
r2048 = (1 == 1)(U[16584334])
goto L203
::L2055::
goto L1608
::L2062::
builtin[3](U[14253155], K[1615])[K[6010]] = (1 == 1)
goto L401
::L2069::
if not K[2161] then goto L1370 end
goto L1802
::L2074::
-- dispatch next (handler trampoline)
r2079 = (0 == 1)(closure(15))
goto L1228
-- swap nil <-> (1 == 1)
-- dispatch next (handler trampoline)
::L2086::
nil[K[3790]] = (1 == 1)
goto L2406
::L2093::
U[9948592] = {}
U[11711567] = K[3452]
goto L1066
::L2099::
r2101 = K[4938](closure(28))
goto L1440
::L2107::
r2108 = U[3410110](U[3410110], K[5174])
if not r2108 then goto L1768 end
goto L1888
::L2113::
r2113 = K[5026](r2108)
-- dispatch next (handler trampoline)
U[7574755] = {}
goto L2352
::L2120::
-- ip 2120: op58 (semantics unresolved)
goto L878
::L2122::
U[7790345] = {}
U[1120112] = {}
U[15723156] = (0 == 1)
U[11101690] = (0 == 1)
r2132 = K[5697](closure(17))
-- dispatch next (handler trampoline)
if not U[6101694] then goto L1250 end
goto L1998
::L2137::
r2132[U[6101694]] = (1 == 1)
goto L1911
::L2141::
-- ip 2141: op88 (semantics unresolved)
-- dispatch next (handler trampoline)
goto L636
::L2145::
-- ip 2145: op61 (semantics unresolved)
goto L113
::L2150::
goto L785
::L2157::
if not K[6253] then goto L1692 end
goto L2258
::L2159::
-- ip 2159: op88 (semantics unresolved)
-- dispatch next (handler trampoline)
-- swap ?r127 <-> ?r128[K[6921]]
goto L2460
::L2165::
r2167 = ?r119(K[940], ?r121, ?r122, K[5786], K[15], lad, K[3378], ?r128[K[6921]], ?r127, K[2462], K[3222])
U[16289927] = {}
U[13274094] = r2167
goto L829
-- dispatch next (handler trampoline)
::L2175::
-- swap U[1869986] <-> {}[{}]
goto L2189
::L2179::
r2180 = U[4991436]()
-- dispatch next (handler trampoline)
goto L2535
::L2183::
r2180[K[3639]] = closure(61)
U[13714333] = {}
goto L1780
::L2189::
r2190 = U[1869986](U[10385702], K[2603], U[4067522])
goto L1938
::L2198::
r2198 = U[13955973](U[13955973], K[6660])
U[7321632] = {}
U[6085293] = r2198
-- dispatch next (handler trampoline)
if not builtin[11](builtin[2]((1 == 1)), K[6293]) then goto L2159 end
goto L928
::L2210::
-- dispatch next (handler trampoline)
(1 == 1)[closure(65)] = nil
U[11411759] = {}
goto L1224
::L2217::
goto L2069
::L2218::
closure(66)[K[2841]] = (1 == 1)
goto L15
::L2225::
r2225 = U[9287953](K[150])
goto L1647
::L2229::
goto L2157
::L2231::
-- dispatch next (handler trampoline)
r2233 = K[3245]()
goto L1641
::L2235::
-- dispatch next (handler trampoline)
r2240 = U[49](K[6912])
goto L820
::L2242::
goto L1378
::L2246::
r2247 = U[826349](closure(35))
-- dispatch next (handler trampoline)
goto L2225
::L2252::
goto L782
::L2258::
r2259 = U[9999878]()
goto L1692
::L2262::
r2268 = K[3355](r2247, K[209], closure(36), builtin[2](U[5442295]), K[4915], K[3345], K[631], K[1636], K[6088], K[4861], K[3101])
U[10148644] = {}
goto L1622
::L2273::
r2274 = U[10950848]()
goto L582
-- dispatch next (handler trampoline)
::L2279::
goto L156
::L2282::
r2268[K[4020]] = (1 == 1)
goto L2137
::L2289::
r2292 = U[11965216]()
goto L1240
::L2295::
r2300 = K[6076](K[1362], K[4178])
goto L1831
::L2303::
-- dispatch next (handler trampoline)
goto L1178
::L2306::
if K[2403] then goto L1295 end
goto L414
::L2308::
r2308 = U[6152182](K[4510], K[2403])
goto L2379
::L2311::
if not U[15482786] then goto L1555 end
goto L2011
-- dispatch next (handler trampoline)
::L2316::
goto L274
::L2319::
-- ip 2320: op88 (semantics unresolved)
-- dispatch next (handler trampoline)
-- swap ?r122 <-> ?r123[K[3704]]
goto L944
::L2327::
-- swap ?r123[K[3704]] <-> ?r122[K[2482]]
-- swap nil <-> (0 == 1)
-- dispatch next (handler trampoline)
goto L1714
::L2336::
r2336 = (0 == 1)(nil)
if not builtin[11](r2336, K[881]) then goto L2670 end
goto L1393
::L2341::
if K[6538] then goto L2157 end
goto L2415
::L2343::
-- ip 2343: op88 (semantics unresolved)
-- dispatch next (handler trampoline)
goto L2175
::L2347::
if not builtin[11](K[1467], K[2565]) then goto L58 end
goto L652
::L2351::
goto L2670
::L2352::
U[15985946] = ?r127
if not U[7171811] then goto L2379 end
goto L461
::L2356::
-- dispatch next (handler trampoline)
goto L1165
::L2360::
lad[K[1870]] = (1 == 1)
-- swap nil <-> (1 == 1)
-- dispatch next (handler trampoline)
(1 == 1)[nil] = (1 == 1)
goto L2606
::L2379::
U[4444854] = {}
U[14850030] = K[5386][K[5953]]
goto L761
::L2385::
K[3124][K[532]] = (1 == 1)
r2386 = K[6688](K[6538], ?r126)
U[4517621] = {}
goto L1245
::L2389::
r2390 = U[1527803]()
goto L273
::L2393::
r2393 = ?r123[K[3704]](r2386)
goto L344
::L2397::
?r122[K[2482]][builtin[5](r2393, K[2063])] = (1 == 1)
goto L966
::L2401::
goto L1327
::L2406::
K[5874][K[1657]] = (1 == 1)
goto L1862
::L2411::
U[15609935] = {}
U[508085] = (1 == 1)
goto L247
::L2415::
-- dispatch next (handler trampoline)
goto L1827
::L2419::
goto L632
-- dispatch next (handler trampoline)
::L2426::
{}[{}] = (1 == 1)
goto L38
::L2433::
r2434 = U[4317315]()
-- dispatch next (handler trampoline)
goto L1401
-- dispatch next (handler trampoline)
::L2439::
goto L83
::L2449::
U[343950] = {}
U[9155508] = U[802968][K[866]]
goto L2544
::L2456::
if not K[5835] then goto L822 end
goto L912
::L2458::
if not K[6108] then goto L1698 end
goto L372
::L2460::
r2460 = U[2907611](K[2997])
-- dispatch next (handler trampoline)
goto L1679
::L2465::
U[11079355] = {}
U[11950361] = closure(63)
goto L2001
::L2469::
goto L1023
::L2473::
U[3766315][K[594]] = closure(69)
K[4001][K[7270]] = (1 == 1)
U[5][K[1448]] = (1 == 1)
-- dispatch next (handler trampoline)
goto L840
::L2484::
U[10265058] = {}
U[15204965] = {}
goto L306
::L2488::
r2488 = K[4710](K[4710][K[33]], K[1597], (1 == 1), r2434, nil, r2460, K[3610], closure(55))
U[15322833] = {}
U[6319921] = r2488
goto L337
::L2492::
-- dispatch next (handler trampoline)
goto L1533
::L2500::
goto L475
::L2505::
-- dispatch next (handler trampoline)
goto L1990
::L2510::
r2513 = K[7426](closure(30))
-- dispatch next (handler trampoline)
goto L243
::L2517::
if not (1 == 1) then goto L1850 end
goto L750
::L2519::
K[4798][r2513] = (1 == 1)
K[6098][K[5905]] = (1 == 1)
goto L313
-- dispatch next (handler trampoline)
::L2535::
U[6984467] = {}
U[5498953] = (0 == 1)
-- dispatch next (handler trampoline)
goto L707
::L2543::
goto L2565
::L2544::
goto L2165
::L2551::
r2551 = K[199](K[3043], K[3432])
goto L2341
::L2559::
U[7867270] = {}
U[15978377] = builtin[11](r2551, nil)
goto L1639
::L2565::
r2567 = K[6503](closure(26))
goto L2570
::L2569::
goto L1555
::L2570::
-- dispatch next (handler trampoline)
r2573 = K[5142](closure(27))
U[8486374] = {}
goto L409
::L2576::
r2567[r2573] = (1 == 1)
builtin[2](U[12714719], K[2668])[K[6559]] = (1 == 1)
goto L1486
::L2590::
r2592 = K[1194](closure(19))
goto L1405
-- dispatch next (handler trampoline)
::L2597::
if not (0 == 1) then goto L323 end
goto L356
::L2599::
if not (0 == 1) then goto L106 end
goto L1819
::L2601::
-- ip 2601: op31 (semantics unresolved)
-- dispatch next (handler trampoline)
r2603 = ?r144(?r145)
U[709811] = r2603
goto L1503
::L2606::
(1 == 1)[r2592] = (0 == 1)
K[3082][K[1091]] = (1 == 1)
goto L1057
::L2614::
K[2783][K[3848]] = K[5164]
goto L1972
::L2620::
goto L1785
::L2629::
goto L295
::L2636::
r2637 = K[6711][K[1512]](closure(14))
-- dispatch next (handler trampoline)
if not U[7182559] then goto L274 end
goto L2316
::L2642::
if not builtin[1](U[7182559]) then goto L2122 end
goto L1422
::L2647::
-- swap U[13553440][K[4305]][K[231]] <-> r2637
U[8605736] = U[13553440][K[4305]][K[231]]
U[13230794] = r2637
goto L453
::L2651::
U[2510058] = K[4034]
U[14954898] = {}
U[7138708] = closure(47)
U[8362241] = {}
goto L916
::L2657::
U[1563018] = {}
U[2951948] = U[13022423]
U[11747574] = {}
U[7580598] = K[4608]
goto L672
::L2663::
-- dispatch next (handler trampoline)
goto L1418
::L2670::
goto L2347
::L2674::
U[10368267] = U[7590003][K[3594]]
goto L269
::L2678::
U[3225899] = builtin[1](U[12084188])
goto L1540
::L2684::
r2684 = U[585142](K[5301])
if not builtin[11](r2684, K[2096]) then goto L2439 end
goto L1965
::L2689::
goto L2327
