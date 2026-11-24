local function producer()
    if mode == 'zero' then return end
    if mode == 'one' then return 7 end
    return 7, nil, 9
end
local function sink(...) return select('#', ...) end
local function run(flag)
    local value = sink(producer())
    local x = 10
    local function get() return x end
    local function add(n) x = x + n end
    if flag then add(value) end
    for i = 1, count do
        for j = 1, 2 do
            if flag and j == 2 then break end
            add(i + j)
        end
    end
    x = x + 1
    return value, get, add
end
local n, get, add = run(false)
print('first', n, get())
add(5)
print('after', get())
local n2, get2 = run(true)
print('second', n2, get2())
