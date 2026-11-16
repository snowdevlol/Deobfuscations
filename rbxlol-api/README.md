# rbx.lol API + Bot

يغلّف مشروعك الحالي `rbx.lol/deobfuscate.py` بدون أي تعديل عليه — السيرفر يشغّله بـ python3 على ملفات مؤقتة.

## التشغيل

```bash
pkg install python nodejs
node rbxlol-api/server.js
curl -X POST --data-binary @obfuscated.luau http://127.0.0.1:8081/deobfuscate
```

- `GET /health` → `{"ok":true,"engine":"rbxlol-python"}`
- `POST /deobfuscate` → جسم الطلب هو الملف الخام (latin1) → يرجع `{"ok":true,"code":"..."}`
- يرفض ملفات Prometheus/WeAreDevs الموقعة بختمها لأنها ليست من صيغ rbx.lol
- حد الحجم 5MB، ملفات مؤقتة تُمسح بعد كل طلب

## بوت ديسكورد

```bash
export DISCORD_TOKEN=...
export CLIENT_ID=...
export GUILD_ID=...
node rbxlol-api/bot-example.js
```

أمر `/deobf` مع إرفاق الملف، يرد بالكود النظيف كمرفق `.lua`.

ملاحظة: `deobfuscate.py` يحتاج python3 فقط (بدون pip packages) — نفس متطلبات مشروعك.
