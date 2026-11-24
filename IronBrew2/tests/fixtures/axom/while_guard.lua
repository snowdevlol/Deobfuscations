local i, sum = 0, 0
while i < 8 do
  i = i + 1
  if i % 3 ~= 0 then
    sum = sum + i
    print('kept', i)
  end
end
print('sum', sum)
