-- Only used with trusted locally generated synthetic fixtures.
local scenario = arg[2]
local events = {}
local function text(v)
    if type(v) == 'string' then
        local bytes = {}
        for i = 1, #v do bytes[#bytes+1] = string.format('%02x', v:byte(i)) end
        return 'string:'..table.concat(bytes)
    end
    if type(v) == 'table' then return 'table:'..(rawget(v, 'id') or 'unknown') end
    return type(v)..':'..tostring(v)
end
local function event(...)
    local parts = {}
    for i = 1, select('#', ...) do parts[#parts+1] = text(select(i, ...)) end
    events[#events+1] = table.concat(parts, '|')
end
local v = {
    flag = scenario == 'true' or scenario == 'zero' or scenario == 'both',
    other = scenario == 'both',
    left = scenario == 'true' and 1 or 5,
    right = 3,
    print = function(...) event('print', ...) end,
}
if scenario == 'zero' then v.flag = 0 end
if scenario == 'nil' then v.flag = nil end
if scenario == 'objects_true' or scenario == 'objects_false' then
    local result = scenario == 'objects_true'
    local mt = {
        __eq = function(a, b) event('eq', a, b); return result end,
        __lt = function(a, b) event('lt', a, b); return result end,
        __le = function(a, b) event('le', a, b); return not result end,
    }
    v.left = setmetatable({id='left'}, mt)
    v.right = setmetatable({id='right'}, mt)
end
if arg[3] == 'custom-unpack' then
    v.unpack = function(t, first, last)
        event('unpack', first, last)
        return unpack(t, first, last)
    end
end
local env = setmetatable({}, {__index = function(_, k)
    if k == 'flag' or k == 'other' or k == 'left' or k == 'right' or k == 'print' then
        event('get', k)
        return v[k]
    end
    return v[k] or _G[k]
end})
local fn = assert(loadfile(arg[1]))
setfenv(fn, env)
event('return', fn())
for _, e in ipairs(events) do print(e) end
