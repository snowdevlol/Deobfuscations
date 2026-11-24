local f
for i = 1, 3 do
  local value = i
  if i == 1 then
    f = function() value = value + 10; return value end
  end
end
local value = 100
print('values', f(), value, f())
