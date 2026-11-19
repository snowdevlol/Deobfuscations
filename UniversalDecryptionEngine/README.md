# UniversalDecryptionEngine — نطاق أولي محافظ

هذا ليس فكًا شاملًا للتشفير أو إثباتًا لاستعادة المصدر. لا يشغّل مدخل Lua/Luau. يستخدم فك بيانات صريحًا وفحص AST محافظًا، ويترك القيمة الأصلية عندما لا يملك دليلًا كافيًا.

## ما يعمل الآن

`codec.js` يفك **وصفة يحددها المستدعي مسبقًا**: hex وBase32 وBase64 وASCII85 (بدون اختصار `z` أو أغلفة Adobe)، مع أبجدية صريحة مخصصة لـBase32/Base64/ASCII85. ويدعم XOR بمفتاح بايتات صريح، متكرر أو أحادي، وبقناع position اختياري خطي. يمكن تركيب حتى ثماني طبقات في ترتيب معلن. API يقبل ويعيد bytes، ولا يختار المفتاح أو الخوارزمية من النص المقروء.

```js
const { decode } = require('./UniversalDecryptionEngine/codec');
const plain = decode(Buffer.from('SGVsbG8='), [{ type: 'base64' }]);
// لسلسلة XOR: { type: 'xor', key: Buffer.from([0x12, 0x34]) }
```

`scan.js` يحلل Lua/Luau عبر tree-sitter دون تنفيذ، ويستبدل فقط concatenation بين نصوص حرفية قابلة للإثبات، وescapes عشرية أو hex تُنتج ASCII مطبوعًا. لا يحذف دوال فك التشفير ولا يُسند اسمًا أو مفتاحًا استنادًا إلى شكل النص. يعيد عدادًا حقيقيًا للنصوص والتغييرات وحالة `encrypted: unknown` لأن عدم اكتشاف تشفير ليس إثباتًا لغيابه.

في **مسار بوت Discord فقط**، تُفحص مخرجات source الناجحة للأدوات الثمانية المطلوبة بعد معالجتها: rbx.lol وMoonSec V2 وMoonSec V3 وIronVeil وHercules وLuast وClyde و77Fuscator. تقارير Hercules الجزئية لا تُعد مصدرًا ولا تُعدل. لم يُدمج WeAreDevs أو يُفحص بهذا المسار. عملية الفحص محدودة بالوقت والذاكرة والحجم، وتعيد تحليل الناتج قبل استبداله ذريًا؛ إذا فشل الفحص يبقى الناتج الأصلي ويُعرض تحذير. قد يُرفض Lua 5.2/5.3/5.4 أو صياغة غير مدعومة من محلل Luau؛ لا يعني فحص الصياغة صحة السلوك.

## حدود مهمة وأعمال لم تكتمل

- لا توجد بعد adapters لتحليل بنية كل محرك داخليًا أو إثبات مفاتيح Base/XOR تلقائيًا من decoder functions. النواة الصريحة ليست موصولة باستعادة strings المشفّرة من VM؛ لا تقدم هذه الوثيقة الدمج الشكلي على أنه دعم فعلي.
- لا يدعم الكشف الحالي تلقائيًا Base/XOR أو custom encoders أو runtime decoding أو constant pools، ولا يعرف عدد الأجزاء المشفرة المتبقية. لا يدعم بعد binary/decimal byte arrays أو Unicode escapes أو base custom العامة أو كل أشكال Base85.
- لم يُنفذ VariableRecoveryEngine عام، ولا VM/Opcode/prototype/closure recovery عبر المحركات الثمانية. الأنظمة السابقة بقيت مستقلة كما هي.
- الفحص النهائي لا يعمل تلقائيًا عند تشغيل CLI المستقل لأي محرك، ولا على التقارير الجزئية أو الأوامر الأخرى. اختبارات التوجيه للأدوات الثمانية الصناعية ليست اختبارًا لكل engine على عينات فعلية.
- العينة الموصوفة بحجم ~1.1MB والناتج ~755KB وبالأسماء `ApplyMobileUILayout`, `CaptureRejoinTarget`, `ShowOptimizerToast` غير متاحين في الملفات الحالية؛ لذلك لا توجد نتيجة قياس عليها. اختبار حجم صناعي >1MB لا يقوم مقامها.

اختبارات: `node --test UniversalDecryptionEngine/test/codec.test.js` و`cd DiscordBot && node --test test/universal-engine.test.js`؛ تقارن اختبارات التنفيذ برامج صناعية موثوقة فقط.
