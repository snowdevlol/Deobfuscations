local function f() return nil,2 end
local a={f()}
print('length',#a,a[1],a[2])
