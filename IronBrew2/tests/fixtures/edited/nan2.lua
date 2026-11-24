local x = 0 / 0
local count = 0
if x < 0 then count = count + 1 end
if x >= 0 then count = count + 2 end
if x <= 0 then count = count + 4 end
if x > 0 then count = count + 8 end
print('nan', count)
