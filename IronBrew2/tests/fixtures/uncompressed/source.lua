local total = 0
for i = 1, 5 do
  local value = i * 7 + 3
  total = total + value
  print("round", i, value)
end
print("total", total)
