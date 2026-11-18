# Luast Source Decompiler

Decompiler مستقل يعمل على Source الناتج من `Luast/deobfuscator/bot_adapter.py`. لا يشغّل Lua/Luau ولا ينفذ أي كود من العينة.

## الاستخدام

```sh
# المرحلة الأولى: فك Luast وإخراج Source فقط
python3 Luast/deobfuscator/bot_adapter.py input.lua level1.lua

# المرحلة الثانية: تنظيف Source واستعادة الاستدعاءات والأسماء الآمنة
python3 Luast/decompiler/decompile.py level1.lua clean.lua
```

يمرر الـ Decompiler الناتج عبر parser للتحقق من الصياغة، يزيل أغلفة `do` الفارغة أو الخاصة بالـ VM عندما يكون flattening آمنًا، يطبّق استعادة method calls وcopy propagation وnumeric-loop cleanup، ويستعيد أسماء API من جدول `return` مثل `Start`, `Stop`, `GetPlayers`, و`GenerateReport`. لا يصدر constant-pool dump، ولا يحاول تخمين أو حذف منطق runtime.

إذا تعذر تحليل الناتج، يحذف ملف الإخراج ويرجع بخطأ بدل تقديم Source ناقص.
