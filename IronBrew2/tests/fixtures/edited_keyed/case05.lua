unpack=function(t,s,e) print('alloc');return 4,5,6 end;local function f(x) print('f');return x,2 end;local a={x=9,f(nil)};print('v',#a,a.x,a[1],a[2],a[3])
