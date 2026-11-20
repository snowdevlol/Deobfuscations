local function factory()
  local value=0
  return function(n) value=value+n; return value end, function() return value end
end
local a,b=factory(); local c=factory()
local x=a(2); local y=b(); local z=c(4); local w=a(3)
assert(y==2 and z==4 and w==5)
return x,y,z,w,b()
