local a={};for i=1,3 do local x=i; a[i]=function() x=x+1;return x end end; print(a[1](),a[2](),a[1]())
