local a={}
for k,v in ipairs({3,5,7}) do
    a[k]=function(n) v=v+n; return k,v end
end
local x,y=a[1](2); print('one',x,y)
x,y=a[2](3); print('two',x,y)
x,y=a[1](1); print('one',x,y)
