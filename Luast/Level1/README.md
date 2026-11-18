# Luast Level 1

هذا المجلد يصف مسار استعادة Luast v1.1.3 Level 1. التنفيذ المشترك موجود في:

- `../deobfuscator/luastdeob/level1.py` لخلط الثوابت البسيط.
- `../deobfuscator/luastdeob/level1_dispatch.py` لفك dispatcher، وإعادة تشغيل خلط جدول `M` ساكنًا، واستعادة الفروع القابلة للحسم.
- `../deobfuscator/tests/fixtures/level1_real_v113.lua` عينة انحدار واقعية.

المحلل لا يشغّل Lua/Luau. دوال الـpool التي تغلق على جدول `M` تحفظ داخل جدول نهائي بدل توسيعها بشكل قد يغير السلوك.

التشغيل من جذر المستودع:

```sh
python3 -m unittest discover -s Luast/deobfuscator/tests -p 'test_level1*.py'
python3 Luast/deobfuscator/bot_adapter.py input.lua output.lua
```
