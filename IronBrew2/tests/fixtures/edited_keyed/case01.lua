local function f(x) return x,2 end;local a={x=9,1,f(nil)};print('v',#a,a.x,a[1],a[2],a[3])
