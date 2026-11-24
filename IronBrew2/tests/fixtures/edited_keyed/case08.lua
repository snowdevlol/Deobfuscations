local function f(x) return x,2 end; for i=1,3 do local a={x=i,f(nil)};print('v',a.x,#a,a[2]) end
