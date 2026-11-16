local v0, v2
v0 = 1
local function v1(...)
  return v0 or nil
end
v0 = 2
local v3 = v0
v3 = 3
v2 = function(...)
  return v3 or nil
end
return v1, v2
