# Luast Source Decompiler

Decompiler مستقل يعمل على Source الناتج من `Luast/deobfuscator/bot_adapter.py`. وهو مربوط الآن تلقائيًا داخل `bot_adapter.py`؛ لذلك مسار البوت `.lus` و`.deobf` يمرران الناتج عبر التنظيف قبل إرساله. لا يشغّل Lua/Luau ولا ينفذ أي كود من العينة.

## الاستخدام

```sh
# المرحلة الأولى: فك Luast وإخراج Source فقط
python3 Luast/deobfuscator/bot_adapter.py input.lua level1.lua

# المرحلة الثانية: تنظيف Source واستعادة الاستدعاءات والأسماء الآمنة
python3 Luast/decompiler/decompile.py level1.lua clean.lua
```

يمكن تشغيل الأمر الثاني يدويًا لإعادة تنظيف ملف Source موجود مسبقًا، أو تركه لمسار Luast المربوط تلقائيًا. عند تعذر تنظيف صيغة Luau جديدة، يحتفظ adapter بناتج Luast المتحقق منه ويطبع marker باسم `LUAST_V1:DECOMPILER=fallback` بدل حذف الناتج.

يمرر الـ Decompiler الناتج عبر parser للتحقق من الصياغة، يزيل أغلفة `do` الفارغة أو الخاصة بالـ VM عندما يكون flattening آمنًا، يطبّق استعادة method calls وcopy propagation، ويفك state-machine loops الرقمية فقط عندما يمكن إثبات كل فروعها حسابيًا. الحلقات التي تعتمد على runtime تبقى دون تخمين. كما يستعيد أسماء API من جدول `return` مثل `Start`, `Stop`, `GetPlayers`, و`GenerateReport`. لا يصدر constant-pool dump ولا ينفذ منطق runtime.

إذا تعذر تحليل الناتج، يحذف ملف الإخراج ويرجع بخطأ بدل تقديم Source ناقص.
