# Luraph 14.6 Env Logger

تم إنشاء هذا التقرير: 2026-11-16T14:00:00Z

هذا سجل **سلوك وقت التشغيل** لملف محمي: ما استدعاه، وما مرّره إلى `loadstring`، وأي عنوان طلبه، داخل بيئة Roblox محاكاة. ليس فك تشفير، وليس السورس الأصلي، والتغطية لا تُعمَّم على بقية نسخ 14.6.

معاملات الجولة: مهلة 45000 ms لكل ملف · ميزانية الحلقات تلقائية: 32 × حجم الملف بحد أدنى 2,000,000 · وجولة موسّعة بميزانية 40000000 خطوة للملفات التي أوقفها الحارس · محاكاة Luau بلا شبكة حقيقية.

الحالات: `completed` انتهى الهدف بنفسه · `bounded` أوقفه حارس الحلقات عند الميزانية · `timeout` لم ينتهِ داخل المهلة فلم يُحفظ أثر · `syntax_invalid` الملف لا يُترجم (غالبًا مقطوع) · `runtime_error` الهدف رمى خطأ · `not_run` تعذّر التشغيل.

| الملف | الحجم | النسخة | الحالة | الخطوات | الالتقاطات | الطلبات | الروابط |
|---|---|---|---|---|---|---|---|
| [`02f33ef55170b203.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/02f33ef55170b203.lua) | 75832 | 14.6 | bounded ↗ bounded | 2469986/2469984 | 0 | 0 | 0 |
| [`15b965190f9a1aa7.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/15b965190f9a1aa7.lua) | 20000 | 14.6 | syntax_invalid | 0/— | 0 | 0 | 0 |
| [`1cd9b6a56676d44b.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/1cd9b6a56676d44b.lua) | 87127 | 14.6 | timeout | 0/— | 0 | 0 | 0 |
| [`38efd642c16bd672.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6.0/38efd642c16bd672.lua) | 946722 | 14.6.0 | bounded ↗ bounded | 30368385/30368384 | 2 | 2 | 1 |
| [`40f4dcc6d3ce6edf.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/40f4dcc6d3ce6edf.lua) | 140 | 14.6 | completed | 0/— | 0 | 0 | 0 |
| [`6b8f051bc76c3b06.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/6b8f051bc76c3b06.lua) | 161338 | 14.6.2 | bounded ↗ bounded | 5235393/5235392 | 0 | 0 | 0 |
| [`7ee6da02fb864b39.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/7ee6da02fb864b39.lua) | 163843 | 14.6 | bounded ↗ bounded | 5312385/5312384 | 0 | 0 | 0 |
| [`89d33a8d3a152d1c.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/89d33a8d3a152d1c.lua) | 20001 | 14.6 | syntax_invalid | 0/— | 0 | 0 | 0 |
| [`a360ca21f1597728.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/a360ca21f1597728.lua) | 20000 | 14.6 | syntax_invalid | 0/— | 0 | 0 | 0 |
| [`b0167729a355d321.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/b0167729a355d321.lua) | 118678 | 14.6 | bounded ↗ bounded | 3837537/3837536 | 0 | 0 | 0 |
| [`e45f80fbe0bad64c.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6.2/e45f80fbe0bad64c.lua) | 95484 | 14.6.2 | completed | 210722/3127712 | 1 | 1 | 0 |
| [`f3a695a1251d110a.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/f3a695a1251d110a.lua) | 98991 | 14.6 | timeout | 0/— | 0 | 0 | 0 |
| [`f61f998bf019a8ab.lua`](https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/f61f998bf019a8ab.lua) | 138867 | 14.6 | bounded ↗ bounded | 4483937/4483936 | 0 | 0 | 0 |

## 02f33ef55170b203.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/02f33ef55170b203.lua
الحالة: **bounded** · الزمن: 2034 ms · الحجم: 75832 بايت · النسخة: 14.6
حارس الحلقات: 117 حلقة (تم تخطي 0) · الميزانية 2469984 · المستخدم 2469986
اكتمال الملاحظة: قُطع (loop-budget)
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 2469984 iterations; the target was stopped

جولة موسّعة بميزانية 40000000: **bounded** · الخطوات 40000002/40000000 · الالتقاطات 0 · 21367 ms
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
الحالة: **timeout** · الزمن: 45037 ms · الحجم: 87127 بايت · النسخة: 14.6
حارس الحلقات: غير مطبَّق (لا حلقات)
اكتمال الملاحظة: قُطع
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env Luau worker timed out; no complete trace is available.

## 38efd642c16bd672.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6.0/38efd642c16bd672.lua
الحالة: **bounded** · الزمن: 14140 ms · الحجم: 946722 بايت · النسخة: 14.6.0
حارس الحلقات: 202 حلقة (تم تخطي 0) · الميزانية 30368384 · المستخدم 30368385
اكتمال الملاحظة: قُطع (loop-budget)
الالتقاطات: 1 · أحرف ملتقطة: 2569
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 30368384 iterations; the target was stopped

الطلبات المرصودة:
- `game:HttpGet("https://raw.githubusercontent.com/Lucent-N/Nexus/refs/heads/a/src/onset")`

الروابط الظاهرة في النص المُلتقط:
- https://raw.githubusercontent.com/Lucent-N/Nexus/refs/heads/a/src/onset

جولة موسّعة بميزانية 40000000: **bounded** · الخطوات 40000001/40000000 · الالتقاطات 1 · 18541 ms
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 40000000 iterations; the target was stopped
- طلب: `game:HttpGet("https://raw.githubusercontent.com/Lucent-N/Nexus/refs/heads/a/src/onset")`
- رابط: https://raw.githubusercontent.com/Lucent-N/Nexus/refs/heads/a/src/onset

## 40f4dcc6d3ce6edf.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/40f4dcc6d3ce6edf.lua
الحالة: **completed** · الزمن: 593 ms · الحجم: 140 بايت · النسخة: 14.6
حارس الحلقات: غير مطبَّق (no-loops)
اكتمال الملاحظة: انتهى الهدف بنفسه
الالتقاطات: 0 · أحرف ملتقطة: 0

## 6b8f051bc76c3b06.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/6b8f051bc76c3b06.lua
الحالة: **bounded** · الزمن: 3775 ms · الحجم: 161338 بايت · النسخة: 14.6.2
حارس الحلقات: 200 حلقة (تم تخطي 0) · الميزانية 5235392 · المستخدم 5235393
اكتمال الملاحظة: قُطع (loop-budget)
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 5235392 iterations; the target was stopped

جولة موسّعة بميزانية 40000000: **bounded** · الخطوات 40000001/40000000 · الالتقاطات 0 · 21948 ms
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 40000000 iterations; the target was stopped

## 7ee6da02fb864b39.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/7ee6da02fb864b39.lua
الحالة: **bounded** · الزمن: 4098 ms · الحجم: 163843 بايت · النسخة: 14.6
حارس الحلقات: 191 حلقة (تم تخطي 0) · الميزانية 5312384 · المستخدم 5312385
اكتمال الملاحظة: قُطع (loop-budget)
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 5312384 iterations; the target was stopped

جولة موسّعة بميزانية 40000000: **bounded** · الخطوات 40000001/40000000 · الالتقاطات 0 · 24752 ms
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 40000000 iterations; the target was stopped

## 89d33a8d3a152d1c.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/89d33a8d3a152d1c.lua
الحالة: **syntax_invalid** · الزمن: 178 ms · الحجم: 20001 بايت · النسخة: 14.6
حارس الحلقات: غير مطبَّق (لا حلقات)
اكتمال الملاحظة: قُطع
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env Luau worker failed.

## a360ca21f1597728.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/a360ca21f1597728.lua
الحالة: **syntax_invalid** · الزمن: 174 ms · الحجم: 20000 بايت · النسخة: 14.6
حارس الحلقات: غير مطبَّق (لا حلقات)
اكتمال الملاحظة: قُطع
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env Luau worker failed.

## b0167729a355d321.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/b0167729a355d321.lua
الحالة: **bounded** · الزمن: 2850 ms · الحجم: 118678 بايت · النسخة: 14.6
حارس الحلقات: 107 حلقة (تم تخطي 0) · الميزانية 3837536 · المستخدم 3837537
اكتمال الملاحظة: قُطع (loop-budget)
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 3837536 iterations; the target was stopped

جولة موسّعة بميزانية 40000000: **bounded** · الخطوات 40000001/40000000 · الالتقاطات 0 · 22521 ms
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 40000000 iterations; the target was stopped

## e45f80fbe0bad64c.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6.2/e45f80fbe0bad64c.lua
الحالة: **completed** · الزمن: 1016 ms · الحجم: 95484 بايت · النسخة: 14.6.2
حارس الحلقات: 199 حلقة (تم تخطي 0) · الميزانية 3127712 · المستخدم 210722
اكتمال الملاحظة: انتهى الهدف بنفسه
الالتقاطات: 1 · أحرف ملتقطة: 2567

الطلبات المرصودة:
- `game:HttpGet("/loader/stage2/?k=")`

## f3a695a1251d110a.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/f3a695a1251d110a.lua
الحالة: **timeout** · الزمن: 45037 ms · الحجم: 98991 بايت · النسخة: 14.6
حارس الحلقات: غير مطبَّق (لا حلقات)
اكتمال الملاحظة: قُطع
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env Luau worker timed out; no complete trace is available.

## f61f998bf019a8ab.lua

الملف: https://github.com/terrorlua/obfuscator-samples/blob/main/Luraph/v14.6/f61f998bf019a8ab.lua
الحالة: **bounded** · الزمن: 3096 ms · الحجم: 138867 بايت · النسخة: 14.6
حارس الحلقات: 108 حلقة (تم تخطي 0) · الميزانية 4483936 · المستخدم 4483937
اكتمال الملاحظة: قُطع (loop-budget)
الالتقاطات: 0 · أحرف ملتقطة: 0
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 4483936 iterations; the target was stopped

جولة موسّعة بميزانية 40000000: **bounded** · الخطوات 40000001/40000000 · الالتقاطات 0 · 22457 ms
رسالة التشغيل: Arena Env: simulated loop budget exhausted after 40000000 iterations; the target was stopped

