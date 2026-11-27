-- Sandbox cross-check: simulated call shapes only; receiver, handler mapping and equivalence unverified.
-- model pc 4: Instance.new("ScreenGui") observed in simulation
-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.
-- EXF LIFTER REVISION: 12
-- UNRESOLVED: wrapper guards, environment, runtime-dependent behavior and unsupported instructions.
-- This is a reading candidate only. It intentionally stops before executing the lift.
error("UNRESOLVED: runtime guards and environment have not been recovered")

-- INCOMPLETE CONDITIONAL PREFIX; DO NOT EXECUTE.
local function __exf_reconstructed_prefix(environment, resolve_global)
    error("UNRESOLVED: incomplete source prefix; do not execute")
    local resolved_global_3 = resolve_global("Instance")
    local global_field_3 = resolved_global_3.new
    local call_result_4 = global_field_3("ScreenGui")
    local arithmetic_10 = 454 - 454
    local arithmetic_39 = arithmetic_10 - 454
    local arithmetic_40 = arithmetic_39 - 454
    local arithmetic_42 = 454 * 454
    -- UNRESOLVED: stopped before entry instruction 44; remaining behavior omitted.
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
  local r4, r5, r6, r7, r8, r9, r10, r13, r14, r15, r17, r18
  local r23
  
  ::pc_2::
  r5 = "ScreenGui"
  r4 = UNRESOLVED_GETGLOBAL("Instance").new -- UNRESOLVED global resolver
  r4 = UNRESOLVED_PACK(r4(r5)) -- UNRESOLVED multiple results
  r4 = UNRESOLVED_UNPACK(r4, 1) -- UNRESOLVED packed results
  r5 = "BlackGui"
  r6 = r4
  r13 = 454
  r14 = 454
  r14 = r14 - r13
  r15 = 0
  if r13 == r14 then goto pc_14 end
  goto pc_39
  ::pc_14::
  goto pc_139
  goto pc_39
  ::pc_16::
  r8 = r5
  r8.BackgroundColor3 = r6
  r7 = 300
  r8 = 180
  r6 = UNRESOLVED_GETGLOBAL("UDim2").fromOffset -- UNRESOLVED global resolver
  r6 = UNRESOLVED_PACK(r6(r7, r8)) -- UNRESOLVED multiple results
  r13 = 176
  r14 = 176
  r14 = r14 / r13
  r15 = 0
  if r14 > r13 then goto pc_28 end
  goto pc_133
  ::pc_28::
  goto pc_135
  goto pc_133
  ::pc_30::
  r15 = r14 .. r13
  UNRESOLVED_INSTRUCTION(153, 31) -- UNRESOLVED: OPCODE_153 at instruction 31
  r18 = r17
  r15 = r14 .. r13
  r15 = r14 .. r13
  UNRESOLVED_INSTRUCTION(125, 35) -- UNRESOLVED: OPCODE_125 at instruction 35
  r18 = r17
  r14 = r14 / r13
  goto pc_49
  ::pc_39::
  r14 = r14 - r13
  r14 = r14 - r13
  r14 = r13
  r14 = r13 * r14
  r14 = r13
  UNRESOLVED_INSTRUCTION(123, 44) -- UNRESOLVED: OPCODE_123 at instruction 44
  r14 = r14 * r13
  r14 = r13
  r14 = r14 % r13
  goto pc_139
  ::pc_49::
  r5 = UNRESOLVED_PACK(r5(r6)) -- UNRESOLVED multiple results
  r5 = UNRESOLVED_UNPACK(r5, 1) -- UNRESOLVED packed results
  r6 = "BlackFrame"
  r7 = r5
  r7.Name = r6
  r13 = 859
  r14 = 859
  r14 = r14 * r13
  r15 = 0
  UNRESOLVED_INSTRUCTION(178, 58) -- UNRESOLVED: OPCODE_178 at instruction 58
  if r14 < r13 then goto pc_61 end
  goto pc_134
  ::pc_61::
  goto pc_78
  goto pc_134
  ::pc_63::
  r15 = r14 .. r13
  r14 = r13
  UNRESOLVED_INSTRUCTION(147, 65) -- UNRESOLVED: OPCODE_147 at instruction 65
  goto pc_138
  ::pc_67::
  r14 = r13
  r14 = r14 / r13
  r14 = r13 * r14
  r14 = r14 / r13
  goto pc_78
  ::pc_72::
  r15 = r14 .. r13
  r14 = r14 / r13
  r15 = r14 .. r13
  r14 = r14 * r13
  r14 = r13
  goto pc_140
  ::pc_78::
  r7 = 0
  r8 = 0
  r9 = 0
  r10 = UNRESOLVED_ENV.Color3 -- UNRESOLVED environment lookup
  r6 = r10.fromRGB
  r13 = 134
  r14 = 134
  r15 = 0
  if r13 ~= 134 then goto pc_88 end
  goto pc_63
  ::pc_88::
  goto pc_138
  goto pc_63
  ::pc_90::
  r6 = UNRESOLVED_UNPACK(r6, 1) -- UNRESOLVED packed results
  r8 = r5
  r8.Size = r6
  r6 = r4
  r7 = r5
  UNRESOLVED_INSTRUCTION(198, 95) -- UNRESOLVED: OPCODE_198 at instruction 95
  r7.Parent = r6
  r7 = r4
  r6 = r7.Name
  do return r6 end
  ::pc_100::
  r14 = r14 - r13
  r14 = r14 - r13
  r14 = r14 % r13
  r14 = r13
  UNRESOLVED_INSTRUCTION(164, 104) -- UNRESOLVED: OPCODE_164 at instruction 104
  r14 = r14 % r13
  r14 = r14 % r13
  goto pc_135
  ::pc_108::
  r6 = UNRESOLVED_PACK(r6(r7, r8, r9)) -- UNRESOLVED multiple results
  r6 = UNRESOLVED_UNPACK(r6, 1) -- UNRESOLVED packed results
  r13 = 232
  r14 = 232
  UNRESOLVED_INSTRUCTION(125, 112) -- UNRESOLVED: OPCODE_125 at instruction 112
  r18 = r17
  r14 = r14 - r13
  UNRESOLVED_INSTRUCTION(188, 115) -- UNRESOLVED: OPCODE_188 at instruction 115
  r15 = 0
  if r14 == r13 then goto pc_119 end
  goto pc_137
  ::pc_119::
  goto pc_140
  goto pc_137
  ::pc_121::
  r6.Name = r5
  r6 = "Frame"
  UNRESOLVED_INSTRUCTION(179, 123) -- UNRESOLVED: OPCODE_179 at instruction 123
  r5 = UNRESOLVED_GETGLOBAL("Instance").new -- UNRESOLVED global resolver
  r13 = 28
  r14 = 28
  r14 = r14 * r13
  r15 = 0
  if r14 < r13 then goto pc_131 end
  goto pc_136
  ::pc_131::
  goto pc_49
  goto pc_136
  ::pc_133::
  goto pc_100
  ::pc_134::
  goto pc_67
  ::pc_135::
  goto pc_90
  ::pc_136::
  goto pc_30
  ::pc_137::
  goto pc_72
  ::pc_138::
  goto pc_108
  ::pc_139::
  goto pc_121
  ::pc_140::
  goto pc_16
  ::pc_141::
  r23 = 861
  UNRESOLVED_INSTRUCTION(164, 142) -- UNRESOLVED: OPCODE_164 at instruction 142
  do return end
  ::pc_144::
  r23 = 386
  UNRESOLVED_INSTRUCTION(205, 145) -- UNRESOLVED: OPCODE_205 at instruction 145
  do return end
  ::pc_147::
  r23 = 274
  UNRESOLVED_INSTRUCTION(197, 148) -- UNRESOLVED: OPCODE_197 at instruction 148
  do return end
  ::pc_150::
  r23 = 644
  UNRESOLVED_INSTRUCTION(127, 151) -- UNRESOLVED: OPCODE_127 at instruction 151
  do return end
  ::pc_153::
  r23 = 786
  UNRESOLVED_INSTRUCTION(117, 154) -- UNRESOLVED: OPCODE_117 at instruction 154
  do return end
  ::pc_156::
  r23 = 954
  UNRESOLVED_INSTRUCTION(137, 157) -- UNRESOLVED: OPCODE_137 at instruction 157
  do return end
  ::pc_159::
  r23 = 632
  UNRESOLVED_INSTRUCTION(181, 160) -- UNRESOLVED: OPCODE_181 at instruction 160
  do return end
end

-- UNRESOLVED entry, call bindings, guard behavior and 29 lifted operations.
-- UNRESOLVED categories (rendered operations; runtime guard is separate): environment_lookup_or_write=4, unsupported_opcode_or_operands=17, upvalue_binding=0, control_flow_edge=0, closure_reconstruction=0, call_or_return_arity=8, other_operation=0
