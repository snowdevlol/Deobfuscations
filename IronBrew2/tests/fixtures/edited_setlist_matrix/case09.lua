local function f(x) return x,2 end; local function make(x) return {f(x)} end; local a=make(nil);print('v',#a,a[2])
