local function make_counter(start)
    local value = start
    return function(step)
        value = value + step
        return value
    end
end

local counter = make_counter(10)
print("IronBrew 2 example", counter(2), counter(3))
