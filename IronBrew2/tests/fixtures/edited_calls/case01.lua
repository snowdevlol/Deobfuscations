local function f() return 1,nil,3 end
local function take(...) print('count',select('#',...),...) end
take(f())
