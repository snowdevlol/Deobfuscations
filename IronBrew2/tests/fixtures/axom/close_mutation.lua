local closures = {}
for i = 1, 3 do
  local value = i * 2
  closures[i] = function(n) value = value + n; return value end
end
print(closures[1](1), closures[2](1), closures[1](2), closures[3](3))
