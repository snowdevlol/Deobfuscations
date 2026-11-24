local function outer(x) local n=x; return function(y) n=n+y; return n end end; local a,b=outer(1),outer(10); print("closure",a(2),b(3),a(5))
