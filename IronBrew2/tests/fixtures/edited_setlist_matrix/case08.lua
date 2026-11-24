local function f(x) return x,2 end; local a={f(nil)};local b={f(4)};print('v',#a,a[2],#b,b[1],b[2])
