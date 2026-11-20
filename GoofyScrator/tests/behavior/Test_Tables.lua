local data={a=1,b=2}; local alias=data
local function remove(k) data[k]=nil end
local function count() local n=0; for _ in pairs(data) do n=n+1 end; return n end
remove('a'); local n=count(); alias.c=3
assert(alias==data and n==1 and count()==2)
return n, count(), data.a, data.b, data.c, alias==data
