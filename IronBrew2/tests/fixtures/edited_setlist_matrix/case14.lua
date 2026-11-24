local function f(x) return x,2 end;local a={f(nil)};print('v',#a,a[2]);local b={x=1,f(nil)};print(b.x,b[2])
