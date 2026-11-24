for i = -2, 2 do
  local a = 0
  if i < 1 then a = a + 1 end
  if i <= 0 then a = a + 2 end
  if i > -1 then a = a + 4 end
  if i >= 0 then a = a + 8 end
  if i == 1 then a = a + 16 end
  if i ~= -1 then a = a + 32 end
  print('c', i, a)
end
