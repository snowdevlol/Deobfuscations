local function f() return 1,2,3 end
local function wrap() return f() end
print('return',wrap())
