local f; do local x=10; if _G.flag then x=20 end; local g=function(v) x=x+v;return x end; f=function(v) return g(v)+g(v) end end; return f
