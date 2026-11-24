local obj=setmetatable({}, {__call=function(_,x) return x+1,x+2 end});local function f()return 8 end;print(obj(f()))
