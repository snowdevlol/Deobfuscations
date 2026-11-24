local function sink(...)
    print('args', select('#', ...), ...)
    return 'done'
end
local function first()
    return sink('a', nil, 'b', nil, 'c')
end
local function second()
    return sink(nil, 'x', 'y')
end
print(first())
print(second())
