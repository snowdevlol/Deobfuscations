-- Structural template for the specific guard bundle seen in one v11 family.
-- __g_* identifiers are captures; the two sentinel strings are wildcards.
task.defer(coroutine.yield)
local __g_random = Random.new()
__g_random:NextNumber(0.5, 10)
local __g_camera = pcall(function()
    workspace.CurrentCamera.CFrame:Inverse()
end)
if not __g_camera then
    return true
end
local __g_vector = pcall(function()
    local __g_vector_a = Vector3.new(1, 2, 3)
    local __g_vector_b = Vector3.new(1.0001, 2.0001, 3.0001)
    __g_vector_a:FuzzyEq(__g_vector_b)
end)
if not __g_vector then
    return true
end
local function __g_trace_check()
    local __g_trace = (debug.traceback or nil)()
    local __g_find = string.find(__g_trace, "__GOOFY_MARKER__")
    if not __g_find then
        return false
    end
    local __g_sub = string.sub(__g_trace, __g_find)
    local __g_matcher = string.gmatch(__g_sub, ":(%d*)\010")
    local __g_values = {}
    for __g_match in __g_matcher do
        local __g_number = tonumber(__g_match)
        __g_values[(#__g_values + 1)] = __g_number
    end
    local __g_info = (debug.info or nil)(2, "l")
    return (__g_values[1] == __g_info)
end
local __g_checked = __g_trace_check()
if __g_checked then
    local function __g_error_function(__g_argument)
        error("__GOOFY_ERROR__", 0)
    end
    __g_error_function()
end
