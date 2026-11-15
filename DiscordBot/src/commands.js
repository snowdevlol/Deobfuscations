'use strict';

const TOOLS = Object.freeze({
  '.rename': { key: 'rename', label: 'Lua/Luau Rename + Format', outputExtension: '.lua', outputNote: 'إعادة تسمية محافظة ثم تنسيق والتحقق من الصياغة' },
  '.format': { key: 'format', label: 'Lua/Luau Formatter', outputExtension: '.lua', outputNote: 'تنسيق فقط مع الحفاظ على الأسماء والمنطق' },
  '.reconstruct': { key: 'reconstruct', label: 'Lua Reconstruction', outputExtension: '.lua', outputNote: 'إعادة بناء محلية تجريبية ثم تنسيق والتحقق النحوي' },
  '.msc': { key: 'moonsec', label: 'MoonSec V3', outputExtension: '.lua', outputNote: 'مصدر Lua/Luau مفكوك ومنسق محليًا دون AI' },
  '.wrd': { key: 'wearedevs', label: 'WeAreDevs', outputExtension: '.lua', outputNote: 'مصدر Lua/Luau منسق ومتحقق نحويًا' },
  '.rbx': { key: 'rbxlol', label: 'rbx.lol', outputExtension: '.lua', outputNote: 'تحليل وتسميات دلالية محلية، تنسيق Luau وفحص النحو دون AI؛ تُرفض عيوب تدفق البيانات الحرجة' },
  '.lob': { key: 'luaobfuscator', label: 'Lua Obfuscator', outputExtension: '.lua', outputNote: 'مصدر Lua/Luau منسق ومتحقق نحويًا' },
});

const HELP = [
  '**بوت Deobfuscations — أوامر فك تمويه Lua/Luau**',
  'أرفق ملفًا واحدًا (`.txt` أو `.lua` أو `.luau`) أو أرسل رابط HTTPS مباشرًا لمحتوى نصي.',
  '`.rename` — إعادة تسمية محلية محافظة لمتغيرات Lua/Luau، مع Gemini اختياريًا عندما يمكن التحقق من التغيير بأمان.',
  '`.format` — تنسيق Lua/Luau فقط دون تغيير أسماء المعرفات أو المنطق.',
  '`.reconstruct` — إعادة بناء محلية تجريبية لصياغة Lua 5.1؛ ملفات Luau الأخرى تمر بمحاولة إعادة تسمية محلية آمنة ثم تنسيق وتحقق دون تحويلات Lua-only.',
  '`.msc` — MoonSec V3؛ يفك bytecode ويعالج الناتج محليًا فقط، ولا يرسل المصدر إلى Gemini أو BetterDecompiler.',
  '`.wrd` — WeAreDevs',
  '`.rbx` — rbx.lol؛ المعالجة بعد فكّه محلية دون Gemini، وتستنتج أسماء من مفاتيح النتائج وخصائص Roblox وبعض أنماط الدوال، ثم تنسق Luau وتتحقق من الصياغة. المخرجات التي تكشف فقدان حالة iterator أو فهرسة قيمة بدائية تُرفض بدل إرسالها.',
  '`.lob` — Lua Obfuscator',
  'مثال: `.msc MoonSec V3` مع إرفاق الملف، أو `.rbx https://example.org/script.lua`.',
  'تمر مخرجات فك التمويه بمحاولة إعادة تسمية محافظة وتنسيق Luau والتحقق النحوي قبل إرسالها. إذا تعذر إثبات صلاحية الناتج، يرفضه البوت بدل إرسال ملف غير صالح. لا ينفذ البوت السكربتات الناتجة.',
].join('\n');

const LABELS = {
  '.msc': /^MoonSec\s*v?3\b\s*/i,
  '.wrd': /^WeAreDevs\b\s*/i,
  '.rbx': /^Rbx\.lol\b\s*/i,
  '.lob': /^Lua\s*Obfuscator\b\s*/i,
};

function parseCommand(content) {
  const text = String(content || '').trim();
  if (/^\.(?:help|مساعدة)(?:\s|$)/i.test(text)) return { kind: 'help' };
  const match = /^(\.rename|\.format|\.reconstruct|\.msc|\.wrd|\.rbx|\.lob)(?:\s+([\s\S]*))?$/i.exec(text);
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

function resolveInputChoice(message, parsed) {
  const attachments = Array.from(message.attachments?.values?.() || []);
  const urls = extractHttpsUrls(parsed.remainder);
  if (attachments.length > 1) throw new Error('أرفق ملفًا واحدًا فقط في كل طلب.');
  if (attachments.length + urls.length !== 1) {
    throw new Error('أرفق ملفًا واحدًا أو أرسل رابط HTTPS مباشرًا واحدًا لمحتوى Lua.');
  }
  if (attachments.length === 1) return { kind: 'attachment', attachment: attachments[0] };
  return { kind: 'url', url: urls[0] };
}

module.exports = { HELP, TOOLS, extractHttpsUrls, parseCommand, resolveInputChoice };
