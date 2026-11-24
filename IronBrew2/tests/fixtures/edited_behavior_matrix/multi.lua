local function pair(x) return x,x+1,nil end; local a,b,c=pair(5); print("multi",a,b,c,select("#",pair(3)))
