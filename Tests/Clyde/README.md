# Tests/Clyde — Clyde Protection static peeler

أداة مفتوحة المصدر لفك تشفير طبقات الحمّال (loader) في سكربتات **Clyde Protection** بشكل **ساكن بالكامل** (بدون تنفيذ السكربت)، مع فك تشفير جدول ثوابت الـ VM الداخلي (الأسماء والنصوص الحقيقية).

## ماذا تفعل

| المرحلة | التشفير | الناتج |
|---|---|---|
| 1 | base64 مخصص + LZ77 + XOR | المرحلة 2 |
| 2 | base64 مخصص + XOR متسلسل | المرحلة 3 |
| 3 | base64 مخصص + S-Box + XOR | مرحلة الـ VM الداخلي |
| 4 | جدول ثوابت VM مشفر (-998/-999) | ملف `.strings.txt` بكل النصوص الحقيقية |

تم التحقق من الخوارزميات ضد build `8F80994C`. الأداة تستخرج كل المعاملات (الأبجديات، المفاتيح، الـ S-Box، الإزاحات) من السكربت نفسه، لذا تعمل على أي سكربت محمي بنفس القالب وليس سكربتاً واحداً فقط.

## التثبيت (Termux / أي لينكس)

```bash
# Termux:
pkg install -y nodejs-lts git
# Linux:
sudo apt install -y nodejs git

git clone https://github.com/z-7z/Deobfuscations
cd Deobfuscations/Tests/Clyde
```

## الاستخدام

```bash
# تقشير طبقات الحمّال حتى مرحلة الـ VM:
node clyde_peeler.js protected.lua

# تقشير + تفريغ كل النصوص/الأسماء الحقيقية من جدول ثوابت الـ VM:
node clyde_peeler.js protected.lua --strings

# تحديد ملف الإخراج:
node clyde_peeler.js protected.lua -o out.lua
```

المخرجات:
- `protected.peeled.lua` — مرحلة الـ VM الداخلية (Clyde VM).
- `protected.peeled.strings.txt` — كل الثوابت المفكة (نصوص حقيقية: أسماء الخدمات، الدوال، الرسائل...).

## ملاحظة

مرحلة الـ VM الداخلية (الملف المُفرَّغ) هي نفس الصيغة التي يعالجها مفكك الـ VM الرئيسي في مجلد [`Clyde/`](../../Clyde) في هذا المستودع — مرّر الملف المُفرَّغ إليه للحصول على كود Lua كامل.

## License
MIT
