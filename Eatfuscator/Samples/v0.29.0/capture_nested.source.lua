local x=7; local function f() local function g() return x end; return g end; print(f()())
