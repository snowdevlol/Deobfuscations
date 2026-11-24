local function f() return nil end
local function g(...) print('num',select('#',...)) end
g(f())
