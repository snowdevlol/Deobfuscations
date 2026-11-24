unpack=function(t,s,e) print('unpack',s,e);return 9,8,7,6 end;local function f(x) return x,2 end;local a={1,f(nil)};print('v',#a,a[1],a[2],a[3],a[4])
