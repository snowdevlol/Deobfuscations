local first, add
 do
    local x = 10
    first = function() return x end
    add = function(n) x = x + n; return x end
    if flag then x = x + 4 end
 end
local x = 99
print('result', first(), add(3), first(), x)
