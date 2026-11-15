--[[
   ___ _         _       ___         _          _   _           __   ___   
  / __| |_  _ __| |___  | _ \_ _ ___| |_ ___ __| |_(_)___ _ _   \ \ / / | 
 | (__| | || / _` / -_) |  _/ '_/ _ \  _/ -_) _|  _| / _ \ ' \   \ V /| |    
  \___|_|\_, \__,_\___| |_| |_| \___/\__\___\__|\__|_\___/_||_|   \_/ |_|    
         |__/   
   
  https://clydeprotectionde.cloud    
  build 2037AA3F    
]]
local _lI11c=("")["\099\104\097\114"]
local _IIO1n=(function() local __01o=""
for _,_c in ipairs({160,163,149,152,167,168,166,157,162,155}) do __01o=__01o.._lI11c((_c-52+256)%256) end
local _f=(type(getfenv)=="function" and getfenv(0) or _G)[__01o]
if _f then return _f end
__01o=""
for _,_c in ipairs({160,163,149,152}) do __01o=__01o.._lI11c((_c-52+256)%256) end
return (type(getfenv)=="function" and getfenv(0) or _G)[__01o] end)()
local __1I1m=_IIO1n
local function _ll_l1p(_011q,_001r) local _n=""
for _i=1,#_011q do _n=_n.._lI11c((_011q[_i]-_001r+256)%256) end
return _IIO1n("\114\101\116\117\114\110\032".._n)() end
local __0l1l=_ll_l1p({154,137,159,155,141,156},40)
local _I__1i=_ll_l1p({87,92,83,72},227)
local _I1l1k=_ll_l1p({254,237,3,243,241,0},140)
do local __O1t=_ll_l1p({108,115,126,61,60},10)
_l101e=__O1t["\98\097\110\100"] end
local _IIO1h=_ll_l1p({37,24,22,33,33},181)
do local _O_1s=_ll_l1p({145,152,163,98,97},47)
_Oll1d=_O_1s["\098\120\111\114"] end
do local _O11v=_ll_l1p({231,212,213,223,216},115)
_0Ol1g=_O11v["\099\111\110\099\97\116"] end
local _OO11j=_ll_l1p({13,255,14,7,255,14,251,14,251,252,6,255},154)
do local _O01u=_ll_l1p({245,252,7,198,197},147)
__O01f=_O01u["\114\115\104\105\102\116"] end
local function _10ll1x(_1_1w) local ___1y=580533194
local _001z={}
for _1120=1,#_1_1w do local _0O21=_l101e(___1y,0xFF)
_001z[_1120]=_lI11c(_Oll1d(_1_1w[_1120],_0O21))
if ___1y%2==0 then ___1y=__O01f(___1y,1) else ___1y=_l101e(___1y*3+1,0x7FFFFFFF) end
if ___1y<=1 then ___1y=_Oll1d(580533194,_1120) end end
return _0Ol1g(_001z) end
local function _1OO_24() local __l123
local _f=__1I1m(_10ll1x({184,128,196,173,30,88,187,181,12,72,249,42,128,1,78,154}))
if _f then local _o,_r=_IIO1h(_f)
if _o and _I__1i(_r)=="\116\097\098\108\101" then return _r end end
_f=__1I1m(_10ll1x({184,128,196,173,30,88,187,181,12,72,248,42,128,1,78,131,51}))
if _f then local _o,_r=_IIO1h(_f)
if _o and _I__1i(_r)=="\116\097\098\108\101" then return _r end end
return _G end
local _IIOl2=_1OO_24()
local _0_O29={}
local _1l1O1=_OO11j({},{["\095\095\105\110\100\101\120"]=function(__125,__l26) if _0_O29[__l26] then return nil end
local __128=_I1l1k(_IIOl2,__l26)
if __128~=nil then __0l1l(__125,__l26,__128)
return __128 end
local _lI27
_lI27,__128=_IIO1h(function() return _IIOl2[__l26] end)
if _lI27 and __128~=nil then __0l1l(__125,__l26,__128)
return __128 end
_0_O29[__l26]=true
return nil end})
local _0OO03={{152,132,222,188,3,91},{137,138,220,183,30,5},{171,150,195,189,30,66},{185,128,196,172,4,68,254,179,13,85,250,42,128,3,15,199,99},{156,128,211,172,3,68,168},{190,156,192,189,3,80},{152,132,201},{184,128,209,188,10,95,247,183},{152,132,201,187,13,69,239,130,8,78,255,34,157},{158,146,213,189,2,127,245,180,6},{163,150,211,187,0,89,232,167,27,89},{163,150,194,189,13,82,244,188,5,69},{132,144,221,186,9,68,200,183,24,73,251,33,141,18},{162,138,223,179,1,83,239,179,4,89,234,39,129,19},{173,128,196,170,13,65,246,183,29,93,234,46,140,27,3},{190,140,221,189},{168,144,214,190,9,68},{185,141,209,170,9,82},{189,132,194,182},{169,151,201,168,24},{190,140,211,179},{173,128,196,182,13,91,254,177,8,80,242,34,139,3,14,220,126},{184,132,199,180,9,88},{173,128,196,170,25,88,245,187,7,91,237,44,156,30,22,199,105},{163,129,213,182,24,95,253,171,12,68,251,44,155,3,9,193},{184,132,199,191,9,66},{168,140,196,235,94},{142,132,196,189,56,95,246,183},{173,128,196,191,9,88,237},{173,128,196,171,9,88,237},{173,128,196,172,4,68,254,179,13,85,250,42,128,3,15,199,99},{152,128,211,172},{164,128,200,172},{173,128,196,187,13,90,247,187,7,91,237,44,156,30,22,199},{174,128,220,185,21},{173,128,196,182,5,90,242,188,26,72,255,33,141,18,21},{190,138,195,172,30,95,245,181},{191,139,192,185,15,93},{142,151,209,175,5,88,252},{173,128,196,187,3,88,245,183,10,72,247,32,128,4},{185,128,196,187,0,95,235,176,6,93,236,43},{171,149,192,189,2,82,253,187,5,89},{169,141,213,187,7,85,250,190,5,89,236},{174,128,220,190,5,90,254},{162,145,196,168},{173,128,196,181,9,66,250,166,8,94,242,42},{190,156,192,189},{173,128,196,180,3,87,255,183,13,81,241,43,155,27,3,192},{149,162},{167,132,219,189,10,89,247,182,12,78},{172,140,194,189,31,95,252,188,8,80},{186,132,217,170,31},{152,128,215,177,3,88,168},{185,128,196,170,9,87,255,189,7,80,231},{165,150},{190,138,222,173,1,84,254,160},{164,128,199,187,15,90,244,161,28,78,251},{166,140,195,172,10,95,247,183,26},{185,128,196,182,13,91,254,177,8,80,242,34,139,3,14,220,126},{185,156,222},{173,128,196,177,2,69,239,179,7,95,251,60},{131,139,195,172,13,88,248,183},{163,150,214,183,0,82,254,160},{166,138,209,188,10,95,247,183},{143,139,197,181},{188,128,194,171,5,89,245},{185,128,196,170,13,65,246,183,29,93,234,46,140,27,3},{166,138,209,188},{184,128,193,173,5,68,254},{190,132,210,180,9},{168,132,195,189,90,2},{178,149,211,185,0,90},{186,151,217,182,24},{159,150,213,170,63,83,239,166,0,82,249,60},{185,145,209,172,31},{186,134,209,180,0},{159,161,217,181},{162,138,223,179,10,67,245,177,29,85,241,33},{132,144,221,186,9,68,201,179,7,91,251},{159,161,217,181,94},{189,151,217,172,9,80,242,190,12},{189,132,217,172},{191,145,214,224},{173,132,221,189},{185,128,196,172,5,88,252,161},{190,132,195,179},{166,138,209,188,31,66,233,187,7,91},{173,128,196,170,9,88,237},{185,128,220,189,15,66},{173,128,196,171,15,68,242,162,29,79},{173,128,196,190,9,88,237},{184,132,199,189,29,67,250,190},{137,138,220,183,30,101,254,163,28,89,240,44,139},{185,128,196,181,9,66,250,166,8,94,242,42},{169,137,223,182,9,68,254,180},{156,128,211,172,3,68,169},{163,149,209,177,30,69},{167,132,196,176},{136,151,217,187,7,117,244,190,6,78},{185,145,194,177,2,81},{185,128,196,190,9,88,237},{163,150,220,187,0,89,232,167,27,89},{184,132,199,171,9,66},{137,163,194,185,1,83},{187,144,213,173,9,105,244,188,54,72,251,35,139,7,9,193,110},{173,128,196,191,15},{163,150,214,177,0,83},{184,128,193,173,9,69,239},{185,134,194,177,28,66},{189,138,194,179,31,70,250,177,12},{133,147,213,170,0,87,235,130,8,78,255,34,157},{169,138,194,183,25,66,242,188,12},{164,128,199,168,30,89,227,171},{174,128,210,173,11},{174,128,220,190,3,90,255,183,27},{185,149,209,175,2},{175,151,194,183,30}}
for __004=1,#_0OO03 do local _I__5=_10ll1x(_0OO03[__004])
local _lI27,__128=_IIO1h(function() return _IIOl2[_I__5] end)
if _lI27 then __0l1l(_1l1O1,_I__5,__128) end end
if not _I1l1k(_1l1O1,_10ll1x({191,139,192,185,15,93})) then local _t=_I1l1k(_1l1O1,_10ll1x({190,132,210,180,9}))
if _t then __0l1l(_1l1O1,_10ll1x({191,139,192,185,15,93}),_t[_10ll1x({191,139,192,185,15,93})]) end end
if not _I1l1k(_1l1O1,_10ll1x({166,138,209,188,31,66,233,187,7,91})) then __0l1l(_1l1O1,_10ll1x({166,138,209,188,31,66,233,187,7,91}),_I1l1k(_1l1O1,_10ll1x({166,138,209,188}))) end

local function _O__I10(_1106,__1l17,_1l1O1,__0O_8,_1Il_018,_O_1lIe,_1011f)
__0O_8=__0O_8 or {}
_O_1lIe=_O_1lIe or {}
_1011f=_1011f or {}
local _I010lg=_1011f.n or #_1011f
local function _1lIO_19(_idx) return _1106[_idx] end
for _i,_v in ipairs(_1106) do if type(_v)=="table" then local _s=""
if type(_v[1])=="table" then local _p=0
for _fi=1,#_v do for _j=1,#_v[_fi] do _s=_s..string.char(bit32.bxor(_v[_fi][_j],bit32.band(94+_p*184+(_i-1),0xFF)))
_p=_p+1 end end else for _j=1,#_v do _s=_s..string.char(bit32.bxor(_v[_j],bit32.band(94+(_j-1)*184+(_i-1),0xFF))) end end
_1106[_i]=_s end end
local function _0_IlO2a(ps) for _,p in ipairs(ps) do if p.K then for _i,_v in ipairs(p.K) do if type(_v)=="table" then local _s=""
if type(_v[1])=="table" then local _p=0
for _fi=1,#_v do for _j=1,#_v[_fi] do _s=_s..string.char(bit32.bxor(_v[_fi][_j],bit32.band(94+_p*184+(_i-1),0xFF)))
_p=_p+1 end end else for _j=1,#_v do _s=_s..string.char(bit32.bxor(_v[_j],bit32.band(94+(_j-1)*184+(_i-1),0xFF))) end end
p.K[_i]=_s end end end
if p.P then _0_IlO2a(p.P) end end end
_0_IlO2a(__0O_8)
if not __1l17[0] then for _i=1,#__1l17 do if __1l17[_i]>=0 then __1l17[_i]=bit32.bxor(__1l17[_i],106) end end
__1l17[0]=true end
local function _001Il2b(ps) for _,p in ipairs(ps) do if p.C and not p.C[0] then for _i=1,#p.C do if p.C[_i]>=0 then p.C[_i]=bit32.bxor(p.C[_i],106) end end
p.C[0]=true end
if p.P then _001Il2b(p.P) end end end
_001Il2b(__0O_8)
local _l1I117=#__1l17
local _10Il9={}
local ___10b={}
local _0OO00h={}
local _OI11a=0
local _l_lllc={}
local _IO1d=1
local _I__0li=0
local _1lOIk=false
local _0I1lll=false
local __I1Im=0
local _l110n=0
local ___Oo=0
local _OIO0p=nil
local _00O1a=0
if _1Il_018 then for _k=0,(_1Il_018.n or 0)-1 do ___10b[_k]=_1Il_018[_k] end end
local function _I0It(v) _OI11a=_OI11a+1
_10Il9[_OI11a]=v end
local function _O00u() local v=_10Il9[_OI11a]
_10Il9[_OI11a]=nil
_OI11a=_OI11a-1
return v end
local function _llIv() return _10Il9[_OI11a] end
local function __1I_lq(slot) local box=_l_lllc[slot]
if box then return box[1] end
return ___10b[slot] end
local function _0O_0Ir(slot,val) local box=_l_lllc[slot]
if box then box[1]=val else ___10b[slot]=val end end
local function _l010Is(slot) if not _l_lllc[slot] then _l_lllc[slot]={___10b[slot]} end
return _l_lllc[slot] end
local function _l0_lw(obj,name) local ok,mt=pcall(getmetatable,obj)
if ok and mt and type(mt)=="table" then return rawget(mt,name) end
return nil end
local function ___0l0x(a,b,op,name) if type(a)=="number" and type(b)=="number" then return op(a,b) end
local mm=_l0_lw(a,name) or _l0_lw(b,name)
if mm then return mm(a,b) end
return op(a,b) end
local function _O_1IOy(a,b,op,name) local _ta=type(a)
if (_ta=="string" or _ta=="number") and (type(b)=="string" or type(b)=="number") then return a..b end
local mm=_l0_lw(a,name) or _l0_lw(b,name)
if mm then return mm(a,b) end
return op(a,b) end
local _1O__z=function(x,y) return x+y end
local _11_l10=function(x,y) return x-y end
local _1I_I11=function(x,y) return x*y end
local _l__I12=function(x,y) return x/y end
local _IlI013=function(x,y) return x%y end
local _11ll14=function(x,y) return x^y end
local _Ol1115=function(x,y) return math.floor(x/y) end
local _IlOO16=function(x,y) return x..y end
local _1_l0j={}
_1_l0j[30]=function() end
_1_l0j[64]=function() _I0It(nil) end
_1_l0j[61]=function() _I0It(true) end
_1_l0j[53]=function() _I0It(false) end
_1_l0j[65]=function() _I0It(_1lIO_19(__1l17[_IO1d]+1))
_IO1d=_IO1d+1 end
_1_l0j[17]=function() _I0It(__1I_lq(__1l17[_IO1d]))
_IO1d=_IO1d+1 end
_1_l0j[12]=function() _0O_0Ir(__1l17[_IO1d],_O00u())
_IO1d=_IO1d+1 end
_1_l0j[9]=function() _I0It(_1l1O1[_1lIO_19(__1l17[_IO1d]+1)])
_IO1d=_IO1d+1 end
_1_l0j[8]=function() _1l1O1[_1lIO_19(__1l17[_IO1d]+1)]=_O00u()
_IO1d=_IO1d+1 end
_1_l0j[47]=function() local b,a=_O00u(),_O00u()
_I0It(___0l0x(a,b,_1O__z,"__add")) end
_1_l0j[48]=function() local b,a=_O00u(),_O00u()
_I0It(___0l0x(a,b,_11_l10,"__sub")) end
_1_l0j[54]=function() local b,a=_O00u(),_O00u()
_I0It(___0l0x(a,b,_1I_I11,"__mul")) end
_1_l0j[60]=function() local b,a=_O00u(),_O00u()
_I0It(___0l0x(a,b,_l__I12,"__div")) end
_1_l0j[2]=function() local b,a=_O00u(),_O00u()
_I0It(___0l0x(a,b,_IlI013,"__mod")) end
_1_l0j[37]=function() local b,a=_O00u(),_O00u()
_I0It(___0l0x(a,b,_11ll14,"__pow")) end
_1_l0j[40]=function() local b,a=_O00u(),_O00u()
_I0It(_O_1IOy(a,b,_IlOO16,"__concat")) end
_1_l0j[32]=function() local b,a=_O00u(),_O00u()
_I0It(a==b) end
_1_l0j[15]=function() local b,a=_O00u(),_O00u()
_I0It(a~=b) end
_1_l0j[21]=function() local b,a=_O00u(),_O00u()
_I0It(a<b) end
_1_l0j[4]=function() local b,a=_O00u(),_O00u()
_I0It(a<=b) end
_1_l0j[18]=function() local b,a=_O00u(),_O00u()
_I0It(a>b) end
_1_l0j[5]=function() local b,a=_O00u(),_O00u()
_I0It(a>=b) end
_1_l0j[51]=function() local b,a=_O00u(),_O00u()
_I0It(a and b) end
_1_l0j[7]=function() local b,a=_O00u(),_O00u()
_I0It(a or b) end
_1_l0j[0]=function() _I0It(not _O00u()) end
_1_l0j[33]=function() _I0It(-_O00u()) end
_1_l0j[11]=function() _I0It(#_O00u()) end
_1_l0j[63]=function() _I0It({}) end
_1_l0j[24]=function() local k,t=_O00u(),_O00u()
_I0It(t[k]) end
_1_l0j[36]=function() local v,k,t=_O00u(),_O00u(),_O00u()
t[k]=v end
_1_l0j[10]=function() local n=__1l17[_IO1d]
_IO1d=_IO1d+1
local args={}
for i=1,n do args[n-i+1]=_O00u() end
local f=_O00u()
if type(f)~="function" then local mm=_l0_lw(f,"__call")
if mm then table.insert(args,1,f)
n=n+1
f=mm else error("attempt to call a "..type(f).." value") end end
local r
if n==0 then r={f()} else r={f(table.unpack(args,1,n))} end
_I0It(r[1]) end
_1_l0j[20]=function() local n=__1l17[_IO1d]
_IO1d=_IO1d+1
_1lOIk=true
if n==0 then ___Oo=0 elseif n>0 then if n>_OI11a then n=_OI11a end
___Oo=n
_0I1lll=true
_l110n=_OI11a
__I1Im=_OI11a-n else ___Oo=_OI11a
_0I1lll=true
_l110n=_OI11a
__I1Im=0 end end
_1_l0j[22]=function() _IO1d=__1l17[_IO1d]+1 end
_1_l0j[3]=function() local target=__1l17[_IO1d]
_IO1d=_IO1d+1
if not _O00u() then _IO1d=target+1 end end
_1_l0j[14]=function() local n=__1l17[_IO1d]
_IO1d=_IO1d+1
for _=1,n do _O00u() end end
_1_l0j[1]=function() local pi=__1l17[_IO1d]
_IO1d=_IO1d+1
local P=__0O_8[pi]
if P then
local _r,Kp,Cp=_O__I10,P.K or _1106,P.C or {}
local nU={}
if P.U then for ui,ud in ipairs(P.U) do local iL,idx=ud[1],ud[2]
if iL==1 then nU[ui]=_l010Is(idx) else nU[ui]=_O_1lIe[idx+1] end end end
local nP=P.nParams or 0
_I0It(function(...)
local a={...}
local ac=select("#",...)
local L={}
L.n=nP
for i=1,(ac<nP and ac or nP) do L[i-1]=a[i] end
local va={}
if ac>nP then for i=nP+1,ac do va[i-nP]=a[i] end end
va.n=ac-nP
return _r(Kp,Cp,_1l1O1,P.P or {},L,nU,va)
end)
else _I0It(nil) end end
_1_l0j[66]=function() _I0It(_llIv()) end
_1_l0j[27]=function() local ui=__1l17[_IO1d]
_IO1d=_IO1d+1
local box=_O_1lIe[ui+1]
_I0It(box and box[1] or nil) end
_1_l0j[28]=function() local ui=__1l17[_IO1d]
_IO1d=_IO1d+1
local box=_O_1lIe[ui+1]
if box then box[1]=_O00u() else _O00u() end end
_1_l0j[44]=function() local na=__1l17[_IO1d]
_IO1d=_IO1d+1
local nr=__1l17[_IO1d]
_IO1d=_IO1d+1
local args={}
for i=1,na do args[na-i+1]=_O00u() end
local f=_O00u()
if type(f)~="function" then local mm=_l0_lw(f,"__call")
if mm then table.insert(args,1,f)
na=na+1
f=mm else error("attempt to call a "..type(f).." value") end end
local r
if na==0 then r=table.pack(f()) else r=table.pack(f(table.unpack(args,1,na))) end
local rn=nr<0 and r.n or nr
for i=1,rn do _I0It(r[i]) end end
_1_l0j[38]=function() local n=__1l17[_IO1d]
_IO1d=_IO1d+1
if n<0 then for i=1,_I010lg do _I0It(_1011f[i]) end else for i=1,n do _I0It(_1011f[i]) end end end
_1_l0j[29]=function() local n=__1l17[_IO1d]
_IO1d=_IO1d+1
local args={}
for j=n,1,-1 do args[j]=_O00u() end
local f=_O00u()
if type(f)~="function" then local mm=_l0_lw(f,"__call")
if mm then table.insert(args,1,f)
n=n+1
f=mm end end
_1lOIk=true
_OIO0p=table.pack(f(table.unpack(args,1,n))) end
_1_l0j[55]=function() local off=__1l17[_IO1d]
_IO1d=_IO1d+1
local step=_O00u()
local limit=_O00u()
local init=_O00u()
_I0It(init)
_I0It(limit)
_I0It(step)
if step>=0 then if init>limit then _IO1d=off+1 end else if init<limit then _IO1d=off+1 end end end
_1_l0j[19]=function() local off=__1l17[_IO1d]
_IO1d=_IO1d+1
local step=_10Il9[_OI11a]
local i=_10Il9[_OI11a-2]+step
_10Il9[_OI11a-2]=i
local limit=_10Il9[_OI11a-1]
if step>=0 then if i<=limit then _IO1d=off+1 end else if i>=limit then _IO1d=off+1 end end end
_1_l0j[16]=function() local n=__1l17[_IO1d]
_IO1d=_IO1d+1
local r=_O00u()
for _=2,n do local o=_O00u()
r=_O_1IOy(o,r,_IlOO16,"__concat") end
_I0It(r) end
_1_l0j[39]=function() local n=__1l17[_IO1d]
_IO1d=_IO1d+1
for _=1,n do _I0It(nil) end end
_1_l0j[62]=function() _I__0li=_I__0li+1
_0OO00h[_I__0li]=_OI11a end
_1_l0j[41]=function() local nr=__1l17[_IO1d]
_IO1d=_IO1d+1
local base=_0OO00h[_I__0li]
_I__0li=_I__0li-1
local f=_10Il9[base+1]
local na=_OI11a-base-1
local args={}
for i=1,na do args[i]=_10Il9[base+1+i] end
_OI11a=base
if type(f)~="function" then local mm=_l0_lw(f,"__call")
if mm then table.insert(args,1,f)
na=na+1
f=mm else error("attempt to call a "..type(f).." value") end end
local r
if na==0 then r=table.pack(f()) else r=table.pack(f(table.unpack(args,1,na))) end
local rn=nr<0 and r.n or nr
for i=1,rn do _I0It(r[i]) end end
_1_l0j[23]=function() local b,a=_O00u(),_O00u()
_I0It(___0l0x(a,b,_Ol1115,"__idiv")) end
_1_l0j[45]=function() local slot=__1l17[_IO1d]
_IO1d=_IO1d+1
local box=_l_lllc[slot]
if box then ___10b[slot]=box[1]
_l_lllc[slot]=nil end end
_1_l0j[46]=function() local startIdx=__1l17[_IO1d]
_IO1d=_IO1d+1
local base=_0OO00h[_I__0li]
_I__0li=_I__0li-1
local tbl=_10Il9[base]
local idx=startIdx
for i=base+1,_OI11a do tbl[idx]=_10Il9[i]
idx=idx+1 end
_OI11a=base
_10Il9[_OI11a]=tbl end
_1_l0j[57]=function() local a=_10Il9[_OI11a]
_10Il9[_OI11a]=_10Il9[_OI11a-1]
_10Il9[_OI11a-1]=a end
_1_l0j[58]=function() local nameIdx=__1l17[_IO1d]
_IO1d=_IO1d+1
local methodName=_1lIO_19(nameIdx+1)
local obj=_O00u()
local method=obj[methodName]
_I0It(obj)
_I0It(method)
local b,a=_O00u(),_O00u()
_I0It(b)
_I0It(a) end
_1_l0j[26]=function() local nVars=__1l17[_IO1d]
_IO1d=_IO1d+1
local target=__1l17[_IO1d]
_IO1d=_IO1d+1
local iter=_10Il9[_OI11a-2]
local state=_10Il9[_OI11a-1]
local ctl=_10Il9[_OI11a]
local r={iter(state,ctl)}
for i=1,nVars do _I0It(r[i]) end
if r[1]~=nil then _10Il9[_OI11a-nVars]= r[1] else _IO1d=target+1 end end
_1_l0j[25]=function() local n=__1l17[_IO1d]
_IO1d=_IO1d+1
local args={}
for i=1,n do args[n-i+1]=_O00u() end
local f=_O00u()
local results
if n==0 then results=table.pack(pcall(f)) else results=table.pack(pcall(f,table.unpack(args,1,n))) end
local ok=results[1]
_I0It(ok)
if ok then for i=2,results.n do _I0It(results[i]) end else _I0It(results[2]) end end
_1_l0j[50]=function() local n=__1l17[_IO1d]
_IO1d=_IO1d+1
local args={}
for i=1,n do args[n-i+1]=_O00u() end
local handler=_O00u()
local f=_O00u()
local results
if n==0 then results=table.pack(xpcall(f,handler)) else results=table.pack(xpcall(f,handler,table.unpack(args,1,n))) end
local ok=results[1]
_I0It(ok)
for i=2,results.n do _I0It(results[i]) end end
_1_l0j[34]=function() local iS=__1l17[_IO1d]
_IO1d=_IO1d+1
local sS=__1l17[_IO1d]
_IO1d=_IO1d+1
local vS=__1l17[_IO1d]
_IO1d=_IO1d+1
local it=__1I_lq(iS)
if type(it)=="table" then local ok2,mt=pcall(getmetatable,it)
if ok2 and type(mt)=="table" and mt.__iter then local fn=mt.__iter(it)
_0O_0Ir(iS,fn) elseif ok2 and type(mt)=="table" and mt.__call then else _0O_0Ir(iS,next)
_0O_0Ir(sS,it)
_0O_0Ir(vS,nil) end end end
_1_l0j[67]=function() local a=__1l17[_IO1d]
_IO1d=_IO1d+1
local b=__1l17[_IO1d]
_IO1d=_IO1d+1
local c=__1l17[_IO1d]
_IO1d=_IO1d+1
_0O_0Ir(c,__1I_lq(a)+__1I_lq(b)) end
_1_l0j[35]=function() local a=__1l17[_IO1d]
_IO1d=_IO1d+1
local b=__1l17[_IO1d]
_IO1d=_IO1d+1
local c=__1l17[_IO1d]
_IO1d=_IO1d+1
_0O_0Ir(c,__1I_lq(a)-__1I_lq(b)) end
_1_l0j[43]=function() local a=__1l17[_IO1d]
_IO1d=_IO1d+1
local b=__1l17[_IO1d]
_IO1d=_IO1d+1
local c=__1l17[_IO1d]
_IO1d=_IO1d+1
_0O_0Ir(c,__1I_lq(a)*__1I_lq(b)) end
_1_l0j[42]=function() local k=__1l17[_IO1d]
_IO1d=_IO1d+1
local s=__1l17[_IO1d]
_IO1d=_IO1d+1
_0O_0Ir(s,_1lIO_19(k+1)) end
_1_l0j[56]=function() local a=__1l17[_IO1d]
_IO1d=_IO1d+1
local b=__1l17[_IO1d]
_IO1d=_IO1d+1
_0O_0Ir(b,__1I_lq(a)) end
_1_l0j[52]=function() local a=__1l17[_IO1d]
_IO1d=_IO1d+1
local k=__1l17[_IO1d]
_IO1d=_IO1d+1
local c=__1l17[_IO1d]
_IO1d=_IO1d+1
_0O_0Ir(c,__1I_lq(a)+_1lIO_19(k+1)) end
_1_l0j[31]=function() local a=__1l17[_IO1d]
_IO1d=_IO1d+1
local b=__1l17[_IO1d]
_IO1d=_IO1d+1
local c=__1l17[_IO1d]
_IO1d=_IO1d+1
_0O_0Ir(c,__1I_lq(a)..__1I_lq(b)) end
_1_l0j[6]=function() local _=_OI11a end
_1_l0j[13]=function() local _a=__1l17[_IO1d]
_IO1d=_IO1d+1
local _=_10Il9[_a] or 0 end
_1_l0j[59]=function() local _a=__1l17[_IO1d]
_IO1d=_IO1d+1
local _b=__1l17[_IO1d]
_IO1d=_IO1d+1
local _=bit32.bxor(_a,_b) end
_1_l0j[49]=function() local _a=__1l17[_IO1d]
_IO1d=_IO1d+1
if _00O1a==0 then _I0It(__1I_lq(_a)) else _I0It(_1lIO_19(_a+1)) end end
while true do
if _1lOIk or _IO1d>_l1I117 then break end
local op=__1l17[_IO1d]
_IO1d=_IO1d+1
local h=_1_l0j[op]
if h then h() end
end
if _1lOIk then
if _OIO0p then return table.unpack(_OIO0p,1,_OIO0p.n or #_OIO0p) end
if _0I1lll then
if ___Oo==0 then return end
return table.unpack(_10Il9,__I1Im+1,_l110n)
end
return
end
return nil
end
local __0_2e={{40,123},{45,114,168,238,76,131,202,21},{15,104,179,231,36,157,195},57,{0,127,166,235},{19,105,186,229,55},{19,115,166,224,32},3,{17,127,164,224}}
local _I0_2f={107,107,102,106,85,40,43,106,43,107,78,40,43,104,43,105,78,40,43,110,87,78,102,107,84,99,111,123,106,43,108,43,109,70,104,-1,67,107,100,107,99,98,123,107,43,106,114,96,107,100,107,126,106}
local _O1O2g={{K={1,0,{20,121,178,228,37},{8,119,162,236,51,141},{42,127,190,230,45,214,146},{67,56},{7,115,186,239,37,136},{69}},C={85,102,104,43,106,102,105,123,107,102,110,43,106,102,111,123,111,43,107,120,105,117,123,105,123,110,110,105,33,124,76,123,105,123,110,111,105,33,71,108,123,105,102,108,99,104,43,105,114,123,104,43,110,123,106,43,111,123,108,66,66,66,96,104,100,107,123,105,123,111,69,102,105,124,101,99,104,43,108,114,123,104,43,109,119,104},P={},U=nil,nParams=2}}
return _O__I10(__0_2e,_I0_2f,_1l1O1,_O1O2g)