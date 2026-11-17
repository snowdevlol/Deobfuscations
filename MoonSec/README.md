# Arena Deobfuscation — MoonSec

أداة **مستقلة** لفك تمويه MoonSec V3. تتضمن الآن واجهة ويب بسيطة لرفع ملف Lua، ومحرك CLI الأصلي، وإعداد Docker وRender. لا تعتمد على `rbx.lol` أو `Wearedevs` أو `LuaObfuscator`.

## ماذا تنتج الأداة؟

- الوضع `dis`: تفكيك نصي للتعليمات (disassembly) في ملف `.txt`.
- الوضع `dev`: بايت كود Lua 5.1 في ملف `.luac`، **وليس** مصدر Lua نصيًا. يلزم decompiler متوافق مع Lua 5.1 لعرضه كنص.

الأداة مخصصة لـMoonSec V3. نجاحها يعتمد على توافق السكربت مع الصيغة التي يدعمها المصدر الأصلي.

ناتج `dis` ليس مصدر Lua/Luau قابلاً لإعادة التسمية؛ لذلك لا يمرره النظام تلقائيًا
إلى Renamer ولا يدّعي استرجاع أسماء المصدر الأصلي. بعد استخدام decompiler ينتج
Lua/Luau نصيًا يمكن تمريره إلى `Renamer/Renamer.py .rename`، حيث تطبق التسمية
فقط عند توافر قرائن كافية ويعاد الناتج الأصلي عند فشل التحقق.

## MoonSec V2 (مجلد مستقل)

نسخة مرجعية منفصلة من مفكك V2 موجودة في [`V2/`](V2/README.md). لا تغيّر هذه الإضافة محرك V3؛ راجع README الخاص بالمجلد لقيود التوافق والمصدر والترخيص.

## النشر على Render

يوجد ملف [`render.yaml`](../render.yaml) في جذر المستودع؛ يعرّف خدمة Render واحدة خاصة بهذا المجلد، ويستخدم Dockerfile الموجود هنا، ويولّد قيمة سرية لـ`MOONSEC_API_KEY` تلقائيًا.

1. من Render اختر **New + → Blueprint**، ثم اربط المستودع والفرع الذي يحتوي هذه الملفات.
2. وافق على إعداد الخدمة `moonsec-deobfuscator`. الخطة في Blueprint هي Free للاختبار ويمكن تغييرها من Render.
3. بعد اكتمال النشر، افتح رابط الخدمة. انسخ قيمة `MOONSEC_API_KEY` من إعدادات Environment في Render وأدخلها في الصفحة؛ لا تضع المفتاح داخل ملفات الموقع أو المستودع.
4. ارفع ملف Lua واختر نوع الخرج. يعيد الموقع الملف الناتج للتنزيل.

الخدمة تستمع على `0.0.0.0` وعلى المنفذ الذي يمرره Render في `PORT`. نقطة الفحص `GET /healthz` لا تحتاج مفتاحًا. يقتصر الرفع على 4 ميغابايت، ويُعالج ملف واحد في كل مرة، وتنتهي المعالجة بعد 90 ثانية كحد أقصى. تُحذف ملفات العمل المؤقتة بعد الرد أو الفشل.

## اختبار Docker محليًا

يتطلب Docker وDocker Compose. أنشئ ملف الإعداد المحلي ثم غيّر المفتاح إلى قيمة عشوائية قوية:

```sh
cd ~/Deobfuscations/MoonSec
cp .env.example .env
# عدّل MOONSEC_API_KEY داخل .env قبل التشغيل
docker compose up --build
```

افتح `http://localhost:10000`. الملف `.env` مستثنى من Git وDocker، فلا ترفع المفتاح الحقيقي إلى المستودع.

يمكن اختبار API مباشرةً أيضًا:

```sh
set -a; . ./.env; set +a
curl -X POST 'http://localhost:10000/api/deobfuscate?mode=dis' \
  -H "X-API-Key: $MOONSEC_API_KEY" \
  -H 'Content-Type: application/octet-stream' \
  --data-binary @input.lua \
  -o output.txt
```

استخدم `mode=dev` لإنتاج بايت كود Lua 5.1 بدل التفكيك النصي.

## متطلبات البناء المباشر

المشروع يستهدف `.NET 9`؛ Dockerfile يستخدم صور Microsoft الرسمية لـ.NET 9 SDK وقت البناء وASP.NET Runtime وقت التشغيل. إذا شغّلت أداة CLI دون Docker، يتطلب ذلك تثبيت .NET 9 SDK، ثم:

```sh
dotnet build MoonsecDeobfuscator.csproj -c Release
dotnet run --project MoonsecDeobfuscator.csproj -c Release -- -dis -i input.lua -o output.txt
```

## المصدر والترخيص

المصدر الأصلي من [tupsutumppu/MoonsecDeobfuscator](https://github.com/tupsutumppu/MoonsecDeobfuscator) ومرفق معه ملف `LICENSE` بترخيص GNU GPL v3. ملفات `bin/` و`obj/` وملفات البناء المؤقتة غير مضمّنة.
