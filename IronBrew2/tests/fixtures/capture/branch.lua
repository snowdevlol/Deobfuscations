local function make(flag)
  local x = 10
  if flag then x = x + 5 else x = x - 3 end
  local function get() return x end
  local function bump(n) x = x + n end
  bump(2)
  return get
end
local a = make(true)
local b = make(false)
print(a(), b())
