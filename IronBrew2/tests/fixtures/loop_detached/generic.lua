local a={}
for k,v in ipairs(values) do
    a[k]=function() return v end
end
print('values',a[1](),a[2](),a[3]())
