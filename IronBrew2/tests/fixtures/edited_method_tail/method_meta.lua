local o=setmetatable({x=5},{__index=function(t,k)
    print('lookup',k)
    return function(self,a,b) print('method',self.x,a,b); return a end
end})
local function f() return o:m(nil,3) end
print(f())
