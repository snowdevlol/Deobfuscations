local function make_counter(start)
    local count = start
    return function(step)
        count = count + step
        return count
    end
end

local counter = make_counter(73)
print("Sample 02:", counter(4), counter(11))
