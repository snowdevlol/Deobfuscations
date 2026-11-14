'use strict';

const TOOLS = Object.freeze({
  '.rename': { key: 'rename', label: 'Gemini Lua Renamer', outputExtension: '.lua', outputNote: 'إعادة تسمية محافظة مع Gemini أو fallback محلي' },
  '.msc': { key: 'moonsec', label: 'MoonSec V3', outputExtension: '.lua', outputNote: 'ملف Lua مفكوك' },
  '.wrd': { key: 'wearedevs', label: 'WeAreDevs', outputExtension: '.lua', outputNote: 'ملف Lua مفكوك' },
  '.rbx': { key: 'rbxlol', label: 'rbx.lol', outputExtension: '.lua', outputNote: 'ملف Lua مفكوك' },
  '.lob': { key: 'luaobfuscator', label: 'Lua Obfuscator', outputExtension: '.lua', outputNote: 'ملف Lua مفكوك' },
});

const HELP = [
  '**بوت Deobfuscations — أوامر فك تمويه Lua**',
  'أرفق ملفًا واحدًا (`.txt` أو `.lua` أو `.luau`) أو أرسل رابط HTTPS مباشرًا لمحتوى نصي.',
  '`.rename` — إعادة تسمية Lua/Luau عبر Gemini، ولا يعمل على مسار MoonSec `.msc`.',
  '`.msc` — MoonSec V3',
  '`.wrd` — WeAreDevs',
  '`.rbx` — rbx.lol',
  '`.lob` — Lua Obfuscator',
  'مثال: `.msc MoonSec V3` مع إرفاق الملف، أو `.rbx https://example.org/script.lua`.',
  'يحوّل أمر `.msc` بايت كود MoonSec إلى مصدر Lua مقروء. لا ينفذ البوت السكربتات الناتجة.',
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
  const match = /^(\.rename|\.msc|\.wrd|\.rbx|\.lob)(?:\s+([\s\S]*))?$/i.exec(text);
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
