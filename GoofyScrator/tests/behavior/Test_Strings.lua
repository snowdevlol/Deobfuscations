local s='a\000b\255'; local t=string.reverse(s)
assert(#s==4 and string.byte(t,1)==255 and string.byte(t,3)==0)
return s,t,#s,string.sub(s,2,3)
