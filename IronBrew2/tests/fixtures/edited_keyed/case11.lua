local function f(x) return x,2 end;local a={x=9,f(nil)};a.x=10;print('v',a.x,#a,a[2])
