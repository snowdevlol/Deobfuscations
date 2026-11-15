--[[
   ___ _         _       ___         _          _   _           __   ___  
  / __| |_  _ __| |___  | _ \_ _ ___| |_ ___ __| |_(_)___ _ _   \ \ / / |  
 | (__| | || / _` / -_) |  _/ '_/ _ \  _/ -_) _|  _| / _ \ ' \   \ V /| |    
  \___|_|\_, \__,_\___| |_| |_| \___/\__\___\__|\__|_\___/_||_|   \_/ |_| 
         |__/  
    
  https://clydeprotectionde.cloud    
  build 5D305374 
]]
local _O001c=("")["\099\104\97\114"]
local _00_1n=(function() local _ll1o=""
for _,_c in ipairs({223,226,212,215,230,231,229,220,225,218}) do _ll1o=_ll1o.._O001c((_c-115+256)%256) end
local _f=(type(getfenv)=="function" and getfenv(0) or _G)[_ll1o]
if _f then return _f end
_ll1o=""
for _,_c in ipairs({223,226,212,215}) do _ll1o=_ll1o.._O001c((_c-115+256)%256) end
return (type(getfenv)=="function" and getfenv(0) or _G)[_ll1o] end)()
local _lOI1m=_00_1n
local function _10ll1p(__I1q,_Ol1r) local _n=""
for _i=1,#__I1q do _n=_n.._O001c((__I1q[_i]-_Ol1r+256)%256) end
return _00_1n("\114\101\116\117\114\110\032".._n)() end
local _I0I1h=_10ll1p({26,13,11,22,22},170)
local _0II1i=_10ll1p({36,41,32,21},176)
local _lI01j=_10ll1p({192,178,193,186,178,193,174,193,174,175,185,178},77)
do local __O1v=_10ll1p({219,200,201,211,204},103)
__111g=__O1v["\099\111\110\99\97\116"] end
local _ll11k=_10ll1p({37,20,42,26,24,39},179)
do local _Ol1s=_10ll1p({249,0,11,202,201},151)
_I0_1d=_Ol1s["\98\120\111\114"] end
local _lI11l=_10ll1p({111,94,116,112,98,113},253)
do local _O_1u=_10ll1p({4,11,22,213,212},162)
_0O01f=_O_1u["\114\115\104\105\102\116"] end
do local __l1t=_10ll1p({202,209,220,155,154},104)
_l_O1e=__l1t["\98\097\110\100"] end
local function _1_0I1x(_0I1w) local _0I1y=224736490
local _1_1z={}
for _0O20=1,#_0I1w do local _1O21=_l_O1e(_0I1y,0xFF)
_1_1z[_0O20]=_O001c(_I0_1d(_0I1w[_0O20],_1O21))
if _0I1y%2==0 then _0I1y=_0O01f(_0I1y,1) else _0I1y=_l_O1e(_0I1y*3+1,0x7FFFFFFF) end
if _0I1y<=1 then _0I1y=_I0_1d(224736490,_0O20) end end
return __111g(_1_1z) end
local _llO24=nil
do local _11O22,_OlO23=_I0I1h(function() return _lOI1m(_1_0I1x({152,16,20,197,170,130,214,28,23,205,75,243,37,148,89,125}))() end)
if _11O22 and _0II1i(_OlO23)=="\116\097\098\108\101" then _llO24=_OlO23 end end
if not _llO24 then local _11O22,_OlO23=_I0I1h(function() return _lOI1m(_1_0I1x({152,16,20,197,170,130,214,28,23,205,74,243,37,148,89,100,3}))() end)
if _11O22 and _0II1i(_OlO23)=="\116\097\098\108\101" then _llO24=_OlO23 end end
local _0O0I2=_llO24 or _G
local ___129={}
local _lIIl1=_lI01j({},{["\95\95\105\110\100\101\120"]=function(_IO25,_lO26) if ___129[_lO26] then return nil end
local _l028=_ll11k(_0O0I2,_lO26)
if _l028~=nil then _lI11l(_IO25,_lO26,_l028)
return _l028 end
local _1_27
_1_27,_l028=_I0I1h(function() return _0O0I2[_lO26] end)
if _1_27 and _l028~=nil then _lI11l(_IO25,_lO26,_l028)
return _l028 end
___129[_lO26]=true
return nil end})
local _10OO3={{190,2,5,213,182,165,152,29,29},{174,20,20,213,140,133,155,30},{153,12,14},{152,20,23,215,189,152},{137,26,18,223,173,152,159,21,23},{153,16,20,214,189,130,128},{141,16,20,195,187,158,159,11,6,202},{158,28,13,213},{153,16,20,194,189,141,146,20,28,213,85},{139,6,19,213,170,152},{131,6,6,217,180,137},{135,20,20,216},{136,28,20,131,234},{153,1,1,196,171},{152,16,17,197,189,159,130},{153,29,1,194,189,136},{140,28,18,213,171,133,145,21,19,213},{142,16,12,214,177,128,147},{154,7,9,222,172},{133,6},{169,26,12,223,170,191,147,10,7,220,66,245,46},{131,6,18,213,185,136,153,21,30,192},{158,28,3,219},{130,26,15,219,181,137,130,26,31,220,88,254,36,134},{132,16,23,211,187,128,153,8,7,203,73},{158,20,2,220,189},{184,20,14,212,183,129},{132,16,23,192,170,131,142,2},{141,16,20,220,183,141,146,30,22,212,67,242,62,142,20,39},{157,20,18,222},{141,16,20,211,185,128,154,18,28,222,95,245,57,139,1,32},{142,16,12,209,161},{158,12,16,213},{154,20,9,194,171},{188,16,3,196,183,158,197},{175,27,21,221},{157,7,9,196,189,138,159,23,23},{143,7,18,223,170},{152,16,1,212,190,133,154,30},{156,16,18,195,177,131,152},{141,16,20,196,176,158,147,26,22,208,72,243,37,150,24,32,83},{158,12,16,213,183,138},{153,5,1,199,182},{154,22,1,220,180},{131,6,12,211,180,131,133,14,0,220},{137,7,25,192,172},{158,20,19,219},{130,1,20,192},{141,16,20,195,189,130,128},{153,16,20,196,176,158,147,26,22,208,72,243,37,150,24,32,83},{131,6,3,211,180,131,133,14,0,220},{141,16,20,217,182,159,130,26,28,218,73,229},{169,26,12,223,170,223},{141,16,20,222,185,129,147,24,19,213,64,251,46,150,25,59,78},{141,16,20,222,177,128,159,21,1,205,77,248,40,135,2},{153,16,20,211,180,133,134,25,29,216,94,242},{141,16,20,215,187},{136,20,19,213,238,216},{158,26,19,196,170,133,152,28},{134,26,1,212},{141,16,20,194,189,130,128},{153,16,20,222,185,129,147,24,19,213,64,251,46,150,25,59,78},{141,16,20,194,173,130,152,18,28,222,95,245,57,139,1,32,89},{191,6,5,194,139,137,130,15,27,215,75,229},{134,28,19,196,190,133,154,30,1},{153,1,18,217,182,139},{184,20,25,211,185,159,130,43,19,203,77,251,56},{191,49,9,221,234},{181,50},{152,20,23,195,189,152},{168,7,9,211,179,175,153,23,29,203},{132,16,24,196},{157,26,18,219,171,156,151,24,23},{146,5,3,209,180,128},{152,20,23,220,189,130},{153,22,18,217,168,152},{164,0,13,210,189,158,165,30,3,204,73,248,40,135},{184,16,3,196},{174,7,1,199,177,130,145},{152,16,17,197,177,158,147},{141,16,20,194,185,155,155,30,6,216,88,247,41,142,20},{191,49,9,221},{153,16,20,221,189,152,151,15,19,219,64,243},{153,16,20,196,177,130,145,8},{131,17,5,222,172,133,144,2,23,193,73,245,62,150,30,38},{142,16,12,214,183,128,146,30,0},{141,16,20,211,183,130,152,30,17,205,69,249,37,145},{165,3,5,194,180,141,134,43,19,203,77,251,56},{188,16,3,196,183,158,196},{134,26,1,212,190,133,154,30},{141,16,20,215,189,130,128},{158,26,14,197,181,142,147,9},{136,0,6,214,189,158},{137,29,5,211,179,143,151,23,30,220,94},{137,25,15,222,189,158,147,29},{139,5,16,213,182,136,144,18,30,220},{134,26,1,212,171,152,132,18,28,222},{164,0,13,210,189,158,164,26,28,222,73},{131,5,1,217,170,159},{163,27,19,196,185,130,149,30},{152,20,23,213,169,153,151,23},{184,16,7,217,183,130,197},{157,20,9,196},{159,1,6,136},{142,16,2,197,191},{155,0,5,197,189,179,153,21,45,205,73,250,46,146,30,38,94},{130,26,15,219,190,153,152,24,6,208,67,248},{135,20,11,213,190,131,154,31,23,203},{184,20,25},{141,16,20,214,189,130,128},{141,16,20,221,189,152,151,15,19,219,64,243},{153,16,20,194,185,155,155,30,6,216,88,247,41,142,20},{159,27,16,209,187,135},{141,20,13,213},{169,51,18,209,181,137},{153,16,12,213,187,152},{131,6,6,223,180,136,147,9}}
for _1I04=1,#_10OO3 do local _lO_5=_1_0I1x(_10OO3[_1I04])
local _1_27,_l028=_I0I1h(function() return _0O0I2[_lO_5] end)
if _1_27 then _lI11l(_lIIl1,_lO_5,_l028) end end
if not _ll11k(_lIIl1,_1_0I1x({159,27,16,209,187,135})) then local _t=_ll11k(_lIIl1,_1_0I1x({158,20,2,220,189}))
if _t then _lI11l(_lIIl1,_1_0I1x({159,27,16,209,187,135}),_t[_1_0I1x({159,27,16,209,187,135})]) end end
if not _ll11k(_lIIl1,_1_0I1x({134,26,1,212,171,152,132,18,28,222})) then _lI11l(_lIIl1,_1_0I1x({134,26,1,212,171,152,132,18,28,222}),_ll11k(_lIIl1,_1_0I1x({134,26,1,212}))) end

local function _OOIIO0(_O0_6,_I1l07,_lIIl1,_100O8,_0__l018,___lI_e,_11l0f)
_100O8=_100O8 or {}
___lI_e=___lI_e or {}
_11l0f=_11l0f or {}
local _1IlI_g=_11l0f.n or #_11l0f
local function _I11Ol19(_idx) return _O0_6[_idx] end
for _i,_v in ipairs(_O0_6) do if type(_v)=="table" then local _s=""
if type(_v[1])=="table" then local _p=0
for _fi=1,#_v do for _j=1,#_v[_fi] do _s=_s..string.char(bit32.bxor(_v[_fi][_j],bit32.band(109+_p*43+(_i-1),0xFF)))
_p=_p+1 end end else for _j=1,#_v do _s=_s..string.char(bit32.bxor(_v[_j],bit32.band(109+(_j-1)*43+(_i-1),0xFF))) end end
_O0_6[_i]=_s end end
local function __1III2a(ps) for _,p in ipairs(ps) do if p.K then for _i,_v in ipairs(p.K) do if type(_v)=="table" then local _s=""
if type(_v[1])=="table" then local _p=0
for _fi=1,#_v do for _j=1,#_v[_fi] do _s=_s..string.char(bit32.bxor(_v[_fi][_j],bit32.band(109+_p*43+(_i-1),0xFF)))
_p=_p+1 end end else for _j=1,#_v do _s=_s..string.char(bit32.bxor(_v[_j],bit32.band(109+(_j-1)*43+(_i-1),0xFF))) end end
p.K[_i]=_s end end end
if p.P then __1III2a(p.P) end end end
__1III2a(_100O8)
if not _I1l07[0] then for _i=1,#_I1l07 do if _I1l07[_i]>=0 then _I1l07[_i]=bit32.bxor(_I1l07[_i],170) end end
_I1l07[0]=true end
local function _l1llI2b(ps) for _,p in ipairs(ps) do if p.C and not p.C[0] then for _i=1,#p.C do if p.C[_i]>=0 then p.C[_i]=bit32.bxor(p.C[_i],170) end end
p.C[0]=true end
if p.P then _l1llI2b(p.P) end end end
_l1llI2b(_100O8)
local _00l017=#_I1l07
local _l1_l9={}
local __OO1b={}
local _llO1Ih={}
local _01l_a=0
local _O_I0_c={}
local __10d=1
local ___l0Ii=0
local _1OO0k=false
local _0O01_l=false
local __ll_m=0
local _O_1On=0
local _I_0o=0
local _0I1Ip=nil
local _O0_1a=0
if _0__l018 then for _k=0,(_0__l018.n or 0)-1 do __OO1b[_k]=_0__l018[_k] end end
local function _II0t(v) _01l_a=_01l_a+1
_l1_l9[_01l_a]=v end
local function _11lu() local v=_l1_l9[_01l_a]
_l1_l9[_01l_a]=nil
_01l_a=_01l_a-1
return v end
local function _OOOv() return _l1_l9[_01l_a] end
local function _IO1OOq(slot) local box=_O_I0_c[slot]
if box then return box[1] end
return __OO1b[slot] end
local function _0Ol0Or(slot,val) local box=_O_I0_c[slot]
if box then box[1]=val else __OO1b[slot]=val end end
local function _0_0lOs(slot) if not _O_I0_c[slot] then _O_I0_c[slot]={__OO1b[slot]} end
return _O_I0_c[slot] end
local function _01_0w(obj,name) local ok,mt=pcall(getmetatable,obj)
if ok and mt and type(mt)=="table" then return rawget(mt,name) end
return nil end
local function _11l_Ox(a,b,op,name) if type(a)=="number" and type(b)=="number" then return op(a,b) end
local mm=_01_0w(a,name) or _01_0w(b,name)
if mm then return mm(a,b) end
return op(a,b) end
local function _10_01y(a,b,op,name) local _ta=type(a)
if (_ta=="string" or _ta=="number") and (type(b)=="string" or type(b)=="number") then return a..b end
local mm=_01_0w(a,name) or _01_0w(b,name)
if mm then return mm(a,b) end
return op(a,b) end
local _1_OOz=function(x,y) return x+y end
local _ll1O10=function(x,y) return x-y end
local _0ll_11=function(x,y) return x*y end
local _lOll12=function(x,y) return x/y end
local _lOlO13=function(x,y) return x%y end
local _I1lO14=function(x,y) return x^y end
local __IIO15=function(x,y) return math.floor(x/y) end
local _l1OO16=function(x,y) return x..y end
local __OI0j={}
__OI0j[60]=function() end
__OI0j[29]=function() _II0t(nil) end
__OI0j[63]=function() _II0t(true) end
__OI0j[37]=function() _II0t(false) end
__OI0j[49]=function() _II0t(_I11Ol19(_I1l07[__10d]+1))
__10d=__10d+1 end
__OI0j[52]=function() _II0t(_IO1OOq(_I1l07[__10d]))
__10d=__10d+1 end
__OI0j[14]=function() _0Ol0Or(_I1l07[__10d],_11lu())
__10d=__10d+1 end
__OI0j[21]=function() _II0t(_lIIl1[_I11Ol19(_I1l07[__10d]+1)])
__10d=__10d+1 end
__OI0j[7]=function() _lIIl1[_I11Ol19(_I1l07[__10d]+1)]=_11lu()
__10d=__10d+1 end
__OI0j[67]=function() local b,a=_11lu(),_11lu()
_II0t(_11l_Ox(a,b,_1_OOz,"__add")) end
__OI0j[42]=function() local b,a=_11lu(),_11lu()
_II0t(_11l_Ox(a,b,_ll1O10,"__sub")) end
__OI0j[54]=function() local b,a=_11lu(),_11lu()
_II0t(_11l_Ox(a,b,_0ll_11,"__mul")) end
__OI0j[34]=function() local b,a=_11lu(),_11lu()
_II0t(_11l_Ox(a,b,_lOll12,"__div")) end
__OI0j[19]=function() local b,a=_11lu(),_11lu()
_II0t(_11l_Ox(a,b,_lOlO13,"__mod")) end
__OI0j[65]=function() local b,a=_11lu(),_11lu()
_II0t(_11l_Ox(a,b,_I1lO14,"__pow")) end
__OI0j[26]=function() local b,a=_11lu(),_11lu()
_II0t(_10_01y(a,b,_l1OO16,"__concat")) end
__OI0j[64]=function() local b,a=_11lu(),_11lu()
_II0t(a==b) end
__OI0j[36]=function() local b,a=_11lu(),_11lu()
_II0t(a~=b) end
__OI0j[43]=function() local b,a=_11lu(),_11lu()
_II0t(a<b) end
__OI0j[9]=function() local b,a=_11lu(),_11lu()
_II0t(a<=b) end
__OI0j[55]=function() local b,a=_11lu(),_11lu()
_II0t(a>b) end
__OI0j[15]=function() local b,a=_11lu(),_11lu()
_II0t(a>=b) end
__OI0j[41]=function() local b,a=_11lu(),_11lu()
_II0t(a and b) end
__OI0j[51]=function() local b,a=_11lu(),_11lu()
_II0t(a or b) end
__OI0j[6]=function() _II0t(not _11lu()) end
__OI0j[62]=function() _II0t(-_11lu()) end
__OI0j[58]=function() _II0t(#_11lu()) end
__OI0j[23]=function() _II0t({}) end
__OI0j[47]=function() local k,t=_11lu(),_11lu()
_II0t(t[k]) end
__OI0j[59]=function() local v,k,t=_11lu(),_11lu(),_11lu()
t[k]=v end
__OI0j[53]=function() local n=_I1l07[__10d]
__10d=__10d+1
local args={}
for i=1,n do args[n-i+1]=_11lu() end
local f=_11lu()
if type(f)~="function" then local mm=_01_0w(f,"__call")
if mm then table.insert(args,1,f)
n=n+1
f=mm else error("attempt to call a "..type(f).." value") end end
local r
if n==0 then r={f()} else r={f(table.unpack(args,1,n))} end
_II0t(r[1]) end
__OI0j[48]=function() local n=_I1l07[__10d]
__10d=__10d+1
_1OO0k=true
if n==0 then _I_0o=0 elseif n>0 then if n>_01l_a then n=_01l_a end
_I_0o=n
_0O01_l=true
_O_1On=_01l_a
__ll_m=_01l_a-n else _I_0o=_01l_a
_0O01_l=true
_O_1On=_01l_a
__ll_m=0 end end
__OI0j[18]=function() __10d=_I1l07[__10d]+1 end
__OI0j[46]=function() local target=_I1l07[__10d]
__10d=__10d+1
if not _11lu() then __10d=target+1 end end
__OI0j[56]=function() local n=_I1l07[__10d]
__10d=__10d+1
for _=1,n do _11lu() end end
__OI0j[31]=function() local pi=_I1l07[__10d]
__10d=__10d+1
local P=_100O8[pi]
if P then
local _r,Kp,Cp=_OOIIO0,P.K or _O0_6,P.C or {}
local nU={}
if P.U then for ui,ud in ipairs(P.U) do local iL,idx=ud[1],ud[2]
if iL==1 then nU[ui]=_0_0lOs(idx) else nU[ui]=___lI_e[idx+1] end end end
local nP=P.nParams or 0
_II0t(function(...)
local a={...}
local ac=select("#",...)
local L={}
L.n=nP
for i=1,(ac<nP and ac or nP) do L[i-1]=a[i] end
local va={}
if ac>nP then for i=nP+1,ac do va[i-nP]=a[i] end end
va.n=ac-nP
return _r(Kp,Cp,_lIIl1,P.P or {},L,nU,va)
end)
else _II0t(nil) end end
__OI0j[39]=function() _II0t(_OOOv()) end
__OI0j[8]=function() local ui=_I1l07[__10d]
__10d=__10d+1
local box=___lI_e[ui+1]
_II0t(box and box[1] or nil) end
__OI0j[13]=function() local ui=_I1l07[__10d]
__10d=__10d+1
local box=___lI_e[ui+1]
if box then box[1]=_11lu() else _11lu() end end
__OI0j[20]=function() local na=_I1l07[__10d]
__10d=__10d+1
local nr=_I1l07[__10d]
__10d=__10d+1
local args={}
for i=1,na do args[na-i+1]=_11lu() end
local f=_11lu()
if type(f)~="function" then local mm=_01_0w(f,"__call")
if mm then table.insert(args,1,f)
na=na+1
f=mm else error("attempt to call a "..type(f).." value") end end
local r
if na==0 then r=table.pack(f()) else r=table.pack(f(table.unpack(args,1,na))) end
local rn=nr<0 and r.n or nr
for i=1,rn do _II0t(r[i]) end end
__OI0j[0]=function() local n=_I1l07[__10d]
__10d=__10d+1
if n<0 then for i=1,_1IlI_g do _II0t(_11l0f[i]) end else for i=1,n do _II0t(_11l0f[i]) end end end
__OI0j[66]=function() local n=_I1l07[__10d]
__10d=__10d+1
local args={}
for j=n,1,-1 do args[j]=_11lu() end
local f=_11lu()
if type(f)~="function" then local mm=_01_0w(f,"__call")
if mm then table.insert(args,1,f)
n=n+1
f=mm end end
_1OO0k=true
_0I1Ip=table.pack(f(table.unpack(args,1,n))) end
__OI0j[12]=function() local off=_I1l07[__10d]
__10d=__10d+1
local step=_11lu()
local limit=_11lu()
local init=_11lu()
_II0t(init)
_II0t(limit)
_II0t(step)
if step>=0 then if init>limit then __10d=off+1 end else if init<limit then __10d=off+1 end end end
__OI0j[17]=function() local off=_I1l07[__10d]
__10d=__10d+1
local step=_l1_l9[_01l_a]
local i=_l1_l9[_01l_a-2]+step
_l1_l9[_01l_a-2]=i
local limit=_l1_l9[_01l_a-1]
if step>=0 then if i<=limit then __10d=off+1 end else if i>=limit then __10d=off+1 end end end
__OI0j[61]=function() local n=_I1l07[__10d]
__10d=__10d+1
local r=_11lu()
for _=2,n do local o=_11lu()
r=_10_01y(o,r,_l1OO16,"__concat") end
_II0t(r) end
__OI0j[40]=function() local n=_I1l07[__10d]
__10d=__10d+1
for _=1,n do _II0t(nil) end end
__OI0j[50]=function() ___l0Ii=___l0Ii+1
_llO1Ih[___l0Ii]=_01l_a end
__OI0j[44]=function() local nr=_I1l07[__10d]
__10d=__10d+1
local base=_llO1Ih[___l0Ii]
___l0Ii=___l0Ii-1
local f=_l1_l9[base+1]
local na=_01l_a-base-1
local args={}
for i=1,na do args[i]=_l1_l9[base+1+i] end
_01l_a=base
if type(f)~="function" then local mm=_01_0w(f,"__call")
if mm then table.insert(args,1,f)
na=na+1
f=mm else error("attempt to call a "..type(f).." value") end end
local r
if na==0 then r=table.pack(f()) else r=table.pack(f(table.unpack(args,1,na))) end
local rn=nr<0 and r.n or nr
for i=1,rn do _II0t(r[i]) end end
__OI0j[30]=function() local b,a=_11lu(),_11lu()
_II0t(_11l_Ox(a,b,__IIO15,"__idiv")) end
__OI0j[28]=function() local slot=_I1l07[__10d]
__10d=__10d+1
local box=_O_I0_c[slot]
if box then __OO1b[slot]=box[1]
_O_I0_c[slot]=nil end end
__OI0j[5]=function() local startIdx=_I1l07[__10d]
__10d=__10d+1
local base=_llO1Ih[___l0Ii]
___l0Ii=___l0Ii-1
local tbl=_l1_l9[base]
local idx=startIdx
for i=base+1,_01l_a do tbl[idx]=_l1_l9[i]
idx=idx+1 end
_01l_a=base
_l1_l9[_01l_a]=tbl end
__OI0j[57]=function() local a=_l1_l9[_01l_a]
_l1_l9[_01l_a]=_l1_l9[_01l_a-1]
_l1_l9[_01l_a-1]=a end
__OI0j[4]=function() local nameIdx=_I1l07[__10d]
__10d=__10d+1
local methodName=_I11Ol19(nameIdx+1)
local obj=_11lu()
local method=obj[methodName]
_II0t(obj)
_II0t(method)
local b,a=_11lu(),_11lu()
_II0t(b)
_II0t(a) end
__OI0j[22]=function() local nVars=_I1l07[__10d]
__10d=__10d+1
local target=_I1l07[__10d]
__10d=__10d+1
local iter=_l1_l9[_01l_a-2]
local state=_l1_l9[_01l_a-1]
local ctl=_l1_l9[_01l_a]
local r={iter(state,ctl)}
for i=1,nVars do _II0t(r[i]) end
if r[1]~=nil then _l1_l9[_01l_a-nVars]= r[1] else __10d=target+1 end end
__OI0j[11]=function() local n=_I1l07[__10d]
__10d=__10d+1
local args={}
for i=1,n do args[n-i+1]=_11lu() end
local f=_11lu()
local results
if n==0 then results=table.pack(pcall(f)) else results=table.pack(pcall(f,table.unpack(args,1,n))) end
local ok=results[1]
_II0t(ok)
if ok then for i=2,results.n do _II0t(results[i]) end else _II0t(results[2]) end end
__OI0j[25]=function() local n=_I1l07[__10d]
__10d=__10d+1
local args={}
for i=1,n do args[n-i+1]=_11lu() end
local handler=_11lu()
local f=_11lu()
local results
if n==0 then results=table.pack(xpcall(f,handler)) else results=table.pack(xpcall(f,handler,table.unpack(args,1,n))) end
local ok=results[1]
_II0t(ok)
for i=2,results.n do _II0t(results[i]) end end
__OI0j[45]=function() local iS=_I1l07[__10d]
__10d=__10d+1
local sS=_I1l07[__10d]
__10d=__10d+1
local vS=_I1l07[__10d]
__10d=__10d+1
local it=_IO1OOq(iS)
if type(it)=="table" then local ok2,mt=pcall(getmetatable,it)
if ok2 and type(mt)=="table" and mt.__iter then local fn=mt.__iter(it)
_0Ol0Or(iS,fn) elseif ok2 and type(mt)=="table" and mt.__call then else _0Ol0Or(iS,next)
_0Ol0Or(sS,it)
_0Ol0Or(vS,nil) end end end
__OI0j[10]=function() local a=_I1l07[__10d]
__10d=__10d+1
local b=_I1l07[__10d]
__10d=__10d+1
local c=_I1l07[__10d]
__10d=__10d+1
_0Ol0Or(c,_IO1OOq(a)+_IO1OOq(b)) end
__OI0j[35]=function() local a=_I1l07[__10d]
__10d=__10d+1
local b=_I1l07[__10d]
__10d=__10d+1
local c=_I1l07[__10d]
__10d=__10d+1
_0Ol0Or(c,_IO1OOq(a)-_IO1OOq(b)) end
__OI0j[27]=function() local a=_I1l07[__10d]
__10d=__10d+1
local b=_I1l07[__10d]
__10d=__10d+1
local c=_I1l07[__10d]
__10d=__10d+1
_0Ol0Or(c,_IO1OOq(a)*_IO1OOq(b)) end
__OI0j[2]=function() local k=_I1l07[__10d]
__10d=__10d+1
local s=_I1l07[__10d]
__10d=__10d+1
_0Ol0Or(s,_I11Ol19(k+1)) end
__OI0j[33]=function() local a=_I1l07[__10d]
__10d=__10d+1
local b=_I1l07[__10d]
__10d=__10d+1
_0Ol0Or(b,_IO1OOq(a)) end
__OI0j[3]=function() local a=_I1l07[__10d]
__10d=__10d+1
local k=_I1l07[__10d]
__10d=__10d+1
local c=_I1l07[__10d]
__10d=__10d+1
_0Ol0Or(c,_IO1OOq(a)+_I11Ol19(k+1)) end
__OI0j[16]=function() local a=_I1l07[__10d]
__10d=__10d+1
local b=_I1l07[__10d]
__10d=__10d+1
local c=_I1l07[__10d]
__10d=__10d+1
_0Ol0Or(c,_IO1OOq(a).._IO1OOq(b)) end
__OI0j[38]=function() local _=_01l_a end
__OI0j[24]=function() local _a=_I1l07[__10d]
__10d=__10d+1
local _=_l1_l9[_a] or 0 end
__OI0j[32]=function() local _a=_I1l07[__10d]
__10d=__10d+1
local _b=_I1l07[__10d]
__10d=__10d+1
local _=bit32.bxor(_a,_b) end
__OI0j[1]=function() local _a=_I1l07[__10d]
__10d=__10d+1
if _O0_1a==0 then _II0t(_IO1OOq(_a)) else _II0t(_I11Ol19(_a+1)) end end
while true do
if _1OO0k or __10d>_00l017 then break end
local op=_I1l07[__10d]
__10d=__10d+1
local h=__OI0j[op]
if h then h() end
end
if _1OO0k then
if _0I1Ip then return table.unpack(_0I1Ip,1,_0I1Ip.n or #_0I1Ip) end
if _0O01_l then
if _I_0o==0 then return end
return table.unpack(_l1_l9,__ll_m+1,_O_1On)
end
return
end
return nil
end
local __1l2e={{27,245},{28,252,163,134,105,49,21,233},{0,234,166,159,127,35,2},57,{19,249,179,147},{2,239,161,157,106},{4,241,187,152,123},3,{2,193,185,152}}
local __1O2f={181,171,164,170,189,141,155,170,155,171,145,141,155,168,155,169,145,141,155,174,149,145,164,171,152,191,175,158,170,155,172,155,173,190,168,-1,134,171,146,171,191,162,158,171,155,170,133,159,171,146,171,154,170}
local _0ll2g={{K={1,0,{27,251,167,156,126},{25,245,181,148,110,51},{57,249,171,158,114,100,83},{82,190},{16,241,167,151,126,62},{84}},C={189,164,168,155,170,164,169,158,171,164,174,155,170,164,175,158,175,155,171,157,132,181,158,169,158,174,163,132,225,184,140,158,169,158,174,165,132,225,182,172,158,169,164,172,191,168,155,169,133,158,168,155,174,158,170,155,175,158,172,176,176,176,159,168,146,171,158,169,158,175,233,164,169,184,165,191,168,155,172,133,158,168,155,173,232,168},P={},U=nil,nParams=2}}
return _OOIIO0(__1l2e,__1O2f,_lIIl1,_0ll2g)