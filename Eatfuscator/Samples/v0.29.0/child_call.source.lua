local function apply(f,x) local y=f(x); return y end; local function id(x) return x end; print(apply(id,7))
