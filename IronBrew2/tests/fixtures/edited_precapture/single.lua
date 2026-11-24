local function p() print('producer'); return 7,nil,9 end
local function sink(...) print('sink',select('#',...),...); return select('#',...) end
local function f(flag) local v=sink(p()); local x=42; local function g() return x end; if flag then x=x+v end; return v,g() end
print('result',f(false)); print('result',f(true))
