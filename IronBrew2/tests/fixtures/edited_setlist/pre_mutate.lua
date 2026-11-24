select=function() return 99 end
local function f(x) return x,2 end
local a={f(nil)}
print('after',#a,a[2])
