local function collect(prefix, ...)
    local result = { ... }
    local index = 1
    repeat
        if result[index] == nil then
            break
        end
        print(prefix, index, result[index])
        index += 1
    until index > 4
    return result
end
local values = collect("AZT gamma", "one", "two", "three")
return values
