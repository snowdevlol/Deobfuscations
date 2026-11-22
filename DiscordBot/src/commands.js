'use strict';

const TOOLS = Object.freeze({
  '.psulog': { key: 'psulog', label: 'PSU Environment Logger', outputExtension: '.json', outputNote: 'PSU Luau runtime trace in an isolated simulated environment; partial and not original source' },
  '.psu': { key: 'psu', label: 'PSU Deobfuscation', outputExtension: '.lua', outputNote: 'PSU 4.0/4.5 candidate; behavior and original names unverified' },
  '.hec': { key: 'hercules', label: 'Hercules', outputExtension: '.lua', outputNote: 'Static Hercules VM/BytecodeEncoder deobfuscation; never executes Lua' },
  '.irv': { key: 'ironveil', label: 'IronVeil V1', outputExtension: '.lua', outputNote: 'Static IronVeil V1 deobfuscation; the input script is not executed' },
  '.exf': { key: 'exfuscator', label: 'ExFuscator (partial)', outputExtension: '.lua', outputNote: 'Experimental partial static ExVM lift; Lua 5.2, not Luau' },
  '.gof': { key: 'goofy', label: 'Goofy', outputExtension: '.lua', outputNote: 'Reconstructs supported Goofy v11 formats' },
  '.lus': { key: 'luast', label: 'Luast Deobfuscation', outputExtension: '.luau', outputNote: 'Static Luast v1.0.x and selected v1.1.3 Level 1 shapes; partial results are rejected' },
  '.77': { key: 'f77', label: '77Fuscator', outputExtension: '.lua', outputNote: 'Experimental 77Fuscator 0.6.1 reconstruction; unliftable instructions are rejected' },
  '.77deobf': { key: 'f77', label: '77Fuscator', outputExtension: '.lua', outputNote: 'Experimental 77Fuscator 0.6.1 reconstruction; unliftable instructions are rejected' },
  '.decomplier': { key: 'decomplier', label: 'Decompiler plugins', outputExtension: '.lua', outputNote: 'Detects and deobfuscates supported inputs before matching a decompiler' },
  '.detect': { key: 'detect', label: 'Static detection', outputExtension: '.lua', outputNote: 'Static family identification, not deobfuscation' },
  '.deobf': { key: 'deobf', label: 'Deobfuscator selection', outputExtension: '.lua', outputNote: 'Choose a supported engine or the suggested detection' },
  '.lob': { key: 'luaobfuscator', label: 'LuaObfuscator Deobf', outputExtension: '.lua', outputNote: 'Static LuaObfuscator Chaotic Good/Evil deobfuscation; VM-folder variants may be unsupported' },
  '.wrd': { key: 'wearedevs', label: 'WeAreDevs Deobfuscator', outputExtension: '.lua', outputNote: 'Static WeAreDevs/Prometheus reconstruction; does not execute the script' },
  '.rename': { key: 'rename', label: 'Lua/Luau Rename + Format', outputExtension: '.lua', outputNote: 'إعادة تسمية محافظة ثم تنسيق والتحقق من الصياغة' },
  '.format': { key: 'format', label: 'Lua/Luau Formatter', outputExtension: '.lua', outputNote: 'تنسيق فقط مع الحفاظ على الأسماء والمنطق' },
  '.reconstruct': { key: 'reconstruct', label: 'Lua Reconstruction', outputExtension: '.lua', outputNote: 'إعادة بناء محلية تجريبية ثم تنسيق والتحقق النحوي' },
  '.msc': { key: 'moonsec', label: 'MoonSec V3', outputExtension: '.lua', outputNote: 'مصدر Lua/Luau مفكوك ومنسق محليًا دون AI' },
  '.ms3': { key: 'moonsec', label: 'MoonSec V3', outputExtension: '.lua', outputNote: 'مصدر Lua/Luau مفكوك ومنسق محليًا دون AI' },
  '.ms2': { key: 'moonsecv2', label: 'MoonSec V2', outputExtension: '.lua', outputNote: 'ناتج مفكك تجريبي؛ بعض صيغ MoonSec V2 غير مدعومة' },
  '.clyd': { key: 'clyde', label: 'Clyde V2', outputExtension: '.lua', outputNote: 'ناتج Clyde V2 الساكن؛ لا يتم تنفيذ السكربت' },
  '.dump': { key: 'dump', label: 'Arena Env', outputExtension: '.luau', outputNote: 'يشغّل السكربت في Lua معزول ويسجّل بيئة Roblox الوهمية ثم يولّد Luau — ناتج سلوكي لا مصدر أصلي' },
  '.rbx': { key: 'rbxlol', label: 'rbx.lol', outputExtension: '.lua', outputNote: 'تحليل وتسميات دلالية محلية، تنسيق Luau وفحص النحو دون AI؛ تُرفض عيوب تدفق البيانات الحرجة' },
});

const HELP = [
  '**بوت Deobfuscations — أوامر فك تمويه Lua/Luau**',
  'أرفق ملفًا واحدًا (`.txt` أو `.lua` أو `.luau`) أو أرسل رابط HTTPS مباشرًا لمحتوى نصي؛ ويمكنك أيضًا الرد على رسالة فيها المرفق أو الرابط.',
  '`.get <HTTPS URL>` — يجلب الاستجابة كما هي بترويسة Roblox دون تشغيل أو فك تشفير.',
  '`.decomplier` — يكشف ويفك الملفات المدعومة ثم يشغّل أداة Decompliers المناسبة؛ لا يثبت النحو صحة السلوك.',
  '`.psulog` — يسجّل الاستدعاءات والأسماء المفقودة أثناء تشغيل ملف PSU Luau في بيئة وهمية، داخل bubblewrap عند توفر العزل؛ الناتج JSON جزئي وليس السورس الأصلي. `--explore` يجرّب callbacks اصطناعيًا.',
  '`.psu` — فك PSU تجريبي وإعادة بناء مرشحة غير مثبتة.',
  '`.irv` — IronVeil V1؛ فك ساكن محلي، ولا يشغّل السكربت المدخل.',
  '`.exf` — رفع VM المدعوم أو تنظيف partial lift لـExFuscator؛ مثال: `.exf --no-decoy --quarantine=upvalues --report` مع مرفق. الخرج جزئي وغير مكافئ مثبت.',
  '`.gof` — فك صيغ Goofy v11 المدعومة مع تنقيح اختياري للقراءة؛ `.gof --raw` للناتج دون تنقيح.',
  '`.lus` — Luast v1.0.x وبعض صيغ Level 1 من v1.1.3؛ يرفض الحالات غير المستعادة.',
  '`.hec` — Hercules 1.6.x و2.0.0 و2.0.1؛ يدعم حمولات VM وBytecodeEncoder فقط ويرفض المخرجات غير الصالحة نحويًا.',
  '`.rename` — إعادة تسمية محلية محافظة لمتغيرات Lua/Luau، مع Gemini اختياريًا عندما يمكن التحقق من التغيير بأمان.',
  '`.format` — تنسيق Lua/Luau فقط دون تغيير أسماء المعرفات أو المنطق.',
  '`.reconstruct` — إعادة بناء محلية تجريبية لصياغة Lua 5.1؛ ملفات Luau الأخرى تمر بمحاولة إعادة تسمية محلية آمنة ثم تنسيق وتحقق دون تحويلات Lua-only.',
  '`.ms3` — MoonSec V3. `.msc` اسم بديل قديم للأمر نفسه.',
  '`.ms2` — MoonSec V2 عبر المفكك الساكن المنفصل؛ التوافق تجريبي وبعض الصيغ قد تفشل.',
  '`.lob` — LuaObfuscator Chaotic Good وChaotic Evil عبر فك ساكن؛ ملفات فئة VM غير مضمونة الدعم.',
  '`.wrd` — WeAreDevs؛ إعادة بناء ساكنة لعينات Prometheus دون تشغيل السكربت.',
  '`.77` / `.77deobf` — 77Fuscator 0.6.1؛ فك تجريبي وتحويل bytecode إلى مصدر، مع رفض التعليمات غير المستعادة.',
  '`.clyd` — Clyde Stack-VM V2؛ يفك الطبقات الساكنة دون تشغيل السكربت.',
  '`.dump` — Arena Env: يشغّل السكربت داخل بيئة Roblox وهمية معزولة ويعيد ناتج سلوكي جزئي، وليس المصدر الأصلي. `--trace` يحفظ trace JSON منظمًا؛ `--profile default|empty|multiplayer|scheduled` يختار بيانات وهمية ثابتة؛ `--scheduler deterministic` يفعّل ساعة/مهام افتراضية حتمية؛ `--explore` يعيد تشغيل callbacks اصطناعيًا في عمليات منفصلة. هذه الخيارات تستخدم Luau WASM بلا Roblox أو شبكة فعلية.',
  '`.rbx` — rbx.lol؛ المعالجة بعد فكّه محلية دون Gemini، وتستنتج أسماء من مفاتيح النتائج وخصائص Roblox وبعض أنماط الدوال، ثم تنسق Luau وتتحقق من الصياغة. المخرجات التي تكشف فقدان حالة iterator أو فهرسة قيمة بدائية تُرفض بدل إرسالها.',
  'مثال: `.hec` أو `.irv` مع إرفاق الملف، أو `.ms3` مع إرفاق الملف، أو `.rbx https://example.org/script.lua`.',
  'لا ينفذ البوت السكربتات الناتجة.',
].join('\n');

const LABELS = {
  '.hec': /^Hercules\s*/i,
  '.msc': /^MoonSec\s*v?3\b\s*/i,
  '.ms3': /^MoonSec\s*v?3\b\s*/i,
  '.ms2': /^MoonSec\s*v?2\b\s*/i,
  '.clyd': /^Clyde\s*v?2\b\s*/i,
  '.dump': /^(?:(?:Environment\s+)?Dumper|Arena\s+Env)\b\s*/i,
  '.rbx': /^Rbx\.lol\b\s*/i,
  '.lob': /^LuaObfuscator(?:\s+Deobf)?\s*/i,
  '.77': /^77Fuscator(?:\s+Deobf)?\s*/i,
  '.77deobf': /^77Fuscator(?:\s+Deobf)?\s*/i,
  '.wrd': /^WeAreDevs(?:\s+Deobf)?\s*/i,
};

function parseCommand(content) {
  const text = String(content || '').trim();
  if (/^\.(?:help|مساعدة)(?:\s|$)/i.test(text)) return { kind: 'help' };
  if (/^\.support\s*$/i.test(text)) return { kind: 'support' };
  const match = /^(\.decomplier|\.psulog|\.psu|\.77deobf|\.hec|\.irv|\.gof|\.exf|\.lus|\.77|\.detect|\.deobf|\.wrd|\.lob|\.rename|\.format|\.reconstruct|\.msc|\.ms3|\.ms2|\.clyd|\.dump|\.rbx|\.get)(?:\s+([\s\S]*))?$/i.exec(text);
  if (!match) return null;
  const command = match[1].toLowerCase();
  let remainder = (match[2] || '').trim();
  if (command === '.get') return { kind: 'get', command, url: remainder && !/\s/.test(remainder) ? remainder : null, tool: { key: 'get', label: 'Roblox HTTP' } };
  if (LABELS[command]) remainder = remainder.replace(LABELS[command], '').trim();
  let runtime, exploreEvents = false, trace = false, profile, scheduler, explicitLegacy = false, rawGoofy = false;
  const exfFlags = [];
  if (command === '.exf' || command === '.deobf') {
    const names = new Set(['decoy', 'opaque', 'resolve', 'branches', 'unflatten', 'states', 'upvalues', 'loops', 'numeric-loops', 'linear', 'block-constants', 'deadcode', 'barrier', 'expressions', 'format', 'entry', 'close']);
    while (remainder.startsWith('--')) {
      const token = /^(--[^\s]+)(?:\s+|$)/.exec(remainder);
      if (!token || exfFlags.length >= 20) return {kind:'invalid', message:'Invalid ExFuscator option.'};
      const flag = token[1];
      const quarantined = flag.startsWith('--quarantine=') ? flag.slice(13).split(',') : null;
      if (!(flag === '--report' || (flag.startsWith('--no-') && names.has(flag.slice(5))) ||
            (quarantined && quarantined.every(name => names.has(name))))) {
        return {kind:'invalid', message:`Invalid ExFuscator option: ${flag}`};
      }
      exfFlags.push(flag);
      remainder = remainder.slice(token[0].length).trim();
    }
  }
  if (command === '.gof' && /^--raw(?:\s|$)/i.test(remainder)) {
    rawGoofy = true;
    remainder = remainder.replace(/^--raw(?:\s+|$)/i, '').trim();
  }
  if (command === '.psulog' && remainder.startsWith('--')) {
    const flag=/^--explore(?:\s+|$)/i.exec(remainder);
    if(!flag) return {kind:'invalid',message:'Invalid PSU logger option; only --explore is supported.'};
    exploreEvents=true;remainder=remainder.slice(flag[0].length).trim();
    if(remainder.startsWith('--'))return {kind:'invalid',message:'Invalid PSU logger option; only --explore is supported.'};
  }
  if (command === '.dump') {
    for (;;) {
      const mode = /^--(luau|legacy|explore|trace|profile|scheduler)(?:=([^\s]+)|\s+|$)/i.exec(remainder);
      if (!mode) break;
      const flag = mode[1].toLowerCase();
      const inlineValue = mode[2];
      remainder = remainder.slice(mode[0].length).trim();
      if (flag === 'explore') { if (inlineValue) return {kind:'invalid', message:'--explore does not take a value'}; exploreEvents = true; }
      else if (flag === 'trace') { if (inlineValue) return {kind:'invalid', message:'--trace does not take a value'}; trace = true; }
      else if (flag === 'luau' || flag === 'legacy') { if (inlineValue) return {kind:'invalid', message:`--${flag} does not take a value`}; runtime = flag; if (flag === 'legacy') explicitLegacy = true; }
      else {
        const value = inlineValue ? null : /^([^\s]+)(?:\s+|$)/.exec(remainder);
        if (!inlineValue && !value) return {kind: 'invalid', message: `--${flag} requires a value`};
        const selected = inlineValue || value[1];
        if (flag === 'profile') profile = selected; else scheduler = selected;
        if (value) remainder = remainder.slice(value[0].length).trim();
      }
    }
    if ((trace || profile || scheduler) && explicitLegacy) return {kind: 'invalid', message: 'trace, profile, and scheduler options require the Luau runtime; remove --legacy'};
    if (trace || profile || scheduler) runtime = 'luau';
  }
  return { kind: 'tool', command, tool: TOOLS[command], remainder, ...(exfFlags.length ? {exfFlags} : {}), ...(rawGoofy ? {rawGoofy: true} : {}), ...(runtime ? { runtime } : {}), ...(exploreEvents ? { exploreEvents: true } : {}), ...(trace ? {trace: true} : {}), ...(profile ? {profile} : {}), ...(scheduler ? {scheduler} : {}) };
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
