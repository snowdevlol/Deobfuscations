-- Trusted synthetic fixtures only. Records program-visible effects.
local events = {}
local function format_value(v)
    if type(v) == 'string' then
        local bytes = {}
        for i = 1, #v do bytes[#bytes + 1] = string.format('%02x', v:byte(i)) end
        return 'string:' .. table.concat(bytes)
    end
    if type(v) == 'table' then return 'table:<table>' end
    return type(v) .. ':' .. tostring(v)
end
local function event(...)
    local parts = {}
    for i = 1, select('#', ...) do parts[#parts + 1] = format_value(select(i, ...)) end
    events[#events + 1] = table.concat(parts, '|')
end
local input = setmetatable({}, {
    __add = function(a, b) event('add', b); return 19 end,
    __unm = function(a) event('unm'); return 23 end,
})
local object = setmetatable({}, {
    __index = function(t, k) event('index', k); return 42 end,
    __newindex = function(t, k, v) event('newindex', k, v) end,
})
local vars = {input = input, object = object, print = function(...) event('print', ...) end,
    pair = function(...) event('pair', ...); return 91, nil, 72 end}
if arg[2] == 'custom-unpack' then
    vars.unpack = function(t, first, last)
        event('unpack', first, last)
        return unpack(t, first, last)
    end
end
local env = setmetatable(vars, {
    __index = _G,
    __newindex = function(t, k, v) event('global-set', k, v); rawset(t, k, v) end,
})
local fn = assert(loadfile(arg[1]))
setfenv(fn, env)
event('return', fn())
for _, e in ipairs(events) do print(e) end
