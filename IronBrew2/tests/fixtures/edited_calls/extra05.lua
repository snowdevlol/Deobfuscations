local function f(...) return ... end;local function g(...) return f(...) end;print(g(1,nil,3))
