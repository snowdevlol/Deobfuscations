local function make(factor)
  local function walk(n)
    if n <= 0 then return factor end
    return factor + walk(n - 1)
  end
  return walk
end
local a = make(3)
local b = make(10)
print(a(4), b(2))
