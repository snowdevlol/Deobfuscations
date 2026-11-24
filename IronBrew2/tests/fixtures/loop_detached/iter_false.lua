local a={}
for k,v in ipairs({0,false,19}) do
    a[k]=function() return v end
end
print('values',a[1](),a[2](),a[3]())
