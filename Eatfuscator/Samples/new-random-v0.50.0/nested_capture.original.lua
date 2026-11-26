local function make(x) return function() return function() return x end end end; local a=make("arena"); local b=a(); print(b())
