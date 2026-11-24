local function f(n)
  if n == 0 then return 3 end
  return f(n-1) + 1
end
local old = f
f = function(n) return n * 10 end
print(old(2), f(2))
