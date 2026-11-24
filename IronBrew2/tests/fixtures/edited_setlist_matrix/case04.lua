local function f(x) print('inside');return x,2 end;local a={f(nil)};print('after',#a,a[2])
