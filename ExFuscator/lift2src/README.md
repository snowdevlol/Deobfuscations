# lift2src (Stage 1)

`lift2src` هو decompiler قراءة ساكن منفصل عن خرج البوت الآمن. لا يشغّل Lua ولا يختبر الناتج. يحول partial lift المعروف إلى readable candidate ويحافظ على التحفظ عندما لا يثبت التحويل.

```sh
cd ExFuscator
PYTHONPATH=. python -m lift2src ../tests/fixtures/hello_lift.lua -o /tmp/hello.readable.lua --report
```

للمدخل الخام يمكن طلب السلسلة المحافظة السابقة أولًا، ثم `lift2src`:

```sh
PYTHONPATH=. python -m lift2src ../tests/fixtures/raw_lift.lua \
  -o /tmp/raw.readable.lua --from-raw --report
```

يقصد `--from-raw` استدعاء `cleanup(source, disabled=(), quarantine=frozenset())`
بالترتيب الموجود في profile القراءة، ثم تمرير النص الناتج إلى المراحل الجديدة.
إذا بقيت مناطق غير مثبتة، لا يحذفها هذا المسار ولا يدّعي استعادة السورس.

الناتج يبدأ دائمًا بتحذير أن التكافؤ غير مثبت. في Stage 1 يدعم الشكل الخطي الصغير في `hello_lift.lua` بدقة نصية، بينما تبقى الأشكال الأكبر محافظة وتُذكر بقايا السجلات والقفزات في التقرير. هذا المسار لا يعد مصدر Lua أصليًا ولا يغير ملف البوت أو `decompile.py`.
