# GoofyScrator Dumper v14 / v14.1

محرّك GoofyScrator Anti-Tamper **v14** و**v14.1** للبوت: فك ساكن للغلاف + سجل بيئي لما تفعله الحمولة.

> **v14 ≠ v14.1.** ليست نسخة أحدث من نفس الغلاف، بل غلاف مختلف تمامًا: v14 يحمل حزمة
> برنامج مشفّرة (`packedProgram`)، وv14.1 لا يحمل أي حزمة — يبني نصًا واحدًا بأبجدية
> أرقام ومفتاح XOR ويسلّمه إلى `loadstring`. لذلك يفشل قارئ v14 على ملف v14.1 برسالة
> `no packed program found`، ولهذا الغلاف قارئه المستقل.

```
.gof14 <مرفق|رابط>            # في البوت
node Goofy/v14/logger.js in.lua --out report.md --json results.json   # من الطرفية
```

## ما الذي يفعله

ملف v14 غلاف Lua مقروء حول كتلة واحدة طويلة:

| الطبقة | كيف تُقرأ |
|---|---|
| `packedProgram` | base91 بأبجدية الملف → إزالة القناع → فك RLE → `deserialize` → **رسم البرنامج** |
| ثوابت التعليمات | `prepareProgramGraph` يبني التعليمات والحواف، ويحسب بصمة كل ثابت (`hash`) عندما يحملها الرسم |
| مجمع الثوابت `programConstantData` | `makeProgramConstant` لكل فهرس: مفتاح مشتق من الرسم + `hash`، ثم وصف من 5 أعداد، ثم واحدة من ثلاث حالات تحويل |
| `decodedStrings` / `sealed` | نصوص جاهزة في الغلاف، وفحوص مانع عبث تُتحقق وقت التشغيل فقط |

`decode.js` ينفّذ هذه الخطوات **حسابيًا فقط**: لا يُنفَّذ الملف، ولا تُستدعى دوال الغلاف.
`lift.js` يأخذ جسم `run()` من الملف نفسه ويستبدل كل `getConstant(n)` — وكل
`local getX = getConstant(n)` ثم `getX()` — بالقيمة المفكوكة. العبارة التي لا تُستعاد
تُطبع تحت `-- unsupported:` ولا تُخمَّن.

## السجل البيئي

السواقات المستعادة تُعاد صياغتها إلى استدعاءات مرصودة:

```lua
__env_write("GUF_OBFUSCATED", true)   -- originalEnvironment[getFlagName()] = getFlagValue()
__env_call("print", "Hello World")    -- originalEnvironment[getPrinter()](getGreeting())
```

ثم تُشغَّل في **Arena Env**: ملفاتها في الذاكرة، ولا شبكة (`SANDBOX_NET=off`)، ولا `os.execute`/`io`/`require`.
السجل يجمع: `print`، كتابات البيئة، استدعاءاتها، الدوال غير المتوفرة في المحاكاة، أي
`HttpGet`/`HttpPost`/`request`، أي `writefile`/`readfile`/`delfile`، والروابط الظاهرة.

> السجل يخص **السواقات المستعادة** فقط. نجاحه لا يعني أن الملف آمن، ولا أن سلوكه في
> Roblox مطابق لما ظهر في المحاكاة.

## المخرجات

| الملف | المحتوى |
|---|---|
| `<name>.lua` | السواقة المستعادة مع الثوابت، وترويسة تشرح مصدرها |
| `<name>.lua.goofy-v14.report.md` | التقرير: الثوابت، جدول النصوص، السواقات، السجل البيئي، ما لم يُستعد، حدود التقرير |

التقرير والسواقة يمرّان على نفس مُنقّي بيانات الاعتماد في البوت (`credential-scrub.js`):
أي توكن ظهر في ثابت أو في سجل يُستبدل بـ `[credential removed]` قبل الكتابة.
كذلك تُزال مسارات هذا النشر (`[bot path removed]`) ومسارات مؤقتة (`[temp path removed]`)،
فلا يتحول ملف مُسلَّم إلى خريطة لمجلدات البوت.

## الأمان

- الملف المرفوع **لا يُنفَّذ**: الفك كله على البايتات.
- ما يُشغَّل هو السواقات المستعادة فقط، داخل محاكاة بلا شبكة وبلا ملفات حقيقية.
- الأمر مستقل عن `.gof` (قارئ v11): ملف v14 لا يُقرأ بالمحرّك القديم، والعكس صحيح.
- الثوابت التي لم تُفك تُعدّ فشلًا في التقرير، ولا تُستبدل بقيمة مخمّنة.

## غلاف v14.1

`shell-v141.js` يقرأ الطبقة الوحيدة التي تحمل بايتات في v14.1، والباقي يعدّه بنية لا حمولة:

| البند | ما هو في الملف | كيف يُقرأ |
|---|---|---|
| `c96` | أبجدية من 91 رمزًا | موضع كل رمز = رقم في الأساس 91، زوجان لكل بايت |
| `w39` | 30 رمزًا = 15 زوجًا | `موضع(الأول) × 91 + موضع(الثاني)` ثم قناع 8 بت |
| `k83` | 40 بايتًا | XOR متكرر حسب الموضع |
| خطوة المفتاح | `idx × 19 + 7` (idx يبدأ من 1) | XOR ثانٍ، والنتيجة `string.char` |
| `_src` | النص الناتج | يُسلَّم إلى `loadstring`؛ هذا هو كل ما تحمله الحزمة |
| `local r` | 105,000 حرفًا | حشو لا يُقرأ بعد تعريفه (لا فهرسة ولا دمج) |
| `s77(B)` | 130 فرع `elseif B==n` | يُعرَّف ولا يُستدعى أبدًا |
| سلسلة `N` | 70 عقدة، 69 خطوة | دوالها تُرجع أرقامًا فقط: تأخير محض لا حمولة |
| `_check_std()` | فحص 11 دالة قياسية + تشغيل واحد | يفشل بـ `runtime error-1501`/`-1301`/`-1202` |

الأرقام أعلاه مقيسة على العيّنة المرفقة. الفك كله حسابي: لا يُنفَّذ الملف، ولا تُستدعى
`_check_std` ولا `loadstring`.

إذا كانت الحمولة المفكوكة نفسها حزمة v14، يمرّرها `logger.js` إلى قارئ v14 ويُكمل عليه.
وإن كانت نص Lua عاديًا — كما في العيّنة — فالنص نفسه هو المُستعاد، ويُعاد تشغيله في
Arena Env ليُسجَّل ما يفعله.

رموز الفشل: `GOOFY_V141_NOT_DECODED` عندما يوجد غلاف v14.1 لكن أحد عناصره (الأبجدية أو
الأرقام أو المفتاح) ناقص أو تالف — يُرفض ولا يُخمَّن. البوت يعرض ذلك برسالة
`GOOFY_V14_UNSUPPORTED` نفسها، لأن الأمر واحد.

الكشف: عائلة `Goofy v14.1` تُعلن فقط عند اجتماع ثلاثة عناصر بنيوية (تعريف `s77`،
`table.concat(m48)`، و`(loadstring or load)(_src)`)، والبانر وحده لا يكفي. و`.deobf`
يوجّه v14 وv14.1 إلى `.gof14`.

## عيّنة الاختبار

`Goofy/v14/samples/goofy-v14-example.lua` — غلاف v14 كامل، حمولته أربعة ثوابت:
`"GUF_OBFUSCATED"`، `"print"`، `"Hello World"`، و`true`.

`Goofy/v14/samples/goofy-v141-example.lua` — غلاف v14.1 كامل (122,162 بايتًا)، حمولته
سطر واحد: `print('hello')`. الـ 122 كيلوبايت كلها حشو وتوزيع وسلسلة تحكم. الاختبارات في
`DiscordBot/test/goofy-v14.test.js` تثبّت فك الغلافين وسجل كل منهما حرفيًا، بما في ذلك
تطابق الحمولة المفكوكة مع ما استقبله `loadstring` عند تشغيل الملف في Arena Env.

## الحدود

- يقرأ تخطيط الغلافين المرصودين فقط: v14 (`decodeProgramGraph`/`prepareProgramGraph`)
  وv14.1 (`c96`/`w39`/`k83` ثم `_src`). تعديلات مستقبلية على أي منهما تُرفض بدل تخمينها.
- غلاف v14.1 مقيس على **عيّنة واحدة**، وحمولتها 15 بايتًا. لم نقس ملف v14.1 بحمولة كبيرة،
  ولا ملفًا حمولته حزمة v14 داخل غلاف v14.1؛ ما يفعله المحرّك في الحالتين موصوف أعلاه،
  لكنه غير مُقاس، ولا يُدَّعى غير ذلك.
- لا يعيد بناء «السورس الأصلي» للحمولة: يعيد **السواقة + الثوابت**، وهي كل ما يحمله الملف.
- التعليمات تُعرض كأرقام (`instructions`) مع حوافها؛ لا يوجد مترجم أوامر عام لأن برنامج
  v14 يحمل سواقته معه.

### Minified v14 VM corpus (reader limitation)

Nineteen provided paste inputs (18 distinct byte sequences) use a minified VM
with randomized bindings and a contiguous encoded string pool. The current named
`packedProgram` reader does not decode this format. A structural hint reports the
reader limitation, but does not establish provenance, validity, or safety; banner
text alone is not enough. No recovered source is claimed for this corpus.

In Arena Env, these 19 inputs were observed with loop instrumentation disabled:
all stopped with `runtime error-1010` and zero captured source. This does not
explain a separate reported `runtime error-1301`, which may arise at several guard
or decoder checks. Neither code proves that an input is malicious. The inputs
were not run directly on the host.

The static minified-bootstrap reader now decodes the first bootstrap graph in the
provided `aZh4mred` sample without executing the sample. It identifies 744 entries
in its flattened instruction-type array, 3,994 argument-table keys and 177
prototype-table keys. This is the **bootstrap VM**, not the user's recovered
program: the subsequent protected payload and the opcode semantics remain
unresolved. A second static profile also decodes the bootstrap graph in `DsGsAPnZ` and
`CrETUdAM` (identical inputs): 5,507 flattened instruction entries and 184
prototype-table keys. It handles a different byte cipher, big-endian variable
integers and reversed serialized arrays. The other 16 submitted links remain
unsupported. No protected program has been recovered from these profiles, and
the bot refuses to attach bootstrap data as source.
