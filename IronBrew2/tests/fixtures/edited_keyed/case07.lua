local function f(x) return x,2 end;local a={x=9,f(nil)};local function get() return a.x,a[2] end;print('v',get())
