local function make(x) return function(y) x=x+y;return x end end
local a=make(3);local b=make(7);print(a(1),b(2),a(3))
