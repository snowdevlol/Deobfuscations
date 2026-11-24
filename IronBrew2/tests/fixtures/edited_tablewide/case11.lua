local function f(...) return ... end;local a={1,2,f(nil,4,nil)};print('v',#a,a[1],a[2],a[3],a[4],a[5])
