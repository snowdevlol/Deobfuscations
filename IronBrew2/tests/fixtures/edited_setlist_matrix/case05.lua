local function f(x) select=function() return 99 end;return x,2 end;local a={f(nil)};print('after',#a,a[2])
