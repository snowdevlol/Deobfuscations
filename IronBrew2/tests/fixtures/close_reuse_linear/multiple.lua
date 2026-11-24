local first, second
local add
 do
    local x = 10
    first = function() return x end
    add = function(n) x = x + n; return x end
 end
 do
    local x = 70
    second = function() x = x + 1; return x end
 end
local x = 400
print('cells', first(), second(), add(3), first(), second(), x)
