local sum = 0
for i = 1, 4 do
  for j = 1, 3 do
    if (i + j) % 2 == 0 then sum = sum + i * j end
  end
end
print('sum', sum)
