-- Sandbox cross-check: simulated call shapes only; receiver, handler mapping and equivalence unverified.
-- model pc 3: Instance.new("ScreenGui") observed in simulation
-- model object pc 3: ScreenGui.Name = "EvidenceDemo" also observed in simulation; identity unverified
return function(environment, resolve_global)
    local resolved_global_2 = resolve_global("Instance")
    local global_field_2 = resolved_global_2["new"]
    local call_result_3 = global_field_2("ScreenGui")
    ;(call_result_3)["Name"] = "EvidenceDemo"
    local field_9 = call_result_3["Name"]
    return field_9
end
