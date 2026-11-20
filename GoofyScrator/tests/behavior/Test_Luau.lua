-- Lua-compatible subset only. Luau-specific syntax requires the Luau runtime.
local function pack(...) return {n=select('#',...),...} end
local p=pack(nil, false, 3, nil)
assert(p.n==4 and p[2]==false and p[3]==3)
return p.n,p[1],p[2],p[3],p[4]
