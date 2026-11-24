local function f(x) return x,2 end; for i=1,3 do local a={f(nil)};print('v',i,#a,a[2]) end
