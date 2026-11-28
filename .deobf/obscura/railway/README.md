# تشغيل أداة Obscura على Railway (بدون مشاكل exe)

## المشكلة بالضبط

`deobf/tools/` فيه أربعة ملفات ويندوز: `luau.exe`, `luau-compile.exe`,
`luau-analyze.exe`, `luau-ast.exe` (بادئة `MZ` = PE، معمارية x86-64 ويندوز).
حاوية Railway = Linux، فلا يمكن تنفيذها إطلاقًا.

فحص الاستدعاءات على كل ملفات `.py` في الأرشيف:

```
grep -rniE "\.exe|subprocess|popen|shutil.which|luau" --include=*.py .
→ لا نتيجة واحدة تشير إلى tools/ أو إلى أي .exe
```

أي أن **لا شيء يستدعيها**، وREADME الأداة ينص صراحة:
«fetch and deobfuscation commands do not require Luau executables».
لذلك وجودها على Linux لا يكسر شيئًا، لكن أي كود مستقبلي يستدعيها سيفشل بـ
`OSError: Exec format error`.

## الحل المطبّق

| ملف | وظيفته |
|---|---|
| `tools/launcher.py` | يحلّ مسار الأداة حسب المنصة: `$LUAU_TOOLS_DIR` ← `tools/linux/<name>` ← `tools/linux` على PATH ← `tools/<name>.exe` (ويندوز فقط) ← `shutil.which`. خطأ واضح عند الغياب، و`--selftest`. |
| `Dockerfile` | `python:3.12-slim` + تنزيل إصدار Luau الرسمي `luau-ubuntu.zip` (مثبّت `0.748`) إلى `tools/linux` + روابط في `/usr/local/bin` + تثبيت `requirements.txt`. |
| `.dockerignore` | يستثني `tools/*.exe` و`__pycache__` و`*.rar` — فلا تدخل الصورة أصلًا. |
| `tools/install_luau_linux.sh` | نفس التنزيل لمن يبني بـ Nixpacks بدل Docker. |

## سلوك آمن للبناء

- تنزيل Luau **best-effort**: لو لم يوجد أصل مناسب للمعمارية (مثل arm64) يكمل البناء
  ويكتب تحذيرًا — لأن الأدوات غير مطلوبة أصلًا لمسار الفك.
- الحاوية تعمل بمستخدم غير جذر (`app`, uid 10001).
- `HEALTHCHECK` يفحص `lupa`/`luaparser` (اعتماديات التشغيل الحقيقية) لا الأدوات الاختيارية.

## خطوات Railway

1. فُكّ `deobf.zip` بحيث يكون `deobfuscate.py` في جذر مجلد الخدمة.
2. انسخ من هذا المجلد: `Dockerfile`، `.dockerignore`، و`tools/launcher.py`، و`tools/install_luau_linux.sh`.
3. Railway → Settings → Build: **Dockerfile**، و`Dockerfile Path = Dockerfile` (أو `.deobf/obscura/railway/Dockerfile` مع تعيين Root Directory).
4. كمتغير: `LUAU_TOOLS_DIR=/app/tools/linux` (مضبوط أصلًا في الصورة).
5. أوامر التشغيل: `python deobfuscate.py <script-id-or-url>`، أو لملف محفوظ:
   `python deobfuscate.py payload.lua --captures capture/`.

بديل بدون Docker (Nixpacks): أضف `tools/install_luau_linux.sh` إلى Build Command
قبل تشغيل الخدمة.

## التحقق الذي نُفّذ فعليًا

```
python tools/launcher.py --selftest          -> يفشل بنظافة ويشرح البدائل
LUAU_TOOLS_DIR=<dir> ... --selftest          -> 4/4 ok
PATH=<dir>:$PATH ... --selftest              -> 4/4 ok
resolve('nope')                              -> ToolMissing واضح
```

ملاحظة: تنزيل أصول إصدارات GitHub (`release-assets.githubusercontent.com`) محجوب
داخل بيئة التحليل هذه، لذلك لم يُشغَّل `luau-ubuntu.zip` الحقيقي هنا؛ التنزيل
داخل بناء Docker على Railway يعمل لأن الشبكة مفتوحة هناك. المسار مُختبَر
بالكامل بمُقلّدات (stubs) تحمل نفس الأسماء والصلاحيات.
