local function f() end
local function g(...) print('num',select('#',...)) end
g(f())
