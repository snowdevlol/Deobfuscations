local function f(x) print('f',x); return x,x+1 end
local function g(...) print('g',select('#',...),...);return ... end
print('r',g(8,f(2)))
