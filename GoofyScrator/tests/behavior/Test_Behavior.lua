local log={}; local obj={n=1}
function obj:add(x,...) log[#log+1]=select('#',...); self.n=self.n+x; return self.n,... end
local function capture(...) return {n=select('#',...),...} end
local r=capture(obj:add(2,nil,9)); local ok,err=pcall(function() error('expected',0) end)
assert(r.n==3 and r[1]==3 and r[2]==nil and r[3]==9 and not ok and err=='expected')
return r.n,r[1],r[2],r[3],obj.n,ok,err,table.concat(log,',')
