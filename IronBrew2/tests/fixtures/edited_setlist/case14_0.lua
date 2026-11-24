local function f(...) print('v',select('#',...),...) end;f();f(nil);f(nil,nil)
