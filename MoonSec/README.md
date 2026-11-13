# MoonSec Deobfuscator

أداة مستقلة لفك تمويه **MoonSec V3**. هذا المجلد منفصل عن `rbx.lol` و`Wearedevs` و`LuaObfuscator` ولا يعتمد عليها.

## المتطلبات والبناء

يتطلب المشروع **.NET 9 SDK**. حزم NuGet المطلوبة معرّفة في ملف المشروع، ويستعيدها `dotnet` تلقائيًا عند البناء.

```sh
cd ~/Deobfuscations/MoonSec
dotnet build MoonsecDeobfuscator.csproj -c Release
```

على Termux يلزم توفر بيئة كاملة تدعم .NET 9 SDK؛ Node.js أو Python وحدهما لا يكفيان لهذا المشروع.

## الاستخدام

إنتاج تفكيك نصي للتعليمات:

```sh
dotnet run --project MoonsecDeobfuscator.csproj -c Release -- -dis -i input.lua -o output.txt
```

إنتاج بايت كود Lua 5.1:

```sh
dotnet run --project MoonsecDeobfuscator.csproj -c Release -- -dev -i input.lua -o output.luac
```

خيار `-dev` ينتج **بايت كود** وليس ملف Lua نصيًا مفكوكًا؛ قد تحتاج إلى أداة متوافقة مع Lua 5.1 لتحويله إلى نص مقروء. خيار `-dis` ينتج تفكيكًا نصيًا للبايت كود.

## المصدر والترخيص

تمت إضافة المصدر كما أرفقه المستخدم من مشروع [tupsutumppu/MoonsecDeobfuscator](https://github.com/tupsutumppu/MoonsecDeobfuscator)، مع إبقاء ملف الترخيص `LICENSE` (GNU GPL v3). ملفات `bin/` و`obj/` وملفات البناء المؤقتة غير مضمّنة.
