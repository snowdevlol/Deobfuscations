local function f(x) print('inside');return x,2 end;local a={1,f(nil)};print('after',#a,a[1],a[2],a[3])
