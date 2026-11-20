local log={}; local function effect() log[#log+1]='effect'; return true end
local a=false and effect(); local b=true or effect(); local c=true and effect()
local ok,err=pcall(function() if c then error('guard',0) end end)
assert(a==false and b==true and c==true and not ok and err=='guard')
return a,b,c,ok,err,table.concat(log,',')
