-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.
-- EXF LIFTER REVISION: 12
-- UNRESOLVED: wrapper guards, environment, runtime-dependent behavior and unsupported instructions.
-- This is a reading candidate only. It intentionally stops before executing the lift.
error("UNRESOLVED: runtime guards and environment have not been recovered")
local UNRESOLVED_ENV = nil
local UNRESOLVED_GETGLOBAL, UNRESOLVED_ERROR, UNRESOLVED_UPVALUES = nil, nil, nil
local UNRESOLVED_PACK, UNRESOLVED_UNPACK, UNRESOLVED_CLOSURE = nil, nil, nil
local UNRESOLVED_INSTRUCTION, UNRESOLVED_EDGE = nil, nil -- symbolic placeholders, not recovered behavior
-- Compact view: opcode operands and possible handler writes omitted; use --detailed for those details.
local prototype_0, prototype_1

-- Recovered prototype 0; reachability and guards UNRESOLVED
prototype_0 = function(...)
  local r4, r5, r6, r7, r9, r10, r11, r20
  
  ::pc_2::
  -- CLOSURE pc 2: child slot 1 -> prototype_1; binding UNRESOLVED
  r4 = function(...) return prototype_1(...) end -- UNRESOLVED closure identity
  r5 = UNRESOLVED_ENV.print -- UNRESOLVED environment lookup
  r6 = r4
  r7 = "Lua"
  r6 = UNRESOLVED_PACK(r6(r7)) -- UNRESOLVED multiple results
  r9 = 200
  r10 = 200
  r10 = r10 / r9
  r11 = 0
  if r10 > r9 then goto pc_13 end
  goto pc_15
  ::pc_13::
  goto pc_23
  
  ::pc_15::
  UNRESOLVED_INSTRUCTION(151, 15) -- UNRESOLVED: OPCODE_151 at instruction 15
  r11 = r10 .. r9
  r10 = r10 * r9
  r10 = r9 * r10
  r10 = r10 - r9
  r10 = r10 * r9
  r10 = r10 * r9
  
  ::pc_23::
  r5(UNRESOLVED_UNPACK(r6)) -- UNRESOLVED packed arguments/results
  do return end
  ::pc_25::
  r20 = 839
  UNRESOLVED_INSTRUCTION(184, 26) -- UNRESOLVED: OPCODE_184 at instruction 26
  do return end
  ::pc_28::
  r20 = 121
  UNRESOLVED_INSTRUCTION(211, 29) -- UNRESOLVED: OPCODE_211 at instruction 29
  do return end
  ::pc_31::
  r20 = 820
  UNRESOLVED_INSTRUCTION(198, 32) -- UNRESOLVED: OPCODE_198 at instruction 32
  do return end
  ::pc_34::
  r20 = 721
  UNRESOLVED_INSTRUCTION(119, 35) -- UNRESOLVED: OPCODE_119 at instruction 35
  do return end
end

-- Recovered prototype 1; reachability and guards UNRESOLVED
prototype_1 = function(arg1)
  local r4, r5, r6, r7
  r4 = arg1
  r6 = "Hello, "
  r7 = r4
  r5 = (r6 .. r7)
  r5 = r5 .. "!"
  do return r5 end
end

-- UNRESOLVED entry, call bindings, guard behavior and 9 lifted operations.
-- UNRESOLVED categories (rendered operations; runtime guard is separate): environment_lookup_or_write=1, unsupported_opcode_or_operands=5, upvalue_binding=0, control_flow_edge=0, closure_reconstruction=1, call_or_return_arity=2, other_operation=0
