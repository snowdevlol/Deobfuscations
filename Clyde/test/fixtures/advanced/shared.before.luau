local v0, v1, v2
v0 = 1
v1 = function(...)
  return v0
end
v0 = 2
local v3 = v0
v3 = 3
v2 = function(...)
  return v3
end
return v1, v2
