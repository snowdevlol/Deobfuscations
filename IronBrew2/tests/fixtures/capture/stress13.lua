local function make(flag, seed)
 local x = seed
 if flag then x = x + 14 else x = x - 15 end
 local function get() return x end
 local function bump(n) x = x + n end
 bump(3)
 if flag then bump(2) else bump(3) end
 return get
end
local a = make(true, 10)
local b = make(false, 20)
print('case13', a(), b(), a(), b())
