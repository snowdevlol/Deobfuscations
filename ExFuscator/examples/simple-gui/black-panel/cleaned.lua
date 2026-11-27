-- Sandbox cross-check: simulated call shapes only; receiver, handler mapping and equivalence unverified.
-- model pc 4: Instance.new("Frame") observed in simulation
-- Outer wrapper syntax discards call results; this is a VM-entry model, not wrapper-equivalent.
-- Syntactic evidence only: VM binding and guards remain unverified.
return function(environment, resolve_global)
    local resolved_global_3 = resolve_global("Instance")
    local global_field_3 = resolved_global_3.new
    local call_result_4 = global_field_3("Frame")
    local environment_value_37 = environment.Color3
    local field_37 = environment_value_37.fromRGB
    local call_result_38 = field_37(0, 0, 0)
    ;(call_result_4).BackgroundColor3 = call_result_38
    local concat_13 = (595 .. 595)
    local division_14 = 595 / 595
    local arithmetic_15 = 595 + division_14
    local concat_16 = (arithmetic_15 .. 595)
    local arithmetic_17 = arithmetic_15 + 595
    local concat_18 = (arithmetic_17 .. 595)
    local arithmetic_19 = 595 + arithmetic_17
    local concat_20 = (arithmetic_19 .. 595)
    return call_result_4
end
