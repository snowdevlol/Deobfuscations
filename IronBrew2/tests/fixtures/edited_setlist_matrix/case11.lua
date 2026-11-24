local function f(x) return x,2 end;local a={f(nil)};local function get() return a[2] end;print('v',#a,get())
