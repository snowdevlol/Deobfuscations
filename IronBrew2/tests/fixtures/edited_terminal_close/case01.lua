local f; do local x=10; if _G.flag then x=20 else x=30 end; f=function(v) x=x+v; return x end end; return f
