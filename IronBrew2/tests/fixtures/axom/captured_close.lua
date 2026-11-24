local functions = {}
for i = 1, 3 do
  local x = i * 2
  functions[i] = function() return x end
end
print(functions[1](), functions[2](), functions[3]())
