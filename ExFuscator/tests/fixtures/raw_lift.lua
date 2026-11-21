-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.
-- EXF LIFTER REVISION: 11
-- UNRESOLVED: wrapper guards, environment, runtime-dependent behavior and unsupported instructions.
-- This is a reading candidate only. It intentionally stops before executing the lift.
error("UNRESOLVED: runtime guards and environment have not been recovered")
local UNRESOLVED_ENV = nil
local UNRESOLVED_GETGLOBAL, UNRESOLVED_ERROR, UNRESOLVED_UPVALUES = nil, nil, nil
local UNRESOLVED_PACK, UNRESOLVED_UNPACK, UNRESOLVED_CLOSURE = nil, nil, nil
-- Compact view: opcode operands and possible decoy writes omitted; use --detailed for those details.
local prototype_0, prototype_1, prototype_2, prototype_3, prototype_4, prototype_5, prototype_6, prototype_7, prototype_8, prototype_9, prototype_10

-- Recovered prototype 0; reachability and guards UNRESOLVED
prototype_0 = function(...)
  local r7, r8, r9, r10, r11, r12, r13, r14, r15, r16, r17, r18
  local r19, r20, r21, r22, r23, r24, r25, r26, r27, r28, r29, r30
  local r31, r32, r33, r34, r35, r36, r37, r38, r40, r41, r42, r43
  local r44
  -- Block order follows decoded edges only; reachability and unknown handlers UNRESOLVED.
  ::pc_1::
  r7 = "hello v6"
  r8 = {}
  error("UNRESOLVED: DECOY_183 at instruction 3")
  r44 = r43
  r40 = 398
  r41 = 398
  r41 = r41 / r40
  r42 = 0
  if r41 > r40 then goto pc_240 end
  ::pc_10::
  
  ::pc_198::
  error("UNRESOLVED: DECOY_177 at instruction 198")
  r41 = r40 * r41
  error("UNRESOLVED: DECOY_142 at instruction 200")
  r44 = r43
  r41 = r41 % r40
  r41 = r40
  
  ::pc_240::
  r9 = {}
  r10 = 0
  r9.hits = r10
  r11 = 0
  r9.misses = r11
  -- CLOSURE pc 245: child slot 1 -> prototype_1; binding UNRESOLVED
  r10 = function(...) return prototype_1(...) end -- UNRESOLVED closure identity
  -- CLOSURE pc 246: child slot 2 -> prototype_2; binding UNRESOLVED
  r11 = UNRESOLVED_CLOSURE(prototype_2) -- UNRESOLVED captured bindings and closure identity
  -- CLOSURE pc 247: child slot 3 -> prototype_3; binding UNRESOLVED
  r12 = function(...) return prototype_3(...) end -- UNRESOLVED closure identity
  -- CLOSURE pc 248: child slot 4 -> prototype_4; binding UNRESOLVED
  r13 = UNRESOLVED_CLOSURE(prototype_4) -- UNRESOLVED captured bindings and closure identity
  error("UNRESOLVED: DECOY_211 at instruction 249")
  r44 = r43
  -- CLOSURE pc 251: child slot 5 -> prototype_6; binding UNRESOLVED
  r14 = function(...) return prototype_6(...) end -- UNRESOLVED closure identity
  -- CLOSURE pc 252: child slot 6 -> prototype_7; binding UNRESOLVED
  r15 = function(...) return prototype_7(...) end -- UNRESOLVED closure identity
  -- CLOSURE pc 253: child slot 7 -> prototype_8; binding UNRESOLVED
  r16 = function(...) return prototype_8(...) end -- UNRESOLVED closure identity
  -- CLOSURE pc 254: child slot 8 -> prototype_10; binding UNRESOLVED
  r17 = function(...) return prototype_10(...) end -- UNRESOLVED closure identity
  r18 = 1
  r19 = 4
  r18 = r18 - 1; 
  ::pc_267::
  r18 = r18 + 1; if r18 <= r19 then r21 = r18; goto pc_292 end
  ::pc_268::
  
  ::pc_63::
  r18 = r13
  r40 = 479
  r41 = 479
  r42 = 0
  if r40 == 479 then goto pc_413 end
  ::pc_68::
  
  ::pc_217::
  r42 = r41 .. r40
  error("UNRESOLVED: DECOY_182 at instruction 218")
  r41 = r41 % r40
  r42 = r41 .. r40
  error("UNRESOLVED: DECOY_114 at instruction 221")
  error("UNRESOLVED: DECOY_133 at instruction 222")
  error("UNRESOLVED: DECOY_123 at instruction 223")
  r44 = r43
  r41 = r40
  r41 = r40
  r42 = r41 .. r40
  
  ::pc_413::
  r19 = 40
  r18 = UNRESOLVED_PACK(r18(r19)) -- UNRESOLVED multiple results
  error("UNRESOLVED: DECOY_150 at instruction 415")
  r44 = r43
  r18 = UNRESOLVED_UNPACK(r18, 1) -- UNRESOLVED packed results
  r19 = r18
  error("UNRESOLVED: DECOY_172 at instruction 419")
  r20 = 2
  r19 = UNRESOLVED_PACK(r19(r20)) -- UNRESOLVED multiple results
  error("UNRESOLVED: DECOY_180 at instruction 422")
  r19 = UNRESOLVED_UNPACK(r19, 1) -- UNRESOLVED packed results
  r20 = r18
  r21 = 9
  r20 = UNRESOLVED_PACK(r20(r21)) -- UNRESOLVED multiple results
  r20 = UNRESOLVED_UNPACK(r20, 1) -- UNRESOLVED packed results
  r21 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
  r40 = 771
  error("UNRESOLVED: DECOY_207 at instruction 430")
  r41 = 771
  r42 = true
  if r42 then goto pc_142 end
  ::pc_434::
  
  ::pc_402::
  r41 = r41 * r40
  r42 = r41 .. r40
  r41 = r41 % r40
  r41 = r40
  r42 = r41 .. r40
  r42 = r41 .. r40
  r41 = r40
  error("UNRESOLVED: DECOY_147 at instruction 409")
  r44 = r43
  r41 = r40
  
  ::pc_142::
  r23 = "acc="
  r24 = r19
  r25 = ","
  r26 = r20
  r27 = " hits="
  r31 = r9
  r28 = r31.hits
  r29 = " misses="
  error("UNRESOLVED: DECOY_208 at instruction 150")
  r44 = r43
  r32 = r9
  r30 = r32.misses
  r22 = (((((((r23 .. r24) .. r25) .. r26) .. r27) .. r28) .. r29) .. r30)
  r21(r22)
  error("UNRESOLVED: DECOY_204 at instruction 156")
  r40 = 428
  r41 = 428
  r42 = true
  if not r42 then goto pc_69 end
  ::pc_161::
  
  ::pc_383::
  r41 = r41 % r40
  error("UNRESOLVED: DECOY_189 at instruction 384")
  r44 = r43
  r41 = r41 % r40
  r41 = r41 - r40
  r41 = r41 % r40
  error("UNRESOLVED: DECOY_178 at instruction 389")
  r44 = r43
  
  ::pc_69::
  r23 = 1
  r24 = 2
  r40 = 116
  r41 = 116
  r42 = true
  if r42 then goto pc_259 end
  ::pc_75::
  
  ::pc_279::
  r41 = r41 / r40
  r41 = r41 - r40
  r41 = r40 + r41
  r41 = r41 - r40
  
  ::pc_259::
  r25 = 3
  r22 = {r23, r24, r25}
  r40 = 432
  r41 = 432
  r41 = -r41
  r42 = 0
  if r41 < r40 then goto pc_106 end
  ::pc_266::
  
  ::pc_394::
  error("UNRESOLVED: DECOY_155 at instruction 394")
  r41 = r40
  r41 = r41 + r40
  r41 = r40 * r41
  r42 = r41 .. r40
  error("UNRESOLVED: DECOY_199 at instruction 399")
  r44 = r43
  
  ::pc_106::
  r24 = 4
  r40 = 755
  error("UNRESOLVED: DECOY_196 at instruction 108")
  r41 = 755
  r42 = 0
  if r40 < 755 then goto pc_329 end
  ::pc_112::
  
  ::pc_269::
  error("UNRESOLVED: DECOY_158 at instruction 269")
  r44 = r43
  error("UNRESOLVED: DECOY_115 at instruction 271")
  r41 = r41 / r40
  r41 = r40
  r41 = r40 * r41
  r41 = r41 % r40
  r41 = r41 % r40
  r41 = r40
  
  ::pc_329::
  r25 = 5
  r26 = 6
  r23 = {r24, r25, r26}
  error("UNRESOLVED: DECOY_203 at instruction 332")
  r44 = r43
  r21 = {r22, r23}
  r24 = 7
  r25 = 8
  error("UNRESOLVED: DECOY_150 at instruction 337")
  r23 = {r24, r25}
  r25 = 9
  r26 = 10
  r24 = {r25, r26}
  r26 = 11
  r27 = 12
  error("UNRESOLVED: DECOY_114 at instruction 344")
  r25 = {r26, r27}
  r22 = {r23, r24, r25}
  r23 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
  r25 = "mat="
  error("UNRESOLVED: DECOY_157 at instruction 349")
  r44 = r43
  r26 = r15
  r27 = r14
  r28 = r21
  r29 = r22
  r27 = UNRESOLVED_PACK(r27(r28, r29)) -- UNRESOLVED multiple results
  r26 = r26(UNRESOLVED_UNPACK(r27)) -- UNRESOLVED packed arguments/results
  r24 = r25 .. r26
  error("UNRESOLVED: DECOY_193 at instruction 358")
  r23(r24)
  r23 = r16
  r25 = {}
  r26 = 3
  r25.id = r26
  r40 = 701
  r41 = 701
  r42 = true
  if r42 then goto pc_11 end
  ::pc_368::
  
  ::pc_53::
  r41 = r41 % r40
  r41 = r40 * r41
  error("UNRESOLVED: DECOY_148 at instruction 55")
  r41 = r41 + r40
  r41 = r41 + r40
  r42 = r41 .. r40
  r42 = r41 .. r40
  r41 = r41 / r40
  r41 = r41 % r40
  
  ::pc_11::
  r27 = 2
  r25.w = r27
  r26 = {}
  r28 = 1
  r26.id = r28
  r29 = 2
  r26.w = r29
  error("UNRESOLVED: DECOY_150 at instruction 18")
  r44 = r43
  r27 = {}
  r30 = 7
  error("UNRESOLVED: DECOY_147 at instruction 22")
  r44 = r43
  r27.id = r30
  r31 = 1
  r27.w = r31
  r28 = {}
  r32 = 5
  r28.id = r32
  r33 = 2
  r28.w = r33
  r24 = {r25, r26, r27, r28}
  r23 = UNRESOLVED_PACK(r23(r24)) -- UNRESOLVED multiple results
  error("UNRESOLVED: DECOY_186 at instruction 34")
  r23 = UNRESOLVED_UNPACK(r23, 1) -- UNRESOLVED packed results
  r24 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
  r26 = "rank="
  r28 = r23
  r29 = ","
  r27 = UNRESOLVED_GETGLOBAL("table").concat -- UNRESOLVED global resolver
  r27 = r27(r28, r29)
  r25 = r26 .. r27
  r24(r25)
  r24 = r17
  r40 = 45
  error("UNRESOLVED: DECOY_182 at instruction 46")
  r44 = r43
  r41 = 45
  r41 = r41 - r40
  r42 = 0
  if r40 == r41 then goto pc_162 end
  ::pc_52::
  
  ::pc_460::
  r41 = r41 * r40
  r41 = r40 + r41
  r41 = r41 % r40
  r41 = r40
  r41 = r40
  
  ::pc_162::
  r25 = "  ab\00912cd  34ef "
  r40 = 27
  r41 = 27
  r42 = true
  error("UNRESOLVED: DECOY_144 at instruction 166")
  r44 = r43
  if not r42 then goto pc_113 end
  ::pc_169::
  
  ::pc_284::
  error("UNRESOLVED: DECOY_195 at instruction 284")
  r41 = r41 - r40
  r42 = r41 .. r40
  r41 = r41 / r40
  error("UNRESOLVED: DECOY_187 at instruction 288")
  r41 = r41 - r40
  r41 = r41 - r40
  
  ::pc_113::
  r24 = UNRESOLVED_PACK(r24(r25)) -- UNRESOLVED multiple results
  r40 = 80
  r41 = 80
  r41 = r41 + r40
  r42 = 0
  error("UNRESOLVED: DECOY_115 at instruction 118")
  r44 = r43
  if r40 > r41 then goto pc_84 end
  ::pc_121::
  
  ::pc_131::
  error("UNRESOLVED: DECOY_136 at instruction 131")
  error("UNRESOLVED: DECOY_162 at instruction 132")
  r41 = r41 / r40
  error("UNRESOLVED: DECOY_173 at instruction 134")
  r41 = r40 * r41
  error("UNRESOLVED: DECOY_193 at instruction 136")
  r41 = r40
  error("UNRESOLVED: DECOY_200 at instruction 138")
  r44 = r43
  error("UNRESOLVED: DECOY_129 at instruction 140")
  
  ::pc_84::
  r24, r25 = UNRESOLVED_UNPACK(r24, 2) -- UNRESOLVED packed results
  r26 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
  r28 = "scrub="
  r29 = r24
  r30 = " digits="
  r31 = r25
  r27 = (((r28 .. r29) .. r30) .. r31)
  r26(r27)
  r26 = r12
  error("UNRESOLVED: DECOY_182 at instruction 93")
  r28 = "x"
  r29 = "y"
  error("UNRESOLVED: DECOY_184 at instruction 96")
  r44 = r43
  r30 = "x"
  r31 = "z"
  r40 = 8
  error("UNRESOLVED: DECOY_160 at instruction 101")
  r41 = 8
  r42 = 0
  if r40 <= 8 then goto pc_298 end
  ::pc_105::
  
  ::pc_378::
  r41 = r41 % r40
  r41 = r41 + r40
  r42 = r41 .. r40
  r41 = r41 / r40
  
  ::pc_298::
  r32 = "y"
  error("UNRESOLVED: DECOY_125 at instruction 299")
  r44 = r43
  r33 = "w"
  r27 = {r28, r29, r30, r31, r32, r33}
  r26 = UNRESOLVED_PACK(r26(r27)) -- UNRESOLVED multiple results
  error("UNRESOLVED: DECOY_123 at instruction 304")
  r44 = r43
  r26 = UNRESOLVED_UNPACK(r26, 1) -- UNRESOLVED packed results
  error("UNRESOLVED: DECOY_114 at instruction 307")
  r44 = r43
  r28 = r8
  r27 = UNRESOLVED_GETGLOBAL("table").sort -- UNRESOLVED global resolver
  r27(r28)
  r40 = 12
  error("UNRESOLVED: DECOY_138 at instruction 313")
  r41 = 12
  r41 = r41 - r40
  r42 = 0
  if r40 == r41 then goto pc_205 end
  ::pc_318::
  
  ::pc_319::
  error("UNRESOLVED: DECOY_195 at instruction 319")
  r44 = r43
  r41 = r40
  r41 = r41 / r40
  r41 = r41 % r40
  r41 = r41 % r40
  error("UNRESOLVED: DECOY_194 at instruction 325")
  r41 = r41 / r40
  error("UNRESOLVED: DECOY_144 at instruction 327")
  
  ::pc_205::
  r27 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
  r29 = "log="
  r31 = r8
  r32 = ","
  r40 = 372
  r41 = 372
  r41 = -r41
  error("UNRESOLVED: DECOY_131 at instruction 212")
  r44 = r43
  r42 = 0
  if r41 < r40 then goto pc_229 end
  ::pc_216::
  
  ::pc_122::
  r41 = r41 % r40
  r41 = r40 + r41
  r41 = r41 - r40
  r41 = r41 / r40
  r41 = r41 % r40
  r41 = r41 / r40
  r41 = r40 + r41
  r42 = r41 .. r40
  
  ::pc_229::
  r30 = UNRESOLVED_GETGLOBAL("table").concat -- UNRESOLVED global resolver
  r30 = r30(r31, r32)
  r31 = " uniq="
  r33 = r26
  r40 = 94
  r41 = 94
  r41 = r41 - r40
  error("UNRESOLVED: DECOY_121 at instruction 236")
  r42 = 0
  if r40 == r41 then goto pc_435 end
  ::pc_239::
  
  ::pc_369::
  r41 = r41 / r40
  r41 = r41 / r40
  r41 = r41 * r40
  r41 = r40
  error("UNRESOLVED: DECOY_198 at instruction 373")
  r41 = r41 % r40
  r42 = r41 .. r40
  ::pc_376::
  error("UNRESOLVED: DECOY_164 at instruction 376")
  
  ::pc_435::
  r34 = ""
  r32 = UNRESOLVED_GETGLOBAL("table").concat -- UNRESOLVED global resolver
  r32 = r32(r33, r34)
  r33 = " join="
  r34 = r10
  r35 = 1
  r36 = 2
  r37 = 3
  r34 = r34(r35, r36, r37)
  error("UNRESOLVED: DECOY_208 at instruction 444")
  r44 = r43
  r35 = " mask="
  r38 = 8388608
  r37 = r38 % 1000
  r36 = UNRESOLVED_GETGLOBAL("math").floor -- UNRESOLVED global resolver
  r40 = 568
  error("UNRESOLVED: DECOY_118 at instruction 451")
  r44 = r43
  r41 = 568
  r41 = -r41
  error("UNRESOLVED: DECOY_155 at instruction 455")
  r44 = r43
  r42 = 0
  if r41 < r40 then goto pc_194 end
  ::pc_459::
  
  ::pc_78::
  r41 = r41 % r40
  r41 = r41 % r40
  r41 = r41 % r40
  r41 = r41 / r40
  r41 = r41 - r40
  
  ::pc_194::
  r36 = r36(r37)
  r28 = (((((((r29 .. r30) .. r31) .. r32) .. r33) .. r34) .. r35) .. r36)
  r27(r28)
  do return end
  ::pc_292::
  r22 = r11
  r23 = r7
  r24 = r21
  r22 = r22(r23, r24)
  if r22 ~= "h" then goto pc_170 end
  ::pc_297::
  
  ::pc_178::
  r24 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
  r25 = "branch found?? no way"
  r24(r25)
  
  ::pc_392::
  error("UNRESOLVED: CLOSE at instruction 392")
  goto pc_267
  ::pc_170::
  r22 = r10
  r23 = "a"
  r24 = "b"
  r26 = r8
  r25 = #r26
  r22 = r22(r23, r24, r25)
  if r22 ~= "ab0" then goto pc_186 end
  ::pc_177::
  
  ::pc_182::
  r24 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
  r25 = "still no branch for u :)"
  r24(r25)
  goto pc_392
  ::pc_186::
  r22 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
  r24 = "did u got the branchs while deobfuscating ? (v6) run=%d"
  r25 = r21
  r26 = UNRESOLVED_ENV.string -- UNRESOLVED environment lookup
  r23 = r26.format
  r23 = UNRESOLVED_PACK(r23(r24, r25)) -- UNRESOLVED multiple results
  r22(UNRESOLVED_UNPACK(r23)) -- UNRESOLVED packed arguments/results
  goto pc_392
  ::pc_76::
  error("UNRESOLVED: DECOY_146 at instruction 76")
  goto pc_376
  ::pc_258::
  goto pc_292
  ::pc_466::
end

-- Recovered prototype 1; reachability and guards UNRESOLVED
prototype_1 = function(...)
  local r7, r8, r9, r10, r12, r13, r14, r15, r16, r17, r18, r20
  local r21, r22, r23, r24, r28
  
  ::pc_2::
  r7 = UNRESOLVED_ENV.select -- UNRESOLVED environment lookup
  r8 = "#"
  error("UNRESOLVED: DECOY_171 at instruction 4")
  r24 = r23
  r20 = 903
  r21 = 903
  r22 = true
  if not r22 then goto pc_11 end
  goto pc_75
  ::pc_11::
  goto pc_74
  goto pc_75
  ::pc_13::
  r10 = r7
  r9 = r9 - 1; goto pc_61
  goto pc_78
  ::pc_16::
  r22 = r21 .. r20
  r22 = r21 .. r20
  r21 = r20
  goto pc_77
  ::pc_20::
  r7 = UNRESOLVED_PACK(r7(r8, UNRESOLVED_UNPACK(r9))) -- UNRESOLVED packed arguments/results
  r7 = UNRESOLVED_UNPACK(r7, 1) -- UNRESOLVED packed results
  r8 = ""
  r9 = 1
  r20 = 291
  error("UNRESOLVED: DECOY_200 at instruction 25")
  r21 = 291
  r21 = r21 / r20
  r22 = 0
  if r21 > r20 then goto pc_31 end
  goto pc_79
  ::pc_31::
  goto pc_77
  goto pc_79
  ::pc_33::
  r9 = r8
  error("UNRESOLVED: DECOY_192 at instruction 34")
  r24 = r23
  do return r9 end
  ::pc_37::
  r9 = UNRESOLVED_PACK(...) -- UNRESOLVED packed varargs
  r20 = 624
  r21 = 624
  r22 = 0
  if r20 ~= 624 then goto pc_43 end
  goto pc_76
  ::pc_43::
  goto pc_73
  goto pc_76
  ::pc_45::
  error("UNRESOLVED: DECOY_135 at instruction 45")
  r24 = r23
  r22 = r21 .. r20
  r21 = r21 / r20
  r21 = r20 + r21
  error("UNRESOLVED: DECOY_135 at instruction 50")
  goto pc_74
  ::pc_52::
  error("UNRESOLVED: DECOY_166 at instruction 52")
  r21 = r20 + r21
  error("UNRESOLVED: DECOY_210 at instruction 54")
  r22 = r21 .. r20
  error("UNRESOLVED: DECOY_166 at instruction 56")
  r24 = r23
  r22 = r21 .. r20
  error("UNRESOLVED: DECOY_205 at instruction 59")
  goto pc_73
  ::pc_61::
  r9 = r9 + 1; if r9 <= r10 then r12 = r9; goto pc_63 end
  goto pc_33
  ::pc_63::
  r14 = r8
  r15 = UNRESOLVED_ENV.tostring -- UNRESOLVED environment lookup
  r16 = UNRESOLVED_ENV.select -- UNRESOLVED environment lookup
  r17 = r12
  r18 = UNRESOLVED_PACK(...) -- UNRESOLVED packed varargs
  r16 = r16(r17, UNRESOLVED_UNPACK(r18)) -- UNRESOLVED packed arguments/results
  r15 = r15(r16)
  r13 = r14 .. r15
  r8 = r13
  goto pc_61
  ::pc_73::
  goto pc_20
  ::pc_74::
  goto pc_37
  ::pc_75::
  goto pc_45
  ::pc_76::
  goto pc_52
  ::pc_77::
  goto pc_13
  ::pc_78::
  goto pc_63
  ::pc_79::
  goto pc_16
  ::pc_80::
  r28 = 233
  error("UNRESOLVED: DECOY_207 at instruction 81")
  do return end
  ::pc_83::
  r28 = 801
  error("UNRESOLVED: DECOY_145 at instruction 84")
  do return end
  ::pc_86::
  r28 = 465
  error("UNRESOLVED: DECOY_193 at instruction 87")
  do return end
  ::pc_89::
  r28 = 265
  error("UNRESOLVED: DECOY_178 at instruction 90")
  do return end
  ::pc_92::
  r28 = 92
  error("UNRESOLVED: DECOY_132 at instruction 93")
  do return end
end

-- Recovered prototype 2; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 8; binding/lifetime UNRESOLVED
prototype_2 = function(arg1, arg2)
  local r7, r8, r9, r10, r11, r12, r13, r14, r18, r19, r20, r28
  r7 = arg1
  r8 = arg2
  
  ::pc_2::
  r10 = "%s-%s"
  r11 = r7
  r13 = "*"
  r14 = r8
  r12 = UNRESOLVED_GETGLOBAL("string").rep -- UNRESOLVED global resolver
  r12 = UNRESOLVED_PACK(r12(r13, r14)) -- UNRESOLVED multiple results
  r9 = UNRESOLVED_GETGLOBAL("string").format -- UNRESOLVED global resolver
  r9 = UNRESOLVED_PACK(r9(r10, r11, UNRESOLVED_UNPACK(r12))) -- UNRESOLVED packed arguments/results
  r9 = UNRESOLVED_UNPACK(r9, 1) -- UNRESOLVED packed results
  r18 = 994
  r19 = 994
  error("UNRESOLVED: DECOY_202 at instruction 13")
  r20 = 0
  if r18 ~= 994 then goto pc_17 end
  goto pc_19
  ::pc_17::
  goto pc_24
  
  ::pc_19::
  error("UNRESOLVED: DECOY_207 at instruction 19")
  error("UNRESOLVED: DECOY_205 at instruction 20")
  r19 = r18 + r19
  r19 = r18 * r19
  
  ::pc_24::
  r11 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r13 = r9
  r12 = #r13
  r10 = UNRESOLVED_GETGLOBAL("table").insert -- UNRESOLVED global resolver
  r10(r11, r12)
  r10 = r9
  do return r10 end
  ::pc_31::
  r28 = 432
  error("UNRESOLVED: DECOY_176 at instruction 32")
  do return end
  ::pc_34::
  r28 = 36
  error("UNRESOLVED: DECOY_205 at instruction 35")
  do return end
  ::pc_37::
  r28 = 867
  error("UNRESOLVED: DECOY_200 at instruction 38")
  do return end
  ::pc_40::
  r28 = 511
  error("UNRESOLVED: DECOY_205 at instruction 41")
  do return end
  ::pc_43::
  r28 = 906
  error("UNRESOLVED: DECOY_175 at instruction 44")
  do return end
  ::pc_46::
  r28 = 755
  error("UNRESOLVED: DECOY_202 at instruction 47")
  do return end
end

-- Recovered prototype 3; reachability and guards UNRESOLVED
prototype_3 = function(arg1)
  local r4, r5, r6, r7, r8, r9, r10, r11, r12, r13, r14, r15
  local r16, r17, r18, r19, r27, r28
  r4 = arg1
  -- Block order follows decoded edges only; reachability and unknown handlers UNRESOLVED.
  ::pc_1::
  r5 = {}
  r6 = {}
  r8 = nil
  r9 = nil
  r7 = UNRESOLVED_ENV.ipairs -- UNRESOLVED environment lookup
  r8 = r4
  r7 = UNRESOLVED_PACK(r7(r8)) -- UNRESOLVED multiple results
  r7, r8, r9 = UNRESOLVED_UNPACK(r7, 3) -- UNRESOLVED packed results
  
  ::pc_21::
  r10, r11 = r7(r8, r9); if r10 ~= nil then r9 = r10 else goto pc_23 end
  ::pc_22::
  
  ::pc_30::
  r13 = r5
  r14 = r11
  r12 = r13[r14]
  if r12 then goto pc_21 end
  ::pc_34::
  
  ::pc_10::
  r15 = true
  r16 = r5
  r17 = r11
  r16[r17] = r15
  r15 = r11
  r16 = r6
  r19 = r6
  r18 = #r19
  r17 = r18 + 1
  r16[r17] = r15
  goto pc_21
  ::pc_23::
  r7 = r6
  do return r7 end
  ::pc_25::
  error("UNRESOLVED: DECOY_196 at instruction 25")
  r28 = r27
  goto pc_23
  ::pc_28::
  goto pc_30
  ::pc_29::
  goto pc_10
  ::pc_35::
  goto pc_21
  ::pc_36::
end

-- Recovered prototype 4; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 9; binding/lifetime UNRESOLVED
prototype_4 = function(arg1)
  local r7, r8, r9
  r7 = arg1
  r8 = r7
  -- CLOSURE pc 2: child slot 1 -> prototype_5; binding UNRESOLVED
  r9 = UNRESOLVED_CLOSURE(prototype_5) -- UNRESOLVED captured bindings and closure identity
  do return r9 end
end

-- Recovered prototype 5; reachability and guards UNRESOLVED
-- Upvalue 1: parent upvalue 1 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 2: parent register 8; binding/lifetime UNRESOLVED
prototype_5 = function(arg1)
  local r3, r4, r5, r6, r7, r8, r9, r10, r24
  r3 = arg1
  
  ::pc_2::
  r4 = 2619425
  goto pc_25
  ::pc_4::
  goto pc_25
  ::pc_5::
  goto pc_25
  ::pc_6::
  do return end
  ::pc_7::
  r5 = r4
  if r5 ~= 1894725 then goto pc_18 end
  goto pc_35
  ::pc_10::
  r7 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r8 = r3
  r6 = r8 + r7
  UNRESOLVED_UPVALUES[2] = r6 -- UNRESOLVED captured binding
  r6 = 143075
  r4 = r6
  goto pc_25
  ::pc_17::
  goto pc_25
  ::pc_18::
  r5 = r4
  if r5 ~= 2619425 then goto pc_37 end
  goto pc_10
  ::pc_21::
  r6 = r4
  if r6 ~= 5776763 then goto pc_7 end
  goto pc_40
  ::pc_24::
  goto pc_6
  ::pc_25::
  r5 = true
  if not r5 then goto pc_6 end
  goto pc_21
  ::pc_28::
  r5 = r4
  if r5 ~= 9831780 then goto pc_6 end
  goto pc_51
  ::pc_31::
  r7 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r6 = r7 % 2
  if r6 ~= 0 then goto pc_59 end
  goto pc_48
  ::pc_35::
  r6 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  do return r6 end
  ::pc_37::
  r5 = r4
  if r5 ~= 143075 then goto pc_28 end
  goto pc_31
  ::pc_40::
  r9 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r8 = r9.misses
  r7 = r8 + 1
  r10 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r10.misses = r7
  r7 = 1894725
  r4 = r7
  goto pc_25
  ::pc_48::
  r8 = 9831780
  r4 = r8
  goto pc_25
  ::pc_51::
  r8 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r7 = r8.hits
  r6 = r7 + 1
  r9 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r9.hits = r6
  r6 = 1894725
  r4 = r6
  goto pc_25
  ::pc_59::
  r6 = 5776763
  r4 = r6
  goto pc_25
  ::pc_62::
  r24 = 512
  error("UNRESOLVED: DECOY_118 at instruction 63")
  do return end
  ::pc_65::
  r24 = 462
  error("UNRESOLVED: DECOY_155 at instruction 66")
  do return end
  ::pc_68::
  r24 = 217
  error("UNRESOLVED: DECOY_156 at instruction 69")
  do return end
  ::pc_71::
  r24 = 496
  error("UNRESOLVED: DECOY_189 at instruction 72")
  do return end
  ::pc_74::
  r24 = 589
  error("UNRESOLVED: DECOY_197 at instruction 75")
  do return end
  ::pc_77::
  r24 = 107
  error("UNRESOLVED: DECOY_127 at instruction 78")
  do return end
  ::pc_80::
  r24 = 834
  error("UNRESOLVED: DECOY_173 at instruction 81")
  do return end
  ::pc_83::
  r24 = 659
  error("UNRESOLVED: DECOY_174 at instruction 84")
  do return end
  ::pc_86::
  r24 = 32
  error("UNRESOLVED: DECOY_185 at instruction 87")
  do return end
end

-- Recovered prototype 6; reachability and guards UNRESOLVED
prototype_6 = function(arg1, arg2)
  local r6, r7, r8, r9, r10, r11, r12, r13, r15, r16, r17, r18
  local r19, r20, r21, r22, r23, r24, r25, r26, r27, r28, r29, r30
  local r31, r32, r33, r34, r35, r36, r37, r41, r42, r43, r46, r47
  local r51
  r6 = arg1
  r7 = arg2
  
  ::pc_2::
  r9 = r6
  r8 = #r9
  r10 = r7
  r9 = #r10
  r12 = r7
  r11 = r12[1]
  r10 = #r11
  r11 = {}
  r12 = 1
  r13 = r8
  r12 = r12 - 1; goto pc_45
  goto pc_76
  ::pc_14::
  r41 = 932
  r42 = 932
  r43 = 0
  if r41 ~= 932 then goto pc_19 end
  goto pc_74
  ::pc_19::
  goto pc_75
  goto pc_74
  ::pc_21::
  r21 = r20
  r23 = r11
  r24 = r15
  r22 = r23[r24]
  r25 = r19
  r22[r25] = r21
  
  ::pc_28::
  r16 = r16 + 1; if r16 <= r17 then r19 = r16; goto pc_30 end
  goto pc_45
  ::pc_30::
  r20 = 0
  r21 = 1
  r22 = r9
  r21 = r21 - 1; goto pc_47
  goto pc_59
  ::pc_35::
  r42 = r41
  r42 = r42 * r41
  r42 = r42 + r41
  r42 = r41 * r42
  r42 = r42 / r41
  error("UNRESOLVED: DECOY_176 at instruction 40")
  r47 = r46
  r43 = r42 .. r41
  error("UNRESOLVED: DECOY_123 at instruction 43")
  goto pc_75
  ::pc_45::
  r12 = r12 + 1; if r12 <= r13 then r15 = r12; goto pc_49 end
  goto pc_14
  ::pc_47::
  r21 = r21 + 1; if r21 <= r22 then r24 = r21; goto pc_59 end
  goto pc_21
  ::pc_49::
  r16 = {}
  r17 = r11
  r18 = r15
  r17[r18] = r16
  r16 = 1
  r17 = r10
  r16 = r16 - 1; goto pc_28
  goto pc_30
  ::pc_57::
  r12 = r11
  do return r12 end
  ::pc_59::
  r26 = r20
  r30 = r6
  r31 = r15
  r29 = r30[r31]
  r32 = r24
  r28 = r29[r32]
  r35 = r7
  r36 = r24
  r34 = r35[r36]
  r37 = r19
  r33 = r34[r37]
  r27 = r28 * r33
  r25 = r26 + r27
  r20 = r25
  goto pc_47
  ::pc_74::
  goto pc_35
  ::pc_75::
  goto pc_57
  ::pc_76::
  goto pc_49
  ::pc_77::
  r51 = 281
  error("UNRESOLVED: DECOY_130 at instruction 78")
  do return end
  ::pc_80::
  r51 = 934
  error("UNRESOLVED: DECOY_174 at instruction 81")
  do return end
  ::pc_83::
  r51 = 18
  error("UNRESOLVED: DECOY_204 at instruction 84")
  do return end
  ::pc_86::
  r51 = 28
  error("UNRESOLVED: DECOY_197 at instruction 87")
  do return end
  ::pc_89::
  r51 = 883
  error("UNRESOLVED: DECOY_134 at instruction 90")
  do return end
  ::pc_92::
  r51 = 603
  error("UNRESOLVED: DECOY_164 at instruction 93")
  do return end
  ::pc_95::
  r51 = 836
  error("UNRESOLVED: DECOY_201 at instruction 96")
  do return end
  ::pc_98::
  r51 = 850
  error("UNRESOLVED: DECOY_208 at instruction 99")
  do return end
  ::pc_101::
  r51 = 667
  error("UNRESOLVED: DECOY_188 at instruction 102")
  do return end
end

-- Recovered prototype 7; reachability and guards UNRESOLVED
prototype_7 = function(arg1)
  local r7, r8, r9, r10, r12, r13, r14, r15, r16, r17, r18, r29
  r7 = arg1
  
  ::pc_2::
  r8 = ""
  r9 = 1
  r13 = r7
  r10 = #r13
  r9 = r9 - 1; goto pc_22
  goto pc_19
  ::pc_8::
  r14 = r8
  r17 = r7
  r18 = r12
  r16 = r17[r18]
  r17 = ","
  r18 = UNRESOLVED_ENV.table -- UNRESOLVED environment lookup
  r15 = r18.concat
  r15 = r15(r16, r17)
  r13 = r14 .. r15
  r8 = r13
  goto pc_22
  ::pc_19::
  r14 = r12
  if r14 <= 1 then goto pc_8 end
  goto pc_26
  ::pc_22::
  r9 = r9 + 1; if r9 <= r10 then r12 = r9; goto pc_19 end
  
  ::pc_24::
  r9 = r8
  do return r9 end
  ::pc_26::
  r16 = r8
  r15 = r16 .. " "
  r8 = r15
  goto pc_8
  ::pc_30::
  r29 = 258
  error("UNRESOLVED: DECOY_167 at instruction 31")
  do return end
  ::pc_33::
  r29 = 920
  error("UNRESOLVED: DECOY_203 at instruction 34")
  do return end
end

-- Recovered prototype 8; reachability and guards UNRESOLVED
prototype_8 = function(arg1)
  local r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13, r14
  local r15, r16, r17, r18, r19, r22, r23, r24, r25, r26, r29
  r3 = arg1
  
  ::pc_2::
  r4 = nil
  error("UNRESOLVED: DECOY_133 at instruction 3")
  r26 = r25
  r5 = nil
  r22 = 891
  r23 = 891
  r24 = 0
  if r22 <= 891 then goto pc_11 end
  goto pc_137
  ::pc_11::
  goto pc_102
  goto pc_137
  ::pc_13::
  r9, r10 = r6(r7, r8); if r9 ~= nil then r8 = r9 else goto pc_111 end
  goto pc_113
  ::pc_15::
  r23 = r22
  r23 = r23 - r22
  r23 = r22 * r23
  r24 = r23 .. r22
  error("UNRESOLVED: DECOY_152 at instruction 19")
  r23 = r22
  r23 = r23 + r22
  r24 = r23 .. r22
  goto pc_111
  ::pc_24::
  r11 = r10
  r12 = r4
  r13 = r9
  r12[r13] = r11
  
  ::pc_29::
  r9, r10 = r6(r7, r8); if r9 ~= nil then r8 = r9 else goto pc_31 end
  goto pc_24
  ::pc_31::
  r7 = r4
  -- CLOSURE pc 32: child slot 1 -> prototype_9; binding UNRESOLVED
  r8 = function(...) return prototype_9(...) end -- UNRESOLVED closure identity
  r6 = UNRESOLVED_GETGLOBAL("table").sort -- UNRESOLVED global resolver
  error("UNRESOLVED: DECOY_210 at instruction 34")
  r26 = r25
  r22 = 284
  r23 = 284
  r24 = true
  error("UNRESOLVED: DECOY_129 at instruction 39")
  if r24 then goto pc_42 end
  goto pc_124
  ::pc_42::
  goto pc_84
  goto pc_124
  ::pc_44::
  r4 = r6
  error("UNRESOLVED: DECOY_166 at instruction 45")
  r26 = r25
  r7 = nil
  r8 = nil
  r22 = 869
  r23 = 869
  r23 = r23 / r22
  r24 = 0
  if r23 > r22 then goto pc_55 end
  goto pc_135
  ::pc_55::
  goto pc_140
  goto pc_135
  ::pc_57::
  r22 = 363
  r23 = 363
  r24 = 0
  if r22 == 363 then goto pc_62 end
  goto pc_138
  ::pc_62::
  goto pc_111
  goto pc_138
  ::pc_64::
  error("UNRESOLVED: DECOY_187 at instruction 64")
  r26 = r25
  error("UNRESOLVED: DECOY_134 at instruction 66")
  r23 = r23 + r22
  r23 = r23 - r22
  r23 = r23 / r22
  goto pc_140
  ::pc_71::
  r23 = r23 % r22
  r23 = r22 * r23
  r23 = r23 - r22
  r23 = r23 % r22
  error("UNRESOLVED: DECOY_210 at instruction 75")
  r23 = r23 - r22
  r24 = r23 .. r22
  r23 = r23 - r22
  goto pc_102
  ::pc_80::
  r23 = r22
  r23 = r23 / r22
  r23 = r23 - r22
  goto pc_136
  ::pc_84::
  r6(r7, r8)
  r6 = {}
  r5 = r6
  r7 = nil
  r8 = nil
  error("UNRESOLVED: DECOY_202 at instruction 89")
  r6 = UNRESOLVED_ENV.ipairs -- UNRESOLVED environment lookup
  r7 = r4
  r6 = UNRESOLVED_PACK(r6(r7)) -- UNRESOLVED multiple results
  r6, r7, r8 = UNRESOLVED_UNPACK(r6, 3) -- UNRESOLVED packed results
  goto pc_13
  ::pc_95::
  r6 = UNRESOLVED_ENV.ipairs -- UNRESOLVED environment lookup
  r7 = r3
  r6 = UNRESOLVED_PACK(r6(r7)) -- UNRESOLVED multiple results
  error("UNRESOLVED: DECOY_146 at instruction 98")
  r26 = r25
  r6, r7, r8 = UNRESOLVED_UNPACK(r6, 3) -- UNRESOLVED packed results
  goto pc_139
  ::pc_102::
  r6 = {}
  r22 = 683
  r23 = 683
  r23 = r23 % r22
  r24 = 0
  if r24 == r23 then goto pc_109 end
  goto pc_80
  ::pc_109::
  goto pc_136
  goto pc_80
  ::pc_111::
  r6 = r5
  do return r6 end
  ::pc_113::
  r15 = r10
  r14 = r15.w
  r13 = r14 * 31
  r17 = r10
  r16 = r17.id
  r12 = r16 + r13
  r11 = r12 % 100
  r18 = r5
  r19 = r9
  r18[r19] = r11
  goto pc_13
  ::pc_124::
  r23 = r23 / r22
  r23 = r23 % r22
  error("UNRESOLVED: DECOY_159 at instruction 126")
  r26 = r25
  r23 = r22 * r23
  r23 = r23 - r22
  r23 = r23 - r22
  r23 = r22 * r23
  r24 = r23 .. r22
  r24 = r23 .. r22
  goto pc_84
  ::pc_135::
  goto pc_64
  ::pc_136::
  goto pc_44
  ::pc_137::
  goto pc_71
  ::pc_138::
  goto pc_15
  ::pc_139::
  goto pc_29
  ::pc_140::
  goto pc_95
  ::pc_141::
  r29 = 282
  error("UNRESOLVED: DECOY_160 at instruction 142")
  do return end
  ::pc_144::
  r29 = 926
  error("UNRESOLVED: DECOY_150 at instruction 145")
  do return end
  ::pc_147::
  r29 = 487
  error("UNRESOLVED: DECOY_166 at instruction 148")
  do return end
  ::pc_150::
  r29 = 570
  error("UNRESOLVED: DECOY_185 at instruction 151")
  do return end
  ::pc_153::
  r29 = 457
  error("UNRESOLVED: DECOY_165 at instruction 154")
  do return end
end

-- Recovered prototype 9; reachability and guards UNRESOLVED
prototype_9 = function(arg1, arg2)
  local r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13, r14
  local r15, r16, r30
  r3 = arg1
  r4 = arg2
  
  ::pc_2::
  r5 = nil
  r6 = nil
  r7 = 8868690
  goto pc_46
  ::pc_6::
  goto pc_46
  ::pc_7::
  r9 = 8590203
  r7 = r9
  goto pc_46
  ::pc_10::
  do return end
  ::pc_11::
  goto pc_46
  ::pc_12::
  goto pc_10
  ::pc_13::
  r10 = r5
  r11 = r6
  if r10 < r11 then goto pc_65 end
  
  ::pc_17::
  r9 = false
  goto pc_64
  ::pc_19::
  r8 = r7
  if r8 ~= 2763208 then goto pc_10 end
  goto pc_49
  ::pc_22::
  r9 = true
  goto pc_67
  ::pc_24::
  r11 = 9412091
  r7 = r11
  goto pc_46
  ::pc_27::
  r14 = r3
  r13 = r14.w
  r12 = r13 * 31
  r16 = r3
  r15 = r16.id
  r11 = r12 + r15
  r10 = r11 % 100
  r5 = r10
  r14 = r4
  r13 = r14.w
  r12 = r13 * 31
  r16 = r4
  r15 = r16.id
  r11 = r12 + r15
  r10 = r11 % 100
  r6 = r10
  r10 = 2763208
  r7 = r10
  
  ::pc_46::
  r8 = true
  if not r8 then goto pc_10 end
  goto pc_75
  ::pc_49::
  r9 = r5
  r10 = r6
  if r9 ~= r10 then goto pc_7 end
  goto pc_24
  ::pc_53::
  r11 = r3
  r10 = r11.id
  r13 = r4
  r12 = r13.id
  if r10 < r12 then goto pc_22 end
  
  ::pc_59::
  r9 = false
  goto pc_67
  ::pc_61::
  r8 = r7
  if r8 ~= 9412091 then goto pc_19 end
  goto pc_53
  ::pc_64::
  do return r9 end
  ::pc_65::
  r9 = true
  goto pc_64
  ::pc_67::
  do return r9 end
  ::pc_68::
  goto pc_46
  ::pc_69::
  r8 = r7
  if r8 ~= 8590203 then goto pc_61 end
  goto pc_13
  ::pc_72::
  r9 = 8590203
  r7 = r9
  goto pc_46
  ::pc_75::
  r9 = r7
  if r9 ~= 8868690 then goto pc_69 end
  goto pc_27
  ::pc_78::
  r30 = 722
  error("UNRESOLVED: DECOY_190 at instruction 79")
  do return end
  ::pc_81::
  r30 = 748
  error("UNRESOLVED: DECOY_156 at instruction 82")
  do return end
  ::pc_84::
  r30 = 13
  error("UNRESOLVED: DECOY_140 at instruction 85")
  do return end
  ::pc_87::
  r30 = 358
  error("UNRESOLVED: DECOY_140 at instruction 88")
  do return end
end

-- Recovered prototype 10; reachability and guards UNRESOLVED
prototype_10 = function(arg1)
  local r5, r6, r7, r8, r9, r10, r11, r12, r13, r17, r18, r19
  local r20, r21
  r5 = arg1
  -- Block order follows decoded edges only; reachability and unknown handlers UNRESOLVED.
  ::pc_1::
  r7 = r5
  error("UNRESOLVED: DECOY_191 at instruction 2")
  r21 = r20
  r8 = "[%c%s]+"
  r9 = "_"
  r7 = r7; r6 = r7.gsub; r6 = UNRESOLVED_PACK(r6(r7, r8, r9)) -- UNRESOLVED multiple results
  r6 = UNRESOLVED_UNPACK(r6, 1) -- UNRESOLVED packed results
  r7 = 0
  r9 = nil
  r10 = nil
  r9 = r5
  error("UNRESOLVED: DECOY_135 at instruction 12")
  r17 = 747
  r18 = 747
  r18 = r18 + r17
  r19 = 0
  if r17 > r18 then goto pc_30 end
  ::pc_18::
  
  ::pc_34::
  r18 = r17
  r18 = r18 % r17
  r18 = r18 / r17
  r18 = r17
  r18 = r17
  error("UNRESOLVED: DECOY_150 at instruction 39")
  r18 = r18 - r17
  
  ::pc_30::
  r10 = "%d"
  r9 = r9; r8 = r9.gmatch; r8 = UNRESOLVED_PACK(r8(r9, r10)) -- UNRESOLVED multiple results
  r8, r9, r10 = UNRESOLVED_UNPACK(r8, 3) -- UNRESOLVED packed results
  
  ::pc_19::
  r11 = r8(r9, r10); if r11 ~= nil then r10 = r11 else goto pc_25 end
  ::pc_20::
  
  ::pc_21::
  r13 = r7
  r12 = r13 + 1
  r7 = r12
  goto pc_19
  ::pc_25::
  r8 = r6
  error("UNRESOLVED: DECOY_123 at instruction 26")
  r21 = r20
  r9 = r7
  do return r8, r9 end
  ::pc_42::
end

-- UNRESOLVED entry, call bindings, guard behavior and 209 lifted operations.
