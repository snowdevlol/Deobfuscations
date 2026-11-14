# Renamer.py

أداة Python محلية لتحليل نطاقات شائعة من Lua/Luau وإعادة تسمية المتغيرات المحلية المشوشة بصورة محافظة. لا تشغّل الأوامر أو النصوص الموجودة في ملفات الإدخال، ولا تحتاج اتصالاً بالإنترنت أثناء التشغيل.

> **تنبيه مهم:** هذا الإصدار ليس Parser كاملاً، ولا يدّعي دعماً كاملاً لقواعد Luau. يعتمد على Lexer وتحليل بنيوي مخصص محدود، وليس على AST رسمي شامل. عند وجود صياغة نادرة أو ملتبسة قد لا يربط كل المراجع كما ينبغي. راجع [الميزات والقيود](#الميزات-والقيود) قبل استخدامه على ملفات مهمة.

## اختيار المحلل

يتضمن المشروع Lexer وتحليلاً بنيوياً مكتوبين ببايثون القياسي حتى لا يحتاج التثبيت إلى مكتبات أو ملفات Binary، وحتى يعمل دون إنترنت بعد الإعداد. هذا الاختيار أخف وأسهل للتجربة على Termux، لكنه **لا يحقق شرط الدعم الكامل لـ Luau**.

توجد قواعد Tree-sitter مخصصة لـ Luau، كما يحتوي [مشروع Luau الرسمي](https://github.com/luau-lang/luau) على تنفيذ اللغة وأدواتها. لكن الاعتماد على مكتبة Python جاهزة لا يضمن توافق Binary مع Android/Termux؛ لذلك لا يدّعي هذا المشروع أن محلله يعادل Parser الرسمي. المراجع: [Grammar tree-sitter-luau](https://github.com/tree-sitter-grammars/tree-sitter-luau)، [مشروع Luau الرسمي](https://github.com/luau-lang/luau)، [موقع Luau الرسمي](https://luau.org/).

## المتطلبات والتثبيت

يتطلب Python 3.10 أو أحدث. لا توجد اعتماديات تشغيل خارجية؛ ملف `requirements.txt` يوضح ذلك.

على Termux:

```sh
pkg update
pkg install python git
cd /مسار/المشروع/z-7z/Deobfuscations/Renamer
python -m pip install -r requirements.txt
python Renamer.py --help
```

بعد تثبيت Python، يعمل البرنامج دون اتصال. لم يُختبر Termux فعلياً في جلسة البناء؛ اختُبر المشروع على Linux باستخدام Python 3.12. لذلك لا أؤكد توافق Android ARM64 المباشر.

## الاستخدام

```sh
python Renamer.py input.lua
python Renamer.py input.luau -o cleaned.luau
python Renamer.py input.lua --preserve-names
python Renamer.py input.lua --rename-registers
python Renamer.py input.lua --rename-all-eligible
python Renamer.py input.lua --cleanup
python Renamer.py input.lua --verbose
```

إذا لم تحدد `-o`، ينشئ البرنامج ملفاً جديداً بجانب المصدر باسم `input_renamed.lua`. لا يكتب فوق ملف الإدخال، ويرفض صراحةً إذا تطابق مسارا الإدخال والإخراج.

الخيار `--preserve-names` يحلل الملف دون تغيير أسمائه. السلوك الافتراضي يعيد تسمية الأسماء التي يكتشفها كنمط سجلات مشوشة؛ `--rename-registers` يوضح السلوك نفسه. أما `--rename-all-eligible` فيعيد تسمية المتغيرات المحلية والوسائط التي يستطيع ربطها. الخيار `--cleanup` مستقل، ويقتصر على حذف تصريحات `local` غير المهيأة وغير المستخدمة وفق التحليل الساكن.

## مثال

قبل:

```lua
local L0_1 = game:GetService("Players")
local L1_1 = L0_1.LocalPlayer
local L2_1 = L1_1.Name
print(L2_1)
```

بعد:

```lua
local Players = game:GetService("Players")
local LocalPlayer = Players.LocalPlayer
local PlayerName = LocalPlayer.Name
print(PlayerName)
```

الأسماء الدلالية اقتراحات مبنية على القرائن، وليست استرجاعاً مؤكداً للأسماء الأصلية. عند نقص المعلومات يستخدم المحرك أسماء محايدة مثل `UnknownVariable1`.

## الميزات والقيود

يدعم الإصدار الحالي مسح الكلمات والرموز والتعليقات والسلاسل القصيرة والطويلة، ويعزل نصوص التعليقات والسلاسل عن التعديل. كما يتعامل مع مراجع المتغيرات داخل تعبيرات `{...}` في قوالب Luau ضمن الحالات التي يغطيها الماسح.

يتتبع تصريحات `local` والدوال المحلية والوسائط ومتغيرات الحلقات، ويغطي النطاقات الشائعة للدوال والكتل، والإغلاقات والـ upvalues والظلال الأساسية. يربط مراجع المتغيرات المحلية التي يستطيع إثباتها، ويتجنب عادةً تغيير الخصائص وأسماء الطرق ومفاتيح الجداول والنصوص والتعليقات والأنواع التي تعرف عليها المحلل. كما يحافظ على مواضع المصدر دون إعادة تنسيق كامل.

يتضمن المحرك تلميحات نوعية بسيطة لقيم واضحة مثل السلاسل والأرقام والجداول والدوال وبعض خدمات Roblox، مع `Unknown` عند غياب الدليل. قاعدة Roblox المحلية قابلة للتوسعة في `renamer/roblox_api.py`. لا يشغّل التحليل الكود المدخل أو يستدعي HTTP أو `loadstring`.

لكن هذا **ليس AST كاملاً ولا Parser رسمياً لـ Luau**. تعتمد بعض حدود العبارات على السياق والأسطر؛ وقد تؤدي تعليمات معقدة متعددة في السطر نفسه أو صياغة نادرة أو غير مكتملة إلى تحذير أو ربط غير مكتمل. لا يوجد تحقق نحوي مدمج إلزامي قبل التحويل أو بعده، ولذلك ينبغي فحص الملفات المهمة بواسطة Luau Compiler أو Roblox Studio.

استنتاج الأنواع وتحليل تدفق البيانات محدودان إلى تعبيرات تهيئة شائعة وسلاسل aliases البسيطة. لا يغطي المحرك كل أشكال Generics وType Packs وAttributes وType Functions والتعبيرات المركبة، ولا يستطيع معرفة الاسم الأصلي من دون معلومات خارجية. التنظيف لا يحسن التعبيرات ولا يحذف إسنادات؛ يقتصر على التصريحات المحلية غير المهيأة وغير المستخدمة. كما لم يُختبر Termux/Android ARM64 فعلياً.

إذا كانت صحة الصياغة أولوية مطلقة، لا تستخدم التحويل الآلي على ملفات الإنتاج قبل مراجعة الناتج وتشغيل مدقق Luau موثوق عليه.

## الاختبارات

شغّل الاختبارات من مجلد المشروع:

```sh
python -m unittest discover -s tests -v
```

الاختبارات مدخلات نصية ثابتة ولا تشغّل Lua أو Luau. في جلسة البناء اجتازت 27 اختباراً وظيفياً وأمنياً، إضافة إلى اختبار Grammar الاختياري. وتم تثبيت `tree-sitter-luau 1.2.0` مؤقتاً على Linux للتحقق من أمثلة Lua/Luau قبل التحويل وبعده؛ لم يُضف إلى متطلبات التشغيل.

يوجد اختبار Grammar اختياري باسم `test_tree_sitter_optional.py`. عند غياب Tree-sitter يتجاوزه `unittest` تلقائياً. يمكن تثبيت `tree-sitter` و`tree-sitter-luau` في بيئة التطوير لتشغيله، لكنهما ليسا مطلوبين لتشغيل الأداة.

## بنية المشروع

```text
Renamer/
├── Renamer.py
├── requirements.txt
├── README.md
├── renamer/
│   ├── lexer.py
│   ├── parser.py
│   ├── scope_analyzer.py
│   ├── dataflow.py
│   ├── type_inference.py
│   ├── semantic_engine.py
│   ├── collision_handler.py
│   ├── source_writer.py
│   ├── cleanup.py
│   └── roblox_api.py
├── examples/
├── tests/
└── output/
```
