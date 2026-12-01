-- This File Deobfuscation With Arena Devs.

# Recovered source (readable layer)

هذه طبقة **مقروءة** مكتوبة من قراءة الـVM، فوق الملف المُعاد بناؤه `BloxFruits.deobfuscated.lua`.
كل ملف يذكر من أين أُخذ (`PROTO <id>` / `state <leaf>`) حتى تقدر تتحقق سطرًا بسطر.

| File | What it is | Exactness |
|---|---|---|
| `01_services.lua` | كل خدمات Roblox التي يفتحها السكربت، بترتيب ظهورها | **دقيق** (النصوص والترتيب من الـVM) |
| `02_config.lua` | الـAPI والـCDN والمفاتيح وwrapper الـhttp وحماية الـanti-skid | **دقيق** |
| `03_gamedata.lua` | ربط بيانات اللاعب/العالم/الموديولات (`Data`, `CommF_`, `Remotes`, `Util`, `NPCManager`, …) | **دقيق** (ترتيب `WaitForChild`) |
| `04_loader.lua` | ترتيب الإقلاع: Library → Loops → Functions → CoreSetup → CombatHooks → RuntimeServices | **دقيق** |
| `05_ui.lua` | شجرة الواجهة: 364 عنصرًا (أزرار/تبديلات/قوائم) بأسمائها الحقيقية | الأسماء **دقيقة**، تجميع الوسائط تقديري |
| `MODULES.md` | خريطة الـ650 prototype: الحجم، عدد النصوص، الدور المتوقع | تقديري |

## ما هو السكربت

**Quantum Onyx** (صاحب السكربت: `flazhy`) — سكربت Blox Fruits فيه:
ESP للجزر/الفواكه/الصناديق/البيري، أوتوماتيك فارم (بوسات، صناديق، بحر)، ريموتات (`InvokeServer`)،
Webhook للوقت الحقيقي (`DataLog Webhook URL`)، ونظام سيرفرات (`Join Full Moon Server`, `Join Mirage Island Server`, …).

مفاتيح الـbackend موجودة في `02_config.lua` — هذه بيانات حقيقية من الملف.

## كيف تقرأ الملف الكبير

```lua
PROTO[4023262]              -- main(): pcall + shim + الإقلاع
PROTO[5871207]              -- بناء الواجهة بالكامل (958 نصًا)
PROTO[1839109]              -- حلقات كل إطار (ESP + تحديث الحالة)
PROTO[12701935]             -- أكبر منطق (211 حالة)
```
كل `__S[<id>]` داخل الـPROTO هو حالة واحدة من الـVM؛ القفزة في نهايتها `return __S[next]()`
هي نفسها `J = <next>` في الأصل.
