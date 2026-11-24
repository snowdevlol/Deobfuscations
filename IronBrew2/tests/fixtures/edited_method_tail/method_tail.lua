local o={x=5};function o:m(a,b) print('m',self.x,a,b);return a end;local function f() return o:m(nil,3) end; print(f())
