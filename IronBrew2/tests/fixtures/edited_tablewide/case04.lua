local g=10;local function f(x) g=20;return x,2 end;local a={g,f(nil)};print('v',#a,a[1],a[2],a[3],g)
