'use strict';

const TOOLS = Object.freeze({
  '.deobf': { key: 'deobf', label: 'Auto-Detect Deobfuscation', outputExtension: '.lua', outputNote: 'Automatic engine detection (Prometheus, Clyde, MoonSec V2/V3, LuaObfuscator, rbx.lol)' },
  '.prom': { key: 'prometheus', label: 'Prometheus Deobfuscator', outputExtension: '.lua', outputNote: 'Prometheus VM reconstruction; evaluates extracted helpers in isolated Luau WASM, not the whole script' },
  '.25ms': { key: 'prometheus', label: '25ms Obfuscator', outputExtension: '.lua', outputNote: 'Prometheus-compatible static reconstruction for 25ms samples' },
  '.lob': { key: 'luaobfuscator', label: 'LuaObfuscator Deobf', outputExtension: '.lua', outputNote: 'Static LuaObfuscator Chaotic Good/Evil deobfuscation; VM-folder variants may be unsupported' },
  '.rename': { key: 'rename', label: 'Lua/Luau Rename + Format', outputExtension: '.lua', outputNote: 'إعادة تسمية محافظة ثم تنسيق والتحقق من الصياغة' },
  '.format': { key: 'format', label: 'Lua/Luau Formatter', outputExtension: '.lua', outputNote: 'تنسيق فقط مع الحفاظ على الأسماء والمنطق' },
  '.reconstruct': { key: 'reconstruct', label: 'Lua Reconstruction', outputExtension: '.lua', outputNote: 'إعادة بناء محلية تجريبية ثم تنسيق والتحقق النحوي' },
  '.msc': { key: 'moonsec', label: 'MoonSec V3', outputExtension: '.lua', outputNote: 'مصدر Lua/Luau مفكوك ومنسق محليًا دون AI' },
  '.ms3': { key: 'moonsec', label: 'MoonSec V3', outputExtension: '.lua', outputNote: 'مصدر Lua/Luau مفكوك ومنسق محليًا دون AI' },
  '.ms2': { key: 'moonsecv2', label: 'MoonSec V2', outputExtension: '.lua', outputNote: 'ناتج مفكك تجريبي؛ بعض صيغ MoonSec V2 غير مدعومة' },
  '.clyd': { key: 'clyde', label: 'Clyde V2', outputExtension: '.lua', outputNote: 'ناتج Clyde V2 الساكن؛ لا يتم تنفيذ السكربت' },
  '.dump': { key: 'dump', label: 'Environment Dumper', outputExtension: '.luau', outputNote: 'يشغّل السكربت في Lua معزول ويسجّل بيئة Roblox الوهمية ثم يولّد Luau — ناتج سلوكي لا مصدر أصلي' },
  '.rbx': { key: 'rbxlol', label: 'rbx.lol', outputExtension: '.lua', outputNote: 'تحليل وتسميات دلالية محلية، تنسيق Luau وفحص النحو دون AI؛ تُرفض عيوب تدفق البيانات الحرجة' },
});

const HELP = [
  '**بوت Deobfuscations — أوامر فك تمويه Lua/Luau**',
  'أرفق ملفًا واحدًا (`.txt` أو `.lua` أو `.luau`) أو أرسل رابط HTTPS مباشرًا لمحتوى نصي؛ ويمكنك أيضًا الرد على رسالة فيها المرفق أو الرابط.',
  '`.rename` — إعادة تسمية محلية محافظة لمتغيرات Lua/Luau، مع Gemini اختياريًا عندما يمكن التحقق من التغيير بأمان.',
  '`.format` — تنسيق Lua/Luau فقط دون تغيير أسماء المعرفات أو المنطق.',
  '`.reconstruct` — إعادة بناء محلية تجريبية لصياغة Lua 5.1؛ ملفات Luau الأخرى تمر بمحاولة إعادة تسمية محلية آمنة ثم تنسيق وتحقق دون تحويلات Lua-only.',
  '`.ms3` — MoonSec V3. `.msc` اسم بديل قديم للأمر نفسه.',
  '`.ms2` — MoonSec V2 عبر المفكك الساكن المنفصل؛ التوافق تجريبي وبعض الصيغ قد تفشل.',
  '`.lob` — LuaObfuscator Chaotic Good وChaotic Evil عبر فك ساكن؛ ملفات فئة VM غير مضمونة الدعم.',
  '`.prom` — Prometheus؛ يعيد بناء VM. يستخدم Luau/WASM لفك دوال الثوابت والسلاسل المستخرجة فقط، ولا يشغّل السكربت كاملًا أو الناتج.',
  '`.25ms` — 25ms Obfuscator؛ يستخدم مسار Prometheus نفسه مع فك الثوابت والسلاسل المستخرجة فقط.',
  '`.clyd` — Clyde Stack-VM V2؛ يفك الطبقات الساكنة دون تشغيل السكربت.',
  '`.dump` — Environment Dumper: يشغّل السكربت داخل Lua معزول (WASM، بلا Roblox وبلا شبكة) مع بيئة Roblox وهمية، ويسجّل ما يلمسه السكربت ويولّد منه Luau. **الناتج سلوكي وليس المصدر الأصلي**، والسكربت الذي لا يُنفّذ طويلًا يعطي ناتجًا فارغًا.',
  '`.rbx` — rbx.lol؛ المعالجة بعد فكّه محلية دون Gemini، وتستنتج أسماء من مفاتيح النتائج وخصائص Roblox وبعض أنماط الدوال، ثم تنسق Luau وتتحقق من الصياغة. المخرجات التي تكشف فقدان حالة iterator أو فهرسة قيمة بدائية تُرفض بدل إرسالها.',
  'مثال: `.ms3` مع إرفاق الملف، أو `.ms2` ردًا على رسالة فيها مرفق، أو `.rbx https://example.org/script.lua`.',
  'لا ينفذ البوت السكربتات الناتجة.',
].join('\n');

const LABELS = {
  '.msc': /^MoonSec\s*v?3\b\s*/i,
  '.ms3': /^MoonSec\s*v?3\b\s*/i,
  '.ms2': /^MoonSec\s*v?2\b\s*/i,
  '.clyd': /^Clyde\s*v?2\b\s*/i,
  '.dump': /^(?:Environment\s+)?Dumper\b\s*/i,
  '.rbx': /^Rbx\.lol\b\s*/i,
  '.lob': /^LuaObfuscator(?:\s+Deobf)?\s*/i,
  '.prom': /^Prometheus(?:\s+Deobf)?\s*/i,
  '.25ms': /^25ms(?:\s+Obfuscator)?\s*/i,
};

function parseCommand(content) {
  const text = String(content || '').trim();
  if (/^\.(?:help|مساعدة)(?:\s|$)/i.test(text)) return { kind: 'help' };
  const match = /^(\.deobf|\.prom|\.25ms|\.lob|\.rename|\.format|\.reconstruct|\.msc|\.ms3|\.ms2|\.clyd|\.dump|\.rbx)(?:\s+([\s\S]*))?$/i.exec(text);
  if (!match) return null;
  const command = match[1].toLowerCase();
  let remainder = (match[2] || '').trim();
  if (LABELS[command]) remainder = remainder.replace(LABELS[command], '').trim();
  return { kind: 'tool', command, tool: TOOLS[command], remainder };
}

function extractHttpsUrls(text) {
  return String(text || '')
    .match(/https:\/\/[^\s<>]+/gi)
    ?.map((value) => value.replace(/[),.!?]+$/g, '')) || [];
}

function attachmentsOf(message) {
  return Array.from(message?.attachments?.values?.() || []);
}

function replyUrl(replyMessage) {
  const text = String(replyMessage?.content || '').trim();
  if (!text) return null;
  const urls = extractHttpsUrls(text);
  if (!urls.length && !/https?:\/\//i.test(text)) return null;
  if (urls.length !== 1 || text !== urls[0]) {
    throw new Error('يجب أن تحتوي رسالة الرد على رابط HTTPS مباشر واحد فقط دون نص إضافي.');
  }
  return urls[0];
}

function resolveInputChoice(message, parsed, repliedMessage = null) {
  const attachments = [...attachmentsOf(message), ...attachmentsOf(repliedMessage)];
  const commandUrls = extractHttpsUrls(parsed.remainder);
  const repliedUrl = replyUrl(repliedMessage);
  const urls = repliedUrl ? [...commandUrls, repliedUrl] : commandUrls;
  if (attachments.length > 1) throw new Error('أرفق ملفًا واحدًا فقط في كل طلب.');
  if (attachments.length + urls.length > 1) throw new Error('أرفق ملفًا واحدًا أو أرسل رابط HTTPS مباشرًا واحدًا فقط.');
  if (attachments.length + urls.length !== 1) {
    throw new Error('أرفق ملفًا واحدًا أو أرسل رابط HTTPS مباشرًا واحدًا لمحتوى Lua.');
  }
  if (attachments.length === 1) return { kind: 'attachment', attachment: attachments[0] };
  return { kind: 'url', url: urls[0] };
}

module.exports = { HELP, TOOLS, extractHttpsUrls, parseCommand, resolveInputChoice };
