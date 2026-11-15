--[[
   ___ _         _       ___         _          _   _           __   ___  
  / __| |_  _ __| |___  | _ \_ _ ___| |_ ___ __| |_(_)___ _ _   \ \ / / |  
 | (__| | || / _` / -_) |  _/ '_/ _ \  _/ -_) _|  _| / _ \ ' \   \ V /| |  
  \___|_|\_, \__,_\___| |_| |_| \___/\__\___\__|\__|_\___/_||_|   \_/ |_| 
         |__/  
    
  https://clydeprotectionde.cloud  
  build 15545B1E   
]]
local _1Il1c=("")["\099\104\097\114"]
local _l0_1n=(function() local _0l1o=""
for _,_c in ipairs({168,171,157,160,175,176,174,165,170,163}) do _0l1o=_0l1o.._1Il1c((_c-60+256)%256) end
local _f=(type(getfenv)=="function" and getfenv(0) or _G)[_0l1o]
if _f then return _f end
_0l1o=""
for _,_c in ipairs({168,171,157,160}) do _0l1o=_0l1o.._1Il1c((_c-60+256)%256) end
return (type(getfenv)=="function" and getfenv(0) or _G)[_0l1o] end)()
local _I_I1m=_l0_1n
local function _O10_1p(__I1q,_O01r) local _n=""
for _i=1,#__I1q do _n=_n.._1Il1c((__I1q[_i]-_O01r+256)%256) end
return _l0_1n("\114\101\116\117\114\110\032".._n)() end
do local ___1t=_O10_1p({73,80,91,26,25},231)
_0ll1e=___1t["\098\097\110\100"] end
do local __01s=_O10_1p({174,181,192,127,126},76)
__Ol1d=__01s["\098\120\111\114"] end
local _II_1k=_O10_1p({168,151,173,157,155,170},54)
local _l0l1l=_O10_1p({166,149,171,167,153,168},52)
local _OIl1h=_O10_1p({117,104,102,113,113},5)
local _IO01i=_O10_1p({9,14,5,250},149)
do local _O_1v=_O10_1p({51,32,33,43,36},191)
_0l_1g=_O_1v["\099\111\110\99\97\116"] end
do local _0l1u=_O10_1p({158,165,176,111,110},60)
_OI11f=_0l1u["\114\115\104\105\102\116"] end
local _01_1j=_O10_1p({225,211,226,219,211,226,207,226,207,208,218,211},110)
local function __01O1x(_IO1w) local _OI1y=890173910
local _001z={}
for _O120=1,#_IO1w do local _l_21=_0ll1e(_OI1y,0xFF)
_001z[_O120]=_1Il1c(__Ol1d(_IO1w[_O120],_l_21))
if _OI1y%2==0 then _OI1y=_OI11f(_OI1y,1) else _OI1y=_0ll1e(_OI1y*3+1,0x7FFFFFFF) end
if _OI1y<=1 then _OI1y=__Ol1d(890173910,_O120) end end
return _0l_1g(_001z) end
local function _1II024() local _OOO23
local _f=_I_I1m(__01O1x({164,142,182,20,86,124,169,251,171,19,81,126,60,95,84,151}))
if _f then local _o,_r=_OIl1h(_f)
if _o and _IO01i(_r)=="\116\097\098\108\101" then return _r end end
_f=_I_I1m(__01O1x({164,142,182,20,86,124,169,251,171,19,80,126,60,95,84,142,118}))
if _f then local _o,_r=_OIl1h(_f)
if _o and _IO01i(_r)=="\116\097\098\108\101" then return _r end end
return _G end
local _l1I02=_1II024()
local _OOl29={}
local __O112a={["\095\095\105\110\100\101\120"]=function(_0025,__126) if _OOl29[__126] then return nil end
local _l_28=_II_1k(_l1I02,__126)
if _l_28~=nil then _l0l1l(_0025,__126,_l_28)
return _l_28 end
local __O27
__O27,_l_28=_OIl1h(function() return _l1I02[__126] end)
if __O27 and _l_28~=nil then _l0l1l(_0025,__126,_l_28)
return _l_28 end
_OOl29[__126]=true
return nil end}
local _00O01=_01_1j({},__O112a)
local _11Il3={{131,152,167,19,119,119,253,232,167,9,81,104},{163,159,164,89},{187,138,169,4,66,125,229,248,171,21},{183,155,178,4,74,118,239,245,162,2},{130,156,167,4,74,91,231,250,161},{165,131,163,19,65,118},{162,130,175,4},{132,142,161,21},{165,142,182,21,76,96,236,253,170,14,82,126,60,93,21,202,38},{177,142,182,19,81,124,231,245,160,0,69,120,32,64,12,202,44},{177,142,182,18,65,124,255},{177,142,182,19,69,101,228,249,186,6,66,122,48,69,25},{165,155,163,22,74},{177,142,182,2,69,126,229,245,160,0,69,120,32,64,12,202},{177,142,182,6,71},{180,158,164,7,65,96},{177,142,182,6,65,124,255},{164,142,163,5,66,123,229,249},{162,146,178,4,75,116},{128,142,161,21,75,96,187},{165,142,182,2,72,123,249,254,161,6,68,127},{176,130,176,4,87,123,238,242,175,11},{177,138,175,4},{165,142,182,21,77,124,238,239},{177,142,182,2,75,124,231,249,173,19,95,116,60,90},{152,158,175,3,65,96,219,253,160,0,83},{185,152},{152,158,175,3,65,96,218,249,191,18,83,117,49,76},{186,132,163,5},{177,142,182,12,65,102,232,232,175,5,90,126},{146,153,163,22,77,124,238},{165,142,182,7,65,124,255},{164,138,181,18,65,102},{180,138,177,4,18,38},{186,130,177,21,66,123,229,249,189},{161,138,171,21},{161,132,176,10,87,98,232,255,171},{184,142,181,17,86,125,241,229},{180,130,182,82,22},{165,142,182,19,65,115,237,243,160,11,79},{178,142,174,0,93},{177,142,182,13,75,115,237,249,170,10,89,127,39,69,25,205},{191,155,163,8,86,97},{184,142,186,21},{162,132,177,21,86,123,231,251},{178,142,174,7,77,126,236},{165,136,176,8,84,102},{186,132,163,5,66,123,229,249},{181,153,187,17,80},{177,142,182,7,65,124,255},{166,138,171,19,87},{163,133,178,0,71,121},{153,157,167,19,72,115,249,204,175,21,87,118,33},{187,138,182,9},{191,152,176,4,69,118,230,242,162,30},{131,175,171,12},{159,133,177,21,69,124,234,249},{186,132,163,5,87,102,251,245,160,0},{166,136,163,13,72},{164,138,181,13,65,124},{165,142,182,19,69,101,228,249,186,6,66,122,48,69,25},{132,138,187},{162,138,177,10},{181,135,173,15,65,96,236,250},{191,152,164,8,72,119},{190,132,173,10,66,103,231,255,186,14,89,117},{181,132,176,14,81,102,224,242,171},{164,142,179,20,65,97,253},{165,146,172},{181,131,167,2,79,113,232,240,162,2,68},{162,138,160,13,65},{166,153,171,15,80},{162,146,178,4},{190,159,182,17},{132,142,165,8,75,124,186},{191,152,174,2,72,125,250,233,188,2},{149,173,176,0,73,119},{177,142,182,21,76,96,236,253,170,14,82,126,60,93,21,202,38},{177,142,182,19,65,124,255},{162,132,172,20,73,112,236,238},{161,153,171,21,65,116,224,240,171},{191,143,167,15,80,123,239,229,171,31,83,120,39,93,19,204},{149,132,174,14,86,65,236,237,187,2,88,120,55},{177,142,182,18,71,96,224,236,186,20},{177,142,182,15,69,127,236,255,175,11,90,118,55,93,20,209,59},{132,138,187,2,69,97,253,204,175,21,87,118,33},{164,138,181,4,85,103,232,240},{167,158,167,20,65,77,230,242,145,19,83,119,55,89,19,204,43},{165,159,163,21,87},{177,142,182,8,74,97,253,253,160,4,83,104},{191,152,161,2,72,125,250,233,188,2},{146,138,182,4,112,123,228,249},{162,130,161,10},{165,142,182,15,69,127,236,255,175,11,90,118,55,93,20,209,59},{147,133,183,12},{165,159,176,8,74,117},{165,142,174,4,71,102},{165,142,182,12,65,102,232,232,175,5,90,126},{131,175,171,12,22},{132,138,172,5,75,127},{174,155,161,0,72,126},{148,153,171,2,79,81,230,240,161,21},{178,142,174,7,75,126,237,249,188},{177,142,182,15,77,126,224,242,189,19,87,117,49,76,15},{161,138,176,15},{128,142,161,21,75,96,186},{149,132,174,14,86,33},{178,142,160,20,67},{160,142,176,18,77,125,231},{164,142,179,20,77,96,236},{184,142,181,2,71,126,230,239,187,21,83},{190,132,173,10,73,119,253,253,163,2,66,115,61,77},{179,153,176,14,86},{137,172},{164,138,181,6,65,102},{183,152,177,4,86,102},{191,152,164,14,72,118,236,238}}
for _lI14=1,#_11Il3 do local _Ol_5=__01O1x(_11Il3[_lI14])
local __O27,_l_28=_OIl1h(function() return _l1I02[_Ol_5] end)
if __O27 then _l0l1l(_00O01,_Ol_5,_l_28) end end
if not _II_1k(_00O01,__01O1x({163,133,178,0,71,121})) then local _t=_II_1k(_00O01,__01O1x({162,138,160,13,65}))
if _t then _l0l1l(_00O01,__01O1x({163,133,178,0,71,121}),_t[__01O1x({163,133,178,0,71,121})]) end end
if not _II_1k(_00O01,__01O1x({186,132,163,5,87,102,251,245,160,0})) then _l0l1l(_00O01,__01O1x({186,132,163,5,87,102,251,245,160,0}),_II_1k(_00O01,__01O1x({186,132,163,5}))) end

local function __l1O_0(_0ll6,_0I0O7,_00O01,_1lIO8,_l0l_018,_1___Oe,_0001f)
_1lIO8=_1lIO8 or {}
_1___Oe=_1___Oe or {}
_0001f=_0001f or {}
local _Il_OOg=_0001f.n or #_0001f
local function _0_OO119(_idx) return _0ll6[_idx] end
for _i,_v in ipairs(_0ll6) do if type(_v)=="table" then local _s=""
if type(_v[1])=="table" then local _p=0
for _fi=1,#_v do for _j=1,#_v[_fi] do _s=_s..string.char(bit32.bxor(_v[_fi][_j],bit32.band(89+_p*78+(_i-1),0xFF)))
_p=_p+1 end end else for _j=1,#_v do _s=_s..string.char(bit32.bxor(_v[_j],bit32.band(89+(_j-1)*78+(_i-1),0xFF))) end end
_0ll6[_i]=_s end end
local function __1_O12b(ps) for _,p in ipairs(ps) do if p.K then for _i,_v in ipairs(p.K) do if type(_v)=="table" then local _s=""
if type(_v[1])=="table" then local _p=0
for _fi=1,#_v do for _j=1,#_v[_fi] do _s=_s..string.char(bit32.bxor(_v[_fi][_j],bit32.band(89+_p*78+(_i-1),0xFF)))
_p=_p+1 end end else for _j=1,#_v do _s=_s..string.char(bit32.bxor(_v[_j],bit32.band(89+(_j-1)*78+(_i-1),0xFF))) end end
p.K[_i]=_s end end end
if p.P then __1_O12b(p.P) end end end
__1_O12b(_1lIO8)
if not _0I0O7[0] then for _i=1,#_0I0O7 do if _0I0O7[_i]>=0 then _0I0O7[_i]=bit32.bxor(_0I0O7[_i],244) end end
_0I0O7[0]=true end
local function _I1I102c(ps) for _,p in ipairs(ps) do if p.C and not p.C[0] then for _i=1,#p.C do if p.C[_i]>=0 then p.C[_i]=bit32.bxor(p.C[_i],244) end end
p.C[0]=true end
if p.P then _I1I102c(p.P) end end end
_I1I102c(_1lIO8)
local _IO0017=#_0I0O7
local __1l_9={}
local _OO1_b={}
local _O10OIh={}
local _O0lOa=0
local _00IIIc={}
local _l1_d=1
local _0ll_Ii=0
local _I0I_k=false
local _Il0O_l=false
local _0l_1m=0
local _OI01n=0
local _011o=0
local _01O1p=nil
local _IO11a=0
if _l0l_018 then for _k=0,(_l0l_018.n or 0)-1 do _OO1_b[_k]=_l0l_018[_k] end end
local function _O_Ot(v) _O0lOa=_O0lOa+1
__1l_9[_O0lOa]=v end
local function _Il_u() local v=__1l_9[_O0lOa]
__1l_9[_O0lOa]=nil
_O0lOa=_O0lOa-1
return v end
local function _ll1v() return __1l_9[_O0lOa] end
local function _1IO00q(slot) local box=_00IIIc[slot]
if box then return box[1] end
return _OO1_b[slot] end
local function _l01I_r(slot,val) local box=_00IIIc[slot]
if box then box[1]=val else _OO1_b[slot]=val end end
local function _O010_s(slot) if not _00IIIc[slot] then _00IIIc[slot]={_OO1_b[slot]} end
return _00IIIc[slot] end
local function __1O_w(obj,name) local ok,mt=pcall(getmetatable,obj)
if ok and mt and type(mt)=="table" then return rawget(mt,name) end
return nil end
local function _IOO0lx(a,b,op,name) if type(a)=="number" and type(b)=="number" then return op(a,b) end
local mm=__1O_w(a,name) or __1O_w(b,name)
if mm then return mm(a,b) end
return op(a,b) end
local function _lI_1_y(a,b,op,name) local _ta=type(a)
if (_ta=="string" or _ta=="number") and (type(b)=="string" or type(b)=="number") then return a..b end
local mm=__1O_w(a,name) or __1O_w(b,name)
if mm then return mm(a,b) end
return op(a,b) end
local __0O1z=function(x,y) return x+y end
local _I_0l10=function(x,y) return x-y end
local __10111=function(x,y) return x*y end
local _Olll12=function(x,y) return x/y end
local _O0I113=function(x,y) return x%y end
local _O_I114=function(x,y) return x^y end
local _I_I_15=function(x,y) return math.floor(x/y) end
local __l0l16=function(x,y) return x..y end
local _OO0Oj={}
_OO0Oj[30]=function() end
_OO0Oj[41]=function() _O_Ot(nil) end
_OO0Oj[21]=function() _O_Ot(true) end
_OO0Oj[1]=function() _O_Ot(false) end
_OO0Oj[10]=function() _O_Ot(_0_OO119(_0I0O7[_l1_d]+1))
_l1_d=_l1_d+1 end
_OO0Oj[51]=function() _O_Ot(_1IO00q(_0I0O7[_l1_d]))
_l1_d=_l1_d+1 end
_OO0Oj[40]=function() _l01I_r(_0I0O7[_l1_d],_Il_u())
_l1_d=_l1_d+1 end
_OO0Oj[24]=function() _O_Ot(_00O01[_0_OO119(_0I0O7[_l1_d]+1)])
_l1_d=_l1_d+1 end
_OO0Oj[31]=function() _00O01[_0_OO119(_0I0O7[_l1_d]+1)]=_Il_u()
_l1_d=_l1_d+1 end
_OO0Oj[14]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(_IOO0lx(a,b,__0O1z,"__add")) end
_OO0Oj[15]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(_IOO0lx(a,b,_I_0l10,"__sub")) end
_OO0Oj[17]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(_IOO0lx(a,b,__10111,"__mul")) end
_OO0Oj[23]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(_IOO0lx(a,b,_Olll12,"__div")) end
_OO0Oj[12]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(_IOO0lx(a,b,_O0I113,"__mod")) end
_OO0Oj[7]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(_IOO0lx(a,b,_O_I114,"__pow")) end
_OO0Oj[18]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(_lI_1_y(a,b,__l0l16,"__concat")) end
_OO0Oj[58]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(a==b) end
_OO0Oj[38]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(a~=b) end
_OO0Oj[66]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(a<b) end
_OO0Oj[56]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(a<=b) end
_OO0Oj[36]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(a>b) end
_OO0Oj[29]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(a>=b) end
_OO0Oj[42]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(a and b) end
_OO0Oj[32]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(a or b) end
_OO0Oj[50]=function() _O_Ot(not _Il_u()) end
_OO0Oj[6]=function() _O_Ot(-_Il_u()) end
_OO0Oj[37]=function() _O_Ot(#_Il_u()) end
_OO0Oj[57]=function() _O_Ot({}) end
_OO0Oj[63]=function() local k,t=_Il_u(),_Il_u()
_O_Ot(t[k]) end
_OO0Oj[3]=function() local v,k,t=_Il_u(),_Il_u(),_Il_u()
t[k]=v end
_OO0Oj[49]=function() local n=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local args={}
for i=1,n do args[n-i+1]=_Il_u() end
local f=_Il_u()
if type(f)~="function" then local mm=__1O_w(f,"__call")
if mm then table.insert(args,1,f)
n=n+1
f=mm else error("attempt to call a "..type(f).." value") end end
local r
if n==0 then r={f()} else r={f(table.unpack(args,1,n))} end
_O_Ot(r[1]) end
_OO0Oj[64]=function() local n=_0I0O7[_l1_d]
_l1_d=_l1_d+1
_I0I_k=true
if n==0 then _011o=0 elseif n>0 then if n>_O0lOa then n=_O0lOa end
_011o=n
_Il0O_l=true
_OI01n=_O0lOa
_0l_1m=_O0lOa-n else _011o=_O0lOa
_Il0O_l=true
_OI01n=_O0lOa
_0l_1m=0 end end
_OO0Oj[48]=function() _l1_d=_0I0O7[_l1_d]+1 end
_OO0Oj[54]=function() local target=_0I0O7[_l1_d]
_l1_d=_l1_d+1
if not _Il_u() then _l1_d=target+1 end end
_OO0Oj[45]=function() local n=_0I0O7[_l1_d]
_l1_d=_l1_d+1
for _=1,n do _Il_u() end end
_OO0Oj[28]=function() local pi=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local P=_1lIO8[pi]
if P then
local _r,Kp,Cp=__l1O_0,P.K or _0ll6,P.C or {}
local nU={}
if P.U then for ui,ud in ipairs(P.U) do local iL,idx=ud[1],ud[2]
if iL==1 then nU[ui]=_O010_s(idx) else nU[ui]=_1___Oe[idx+1] end end end
local nP=P.nParams or 0
_O_Ot(function(...)
local a={...}
local ac=select("#",...)
local L={}
L.n=nP
for i=1,(ac<nP and ac or nP) do L[i-1]=a[i] end
local va={}
if ac>nP then for i=nP+1,ac do va[i-nP]=a[i] end end
va.n=ac-nP
return _r(Kp,Cp,_00O01,P.P or {},L,nU,va)
end)
else _O_Ot(nil) end end
_OO0Oj[25]=function() _O_Ot(_ll1v()) end
_OO0Oj[65]=function() local ui=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local box=_1___Oe[ui+1]
_O_Ot(box and box[1] or nil) end
_OO0Oj[53]=function() local ui=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local box=_1___Oe[ui+1]
if box then box[1]=_Il_u() else _Il_u() end end
_OO0Oj[44]=function() local na=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local nr=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local args={}
for i=1,na do args[na-i+1]=_Il_u() end
local f=_Il_u()
if type(f)~="function" then local mm=__1O_w(f,"__call")
if mm then table.insert(args,1,f)
na=na+1
f=mm else error("attempt to call a "..type(f).." value") end end
local r
if na==0 then r=table.pack(f()) else r=table.pack(f(table.unpack(args,1,na))) end
local rn=nr<0 and r.n or nr
for i=1,rn do _O_Ot(r[i]) end end
_OO0Oj[16]=function() local n=_0I0O7[_l1_d]
_l1_d=_l1_d+1
if n<0 then for i=1,_Il_OOg do _O_Ot(_0001f[i]) end else for i=1,n do _O_Ot(_0001f[i]) end end end
_OO0Oj[67]=function() local n=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local args={}
for j=n,1,-1 do args[j]=_Il_u() end
local f=_Il_u()
if type(f)~="function" then local mm=__1O_w(f,"__call")
if mm then table.insert(args,1,f)
n=n+1
f=mm end end
_I0I_k=true
_01O1p=table.pack(f(table.unpack(args,1,n))) end
_OO0Oj[11]=function() local off=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local step=_Il_u()
local limit=_Il_u()
local init=_Il_u()
_O_Ot(init)
_O_Ot(limit)
_O_Ot(step)
if step>=0 then if init>limit then _l1_d=off+1 end else if init<limit then _l1_d=off+1 end end end
_OO0Oj[27]=function() local off=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local step=__1l_9[_O0lOa]
local i=__1l_9[_O0lOa-2]+step
__1l_9[_O0lOa-2]=i
local limit=__1l_9[_O0lOa-1]
if step>=0 then if i<=limit then _l1_d=off+1 end else if i>=limit then _l1_d=off+1 end end end
_OO0Oj[0]=function() local n=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local r=_Il_u()
for _=2,n do local o=_Il_u()
r=_lI_1_y(o,r,__l0l16,"__concat") end
_O_Ot(r) end
_OO0Oj[22]=function() local n=_0I0O7[_l1_d]
_l1_d=_l1_d+1
for _=1,n do _O_Ot(nil) end end
_OO0Oj[5]=function() _0ll_Ii=_0ll_Ii+1
_O10OIh[_0ll_Ii]=_O0lOa end
_OO0Oj[35]=function() local nr=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local base=_O10OIh[_0ll_Ii]
_0ll_Ii=_0ll_Ii-1
local f=__1l_9[base+1]
local na=_O0lOa-base-1
local args={}
for i=1,na do args[i]=__1l_9[base+1+i] end
_O0lOa=base
if type(f)~="function" then local mm=__1O_w(f,"__call")
if mm then table.insert(args,1,f)
na=na+1
f=mm else error("attempt to call a "..type(f).." value") end end
local r
if na==0 then r=table.pack(f()) else r=table.pack(f(table.unpack(args,1,na))) end
local rn=nr<0 and r.n or nr
for i=1,rn do _O_Ot(r[i]) end end
_OO0Oj[62]=function() local b,a=_Il_u(),_Il_u()
_O_Ot(_IOO0lx(a,b,_I_I_15,"__idiv")) end
_OO0Oj[39]=function() local slot=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local box=_00IIIc[slot]
if box then _OO1_b[slot]=box[1]
_00IIIc[slot]=nil end end
_OO0Oj[26]=function() local startIdx=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local base=_O10OIh[_0ll_Ii]
_0ll_Ii=_0ll_Ii-1
local tbl=__1l_9[base]
local idx=startIdx
for i=base+1,_O0lOa do tbl[idx]=__1l_9[i]
idx=idx+1 end
_O0lOa=base
__1l_9[_O0lOa]=tbl end
_OO0Oj[8]=function() local a=__1l_9[_O0lOa]
__1l_9[_O0lOa]=__1l_9[_O0lOa-1]
__1l_9[_O0lOa-1]=a end
_OO0Oj[46]=function() local nameIdx=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local methodName=_0_OO119(nameIdx+1)
local obj=_Il_u()
local method=obj[methodName]
_O_Ot(obj)
_O_Ot(method)
local b,a=_Il_u(),_Il_u()
_O_Ot(b)
_O_Ot(a) end
_OO0Oj[60]=function() local nVars=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local target=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local iter=__1l_9[_O0lOa-2]
local state=__1l_9[_O0lOa-1]
local ctl=__1l_9[_O0lOa]
local r={iter(state,ctl)}
for i=1,nVars do _O_Ot(r[i]) end
if r[1]~=nil then __1l_9[_O0lOa-nVars]= r[1] else _l1_d=target+1 end end
_OO0Oj[55]=function() local n=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local args={}
for i=1,n do args[n-i+1]=_Il_u() end
local f=_Il_u()
local results
if n==0 then results=table.pack(pcall(f)) else results=table.pack(pcall(f,table.unpack(args,1,n))) end
local ok=results[1]
_O_Ot(ok)
if ok then for i=2,results.n do _O_Ot(results[i]) end else _O_Ot(results[2]) end end
_OO0Oj[9]=function() local n=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local args={}
for i=1,n do args[n-i+1]=_Il_u() end
local handler=_Il_u()
local f=_Il_u()
local results
if n==0 then results=table.pack(xpcall(f,handler)) else results=table.pack(xpcall(f,handler,table.unpack(args,1,n))) end
local ok=results[1]
_O_Ot(ok)
for i=2,results.n do _O_Ot(results[i]) end end
_OO0Oj[33]=function() local iS=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local sS=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local vS=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local it=_1IO00q(iS)
if type(it)=="table" then local ok2,mt=pcall(getmetatable,it)
if ok2 and type(mt)=="table" and mt.__iter then local fn=mt.__iter(it)
_l01I_r(iS,fn) elseif ok2 and type(mt)=="table" and mt.__call then else _l01I_r(iS,next)
_l01I_r(sS,it)
_l01I_r(vS,nil) end end end
_OO0Oj[52]=function() local a=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local b=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local c=_0I0O7[_l1_d]
_l1_d=_l1_d+1
_l01I_r(c,_1IO00q(a)+_1IO00q(b)) end
_OO0Oj[59]=function() local a=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local b=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local c=_0I0O7[_l1_d]
_l1_d=_l1_d+1
_l01I_r(c,_1IO00q(a)-_1IO00q(b)) end
_OO0Oj[61]=function() local a=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local b=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local c=_0I0O7[_l1_d]
_l1_d=_l1_d+1
_l01I_r(c,_1IO00q(a)*_1IO00q(b)) end
_OO0Oj[4]=function() local k=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local s=_0I0O7[_l1_d]
_l1_d=_l1_d+1
_l01I_r(s,_0_OO119(k+1)) end
_OO0Oj[20]=function() local a=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local b=_0I0O7[_l1_d]
_l1_d=_l1_d+1
_l01I_r(b,_1IO00q(a)) end
_OO0Oj[34]=function() local a=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local k=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local c=_0I0O7[_l1_d]
_l1_d=_l1_d+1
_l01I_r(c,_1IO00q(a)+_0_OO119(k+1)) end
_OO0Oj[19]=function() local a=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local b=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local c=_0I0O7[_l1_d]
_l1_d=_l1_d+1
_l01I_r(c,_1IO00q(a).._1IO00q(b)) end
_OO0Oj[13]=function() local _=_O0lOa end
_OO0Oj[2]=function() local _a=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local _=__1l_9[_a] or 0 end
_OO0Oj[43]=function() local _a=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local _b=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local _=bit32.bxor(_a,_b) end
_OO0Oj[47]=function() local _a=_0I0O7[_l1_d]
_l1_d=_l1_d+1
if _IO11a==0 then _O_Ot(_1IO00q(_a)) else _O_Ot(_0_OO119(_a+1)) end end
while true do
if _I0I_k or _l1_d>_IO0017 then break end
local op=_0I0O7[_l1_d]
_l1_d=_l1_d+1
local h=_OO0Oj[op]
if h then h() end
end
if _I0I_k then
if _01O1p then return table.unpack(_01O1p,1,_01O1p.n or #_01O1p) end
if _Il0O_l then
if _011o==0 then return end
return table.unpack(__1l_9,_0l_1m+1,_OI01n)
end
return
end
return nil
end
local __112h={}
local _1O02g={254,244,254,245,250,220,244,236,246,199,244,197,245,217,245,199,244,180,245}
local _l0O2f={1,2,{43,219,158,43,231}}
return __l1O_0(_l0O2f,_1O02g,_00O01,__112h)