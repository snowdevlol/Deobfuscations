local function f() print('call'); return 3,4 end
local a={f()}
print('after')
print('value',a[1])
