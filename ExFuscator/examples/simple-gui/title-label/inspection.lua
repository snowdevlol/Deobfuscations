-- Sandbox cross-check: simulated call shapes only; receiver, handler mapping and equivalence unverified.
-- model pc 68: Instance.new("TextLabel") observed in simulation
-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.
-- EXF LIFTER REVISION: 12
-- UNRESOLVED: wrapper guards, environment, runtime-dependent behavior and unsupported instructions.
-- This is a reading candidate only. It intentionally stops before executing the lift.
error("UNRESOLVED: runtime guards and environment have not been recovered")

-- INCOMPLETE CONDITIONAL PREFIX; DO NOT EXECUTE.
local function __exf_reconstructed_prefix(environment)
    error("UNRESOLVED: incomplete source prefix; do not execute")
    local arithmetic_10 = 940 * 940
    local arithmetic_11 = arithmetic_10 * 940
    local concat_12 = (arithmetic_11 .. 940)
    local environment_value_67 = environment.Instance
    local field_67 = environment_value_67.new
    local call_result_68 = field_67("TextLabel")
    -- UNRESOLVED: stopped before entry instruction 72; remaining behavior omitted.
end

-- ORIGINAL PARTIAL LIFT FOLLOWS; UNRESOLVED OPERATIONS ARE NOT NO-OPS.
local UNRESOLVED_ENV = nil
local UNRESOLVED_GETGLOBAL, UNRESOLVED_ERROR, UNRESOLVED_UPVALUES = nil, nil, nil
local UNRESOLVED_PACK, UNRESOLVED_UNPACK, UNRESOLVED_CLOSURE = nil, nil, nil
local UNRESOLVED_INSTRUCTION, UNRESOLVED_EDGE = nil, nil -- symbolic placeholders, not recovered behavior
-- Compact view: opcode operands and possible handler writes omitted; use --detailed for those details.
local prototype_0

-- Recovered prototype 0; reachability and guards UNRESOLVED
prototype_0 = function(...)
  local r3, r4, r5, r6, r7, r10, r11, r12, r14, r15, r16
  
  ::pc_2::
  r10 = 940
  r11 = 940
  r12 = 0
  if r10 ~= 940 then goto pc_7 end
  goto pc_9
  ::pc_7::
  goto pc_65
  
  ::pc_9::
  r11 = r10
  r11 = r11 * r10
  r11 = r11 * r10
  r12 = r11 .. r10
  goto pc_65
  ::pc_14::
  r4 = UNRESOLVED_PACK(r4(r5, r6, r7)) -- UNRESOLVED multiple results
  r4 = UNRESOLVED_UNPACK(r4, 1) -- UNRESOLVED packed results
  r6 = r3
  r6.BackgroundColor3 = r4
  r5 = 255
  r6 = 255
  r7 = 255
  r4 = UNRESOLVED_GETGLOBAL("Color3").fromRGB -- UNRESOLVED global resolver
  r10 = 410
  r11 = 410
  r11 = -r11
  r12 = 0
  if r11 < r10 then goto pc_28 end
  goto pc_50
  ::pc_28::
  goto pc_125
  goto pc_50
  ::pc_30::
  r4 = UNRESOLVED_PACK(r4(r5, r6, r7)) -- UNRESOLVED multiple results
  r4 = UNRESOLVED_UNPACK(r4, 1) -- UNRESOLVED packed results
  r6 = r3
  r6.TextColor3 = r4
  UNRESOLVED_INSTRUCTION(174, 34) -- UNRESOLVED: OPCODE_174 at instruction 34
  r15 = r14
  r5 = r3
  UNRESOLVED_INSTRUCTION(116, 37) -- UNRESOLVED: OPCODE_116 at instruction 37
  r15 = r14
  r4 = r5.Text
  do return r4 end
  ::pc_41::
  r5 = r3
  r5.Text = r4
  r10 = 902
  r11 = 902
  r12 = true
  if r12 then goto pc_48 end
  goto pc_111
  ::pc_48::
  goto pc_90
  goto pc_111
  ::pc_50::
  r11 = r10
  r11 = r10
  r11 = r11 % r10
  r11 = r10
  r11 = r11 % r10
  goto pc_125
  ::pc_56::
  UNRESOLVED_INSTRUCTION(186, 56) -- UNRESOLVED: OPCODE_186 at instruction 56
  r15 = r14
  r11 = r11 % r10
  r11 = r10
  r11 = r10 + r11
  r11 = r11 * r10
  UNRESOLVED_INSTRUCTION(124, 62) -- UNRESOLVED: OPCODE_124 at instruction 62
  UNRESOLVED_INSTRUCTION(163, 63) -- UNRESOLVED: OPCODE_163 at instruction 63
  goto pc_79
  ::pc_65::
  r4 = "TextLabel"
  r5 = UNRESOLVED_ENV.Instance -- UNRESOLVED environment lookup
  r3 = r5.new
  r3 = UNRESOLVED_PACK(r3(r4)) -- UNRESOLVED multiple results
  r3 = UNRESOLVED_UNPACK(r3, 1) -- UNRESOLVED packed results
  r10 = 28
  r11 = 28
  UNRESOLVED_INSTRUCTION(190, 72) -- UNRESOLVED: OPCODE_190 at instruction 72
  r11 = r11 - r10
  r12 = 0
  if r10 == r11 then goto pc_77 end
  goto pc_56
  ::pc_77::
  goto pc_79
  goto pc_56
  ::pc_79::
  r4 = "Title"
  r5 = r3
  r5.Name = r4
  r4 = "Hello GUI"
  r10 = 223
  r11 = 223
  r12 = true
  if not r12 then goto pc_88 end
  goto pc_117
  ::pc_88::
  goto pc_124
  goto pc_117
  ::pc_90::
  r5 = 0
  r6 = 0
  r7 = 0
  UNRESOLVED_INSTRUCTION(173, 93) -- UNRESOLVED: OPCODE_173 at instruction 93
  r15 = r14
  r4 = UNRESOLVED_GETGLOBAL("Color3").fromRGB -- UNRESOLVED global resolver
  r10 = 931
  r11 = 931
  r12 = true
  if r12 then goto pc_101 end
  goto pc_103
  ::pc_101::
  goto pc_14
  
  ::pc_103::
  r12 = r11 .. r10
  r11 = r10
  r11 = r11 / r10
  r11 = r11 % r10
  r11 = r11 * r10
  r12 = r11 .. r10
  r11 = r10 * r11
  goto pc_14
  ::pc_111::
  UNRESOLVED_INSTRUCTION(126, 111) -- UNRESOLVED: OPCODE_126 at instruction 111
  r11 = r11 % r10
  r11 = r11 - r10
  UNRESOLVED_INSTRUCTION(205, 114) -- UNRESOLVED: OPCODE_205 at instruction 114
  r11 = r10 * r11
  goto pc_90
  ::pc_117::
  r11 = r11 % r10
  r12 = r11 .. r10
  r11 = r11 - r10
  r11 = r11 / r10
  r11 = r11 * r10
  r11 = r11 / r10
  
  ::pc_124::
  goto pc_41
  ::pc_125::
  goto pc_30
  ::pc_126::
  r16 = 240
  UNRESOLVED_INSTRUCTION(140, 127) -- UNRESOLVED: OPCODE_140 at instruction 127
  do return end
  ::pc_129::
  r16 = 648
  UNRESOLVED_INSTRUCTION(139, 130) -- UNRESOLVED: OPCODE_139 at instruction 130
  do return end
  ::pc_132::
  r16 = 17
  UNRESOLVED_INSTRUCTION(151, 133) -- UNRESOLVED: OPCODE_151 at instruction 133
  do return end
  ::pc_135::
  r16 = 38
  UNRESOLVED_INSTRUCTION(174, 136) -- UNRESOLVED: OPCODE_174 at instruction 136
  do return end
end

-- UNRESOLVED entry, call bindings, guard behavior and 22 lifted operations.
-- UNRESOLVED categories (rendered operations; runtime guard is separate): environment_lookup_or_write=3, unsupported_opcode_or_operands=13, upvalue_binding=0, control_flow_edge=0, closure_reconstruction=0, call_or_return_arity=6, other_operation=0
