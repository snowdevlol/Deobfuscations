# Luraph 14.6 Env Logger

تم إنشاء هذا التقرير: 2026-11-16T16:00:00Z

هذا سجل **سلوك وقت التشغيل** لملف محمي: ما استدعاه، وما مرّره إلى `loadstring`، وأي عنوان طلبه، داخل بيئة Roblox محاكاة. ليس فك تشفير، وليس السورس الأصلي، والتغطية لا تُعمَّم على بقية نسخ 14.6.

معاملات الجولة: مهلة 45000 ms لكل ملف · ميزانية الحلقات تلقائية: 32 × حجم الملف بحد أدنى 2,000,000 · وجولة موسّعة بميزانية 40000000 خطوة للملفات التي أوقفها الحارس · محاكاة Luau بلا شبكة حقيقية.

الحالات: `completed` انتهى الهدف بنفسه · `bounded` أوقفه حارس الحلقات عند الميزانية · `timeout` لم ينتهِ داخل المهلة فلم يُحفظ أثر · `syntax_invalid` الملف لا يُترجم (غالبًا مقطوع) · `runtime_error` الهدف رمى خطأ · `not_run` تعذّر التشغيل.

| الملف | الحجم | النسخة | الحالة | الخطوات | الالتقاطات | الطلبات | الروابط |
|---|---|---|---|---|---|---|---|
| [`02f33ef55170b203.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/02f33ef55170b203.lua) | 75832 | 14.6 | bounded ↗ bounded | 2477762/2477760 | 0 | 0 | 0 |
| [`15b965190f9a1aa7.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/15b965190f9a1aa7.lua) | 20000 | 14.6 | syntax_invalid | 0/— | 0 | 0 | 0 |
| [`1cd9b6a56676d44b.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/1cd9b6a56676d44b.lua) | 87127 | 14.6 | timeout | 0/— | 0 | 0 | 0 |
| [`38efd642c16bd672.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6.0/38efd642c16bd672.lua) | 946722 | 14.6.0 | bounded ↗ bounded | 30384321/30384320 | 2 | 2 | 1 |
| [`40f4dcc6d3ce6edf.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/40f4dcc6d3ce6edf.lua) | 140 | 14.6 | completed | 0/— | 0 | 0 | 0 |
| [`6b8f051bc76c3b06.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/6b8f051bc76c3b06.lua) | 161338 | 14.6.2 | bounded ↗ bounded | 5251137/5251136 | 0 | 0 | 0 |
| [`7ee6da02fb864b39.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/7ee6da02fb864b39.lua) | 163843 | 14.6 | bounded ↗ bounded | 5327265/5327264 | 0 | 0 | 0 |
| [`89d33a8d3a152d1c.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/89d33a8d3a152d1c.lua) | 20001 | 14.6 | syntax_invalid | 0/— | 0 | 0 | 0 |
| [`a360ca21f1597728.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/a360ca21f1597728.lua) | 20000 | 14.6 | syntax_invalid | 0/— | 0 | 0 | 0 |
| [`b0167729a355d321.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/b0167729a355d321.lua) | 118678 | 14.6 | bounded ↗ bounded | 3844353/3844352 | 0 | 0 | 0 |
| [`e45f80fbe0bad64c.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6.2/e45f80fbe0bad64c.lua) | 95484 | 14.6.2 | completed | 210722/3143360 | 1 | 1 | 0 |
| [`f3a695a1251d110a.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/f3a695a1251d110a.lua) | 98991 | 14.6 | timeout | 0/— | 0 | 0 | 0 |
| [`f61f998bf019a8ab.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/f61f998bf019a8ab.lua) | 138867 | 14.6 | bounded ↗ bounded | 4490849/4490848 | 0 | 0 | 0 |

## 02f33ef55170b203.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/02f33ef55170b203.lua
الحالة: **bounded** · الزمن: 2621 ms · الحجم: 75832 بايت · النسخة: 14.6
حارس الحلقات: 117 حلقة (تم تخطي 0) · الميزانية 2477760 · المستخدم 2477762
اكتمال الملاحظة: قُطع (loop-budget)
الالتقاطات: 0 · أحرف ملتقطة: 0
- أكثر حلقات استهلاكًا: 2176439 خطوة عند السطر 3 عمود 1889 — `…al p,o,Y,g=S[0X2A](function()local _,h,X,N,R,m,Z,e,f;repeat local T=(F[n]);if not(T>=48)then if not(T>=0X18)th……`
- أكثر حلقات استهلاكًا: 82064 خطوة عند السطر 3 عمود 62584 — `…S];end,WD=function(l,i,j,S,B)i=(nil);for w=0x1a,170,0X30 do if w<0x4a then elseif w>0X1a and w<0b1_11__1010 th……`
- أكثر حلقات استهلاكًا: 46569 خطوة عند السطر 3 عمود 69316 — `…V1=bit32.bor,JD=function(l,i)local j,S,B=0X3B;while true do if j==0x3B_ then j=0x5E;S=0B0;continue;elseif j==9……`
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 2477760 iterations; the target was stopped

جولة موسّعة بميزانية 40000000: **bounded** · الخطوات 40000002/40000000 · الالتقاطات 0 · 31680 ms
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 40000000 iterations; the target was stopped

## 15b965190f9a1aa7.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/15b965190f9a1aa7.lua
الحالة: **syntax_invalid** · الزمن: 183 ms · الحجم: 20000 بايت · النسخة: 14.6
حارس الحلقات: غير مطبَّق (لا حلقات)
اكتمال الملاحظة: قُطع
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env Luau worker failed.

## 1cd9b6a56676d44b.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/1cd9b6a56676d44b.lua
الحالة: **timeout** · الزمن: 45050 ms · الحجم: 87127 بايت · النسخة: 14.6
حارس الحلقات: غير مطبَّق (لا حلقات)
اكتمال الملاحظة: قُطع
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env Luau worker timed out; no complete trace is available.

## 38efd642c16bd672.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6.0/38efd642c16bd672.lua
الحالة: **bounded** · الزمن: 21332 ms · الحجم: 946722 بايت · النسخة: 14.6.0
حارس الحلقات: 202 حلقة (تم تخطي 0) · الميزانية 30384320 · المستخدم 30384321
اكتمال الملاحظة: قُطع (loop-budget)
الالتقاطات: 1 · أحرف ملتقطة: 2569
- أكثر حلقات استهلاكًا: 25123473 خطوة عند السطر 3 عمود 893691 — `…ion()local v,j,m,d,p,k,q,G,P,I,F,C;if z~=X[0x26]then repeat local N=(h[J]);if N>=92 then local x=189;if N>=0X8……`
- أكثر حلقات استهلاكًا: 979572 خطوة عند السطر 3 عمود 6199 — `…)e[0X28]=(function()local o,S,f,h,M;for t=0x3,0xAF,0X4_B do if t==0X99 then M=219;if M==0X5B then else repeat ……`
- أكثر حلقات استهلاكًا: 916762 خطوة عند السطر 3 عمود 13032 — `…;return nil;end,T=function(X,X,e,b,D)for o=69,0X108,0x62 do if o==167 then D*=0X80;b[12]=b[12]+0X1;break;else ……`
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 30384320 iterations; the target was stopped

الطلبات المرصودة:
- `game:HttpGet("https://raw.githubusercontent.com/Lucent-N/Nexus/refs/heads/a/src/onset")`

الروابط الظاهرة في النص المُلتقط:
- https://raw.githubusercontent.com/Lucent-N/Nexus/refs/heads/a/src/onset

جولة موسّعة بميزانية 40000000: **bounded** · الخطوات 40000001/40000000 · الالتقاطات 1 · 27800 ms
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 40000000 iterations; the target was stopped
- طلب: `game:HttpGet("https://raw.githubusercontent.com/Lucent-N/Nexus/refs/heads/a/src/onset")`
- رابط: https://raw.githubusercontent.com/Lucent-N/Nexus/refs/heads/a/src/onset

## 40f4dcc6d3ce6edf.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/40f4dcc6d3ce6edf.lua
الحالة: **completed** · الزمن: 557 ms · الحجم: 140 بايت · النسخة: 14.6
حارس الحلقات: غير مطبَّق (no-loops)
اكتمال الملاحظة: انتهى الهدف بنفسه
الالتقاطات: 0 · أحرف ملتقطة: 0

## 6b8f051bc76c3b06.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/6b8f051bc76c3b06.lua
الحالة: **bounded** · الزمن: 5142 ms · الحجم: 161338 بايت · النسخة: 14.6.2
حارس الحلقات: 200 حلقة (تم تخطي 0) · الميزانية 5251136 · المستخدم 5251137
اكتمال الملاحظة: قُطع (loop-budget)
الالتقاطات: 0 · أحرف ملتقطة: 0
- أكثر حلقات استهلاكًا: 4828389 خطوة عند السطر 3 عمود 111696 — `…[0x2_3](function()local k,f,D,K,y,v,T,p,V,x,R,g=0XB8;repeat local S=_[s];if not(S>=0x53)then if S>=41 then if ……`
- أكثر حلقات استهلاكًا: 107183 خطوة عند السطر 3 عمود 129686 — `…then H[E[s]]=(H[G[s]]~=q[s]);else for Y=0X001__,G[s],0X1 do(H)[Y]=h[Y];end;end;else if not(S>=0XD)then M=G[s];……`
- أكثر حلقات استهلاكًا: 95572 خطوة عند السطر 3 عمود 1042 — `…f u<=0X57 then Y=1;u=74;repeat local P;for j=0x55,291,41 do if j<=126 then if not(j<=85)then P=o[0B10111](o[24……`
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 5251136 iterations; the target was stopped

جولة موسّعة بميزانية 40000000: **bounded** · الخطوات 40000001/40000000 · الالتقاطات 0 · 33699 ms
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 40000000 iterations; the target was stopped

## 7ee6da02fb864b39.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/7ee6da02fb864b39.lua
الحالة: **bounded** · الزمن: 5301 ms · الحجم: 163843 بايت · النسخة: 14.6
حارس الحلقات: 191 حلقة (تم تخطي 0) · الميزانية 5327264 · المستخدم 5327265
اكتمال الملاحظة: قُطع (loop-budget)
الالتقاطات: 0 · أحرف ملتقطة: 0
- أكثر حلقات استهلاكًا: 4969494 خطوة عند السطر 3 عمود 106742 — `…0B1,(_[0X13]()),0X0;local U,K,Y,t,p,B,l,n=0X1;while true do local u=(O[r]);if u>=0B1010100 then if s==_[0B1001……`
- أكثر حلقات استهلاكًا: 115904 خطوة عند السطر 3 عمود 117692 — `…n=(n[t]);else L=(N);T=(g[r]);end;else L={...};for G=1,i[r]do(N)[G]=(L[G]);end;end;end;end;end;end;else if not(……`
- أكثر حلقات استهلاكًا: 95228 خطوة عند السطر 3 عمود 156169 — `…e if not(C<0XCd)then else repeat local C,m=58;while true do if C==0B111010 then C=(0B1010001);continue;else if……`
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 5327264 iterations; the target was stopped

جولة موسّعة بميزانية 40000000: **bounded** · الخطوات 40000001/40000000 · الالتقاطات 0 · 33712 ms
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 40000000 iterations; the target was stopped

## 89d33a8d3a152d1c.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/89d33a8d3a152d1c.lua
الحالة: **syntax_invalid** · الزمن: 188 ms · الحجم: 20001 بايت · النسخة: 14.6
حارس الحلقات: غير مطبَّق (لا حلقات)
اكتمال الملاحظة: قُطع
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env Luau worker failed.

## a360ca21f1597728.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/a360ca21f1597728.lua
الحالة: **syntax_invalid** · الزمن: 169 ms · الحجم: 20000 بايت · النسخة: 14.6
حارس الحلقات: غير مطبَّق (لا حلقات)
اكتمال الملاحظة: قُطع
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env Luau worker failed.

## b0167729a355d321.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/b0167729a355d321.lua
الحالة: **bounded** · الزمن: 3750 ms · الحجم: 118678 بايت · النسخة: 14.6
حارس الحلقات: 107 حلقة (تم تخطي 0) · الميزانية 3844352 · المستخدم 3844353
اكتمال الملاحظة: قُطع (loop-budget)
الالتقاطات: 0 · أحرف ملتقطة: 0
- أكثر حلقات استهلاكًا: 3684632 خطوة عند السطر 3 عمود 1245 — `…ocal H,C,f,Q=t[0x0029](function()local z,m,g,M,k,u,E;repeat local e=(Y[O]);if not(e>=0X52)then if e<0x29 then ……`
- أكثر حلقات استهلاكًا: 83755 خطوة عند السطر 3 عمود 6991 — `…not(e>=44)then g=(c[O]);else if e==0X2d then for P=1,j[O]do T[P]=a[P];end;else m=_[S[O]];m[0X2][m[0X1]]=(T[j[O……`
- أكثر حلقات استهلاكًا: 32043 خطوة عند السطر 3 عمود 5286 — `…E+m-1;p=(E);else E=(m+z-0X2);p=E+0X1;end;u=(0);for I=m,E do u=(u+0X1);(T)[I]=g[u];end;end;end;end;end;end;end;……`
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 3844352 iterations; the target was stopped

جولة موسّعة بميزانية 40000000: **bounded** · الخطوات 40000001/40000000 · الالتقاطات 0 · 31431 ms
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 40000000 iterations; the target was stopped

## e45f80fbe0bad64c.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6.2/e45f80fbe0bad64c.lua
الحالة: **completed** · الزمن: 1069 ms · الحجم: 95484 بايت · النسخة: 14.6.2
حارس الحلقات: 199 حلقة (تم تخطي 0) · الميزانية 3143360 · المستخدم 210722
اكتمال الملاحظة: انتهى الهدف بنفسه
الالتقاطات: 1 · أحرف ملتقطة: 2567
- أكثر حلقات استهلاكًا: 57488 خطوة عند السطر 3 عمود 62951 — `…function(H,Z,A,s,O,c)local p;O=(nil);for Y=0X62,377,0X5D do p,O=H:NB(Y,O,Z);if p==0X6101 then continue;end;end……`
- أكثر حلقات استهلاكًا: 34751 خطوة عند السطر 3 عمود 9621 — `…_4](function()local U,y,h,d,r,M,n,k,S,C,F,P,t;while true do local D=j[L];if D>=0x3E then if not(D>=0X5D)then i……`
- أكثر حلقات استهلاكًا: 28744 خطوة عند السطر 3 عمود 7773 — `…cal A,s=0,(1);repeat local O,c;c,O,A=H:pB(Z,c,A,O,s);repeat if c==0X6c then s,c=H:UB(s,c);continue;else Z[0xA]……`

الطلبات المرصودة:
- `game:HttpGet("/loader/stage2/?k=")`

## f3a695a1251d110a.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/f3a695a1251d110a.lua
الحالة: **timeout** · الزمن: 45046 ms · الحجم: 98991 بايت · النسخة: 14.6
حارس الحلقات: غير مطبَّق (لا حلقات)
اكتمال الملاحظة: قُطع
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env Luau worker timed out; no complete trace is available.

## f61f998bf019a8ab.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/f61f998bf019a8ab.lua
الحالة: **bounded** · الزمن: 4371 ms · الحجم: 138867 بايت · النسخة: 14.6
حارس الحلقات: 108 حلقة (تم تخطي 0) · الميزانية 4490848 · المستخدم 4490849
اكتمال الملاحظة: قُطع (loop-budget)
الالتقاطات: 0 · أحرف ملتقطة: 0
- أكثر حلقات استهلاكًا: 4172918 خطوة عند السطر 3 عمود 115224 — `…0B1110](function()local u,H,e,a,i,G,W,I,_,y,f;while true do local o=(Z[r]);if o<0B1001__110 then if o<0b10011_……`
- أكثر حلقات استهلاكًا: 90258 خطوة عند السطر 3 عمود 129844 — `…e(W)[y]=(H);break;end;end;until false;else for S=0X1,A[r]do C[S]=(L[S]);end;end;end;end;else if o>=0B10000100 ……`
- أكثر حلقات استهلاكًا: 67482 خطوة عند السطر 3 عمود 136100 — `…[23]then else repeat local S;for h=0X20,152,0B110__1__11 do if h>0X20 and h<0X8e then p*=0X80;else if h>0x57 t……`
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 4490848 iterations; the target was stopped

جولة موسّعة بميزانية 40000000: **bounded** · الخطوات 40000001/40000000 · الالتقاطات 0 · 31119 ms
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 40000000 iterations; the target was stopped

