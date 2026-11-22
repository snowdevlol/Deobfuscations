# Decompliers

ضع كل أداة موثوقة في مجلد مستقل هنا، مثل `Decompliers/Hercules/` أو `Decompliers/Luast/`. أداتا Hercules وLuast المضافتان موجودتان هنا، ولا ينتقل إليهما مفككو التمويه الآخرون تلقائيًا. اسم المجلد يحدد العائلة، والبحث غير حساس لحالة الأحرف. أعد بناء صورة Docker بعد إضافة ملفات الأدوات؛ التشغيل المحلي يقرأ المجلد عند كل طلب. يمكن للمشغّل تغيير الجذر عبر `DECOMPLIERS_DIR`.

## الأمر التلقائي

أرسل `.decomplier` مع ملف واحد أو رابط HTTPS أو ردًا على رسالة فيها ملف. يحاول البوت أولًا تحديد تقارير/مرشحات معروفة، وإلا يفحص الملف المشفّر ساكنًا، ثم يشغّل مفكك Hercules أو Luast المناسب قبل تمرير مخرجه للأداة المثبتة. الملفات المجهولة والمتعارضة والعائلات الأخرى تُرفض بدل التخمين؛ الكشف ليس إثباتًا للهوية أو الدعم.

عند نتيجة Hercules الجزئية يُمرّر مرشح entry إلى الأداة، ويُعرض الناتج كمرشح غير مثبت. إن لم ينتج إلا ثوابت، يُرفق تقرير `.constants.txt` منفصلًا ويُوضح أنه ليس برنامجًا. إن فشلت الأداة الاختيارية بعد إنتاج مرشح أو مصدر، يُعاد الناتج السابق مع توضيح فشل الخطوة. تُمرّر أيضًا مخرجات Hercules الموسومة للأداة، لكن الناتج يظل مرشحًا غير مثبت لأن التحويل قد يغيّر السلوك. بالنسبة إلى Luast، يُفك الملف بالمسار المدعوم أولًا، ثم تحاول الأداة إعادة بناء مسارات dispatcher محددة وتنسّق الناتج. لا تخمّن الحلقات التي تعجز عن إثباتها؛ إذا فشل فك التمويه، فلا يمكن للأداة استعادة البرنامج.

## عقد الأداة

يجب وضع `decomplier.json` في جذر مجلد الأداة، مثل:

```json
{
  "version": 1,
  "runtime": "python3",
  "entry": "adapter.py",
  "markers": ["-- My Hercules static report v1"]
}
```

`runtime` يساوي `python3` أو `node` أو `executable` لملف Linux قابل للتنفيذ. `entry` مسار نسبي لملف داخل المجلد. يمكن أن تكون `markers` فارغة للتقارير المعروفة المضمنة من Hercules وLuast. خلاف ذلك ضع ترويسات مميزة للتقارير التي تدعمها، كل واحدة 12–256 حرفًا بلا سطر جديد. يطابق البوت بداية الملف بعد المسافات وBOM؛ الترويسة ادعاء قابل للتزوير وليست إثباتًا للهوية. التعارض أو عدم التعرف يرفض الطلب دون تشغيل أداة. لا يكتشف الأمر كل الملفات غير القابلة للتشغيل تلقائيًا؛ تقارير بلا ترويسة معروفة تحتاج توقيعًا محددًا من صاحب الأداة.

يستدعي البوت الأداة دون shell بمعاملين: مسار ملف الإدخال ثم مسار ملف الإخراج داخل مجلد مؤقت خاص؛ مجلد العمل هو مجلد الأداة. يجب عليها قراءة المدخل **كبيانات** وكتابة مصدر UTF-8 إلى مسار الإخراج، ثم الخروج برمز 0 وطباعة سطر نوع الناتج الوحيد على stdout: `DECOMPLIER_V1:MODE=source` لمصدر تدعي الأداة استعادته، أو `DECOMPLIER_V1:MODE=candidate` لمرشح غير مثبت، أو `DECOMPLIER_V1:MODE=formatted` لتنسيق الإدخال فقط، أو `DECOMPLIER_V1:MODE=decompiled` لإعادة بناء جزئية لتدفق التحكم. يُرفق المرشح والمنسّق بصيغة `.txt` وتحذير واضح؛ لا تُسمِّ جدول constants أو تقريرًا مصدرًا. يُرفض التنسيق إذا لم يحافظ على تسلسل الرموز وفق محلل Luau. يُرفض الملف الفارغ أو الكبير أو ذو الصياغة غير الصالحة والتقارير المعلّمة. فحص النحو لا يثبت الصحة أو التكافؤ أو استرجاع الأسماء الأصلية. لا يشغّل البوت المدخل أو الخرج بنفسه.

الأداة نفسها برنامج موثوق يثبته المسؤول **وليست معزولة**: تعمل بصلاحيات البوت ويمكنها الوصول إلى الشبكة والملفات المتاحة له. لا تثبّت أداة غير موثوقة، ولا تجعل الأداة تنفذ المدخل. المتغيرات الحساسة غير مُمررة عمدًا، والمهلة وحدود الحجم ليست sandbox. Docker يشمل Node وPython 3؛ الأدوات الأخرى تتطلب توفير تبعياتها في صورة التشغيل. لا تضف أي أسرار إلى المجلد.

## الأدوات المثبتة

- **Hercules:** يقبل مرشح `candidate_entry` ذي ترويسة `PARTIAL, UNVERIFIED CODE CANDIDATE` أو بنية wrapper وdispatcher المعروفة؛ هذه علامات تقديرية قابلة للتزوير. يقبل أيضًا المصدر الموسوم الذي أنتجه مفكك Hercules، ويعيد مرشحًا تجريبيًا، وقد يخمّن الدوال والقيم والأسماء والتحكم. يبقي إعدادات anti-tamper ووسائط الدالة المصنع والقيم المجهولة عندما تتوفر، ويحافظ على helpers المستخدمة؛ لا يستطيع استعادة برنامج من تقرير الثوابت وحده. مخرجاته غير مثبتة وقد لا تكون قابلة للتشغيل.
- **Luast:** تعيد بناء نطاق محدود من حلقات dispatcher ذات الحالة الرقمية والانتقالات ثابتة الأهداف وغير الدورية، مع الحفاظ على شرط runtime بدل تخمينه. الحلقات الأخرى تبقى كما هي. لا تحول تقرير الثوابت إلى برنامج، ولا تفك VM كاملًا ولا تستعيد الأسماء الأصلية. يتحقق المنسق من بقاء الرموز دون تغيير؛ فحص النحو والاختبارات الصناعية لا يثبتان تكافؤ Roblox.

الملفات غير المعروفة أو المتعارضة لا تمر إلى أداة بالتخمين. يمكن تزوير العلامات؛ لا يعتبر التعرف دليلًا على هوية الملف.

- **Goofy:** `.gof` attempts the static reading aid on a marked copy and returns one Lua file: the clearly labelled candidate if available, otherwise the reconstruction. `.gof --raw` skips the reading aid. The candidate can remove exact known guard bundles (including live calls and early returns), simplify tuple helpers under standard-library assumptions, or inline checks; it can alter behavior and is not the original source. Unknown patterns are retained. Manually submitted output requires the documented marker; unmarked Lua is not automatically identified. See [Goofy/README.md](Goofy/README.md).

عند إعادة إرسال ناتج البوت ذي الترويسة الموحدة، يحتفظ اسم ملف Lua الناتج من Luast أو Hercules أو Goofy باسم العائلة ليساعد `.decomplier` على اختيار الأداة؛ الاسم والترويسة قابلان للتزوير، وإذا غُيّر الاسم قد لا يتعرف عليه. الترويسات القديمة ما زالت مدعومة. التقارير الجزئية وملفات الثوابت تبقى موسومة كما هي، وليست مصدرًا مستعادًا.

- **PSU:** `.psu` uses the upstream static devirtualizer and unluac, then the PSU plugin to produce an unverified reading candidate. Rewrites and inferred names can change behavior; the raw unluac output is attached separately. A marked raw PSU output can be passed to `.decomplier`; it does not auto-detect encrypted PSU inputs. The marker is forgeable. Syntax checks do not prove equivalence or original names. The upstream AST evaluator interprets a subset of input-derived functions/loops, within resource limits but not a security sandbox.

The PSU reading candidate removes generated **local** self-copies, applies the MoonSec-style source readability passes, and infers labels for unluac locals, parameters and loop variables. Inference is scoped and may use a generic `Variable`, `Argument`, or `Index` when no role is clear. It never recovers a missing constant, URL, call result, or original identifier just by naming it. Call rewrites are heuristic; the raw unluac attachment is retained for comparison. Debug observations may differ even for removed self-copies.
