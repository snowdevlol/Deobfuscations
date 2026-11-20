task.defer(coroutine.yield)
local __g_random = Random.new()
__g_random:NextNumber(0.5, 10)
local __g_ok1 = pcall(function()
    return workspace.CurrentCamera.CFrame.Inverse(workspace.CurrentCamera.CFrame)
end)
if not __g_ok1 then return true end
local __g_ok2 = pcall(function()
    local __g_vec1 = Vector3.new(1, 2, 3)
    local __g_vec2 = Vector3.new(1.0001, 2.0001, 3.0001)
    return __g_vec1:FuzzyEq(__g_vec2)
end)
if not __g_ok2 then return true end
local function __g_check()
    local __g_trace = (debug.traceback or nil)()
    local __g_find = string.find(__g_trace, "__GOOFY_MARKER__")
    if not __g_find then return false end
    local __g_sub = string.sub(__g_trace, __g_find)
    local __g_iterator = string.gmatch(__g_sub, ":(%d*)\010")
    local __g_values = {}
    for __g_match in __g_iterator do
        local __g_num = tonumber(__g_match)
        __g_values[(#__g_values + 1)] = __g_num
    end
    local __g_info = (debug.info or nil)(2, "l")
    return (__g_values[1] == __g_info)
end
local __g_check_result = __g_check()
if not __g_check_result then
    __g_phi = 16
else
    local function __g_fail(__g_argument)
        error("__GOOFY_ERROR__", 0)
    end
    __g_fail()
    __g_phi = 15
end
