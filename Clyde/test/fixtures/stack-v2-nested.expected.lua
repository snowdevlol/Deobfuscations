-- Arena Deobfuscation
local v1, v2, v3, v4
local t0 = {}
t0.Enabled = true
t0.Count = 3
v1 = t0
v2 = function(p0, p1, ...)
  return p0 + p1
end
v3 = 1
v4 = v1.Count
while v3 <= v4 do
  local v7
  v7 = v3
  print(v2(v7, 1))
  v3 = v3 + 1
end
return v1.Enabled