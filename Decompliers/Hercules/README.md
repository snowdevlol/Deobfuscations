# Hercules Decompiler By Arena Devs

أداة JavaScript (بدون أي مكتبات) تفك تشويش **Hercules** وترجّع كود Lua/Luau مقروء.

## ماذا تسوي؟
- تحذف غلاف `candidate_entry` وترجّع `__herc_vm_*` لأصلها (`type`, `string.format`, `table.unpack`...).
- تحوّل الـ state-machine (`__herc_pc`) إلى `if / while / for / repeat / break / return`.
- تفك التقاط الـ upvalues (`__herc_capture`) إلى متغيرات عادية.
- ترجّع `..` (concat) و `for` الرقمية والعامة والاستدعاءات متعددة القيم.
- تحذف فخاخ anti-tamper (`Tamper Detected` وحلقات الـ hang) والكود الوهمي.
- تدمج السجلات (`Arena1..N`) في تعابير: `obj:method()`, `{ جداول }`, أسماء مفهومة.
- تتحقق أن الناتج قابل للـ parse (تعيد قراءته بنفسها).

تدعم أكثر من عينة: بادئة السجلات (Arena / Reg / Register ...) تُكتشف تلقائيًا.

## التشغيل في Termux
```bash
pkg update -y && pkg install nodejs unzip -y
termux-setup-storage

cp /sdcard/Download/Hercules-Decompiler-By-Arena-Devs.zip ~/
cd ~ && unzip Hercules-Decompiler-By-Arena-Devs.zip
cd Hercules-Decompiler-By-Arena-Devs

# ملفك:
cp /sdcard/Download/input.lua .
node hercules-decompiler.js input.lua -o out.lua -r
cp out.lua /sdcard/Download/
```
تجربة على العينات المرفقة:
```bash
node hercules-decompiler.js samples/sample1.lua -r
node hercules-decompiler.js samples/            # مجلد كامل
```
النتائج الجاهزة للمقارنة موجودة في `examples/`.

## الخيارات
| الخيار | الوظيفة |
|---|---|
| `-o, --out <ملف/مجلد>` | مكان الناتج (الافتراضي `<name>.restored.lua`) |
| `-r, --report` | تقرير مختصر |
| `--keep-tamper` | يبقي فحص الـ anti-tamper |
| `--prefix Arena,Reg` | يحدد بادئة السجلات يدويًا |
| `--empty nil` | قيمة `__herc_ambiguous_empty` (الافتراضي `""`) |
| `--no-rename` | يبقي الأسماء المولدة (v1, t5) |
| `--simplify-parens` | `f((g()))` تصير `f(g())` (تجميلي) |
| `--keep-floats` | يبقي `2.0` بدل `2` |
| `--indent 4` / `tab` | التنسيق |

## ملاحظات مهمة
- الناتج **تقريب** للكود الأصلي، مو مطابق حرفيًا. الأسماء مخمّنة من الاستعمال.
- `__herc_ambiguous_empty` يُستبدل بـ `""` وهذا تخمين، وتجده مكتوبًا في ترويسة الملف.
- الأداة **ما تشغّل** الكود أبدًا، تحليل ثابت فقط. راجع الناتج قبل تشغيله.
- لو فشلت هيكلة دالة معقدة تبقى كما هي (state-machine) ويظهر تحذير في الترويسة.
- يستعمل `continue` (Luau). الكود الناتج مناسب لـ Luau/Roblox.
- `lib/lua-core.js` هو المحرك المشترك (parser / printer / inliner)، لا تحذفه.

## مسار البوت `.decomplier`

عند استلام مرشح Hercules، يحتفظ البوت بدالة `candidate_entry` ووسائطها المجهولة وhelpers المستخدمة بدل استبدال القيمة المجهولة بـ`""`. لا يُستدعى المرشح تلقائيًا؛ يظل الناتج جزئيًا وغير مثبت، وقد يحتاج إلى bindings أو تدفق تحكم لم يُستعد. إذا كان ملف الإدخال نفسه قد استبدل قيمة مجهولة سابقًا، فلا يمكن استرجاعها منه ويُذكر ذلك صراحةً في الترويسة. لا تعني الصياغة الصحيحة تكافؤ السلوك.
