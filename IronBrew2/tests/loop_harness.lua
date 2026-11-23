-- Trusted local synthetic fixtures only.
local case = arg[2]
local events = {}
local function text(v)
    if type(v) == 'string' then
        local bytes = {}
        for i = 1, #v do bytes[#bytes+1] = string.format('%02x', v:byte(i)) end
        return 'string:'..table.concat(bytes)
    end
    if type(v) == 'table' then return 'table:<table>' end
    return type(v)..':'..tostring(v)
end
local function event(...)
    local parts = {}
    for i = 1, select('#', ...) do parts[#parts+1] = text(select(i, ...)) end
    events[#events+1] = table.concat(parts, '|')
end
local v = {
    start = case == 'negative' and 4 or 1,
    limit = case == 'negative' and -2 or 3,
    step = case == 'negative' and -2 or 1,
    flag = case == 'break',
    print = function(...) event('print', ...) end,
}
if case == 'empty' then v.start, v.limit, v.step = 5, 1, 1 end
if case == 'badstep' then v.step = 'not-a-number' end
if case == 'zero_spin' then
    v.start, v.limit, v.step = 1, 1, 0
    v.print = function() end
end
if case == 'meta_step' then
    v.start, v.limit = 1, 2
    v.step = setmetatable({}, {
        __sub = function(a, b) event('sub-step', a, b); return 0 end,
        __add = function(a, b) event('add-step', a, b); return a + 1 end,
        __lt = function(a, b) event('compare-step', a, b); return true end,
    })
end
if case == 'meta' then
    v.start = setmetatable({}, {__sub = function(a, b) event('sub', a, b); return 0 end})
    v.limit, v.step = 2, 1
end
if arg[3] == 'custom-unpack-nil' then
    v.unpack = function(t, first, last)
        event('unpack-special', first, last)
        return nil, 'altered', nil
    end
end
if arg[3] == 'custom-unpack' then
    v.unpack = function(t, first, last)
        event('unpack', first, last)
        return unpack(t, first, last)
    end
end
local flag_reads = 0
local env = setmetatable({}, {__index = function(_, k)
    if k == 'flag' and case == 'break_later' then
        flag_reads = flag_reads + 1
        event('get', k)
        return flag_reads >= 2
    end
    if k == 'start' or k == 'limit' or k == 'step' or k == 'print' or k == 'flag' then
        event('get', k)
        return v[k]
    end
    return v[k] or _G[k]
end})
local fn = assert(loadfile(arg[1]))
setfenv(fn, env)
local ok = pcall(fn)
event('ok', ok)
for _, e in ipairs(events) do print(e) end
