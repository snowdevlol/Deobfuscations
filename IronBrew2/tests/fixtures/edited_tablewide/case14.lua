local t=setmetatable({},{__add=function(x,y) print('add');return 42 end});local a={t+1,2,3};print('v',a[1],a[2],a[3])
