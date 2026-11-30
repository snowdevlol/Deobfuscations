# فحص العلامات — Arena Deobfuscation

فُحصت الملفات المتتبعة وأسماء المجلدات، والبحث النصي شمل أسماء مطوّرين وحسابات وروابط مستودعات وترويسات وحقوق نشر. هذا فحص عملي للكود والملفات المتاحة، وليس ضمانًا باكتشاف كل اسم ممكن أو كل قيمة مبنية ديناميكيًا. ملف unluac JAR اعتماد خارجي ثنائي؛ فُحصت قائمة محتوياته ولم يُفكك أو يُعدّل. لا يُشمل `node_modules` أو ملفات المستخدم الخارجية.

## المجلدات التي فُحصت

- `LuaObfuscator-Deobfuscator`: ترويسة الناتج واسم الحزمة إلى Arena؛ يبقى أمر `leakd` القديم كاسم توافق، بجانب `arena-luaobfuscator`.
- `WeAreDevs-Deobfuscator` و`LuaObfuscator-Deobfuscator` و`MoonVeil` و`IronVeil`: عنوان README، وسطر النسبة ورابط المستودع الخارجي، وسطر التواصل. حُذفت النسب والأسماء والروابط، وبقي نصّ الترخيص MIT كاملًا في كل مكوّن.
- `MoonSec`: ترويسة تفكيك V3 وترويسة ناتج V2 وعنوان README. نسبة مطور V3 باقية في تعليق المصدر؛ نِسب ومصدر V2 محفوظة.
- `Clyde`: ترويسة مخرجات أداة الاستعادة والتوافق بين تنسيقات الترويسة القديمة والجديدة. لم يُعدّل ملف أداة الاستعادة المورّد داخل `vendor`، ولا بيانات الاختبارات التاريخية.
- `rbx.lol`: ترويسة CLI؛ حذفت 11 ملفًا متتبعًا من Python bytecode cache قديمة، منها نسخة احتوت علامة Vtrace ومسار جهاز قديم. ملفات Python الأصلية باقية، ويمكن توليد cache محليًا؛ أضيفت قواعد تجاهلها.
- `DiscordBot`: التعليق واختبار رفض ناتج فارغ، مع اختبار للعلامات الجديدة. كل ملف لوا/لواو ينتجه محرّك فك تشفير صار يبدأ بترويسة موحّدة من أربعة أسطر (المشروع + أن الناتج غير مُتحقَّق منه)، تُضاف مرة واحدة عند التسليم ولا تتكرر، ولا تُضاف إلى التنسيق أو آثار التشغيل.
- `Env`, `Renamer`, `Tests`, `rbxlol-api` وملفات النشر في الجذر: فُحصت؛ لم تُغيّر في هذه المهمة. أسماء الحمايات والأدوات وأسماء واجهاتها لا تعني ملكية الناتج ولم تُستبدل عشوائيًا.

## ما بقي عمدًا

ملفات `vendor`/`deps` ونصوص التراخيص باقية. أُزيلت نِسب المؤلفين وأسماء الحسابات وروابط المصدر من المكوّنات المذكورة أعلاه، وبقي نصّ الترخيص نفسه (`LICENSE`) سليمًا في كل منها. استُبدلت ترويستا الإعلان في ناتجي عيّنتَي Clyde بوسم Arena؛ وتبقى أسماء قديمة في ثوابت التوافق واختبارات المدخلات القديمة. لا يُفترض أن تغيير العلامة يمنح ملكية الأجزاء الخارجية أو يغير تراخيصها. لا تُجرى إزالة عامة للنص من ملفات المدخلات أو تعليقاتها.

## حدود التحقق

اختبارات العلامة تشغّل فرع LuaObfuscator على مدخل اصطناعي، وتشغّل مساري Clyde، وتختبر إخراج V2، وCLI لـrbx.lol مع نتيجة decompiler تجريبية؛ ليست إثباتًا لصحة فك جميع الحمايات. لا يتوفر .NET SDK في البيئة، لذا تعديل ترويسة MoonSec V3 لم يُبنَ أو يُشغّل محليًا. راجع نتيجة الاختبارات في وصف PR.

## الملفات المتغيرة

- `Clyde/ClydeDecomplier.js`
- `Clyde/cli.js`
- `Clyde/clyde/hardened_restorer.js`
- `Clyde/clyde/source-operators.js`
- `Clyde/test/attached_restorer_test.js`
- `Clyde/test/source_operators_test.js`
- `DiscordBot/src/tools.js`
- `DiscordBot/test/branding.test.js`
- `DiscordBot/test/tools.test.js`
- `LuaObfuscator-Deobfuscator/deobf.js`
- `LuaObfuscator-Deobfuscator/package.json`
- `MoonSec/README.md`
- `MoonSec/V2/main.py`
- `MoonSec/V2/test_quality.py`
- `MoonSec/src/Deobfuscation/Bytecode/Disassembler.cs`
- `WeAreDevs-Deobfuscator/README.md`
- `rbx.lol/.gitignore`
- `rbx.lol/decompile.py`
- `rbx.lol/deobfuscate.py`
- `rbx.lol/test_branding.py`
- `BRANDING_AUDIT_AR.md` (هذا التقرير)

ملفات cache المحذوفة:

- `rbx.lol/__pycache__/cfg.cpython-314.pyc`
- `rbx.lol/__pycache__/decompile.cpython-314.pyc`
- `rbx.lol/__pycache__/flow.cpython-314.pyc`
- `rbx.lol/__pycache__/fold.cpython-314.pyc`
- `rbx.lol/__pycache__/ir.cpython-314.pyc`
- `rbx.lol/__pycache__/lift.cpython-314.pyc`
- `rbx.lol/__pycache__/luai.cpython-314.pyc`
- `rbx.lol/__pycache__/luaparse.cpython-314.pyc`
- `rbx.lol/__pycache__/structure.cpython-314.pyc`
- `rbx.lol/__pycache__/stubs.cpython-314.pyc`
- `rbx.lol/__pycache__/vmsem.cpython-314.pyc`
