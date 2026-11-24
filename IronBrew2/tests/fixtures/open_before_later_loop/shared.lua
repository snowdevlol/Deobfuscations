local function producer()
    print('producer')
    if mode == 'zero' then return end
    if mode == 'one' then return 7 end
    return 7, nil, 9
end
local function sink(...)
    print('sink', select('#', ...), ...)
    return select('#', ...)
end
local function f(flag)
    local value = sink(producer())
    local x = 42
    local function get() return x end
    if flag then x = x + value end
    for i = 1, count do print('step', i, get()) end
    return value, get()
end
print('result', f(false))
print('result', f(true))
