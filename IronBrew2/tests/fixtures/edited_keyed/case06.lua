g='k';local function f(x) g='z';return x,2 end;local a={[g]=4,f(nil)};print('v',a.k,a.z,a[2],g)
