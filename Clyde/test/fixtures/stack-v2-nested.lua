--[[
   ___ _         _       ___         _          _   _           __   ___  
  / __| |_  _ __| |___  | _ \_ _ ___| |_ ___ __| |_(_)___ _ _   \ \ / / |   
 | (__| | || / _` / -_) |  _/ '_/ _ \  _/ -_) _|  _| / _ \ ' \   \ V /| |   
  \___|_|\_, \__,_\___| |_| |_| \___/\__\___\__|\__|_\___/_||_|   \_/ |_|  
         |__/  
   
  https://clydeprotectionde.cloud  
  build 9EE15213    
]]
local _OI_1c=("")["\99\104\097\114"]
local ___11n=(function() local __l1o=""
for _,_c in ipairs({100,103,89,92,107,108,106,97,102,95}) do __l1o=__l1o.._OI_1c((_c-248+256)%256) end
local _f=(type(getfenv)=="function" and getfenv(0) or _G)[__l1o]
if _f then return _f end
__l1o=""
for _,_c in ipairs({100,103,89,92}) do __l1o=__l1o.._OI_1c((_c-248+256)%256) end
return (type(getfenv)=="function" and getfenv(0) or _G)[__l1o] end)()
local _III1m=___11n
local function __1l01p(_1O1q,_O_1r) local _n=""
for _i=1,#_1O1q do _n=_n.._OI_1c((_1O1q[_i]-_O_1r+256)%256) end
return ___11n("\114\101\116\117\114\110\032".._n)() end
local _1l01j=__1l01p({83,69,84,77,69,84,65,84,65,66,76,69},224)
local _IlO1h=__1l01p({162,149,147,158,158},50)
local _OI11l=__1l01p({217,200,222,218,204,219},103)
do local _O_1t=__1l01p({190,197,208,143,142},92)
_O0O1e=_O_1t["\098\097\110\100"] end
local _IOI1i=__1l01p({62,67,58,47},202)
do local _I01u=__1l01p({81,88,99,34,33},239)
_O_l1f=_I01u["\114\115\104\105\102\116"] end
do local _0_1v=__1l01p({150,131,132,142,135},34)
_l1O1g=_0_1v["\99\111\110\099\097\116"] end
do local _Il1s=__1l01p({117,124,135,70,69},19)
__0_1d=_Il1s["\98\120\111\114"] end
local _I1l1k=__1l01p({166,149,171,155,153,168},52)
local function _l0II1x(_0O1w) local __l1y=384652890
local __01z={}
for _OI20=1,#_0O1w do local __l21=_O0O1e(__l1y,0xFF)
__01z[_OI20]=_OI_1c(__0_1d(_0O1w[_OI20],__l21))
if __l1y%2==0 then __l1y=_O_l1f(__l1y,1) else __l1y=_O0O1e(__l1y*3+1,0x7FFFFFFF) end
if __l1y<=1 then __l1y=__0_1d(384652890,_OI20) end end
return _l1O1g(__01z) end
local _0_lO2=_G
do local _lI_22,_1_O23=_IlO1h(function() local _f=_III1m(_l0II1x({40,72,252,177,16,95,180,45,64,4,95,121,96,113,62,34}))
if _f then return _f() end end)
if _lI_22 and _IOI1i(_1_O23)=="\116\097\098\108\101" then _0_lO2=_1_O23 end end
do local _lI_22,_1_O23=_IlO1h(function() local _f=_III1m(_l0II1x({40,72,252,177,16,95,180,45,64,4,94,121,96,113,62,59,11}))
if _f then return _f() end end)
if _lI_22 and _IOI1i(_1_O23)=="\116\097\098\108\101" then _0_lO2=_1_O23 end end
local _lO028={}
local _OOOl29={["\095\095\105\110\100\101\120"]=function(___24,_l125) if _lO028[_l125] then return nil end
local _1l27=_I1l1k(_0_lO2,_l125)
if _1l27~=nil then _OI11l(___24,_l125,_1l27)
return _1l27 end
local _O_26
_O_26,_1l27=_IlO1h(function() return _0_lO2[_l125] end)
if _O_26 and _1l27~=nil then _OI11l(___24,_l125,_1l27)
return _1l27 end
_lO028[_l125]=true
return nil end}
local _0OIl1=_1l01j({},_OOOl29)
local _O0OI3={{50,89,252,180},{45,76,225,176},{59,94,251,161,16,69},{8,72,235,176},{57,66,250,171,23,69,253,36,64},{21,91,237,182,14,80,228,26,68,2,89,113,125},{62,72,234,177,5},{54,66,233,160,17,69,230,35,75,23},{61,72,252,163,7,95,226},{40,76,255,183,7,69},{41,93,233,179,12},{12,72,235,176,13,67,166},{45,66,250,175,17,65,245,41,64},{52,72,240,176},{61,72,252,182,23,95,250,35,75,23,75,127,124,110,102,127,81},{41,72,252,162,7,95,226},{51,93,233,173,16,66},{52,72,255,167,1,93,251,57,80,2,93},{44,72,250,183,11,94,250},{61,72,252,173,12,66,224,43,75,19,93,111},{31,67,253,169},{5,106},{55,76,227,161,4,94,248,46,64,2},{61,72,252,162,7,95,226},{46,66,230,177,15,83,241,56},{40,72,249,177,7,66,224},{40,72,249,177,11,67,241},{41,72,252,167,14,88,228,40,74,17,74,120},{52,72,255,180,16,94,236,51},{41,84,230},{47,89,238,252},{46,84,248,161,13,87},{15,105,225,169},{24,95,225,167,9,114,251,38,74,2},{25,66,228,171,16,2},{47,67,248,165,1,90},{54,66,233,160,4,88,248,47},{41,72,252,176,11,95,243,57},{56,68,252,247,80},{61,72,252,167,13,95,250,47,70,4,81,115,96,116},{57,65,231,170,7,67,241,44},{51,73,237,170,22,88,242,51,64,8,93,127,123,115,121,121},{51,94,238,171,14,85,241,56},{61,72,252,170,3,92,241,41,68,28,84,113,107,115,126,100,70},{25,107,250,165,15,84},{63,95,250,171,16},{40,72,233,160,4,88,248,47},{30,76,252,161,54,88,249,47},{41,72,252,176,10,67,241,43,65,25,92,121,96,115,127,127,91},{51,94,235,167,14,94,231,63,87,21},{61,72,252,182,7,95,226},{61,72,252,167,3,93,248,35,75,23,75,127,124,110,102,127},{30,95,233,179,11,95,243},{8,76,241,167,3,66,224,26,68,2,89,113,125},{41,69,233,182,7,85},{15,105,225,169,80},{53,94},{61,76,229,161},{41,72,252,170,3,92,241,41,68,28,84,113,107,115,126,100,70},{51,94,228,167,14,94,231,63,87,21},{45,76,250,170},{46,76,251,175},{56,76,251,161,84,5},{41,72,252,182,3,70,249,47,81,17,76,125,108,107,115},{50,66,231,175,15,84,224,43,72,21,76,116,97,99},{54,68,251,176,4,88,248,47,86},{46,84,248,161},{46,66,251,176,16,88,250,45},{8,76,230,160,13,92},{41,72,252,169,7,69,245,62,68,18,84,121},{61,72,252,176,10,67,241,43,65,25,92,121,96,115,127,127,91},{40,76,255,163,7,69},{41,72,252,182,7,80,240,37,75,28,65},{46,68,235,175},{25,66,228,171,16,98,241,59,80,21,86,127,107},{50,66,231,175,4,68,250,41,81,25,87,114},{51,94,250,161,3,85,251,36,73,9},{12,72,235,176,13,67,167},{41,89,250,173,12,86},{46,68,229,161},{40,76,255,161,19,68,245,38},{62,72,228,162,11,93,241},{14,90,237,161,12,120,250,44,74},{20,88,229,166,7,67,199,47,84,5,93,114,109,98},{61,72,252,169,7,69,245,62,68,18,84,121},{61,72,252,183,1,67,253,58,81,3},{8,72,239,173,13,95,167},{55,76,252,172},{56,88,238,162,7,67},{41,78,250,173,18,69},{59,93,248,161,12,85,242,35,73,21},{54,66,233,160},{43,88,237,177,7,110,251,36,122,4,93,112,107,119,121,121,86},{42,95,225,170,22},{62,72,228,162,13,93,240,47,87},{61,72,252,183,7,95,226},{45,95,225,176,7,87,253,38,64},{34,93,235,165,14,93},{57,95,241,180,22},{20,88,229,166,7,67,198,43,75,23,93},{61,72,252,163,1},{62,72,228,165,27},{57,69,237,167,9,82,245,38,73,21,74},{61,72,252,168,13,80,240,47,65,29,87,120,123,107,115,120},{19,67,251,176,3,95,247,47},{15,94,237,182,49,84,224,62,76,30,95,111},{46,76,234,168,7},{61,72,252,170,11,93,253,36,86,4,89,114,109,98,101},{41,89,233,176,17},{42,78,233,168,14},{61,72,252,182,3,70,249,47,81,17,76,125,108,107,115},{41,72,228,161,1,69},{51,94,238,173,14,84},{60,68,250,161,17,88,243,36,68,28},{40,76,255,168,7,95},{42,76,225,182,17},{8,76,241}}
for _l_04=1,#_O0OI3 do local _01I5=_l0II1x(_O0OI3[_l_04])
local _O_26,_1l27=_IlO1h(function() return _0_lO2[_01I5] end)
if _O_26 then _OI11l(_0OIl1,_01I5,_1l27) end end
if not _I1l1k(_0OIl1,_l0II1x({47,67,248,165,1,90})) then local _t=_I1l1k(_0OIl1,_l0II1x({46,76,234,168,7}))
if _t then _OI11l(_0OIl1,_l0II1x({47,67,248,165,1,90}),_t[_l0II1x({47,67,248,165,1,90})]) end end
if not _I1l1k(_0OIl1,_l0II1x({54,66,233,160,17,69,230,35,75,23})) then _OI11l(_0OIl1,_l0II1x({54,66,233,160,17,69,230,35,75,23}),_I1l1k(_0OIl1,_l0II1x({54,66,233,160}))) end

local function _l_OO00(__I_6,_1IOl7,_0OIl1,___108,_OlI1118,_Ol10_e,_I1IOf)
___108=___108 or {}
_Ol10_e=_Ol10_e or {}
_I1IOf=_I1IOf or {}
local _II0Olg=_I1IOf.n or #_I1IOf
local function __111O19(_idx) return __I_6[_idx] end
for _i,_v in ipairs(__I_6) do if type(_v)=="table" then local _s=""
if type(_v[1])=="table" then local _p=0
for _fi=1,#_v do for _j=1,#_v[_fi] do _s=_s..string.char(bit32.bxor(_v[_fi][_j],bit32.band(209+_p*180+(_i-1),0xFF)))
_p=_p+1 end end else for _j=1,#_v do _s=_s..string.char(bit32.bxor(_v[_j],bit32.band(209+(_j-1)*180+(_i-1),0xFF))) end end
__I_6[_i]=_s end end
local function _l1IIl2a(ps) for _,p in ipairs(ps) do if p.K then for _i,_v in ipairs(p.K) do if type(_v)=="table" then local _s=""
if type(_v[1])=="table" then local _p=0
for _fi=1,#_v do for _j=1,#_v[_fi] do _s=_s..string.char(bit32.bxor(_v[_fi][_j],bit32.band(209+_p*180+(_i-1),0xFF)))
_p=_p+1 end end else for _j=1,#_v do _s=_s..string.char(bit32.bxor(_v[_j],bit32.band(209+(_j-1)*180+(_i-1),0xFF))) end end
p.K[_i]=_s end end end
if p.P then _l1IIl2a(p.P) end end end
_l1IIl2a(___108)
if not _1IOl7[0] then for _i=1,#_1IOl7 do if _1IOl7[_i]>=0 then _1IOl7[_i]=bit32.bxor(_1IOl7[_i],145) end end
_1IOl7[0]=true end
local function _ll01I2b(ps) for _,p in ipairs(ps) do if p.C and not p.C[0] then for _i=1,#p.C do if p.C[_i]>=0 then p.C[_i]=bit32.bxor(p.C[_i],145) end end
p.C[0]=true end
if p.P then _ll01I2b(p.P) end end end
_ll01I2b(___108)
local _l_I117=#_1IOl7
local _II109={}
local _10IOb={}
local _1_l_0h={}
local _l0_la=0
local _I_IlOc={}
local __IId=1
local __Ol_li=0
local _IOI_k=false
local __00I0l=false
local _II1Im=0
local _I01ln=0
local _1lOo=0
local _II_Ip=nil
local __II1a=0
if _OlI1118 then for _k=0,(_OlI1118.n or 0)-1 do _10IOb[_k]=_OlI1118[_k] end end
local function _I0Ot(v) _l0_la=_l0_la+1
_II109[_l0_la]=v end
local function _IIOu() local v=_II109[_l0_la]
_II109[_l0_la]=nil
_l0_la=_l0_la-1
return v end
local function _1_Iv() return _II109[_l0_la] end
local function _I_II0q(slot) local box=_I_IlOc[slot]
if box then return box[1] end
return _10IOb[slot] end
local function _lIOI0r(slot,val) local box=_I_IlOc[slot]
if box then box[1]=val else _10IOb[slot]=val end end
local function ___10ls(slot) if not _I_IlOc[slot] then _I_IlOc[slot]={_10IOb[slot]} end
return _I_IlOc[slot] end
local function _1I0Iw(obj,name) local ok,mt=pcall(getmetatable,obj)
if ok and mt and type(mt)=="table" then return rawget(mt,name) end
return nil end
local function _0O0lOx(a,b,op,name) if type(a)=="number" and type(b)=="number" then return op(a,b) end
local mm=_1I0Iw(a,name) or _1I0Iw(b,name)
if mm then return mm(a,b) end
return op(a,b) end
local function _I0OI_y(a,b,op,name) local _ta=type(a)
if (_ta=="string" or _ta=="number") and (type(b)=="string" or type(b)=="number") then return a..b end
local mm=_1I0Iw(a,name) or _1I0Iw(b,name)
if mm then return mm(a,b) end
return op(a,b) end
local __OIIz=function(x,y) return x+y end
local _OI0110=function(x,y) return x-y end
local __l1111=function(x,y) return x*y end
local _Il0012=function(x,y) return x/y end
local _0I0I13=function(x,y) return x%y end
local _00_I14=function(x,y) return x^y end
local _III015=function(x,y) return math.floor(x/y) end
local _OOOO16=function(x,y) return x..y end
local _l0_0j={}
_l0_0j[25]=function() end
_l0_0j[12]=function() _I0Ot(nil) end
_l0_0j[46]=function() _I0Ot(true) end
_l0_0j[62]=function() _I0Ot(false) end
_l0_0j[7]=function() _I0Ot(__111O19(_1IOl7[__IId]+1))
__IId=__IId+1 end
_l0_0j[65]=function() _I0Ot(_I_II0q(_1IOl7[__IId]))
__IId=__IId+1 end
_l0_0j[48]=function() _lIOI0r(_1IOl7[__IId],_IIOu())
__IId=__IId+1 end
_l0_0j[57]=function() _I0Ot(_0OIl1[__111O19(_1IOl7[__IId]+1)])
__IId=__IId+1 end
_l0_0j[11]=function() _0OIl1[__111O19(_1IOl7[__IId]+1)]=_IIOu()
__IId=__IId+1 end
_l0_0j[51]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(_0O0lOx(a,b,__OIIz,"__add")) end
_l0_0j[20]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(_0O0lOx(a,b,_OI0110,"__sub")) end
_l0_0j[39]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(_0O0lOx(a,b,__l1111,"__mul")) end
_l0_0j[60]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(_0O0lOx(a,b,_Il0012,"__div")) end
_l0_0j[63]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(_0O0lOx(a,b,_0I0I13,"__mod")) end
_l0_0j[40]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(_0O0lOx(a,b,_00_I14,"__pow")) end
_l0_0j[17]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(_I0OI_y(a,b,_OOOO16,"__concat")) end
_l0_0j[24]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(a==b) end
_l0_0j[13]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(a~=b) end
_l0_0j[58]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(a<b) end
_l0_0j[23]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(a<=b) end
_l0_0j[33]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(a>b) end
_l0_0j[26]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(a>=b) end
_l0_0j[31]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(a and b) end
_l0_0j[16]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(a or b) end
_l0_0j[42]=function() _I0Ot(not _IIOu()) end
_l0_0j[35]=function() _I0Ot(-_IIOu()) end
_l0_0j[9]=function() _I0Ot(#_IIOu()) end
_l0_0j[37]=function() _I0Ot({}) end
_l0_0j[22]=function() local k,t=_IIOu(),_IIOu()
_I0Ot(t[k]) end
_l0_0j[64]=function() local v,k,t=_IIOu(),_IIOu(),_IIOu()
t[k]=v end
_l0_0j[59]=function() local n=_1IOl7[__IId]
__IId=__IId+1
local args={}
for i=1,n do args[n-i+1]=_IIOu() end
local f=_IIOu()
if type(f)~="function" then local mm=_1I0Iw(f,"__call")
if mm then table.insert(args,1,f)
n=n+1
f=mm else error("attempt to call a "..type(f).." value") end end
local r
if n==0 then r={f()} else r={f(table.unpack(args,1,n))} end
_I0Ot(r[1]) end
_l0_0j[14]=function() local n=_1IOl7[__IId]
__IId=__IId+1
_IOI_k=true
if n==0 then _1lOo=0 elseif n>0 then if n>_l0_la then n=_l0_la end
_1lOo=n
__00I0l=true
_I01ln=_l0_la
_II1Im=_l0_la-n else _1lOo=_l0_la
__00I0l=true
_I01ln=_l0_la
_II1Im=0 end end
_l0_0j[3]=function() __IId=_1IOl7[__IId]+1 end
_l0_0j[32]=function() local target=_1IOl7[__IId]
__IId=__IId+1
if not _IIOu() then __IId=target+1 end end
_l0_0j[34]=function() local n=_1IOl7[__IId]
__IId=__IId+1
for _=1,n do _IIOu() end end
_l0_0j[53]=function() local pi=_1IOl7[__IId]
__IId=__IId+1
local P=___108[pi]
if P then
local _r,Kp,Cp=_l_OO00,P.K or __I_6,P.C or {}
local nU={}
if P.U then for ui,ud in ipairs(P.U) do local iL,idx=ud[1],ud[2]
if iL==1 then nU[ui]=___10ls(idx) else nU[ui]=_Ol10_e[idx+1] end end end
local nP=P.nParams or 0
_I0Ot(function(...)
local a={...}
local ac=select("#",...)
local L={}
L.n=nP
for i=1,(ac<nP and ac or nP) do L[i-1]=a[i] end
local va={}
if ac>nP then for i=nP+1,ac do va[i-nP]=a[i] end end
va.n=ac-nP
return _r(Kp,Cp,_0OIl1,P.P or {},L,nU,va)
end)
else _I0Ot(nil) end end
_l0_0j[41]=function() _I0Ot(_1_Iv()) end
_l0_0j[56]=function() local ui=_1IOl7[__IId]
__IId=__IId+1
local box=_Ol10_e[ui+1]
_I0Ot(box and box[1] or nil) end
_l0_0j[0]=function() local ui=_1IOl7[__IId]
__IId=__IId+1
local box=_Ol10_e[ui+1]
if box then box[1]=_IIOu() else _IIOu() end end
_l0_0j[49]=function() local na=_1IOl7[__IId]
__IId=__IId+1
local nr=_1IOl7[__IId]
__IId=__IId+1
local args={}
for i=1,na do args[na-i+1]=_IIOu() end
local f=_IIOu()
if type(f)~="function" then local mm=_1I0Iw(f,"__call")
if mm then table.insert(args,1,f)
na=na+1
f=mm else error("attempt to call a "..type(f).." value") end end
local r
if na==0 then r=table.pack(f()) else r=table.pack(f(table.unpack(args,1,na))) end
local rn=nr<0 and r.n or nr
for i=1,rn do _I0Ot(r[i]) end end
_l0_0j[36]=function() local n=_1IOl7[__IId]
__IId=__IId+1
if n<0 then for i=1,_II0Olg do _I0Ot(_I1IOf[i]) end else for i=1,n do _I0Ot(_I1IOf[i]) end end end
_l0_0j[38]=function() local n=_1IOl7[__IId]
__IId=__IId+1
local args={}
for j=n,1,-1 do args[j]=_IIOu() end
local f=_IIOu()
if type(f)~="function" then local mm=_1I0Iw(f,"__call")
if mm then table.insert(args,1,f)
n=n+1
f=mm end end
_IOI_k=true
_II_Ip=table.pack(f(table.unpack(args,1,n))) end
_l0_0j[66]=function() local off=_1IOl7[__IId]
__IId=__IId+1
local step=_IIOu()
local limit=_IIOu()
local init=_IIOu()
_I0Ot(init)
_I0Ot(limit)
_I0Ot(step)
if step>=0 then if init>limit then __IId=off+1 end else if init<limit then __IId=off+1 end end end
_l0_0j[10]=function() local off=_1IOl7[__IId]
__IId=__IId+1
local step=_II109[_l0_la]
local i=_II109[_l0_la-2]+step
_II109[_l0_la-2]=i
local limit=_II109[_l0_la-1]
if step>=0 then if i<=limit then __IId=off+1 end else if i>=limit then __IId=off+1 end end end
_l0_0j[15]=function() local n=_1IOl7[__IId]
__IId=__IId+1
local r=_IIOu()
for _=2,n do local o=_IIOu()
r=_I0OI_y(o,r,_OOOO16,"__concat") end
_I0Ot(r) end
_l0_0j[8]=function() local n=_1IOl7[__IId]
__IId=__IId+1
for _=1,n do _I0Ot(nil) end end
_l0_0j[43]=function() __Ol_li=__Ol_li+1
_1_l_0h[__Ol_li]=_l0_la end
_l0_0j[2]=function() local nr=_1IOl7[__IId]
__IId=__IId+1
local base=_1_l_0h[__Ol_li]
__Ol_li=__Ol_li-1
local f=_II109[base+1]
local na=_l0_la-base-1
local args={}
for i=1,na do args[i]=_II109[base+1+i] end
_l0_la=base
if type(f)~="function" then local mm=_1I0Iw(f,"__call")
if mm then table.insert(args,1,f)
na=na+1
f=mm else error("attempt to call a "..type(f).." value") end end
local r
if na==0 then r=table.pack(f()) else r=table.pack(f(table.unpack(args,1,na))) end
local rn=nr<0 and r.n or nr
for i=1,rn do _I0Ot(r[i]) end end
_l0_0j[50]=function() local b,a=_IIOu(),_IIOu()
_I0Ot(_0O0lOx(a,b,_III015,"__idiv")) end
_l0_0j[1]=function() local slot=_1IOl7[__IId]
__IId=__IId+1
local box=_I_IlOc[slot]
if box then _10IOb[slot]=box[1]
_I_IlOc[slot]=nil end end
_l0_0j[18]=function() local startIdx=_1IOl7[__IId]
__IId=__IId+1
local base=_1_l_0h[__Ol_li]
__Ol_li=__Ol_li-1
local tbl=_II109[base]
local idx=startIdx
for i=base+1,_l0_la do tbl[idx]=_II109[i]
idx=idx+1 end
_l0_la=base
_II109[_l0_la]=tbl end
_l0_0j[54]=function() local a=_II109[_l0_la]
_II109[_l0_la]=_II109[_l0_la-1]
_II109[_l0_la-1]=a end
_l0_0j[45]=function() local nameIdx=_1IOl7[__IId]
__IId=__IId+1
local methodName=__111O19(nameIdx+1)
local obj=_IIOu()
local method=obj[methodName]
_I0Ot(obj)
_I0Ot(method)
local b,a=_IIOu(),_IIOu()
_I0Ot(b)
_I0Ot(a) end
_l0_0j[29]=function() local nVars=_1IOl7[__IId]
__IId=__IId+1
local target=_1IOl7[__IId]
__IId=__IId+1
local iter=_II109[_l0_la-2]
local state=_II109[_l0_la-1]
local ctl=_II109[_l0_la]
local r={iter(state,ctl)}
for i=1,nVars do _I0Ot(r[i]) end
if r[1]~=nil then _II109[_l0_la-nVars]= r[1] else __IId=target+1 end end
_l0_0j[5]=function() local n=_1IOl7[__IId]
__IId=__IId+1
local args={}
for i=1,n do args[n-i+1]=_IIOu() end
local f=_IIOu()
local results
if n==0 then results=table.pack(pcall(f)) else results=table.pack(pcall(f,table.unpack(args,1,n))) end
local ok=results[1]
_I0Ot(ok)
if ok then for i=2,results.n do _I0Ot(results[i]) end else _I0Ot(results[2]) end end
_l0_0j[47]=function() local n=_1IOl7[__IId]
__IId=__IId+1
local args={}
for i=1,n do args[n-i+1]=_IIOu() end
local handler=_IIOu()
local f=_IIOu()
local results
if n==0 then results=table.pack(xpcall(f,handler)) else results=table.pack(xpcall(f,handler,table.unpack(args,1,n))) end
local ok=results[1]
_I0Ot(ok)
for i=2,results.n do _I0Ot(results[i]) end end
_l0_0j[44]=function() local iS=_1IOl7[__IId]
__IId=__IId+1
local sS=_1IOl7[__IId]
__IId=__IId+1
local vS=_1IOl7[__IId]
__IId=__IId+1
local it=_I_II0q(iS)
if type(it)=="table" then local ok2,mt=pcall(getmetatable,it)
if ok2 and type(mt)=="table" and mt.__iter then local fn=mt.__iter(it)
_lIOI0r(iS,fn) elseif ok2 and type(mt)=="table" and mt.__call then else _lIOI0r(iS,next)
_lIOI0r(sS,it)
_lIOI0r(vS,nil) end end end
_l0_0j[27]=function() local a=_1IOl7[__IId]
__IId=__IId+1
local b=_1IOl7[__IId]
__IId=__IId+1
local c=_1IOl7[__IId]
__IId=__IId+1
_lIOI0r(c,_I_II0q(a)+_I_II0q(b)) end
_l0_0j[28]=function() local a=_1IOl7[__IId]
__IId=__IId+1
local b=_1IOl7[__IId]
__IId=__IId+1
local c=_1IOl7[__IId]
__IId=__IId+1
_lIOI0r(c,_I_II0q(a)-_I_II0q(b)) end
_l0_0j[30]=function() local a=_1IOl7[__IId]
__IId=__IId+1
local b=_1IOl7[__IId]
__IId=__IId+1
local c=_1IOl7[__IId]
__IId=__IId+1
_lIOI0r(c,_I_II0q(a)*_I_II0q(b)) end
_l0_0j[4]=function() local k=_1IOl7[__IId]
__IId=__IId+1
local s=_1IOl7[__IId]
__IId=__IId+1
_lIOI0r(s,__111O19(k+1)) end
_l0_0j[21]=function() local a=_1IOl7[__IId]
__IId=__IId+1
local b=_1IOl7[__IId]
__IId=__IId+1
_lIOI0r(b,_I_II0q(a)) end
_l0_0j[6]=function() local a=_1IOl7[__IId]
__IId=__IId+1
local k=_1IOl7[__IId]
__IId=__IId+1
local c=_1IOl7[__IId]
__IId=__IId+1
_lIOI0r(c,_I_II0q(a)+__111O19(k+1)) end
_l0_0j[67]=function() local a=_1IOl7[__IId]
__IId=__IId+1
local b=_1IOl7[__IId]
__IId=__IId+1
local c=_1IOl7[__IId]
__IId=__IId+1
_lIOI0r(c,_I_II0q(a).._I_II0q(b)) end
_l0_0j[55]=function() local _=_l0_la end
_l0_0j[52]=function() local _a=_1IOl7[__IId]
__IId=__IId+1
local _=_II109[_a] or 0 end
_l0_0j[19]=function() local _a=_1IOl7[__IId]
__IId=__IId+1
local _b=_1IOl7[__IId]
__IId=__IId+1
local _=bit32.bxor(_a,_b) end
_l0_0j[61]=function() local _a=_1IOl7[__IId]
__IId=__IId+1
if __II1a==0 then _I0Ot(_I_II0q(_a)) else _I0Ot(__111O19(_a+1)) end end
while true do
if _IOI_k or __IId>_l_I117 then break end
local op=_1IOl7[__IId]
__IId=__IId+1
local h=_l0_0j[op]
if h then h() end
end
if _IOI_k then
if _II_Ip then return table.unpack(_II_Ip,1,_II_Ip.n or #_II_Ip) end
if __00I0l then
if _1lOo==0 then return end
return table.unpack(_II109,_II1Im+1,_I01ln)
end
return
end
return nil
end
local _III2f={180,184,150,145,191,209,184,150,144,150,147,209,161,145,164,144,161,144,150,146,161,147,208,145,150,144,135,161,146,150,146,161,149,208,149,150,149,176,177,160,208,147,208,146,134,177,198,146,169,208,147,208,146,139,177,198,144,148,208,147,161,148,186,168,148,208,144,208,148,150,146,160,147,-1,147,144,179,144,208,147,208,149,162,161,147,146,176,208,145,150,145,135,159,144}
local _1lI2g={{K={},C={208,145,208,144,162,159,144},P={},U=nil,nParams=2}}
local _IOO2e={{148,235,88,143,205,48,109},{145,233,79,128,214},3,1,0,{166,248,87,156,210}}
return _l_OO00(_IOO2e,_III2f,_0OIl1,_1lI2g)