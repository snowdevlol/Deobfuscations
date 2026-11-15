local helper, v8
helper = function(left, right, ...)
  local items, index, limit
  items = {}
  index = 1
  limit = right
  while index <= limit do
    local currentIndex
    currentIndex = index
    table.insert(items, "Hello, " .. left .. " #" .. currentIndex)
    index = index + 1
  end
  return table.concat(items, " ")
end
local t7 = {}
t7.vm = "register"
t7.opcodes = 57
t7.beta = true
v8 = t7
print(helper("world", 3))
warn(v8.vm)
return
