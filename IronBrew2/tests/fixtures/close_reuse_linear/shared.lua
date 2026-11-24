local f,g; do local x=20; f=function(v) x=x+v;return x end; g=function() return x end end; local x=99; print('result',f(2),g(),x)
