task.defer(coroutine.yield)
local random_1 = Random.new()
random_1:NextNumber(0.5, 10)
local ok_13 = pcall(function()
    workspace.CurrentCamera.CFrame:Inverse()
end)
if (not ok_13) then
    return true
end
local ok_28 = pcall(function()
    local vector3_16 = Vector3.new(1, 2, 3)
    local vector3_23 = Vector3.new(1.0001, 2.0001, 3.0001)
    vector3_16:FuzzyEq(vector3_23)
end)
if (not ok_28) then
    return true
end
local function callback_31()
    local traceback_32 = (debug.traceback or nil)()
    local find_35 = string.find(traceback_32, "EpDZQySBZuYEl")
    if (not find_35) then
        return false
    end
    local sub_38 = string.sub(traceback_32, find_35)
    local gmatch_41 = string.gmatch(sub_38, ":(%d*)\010")
    local values_42 = {}
    for match_43 in gmatch_41 do
        local tonumber_44 = tonumber(match_43)
        values_42[(#values_42 + 1)] = tonumber_44
    end
    local info_47 = (debug.info or nil)(2, "l")
    return (values_42[1] == info_47)
end
local callback_31_50 = callback_31()
if callback_31_50 then
    local function callback_52(argument_53)
        error("AI deobfuscation is not allowed :angry emoji: against anthropic and openai ToS", 0)
    end
    callback_52()
end
print("Hello World")
