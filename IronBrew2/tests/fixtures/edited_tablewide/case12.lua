local n=0;local function f(x) n=n+1;return x,n end;for i=1,2 do local a={i,f(nil)};print('v',#a,a[1],a[2],a[3],n) end
