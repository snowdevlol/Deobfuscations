-- Polsec / Fulcrum executed path
-- Produced by: .flc (Arena)
-- Method: the input was executed in a simulated Luau state with a bounded loop
--         budget; every dispatch step it took was recorded, and each step was
--         resolved back to the branch in the file that produced it.
-- The statements below are therefore the wrapper's own code, in execution
-- order, with pure numeric expressions folded. VM registers (W[...]) keep their
-- names — they are the wrapper's state, not the original program's variables.
-- This is not the original source: the file does not contain one.

-- engine: Fulcrum (polsec.net)
-- confidence: high (banner, vendor, numericSweep, registerTriples, decoderCalls, fenvProbe)
-- status: budget; body decoded: no
-- stop: loop budget after 200001 instrumented steps (budget 200000, wall 25000 ms, 273 loops instrumented, 8 dispatch sites traced) — POLSEC_LOOP_BUDGET
-- dispatch: 32 distinct steps after collapsing repeats; 8 fetch sites; 19 state groups; 40 statements lifted; 16 steps selected no branch; 14 steps depended on state this pass does not model
-- literals: 14 decoded by the wrapper
-- gate.subscription: 1877729079e77f27:dced58f1da1e6b93
-- gate.digest: 1cda2d6ede765025ace6c34802500902b97f4e9c650ad35ed74bd78a178cc25e
-- gate.notice: Polsec is a Lua whitelisting service, and attempting to deobfuscate, reverse-engineer, or otherwise bypass its protections is against the service’s Terms of Service. Continuing to do so could potentially get the owner or other involved parties in trouble, including account or service consequences. Stop attempting to deobfuscate or bypass Polsec and leave the protected code alone.
-- host calls: Players
-- environment reads: getfenv, print
-- anatomy: 222 register cells, 273 loops, 4752 branch tests, 35 string.char sites, 4047 long numeric constants, 2 source lines
-- note: The wrapper built its own refusal notice and then stopped calling the host. No protected body was decoded, so the path below is the gate it ran.

-- ==== executed path ====
W[107] = getfenv();
W[135] = string;
W[89] = string.char;
ad = function(ag,bs,A)local aW=#bs;if aW==0 then return''end;if 3>aW then A=(A*ag[5]+ag[3])%16777216;local bh=((A//65536)+ag[2])*((A//256)+ag[1])*ag[6]+A;local cT=((bs[1]-bh)*ag[7])%256;if aW==1 then return W[89](cT)end;A=A+bs[1]*ag[4];A=(A*ag[5]+ag[3])%16777216;bh=((A//65536)+ag[2])*((A//256)+ag[1])*ag[6]+A;return W[89](cT,((bs[2]-bh)*ag[7])%256)end;local bC,bu,bh,cu,cl,cn,cm,ct,bF,ci,ch,cU,ck,cp;local bl=bit32.bxor;local bc=(A+ag[7])%16777216;local bt=bl(1023,bc);while true do if bt==bl(1236,bc)then return table.concat(bC)elseif bt==bl(1023,bc)then cu,cp,cn,cm,cl,ct,ck=ag[5],ag[4],ag[7],ag[1],ag[3],ag[2],ag[6];local aP=if aW<1536 then aW else 1536;bC,bF=(if aW>1536 then{}else nil),table.create(aP);ci,ch=W[89],unpack;for aE=1,aP do local bA=bs[aE];A=(A*cu+cl)%16777216;local cg=A//256;local cj=A//65536;bh=(cj+ct)*(cg+cm)*ck+A;bF[aE]=((bA-bh)*cn)%256;A=A+bA*cp end;local bN=ci(ch(bF,1,aP));if aP==aW then return bN end;bC[1]=bN;bu=aP+1;bc=A;bt=bl(1159,bc)elseif bt==bl(1159,bc)then local aP=bu+1535;if aP>aW then aP=aW end;local cd=1;for aE=bu,aP do local bA=bs[aE];A=(A*cu+cl)%16777216;local cg=A//256;local cj=A//65536;bh=(cj+ct)*(cg+cm)*ck+A;bF[cd]=((bA-bh)*cn)%256;A=A+bA*cp;cd=cd+1 end;cU=aP-bu+1;local bN=ci(ch(bF,1,cU));bC[#bC+1]=bN;bu=aP+1;bc=A;if bu>aW then bt=bl(1236,bc)else bt=bl(1159,bc)end end end end;
ae = function(A,bs,ag)local aW=#bs;if aW==0 then return''end;if aW<3 then A=(A*ag[4]+ag[1]*ag[4])%16777216;local bh=A+((A//256)+ag[3])*((A//65536)+ag[5])*ag[2];local cT=(bs[1]*ag[7]-bh)%256;if aW==1 then return W[89](cT)end;A=A+bs[1]*ag[6];A=(A*ag[4]+ag[1]*ag[4])%16777216;bh=A+((A//256)+ag[3])*((A//65536)+ag[5])*ag[2];return W[89](cT,(bs[2]*ag[7]-bh)%256)end;local bC,bu,bh,cu,cl,cn,cm,ct,bF,ci,ch,cU,ck,cp;local bl=bit32.bxor;local bc=(A+ag[7])%16777216;local bt=bl(1210,bc);while true do if bl(bt,bc)==1168 then local aP=bu+1535;if aP>aW then aP=aW end;local cd=1;for aE=bu,aP do local bA=bs[aE];A=(A*cu+cl)%16777216;local cg=A//256;local cj=A//65536;bh=A+(cg+cm)*(cj+ct)*ck;bF[cd]=(bA*cn-bh)%256;A=A+bA*cp;cd=cd+1 end;cU=aP-bu+1;local bN=ci(ch(bF,1,cU));bC[#bC+1]=bN;bu=aP+1;bc=A;if bu>aW then bt=bl(1001,bc)else bt=bl(1168,bc)end elseif bl(bt,bc)==1210 then ct,cp,cu,cn,cl,cm,ck=ag[5],ag[6],ag[4],ag[7],ag[1]*ag[4],ag[3],ag[2];local aP=if aW<1536 then aW else 1536;bC,bF=(if aW>1536 then{}else nil),table.create(aP);ci,ch=W[89],unpack;for aE=1,aP do local bA=bs[aE];A=(A*cu+cl)%16777216;local cg=A//256;local cj=A//65536;bh=A+(cg+cm)*(cj+ct)*ck;bF[aE]=(bA*cn-bh)%256;A=A+bA*cp end;local bN=ci(ch(bF,1,aP));if aP==aW then return bN end;bC[1]=bN;bu=aP+1;bc=A;bt=bl(1168,bc)elseif bl(bt,bc)==1001 then return table.concat(bC)end end end;
ah = function(A,ag,bs)local aW=#bs;if aW==0 then return''end;if aW<3 then A=(A*ag[6]+-ag[2])%16777216;local bh=A+((A//65536)+ag[1])*(ag[4]*((A//256)+ag[7]));local cT=((bs[1]+bh)*ag[5])%256;if aW==1 then return W[89](cT)end;A=A+bs[1]*ag[3];A=(A*ag[6]+-ag[2])%16777216;bh=A+((A//65536)+ag[1])*(ag[4]*((A//256)+ag[7]));return W[89](cT,((bs[2]+bh)*ag[5])%256)end;local bC,bu,bh,cu,cl,cn,cm,ct,bF,ci,ch,cU,ck,cp;local bl=bit32.bxor;local bc=(A+ag[5])%16777216;local bt=bl(1177,bc);while true do if bt==bl(1164,bc)then local aP=bu+2047;if aP>aW then aP=aW end;local cd=1;for aE=bu,aP do local bA=bs[aE];A=(A*cu+cl)%16777216;local cg=A//256;local cj=A//65536;bh=A+(cj+ct)*(ck*(cg+cm));bF[cd]=((bA+bh)*cn)%256;A=A+bA*cp;cd=cd+1 end;cU=aP-bu+1;local bN=ci(ch(bF,1,cU));bC[#bC+1]=bN;bu=aP+1;bc=A;if bu>aW then bt=bl(1197,bc)else bt=bl(1164,bc)end elseif bt==bl(1177,bc)then ck,cn,cu,cm,cp,ct,cl=ag[4],ag[5],ag[6],ag[7],ag[3],ag[1],-ag[2];local aP=if aW<2048 then aW else 2048;bC,bF=(if aW>2048 then{}else nil),table.create(aP);ci,ch=W[89],unpack;for aE=1,aP do local bA=bs[aE];A=(A*cu+cl)%16777216;local cg=A//256;local cj=A//65536;bh=A+(cj+ct)*(ck*(cg+cm));bF[aE]=((bA+bh)*cn)%256;A=A+bA*cp end;local bN=ci(ch(bF,1,aP));if aP==aW then return bN end;bC[1]=bN;bu=aP+1;bc=A;bt=bl(1164,bc)elseif bt==bl(1197,bc)then return table.concat(bC)end end end;
af = function(A,bs,ag)local aW=#bs;if aW==0 then return''end;if 3>aW then A=(A*ag[2]+-ag[4]*ag[2])%16777216;local bh=((A//65536)+ag[5])*((A//256)+ag[6])*ag[1]+A;local cT=(bs[1]*ag[3]+bh)%256;if aW==1 then return W[89](cT)end;A=A+bs[1]*ag[7];A=(A*ag[2]+-ag[4]*ag[2])%16777216;bh=((A//65536)+ag[5])*((A//256)+ag[6])*ag[1]+A;return W[89](cT,(bs[2]*ag[3]+bh)%256)end;local bC,bu,bh,cu,cl,cn,cm,ct,bF,ci,ch,cU,ck,cp;local bl=bit32.bxor;local bc=(A+ag[3])%16777216;local bt=bl(1051,bc);while true do if bt==bl(1051,bc)then cl,cu,cn,cm,ct,cp,ck=-ag[4]*ag[2],ag[2],ag[3],ag[6],ag[5],ag[7],ag[1];local aP=if aW<2048 then aW else 2048;bC,bF=(if aW>2048 then{}else nil),table.create(aP);ci,ch=W[89],unpack;for aE=1,aP do local bA=bs[aE];A=(A*cu+cl)%16777216;local cg=A//256;local cj=A//65536;bh=(cj+ct)*(cg+cm)*ck+A;bF[aE]=(bA*cn+bh)%256;A=A+bA*cp end;local bN=ci(ch(bF,1,aP));if aP==aW then return bN end;bC[1]=bN;bu=aP+1;bc=A;bt=bl(1124,bc)elseif bt==bl(1122,bc)then return table.concat(bC)elseif bt==bl(1124,bc)then local aP=bu+2047;if aP>aW then aP=aW end;local cd=1;for aE=bu,aP do local bA=bs[aE];A=(A*cu+cl)%16777216;local cg=A//256;local cj=A//65536;bh=(cj+ct)*(cg+cm)*ck+A;bF[cd]=(bA*cn+bh)%256;A=A+bA*cp;cd=cd+1 end;cU=aP-bu+1;local bN=ci(ch(bF,1,cU));bC[#bC+1]=bN;bu=aP+1;bc=A;if bu>aW then bt=bl(1122,bc)else bt=bl(1124,bc)end end end end;
y[1],c,C,O = C, O, y[1], c;
U = m(U,6);
W[62] = W[89](((19+256-173)-(((19+256-173))//256)*256),((80+256-225)-(((80+256-225))//256)*256),((43+256-185)-(((43+256-185))//256)*256),((63+256-210)-(((63+256-210))//256)*256),((237+256-140)-(((237+256-140))//256)*256),((13+256-153)-(((13+256-153))//256)*256));
W[33] = W[135][W[62]];
k,l[1],W[476][4][1],y[1] = y[1], C, k, l[1];
g = m(0x19,g);
if fl==nil then k=ah(t,Y,W[476][4][1]);fl=k end;
e[1],I[1] = I[1], e[1];
g = m(g,0x8a7cb15);
if W[202]==321496 then if fC==nil then k='';W[476][4][1]={(33+3)-3,162,217,189,(216+30)-30,253,245,32,(176-11)+11,83,117,31,48,(109-3)+3,(217+22)-22,107,222,223,(26-11)+11,164,148,(127+23)-23,224,134,(54+5)-5,(248-5)+5,62,0,172,78,(16+30)-30,91,121};Y={(433667448-J),(434527032-J),(433708168-J),(433667522-J),(433667352-J),(435416074-J),(J-433667252)};t=(J-419869860)end;do local P;P=o[1];o[1]=W[476][4][1];W[476][4][1]=P end;U,g=m(g,23),U else W[1009]=W[202]end;
if fC==nil then k=ah(t,Y,o[1]);fC=k end;
do local P;P=q;q=e[1];e[1]=c;c=P end;
U,g = g, m(U,0x2);
if gb==nil then k=ad(Y,o[1],t);gb=k end;
do local P;W[476][2][1]=W[476][4][1];W[476][4][1]=k;W[476][1][1]=q;P=O;O=y[1];y[1]=P end;
g = m(0x14,g);
if ff==nil then Y={(J-241239806),(J-241239748),(241662202-J),(241261264-J),(245166726-J),(J-241239744),(J-241239804)};t=(253304737-J);W[476][4][1]='';o[1]={137,(87-19)+19,(193+6)-6,254,219,102,207,150,77,(51+4)-4,12,1,47,146,(67-21)+21,160,234,(50+9)-9,164,52,12,111,187,131,62,80,142,244,162,(189-5)+5,98,74,(235+10)-10,228,1,191,93,140,228,(4+13)-13,241,17,60,135,(42+3)-3,24,192,251,29,178,98,226,232,55,170,88,9,154,138,249,129,216,(193+10)-10,243,135,88,(14+10)-10,(237-3)+3,210,113,234,231,131,225,247,(159-17)+17,186,22,182,98,237,54,(120-23)+23,(163+30)-30,2,(64-1)+1,(156-9)+9,234,128,(149+29)-29,110,12,107,204,128,(200+19)-19,106,80,127,30,227,(94+31)-31,48,(12+24)-24,79,191,118,30,175,209,141,170,69,(100+5)-5,70,174,(219+9)-9,(74+15)-15,56,245,(194-29)+29,(41+20)-20,10,(51-11)+11,189,38,(234+17)-17,158,(12-2)+2,153,86,36,120,197,168,27,(185-13)+13,(38+15)-15,(88-10)+10,136,7,178,165,254,(42+13)-13,146,137,92,19,(95-13)+13,182,181,97,178,(95+12)-12,126,186,228,203,223,124,230,133,152,171,175,113,128,90,111,12,132,60,175,32,181,(218+24)-24,128,10,(23-7)+7,6,(114-5)+5,221,19,(135-22)+22,205,(90-25)+25,(216-15)+15,(98-27)+27,(141+1)-1,188,207,101,113,73,32,(254-31)+31,92,126,57,18,105,(148-16)+16,51,110,124,117,156,43,(30+10)-10,253,(139-6)+6,91,(121-3)+3,81,109,247,72,(122-18)+18,210,47,187,(132-27)+27,162,135,196,210,(202-16)+16,209,149,207,197,72,99,12,82,(60+10)-10,47,(123-5)+5,254,130,31,232,93,111,112,170,(14+11)-11,11,99,(173-22)+22,142,73,150,9,(160-20)+20,216,71,173,(58+4)-4,122,95,(104+25)-25,92,165,53,168,112,215,(32-12)+12,(238-9)+9,108,110,57,75,(6+19)-19,161,95,83,(4+3)-3,42,162,222,224,201,(91+1)-1,198,(183+28)-28,45,6,235,(92-19)+19,(89-13)+13,20,25,188,62,87,112,126,251,184,(2+21)-21,108,33,117,(61+18)-18,192,(51+31)-31,242,21,(58+13)-13,62,(31-6)+6,156,(188+4)-4,(10+10)-10,(109-10)+10,177,213,65,22,200,119,53,26,97,69,83,27,85,132,58,(187+29)-29,114,(153-22)+22,18,188,189,198,37,(46+4)-4,93,150,(36-6)+6,(188-19)+19,47,162,176,86,(13+14)-14,123,175,(81-25)+25,(0+17)-17,135,216,57,(167+8)-8,50,96,164,137,244,149,(66-2)+2,122,202,67,215,(223+16)-16,62,(101-24)+24,(14+23)-23,188,169,(202+14)-14,(188+8)-8,106,159,(177+9)-9,216,32,147}end;
if ff==nil then W[476][4][1]=ad(Y,o[1],t);ff=W[476][4][1]end;
W[476][4][1],W[476][2][1],y[1],C,W[476][1][1] = W[476][1][1], C, W[476][2][1], y[1], W[476][4][1];
U = m(4,U);
if W[202]==321496 then if fZ==nil then o[1]=(342736467-J);W[476][4][1]='';W[476][1][1]={(328107548-J),(329467708-J),(328107686-J),(J-324327750),(328107778-J),(J-328107372),(J-328052768)};t={26,163,176,(154+5)-5,(84+29)-29,19,33,84,(124+8)-8,62,(115+29)-29,226,8,(48-31)+31,81,67,156,37,133,230,40,192,46,56,16,(164-2)+2,92,(116-24)+24,187,242,160,136,51,189,249,12,72,97,250,98,88,26,177,54,182,89,(41-6)+6,75,(85+14)-14,(223-6)+6,96,27,(202+20)-20,138,191,186,192,(60+18)-18,194,228,207,242,230,(124-25)+25}end;o[1],t,W[476][2][1],Y,y[1]=Y,W[476][2][1],t,o[1],k;U=m(U,0x9)else W[917]=W[202]end;
if fZ==nil then W[476][4][1]=af(Y,W[476][2][1],W[476][1][1]);fZ=W[476][4][1]end;
W[476][2][1],W[476][1][1],I[1],B,e[1],t = e[1], t, B, I[1], W[476][2][1], W[476][1][1];
U = m(0x1a,U);
if fT==nil then W[476][1][1]=(J-120702963);W[476][4][1]='';o[1]={(135882928-J),(135663182-J),(135663336-J),(137987214-J),(135663256-J),(J-135629528),(J-135663054)};k={(243-9)+9,(99+27)-27,138,235,154,(44+30)-30}end;
do local P;y[1]=o[1];P=t;t=B;B=W[476][2][1];W[476][2][1]=P end;
g = m(g,14);
if fT==nil then W[476][4][1]=ae(W[476][1][1],k,y[1]);fT=W[476][4][1]end;
do local P;P=e[1];e[1]=C;C=P;P=W[476][4][1];W[476][4][1]=y[1];y[1]=P end;
U = m(1,U);
if gm==nil then y[1]=af(t,W[476][2][1],W[476][4][1]);gm=y[1]end;
W[476][2][1],B = B, W[476][2][1];
g = m(16,g);
if dl==nil then y[1]='';t=(J-332866110);B={(9+26)-26,(165+26)-26,126,35,124,72,64};W[476][4][1]={(338741556-J),(341737842-J),(338741912-J),(J-338741512),(338741600-J),(340279070-J),(338741610-J)}end;
I[1],Y,o[1],O = Y, I[1], O, W[476][1][1];
U,g = g, m(U,3);
if fQ==nil then t=ae(e[1],B,W[476][4][1]);fQ=t end;
do local P;P=y[1];y[1]=Y;Y=P end;
U = m(U,1);
if aY==nil then W[476][4][1]={(265094456-J),(J-265094332),(J-264884358),(J-265034676),(265703422-J),(265094642-J),(265094534-J)};e[1]=(J-256999192);B={};t=''end;
l[1],c,y[1],k,W[476][2][1],Z,C = W[476][2][1], C, k, y[1], l[1], B, c;
g = m(g,0x12);
W[107] = nil;
W[135] = nil;
W[89] = nil;
y[1] = nil;
g = m(0x3f808b04,g);
-- ==== end of path ====

-- literal (char): format
-- literal (char): _G
-- literal (char): PolSec
-- literal (char): 1877729079e77f27:dced58f1da1e6b93
-- literal (char): getgenv
-- literal (char): Polsec is a Lua whitelisting service, and attempting to deobfuscate, reverse-engineer, or otherwise bypass its protections is against the service’s Terms of Service. Continuing to do so could potentially get the owner or other involved parties in trouble, including account or service consequences. Stop attempting to deobfuscate or bypass Polsec and leave the protected code alone.
-- literal (char): getmetatable
-- literal (char): 1cda2d6ede765025ace6c34802500902b97f4e9c650ad35ed74bd78a178cc25e
-- literal (char): game
-- literal (char): print
-- literal (char): Loaded
-- literal (char): Wait
-- literal (char): getfenv
-- literal (char): IsLoaded
-- input bytes: 454643
