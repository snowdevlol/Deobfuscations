local function p() return nil,2,nil end
local function sink(...) print('sink',select('#',...),...); return nil end
local function f(flag) local v=sink(p()); local x=42; local function g() return x end; if flag then x=v end; return g() end
print('result',f(false)); print('result',f(true))
