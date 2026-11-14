# بوت Discord لـDeobfuscations

بوت مستقل يوجّه ملفات Lua إلى محركات المستودع الحالية، من دون دمجها ببعضها:

- `.msc` — MoonSec V3. يحوّل البايت‌كود محليًا إلى مصدر Lua باستخدام `jte/lua-decompiler` أولًا، مع `unluac` كخيار احتياطي إذا فشل jte أو لم يقبل صيغة البايت‌كود. لا يحتاج هذا المسار إلى Roblox executor ولا يشغّل السكربت المستخرج. بعد فك البايت‌كود، يطبق البوت تبسيطًا وتنظيفًا محليًا محافظًا، ثم يشغّل darklua بإعداد خاص يحسب التعبيرات ويحذف بعض الفروع والمتغيرات غير المستخدمة. darklua مرحلة AST للتنظيف وليست renamer دلاليًا؛ لذلك لا تُفعّل قاعدة `rename_variables` التي قد تعطي أسماء عامة مثل `a` و`b`. بعد ذلك يأتي Register Cleanup/Assignment Merging وSemantic Renaming المحلي على AST، ويمكن استدعاء BetterDecompiler اختياريًا عبر HTTP لتحسين إعادة التسمية فقط. لا يمكن استرجاع الأسماء الأصلية المحذوفة دائمًا أو إعادة بناء تدفق تحكم عام من كل bytecode. التحليل النحوي المحلي مبني على `luaparse` بوضع Lua 5.1، ولا يعني دعمًا كاملًا لامتدادات Luau مثل الأنواع أو `continue` أو الإسناد المركب. لا يضيف هذا المسار metadata جديدة إلى `.wrd` أو `.rbx` أو `.lob`.
- `.wrd` — WeAreDevs / Prometheus. يجلب Docker محرك WeAreDevs المثبت على commit `c07ee55e8c7a5c3b2498ff6ead6e8d85c40b6ff4`.
- `.rbx` — rbx.lol.
- `.lob` — Lua Obfuscator، وفق الصيغ التي يدعمها المصدر الموجود.
- `.format` — تنسيق مستقل لمصدر Lua/Luau بواسطة StyLua، دون تغيير أسماء المعرفات أو قصد البرنامج.
- `.rename` — إعادة تسمية محلية محافظة، مع Gemini اختياريًا، ثم تنسيق الناتج والتحقق من صيغته. عند عدم توفر محلل Lua 5.1 المحلي، تبقى الأسماء كما هي لكن يمكن تنفيذ التنسيق.
- `.reconstruct` — إعادة بناء محلية تجريبية لمصدر Lua 5.1 ثم تنسيقه والتحقق منه. مدخلات Luau التي لا يقبلها محلل التحويل الحالي تُنسّق فقط دون محاولة تغيير AST.
  يطبق `.rename` كـpost-pass تلقائيًا على مخرجات `.rbx` و`.lob` و`.wrd` فقط. لا يدخل `.msc`
  في هذا المسار حتى لا يتأثر مسار MoonSec/decompiler الحالي.

تقبل الأوامر مرفقًا واحدًا أو رابط HTTPS مباشرًا لمحتوى نصي. الامتدادات المقبولة للمرفقات هي `.txt` و`.lua` و`.luau`. رابط Pastebin أو صفحة HTML العادية ليس رابط ملف خام؛ استخدم رابط Raw مباشرًا. الملفات تُكتب إلى مجلد مؤقت خاص بالطلب وتُحذف بعده. حد الحجم الافتراضي 4 MiB للمدخل و8 MiB للمخرج، ومهلة المعالجة 150 ثانية افتراضيًا (قابلة للضبط حتى 180 ثانية). ينفذ البوت عملية واحدة في الوقت نفسه، ويرفض روابط HTTP والمضيفات المحلية والعناوين الخاصة وإعادة التوجيه إليها.

## إنشاء تطبيق Discord

1. أنشئ تطبيقًا في Discord Developer Portal، أضف Bot، ثم انسخ Bot Token.
2. من **Bot → Privileged Gateway Intents** فعّل **Message Content Intent**؛ البادئة المطلوبة هنا هي النقطة مثل `.msc` وليست أوامر slash.
3. ادعُ البوت إلى خادمك بصلاحيات **View Channels**, **Send Messages**, **Read Message History**, و**Attach Files**، وبنطاق `bot`.
4. انسخ `.env.example` إلى `.env`، وضع الرمز في `DISCORD_TOKEN`. لا ترفع `.env` إلى GitHub.

### Gemini AI لـ`.rename` وrbx/lob/wrd

ضع `GEMINI_API_KEY` في `.env` لتفعيل إعادة التسمية عبر Gemini. يمكن تغيير النموذج
وendpoint من `GEMINI_MODEL` و`GEMINI_ENDPOINT`. إذا لم يوجد المفتاح، يستخدم البوت
الـsemantic renamer المحلي بدل تعطيل الأمر. الناتج يُنسّق بواسطة StyLua، ثم يتحقق
Docker من الصياغة بواسطة `luau-compile --only-parse` الرسمي. خارج Docker يمكن ضبط
`LUAU_COMPILE_EXECUTABLE`؛ وإذا لم يوجد، يستخدم التحقق محلل StyLua فقط. هذه فحوص
Syntax وليست فحص أنواع أو إثباتًا لتكافؤ السلوك. إعادة التسمية الدلالية المحلية
ما زالت مبنية على محلل Lua 5.1، ولذلك لا تعيد تسمية locals في صيغ Luau النوعية التي
لا يفهمها ذلك المحلل. يرسل المفتاح عبر `x-goog-api-key` ولا يوضع في URL، ويُقبل
endpoint فقط على مضيف Google الرسمي عبر HTTPS. في المدخلات التي يقبلها محلل Lua 5.1،
لا يُقبل ناتج Gemini إلا إذا تطابق AST مع الأصل مع السماح بإعادة تسمية locals بصورة
متسقة؛ وإلا يعود النظام إلى النتيجة المحلية. المدخلات ذات صياغة Luau التي لا يدعمها
ذلك المحلل تستخدم fallback المحلي. كشف الأسرار يعتمد أنماطًا واضحة وليس ضمانًا شاملًا؛
لا ترسل مصدرًا يحتوي بيانات حساسة إلى خدمة خارجية. لا يتم إرسال `.msc` إلى Gemini.

### BetterDecompiler الاختياري لـMoonSec

عميل البوت مكتوب بـJavaScript، ويرسل مصدر MoonSec إلى `POST /v1/clean` بوضع `rename` فقط، مع تعطيل التعليقات والرأس وذاكرة التخزين المؤقت. خدمة BetterDecompiler نفسها ليست مستضافة تلقائيًا ولا تدخل ضمن صورة البوت؛ شغّلها كخدمة مستقلة يمكن للبوت الوصول إليها، ثم عيّن `BETTERDECOMPILER_URL` إلى عنوانها الأساسي. يمكن ضبط `BETTERDECOMPILER_TOKEN` إذا كانت الخدمة محمية. عند عدم ضبط العنوان أو فشل الطلب أو رفض المصدر الناتج نحويًا، يكمل البوت باستخدام renamer المحلي دون تعطيل `.msc`.

في Railway أضف `BETTERDECOMPILER_URL` و`BETTERDECOMPILER_TOKEN` ضمن Variables لخدمة البوت، واستخدم عنوان الخدمة الداخلي إذا كانت خدمة BetterDecompiler ضمن المشروع نفسه. إذا كان BetterDecompiler مضبوطًا على مزوّد AI، فقد يُرسل المصدر إلى ذلك المزوّد؛ للمعالجة المحلية فقط استخدم وضع offline أو مزوّدًا محليًا عند إعداد خدمة BetterDecompiler.

## تشغيل محليًا

تحتاج Node.js 22 أو أحدث، وPython 3، وJava 17 أو أحدث، و.NET 9 SDK، واتصالًا بالإنترنت لجلب محرك WeAreDevs المثبت. يتضمن اعتماد npm StyLua 2.6.0 لتنسيق Lua/Luau. عند التشغيل خارج Docker، يكون jte وdarklua ومترجم Luau الرسمي اختياريين عبر `LUA_DECOMPILER_EXECUTABLE` و`DARKLUA_EXECUTABLE` و`LUAU_COMPILE_EXECUTABLE`؛ وإذا غاب مترجم Luau يستخدم StyLua للتحقق النحوي فقط، وإذا غاب jte يستخدم MoonSec unluac؛ صورة Docker تبنيه من المصدر المرفق، بينما يستخدم التشغيل المحلي JAR المورد في `vendor/`. صورة Docker تثبت إصدارات jte وdarklua وLuau وتتحقق من SHA-256 أثناء البناء، وتبني unluac من المصدر المرخّص وتُشغّل اختبارات محرك MoonSec الذاتية قبل إنشاء الصورة.

```sh
cd Deobfuscations/DiscordBot
cp .env.example .env
# اكتب DISCORD_TOKEN في .env
npm ci
cd ../Wearedevs && ./setup.sh
cd ../DiscordBot
npm test
npm start
```

جرّب في Discord مثلًا: أرسل `.rbx` وأرفق ملفًا، أو أرسل `.lob https://example.org/script.lua` مع رابط HTTPS مباشر. ويمكن إضافة اسم المحرك بعد الأمر مثل `.msc MoonSec V3` عند إرفاق الملف.

### تشغيل Docker محليًا من جذر المستودع

```sh
cp DiscordBot/.env.example DiscordBot/.env
# ضع DISCORD_TOKEN داخل DiscordBot/.env
docker build -f DiscordBot/Dockerfile -t deobfuscations-discord-bot .
docker run --rm --env-file DiscordBot/.env deobfuscations-discord-bot
```

## النشر على Render

هذا البوت يحتاج اتصال Discord Gateway دائمًا؛ استخدم **Background Worker** وليس Web Service. يتطلب Render Background Worker خطة مدفوعة، والخطة المجانية لا تشمل هذا النوع.

1. في Render اختر **New → Blueprint** واربط المستودع والفرع `fix/rbx-lol-rbxe-rbxo`.
2. في حقل **Blueprint Path** اختر `DiscordBot/render.yaml` بدل Blueprint الجذر الخاص بأداة MoonSec.
3. راجع الخطة والتكلفة الظاهرة في Render قبل الموافقة؛ لا تختَر نشرًا مدفوعًا إن لم تكن موافقًا عليه.
4. أضف `DISCORD_TOKEN` كمتغير سري في إعدادات الخدمة ثم انشرها. لا تضع الرمز داخل ملفات YAML أو Git.

## النشر على Railway

1. أنشئ مشروعًا وخدمة جديدة من مستودع GitHub، واختر الفرع `fix/rbx-lol-rbxe-rbxo`.
2. اترك **Root Directory** على جذر المستودع، حتى يرى Docker جميع مجلدات المحركات.
3. أضف متغير `RAILWAY_DOCKERFILE_PATH=DiscordBot/Dockerfile`، ثم أضف `DISCORD_TOKEN` ومتغيرات `.env.example` المطلوبة. أضف `BETTERDECOMPILER_URL` و`BETTERDECOMPILER_TOKEN` فقط إذا شغّلت خدمة BetterDecompiler مستقلة. اترك أمر التشغيل الافتراضي للصورة (`node src/index.js`).
4. انشر الخدمة كعملية مستمرة واحدة، ولا تضف replicas متعددة ما لم تضف تنسيقًا مشتركًا للمهام.

## الاختبارات

```sh
npm test
```

الاختبارات تفحص تحليل الأوامر والمدخلات، حظر عناوين URL الداخلية، اختيار المحركات، تفضيل jte، fallback إلى unluac، وإعداد darklua الخاص بـMoonSec، إلى جانب تنسيق Luau، الحفاظ على أسماء المعرفات والتعليقات ومحتوى السلاسل، ومعالجة أخطاء Gemini. عند ضبط `LUAU_COMPILE_EXECUTABLE` تختبر المجموعة قبول ورفض الصياغة عبر مترجم Luau الرسمي. لا تختبر صلاحية Discord Token أو استجابة فك كل عائلة؛ لذلك يلزم تشغيل البوت برمزك وتجربة عينة فعلية صالحة لكل محرك، خصوصًا MoonSec V3 وWeAreDevs وrbx.lol وLua Obfuscator.
