local function f(...) local n=select("#",...); local a,b,c=...; return n,a,b,c end; print("vararg",f(2,nil,4))
