local record = { name = "Sapphire", score = 0 }
function record:add(amount)
    self.score += amount
    return self.score
end
for _, value in ipairs({2, 4, 6}) do
    record:add(value)
end
local level = if record.score > 10 then "high" else "low"
print(record.name, level, record.score)
