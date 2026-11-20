local log={}; local mt={__index=function(_,k) log[#log+1]='get:'..k; return 7 end,
__newindex=function(t,k,v) log[#log+1]='set:'..k; rawset(t,k,v) end}
local t=setmetatable({},mt); local v=t.missing; t.value=v
assert(getmetatable(t)==mt and t.value==7)
return v,t.value,table.concat(log,','),getmetatable(t)==mt
