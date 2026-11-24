local function f(x) if x<0 then return "neg" elseif x==0 then return "zero" else return "pos" end end; print("branch",f(-1),f(0),f(8))
