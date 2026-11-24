local function sink(...)
    print('args', select('#', ...), ...)
    return 'done'
end
local function forward(...)
    return sink(...)
end
print(forward())
print(forward('one'))
print(forward('a', nil, 'b', nil, 'c'))
