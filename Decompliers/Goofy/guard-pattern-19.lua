-- Exact structural template; __g_* identifiers and two sentinel strings are captures.
task.defer(coroutine.yield)
local __g_capture0 = Random.new()
__g_capture0:NextNumber(0.5, 10)
local __g_capture1 = pcall(function()
    local __g_capture2
    if (not (workspace.CurrentCamera.CFrame.Inverse == nil)) then
        __g_capture2 = workspace.CurrentCamera.CFrame.Inverse
    else
        __g_capture2 = (function()
            error(("attempt to call missing method '" .. ("Inverse" .. ("' of " .. type(workspace.CurrentCamera.CFrame)))))
        end)
    end
    __g_capture2(workspace.CurrentCamera.CFrame)
end)
if (not __g_capture1) then
    return true
end
local __g_capture3 = pcall(function()
    local __g_capture4 = Vector3.new(1, 2, 3)
    local __g_capture5 = Vector3.new(1.0001, 2.0001, 3.0001)
    __g_capture4:FuzzyEq(__g_capture5)
end)
if (not __g_capture3) then
    return true
end
local function __g_capture6()
    local __g_capture7 = (debug.traceback or nil)()
    local __g_capture8 = string.find(__g_capture7, "__GOOFY_MARKER__")
    if (not __g_capture8) then
        return false
    end
    local __g_capture9 = string.sub(__g_capture7, __g_capture8)
    local __g_capture10 = string.gmatch(__g_capture9, ":(%d*)\010")
    local __g_capture11 = {}
    for __g_capture12 in __g_capture10 do
        local __g_capture13 = tonumber(__g_capture12)
        __g_capture11[(#__g_capture11 + 1)] = __g_capture13
    end
    local __g_capture14 = (debug.info or nil)(2, "l")
    return (__g_capture11[1] == __g_capture14)
end
local __g_capture15 = __g_capture6()
if __g_capture15 then
    local function __g_capture16(__g_capture17)
        error("__GOOFY_ERROR__", 0)
    end
    __g_capture16()
end
