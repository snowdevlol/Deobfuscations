local f; do local x=10; if _G.flag then x=20 end; f=function(v) x=x+v; local function g() return x end; return g() end end; return f
