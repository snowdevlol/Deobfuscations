local f; do local x=10; if _G.flag then x=20 end; f=function(v) x=x+v;return x end end; _G.side=1; return f
