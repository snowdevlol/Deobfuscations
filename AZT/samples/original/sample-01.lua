local function summarize(values)
    local total = 0
    for i = 1, #values do
        total += values[i]
    end
    return total, #values
end
local total, count = summarize({3, 7, 11})
print("AZT alpha", total, count)
