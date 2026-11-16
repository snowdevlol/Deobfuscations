# Tests/Clyde — فك تشفير Clyde Protection (ساكن بالكامل)

أداة مفتوحة المصدر لتحويل سكربت محمي بـ **Clyde Protection** إلى كود Lua/Luau
مقروء وقابل للتشغيل — **بدون تنفيذ السكربت المحمي إطلاقاً**. كل شيء يتم بشكل
ساكن (static): قراءة الثوابت، فك خوارزميات التشفير، واستخراج جدول الأوامر من
أجساد الدوال نفسها.

تعمل على **Termux** وعلى أي توزيعة لينكس. المطلوب فقط Node.js — لا مكتبات
خارجية ولا حاجة لـ `npm install` (كل الاعتماديات مُضمّنة داخل المجلد).

---

## 1. التثبيت

### Termux (أندرويد)

```bash
pkg update && pkg install -y nodejs-lts git
git clone https://github.com/z-7z/Deobfuscations
cd Deobfuscations/Tests/Clyde
```

### أي لينكس (Debian / Ubuntu / Arch / Fedora)

```bash
# Debian / Ubuntu
sudo apt install -y nodejs git

# Arch
sudo pacman -S --needed nodejs git

# Fedora
sudo dnf install -y nodejs git
```

ثم:

```bash
git clone https://github.com/z-7z/Deobfuscations
cd Deobfuscations/Tests/Clyde
```

> **ملاحظة:** إن كان إصدار Node قديماً جداً، استخدم `node -v` للتأكد أنه 16 أو
> أحدث. الأداة لا تحتاج أكثر من ذلك.

---

## 2. الاستخدام

### الأمر الأساسي

```bash
node clyde-deob.js <الملف-المحمي>.lua
```

المخرجات الافتراضية: `<الاسم>.deob.lua` بجانب الملف الأصلي.

### أمثلة

```bash
# فك التشفير مع تحديد اسم الملف الناتج
node clyde-deob.js protected.lua -o clean.lua

# فك التشفير + استخراج كل النصوص والأسماء الحقيقية من جدول ثوابت الـ VM
node clyde-deob.js protected.lua --strings

# فك التشفير + حفظ مرحلة الـ VM المفكوكة (لتحليل يدوي أو لأداة أخرى)
node clyde-deob.js protected.lua --all

# كل شيء معاً
node clyde-deob.js protected.lua --all --strings -o clean.lua

# إخراج مناسب للسكربتات (مسار فقط، بدون تقرير)
node clyde-deob.js protected.lua -q
```

### كل الخيارات

| الخيار | الوظيفة |
|---|---|
| `-o, --out <file>` | مسار الملف الناتج (الافتراضي `<input>.deob.lua`) |
| `-a, --all` | يحفظ أيضاً مرحلة الـ VM المفكوكة في `<input>.inner.lua` |
| `-s, --strings [file]` | يستخرج جدول ثوابت الـ VM (نصوص وأسماء حقيقية) |
| `-q, --quiet` | يطبع مسار الملف الناتج فقط |
| `--no-verify` | يتجاوز فحص الجودة |
| `--strict` | يُرجع رمز خطأ إذا فشل فحص الجودة |
| `--json` | ملخّص بصيغة JSON (للاستخدام من سكربت آخر) |
| `-h, --help` | المساعدة |

### رموز الخروج

| الرمز | المعنى |
|---|---|
| `0` | نجاح |
| `1` | فشل فك التشفير (يُذكر المرحلة والسبب بدقة) |
| `2` | خطأ في الاستخدام أو الملف غير موجود |
| `3` | الملف ليس سكربت Clyde |
| `4` | نجح فك التشفير لكن فشل فحص الجودة (مع `--strict` فقط) |

---

## 3. مثال كامل على الملف المرفق

```bash
$ node clyde-deob.js samples/protected-8F80994C.lua
input    samples/protected-8F80994C.lua
output   samples/protected-8F80994C.deob.lua  (14134 bytes)
mode     stack-max-v2
time     789 ms

[PASS] quality gate
  412 lines, 14134 bytes
  no undeclared names, no scaffolding, definition order sound
```

قبل:

```lua
local _lO_dg={"\0"} local _0Il1cm=_lO_dg[1][("\99\104\97\114")] ...
local _O0Old6="t+giUkHXlHoVsbifU9L3qHoGTtpHUOgh3oiuJvcNU++TndBvb/phUOQ..."
```

بعد:

```lua
playersService = game:GetService("Players")
runService = game:GetService("RunService")
v10 = playersService.LocalPlayer
v11 = v10:WaitForChild("PlayerGui")
local settings = { Enabled = true, Debug = false, UpdateRate = 0.15, MaxDistance = 1000 }

local function getCharacter(p34, ...)
  if not p34 then return nil end
  return p34.Character
end

local function v45(p40, ...)
  v41 = getCharacter(p40)
  v42 = v37(v41)
  local playerData = {
    Name = p40.Name, DisplayName = p40.DisplayName,
    Humanoid = v42, Health = v42 and v42.Health or 0,
    IsAlive = v42 ~= nil and v42.Health > 0,
  }
  return playerData
end
```

---

## 4. فحص الجودة (quality gate)

كل ناتج يمر على فحص ساكن مستقل (في `lib/verify.js`) قبل أن يُعتبر ناجحاً.
الفحص لا يكتفي بأن الكود «يُقرأ»، بل يتحقق من صحته:

| الفحص | يكتشف |
|---|---|
| `syntax` | الناتج لا يُحلَّل نحوياً |
| `free` | اسم يُقرأ ولا يوجد له تعريف (`v0`, `v42`… أي سجل VM قديم) |
| `order` | قراءة تسبق تعريف الـ local الذي يفترض أن يرتبط به |
| `scaffold` | بقايا أدوات الحماية (`__clyde_unknown`, جداول الأوامر…) |

هذا الفحص هو ما كشف خطأين حقيقيين في المحرك أثناء تطوير هذه الأداة:

1. **أسماء غير معرّفة**: دوال داخل `local f = function() ... end` كانت تبقى
   بأسماء السجلات القديمة بينما يُعاد تسمية بقية السكربت، فيتحول `v0` إلى
   متغير عام غير معرّف.
2. **ترتيب التعريف**: كانت الدوال تُنقل أعلى من الـ locals التي تُغلق عليها
   (`local function v272(…)` فوق `local settings = …`)، فتُقرأ `settings` وهي
   `nil`. الناتج القديم كان **ينهار عند التشغيل**؛ الحالي يعمل.

للتحقق من أن الفحص نفسه ليس مجرد ختم مطاطي، جرّبه على كود مكسور:

```bash
node -e "
const {verify, formatReport} = require('./lib/verify.js');
const src = 'local function init() return settings.Debug end\nlocal settings = {Debug=true}\nreturn init()';
console.log(formatReport(verify(src), 'broken'));
"
```

```
[FAIL] broken
  declaration order (1):
    'settings' is read before the local declaration that should bind it
```

---

## 5. الاختبارات

```bash
node test/run-tests.js
```

```
quality gate
  PASS  accepts clean, ordered output
  PASS  rejects a leaked VM register
  PASS  rejects a read hoisted above the local it needs
  ...
summary: 17 passed, 0 failed
```

---

## 6. ماذا تُغطّي الأداة

| الصيغة | الحالة |
|---|---|
| Stack VM (Normal) | مدعومة |
| Stack VM (Maximum) | مدعومة |
| Register VM | مدعومة |
| طبقات الحمّال المتعددة (base64 + LZ77 + XOR + S-box) | مدعومة |
| جدول ثوابت الـ VM المشفّر | مدعوم |
| VM بأسماء مولّدة مختلفة (build آخر) | مدعومة — الناتج لا يعتمد على الأسماء |

الأداة تستخرج كل المعاملات (الأبجديات، المفاتيح، الـ S-Box، جدول الأوامر،
الإزاحات) **من السكربت نفسه**، لذلك تعمل على أي سكربت بنفس القالب وليس على
الملف المرفق فقط.

### ما لا تفعله

- لا تنفّذ السكربت المحمي — أبداً.
- لا تعيد تسمية الأشياء بشكل عشوائي: كل اسم دلالي (`playersService`, `settings`,
  `playerData`) مبني على دليل من الكود نفسه، وما لا يوجد له دليل يبقى `vN`.
- ليست مفككاً كاملاً لكل إصدارات Clyde؛ إن فشلت تذكر المرحلة والسبب بدقة بدل
  أن تُخرج ملفاً معطوباً وتدّعي النجاح.

---

## 7. بنية المجلد

```
Tests/Clyde/
├── clyde-deob.js          ← الأداة الرئيسية (CLI)
├── clyde_peeler.js        ← تقشير طبقات الحمّال فقط (أداة مساعدة)
├── lib/
│   ├── verify.js          ← فحص الجودة الساكن
│   └── scope.js           ← حلّ النطاقات (scope resolution) للفحص
├── deob/
│   ├── clyde_static_deob.js  ← المحرك: كشف الطبقات واستخراج جدول الأوامر
│   ├── clyde/                ← الرفع (lifting) والتحسين وإعادة التسمية
│   └── vendor/luaparse/      ← محلّل Lua مُضمّن (MIT)
├── samples/
│   └── protected-8F80994C.lua  ← الملف المرفق كما هو
└── test/run-tests.js
```

---

## 8. استكشاف الأخطاء

**`this does not look like a Clyde Protection script`**
الملف ليس نسخة محمية أصلية — ربما فكّكته سابقاً أو أنه ناتج طبقة وسيطة.
مرّر الملف الذي يحتوي ترويسة `Clyde Protection` / `clydeprotectionde`.

**`failed to lift [...]: ...`**
الأداة تذكر المرحلة (`stage`) والسبب ورقم التعليمة. هذا يعني أن الإصدار يستخدم
صيغة غير مغطاة بعد؛ المخرجات المذكورة في الرسالة مفيدة لفتح المشكلة.

**فشل فحص الجودة**
زامن `--strict` مع `--no-verify` وافحص القائمة: أسماء غير معرّفة تعني أن جزءاً
من السكربت لم يُرفع بشكل كامل. أبلغ عن الحالة مع المرحلة.

---

## الترخيص

MIT. `deob/vendor/luaparse` مضمّن بترخيص MIT الخاص به.
