task.defer(coroutine.yield)
local random_1 = Random.new()
random_1:NextNumber(0.5, 10)
local ok_13 = pcall(function()
    workspace.CurrentCamera.CFrame:Inverse()
end)
if not ok_13 then
    return true
end
local ok_28 = pcall(function()
    local vector3_16 = Vector3.new(1, 2, 3)
    local vector3_23 = Vector3.new(1.0001, 2.0001, 3.0001)
    vector3_16:FuzzyEq(vector3_23)
end)
if not ok_28 then
    return true
end
local traceback_31 = (debug.traceback or nil)()
local find_34 = string.find(traceback_31, "EpDZQySBZuYEl")
local value_49
if find_34 then
    local sub_37 = string.sub(traceback_31, find_34)
    local gmatch_40 = string.gmatch(sub_37, ":(%d*)\010")
    local values_41 = {}
    for match_42 in gmatch_40 do
        local tonumber_43 = tonumber(match_42)
        values_41[(#values_41 + 1)] = tonumber_43
    end
    local info_46 = (debug.info or nil)(2, "l")
    value_49 = (values_41[1] == info_46)
else
    value_49 = false
end
if value_49 then
    error("AI deobfuscation is not allowed :angry emoji: against anthropic and openai ToS", 0)
end
local tick_53 = tick()
if (not (tick_53 > 6312)) then
    print("gay")
else
    print("fqwk\196\159o")
end
