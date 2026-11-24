local function f(...) return ... end
local function g(...) print('g',select('#',...),...) end
g(f(3,nil,5))
