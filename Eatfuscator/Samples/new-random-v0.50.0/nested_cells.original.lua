local function counter(x) return function() x=x+1; return x end end; local a=counter(10); local b=counter(20); print(a(), b(), a())
