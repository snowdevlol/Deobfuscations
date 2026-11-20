# GoofyScrator

نسخة من أداة GoofyDeobf وملفاتها المرفقة، موضوعة بصورة مستقلة داخل المستودع. تشمل الشيفرة والاختبارات وعينات الإدخال ومخرجات العينات المرفقة، إضافةً إلى مخرجات أُعيد توليدها والتحقق منها.

## المتطلبات والتشغيل

يتطلب Python 3.10 أو أحدث، والحزم المحددة في `requirements.txt`.

```sh
cd GoofyScrator
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python deobf.py "v11/v11/obfuscated (13).txt" -o /tmp/recovered.lua --force
```

يمكن تمرير ملف `.lua` أو `.txt` مباشرةً. لا تشغّل الناتج في بيئة Roblox أو بيئة موثوقة لمجرد نجاح فكّه؛ نجاح التحليل النحوي لا يثبت التكافؤ الكامل أو الأمان.

## الاختبارات

```sh
python -m unittest -v test_deobf test_large_inputs test_automation
python verify_samples.py results/v11-validated
```

تتحقق اختبارات العينات من تكافؤ السلوك في حالات محاكاة محددة، وليس من كل سلوك ممكن. لا يلزم تشغيل العينات أو مخرجاتها لاختبار تحويل حلقات المكررات وتنظيف النصوص على IR مصطنع:

```sh
python -m unittest -v test_readable_static
```

يحافظ تحويل حلقات المكررات على القيم المستخدمة خلال التكرار أو بعده، ويرفض بعض حالات السجلات الملتقطة أو قيم المكرر عند الخروج بدل إخراج نتيجة خاطئة. لا يحذف التنظيف فحوصات الحماية أو الاستدعاءات لمجرد أنها تبدو غير مهمة: قد تغيّر الآثار الجانبية أو فروع التنفيذ.

## حدود الدعم

المحلل يستهدف عائلة محددة من Lua VMs المبنية على جدول دخول/dispatch، وليس أداة فك عامة لكل مشفّرات Lua/Luau. مجلد `v11` يعرّف مجموعة العينات المرفقة بهذا الاسم؛ لا يُعدّ ذلك وحده إثباتاً لدعم كل تحديثات إصدار v11. بعض العينات قد تُرفض أو تفشل إعادة بنائها، كما حدث مع عينة الاختبار رقم 18.

`v13_codec.py` يحتوي عمليات بيانات ساكنة محدودة رُصدت في عينة V13 واحدة، مع اختبارات مصطنعة في `test_v13_codec.py`. هذه أساس بحثي فقط، لا يتعرّف على الملفات ولا يفك الـVM أو ينتج Lua، وليس موصولًا بـ`.gof`. استدعاؤه يفترض أن المتصل تحقّق مستقلًا من الخوارزمية والمعاملات وهوية جدول البايتات؛ لا تكفي علامة الإصدار. لا تُشغّل العينة أو الناتج لإجراء هذا التحليل. ما زال V13 غير مدعوم في البوت، ويبقى مسار v11 كما هو.

## محتوى المستودع

- ملفات المحرك والاختبارات موجودة في جذر هذا المجلد.
- العينات الأصلية ومخرجاتها المرفقة محفوظة تحت `v11/v11`، مع manifest التحقق في `v11/sample-verification.json`.
- العينة الأساسية ومخرجاتها المرفقة موجودة في الجذر.
- `results/v11-validated` يحتوي نسخاً معاد توليدها من عينتي 13 و19 وتقاريرهما والعينات المقابلة، وقد اجتازت كل عينة سبع حالات تحقق مرفقة.
- لا يتضمن هذا المجلد `.deobf-cache` أو ملفات `__pycache__` أو سجلات العمل المؤقتة من الأرشيف.

### Synthetic differential regressions

Run `PYTHONPATH=/path/to/dependencies python -m unittest -v test_behavior_synthetic test_readable_static` from this directory. The eight `tests/behavior/Test_*.lua` files are handcrafted trusted fixtures, **not user samples**: the harness runs each original and its cleanup in fresh Lua 5.4 runtimes and compares packed returns including nil/arity and observations explicitly returned by each fixture (effects, errors, aliasing and metatable identity). It also compares synthetic IR reconstruction for a nil guard and an iterator count, and checks supported short-circuit reconstruction in Lua 5.2 and 5.4. It is not a generic graph comparator or a security sandbox. Never point it at untrusted inputs or arbitrary generated outputs. `Test_Luau.lua` covers only Lua-compatible constructs; Luau-specific syntax and Roblox behavior are not tested.

The reading compiler now keeps the nil/error branch, preserves both closure phi alternatives, and keeps supported symbolic short-circuit calls and expressions conditional, materializing their single result at the original instruction. Expressions involving captured closures, concrete tables, intrinsics, nested call arguments, or other unsupported state remain `UNRESOLVED` rather than being evaluated eagerly. The `pack_values` cleanup rewrite is disabled because its binding and `select` can be observable. This can reduce readability or cause reconstruction to fail on previously accepted inputs. These changes do not establish full behavioral equivalence; other reconstruction and cleanup transformations still require validation. `test_deobf.py` and `verify_samples.py` run samples and are not suitable for untrusted attachments.
