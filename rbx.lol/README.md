# rbx.lol deobfuscator

واجهة `deobfuscate.py` تدعم backend الخاص بـ rbx.lol، وتستدعي backend LuaObfuscator الموجود في مجلد مستقل `../LuaObfuscator/` بجانب `rbx.lol` في جذر المستودع.

## الاستخدام

```bash
python3 deobfuscate.py input.lua -o clean.lua --verbose
```

الـbackend الافتراضي `auto` يجرب كاشف LuaObfuscator إذا كان Node.js متاحًا؛ إن لم تكن العينة منه، يتابع backend rbx.lol المعتاد. يمكن تحديد backend صراحةً:

```bash
python3 deobfuscate.py input.lua -o clean.lua --backend luaobfuscator
python3 deobfuscate.py input.lua -o clean.lua --backend rbx.lol
```

يتطلب backend LuaObfuscator وجود Node.js إصدار 16 أو أحدث. في Termux يمكن تثبيته بواسطة:

```bash
pkg install nodejs-lts
```

الـbackend المرفق يعلن دعمه لعائلتي LuaObfuscator `Chaotic Good` و`Chaotic Evil` فقط. رفض الصيغة أو ظهور أن العينة غير مكتملة لا يعني أن كل إصدارات LuaObfuscator مدعومة. لم يُرفق ضمن المهمة ملف مشفّر نموذجي للتحقق من الاستعادة طرفًا لطرف؛ اختبر الناتج على نسخة آمنة قبل استخدامه.

## المصدر والترخيص

مجلد `../LuaObfuscator/` مستقل عن `rbx.lol`، ونُسخ من الأرشيف الذي قدّمه المستخدم مع الاحتفاظ بملف ترخيص MIT وإسناد المصدر الأصلي. يقرأ الـbridge ملف Lua كنص ويعيد النتيجة عبر JSON؛ لا يشغّل محتوى Lua المدخل.
