local function run(flag, count)
    local x = 1
    local function read() return x end
    local function inc(n) x = x + n; return x end
    local function middle()
        return function()
            return function() return x end
        end
    end
    local first = middle()
    local nested = first()
    if flag then x = 10 else x = 20 end
    for i = 1, count do
        if i == 2 then break end
        x = x + i
    end
    local before = read()
    local result = inc(1)
    return before, nested(), result
end
print('false', run(false, count))
print('true', run(true, count))
