-- Exact structural template; __g_* identifiers and two sentinel strings are captures.
task.defer(coroutine.yield)
local __g_capture0 = Random.new()
__g_capture0:NextNumber(0.5, 10)
local __g_capture1 = pcall(function()
    workspace.CurrentCamera.CFrame:Inverse()
end)
if not __g_capture1 then
    return true
end
local __g_capture2 = pcall(function()
    local __g_capture3 = Vector3.new(1, 2, 3)
    local __g_capture4 = Vector3.new(1.0001, 2.0001, 3.0001)
    __g_capture3:FuzzyEq(__g_capture4)
end)
if not __g_capture2 then
    return true
end
local __g_capture5 = (debug.traceback or nil)()
local __g_capture6 = string.find(__g_capture5, "__GOOFY_MARKER__")
local __g_capture7
if __g_capture6 then
    local __g_capture8 = string.sub(__g_capture5, __g_capture6)
    local __g_capture9 = string.gmatch(__g_capture8, ":(%d*)\010")
    local __g_capture10 = {}
    for __g_capture11 in __g_capture9 do
        local __g_capture12 = tonumber(__g_capture11)
        __g_capture10[(#__g_capture10 + 1)] = __g_capture12
    end
    local __g_capture13 = (debug.info or nil)(2, "l")
    __g_capture7 = (__g_capture10[1] == __g_capture13)
else
    __g_capture7 = false
end
if __g_capture7 then
    error("__GOOFY_ERROR__", 0)
end
