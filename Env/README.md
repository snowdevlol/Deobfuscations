# Env — Environment Logger / Dumper

`Env/` يشغّل سكربت Roblox داخل Lua معزول، ويسجّل ما يلمسه من البيئة، ويطبع الناتج كـ**Luau**.

هذا **ليس** مفككًا. الناتج مبني على **السلوك المرصود** أثناء التنفيذ، لا على استرجاع الكود الأصلي.

## التشغيل

```sh
# من جذر المستودع
node Env/run.js input.lua              # يطبع Luau على stdout
node Env/run.js input.lua out.luau     # يكتب إلى ملف
```

المتطلب الوحيد: `wasmoon` (مثبّت مع `npm ci` في `DiscordBot/`).

من داخل البوت: `.dump` مع إرفاق الملف، والناتج يُرسل كملف `.luau` قابل للتنزيل.

## الملفات

| ملف | الدور |
|---|---|
| `Kolenv.lua` | الـlogger نفسه (241 KB). يبني Roblox وهميًا عبر proxy tables (`game`, `workspace`, `Instance`, `Enum`, …) ويسجّل كل وصول، ثم يطبع Luau. |
| `compat.lua` | طبقة توافق تُحمّل **قبل** Kolenv. تسدّ فجوات محرك Lua العادي مقابل واجهة Luau/Roblox. |
| `run.js` | CLI مستقل يستخدم نفس مسار البوت تمامًا. |

## لماذا `compat.lua` ضروري

Kolenv مكتوب لـLua 5.1+ ويُصلح كثيرًا بنفسه، لكن تبقى فجوتان تُسقطان عينات **Clyde Maximum** الحقيقية:

1. **`loadstring` غائب.** ترويسة Maximum تفعل:
   ```lua
   local loader = getfenv()["loadstring"] or getfenv()["load"]
   ```
   في Lua 5.4 لا وجود لـ`loadstring`، وsandbox الخاص بـKolenv يمرّر `load` فقط. النتيجة: `attempt to call a nil value`.

2. **بصمة `_VERSION`.** Maximum يفحص البيئة للتأكد من أنه داخل Luau/Roblox؛ عند الفشل يخرج **بصمت** عبر `if _l0Ie2>1 then return end` بدون أي خطأ.

`compat.lua` يضيف: `loadstring`, `unpack`, `typeof`, `task`, `bit32`, `_VERSION="Luau"`, `shared`, `gcinfo`, `tick`, `time`, `elapsedTime`.

**ما لا يفعله:** لا يفتح `io`، ولا `os.execute`، ولا `debug.sethook`، ولا `require`/`package`. قائمة الحظر في Kolenv تبقى كما هي.

## القياس الفعلي

| المدخل | قبل `compat.lua` | بعده |
|---|---|---|
| سكربت Roblox عادي | 6818 B / 151 سطرًا | نفسه |
| Maximum `8F80994C` (232 KB) | ينتهي بصمت، 0 سطر | **يعبر فحص السلامة** (`_l0Ie2=0`) ويصل لتنفيذ الحمولة |
| Normal `B5599BB0` (42 KB) | 6818 B / 151 سطرًا | نفسه |

Maximum يستدعي `load(...)()` أي أنه يبني الـVM الداخلي **في وقت التشغيل**، ولا يلمس بيئة Roblox في المستوى الأعلى. لذلك لا يسجّل الـlogger شيئًا.

### تمريرة الاستعادة (runtime-load)

عندما يكون ناتج الـlogger فارغًا، يشغّل `.dump` تمريرة ثانية في VM نظيف: `compat.lua` + خطّاف على `load`/`loadstring` فقط، بلا Roblox وهمي. الخطّاف يلتقط كل نصّ يُمرَّر للمُحمّل، ويُستبعد النص المدخل نفسه والمسبارات الصغيرة (< 512 بايت).

النتيجة على Maximum `8F80994C`: **161,171 بايت** من الـVM الداخلي المفكوك، Luau صالح (stylua-parser). يُوسم الناتج في البوت بأنه `runtime-load` مع تنبيه مختلف عن الناتج السلوكي، حتى لا يُظن أنه إعادة بناء كاملة.

> الـ161 KB هو **طبقة داخلية واحدة**، ليست المصدر النهائي. `.rbx` أو Clyde يفكّان ما بعدها.

## العزل

- نظام ملفات **افتراضي** داخل WASM: `/etc/passwd` والمستودع غير مرئيين من الداخل.
- لا شبكة، لا Roblox، ولا `os.execute` (مُستبعد من بناء WASM).
- محرك جديد لكل طلب ولا يُعاد استخدامه؛ `os.exit` داخل الهدف يقتل تلك الـVM وحدها.
- `argv` يُضبط إلى `/target.lua` و`/out.lua` فقط.

## الحدود المعروفة

- السكربت الذي لا يُنفّذ في المستوى الأعلى (أو يرفض العمل خارج Roblox) يعطي `DUMPER_EMPTY` صريحًا — لا ملف فارغ.
- لا يوجد scheduler حقيقي: `task.delay` و`task.wait` تنفّذ فورًا.
- الأسماء في الناتج عامة (`v1`, `v2`, …) لأن الـlogger يرقّم ما يراه.
