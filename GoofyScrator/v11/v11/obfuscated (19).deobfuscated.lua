task.defer(coroutine.yield)
local random_1 = Random.new()
random_1:NextNumber(0.5, 10)
local ok_14 = pcall(function()
    local value_11
    if (not (workspace.CurrentCamera.CFrame.Inverse == nil)) then
        value_11 = workspace.CurrentCamera.CFrame.Inverse
    else
        value_11 = (function()
            error(("attempt to call missing method '" .. ("Inverse" .. ("' of " .. type(workspace.CurrentCamera.CFrame)))))
        end)
    end
    value_11(workspace.CurrentCamera.CFrame)
end)
if not ok_14 then
    return true
end
local ok_29 = pcall(function()
    local vector3_17 = Vector3.new(1, 2, 3)
    local vector3_24 = Vector3.new(1.0001, 2.0001, 3.0001)
    vector3_17:FuzzyEq(vector3_24)
end)
if not ok_29 then
    return true
end
local traceback_32 = (debug.traceback or nil)()
local find_35 = string.find(traceback_32, "EpDZQySBZuYEl")
local value_50
if find_35 then
    local sub_38 = string.sub(traceback_32, find_35)
    local gmatch_41 = string.gmatch(sub_38, ":(%d*)\010")
    local values_42 = {}
    for match_43 in gmatch_41 do
        local tonumber_44 = tonumber(match_43)
        values_42[(#values_42 + 1)] = tonumber_44
    end
    local info_47 = (debug.info or nil)(2, "l")
    value_50 = (values_42[1] == info_47)
else
    value_50 = false
end
if value_50 then
    error("AI deobfuscation is not allowed :angry emoji: against anthropic and openai ToS", 0)
end
local tick_54 = tick()
if (not (tick_54 > 67)) then
    print("gay")
else
    print("ok")
end
