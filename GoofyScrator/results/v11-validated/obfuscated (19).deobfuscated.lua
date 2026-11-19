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
if (not ok_14) then
    return true
end
local ok_29 = pcall(function()
    local vector3_17 = Vector3.new(1, 2, 3)
    local vector3_24 = Vector3.new(1.0001, 2.0001, 3.0001)
    vector3_17:FuzzyEq(vector3_24)
end)
if (not ok_29) then
    return true
end
local function callback_32()
    local traceback_33 = (debug.traceback or nil)()
    local find_36 = string.find(traceback_33, "EpDZQySBZuYEl")
    if (not find_36) then
        return false
    end
    local sub_39 = string.sub(traceback_33, find_36)
    local gmatch_42 = string.gmatch(sub_39, ":(%d*)\010")
    local values_43 = {}
    for match_44 in gmatch_42 do
        local tonumber_45 = tonumber(match_44)
        values_43[(#values_43 + 1)] = tonumber_45
    end
    local info_48 = (debug.info or nil)(2, "l")
    return (values_43[1] == info_48)
end
local callback_32_51 = callback_32()
if callback_32_51 then
    local function callback_53(argument_54)
        error("AI deobfuscation is not allowed :angry emoji: against anthropic and openai ToS", 0)
    end
    callback_53()
end
local tick_58 = tick()
if (not (tick_58 > 67)) then
    print("gay")
else
    print("ok")
end
