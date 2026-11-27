-- Sandbox cross-check: simulated call shapes only; receiver, handler mapping and equivalence unverified.
-- model pc 4: GetService("Players") observed in simulation
-- model pc 8: GetService("TweenService") observed in simulation
-- model pc 12: GetService("UserInputService") observed in simulation
-- model pc 18: WaitForChild("PlayerGui") observed in simulation
-- model pc 22: Instance.new("ScreenGui") observed in simulation
-- model pc 356: Instance.new("Frame") observed in simulation
-- model object pc 22: ScreenGui.Name = "SkyHub" also observed in simulation; identity unverified
-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.
-- EXF LIFTER REVISION: 12
-- UNRESOLVED: wrapper guards, environment, runtime-dependent behavior and unsupported instructions.
-- This is a reading candidate only. It intentionally stops before executing the lift.
error("UNRESOLVED: runtime guards and environment have not been recovered")

-- INCOMPLETE CONDITIONAL PREFIX; DO NOT EXECUTE.
local function __exf_reconstructed_prefix(environment, resolve_global)
    error("UNRESOLVED: incomplete source prefix; do not execute")
    local environment_value_4 = environment.game
    local method_4 = environment_value_4["GetService"]
    local call_result_4 = method_4(environment_value_4, "Players")
    local environment_value_8 = environment.game
    local method_8 = environment_value_8["GetService"]
    local call_result_8 = method_8(environment_value_8, "TweenService")
    local environment_value_12 = environment.game
    local method_12 = environment_value_12["GetService"]
    local call_result_12 = method_12(environment_value_12, "UserInputService")
    local field_15 = call_result_4["LocalPlayer"]
    local method_18 = field_15["WaitForChild"]
    local call_result_18 = method_18(field_15, "PlayerGui")
    local resolved_global_21 = resolve_global("Instance")
    local global_field_21 = resolved_global_21["new"]
    local call_result_22 = global_field_21("ScreenGui")
    ;(call_result_22)["Name"] = "SkyHub"
    ;(call_result_22)["ResetOnSpawn"] = false
    ;(call_result_22)["IgnoreGuiInset"] = true
    local resolved_global_33 = resolve_global("Enum")
    local global_field_33 = resolved_global_33["ZIndexBehavior"]
    local field_34 = global_field_33["Sibling"]
    local arithmetic_38 = 555 * 555
    local arithmetic_704 = arithmetic_38 - 555
    local arithmetic_706 = 555 * 555
    local arithmetic_707 = arithmetic_706 + 555
    ;(call_result_22)["ZIndexBehavior"] = field_34
    ;(call_result_22)["Parent"] = call_result_18
    local environment_value_138 = environment.Instance
    local field_138 = environment_value_138["new"]
    local call_result_356 = field_138("Frame")
    local resolved_global_360 = resolve_global("UDim2")
    local global_field_360 = resolved_global_360["fromOffset"]
    local call_result_361 = global_field_360(320, 220)
    ;(call_result_356)["Size"] = call_result_361
    local arithmetic_367 = 290 - 290
    local arithmetic_483 = 290 + 290
    local arithmetic_484 = arithmetic_483 + 290
    local unary_124 = -(160)
    local unary_445 = -(110)
    local resolved_global_446 = resolve_global("UDim2")
    local global_field_446 = resolved_global_446["new"]
    local call_result_446 = global_field_446(0.5, unary_124, 0.5, unary_445)
    ;(call_result_356)["Position"] = call_result_446
    -- UNRESOLVED: stopped before entry instruction 450; remaining behavior omitted.
end

-- ORIGINAL PARTIAL LIFT FOLLOWS; UNRESOLVED OPERATIONS ARE NOT NO-OPS.
local UNRESOLVED_ENV = nil
local UNRESOLVED_GETGLOBAL, UNRESOLVED_ERROR, UNRESOLVED_UPVALUES = nil, nil, nil
local UNRESOLVED_PACK, UNRESOLVED_UNPACK, UNRESOLVED_CLOSURE = nil, nil, nil
local UNRESOLVED_INSTRUCTION, UNRESOLVED_EDGE = nil, nil -- symbolic placeholders, not recovered behavior
-- Compact view: opcode operands and possible handler writes omitted; use --detailed for those details.
local prototype_0, prototype_1, prototype_2, prototype_3, prototype_4, prototype_5, prototype_6, prototype_7, prototype_8, prototype_9, prototype_10, prototype_11, prototype_12, prototype_13, prototype_14, prototype_15, prototype_16, prototype_17, prototype_18, prototype_19, prototype_20

-- Recovered prototype 0; reachability and guards UNRESOLVED
prototype_0 = function(...)
  local r4, r5, r6, r7, r8, r9, r10, r11, r12, r13, r14, r15
  local r16, r17, r18, r19, r20, r21, r22, r23, r24, r25, r26, r27
  local r28, r29, r30, r31, r32, r33, r34, r35, r38, r39, r40, r42
  local r43, r44

  ::pc_2::
  r5 = UNRESOLVED_ENV.game -- UNRESOLVED environment lookup
  r6 = "Players"
  r5 = r5; r4 = r5.GetService; r4 = UNRESOLVED_PACK(r4(r5, r6)) -- UNRESOLVED multiple results
  r4 = UNRESOLVED_UNPACK(r4, 1) -- UNRESOLVED packed results
  r6 = UNRESOLVED_ENV.game -- UNRESOLVED environment lookup
  r7 = "TweenService"
  r6 = r6; r5 = r6.GetService; r5 = UNRESOLVED_PACK(r5(r6, r7)) -- UNRESOLVED multiple results
  r5 = UNRESOLVED_UNPACK(r5, 1) -- UNRESOLVED packed results
  r7 = UNRESOLVED_ENV.game -- UNRESOLVED environment lookup
  r8 = "UserInputService"
  r7 = r7; r6 = r7.GetService; r6 = UNRESOLVED_PACK(r6(r7, r8)) -- UNRESOLVED multiple results
  r6 = UNRESOLVED_UNPACK(r6, 1) -- UNRESOLVED packed results
  r8 = r4
  r7 = r8.LocalPlayer
  r9 = r7
  r10 = "PlayerGui"
  r9 = r9; r8 = r9.WaitForChild; r8 = UNRESOLVED_PACK(r8(r9, r10)) -- UNRESOLVED multiple results
  r8 = UNRESOLVED_UNPACK(r8, 1) -- UNRESOLVED packed results
  r10 = "ScreenGui"
  r9 = UNRESOLVED_GETGLOBAL("Instance").new -- UNRESOLVED global resolver
  r9 = UNRESOLVED_PACK(r9(r10)) -- UNRESOLVED multiple results
  r9 = UNRESOLVED_UNPACK(r9, 1) -- UNRESOLVED packed results
  r10 = "SkyHub"
  r11 = r9
  r11.Name = r10
  r10 = false
  r11 = r9
  r11.ResetOnSpawn = r10
  r10 = true
  r11 = r9
  r11.IgnoreGuiInset = r10
  r11 = UNRESOLVED_GETGLOBAL("Enum").ZIndexBehavior -- UNRESOLVED global resolver
  r10 = r11.Sibling
  r13 = r9
  r38 = 555
  r39 = 555
  r39 = r39 * r38
  r40 = 0
  if r39 < r38 then goto pc_42 end
  goto pc_704
  ::pc_42::
  goto pc_132
  goto pc_704
  ::pc_44::
  r40 = r39 .. r38
  r39 = r39 % r38
  r39 = r39 % r38
  r39 = r38 + r39
  r39 = r39 % r38
  goto pc_729
  ::pc_50::
  r17 = "TextButton"
  r16 = UNRESOLVED_GETGLOBAL("Instance").new -- UNRESOLVED global resolver
  r16 = UNRESOLVED_PACK(r16(r17)) -- UNRESOLVED multiple results
  r16 = UNRESOLVED_UNPACK(r16, 1) -- UNRESOLVED packed results
  r17 = "Minimize"
  r18 = r16
  r18.Name = r17
  r18 = 30
  r19 = 30
  r17 = UNRESOLVED_GETGLOBAL("UDim2").fromOffset -- UNRESOLVED global resolver
  r17 = UNRESOLVED_PACK(r17(r18, r19)) -- UNRESOLVED multiple results
  r17 = UNRESOLVED_UNPACK(r17, 1) -- UNRESOLVED packed results
  r19 = r16
  r19.Size = r17
  r18 = 1
  r20 = 66
  r19 = -r20
  r20 = 0
  r21 = 9
  UNRESOLVED_INSTRUCTION(68, 69) -- UNRESOLVED: GCALL at instruction 69
  r17 = UNRESOLVED_UNPACK(r17, 1) -- UNRESOLVED packed results
  r19 = r16
  r19.Position = r17
  r17 = 1
  r18 = r16
  r18.BackgroundTransparency = r17
  r17 = 0
  r18 = r16
  r18.BorderSizePixel = r17
  r17 = "\226\128\148"
  r18 = r16
  r18.Text = r17
  UNRESOLVED_INSTRUCTION(207, 82) -- UNRESOLVED: OPCODE_207 at instruction 82
  r18 = 150
  r19 = 150
  r20 = 150
  r21 = UNRESOLVED_ENV.Color3 -- UNRESOLVED environment lookup
  r38 = 686
  r39 = 686
  r39 = r39 / r38
  r40 = 0
  if r39 > r38 then goto pc_93 end
  goto pc_987
  ::pc_93::
  goto pc_1006
  goto pc_987
  ::pc_95::
  r39 = r38
  r39 = r38
  r39 = r38
  goto pc_164
  ::pc_99::
  r11 = r9
  r12 = r10
  r12.Parent = r11
  r12 = "UIStroke"
  r11 = UNRESOLVED_GETGLOBAL("Instance").new -- UNRESOLVED global resolver
  r11 = UNRESOLVED_PACK(r11(r12)) -- UNRESOLVED multiple results
  r11 = UNRESOLVED_UNPACK(r11, 1) -- UNRESOLVED packed results
  r13 = 255
  UNRESOLVED_INSTRUCTION(211, 107) -- UNRESOLVED: OPCODE_211 at instruction 107
  r43 = r42
  r14 = 255
  r15 = 255
  r16 = UNRESOLVED_ENV.Color3 -- UNRESOLVED environment lookup
  r12 = r16.fromRGB
  r12 = UNRESOLVED_PACK(r12(r13, r14, r15)) -- UNRESOLVED multiple results
  r12 = UNRESOLVED_UNPACK(r12, 1) -- UNRESOLVED packed results
  r38 = 156
  r39 = 156
  r40 = 0
  if r38 ~= 156 then goto pc_120 end
  goto pc_477
  ::pc_120::
  goto pc_690
  goto pc_477
  ::pc_122::
  r12 = 0.5
  r14 = 160
  r13 = -r14
  r38 = 657
  r39 = 657
  r40 = 0
  if r38 == 657 then goto pc_130 end
  goto pc_486
  ::pc_130::
  goto pc_443
  goto pc_486
  ::pc_132::
  r13.ZIndexBehavior = r10
  r10 = r8
  r11 = r9
  r11.Parent = r10
  r11 = "Frame"
  r12 = UNRESOLVED_ENV.Instance -- UNRESOLVED environment lookup
  r10 = r12.new
  r38 = 693
  r39 = 693
  r40 = 0
  if r38 <= 693 then goto pc_144 end
  goto pc_416
  ::pc_144::
  goto pc_356
  goto pc_416
  ::pc_146::
  r39 = r38 + r39
  r39 = r39 * r38
  UNRESOLVED_INSTRUCTION(144, 148) -- UNRESOLVED: OPCODE_144 at instruction 148
  r39 = r38 * r39
  r39 = r39 + r38
  r39 = r39 + r38
  goto pc_495
  ::pc_153::
  r39 = r39 - r38
  r39 = r39 / r38
  r39 = r38 * r39
  r39 = r39 - r38
  goto pc_765
  ::pc_158::
  r39 = r39 - r38
  r39 = r39 % r38
  r39 = r39 % r38
  r39 = r39 - r38
  r39 = r39 + r38
  goto pc_195
  ::pc_164::
  r34.Position = r33
  -- CLOSURE pc 165: child slot 10 -> prototype_20; binding UNRESOLVED
  r34 = UNRESOLVED_CLOSURE(prototype_20) -- UNRESOLVED captured bindings and closure identity
  r35 = UNRESOLVED_ENV.task -- UNRESOLVED environment lookup
  r33 = r35.defer
  UNRESOLVED_INSTRUCTION(180, 168) -- UNRESOLVED: OPCODE_180 at instruction 168
  r43 = r42
  r33(r34)
  do return end
  ::pc_172::
  r11 = UNRESOLVED_PACK(r11(r12, r13, r14)) -- UNRESOLVED multiple results
  r11 = UNRESOLVED_UNPACK(r11, 1) -- UNRESOLVED packed results
  r13 = r10
  r13.BackgroundColor3 = r11
  r11 = 0
  r12 = r10
  r12.BorderSizePixel = r11
  r11 = true
  r12 = r10
  r12.ClipsDescendants = r11
  r38 = 168
  r39 = 168
  r40 = 0
  if r38 < 168 then goto pc_187 end
  goto pc_422
  ::pc_187::
  goto pc_99
  goto pc_422
  ::pc_189::
  r39 = r39 - r38
  r39 = r38 + r39
  UNRESOLVED_INSTRUCTION(200, 191) -- UNRESOLVED: OPCODE_200 at instruction 191
  UNRESOLVED_INSTRUCTION(183, 192) -- UNRESOLVED: OPCODE_183 at instruction 192
  UNRESOLVED_INSTRUCTION(125, 193) -- UNRESOLVED: OPCODE_125 at instruction 193
  goto pc_430
  ::pc_195::
  r13.Transparency = r12
  r12 = r10
  r13 = r11
  r13.Parent = r12
  r13 = "Frame"
  r12 = UNRESOLVED_GETGLOBAL("Instance").new -- UNRESOLVED global resolver
  r12 = UNRESOLVED_PACK(r12(r13)) -- UNRESOLVED multiple results
  r12 = UNRESOLVED_UNPACK(r12, 1) -- UNRESOLVED packed results
  r14 = 1
  r15 = 0
  r16 = 0
  r17 = 48
  UNRESOLVED_INSTRUCTION(68, 207) -- UNRESOLVED: GCALL at instruction 207
  r13 = UNRESOLVED_UNPACK(r13, 1) -- UNRESOLVED packed results
  r15 = r12
  r15.Size = r13
  r14 = 7
  r15 = 7
  r16 = 7
  r13 = UNRESOLVED_GETGLOBAL("Color3").fromRGB -- UNRESOLVED global resolver
  r38 = 828
  r39 = 828
  r40 = 0
  if r38 <= 828 then goto pc_220 end
  goto pc_189
  ::pc_220::
  goto pc_430
  goto pc_189
  ::pc_222::
  r40 = r39 .. r38
  r39 = r39 % r38
  r39 = r38
  UNRESOLVED_INSTRUCTION(145, 225) -- UNRESOLVED: OPCODE_145 at instruction 225
  goto pc_848
  ::pc_227::
  r15.BackgroundColor3 = r13
  UNRESOLVED_INSTRUCTION(136, 228) -- UNRESOLVED: OPCODE_136 at instruction 228
  r43 = r42
  r13 = 0
  r14 = r12
  r14.BorderSizePixel = r13
  r13 = r10
  r14 = r12
  r14.Parent = r13
  UNRESOLVED_INSTRUCTION(153, 236) -- UNRESOLVED: OPCODE_153 at instruction 236
  r14 = "Frame"
  r15 = UNRESOLVED_ENV.Instance -- UNRESOLVED environment lookup
  r13 = r15.new
  r13 = UNRESOLVED_PACK(r13(r14)) -- UNRESOLVED multiple results
  r13 = UNRESOLVED_UNPACK(r13, 1) -- UNRESOLVED packed results
  r15 = 1
  r16 = 0
  r17 = 1
  r19 = 48
  r18 = -r19
  r19 = UNRESOLVED_ENV.UDim2 -- UNRESOLVED environment lookup
  r14 = r19.new; r14 = UNRESOLVED_PACK(r14(r15, r16, r17, r18)) -- UNRESOLVED multiple results
  r14 = UNRESOLVED_UNPACK(r14, 1) -- UNRESOLVED packed results
  r16 = r13
  r16.Size = r14
  r15 = 0
  r16 = 48
  r17 = UNRESOLVED_ENV.UDim2 -- UNRESOLVED environment lookup
  r14 = r17.fromOffset
  r14 = UNRESOLVED_PACK(r14(r15, r16)) -- UNRESOLVED multiple results
  r14 = UNRESOLVED_UNPACK(r14, 1) -- UNRESOLVED packed results
  r16 = r13
  r16.Position = r14
  r15 = 2
  r16 = 2
  r17 = 2
  r18 = UNRESOLVED_ENV.Color3 -- UNRESOLVED environment lookup
  r14 = r18.fromRGB; r14 = UNRESOLVED_PACK(r14(r15, r16, r17)) -- UNRESOLVED multiple results
  r14 = UNRESOLVED_UNPACK(r14, 1) -- UNRESOLVED packed results
  r16 = r13
  r16.BackgroundColor3 = r14
  r14 = 0
  r15 = r13
  r15.BorderSizePixel = r14
  r14 = r10
  r15 = r13
  r15.Parent = r14
  r15 = "TextLabel"
  r14 = UNRESOLVED_GETGLOBAL("Instance").new -- UNRESOLVED global resolver
  r14 = UNRESOLVED_PACK(r14(r15)) -- UNRESOLVED multiple results
  r14 = UNRESOLVED_UNPACK(r14, 1) -- UNRESOLVED packed results
  r15 = "Title"
  r16 = r14
  r16.Name = r15
  r16 = 0
  r17 = 130
  r18 = 0
  r19 = 22
  r20 = UNRESOLVED_ENV.UDim2 -- UNRESOLVED environment lookup
  r15 = r20.new; r15 = UNRESOLVED_PACK(r15(r16, r17, r18, r19)) -- UNRESOLVED multiple results
  r15 = UNRESOLVED_UNPACK(r15, 1) -- UNRESOLVED packed results
  r17 = r14
  r17.Size = r15
  r16 = 10
  r17 = 7
  r18 = UNRESOLVED_ENV.UDim2 -- UNRESOLVED environment lookup
  r15 = r18.fromOffset
  r15 = UNRESOLVED_PACK(r15(r16, r17)) -- UNRESOLVED multiple results
  r15 = UNRESOLVED_UNPACK(r15, 1) -- UNRESOLVED packed results
  r17 = r14
  r17.Position = r15
  r15 = 1
  r16 = r14
  r16.BackgroundTransparency = r15
  r15 = "Sky Hub"
  r16 = r14
  UNRESOLVED_INSTRUCTION(175, 303) -- UNRESOLVED: OPCODE_175 at instruction 303
  r43 = r42
  r16.Text = r15
  r16 = 220
  r17 = 220
  r38 = 742
  r39 = 742
  r40 = 0
  if r38 <= 742 then goto pc_313 end
  goto pc_222
  ::pc_313::
  goto pc_848
  goto pc_222
  ::pc_315::
  r40 = r39 .. r38
  r40 = r39 .. r38
  UNRESOLVED_INSTRUCTION(131, 317) -- UNRESOLVED: OPCODE_131 at instruction 317
  UNRESOLVED_INSTRUCTION(178, 318) -- UNRESOLVED: OPCODE_178 at instruction 318
  r39 = r39 - r38
  goto pc_1008
  ::pc_321::
  r20 = -r21
  r38 = 911
  r39 = 911
  r40 = 0
  if r38 == 911 then goto pc_327 end
  goto pc_1005
  ::pc_327::
  goto pc_344
  goto pc_1005
  ::pc_329::
  r20 = 30
  r18 = UNRESOLVED_GETGLOBAL("UDim2").fromOffset -- UNRESOLVED global resolver
  r18 = UNRESOLVED_PACK(r18(r19, r20)) -- UNRESOLVED multiple results
  r18 = UNRESOLVED_UNPACK(r18, 1) -- UNRESOLVED packed results
  r20 = r17
  r20.Size = r18
  r19 = 1
  r21 = 34
  r38 = 243
  r39 = 243
  r40 = 0
  if r38 ~= 243 then goto pc_342 end
  goto pc_950
  ::pc_342::
  goto pc_321
  goto pc_950
  ::pc_344::
  r21 = 0
  r22 = 9
  UNRESOLVED_INSTRUCTION(68, 346) -- UNRESOLVED: GCALL at instruction 346
  r18 = UNRESOLVED_UNPACK(r18, 1) -- UNRESOLVED packed results
  r38 = 629
  r39 = 629
  r39 = r39 % r38
  r40 = 0
  if r40 == r39 then goto pc_354 end
  goto pc_153
  ::pc_354::
  goto pc_765
  goto pc_153
  ::pc_356::
  r10 = UNRESOLVED_PACK(r10(r11)) -- UNRESOLVED multiple results
  r10 = UNRESOLVED_UNPACK(r10, 1) -- UNRESOLVED packed results
  r12 = 320
  r13 = 220
  r11 = UNRESOLVED_GETGLOBAL("UDim2").fromOffset -- UNRESOLVED global resolver
  r11 = UNRESOLVED_PACK(r11(r12, r13)) -- UNRESOLVED multiple results
  r11 = UNRESOLVED_UNPACK(r11, 1) -- UNRESOLVED packed results
  r13 = r10
  r13.Size = r11
  r38 = 290
  r39 = 290
  r39 = r39 - r38
  r40 = 0
  if r39 == r38 then goto pc_371 end
  goto pc_481
  ::pc_371::
  goto pc_122
  goto pc_481
  ::pc_373::
  r16 = r14
  r16.Parent = r15
  UNRESOLVED_INSTRUCTION(195, 375) -- UNRESOLVED: OPCODE_195 at instruction 375
  r43 = r42
  r16 = "TextLabel"
  r17 = UNRESOLVED_ENV.Instance -- UNRESOLVED environment lookup
  r15 = r17.new
  UNRESOLVED_INSTRUCTION(170, 380) -- UNRESOLVED: OPCODE_170 at instruction 380
  r43 = r42
  r15 = UNRESOLVED_PACK(r15(r16)) -- UNRESOLVED multiple results
  r15 = UNRESOLVED_UNPACK(r15, 1) -- UNRESOLVED packed results
  UNRESOLVED_INSTRUCTION(129, 384) -- UNRESOLVED: OPCODE_129 at instruction 384
  r43 = r42
  r16 = "Status"
  r17 = r15
  r17.Name = r16
  r17 = 0
  r18 = 130
  r19 = 0
  r38 = 623
  r39 = 623
  r39 = r39 % r38
  r40 = 0
  if r40 == r39 then goto pc_398 end
  goto pc_755
  ::pc_398::
  goto pc_709
  goto pc_755
  ::pc_400::
  r18 = r14
  r18.TextXAlignment = r15
  r15 = 1
  r16 = r14
  r16.TextTransparency = r15
  r15 = 3
  r16 = r14
  r16.ZIndex = r15
  r15 = r12
  r38 = 334
  r39 = 334
  r40 = true
  if r40 then goto pc_414 end
  goto pc_996
  ::pc_414::
  goto pc_373
  goto pc_996
  ::pc_416::
  r39 = r38
  UNRESOLVED_INSTRUCTION(193, 417) -- UNRESOLVED: OPCODE_193 at instruction 417
  r43 = r42
  r40 = r39 .. r38
  r39 = r39 % r38
  goto pc_356
  ::pc_422::
  UNRESOLVED_INSTRUCTION(194, 422) -- UNRESOLVED: OPCODE_194 at instruction 422
  r39 = r39 / r38
  r39 = r39 + r38
  r39 = r39 - r38
  r39 = r39 - r38
  UNRESOLVED_INSTRUCTION(180, 427) -- UNRESOLVED: OPCODE_180 at instruction 427
  r39 = r39 - r38
  goto pc_99
  ::pc_430::
  r13 = UNRESOLVED_PACK(r13(r14, r15, r16)) -- UNRESOLVED multiple results
  r13 = UNRESOLVED_UNPACK(r13, 1) -- UNRESOLVED packed results
  UNRESOLVED_INSTRUCTION(115, 432) -- UNRESOLVED: OPCODE_115 at instruction 432
  r43 = r42
  r15 = r12
  r38 = 261
  r39 = 261
  r39 = r39 % r38
  r40 = 0
  if r39 == r40 then goto pc_441 end
  goto pc_685
  ::pc_441::
  goto pc_1007
  goto pc_685
  ::pc_443::
  r14 = 0.5
  r16 = 110
  r15 = -r16
  UNRESOLVED_INSTRUCTION(68, 446) -- UNRESOLVED: GCALL at instruction 446
  r11 = UNRESOLVED_UNPACK(r11, 1) -- UNRESOLVED packed results
  r13 = r10
  r13.Position = r11
  UNRESOLVED_INSTRUCTION(164, 450) -- UNRESOLVED: OPCODE_164 at instruction 450
  r43 = r42
  r12 = 2
  r13 = 2
  r14 = 2
  r15 = UNRESOLVED_ENV.Color3 -- UNRESOLVED environment lookup
  r11 = r15.fromRGB
  r38 = 579
  r39 = 579
  r39 = r39 % r38
  r40 = 0
  if r39 == r40 then goto pc_463 end
  goto pc_959
  ::pc_463::
  goto pc_172
  goto pc_959
  ::pc_465::
  r39 = r39 / r38
  r39 = r38 + r39
  r39 = r39 - r38
  goto pc_616
  ::pc_469::
  r39 = r38
  r39 = r38 + r39
  r40 = r39 .. r38
  r40 = r39 .. r38
  UNRESOLVED_INSTRUCTION(202, 473) -- UNRESOLVED: OPCODE_202 at instruction 473
  UNRESOLVED_INSTRUCTION(153, 474) -- UNRESOLVED: OPCODE_153 at instruction 474
  UNRESOLVED_INSTRUCTION(136, 475) -- UNRESOLVED: OPCODE_136 at instruction 475
  goto pc_344
  ::pc_477::
  r39 = r39 - r38
  r39 = r38 + r39
  r39 = r38
  goto pc_690
  ::pc_481::
  r39 = r38
  r39 = r38
  r39 = r39 + r38
  r39 = r39 + r38
  goto pc_122
  ::pc_486::
  r40 = r39 .. r38
  r39 = r39 / r38
  r39 = r39 + r38
  r40 = r39 .. r38
  r40 = r39 .. r38
  r39 = r39 % r38
  r39 = r39 - r38
  r39 = r38
  goto pc_443
  ::pc_495::
  r23 = r21
  r23.Scale = r22
  r22 = r10
  r23 = r21
  r23.Parent = r22
  r23 = "UIScale"
  r22 = UNRESOLVED_GETGLOBAL("Instance").new -- UNRESOLVED global resolver
  r22 = UNRESOLVED_PACK(r22(r23)) -- UNRESOLVED multiple results
  r22 = UNRESOLVED_UNPACK(r22, 1) -- UNRESOLVED packed results
  r23 = 1
  r24 = r22
  r24.Scale = r23
  r23 = r18
  r24 = r22
  r24.Parent = r23
  r24 = r10
  r23 = r24.Position
  r24 = "Open"
  -- CLOSURE pc 513: child slot 1 -> prototype_1; binding UNRESOLVED
  r25 = UNRESOLVED_CLOSURE(prototype_1) -- UNRESOLVED captured bindings and closure identity
  -- CLOSURE pc 514: child slot 2 -> prototype_2; binding UNRESOLVED
  r26 = UNRESOLVED_CLOSURE(prototype_2) -- UNRESOLVED captured bindings and closure identity
  -- CLOSURE pc 515: child slot 3 -> prototype_5; binding UNRESOLVED
  r27 = UNRESOLVED_CLOSURE(prototype_5) -- UNRESOLVED captured bindings and closure identity
  r28 = r27
  r29 = r10
  r30 = r12
  r28(r29, r30)
  r28 = false
  r29 = false
  r30 = nil
  r31 = nil
  r32 = nil
  r34 = r18
  r34 = r34.InputBegan
  -- CLOSURE pc 527: child slot 4 -> prototype_9; binding UNRESOLVED
  r35 = UNRESOLVED_CLOSURE(prototype_9) -- UNRESOLVED captured bindings and closure identity
  r34 = r34; r33 = r34.Connect; r33(r34, r35)
  r34 = r18
  UNRESOLVED_INSTRUCTION(193, 530) -- UNRESOLVED: OPCODE_193 at instruction 530
  r34 = r34.InputChanged
  -- CLOSURE pc 532: child slot 5 -> prototype_10; binding UNRESOLVED
  r35 = UNRESOLVED_CLOSURE(prototype_10) -- UNRESOLVED captured bindings and closure identity
  r38 = 737
  UNRESOLVED_INSTRUCTION(155, 534) -- UNRESOLVED: OPCODE_155 at instruction 534
  r39 = 737
  r40 = true
  if not r40 then goto pc_539 end
  goto pc_44
  ::pc_539::
  goto pc_729
  goto pc_44
  ::pc_541::
  r19 = UNRESOLVED_UNPACK(r19, 1) -- UNRESOLVED packed results
  r21 = r18
  r21.BackgroundColor3 = r19
  r19 = 0
  r20 = r18
  r20.BorderSizePixel = r19
  r19 = "rbxassetid://135835461212398"
  r20 = r18
  r20.Image = r19
  r20 = UNRESOLVED_GETGLOBAL("Enum").ScaleType -- UNRESOLVED global resolver
  r19 = r20.Fit
  r22 = r18
  r22.ScaleType = r19
  r19 = false
  r20 = r18
  r20.AutoButtonColor = r19
  r19 = false
  r20 = r18
  r20.Visible = r19
  r19 = true
  r20 = r18
  r20.Active = r19
  r19 = r9
  r20 = r18
  r20.Parent = r19
  r20 = "UICorner"
  r21 = UNRESOLVED_ENV.Instance -- UNRESOLVED environment lookup
  r19 = r21.new; r19 = UNRESOLVED_PACK(r19(r20)) -- UNRESOLVED multiple results
  r19 = UNRESOLVED_UNPACK(r19, 1) -- UNRESOLVED packed results
  r21 = 0
  r22 = 11
  r20 = UNRESOLVED_GETGLOBAL("UDim").new -- UNRESOLVED global resolver
  r20 = UNRESOLVED_PACK(r20(r21, r22)) -- UNRESOLVED multiple results
  r20 = UNRESOLVED_UNPACK(r20, 1) -- UNRESOLVED packed results
  r22 = r19
  r22.CornerRadius = r20
  r20 = r18
  r21 = r19
  r21.Parent = r20
  r21 = "UIStroke"
  r20 = UNRESOLVED_GETGLOBAL("Instance").new -- UNRESOLVED global resolver
  r20 = UNRESOLVED_PACK(r20(r21)) -- UNRESOLVED multiple results
  r20 = UNRESOLVED_UNPACK(r20, 1) -- UNRESOLVED packed results
  r22 = 255
  r23 = 255
  r24 = 255
  r21 = UNRESOLVED_GETGLOBAL("Color3").fromRGB -- UNRESOLVED global resolver
  r21 = UNRESOLVED_PACK(r21(r22, r23, r24)) -- UNRESOLVED multiple results
  r21 = UNRESOLVED_UNPACK(r21, 1) -- UNRESOLVED packed results
  r23 = r20
  r23.Color = r21
  r21 = 1
  r22 = r20
  UNRESOLVED_INSTRUCTION(213, 594) -- UNRESOLVED: OPCODE_213 at instruction 594
  r22.Thickness = r21
  r21 = 0.35
  r22 = r20
  r22.Transparency = r21
  r21 = r18
  r22 = r20
  r38 = 564
  r39 = 564
  r40 = 0
  if r38 <= 564 then goto pc_606 end
  goto pc_891
  ::pc_606::
  goto pc_871
  goto pc_891
  ::pc_608::
  r39 = r39 + r38
  r39 = r39 / r38
  r39 = r39 * r38
  r39 = r38
  r39 = r38
  r39 = r38
  r40 = r39 .. r38
  goto pc_329
  ::pc_616::
  r18 = 27
  r16 = UNRESOLVED_GETGLOBAL("UDim2").fromOffset -- UNRESOLVED global resolver
  r16 = UNRESOLVED_PACK(r16(r17, r18)) -- UNRESOLVED multiple results
  r16 = UNRESOLVED_UNPACK(r16, 1) -- UNRESOLVED packed results
  r18 = r15
  r18.Position = r16
  r16 = 1
  r17 = r15
  r17.BackgroundTransparency = r16
  r38 = 181
  r39 = 181
  r39 = -r39
  r40 = 0
  if r39 < r38 then goto pc_631 end
  goto pc_315
  ::pc_631::
  goto pc_1008
  goto pc_315
  ::pc_633::
  r40 = r39 .. r38
  r40 = r39 .. r38
  UNRESOLVED_INSTRUCTION(165, 635) -- UNRESOLVED: OPCODE_165 at instruction 635
  r39 = r38 * r39
  r39 = r38 + r39
  r39 = r39 / r38
  r39 = r39 - r38
  UNRESOLVED_INSTRUCTION(206, 640) -- UNRESOLVED: OPCODE_206 at instruction 640
  r43 = r42
  goto pc_813
  ::pc_643::
  r39 = r39 - r38
  r40 = r39 .. r38
  r39 = r38
  r39 = r39 + r38
  r39 = r39 + r38
  goto pc_50
  ::pc_649::
  r17 = r21.fromRGB; r17 = UNRESOLVED_PACK(r17(r18, r19, r20)) -- UNRESOLVED multiple results
  r17 = UNRESOLVED_UNPACK(r17, 1) -- UNRESOLVED packed results
  r19 = r16
  r19.TextColor3 = r17
  r17 = 17
  r18 = r16
  r18.TextSize = r17
  r19 = UNRESOLVED_ENV.Enum -- UNRESOLVED environment lookup
  UNRESOLVED_INSTRUCTION(128, 657) -- UNRESOLVED: OPCODE_128 at instruction 657
  r17 = r19.Font.GothamMedium
  r20 = r16
  r20.Font = r17
  r17 = false
  r18 = r16
  r18.AutoButtonColor = r17
  r17 = 1
  r18 = r16
  r18.TextTransparency = r17
  r17 = r12
  r18 = r16
  r18.Parent = r17
  r18 = "TextButton"
  r17 = UNRESOLVED_GETGLOBAL("Instance").new -- UNRESOLVED global resolver
  r17 = UNRESOLVED_PACK(r17(r18)) -- UNRESOLVED multiple results
  r17 = UNRESOLVED_UNPACK(r17, 1) -- UNRESOLVED packed results
  r18 = "Close"
  r19 = r17
  r19.Name = r18
  r19 = 30
  r38 = 897
  r39 = 897
  r40 = 0
  if r38 <= 897 then goto pc_683 end
  goto pc_608
  ::pc_683::
  goto pc_329
  goto pc_608
  ::pc_685::
  r39 = r38
  r39 = r39 * r38
  r39 = r38 * r39
  r39 = r39 % r38
  goto pc_1007
  ::pc_690::
  r14 = r11
  r14.Color = r12
  r12 = 1
  r13 = r11
  r13.Thickness = r12
  r12 = 0.35
  r13 = r11
  r38 = 865
  r39 = 865
  r40 = true
  if not r40 then goto pc_702 end
  goto pc_158
  ::pc_702::
  goto pc_195
  goto pc_158
  ::pc_704::
  r39 = r39 - r38
  r39 = r38
  r39 = r39 * r38
  r39 = r39 + r38
  goto pc_132
  ::pc_709::
  r20 = 15
  UNRESOLVED_INSTRUCTION(68, 710) -- UNRESOLVED: GCALL at instruction 710
  r16 = UNRESOLVED_UNPACK(r16, 1) -- UNRESOLVED packed results
  UNRESOLVED_INSTRUCTION(120, 712) -- UNRESOLVED: OPCODE_120 at instruction 712
  r43 = r42
  r18 = r15
  UNRESOLVED_INSTRUCTION(177, 715) -- UNRESOLVED: OPCODE_177 at instruction 715
  r43 = r42
  r18.Size = r16
  r17 = 11
  r38 = 680
  UNRESOLVED_INSTRUCTION(168, 720) -- UNRESOLVED: OPCODE_168 at instruction 720
  r43 = r42
  r39 = 680
  r39 = r39 % r38
  r40 = 0
  if r40 == r39 then goto pc_727 end
  goto pc_465
  ::pc_727::
  goto pc_616
  goto pc_465
  ::pc_729::
  r34 = r34; r33 = r34.Connect; r33(r34, r35)
  r34 = r6
  r34 = r34.InputChanged
  -- CLOSURE pc 732: child slot 6 -> prototype_11; binding UNRESOLVED
  r35 = UNRESOLVED_CLOSURE(prototype_11) -- UNRESOLVED captured bindings and closure identity
  r34 = r34; r33 = r34.Connect; r33(r34, r35)
  r34 = r6
  r34 = r34.InputEnded
  -- CLOSURE pc 736: child slot 7 -> prototype_12; binding UNRESOLVED
  r35 = UNRESOLVED_CLOSURE(prototype_12) -- UNRESOLVED captured bindings and closure identity
  r34 = r34; r33 = r34.Connect; r33(r34, r35)
  r34 = r16
  r34 = r34.Activated
  -- CLOSURE pc 740: child slot 8 -> prototype_15; binding UNRESOLVED
  r35 = UNRESOLVED_CLOSURE(prototype_15) -- UNRESOLVED captured bindings and closure identity
  r34 = r34; r33 = r34.Connect; r33(r34, r35)
  r34 = r17
  r34 = r34.Activated
  -- CLOSURE pc 744: child slot 9 -> prototype_18; binding UNRESOLVED
  r35 = UNRESOLVED_CLOSURE(prototype_18) -- UNRESOLVED captured bindings and closure identity
  r34 = r34; r33 = r34.Connect; r33(r34, r35)
  r38 = 334
  r39 = 334
  r39 = r39 % r38
  r40 = 0
  UNRESOLVED_INSTRUCTION(133, 750) -- UNRESOLVED: OPCODE_133 at instruction 750
  if r40 == r39 then goto pc_753 end
  goto pc_885
  ::pc_753::
  goto pc_965
  goto pc_885
  ::pc_755::
  UNRESOLVED_INSTRUCTION(180, 755) -- UNRESOLVED: OPCODE_180 at instruction 755
  UNRESOLVED_INSTRUCTION(210, 756) -- UNRESOLVED: OPCODE_210 at instruction 756
  r39 = r38 * r39
  r40 = r39 .. r38
  r39 = r38
  UNRESOLVED_INSTRUCTION(182, 760) -- UNRESOLVED: OPCODE_182 at instruction 760
  r39 = r38
  r39 = r38
  UNRESOLVED_INSTRUCTION(170, 763) -- UNRESOLVED: OPCODE_170 at instruction 763
  goto pc_709
  ::pc_765::
  r20 = r17
  r20.Position = r18
  r18 = 1
  r19 = r17
  r19.BackgroundTransparency = r18
  r18 = 0
  r19 = r17
  r19.BorderSizePixel = r18
  r18 = "\195\151"
  r19 = r17
  r19.Text = r18
  r19 = 150
  r20 = 150
  r21 = 150
  r18 = UNRESOLVED_GETGLOBAL("Color3").fromRGB -- UNRESOLVED global resolver
  r18 = UNRESOLVED_PACK(r18(r19, r20, r21)) -- UNRESOLVED multiple results
  r18 = UNRESOLVED_UNPACK(r18, 1) -- UNRESOLVED packed results
  r20 = r17
  r20.TextColor3 = r18
  r18 = 20
  r19 = r17
  r19.TextSize = r18
  r19 = UNRESOLVED_GETGLOBAL("Enum").Font -- UNRESOLVED global resolver
  r18 = r19.Gotham
  r21 = r17
  r21.Font = r18
  r18 = false
  r19 = r17
  r19.AutoButtonColor = r18
  r18 = 1
  r19 = r17
  r19.TextTransparency = r18
  r18 = r12
  r19 = r17
  r19.Parent = r18
  r19 = "ImageButton"
  r20 = UNRESOLVED_ENV.Instance -- UNRESOLVED environment lookup
  r18 = r20.new; r18 = UNRESOLVED_PACK(r18(r19)) -- UNRESOLVED multiple results
  r38 = 777
  r39 = 777
  r39 = -r39
  r40 = 0
  UNRESOLVED_INSTRUCTION(176, 807) -- UNRESOLVED: OPCODE_176 at instruction 807
  r43 = r42
  if r39 < r38 then goto pc_811 end
  goto pc_633
  ::pc_811::
  goto pc_813
  goto pc_633
  ::pc_813::
  r18 = UNRESOLVED_UNPACK(r18, 1) -- UNRESOLVED packed results
  r19 = "FloatingIcon"
  r20 = r18
  r20.Name = r19
  r20 = 52
  r21 = 52
  r19 = UNRESOLVED_GETGLOBAL("UDim2").fromOffset -- UNRESOLVED global resolver
  UNRESOLVED_INSTRUCTION(171, 820) -- UNRESOLVED: OPCODE_171 at instruction 820
  r19 = UNRESOLVED_PACK(r19(r20, r21)) -- UNRESOLVED multiple results
  r19 = UNRESOLVED_UNPACK(r19, 1) -- UNRESOLVED packed results
  r21 = r18
  r21.Size = r19
  r20 = 0
  r21 = 20
  r22 = 0.5
  r24 = 26
  r23 = -r24
  r24 = UNRESOLVED_ENV.UDim2 -- UNRESOLVED environment lookup
  r19 = r24.new
  r19 = UNRESOLVED_PACK(r19(r20, r21, r22, r23)) -- UNRESOLVED multiple results
  r19 = UNRESOLVED_UNPACK(r19, 1) -- UNRESOLVED packed results
  r21 = r18
  r21.Position = r19
  r20 = 5
  r21 = 5
  r22 = 5
  r19 = UNRESOLVED_GETGLOBAL("Color3").fromRGB -- UNRESOLVED global resolver
  r19 = UNRESOLVED_PACK(r19(r20, r21, r22)) -- UNRESOLVED multiple results
  r38 = 400
  r39 = 400
  r40 = 0
  if r38 == 400 then goto pc_846 end
  goto pc_942
  ::pc_846::
  goto pc_541
  goto pc_942
  ::pc_848::
  r18 = 220
  r15 = UNRESOLVED_GETGLOBAL("Color3").fromRGB -- UNRESOLVED global resolver
  r15 = UNRESOLVED_PACK(r15(r16, r17, r18)) -- UNRESOLVED multiple results
  r15 = UNRESOLVED_UNPACK(r15, 1) -- UNRESOLVED packed results
  r17 = r14
  r17.TextColor3 = r15
  r15 = 15
  r16 = r14
  r16.TextSize = r15
  r16 = UNRESOLVED_GETGLOBAL("Enum").Font -- UNRESOLVED global resolver
  r15 = r16.GothamMedium
  r18 = r14
  r18.Font = r15
  r17 = UNRESOLVED_ENV.Enum -- UNRESOLVED environment lookup
  r16 = r17.TextXAlignment
  r15 = r16.Left
  r38 = 640
  r39 = 640
  r40 = true
  if r40 then goto pc_869 end
  goto pc_978
  ::pc_869::
  goto pc_1004
  goto pc_978
  ::pc_871::
  r22.Parent = r21
  r22 = "UIScale"
  r23 = UNRESOLVED_ENV.Instance -- UNRESOLVED environment lookup
  r21 = r23.new
  r21 = UNRESOLVED_PACK(r21(r22)) -- UNRESOLVED multiple results
  r21 = UNRESOLVED_UNPACK(r21, 1) -- UNRESOLVED packed results
  r22 = 1
  r38 = 489
  r39 = 489
  r40 = 0
  if r38 ~= 489 then goto pc_883 end
  goto pc_146
  ::pc_883::
  goto pc_495
  goto pc_146
  ::pc_885::
  r39 = r38
  r39 = r39 / r38
  UNRESOLVED_INSTRUCTION(180, 887) -- UNRESOLVED: OPCODE_180 at instruction 887
  r39 = r39 % r38
  r39 = r39 % r38
  goto pc_965
  ::pc_891::
  r39 = r38 * r39
  UNRESOLVED_INSTRUCTION(127, 892) -- UNRESOLVED: OPCODE_127 at instruction 892
  r39 = r38 * r39
  r39 = r39 / r38
  r39 = r38 + r39
  r40 = r39 .. r38
  r39 = r38
  r40 = r39 .. r38
  goto pc_871
  ::pc_900::
  r16 = "Ready"
  r17 = r15
  r17.Text = r16
  r17 = 70
  r18 = 70
  r19 = 70
  r20 = UNRESOLVED_ENV.Color3 -- UNRESOLVED environment lookup
  r16 = r20.fromRGB
  r16 = UNRESOLVED_PACK(r16(r17, r18, r19)) -- UNRESOLVED multiple results
  r16 = UNRESOLVED_UNPACK(r16, 1) -- UNRESOLVED packed results
  r18 = r15
  r18.TextColor3 = r16
  r16 = 9
  r17 = r15
  r17.TextSize = r16
  r17 = UNRESOLVED_GETGLOBAL("Enum").Font -- UNRESOLVED global resolver
  r16 = r17.Gotham
  UNRESOLVED_INSTRUCTION(145, 917) -- UNRESOLVED: OPCODE_145 at instruction 917
  r43 = r42
  r19 = r15
  r19.Font = r16
  r18 = UNRESOLVED_ENV.Enum -- UNRESOLVED environment lookup
  r17 = r18.TextXAlignment
  r16 = r17.Left
  r19 = r15
  r19.TextXAlignment = r16
  r16 = 1
  r17 = r15
  r17.TextTransparency = r16
  r16 = 3
  r17 = r15
  r17.ZIndex = r16
  r16 = r12
  r17 = r15
  r17.Parent = r16
  r38 = 454
  r39 = 454
  r40 = 0
  if r38 ~= 454 then goto pc_940 end
  goto pc_643
  ::pc_940::
  goto pc_50
  goto pc_643
  ::pc_942::
  r39 = r38 + r39
  r39 = r38
  r39 = r39 - r38
  r39 = r39 - r38
  r39 = r38 * r39
  UNRESOLVED_INSTRUCTION(206, 947) -- UNRESOLVED: OPCODE_206 at instruction 947
  UNRESOLVED_INSTRUCTION(186, 948) -- UNRESOLVED: OPCODE_186 at instruction 948
  goto pc_541
  ::pc_950::
  r39 = r38 + r39
  r39 = r39 % r38
  r39 = r38 + r39
  UNRESOLVED_INSTRUCTION(119, 953) -- UNRESOLVED: OPCODE_119 at instruction 953
  r39 = r39 / r38
  r39 = r39 - r38
  r39 = r39 % r38
  r39 = r39 + r38
  goto pc_321
  ::pc_959::
  r39 = r39 - r38
  r39 = r38
  r39 = r38
  r39 = r39 % r38
  r39 = r39 / r38
  goto pc_172
  ::pc_965::
  r33 = 0.96
  r34 = r21
  r34.Scale = r33
  r33 = r23
  r34 = r10
  r38 = 950
  r39 = 950
  r39 = r39 % r38
  r40 = 0
  if r40 == r39 then goto pc_976 end
  goto pc_95
  ::pc_976::
  goto pc_164
  goto pc_95
  ::pc_978::
  r39 = r39 + r38
  r39 = r39 * r38
  r39 = r38
  r39 = r39 - r38
  r39 = r38 * r39
  r39 = r39 * r38
  r40 = r39 .. r38
  r39 = r38 * r39
  goto pc_1004
  ::pc_987::
  UNRESOLVED_INSTRUCTION(186, 987) -- UNRESOLVED: OPCODE_186 at instruction 987
  r39 = r38 + r39
  r39 = r38
  r40 = r39 .. r38
  r39 = r38 + r39
  r39 = r39 % r38
  r39 = r38
  UNRESOLVED_INSTRUCTION(185, 994) -- UNRESOLVED: OPCODE_185 at instruction 994
  goto pc_1006
  ::pc_996::
  UNRESOLVED_INSTRUCTION(212, 996) -- UNRESOLVED: OPCODE_212 at instruction 996
  r39 = r39 / r38
  r39 = r39 + r38
  r39 = r39 * r38
  r40 = r39 .. r38
  r40 = r39 .. r38
  r39 = r39 % r38
  goto pc_373
  ::pc_1004::
  goto pc_400
  ::pc_1005::
  goto pc_469
  ::pc_1006::
  goto pc_649
  ::pc_1007::
  goto pc_227
  ::pc_1008::
  goto pc_900
  ::pc_1009::
  r44 = 704
  UNRESOLVED_INSTRUCTION(128, 1010) -- UNRESOLVED: OPCODE_128 at instruction 1010
  do return end
  ::pc_1012::
  r44 = 419
  UNRESOLVED_INSTRUCTION(206, 1013) -- UNRESOLVED: OPCODE_206 at instruction 1013
  do return end
  ::pc_1015::
  r44 = 687
  UNRESOLVED_INSTRUCTION(199, 1016) -- UNRESOLVED: OPCODE_199 at instruction 1016
  do return end
  ::pc_1018::
  r44 = 840
  UNRESOLVED_INSTRUCTION(131, 1019) -- UNRESOLVED: OPCODE_131 at instruction 1019
  do return end
  ::pc_1021::
  r44 = 909
  UNRESOLVED_INSTRUCTION(153, 1022) -- UNRESOLVED: OPCODE_153 at instruction 1022
  do return end
  ::pc_1024::
  r44 = 687
  UNRESOLVED_INSTRUCTION(134, 1025) -- UNRESOLVED: OPCODE_134 at instruction 1025
  do return end
  ::pc_1027::
  r44 = 82
  UNRESOLVED_INSTRUCTION(164, 1028) -- UNRESOLVED: OPCODE_164 at instruction 1028
  do return end
end

-- Recovered prototype 1; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 5; binding/lifetime UNRESOLVED
prototype_1 = function(arg1, arg2, arg3)
  local r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13, r14
  r3 = arg1
  r4 = arg2
  r5 = arg3
  r7 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r8 = r3
  r10 = r5
  r13 = UNRESOLVED_ENV.Enum -- UNRESOLVED environment lookup
  r11 = r13.EasingStyle.Quart
  r14 = UNRESOLVED_GETGLOBAL("Enum").EasingDirection -- UNRESOLVED global resolver
  r12 = r14.Out
  r9 = UNRESOLVED_GETGLOBAL("TweenInfo").new -- UNRESOLVED global resolver
  r9 = r9(r10, r11, r12)
  r10 = r4
  r7 = r7; r6 = r7.Create; r6 = r6(r7, r8, r9, r10) -- reconstructed fixed results
  r8 = r6
  r8 = r8; r7 = r8.Play; r7(r8)
  r7 = r6
  do return r7 end
end

-- Recovered prototype 2; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 14; binding/lifetime UNRESOLVED
-- Upvalue 2: parent register 15; binding/lifetime UNRESOLVED
-- Upvalue 3: parent register 16; binding/lifetime UNRESOLVED
-- Upvalue 4: parent register 17; binding/lifetime UNRESOLVED
-- Upvalue 5: parent register 25; binding/lifetime UNRESOLVED
prototype_2 = function()
  local r4, r5, r6, r7, r8, r9, r10, r11, r14, r15, r16, r19
  local r20
  r14 = 655
  r15 = 655
  r15 = r15 % r14
  r16 = 0
  if r16 == r15 then goto pc_32 end
  goto pc_76
  ::pc_7::
  r15 = r15 + r14
  r15 = r15 - r14
  r15 = r15 * r14
  r15 = r15 / r14
  r15 = r14 + r15

  ::pc_13::
  r11 = UNRESOLVED_ENV.UDim2 -- UNRESOLVED environment lookup
  r8 = r11.fromOffset; r8 = r8(r9, r10)
  UNRESOLVED_INSTRUCTION(157, 15) -- UNRESOLVED: OPCODE_157 at instruction 15
  r20 = r19
  r6.Position = r8
  UNRESOLVED_INSTRUCTION(140, 18) -- UNRESOLVED: OPCODE_140 at instruction 18
  r7 = 0.28
  r4(r5, r6, r7)
  r5 = 0.035
  -- CLOSURE pc 22: child slot 1 -> prototype_3; binding UNRESOLVED
  r6 = UNRESOLVED_CLOSURE(prototype_3) -- UNRESOLVED captured bindings and closure identity
  r7 = UNRESOLVED_ENV.task -- UNRESOLVED environment lookup
  r4 = r7.delay
  r4(r5, r6)
  r5 = 0.07
  -- CLOSURE pc 27: child slot 2 -> prototype_4; binding UNRESOLVED
  r6 = UNRESOLVED_CLOSURE(prototype_4) -- UNRESOLVED captured bindings and closure identity
  r7 = UNRESOLVED_ENV.task -- UNRESOLVED environment lookup
  r4 = r7.delay
  r4(r5, r6)
  do return end
  ::pc_32::
  r5 = 7
  r6 = 7
  r7 = UNRESOLVED_ENV.UDim2 -- UNRESOLVED environment lookup
  r4 = r7.fromOffset; r4 = UNRESOLVED_PACK(r4(r5, r6)) -- UNRESOLVED multiple results
  r4 = UNRESOLVED_UNPACK(r4, 1) -- UNRESOLVED packed results
  r6 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r6.Position = r4
  r5 = 8
  r6 = 27
  r4 = UNRESOLVED_GETGLOBAL("UDim2").fromOffset -- UNRESOLVED global resolver
  r4 = UNRESOLVED_PACK(r4(r5, r6)) -- UNRESOLVED multiple results
  r4 = UNRESOLVED_UNPACK(r4, 1) -- UNRESOLVED packed results
  r6 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r6.Position = r4
  UNRESOLVED_INSTRUCTION(154, 46) -- UNRESOLVED: OPCODE_154 at instruction 46
  r5 = 1
  r7 = 66
  UNRESOLVED_INSTRUCTION(181, 49) -- UNRESOLVED: OPCODE_181 at instruction 49
  r6 = -r7
  r7 = 0
  r8 = 12
  r9 = UNRESOLVED_ENV.UDim2 -- UNRESOLVED environment lookup
  UNRESOLVED_INSTRUCTION(191, 54) -- UNRESOLVED: OPCODE_191 at instruction 54
  r4 = r9.new; r4 = UNRESOLVED_PACK(r4(r5, r6, r7, r8)) -- UNRESOLVED multiple results
  r4 = UNRESOLVED_UNPACK(r4, 1) -- UNRESOLVED packed results
  r6 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r6.Position = r4
  r5 = 1
  r7 = 34
  r6 = -r7
  r14 = 50
  r15 = 50
  UNRESOLVED_INSTRUCTION(188, 64) -- UNRESOLVED: OPCODE_188 at instruction 64
  r20 = r19
  r16 = 0
  if r14 <= 50 then goto pc_80 end

  ::pc_69::
  UNRESOLVED_INSTRUCTION(167, 69) -- UNRESOLVED: OPCODE_167 at instruction 69
  r15 = r15 - r14
  r15 = r15 + r14
  r15 = r15 / r14
  r15 = r15 - r14
  r15 = r15 / r14
  goto pc_80
  ::pc_76::
  r15 = r14
  r15 = r14
  r15 = r15 % r14
  goto pc_32
  ::pc_80::
  r7 = 0
  r8 = 12
  r9 = UNRESOLVED_ENV.UDim2 -- UNRESOLVED environment lookup
  r4 = r9.new
  r4 = UNRESOLVED_PACK(r4(r5, r6, r7, r8)) -- UNRESOLVED multiple results
  r4 = UNRESOLVED_UNPACK(r4, 1) -- UNRESOLVED packed results
  r6 = UNRESOLVED_UPVALUES[4] -- UNRESOLVED captured binding
  r6.Position = r4
  r4 = 1
  r5 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r5.TextTransparency = r4
  r4 = 1
  r5 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  UNRESOLVED_INSTRUCTION(131, 93) -- UNRESOLVED: OPCODE_131 at instruction 93
  r20 = r19
  r5.TextTransparency = r4
  r4 = 1
  r5 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r5.TextTransparency = r4
  r4 = 1
  UNRESOLVED_INSTRUCTION(173, 100) -- UNRESOLVED: OPCODE_173 at instruction 100
  r20 = r19
  r5 = UNRESOLVED_UPVALUES[4] -- UNRESOLVED captured binding
  r5.TextTransparency = r4
  r4 = UNRESOLVED_UPVALUES[5] -- UNRESOLVED captured binding
  r5 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r6 = {}
  r7 = 0
  r6.TextTransparency = r7
  r9 = 10
  r10 = 7
  r14 = 372
  r15 = 372
  r15 = r15 / r14
  r16 = 0
  if r15 > r14 then goto pc_13 end
  goto pc_7
end

-- Recovered prototype 3; reachability and guards UNRESOLVED
-- Upvalue 1: parent upvalue 5 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 2: parent upvalue 2 (kind 1); binding/lifetime UNRESOLVED
prototype_3 = function()
  local r4, r5, r6, r7, r8, r9, r10
  r4 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r5 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r6 = {}
  r7 = 0
  r6.TextTransparency = r7
  r9 = 11
  r10 = 27
  r8 = UNRESOLVED_GETGLOBAL("UDim2").fromOffset -- UNRESOLVED global resolver
  r8 = r8(r9, r10)
  r6.Position = r8
  r7 = 0.25
  r4(r5, r6, r7)
  do return end
end

-- Recovered prototype 4; reachability and guards UNRESOLVED
-- Upvalue 1: parent upvalue 5 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 2: parent upvalue 3 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 3: parent upvalue 4 (kind 1); binding/lifetime UNRESOLVED
prototype_4 = function()
  local r2, r3, r4, r5, r6, r7, r8, r9, r10, r15, r16, r17
  local r23

  ::pc_2::
  r2 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r3 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r15 = 492
  r16 = 492
  r16 = -r16
  r17 = 0
  if r16 < r15 then goto pc_10 end
  goto pc_66
  ::pc_10::
  goto pc_65
  goto pc_66
  ::pc_12::
  r10 = 9
  UNRESOLVED_INSTRUCTION(68, 13) -- UNRESOLVED: GCALL at instruction 13
  r4.Position = r6
  r5 = 0.22
  r2(r3, r4, r5)
  do return end
  ::pc_18::
  r4 = {}
  r5 = 0
  r4.TextTransparency = r5
  r7 = 1
  r9 = 66
  UNRESOLVED_INSTRUCTION(183, 23) -- UNRESOLVED: OPCODE_183 at instruction 23
  r8 = -r9
  r9 = 0
  r10 = 9
  UNRESOLVED_INSTRUCTION(147, 27) -- UNRESOLVED: OPCODE_147 at instruction 27
  UNRESOLVED_INSTRUCTION(68, 28) -- UNRESOLVED: GCALL at instruction 28
  r4.Position = r6
  r5 = 0.22
  r2(r3, r4, r5)
  r2 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r3 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r4 = {}
  r5 = 0
  r4.TextTransparency = r5
  r7 = 1
  r9 = 34
  r8 = -r9
  r9 = 0
  r15 = 957
  r16 = 957
  r17 = 0
  if r15 < 957 then goto pc_46 end
  goto pc_68
  ::pc_46::
  goto pc_67
  goto pc_68
  ::pc_48::
  r16 = r16 - r15
  r16 = r16 % r15
  r16 = r16 * r15
  r16 = r15 * r16
  r16 = r16 / r15
  r16 = r15 + r16
  r16 = r16 % r15
  r16 = r15
  goto pc_67
  ::pc_57::
  r16 = r16 - r15
  r16 = r16 / r15
  UNRESOLVED_INSTRUCTION(169, 59) -- UNRESOLVED: OPCODE_169 at instruction 59
  r16 = r16 - r15
  r16 = r16 / r15
  r16 = r15
  r16 = r15

  ::pc_65::
  goto pc_18
  ::pc_66::
  goto pc_57
  ::pc_67::
  goto pc_12
  ::pc_68::
  goto pc_48
  ::pc_69::
  r23 = 212
  UNRESOLVED_INSTRUCTION(172, 70) -- UNRESOLVED: OPCODE_172 at instruction 70
  do return end
  ::pc_72::
  r23 = 762
  UNRESOLVED_INSTRUCTION(154, 73) -- UNRESOLVED: OPCODE_154 at instruction 73
  do return end
  ::pc_75::
  r23 = 91
  UNRESOLVED_INSTRUCTION(148, 76) -- UNRESOLVED: OPCODE_148 at instruction 76
  do return end
  ::pc_78::
  r23 = 808
  UNRESOLVED_INSTRUCTION(178, 79) -- UNRESOLVED: OPCODE_178 at instruction 79
  do return end
  ::pc_81::
  r23 = 614
  UNRESOLVED_INSTRUCTION(188, 82) -- UNRESOLVED: OPCODE_188 at instruction 82
  do return end
  ::pc_84::
  r23 = 747
  UNRESOLVED_INSTRUCTION(151, 85) -- UNRESOLVED: OPCODE_151 at instruction 85
  do return end
  ::pc_87::
  r23 = 176
  UNRESOLVED_INSTRUCTION(201, 88) -- UNRESOLVED: OPCODE_201 at instruction 88
  do return end
end

-- Recovered prototype 5; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 6; binding/lifetime UNRESOLVED
prototype_5 = function(arg1, arg2)
  local r2, r3, r4, r5, r6, r7, r8, r9, r11, r12, r13, r16
  r2 = arg1
  r3 = arg2

  ::pc_2::
  r4 = false
  r5 = nil
  r6 = nil
  r8 = r3
  r8 = r8.InputBegan
  -- CLOSURE pc 7: child slot 1 -> prototype_6; binding UNRESOLVED
  r9 = UNRESOLVED_CLOSURE(prototype_6) -- UNRESOLVED captured bindings and closure identity
  r8 = r8; r7 = r8.Connect; r7(r8, r9)
  r11 = 791
  r12 = 791
  r13 = 0
  if r11 <= 791 then goto pc_14 end
  goto pc_26
  ::pc_14::
  goto pc_16
  goto pc_26
  ::pc_16::
  r8 = r3
  r8 = r8.InputEnded
  -- CLOSURE pc 18: child slot 2 -> prototype_7; binding UNRESOLVED
  r9 = UNRESOLVED_CLOSURE(prototype_7) -- UNRESOLVED captured bindings and closure identity
  r8 = r8; r7 = r8.Connect; r7(r8, r9)
  UNRESOLVED_INSTRUCTION(128, 20) -- UNRESOLVED: OPCODE_128 at instruction 20
  r8 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r8 = r8.InputChanged
  -- CLOSURE pc 23: child slot 3 -> prototype_8; binding UNRESOLVED
  r9 = UNRESOLVED_CLOSURE(prototype_8) -- UNRESOLVED captured bindings and closure identity
  r8 = r8; r7 = r8.Connect; r7(r8, r9)
  do return end
  ::pc_26::
  UNRESOLVED_INSTRUCTION(128, 26) -- UNRESOLVED: OPCODE_128 at instruction 26
  r13 = r12 .. r11
  r12 = r12 - r11
  goto pc_16
  ::pc_30::
  r16 = 23
  UNRESOLVED_INSTRUCTION(173, 31) -- UNRESOLVED: OPCODE_173 at instruction 31
  do return end
  ::pc_33::
  r16 = 983
  UNRESOLVED_INSTRUCTION(118, 34) -- UNRESOLVED: OPCODE_118 at instruction 34
  do return end
  ::pc_36::
  r16 = 225
  UNRESOLVED_INSTRUCTION(204, 37) -- UNRESOLVED: OPCODE_204 at instruction 37
  do return end
  ::pc_39::
  r16 = 229
  UNRESOLVED_INSTRUCTION(165, 40) -- UNRESOLVED: OPCODE_165 at instruction 40
  do return end
  ::pc_42::
  r16 = 489
  UNRESOLVED_INSTRUCTION(164, 43) -- UNRESOLVED: OPCODE_164 at instruction 43
  do return end
  ::pc_45::
  r16 = 568
  UNRESOLVED_INSTRUCTION(153, 46) -- UNRESOLVED: OPCODE_153 at instruction 46
  do return end
  ::pc_48::
  r16 = 117
  UNRESOLVED_INSTRUCTION(185, 49) -- UNRESOLVED: OPCODE_185 at instruction 49
  do return end
  ::pc_51::
  r16 = 537
  UNRESOLVED_INSTRUCTION(177, 52) -- UNRESOLVED: OPCODE_177 at instruction 52
  do return end
  ::pc_54::
  r16 = 862
  UNRESOLVED_INSTRUCTION(137, 55) -- UNRESOLVED: OPCODE_137 at instruction 55
  do return end
end

-- Recovered prototype 6; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 4; binding/lifetime UNRESOLVED
-- Upvalue 2: parent register 5; binding/lifetime UNRESOLVED
-- Upvalue 3: parent register 2; binding/lifetime UNRESOLVED
-- Upvalue 4: parent register 6; binding/lifetime UNRESOLVED
prototype_6 = function(arg1)
  local r2, r3, r4, r5, r6, r7, r9, r10, r11, r12, r13, r17
  local r18, r19
  r2 = arg1
  -- Block order follows decoded edges only; reachability and unknown handlers UNRESOLVED.
  ::pc_1::
  r5 = r2
  r4 = r5.UserInputType
  r7 = UNRESOLVED_GETGLOBAL("Enum").UserInputType -- UNRESOLVED global resolver
  r6 = r7.MouseButton1
  if r6 ~= r4 then goto pc_16 end
  ::pc_6::

  ::pc_30::
  r3 = false

  ::pc_18::
  if r3 then goto pc_23 end
  ::pc_19::

  ::pc_45::
  if not r3 then goto pc_32 end
  ::pc_46::

  ::pc_15::
  do return end
  ::pc_32::
  r3 = true
  UNRESOLVED_UPVALUES[1] = r3 -- UNRESOLVED captured binding
  r4 = r2
  r3 = r4.Position
  UNRESOLVED_UPVALUES[2] = r3 -- UNRESOLVED captured binding
  r4 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r3 = r4.Position
  UNRESOLVED_UPVALUES[4] = r3 -- UNRESOLVED captured binding
  do return end
  ::pc_23::
  r10 = r2
  r9 = r10.UserInputType
  r13 = UNRESOLVED_ENV.Enum -- UNRESOLVED environment lookup
  r12 = r13.UserInputType
  r11 = r12.Touch
  if r11 == r9 then goto pc_12 end
  ::pc_29::

  ::pc_21::
  r3 = true
  goto pc_45
  ::pc_12::
  r3 = false
  goto pc_45
  ::pc_16::
  r3 = true
  goto pc_18
  ::pc_7::
  r17 = 610
  r18 = 610
  r19 = 0
  if r17 ~= 610 then goto pc_32 end
  ::pc_11::

  ::pc_41::
  r18 = r18 % r17
  r18 = r18 + r17
  r18 = r18 / r17
  goto pc_32
  ::pc_14::
  goto pc_21
  ::pc_20::
  goto pc_45
  ::pc_47::
end

-- Recovered prototype 7; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 4; binding/lifetime UNRESOLVED
prototype_7 = function(arg1)
  local r4, r5, r6, r7, r8, r9, r10, r11, r12, r13, r14, r16
  local r18, r19, r20
  r4 = arg1
  r7 = r4
  r6 = r7.UserInputType
  r10 = UNRESOLVED_ENV.Enum -- UNRESOLVED environment lookup
  r9 = r10.UserInputType
  r8 = r9.MouseButton1
  if r6 ~= r8 then goto pc_34 end
  goto pc_42
  ::pc_8::
  if r5 then goto pc_44 end
  goto pc_14
  ::pc_10::
  r19 = r18 + r19
  UNRESOLVED_INSTRUCTION(170, 11) -- UNRESOLVED: OPCODE_170 at instruction 11
  r19 = r19 / r18
  goto pc_37
  ::pc_14::
  r12 = r4
  r18 = 482
  r19 = 482
  r19 = -r19
  r20 = 0
  if r19 < r18 then goto pc_37 end
  goto pc_10
  ::pc_21::
  r19 = r19 * r18
  r19 = r19 - r18
  r19 = r18 + r19
  r19 = r19 / r18
  r19 = r19 - r18
  r19 = r19 / r18
  r19 = r19 / r18
  UNRESOLVED_INSTRUCTION(182, 28) -- UNRESOLVED: OPCODE_182 at instruction 28
  goto pc_36
  ::pc_30::
  r5 = true
  goto pc_44
  ::pc_32::
  r5 = false
  goto pc_44
  ::pc_34::
  r5 = false
  goto pc_8
  ::pc_36::
  do return end
  ::pc_37::
  r11 = r12.UserInputType
  r14 = UNRESOLVED_GETGLOBAL("Enum").UserInputType -- UNRESOLVED global resolver
  r13 = r14.Touch
  if r13 == r11 then goto pc_30 end
  goto pc_32
  ::pc_42::
  r5 = true
  goto pc_8
  ::pc_44::
  if not r5 then goto pc_36 end

  ::pc_46::
  r16 = false
  UNRESOLVED_UPVALUES[1] = r16 -- UNRESOLVED captured binding
  r18 = 905
  r19 = 905
  r20 = 0
  if r18 ~= 905 then goto pc_36 end
  goto pc_21
  goto pc_42
end

-- Recovered prototype 8; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 5; binding/lifetime UNRESOLVED
-- Upvalue 2: parent register 6; binding/lifetime UNRESOLVED
-- Upvalue 3: parent register 2; binding/lifetime UNRESOLVED
-- Upvalue 4: parent register 4; binding/lifetime UNRESOLVED
prototype_8 = function(arg1)
  local r2, r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13
  local r14, r15, r16, r17, r18, r19, r20, r21, r22, r34
  r2 = arg1

  ::pc_2::
  r3 = nil
  r4 = 9938273
while true do
    if r4 == 1414256 then
    r9 = r2
    r8 = r9.Position
    r10 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
    r7 = r8 - r10
    r3 = r7
    r10 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
    r9 = r10.X
    r8 = r9.Scale
    r13 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
    r12 = r13.X
    r11 = r12.Offset
    r15 = r3
    r14 = r15.X
    r9 = r14 + r11
    r17 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
    r16 = r17.Y
    r10 = r16.Scale
    r20 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
    r19 = r20.Y
    r18 = r19.Offset
    r22 = r3
    r21 = r22.Y
    r11 = r18 + r21
    r12 = UNRESOLVED_ENV.UDim2 -- UNRESOLVED environment lookup
    r7 = r12.new
    r7 = UNRESOLVED_PACK(r7(r8, r9, r10, r11)) -- UNRESOLVED multiple results
    r7 = UNRESOLVED_UNPACK(r7, 1) -- UNRESOLVED packed results
    r9 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
    r9.Position = r7
    do return end
    elseif r4 == 3430273 then
    do return end
    elseif r4 == 7620756 then
    do return end
    elseif r4 == 9500919 then
    r8 = r2
    r7 = r8.UserInputType
    r11 = UNRESOLVED_ENV.Enum -- UNRESOLVED environment lookup
    r10 = r11.UserInputType
    r9 = r10.MouseMovement
    if r7 ~= r9 then
        r6 = true
        if not r6 then
            if not r6 then
                r6 = 1414256
                r4 = r6
            else
                r17 = 3430273
                r4 = r17
            end
        else
            r13 = r2
            r12 = r13.UserInputType
            r16 = UNRESOLVED_ENV.Enum -- UNRESOLVED environment lookup
            r15 = r16.UserInputType
            r14 = r15.Touch
            if r12 ~= r14 then
                r6 = true
                if not r6 then
                    r6 = 1414256
                    r4 = r6
                else
                    r17 = 3430273
                    r4 = r17
                end
            else
                r6 = false
                if not r6 then
                    r6 = 1414256
                    r4 = r6
                else
                    r17 = 3430273
                    r4 = r17
                end
            end
        end
    else
        r6 = false
        if not r6 then
            if not r6 then
                r6 = 1414256
                r4 = r6
            else
                r17 = 3430273
                r4 = r17
            end
        else
            r13 = r2
            r12 = r13.UserInputType
            r16 = UNRESOLVED_ENV.Enum -- UNRESOLVED environment lookup
            r15 = r16.UserInputType
            r14 = r15.Touch
            if r12 ~= r14 then
                r6 = true
                if not r6 then
                    r6 = 1414256
                    r4 = r6
                else
                    r17 = 3430273
                    r4 = r17
                end
            else
                r6 = false
                if not r6 then
                    r6 = 1414256
                    r4 = r6
                else
                    r17 = 3430273
                    r4 = r17
                end
            end
        end
    end
    elseif r4 == 9938273 then
    r6 = UNRESOLVED_UPVALUES[4] -- UNRESOLVED captured binding
    if r6 then
        r6 = 9500919
        r4 = r6
    else
        r7 = 7620756
        r4 = r7
    end
    else
    do return end
    end
end
  ::pc_108::
  r34 = 619
  UNRESOLVED_INSTRUCTION(145, 109) -- UNRESOLVED: OPCODE_145 at instruction 109
  do return end
  ::pc_111::
  r34 = 574
  UNRESOLVED_INSTRUCTION(156, 112) -- UNRESOLVED: OPCODE_156 at instruction 112
  do return end
  ::pc_114::
  r34 = 408
  UNRESOLVED_INSTRUCTION(150, 115) -- UNRESOLVED: OPCODE_150 at instruction 115
  do return end
  ::pc_117::
  r34 = 597
  UNRESOLVED_INSTRUCTION(159, 118) -- UNRESOLVED: OPCODE_159 at instruction 118
  do return end
  ::pc_120::
  r34 = 142
  UNRESOLVED_INSTRUCTION(212, 121) -- UNRESOLVED: OPCODE_212 at instruction 121
  do return end
  ::pc_123::
  r34 = 542
  UNRESOLVED_INSTRUCTION(155, 124) -- UNRESOLVED: OPCODE_155 at instruction 124
  do return end
  ::pc_126::
  r34 = 820
  UNRESOLVED_INSTRUCTION(191, 127) -- UNRESOLVED: OPCODE_191 at instruction 127
  do return end
  ::pc_129::
  r34 = 264
  UNRESOLVED_INSTRUCTION(159, 130) -- UNRESOLVED: OPCODE_159 at instruction 130
  do return end
  ::pc_132::
  r34 = 789
  UNRESOLVED_INSTRUCTION(163, 133) -- UNRESOLVED: OPCODE_163 at instruction 133
  do return end
end

-- Recovered prototype 9; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 24; binding/lifetime UNRESOLVED
-- Upvalue 2: parent register 28; binding/lifetime UNRESOLVED
-- Upvalue 3: parent register 29; binding/lifetime UNRESOLVED
-- Upvalue 4: parent register 32; binding/lifetime UNRESOLVED
-- Upvalue 5: parent register 30; binding/lifetime UNRESOLVED
-- Upvalue 6: parent register 18; binding/lifetime UNRESOLVED
-- Upvalue 7: parent register 31; binding/lifetime UNRESOLVED
prototype_9 = function(arg1)
  local r2, r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13
  local r14, r15, r16, r18, r19, r20, r21, r22, r25
  r2 = arg1

  ::pc_2::
  r3 = 632798
  goto pc_109
  ::pc_4::
  goto pc_62
  ::pc_5::
  if not r5 then goto pc_69 end
  goto pc_105
  ::pc_7::
  r5 = r3
  if r5 ~= 632798 then goto pc_30 end
  goto pc_27
  ::pc_10::
  r6 = 9999819
  r3 = r6
  goto pc_62
  ::pc_13::
  r4 = r3
  if r4 ~= 3795608 then goto pc_65 end
  goto pc_60
  ::pc_16::
  goto pc_62
  ::pc_17::
  r7 = 3795608
  r3 = r7
  goto pc_62
  ::pc_20::
  r12 = r2
  r11 = r12.UserInputType
  r15 = UNRESOLVED_ENV.Enum -- UNRESOLVED environment lookup
  r14 = r15.UserInputType
  r13 = r14.Touch
  if r11 ~= r13 then goto pc_36 end
  goto pc_66
  ::pc_27::
  r6 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  if r6 == "Minimized" then goto pc_10 end
  goto pc_17
  ::pc_30::
  r4 = r3
  if r4 ~= 6404322 then goto pc_93 end
  goto pc_38
  ::pc_33::
  r5 = 6404322
  r3 = r5
  goto pc_62
  ::pc_36::
  r5 = true
  goto pc_5
  ::pc_38::
  r5 = true
  UNRESOLVED_UPVALUES[2] = r5 -- UNRESOLVED captured binding
  r5 = false
  UNRESOLVED_UPVALUES[3] = r5 -- UNRESOLVED captured binding
  r5 = r2
  UNRESOLVED_UPVALUES[4] = r5 -- UNRESOLVED captured binding
  r6 = r2
  r5 = r6.Position
  UNRESOLVED_UPVALUES[5] = r5 -- UNRESOLVED captured binding
  r6 = UNRESOLVED_UPVALUES[6] -- UNRESOLVED captured binding
  r5 = r6.Position
  UNRESOLVED_UPVALUES[7] = r5 -- UNRESOLVED captured binding
  goto pc_65
  ::pc_51::
  r5 = false
  goto pc_75
  ::pc_53::
  r7 = r2
  r6 = r7.UserInputType
  r10 = UNRESOLVED_ENV.Enum -- UNRESOLVED environment lookup
  r9 = r10.UserInputType
  r8 = r9.MouseButton1
  if r8 ~= r6 then goto pc_103 end
  goto pc_51
  ::pc_60::
  do return end
  ::pc_61::
  goto pc_65
  ::pc_62::
  r4 = true
  if not r4 then goto pc_65 end
  goto pc_7
  ::pc_65::
  do return end
  ::pc_66::
  r5 = false
  goto pc_5
  ::pc_68::
  goto pc_62
  ::pc_69::
  r5 = 6404322
  r3 = r5
  goto pc_62
  ::pc_72::
  r4 = r3
  if r4 ~= 9999819 then goto pc_13 end
  goto pc_53
  ::pc_75::
  if not r5 then goto pc_5 end
  goto pc_20
  ::pc_77::
  do return end
  ::pc_78::
  r19 = r19 % r18
  r20 = r19 .. r18
  r19 = r18 * r19
  r19 = r18 * r19
  r19 = r18 + r19
  UNRESOLVED_INSTRUCTION(187, 83) -- UNRESOLVED: OPCODE_187 at instruction 83
  r22 = r21
  r19 = r19 - r18
  r19 = r18 + r19
  r19 = r18
  goto pc_108
  ::pc_89::
  r5 = 9999819
  r3 = r5
  goto pc_62
  ::pc_92::
  goto pc_62
  ::pc_93::
  r4 = r3
  if r4 ~= 7809639 then goto pc_72 end
  goto pc_77
  ::pc_96::
  r18 = 480
  r19 = 480
  r20 = 0
  if r18 == 480 then goto pc_101 end
  goto pc_110
  ::pc_101::
  goto pc_108
  goto pc_110
  ::pc_103::
  r5 = true
  goto pc_75
  ::pc_105::
  r16 = 7809639
  r3 = r16
  goto pc_62
  ::pc_108::
  goto pc_65
  ::pc_109::
  goto pc_62
  ::pc_110::
  goto pc_78
  ::pc_111::
  r25 = 910
  UNRESOLVED_INSTRUCTION(135, 112) -- UNRESOLVED: OPCODE_135 at instruction 112
  do return end
  ::pc_114::
  r25 = 703
  UNRESOLVED_INSTRUCTION(163, 115) -- UNRESOLVED: OPCODE_163 at instruction 115
  do return end
  ::pc_117::
  r25 = 823
  UNRESOLVED_INSTRUCTION(197, 118) -- UNRESOLVED: OPCODE_197 at instruction 118
  do return end
end

-- Recovered prototype 10; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 32; binding/lifetime UNRESOLVED
prototype_10 = function(arg1)
  local r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13, r15
  local r19, r20, r21
  r3 = arg1
  r19 = 735
  r20 = 735
  r20 = r20 % r19
  r21 = 0
  if r21 == r20 then goto pc_13 end
  goto pc_35
  ::pc_7::
  r4 = false
  goto pc_20
  ::pc_9::
  do return end
  goto pc_33
  ::pc_11::
  r4 = false
  goto pc_42
  ::pc_13::
  r6 = r3
  r5 = r6.UserInputType
  r9 = UNRESOLVED_ENV.Enum -- UNRESOLVED environment lookup
  r8 = r9.UserInputType
  r7 = r8.MouseMovement
  if r5 == r7 then goto pc_31 end
  goto pc_11
  ::pc_20::
  if not r4 then goto pc_9 end
  goto pc_28
  ::pc_22::
  r11 = r3
  r10 = r11.UserInputType
  r13 = UNRESOLVED_GETGLOBAL("Enum").UserInputType -- UNRESOLVED global resolver
  r12 = r13.Touch
  if r12 ~= r10 then goto pc_7 end
  goto pc_33
  ::pc_28::
  r15 = r3
  UNRESOLVED_UPVALUES[1] = r15 -- UNRESOLVED captured binding
  goto pc_9
  ::pc_31::
  r4 = true
  goto pc_42
  ::pc_33::
  r4 = true
  goto pc_20
  ::pc_35::
  r20 = r19
  r20 = r20 * r19
  r20 = r19 + r20
  UNRESOLVED_INSTRUCTION(173, 38) -- UNRESOLVED: OPCODE_173 at instruction 38
  r20 = r20 % r19
  r20 = r20 / r19
  goto pc_13
  ::pc_42::
  if r4 then goto pc_20 end
  goto pc_22
end

-- Recovered prototype 11; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 29; binding/lifetime UNRESOLVED
-- Upvalue 2: parent register 28; binding/lifetime UNRESOLVED
-- Upvalue 3: parent register 31; binding/lifetime UNRESOLVED
-- Upvalue 4: parent register 18; binding/lifetime UNRESOLVED
-- Upvalue 5: parent register 32; binding/lifetime UNRESOLVED
-- Upvalue 6: parent register 30; binding/lifetime UNRESOLVED
prototype_11 = function(arg1)
  local r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13, r14
  local r15, r16, r17, r18, r19, r20, r21, r22, r23, r24, r25, r26
  local r29, r30, r31, r38
  r3 = arg1

  ::pc_2::
  r29 = 939
  r30 = 939
  r30 = r30 - r29
  r31 = 0
  if r30 == r29 then goto pc_8 end
  goto pc_189
  ::pc_8::
  goto pc_190
  goto pc_189
  ::pc_10::
  goto pc_143
  ::pc_11::
  r11 = 5726731
  r9 = r11
  goto pc_143
  ::pc_14::
  r11 = 1181231
  r9 = r11
  goto pc_143
  ::pc_17::
  do return end
  ::pc_18::
  r12 = false
  goto pc_86
  ::pc_20::
  r12 = true
  goto pc_86
  ::pc_22::
  r13 = 4883531
  r9 = r13
  goto pc_143
  ::pc_25::
  goto pc_151
  ::pc_26::
  r10 = r9
  if r10 ~= 5726731 then goto pc_120 end
  goto pc_77
  ::pc_29::
  r15 = r4
  r14 = r15.X
  r15 = UNRESOLVED_ENV.math -- UNRESOLVED environment lookup
  r13 = r15.abs
  r13 = r13(r14)
  if r13 > 7 then goto pc_20 end
  goto pc_18
  ::pc_36::
  r12 = 2601789
  r9 = r12
  goto pc_143
  ::pc_39::
  r17 = 4828529
  r9 = r17
  goto pc_143
  ::pc_42::
  r10 = r9
  if r10 ~= 4883531 then goto pc_137 end
  goto pc_90
  ::pc_45::
  r11 = true
  UNRESOLVED_UPVALUES[1] = r11 -- UNRESOLVED captured binding
  r13 = r5
  r12 = r13 + 19667
  r11 = r12 % 774
  if r11 == 531 then goto pc_163 end
  goto pc_134
  ::pc_52::
  r14 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r13 = r14.X
  r12 = r13.Scale
  r17 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r16 = r17.X
  r15 = r16.Offset
  r19 = r4
  r18 = r19.X
  r13 = r15 + r18
  r21 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r20 = r21.Y
  r14 = r20.Scale
  r24 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r23 = r24.Y
  r22 = r23.Offset
  r26 = r4
  r25 = r26.Y
  r15 = r25 + r22
  r16 = UNRESOLVED_ENV.UDim2 -- UNRESOLVED environment lookup
  r11 = r16.new
  r11 = UNRESOLVED_PACK(r11(r12, r13, r14, r15)) -- UNRESOLVED multiple results
  r11 = UNRESOLVED_UNPACK(r11, 1) -- UNRESOLVED packed results
  r13 = UNRESOLVED_UPVALUES[4] -- UNRESOLVED captured binding
  r13.Position = r11
  goto pc_151
  ::pc_77::
  r11 = r3
  r12 = UNRESOLVED_UPVALUES[5] -- UNRESOLVED captured binding
  if r12 == r11 then goto pc_81 end
  goto pc_22
  ::pc_81::
  r11 = 1181231
  r9 = r11
  goto pc_143
  ::pc_84::
  r12 = true
  goto pc_88
  ::pc_86::
  if r12 then goto pc_88 end
  goto pc_97
  ::pc_88::
  if not r12 then goto pc_181 end
  goto pc_39
  ::pc_90::
  do return end
  ::pc_91::
  r10 = r9
  if r10 ~= 4828529 then goto pc_42 end
  goto pc_45
  ::pc_94::
  r11 = 5726731
  r9 = r11
  goto pc_143
  ::pc_97::
  r17 = r4
  r16 = r17.Y
  r17 = UNRESOLVED_ENV.math -- UNRESOLVED environment lookup
  r15 = r17.abs
  r15 = r15(r16)
  if r15 > 7 then goto pc_84 end
  goto pc_148
  ::pc_104::
  r10 = r9
  if r10 ~= 4780858 then goto pc_108 end
  goto pc_17
  ::pc_107::
  goto pc_143
  ::pc_108::
  r10 = r9
  if r10 ~= 2601789 then goto pc_178 end
  goto pc_52
  ::pc_111::
  r31 = r30 .. r29
  r30 = r30 + r29
  UNRESOLVED_INSTRUCTION(135, 113) -- UNRESOLVED: OPCODE_135 at instruction 113
  r31 = r30 .. r29
  r31 = r30 .. r29
  r30 = r30 % r29
  r30 = r30 % r29
  goto pc_193
  ::pc_119::
  goto pc_143
  ::pc_120::
  r10 = r9
  if r10 ~= 1181231 then goto pc_151 end
  goto pc_155
  ::pc_123::
  r30 = r29 + r30
  r30 = r30 * r29
  r30 = r29
  goto pc_190
  ::pc_127::
  r11 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  if not r11 then goto pc_151 end
  goto pc_36
  ::pc_130::
  r11 = r9
  if r11 ~= 6896617 then goto pc_91 end
  goto pc_29
  ::pc_133::
  goto pc_143
  ::pc_134::
  r14 = 3291696
  r9 = r14
  goto pc_143
  ::pc_137::
  r10 = r9
  if r10 ~= 3711320 then goto pc_104 end
  goto pc_152
  ::pc_140::
  r12 = 4780858
  r9 = r12

  ::pc_143::
  r10 = true
  if not r10 then goto pc_151 end
  goto pc_130
  ::pc_146::
  goto pc_143
  ::pc_147::
  goto pc_143
  ::pc_148::
  r12 = false
  goto pc_88
  ::pc_150::

  ::pc_151::
  do return end
  ::pc_152::
  r11 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  if r11 then goto pc_11 end
  goto pc_140
  ::pc_155::
  r13 = r3
  r12 = r13.Position
  r14 = UNRESOLVED_UPVALUES[6] -- UNRESOLVED captured binding
  r11 = r12 - r14
  r4 = r11
  r11 = 6896617
  r9 = r11
  goto pc_143
  ::pc_163::
  r11 = 9549323
  r9 = r11
  goto pc_143
  ::pc_166::
  r4 = nil
  r5 = 725054984
  r6 = nil
  r29 = 455
  r30 = 455
  UNRESOLVED_INSTRUCTION(203, 171) -- UNRESOLVED: OPCODE_203 at instruction 171
  r30 = r30 % r29
  r31 = 0
  if r31 == r30 then goto pc_176 end
  goto pc_191
  ::pc_176::
  goto pc_193
  goto pc_191
  ::pc_178::
  r10 = r9
  if r10 ~= 3291696 then goto pc_26 end
  goto pc_127
  ::pc_181::
  r12 = 3291696
  r9 = r12
  goto pc_143
  ::pc_184::
  r7 = nil
  r8 = nil
  r9 = 3711320
  goto pc_192
  ::pc_188::
  goto pc_143
  ::pc_189::
  goto pc_123
  ::pc_190::
  goto pc_166
  ::pc_191::
  goto pc_111
  ::pc_192::
  goto pc_143
  ::pc_193::
  goto pc_184
  ::pc_194::
  r38 = 207
  UNRESOLVED_INSTRUCTION(186, 195) -- UNRESOLVED: OPCODE_186 at instruction 195
  do return end
  ::pc_197::
  r38 = 499
  UNRESOLVED_INSTRUCTION(196, 198) -- UNRESOLVED: OPCODE_196 at instruction 198
  do return end
  ::pc_200::
  r38 = 72
  UNRESOLVED_INSTRUCTION(114, 201) -- UNRESOLVED: OPCODE_114 at instruction 201
  do return end
  ::pc_203::
  r38 = 479
  UNRESOLVED_INSTRUCTION(118, 204) -- UNRESOLVED: OPCODE_118 at instruction 204
  do return end
  ::pc_206::
  r38 = 375
  UNRESOLVED_INSTRUCTION(117, 207) -- UNRESOLVED: OPCODE_117 at instruction 207
  do return end
  ::pc_209::
  r38 = 952
  UNRESOLVED_INSTRUCTION(207, 210) -- UNRESOLVED: OPCODE_207 at instruction 210
  do return end
  ::pc_212::
  r38 = 229
  UNRESOLVED_INSTRUCTION(207, 213) -- UNRESOLVED: OPCODE_207 at instruction 213
  do return end
  ::pc_215::
  r38 = 13
  UNRESOLVED_INSTRUCTION(165, 216) -- UNRESOLVED: OPCODE_165 at instruction 216
  do return end
end

-- Recovered prototype 12; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 28; binding/lifetime UNRESOLVED
-- Upvalue 2: parent register 32; binding/lifetime UNRESOLVED
-- Upvalue 3: parent register 24; binding/lifetime UNRESOLVED
-- Upvalue 4: parent register 18; binding/lifetime UNRESOLVED
-- Upvalue 5: parent register 25; binding/lifetime UNRESOLVED
-- Upvalue 6: parent register 22; binding/lifetime UNRESOLVED
-- Upvalue 7: parent register 10; binding/lifetime UNRESOLVED
-- Upvalue 8: parent register 23; binding/lifetime UNRESOLVED
-- Upvalue 9: parent register 21; binding/lifetime UNRESOLVED
-- Upvalue 10: parent register 26; binding/lifetime UNRESOLVED
-- Upvalue 11: parent register 29; binding/lifetime UNRESOLVED
prototype_12 = function(arg1)
  local r2, r3, r4, r5, r6, r7, r8, r9
  r2 = arg1
  -- Block order follows decoded edges only; reachability and unknown handlers UNRESOLVED.
  ::pc_1::
  r3 = 9871543

  ::pc_20::
  r4 = true
  if not r4 then goto pc_71 end
  ::pc_22::

  ::pc_78::
  r5 = r3
  if r5 ~= 4772192 then goto pc_39 end
  ::pc_80::

  ::pc_14::
  do return end
  ::pc_39::
  r4 = r3
  if r4 ~= 8922251 then goto pc_8 end
  ::pc_41::

  ::pc_32::
  r5 = false
  UNRESOLVED_UPVALUES[1] = r5 -- UNRESOLVED captured binding
  r5 = nil
  UNRESOLVED_UPVALUES[2] = r5 -- UNRESOLVED captured binding
  r5 = 7525550
  r3 = r5
  goto pc_20
  ::pc_8::
  r4 = r3
  if r4 ~= 9871543 then goto pc_42 end
  ::pc_10::

  ::pc_66::
  r5 = r2
  r6 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  if r6 == r5 then goto pc_72 end
  ::pc_69::

  ::pc_26::
  r7 = 4772192
  r3 = r7
  goto pc_20
  ::pc_72::
  r5 = 8922251
  r3 = r5
  goto pc_20
  ::pc_42::
  r4 = r3
  if r4 ~= 2546464 then goto pc_29 end
  ::pc_44::

  ::pc_45::
  r5 = "Opening"
  UNRESOLVED_UPVALUES[3] = r5 -- UNRESOLVED captured binding
  r5 = false
  r6 = UNRESOLVED_UPVALUES[4] -- UNRESOLVED captured binding
  r6.Active = r5
  r6 = UNRESOLVED_UPVALUES[5] -- UNRESOLVED captured binding
  r7 = UNRESOLVED_UPVALUES[6] -- UNRESOLVED captured binding
  r8 = {}
  r9 = 0.94
  r8.Scale = r9
  r9 = 0.1
  r6 = r6(r7, r8, r9)
  r6 = r6.Completed
  -- CLOSURE pc 58: child slot 1 -> prototype_13; binding UNRESOLVED
  r7 = UNRESOLVED_CLOSURE(prototype_13) -- UNRESOLVED captured bindings and closure identity
  r6 = r6; r5 = r6.Once; r5(r6, r7)

  ::pc_71::
  do return end
  ::pc_29::
  r4 = r3
  if r4 ~= 7525550 then goto pc_71 end
  ::pc_31::

  ::pc_3::
  r6 = UNRESOLVED_UPVALUES[11] -- UNRESOLVED captured binding
  r5 = not r6
  if not r5 then goto pc_23 end
  ::pc_6::

  ::pc_16::
  r7 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  if r7 == "Minimized" then goto pc_12 end
  ::pc_18::

  ::pc_61::
  r5 = false

  ::pc_23::
  if not r5 then goto pc_71 end
  ::pc_24::

  ::pc_75::
  r8 = 2546464
  r3 = r8
  goto pc_20
  ::pc_12::
  r5 = true
  goto pc_23
  ::pc_7::
  goto pc_20
  ::pc_11::
  goto pc_71
  ::pc_15::
  goto pc_71
  ::pc_19::
  goto pc_20
  ::pc_25::
  goto pc_20
  ::pc_63::
  r6 = 8922251
  r3 = r6
  goto pc_20
  ::pc_70::
  goto pc_20
  ::pc_81::
end

-- Recovered prototype 13; reachability and guards UNRESOLVED
-- Upvalue 1: parent upvalue 4 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 2: parent upvalue 7 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 3: parent upvalue 8 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 4: parent upvalue 9 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 5: parent upvalue 10 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 6: parent upvalue 5 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 7: parent upvalue 3 (kind 1); binding/lifetime UNRESOLVED
prototype_13 = function()
  local r4, r5, r6, r7, r8, r11, r12, r13, r16, r17, r20

  ::pc_2::
  r4 = false
  r5 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  UNRESOLVED_INSTRUCTION(158, 4) -- UNRESOLVED: OPCODE_158 at instruction 4
  r17 = r16
  r5.Visible = r4
  r11 = 545
  r12 = 545
  r13 = 0
  if r11 ~= 545 then goto pc_12 end
  goto pc_81
  ::pc_12::
  goto pc_78
  goto pc_81
  ::pc_14::
  r12 = r11 + r12
  r13 = r12 .. r11
  r12 = r12 - r11
  r12 = r12 % r11
  r12 = r12 + r11
  r13 = r12 .. r11
  r12 = r11 + r12
  r13 = r12 .. r11
  goto pc_79
  ::pc_23::
  r4 = true
  r5 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r5.Visible = r4
  r4 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r5 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r5.Position = r4
  r4 = 0.95
  r11 = 580
  r12 = 580
  UNRESOLVED_INSTRUCTION(119, 32) -- UNRESOLVED: OPCODE_119 at instruction 32
  r17 = r16
  r12 = r12 % r11
  r13 = 0
  if r13 == r12 then goto pc_38 end
  goto pc_76
  ::pc_38::
  goto pc_80
  goto pc_76
  ::pc_40::
  r12 = r12 % r11
  r12 = r12 - r11
  r13 = r12 .. r11
  r12 = r12 * r11
  goto pc_78
  ::pc_45::
  r12 = r11
  UNRESOLVED_INSTRUCTION(177, 46) -- UNRESOLVED: OPCODE_177 at instruction 46
  r12 = r12 + r11
  goto pc_80
  ::pc_49::
  r5 = UNRESOLVED_UPVALUES[4] -- UNRESOLVED captured binding
  r5.Scale = r4
  r4 = UNRESOLVED_UPVALUES[5] -- UNRESOLVED captured binding
  r4()
  r5 = UNRESOLVED_UPVALUES[6] -- UNRESOLVED captured binding
  r6 = UNRESOLVED_UPVALUES[4] -- UNRESOLVED captured binding
  r7 = {}
  UNRESOLVED_INSTRUCTION(195, 56) -- UNRESOLVED: OPCODE_195 at instruction 56
  r17 = r16
  r11 = 82
  r12 = 82
  r12 = r12 / r11
  r13 = 0
  if r12 > r11 then goto pc_64 end
  goto pc_77
  ::pc_64::
  goto pc_79
  goto pc_77
  ::pc_66::
  r8 = 1
  r7.Scale = r8
  r8 = 0.22
  r5 = r5(r6, r7, r8)
  UNRESOLVED_INSTRUCTION(175, 70) -- UNRESOLVED: OPCODE_175 at instruction 70
  r17 = r16
  r5 = r5.Completed
  -- CLOSURE pc 73: child slot 1 -> prototype_14; binding UNRESOLVED
  r6 = UNRESOLVED_CLOSURE(prototype_14) -- UNRESOLVED captured bindings and closure identity
  r5 = r5; r4 = r5.Once; r4(r5, r6)
  do return end
  ::pc_76::
  goto pc_45
  ::pc_77::
  goto pc_14
  ::pc_78::
  goto pc_23
  ::pc_79::
  goto pc_66
  ::pc_80::
  goto pc_49
  ::pc_81::
  goto pc_40
  ::pc_82::
  r20 = 312
  UNRESOLVED_INSTRUCTION(172, 83) -- UNRESOLVED: OPCODE_172 at instruction 83
  do return end
  ::pc_85::
  r20 = 837
  UNRESOLVED_INSTRUCTION(169, 86) -- UNRESOLVED: OPCODE_169 at instruction 86
  do return end
end

-- Recovered prototype 14; reachability and guards UNRESOLVED
-- Upvalue 1: parent upvalue 7 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 2: parent upvalue 1 (kind 1); binding/lifetime UNRESOLVED
prototype_14 = function()
  local r2, r3, r7, r8, r9, r16

  ::pc_2::
  r2 = "Open"
  r7 = 178
  r8 = 178
  r9 = true
  if r9 then goto pc_8 end
  goto pc_10
  ::pc_8::
  goto pc_17

  ::pc_10::
  r8 = r8 / r7
  r8 = r7
  r8 = r8 * r7
  r8 = r7
  r8 = r8 / r7
  r8 = r7

  ::pc_17::
  UNRESOLVED_UPVALUES[1] = r2 -- UNRESOLVED captured binding
  r2 = true
  r3 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r3.Active = r2
  do return end
  ::pc_22::
  r16 = 939
  UNRESOLVED_INSTRUCTION(151, 23) -- UNRESOLVED: OPCODE_151 at instruction 23
  do return end
  ::pc_25::
  r16 = 709
  UNRESOLVED_INSTRUCTION(151, 26) -- UNRESOLVED: OPCODE_151 at instruction 26
  do return end
  ::pc_28::
  r16 = 636
  UNRESOLVED_INSTRUCTION(208, 29) -- UNRESOLVED: OPCODE_208 at instruction 29
  do return end
end

-- Recovered prototype 15; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 24; binding/lifetime UNRESOLVED
-- Upvalue 2: parent register 16; binding/lifetime UNRESOLVED
-- Upvalue 3: parent register 17; binding/lifetime UNRESOLVED
-- Upvalue 4: parent register 25; binding/lifetime UNRESOLVED
-- Upvalue 5: parent register 21; binding/lifetime UNRESOLVED
-- Upvalue 6: parent register 10; binding/lifetime UNRESOLVED
-- Upvalue 7: parent register 18; binding/lifetime UNRESOLVED
-- Upvalue 8: parent register 22; binding/lifetime UNRESOLVED
prototype_15 = function()
  local r2, r3, r4, r5, r6
  r2 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  if r2 == "Open" then goto pc_5 end

  ::pc_4::
  do return end
  ::pc_5::
  r2 = "Minimizing"
  UNRESOLVED_UPVALUES[1] = r2 -- UNRESOLVED captured binding
  r2 = false
  r3 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r3.Active = r2
  r2 = false
  r3 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r3.Active = r2
  r3 = UNRESOLVED_UPVALUES[4] -- UNRESOLVED captured binding
  r4 = UNRESOLVED_UPVALUES[5] -- UNRESOLVED captured binding
  r5 = {}
  r6 = 0.95
  r5.Scale = r6
  r6 = 0.18
  r3 = r3(r4, r5, r6)
  r3 = r3.Completed
  -- CLOSURE pc 21: child slot 1 -> prototype_16; binding UNRESOLVED
  r4 = UNRESOLVED_CLOSURE(prototype_16) -- UNRESOLVED captured bindings and closure identity
  r3 = r3; r2 = r3.Once; r2(r3, r4)
  do return end
end

-- Recovered prototype 16; reachability and guards UNRESOLVED
-- Upvalue 1: parent upvalue 6 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 2: parent upvalue 7 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 3: parent upvalue 8 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 4: parent upvalue 4 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 5: parent upvalue 1 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 6: parent upvalue 2 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 7: parent upvalue 3 (kind 1); binding/lifetime UNRESOLVED
prototype_16 = function()
  local r3, r4, r5, r6, r7, r9, r10, r11, r14, r15, r20

  ::pc_2::
  r3 = false
  r4 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r4.Visible = r3
  r3 = true
  r9 = 325
  r10 = 325
  r10 = r10 + r9
  r11 = 0
  if r9 > r10 then goto pc_12 end
  goto pc_60
  ::pc_12::
  goto pc_61
  goto pc_60
  ::pc_14::
  r4 = r4(r5, r6, r7)
  r4 = r4.Completed
  -- CLOSURE pc 16: child slot 1 -> prototype_17; binding UNRESOLVED
  r5 = UNRESOLVED_CLOSURE(prototype_17) -- UNRESOLVED captured bindings and closure identity
  ::pc_17::
  r4 = r4; r3 = r4.Once; r3(r4, r5)
  do return end
  ::pc_19::
  r10 = r10 % r9
  UNRESOLVED_INSTRUCTION(204, 20) -- UNRESOLVED: OPCODE_204 at instruction 20
  UNRESOLVED_INSTRUCTION(166, 21) -- UNRESOLVED: OPCODE_166 at instruction 21
  UNRESOLVED_INSTRUCTION(123, 22) -- UNRESOLVED: OPCODE_123 at instruction 22
  r10 = r10 - r9
  r10 = r10 - r9
  goto pc_59
  ::pc_26::
  r10 = r10 * r9
  r10 = r9 + r10
  r10 = r10 + r9
  r11 = r10 .. r9
  r10 = r9
  r10 = r10 % r9
  r11 = r10 .. r9
  goto pc_61
  ::pc_34::
  UNRESOLVED_INSTRUCTION(177, 34) -- UNRESOLVED: OPCODE_177 at instruction 34
  r15 = r14
  goto pc_17
  ::pc_37::
  r4 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r4.Visible = r3
  r3 = true
  r4 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r4.Active = r3
  r3 = 0.94
  r4 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r4.Scale = r3
  r4 = UNRESOLVED_UPVALUES[4] -- UNRESOLVED captured binding
  r5 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r6 = {}
  r7 = 1
  r6.Scale = r7
  r7 = 0.16
  r9 = 57
  r10 = 57
  r11 = 0
  if r9 <= 57 then goto pc_56 end
  goto pc_58
  ::pc_56::
  goto pc_59

  ::pc_58::
  goto pc_19
  ::pc_59::
  goto pc_14
  ::pc_60::
  goto pc_26
  ::pc_61::
  goto pc_37
  ::pc_62::
  r20 = 342
  UNRESOLVED_INSTRUCTION(153, 63) -- UNRESOLVED: OPCODE_153 at instruction 63
  do return end
  ::pc_65::
  r20 = 308
  UNRESOLVED_INSTRUCTION(198, 66) -- UNRESOLVED: OPCODE_198 at instruction 66
  do return end
  ::pc_68::
  r20 = 972
  UNRESOLVED_INSTRUCTION(212, 69) -- UNRESOLVED: OPCODE_212 at instruction 69
  do return end
  ::pc_71::
  r20 = 429
  UNRESOLVED_INSTRUCTION(213, 72) -- UNRESOLVED: OPCODE_213 at instruction 72
  do return end
end

-- Recovered prototype 17; reachability and guards UNRESOLVED
-- Upvalue 1: parent upvalue 5 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 2: parent upvalue 6 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 3: parent upvalue 7 (kind 1); binding/lifetime UNRESOLVED
prototype_17 = function()
  local r4, r5, r8, r9, r10, r13, r14
  r8 = 867
  r9 = 867
  r10 = true
  if r10 then goto pc_25 end
  goto pc_11
  ::pc_6::
  r9 = r9 + r8
  r10 = r9 .. r8
  r9 = r8
  r9 = r9 / r8
  goto pc_20
  ::pc_11::
  UNRESOLVED_INSTRUCTION(169, 11) -- UNRESOLVED: OPCODE_169 at instruction 11
  r14 = r13
  r9 = r8
  r9 = r8 * r9
  UNRESOLVED_INSTRUCTION(203, 15) -- UNRESOLVED: OPCODE_203 at instruction 15
  r14 = r13
  r9 = r9 - r8
  r10 = r9 .. r8
  goto pc_25
  ::pc_20::
  r5.Active = r4
  r4 = true
  r5 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r5.Active = r4
  do return end
  ::pc_25::
  r4 = "Minimized"
  UNRESOLVED_UPVALUES[1] = r4 -- UNRESOLVED captured binding
  r4 = true
  r5 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r8 = 67
  r9 = 67
  r10 = true
  if not r10 then goto pc_20 end
  goto pc_6
end

-- Recovered prototype 18; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 24; binding/lifetime UNRESOLVED
-- Upvalue 2: parent register 16; binding/lifetime UNRESOLVED
-- Upvalue 3: parent register 17; binding/lifetime UNRESOLVED
-- Upvalue 4: parent register 18; binding/lifetime UNRESOLVED
-- Upvalue 5: parent register 25; binding/lifetime UNRESOLVED
-- Upvalue 6: parent register 21; binding/lifetime UNRESOLVED
-- Upvalue 7: parent register 9; binding/lifetime UNRESOLVED
prototype_18 = function()
  local r2, r3, r4, r5, r6, r8, r9, r10, r11, r12
  r3 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  if r3 ~= "Closing" then goto pc_50 end
  goto pc_15
  ::pc_4::
  r4 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  if r4 ~= "Closed" then goto pc_47 end

  ::pc_7::
  r2 = true
  goto pc_19
  ::pc_9::
  r9 = r8 * r9
  r9 = r8
  UNRESOLVED_INSTRUCTION(130, 11) -- UNRESOLVED: OPCODE_130 at instruction 11
  r12 = r11
  UNRESOLVED_INSTRUCTION(200, 13) -- UNRESOLVED: OPCODE_200 at instruction 13
  goto pc_7
  ::pc_15::
  r2 = true

  ::pc_17::
  if r2 then goto pc_19 end
  goto pc_4
  ::pc_19::
  if not r2 then goto pc_21 end
  goto pc_52
  ::pc_21::
  r2 = "Closing"
  UNRESOLVED_UPVALUES[1] = r2 -- UNRESOLVED captured binding
  r2 = false
  r3 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r3.Active = r2
  r2 = false
  r3 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r3.Active = r2
  r2 = false
  r3 = UNRESOLVED_UPVALUES[4] -- UNRESOLVED captured binding
  r3.Active = r2
  r3 = UNRESOLVED_UPVALUES[5] -- UNRESOLVED captured binding
  r4 = UNRESOLVED_UPVALUES[6] -- UNRESOLVED captured binding
  r5 = {}
  r5.Scale = 0.95
  r6 = 0.16
  r3 = r3(r4, r5, r6)
  r3 = r3.Completed
  -- CLOSURE pc 39: child slot 1 -> prototype_19; binding UNRESOLVED
  r4 = UNRESOLVED_CLOSURE(prototype_19) -- UNRESOLVED captured bindings and closure identity
  r3 = r3; r2 = r3.Once; r2(r3, r4)
  do return end
  r8 = 412
  r9 = 412
  r10 = 0
  if r8 <= 412 then goto pc_7 end
  goto pc_9
  ::pc_47::
  r2 = false
  goto pc_19
  goto pc_7
  ::pc_50::
  r2 = false
  goto pc_17
  ::pc_52::
  UNRESOLVED_INSTRUCTION(128, 52) -- UNRESOLVED: OPCODE_128 at instruction 52
  do return end
  goto pc_15
end

-- Recovered prototype 19; reachability and guards UNRESOLVED
-- Upvalue 1: parent upvalue 1 (kind 1); binding/lifetime UNRESOLVED
-- Upvalue 2: parent upvalue 7 (kind 1); binding/lifetime UNRESOLVED
prototype_19 = function()
  local r4, r5, r13, r14
  r4 = "Closed"
  UNRESOLVED_UPVALUES[1] = r4 -- UNRESOLVED captured binding
  r5 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  UNRESOLVED_INSTRUCTION(181, 4) -- UNRESOLVED: OPCODE_181 at instruction 4
  r14 = r13
  r5 = r5; r4 = r5.Destroy; r4(r5)
  do return end
end

-- Recovered prototype 20; reachability and guards UNRESOLVED
-- Upvalue 1: parent register 26; binding/lifetime UNRESOLVED
-- Upvalue 2: parent register 25; binding/lifetime UNRESOLVED
-- Upvalue 3: parent register 21; binding/lifetime UNRESOLVED
prototype_20 = function()
  local r2, r3, r4, r5
  r2 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r2()
  r2 = UNRESOLVED_UPVALUES[2] -- UNRESOLVED captured binding
  r3 = UNRESOLVED_UPVALUES[3] -- UNRESOLVED captured binding
  r4 = {}
  r5 = 1
  r4.Scale = r5
  r5 = 0.22
  r2(r3, r4, r5)
  do return end
end

-- UNRESOLVED entry, call bindings, guard behavior and 425 lifted operations.
-- UNRESOLVED categories (rendered operations; runtime guard is separate): environment_lookup_or_write=72, unsupported_opcode_or_operands=143, upvalue_binding=95, control_flow_edge=0, closure_reconstruction=20, call_or_return_arity=95, other_operation=0
