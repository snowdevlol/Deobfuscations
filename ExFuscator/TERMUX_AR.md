# تشغيل ExFuscator على Termux

هذه الحزمة نسخة من مجلد `ExFuscator` في فرع `main`، مع دليل Termux. لا تشغّل Lua المشفّر أو الناتج المفكوك: الأداة تقرأ الملف ساكنًا، والناتج جزئي وغير مثبت التكافؤ.

## التثبيت

```sh
pkg update -y
pkg install python unzip -y
termux-setup-storage
```

انقل `ExFuscator-termux.zip` إلى مجلد Downloads، ثم فكّه:

```sh
cd ~/storage/shared/Download
mkdir -p ~/exfuscator
unzip ExFuscator-termux.zip -d ~/exfuscator
cd ~/exfuscator/ExFuscator
```

ثبّت اعتماد التحليل:

```sh
python -m pip install -r requirements.txt
```

## فك ساكن

استخدم المسار الكامل لملف Lua المشفّر، واختر مسارًا جديدًا للناتج:

```sh
python decompile.py \
  ~/storage/shared/Download/protected.lua \
  -o ~/storage/shared/Download/partial.lua
```

يمكن تشغيل الاختبارات المحلية بعد التثبيت:

```sh
PYTHONPATH=. python -m unittest discover -s . -v
```

## ما تتوقعه من الناتج

- هذا فك ساكن تجريبي لنسخة محددة من ExVM، وليس مفككًا كاملًا لكل الإصدارات.
- الناتج ملف Lua جزئي للقراءة، وقد يحتوي `goto` و`UNRESOLVED` وتعليمات أو bindings غير مستعادة.
- الناتج يتطلب Lua 5.2 أو أحدث؛ ليس Luau.
- لا تحذف سطر التحذير أو تشغّل الناتج باعتباره مكافئًا للمصدر.
- إذا رُفض الملف، فقد تكون صيغة الغلاف أو إصدار ExFuscator غير مدعوم؛ لا تحاول تنفيذ الملف لتجاوز الفشل.
