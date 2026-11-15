local v0
local function v1(...)
  return v0 or nil
end
local function v2(...)
  return v3 or nil
end
v0 = 1
v0 = 2
local v3 = v0
v3 = 3
return v1, v2
