local function make(x)
  return function(n) x = x + n; return x end
end
local a = make(2)
local b = make(10)
print(a(3), b(1), a(5))
