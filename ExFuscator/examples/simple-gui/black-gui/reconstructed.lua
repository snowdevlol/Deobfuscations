return function(environment, resolve_global)
    local resolved_global_2 = resolve_global("Instance")
    local global_field_2 = resolved_global_2["new"]
    local call_result_3 = global_field_2("ScreenGui")
    ;(call_result_3)["Name"] = "BlackGui"
    local field_9 = call_result_3["Name"]
    return field_9
end
