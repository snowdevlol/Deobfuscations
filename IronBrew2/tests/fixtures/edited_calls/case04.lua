local function f(...) local a,b,c=...; print('args',a,b,c);return a,b,c end
print(f(1,nil,3))
