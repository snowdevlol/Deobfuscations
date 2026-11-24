local obj={x=5};function obj:f(a,b,...) print(self.x,a,b,select('#',...),...) end;local function g() return 1,nil,3 end;obj:f(9,g())
